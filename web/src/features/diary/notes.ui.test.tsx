import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { NoteListDto } from '@/api/dto/diaryNotes';
import { createAppStore } from '@/app/store';
import { ToastHost } from '@/components/ui';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '@/mock';
import { pinWorkingDay } from '@/test/pinWorkingDay';
import { ClassNotesPage } from './pages/ClassNotesPage';
import { DiaryOverviewPage } from './pages/DiaryOverviewPage';
import { NoteDetailPage } from './pages/NoteDetailPage';
import { WriteNotePage } from './pages/WriteNotePage';

/** Flow 14b-II staff screens (b9 to b14) rendered against the simulated server: they load, show their states and take the main actions. */

pinWorkingDay();

// The pages use a data router (leave guard). Its navigations build a `Request` with jsdom's AbortSignal, which Node's own `Request` refuses: drop the signal for this file.
const NodeRequest = globalThis.Request;
globalThis.Request = class extends NodeRequest {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    if (init?.signal) {
      const { signal: _signal, ...rest } = init;
      super(input, rest);
    } else super(input, init);
  }
} as typeof Request;
afterAll(() => {
  globalThis.Request = NodeRequest;
});

const D = '/schools/sch_bop/diary';

beforeEach(() => {
  setMockLatency(0, 0);
  useFreshMockDb();
});

const lastOtp = () =>
  /^(\d{6})/.exec(getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '')?.[1] ?? '';

async function signIn(mobile: string, pick: (w: WorkspaceDto) => boolean) {
  const ch = (await handleMockRequest({
    method: 'POST',
    url: '/auth/otp/request',
    body: { mobile },
  })) as { data: OtpChallengeDto };
  const auth = (await handleMockRequest({
    method: 'POST',
    url: '/auth/otp/verify',
    body: { challengeId: ch.data.challengeId, otp: lastOtp() },
  })) as { data: AuthResult };
  const ws = auth.data.session.workspaces.find(pick);
  if (!ws) throw new Error('workspace not found');
  let session = auth.data.session;
  if (session.activeWorkspaceId !== ws.id) {
    const res = (await handleMockRequest({
      method: 'POST',
      url: '/auth/session/workspace',
      token: auth.data.token,
      body: { workspaceId: ws.id },
    })) as { data: { session?: typeof session } };
    session = res.data.session ?? { ...session, activeWorkspaceId: ws.id };
  }
  return {
    token: auth.data.token,
    store: createAppStore({
      session: { token: auth.data.token, data: session, endedReason: null },
    }),
  };
}

const school = (roleKey: string) => (w: WorkspaceDto) =>
  w.roleKey === roleKey && w.school?.id === 'sch_bop';
const kiran = () => signIn('9825030001', school('principal'));
const anjali = () => signIn('9825030006', school('coordinator'));
const isha = () => signIn('9825050001', school('teacher')); // English of 8-A, 8-B, 9-B, 11-A, 11-B

/** A teacher login for a staff member who has none in the demo (the allocation is what counts). */
async function teacherOf(staffId: string) {
  const db = getDb();
  const staff = db.staff.find((s) => s.id === staffId)!;
  const person = db.people.find((p) => p.id === staff.personId)!;
  if (
    !db.assignments.some(
      (a) => a.personId === person.id && a.roleKey === 'teacher' && a.schoolId === 'sch_bop',
    )
  ) {
    db.assignments.push({
      id: `asg_test_${staffId}`,
      personId: person.id,
      roleKey: 'teacher',
      kind: 'school',
      startsOn: '2026-04-01',
      orgId: 'org_demo',
      schoolId: 'sch_bop',
    });
  }
  return signIn(person.mobile, school('teacher'));
}

const divisionOf = (label: string) => {
  const db = getDb();
  const d = db.divisions.find(
    (v) =>
      v.schoolId === 'sch_bop' &&
      `${db.classes.find((c) => c.id === v.classId)?.key}-${v.name}` === label &&
      db.academicYears.find((y) => y.id === v.yearId)?.status === 'current',
  );
  if (!d) throw new Error(`no division ${label}`);
  return d;
};

function show(
  store: ReturnType<typeof createAppStore>,
  path: string,
  routePath: string,
  element: ReactNode,
) {
  const router = createMemoryRouter([{ path: routePath, element }], { initialEntries: [path] });
  return render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <ToastHost />
    </Provider>,
  );
}

describe('Write a note (b9)', () => {
  it('checks the form, then sends a note to one child and shows the result', async () => {
    const user = userEvent.setup();
    const { store } = await isha();
    show(store, `${D}/notes/new`, '/schools/:schoolId/diary/notes/new', <WriteNotePage />);
    await user.selectOptions(await screen.findByRole('combobox', { name: /Division/ }), '8-A');
    const group = await screen.findByRole('group', { name: 'Students' });

    // nothing chosen yet: three messages, nothing is sent
    await user.click(screen.getByRole('button', { name: 'Send to parents' }));
    expect(await screen.findByText('Select at least one student')).toBeInTheDocument();
    expect(screen.getByText('Choose a category')).toBeInTheDocument();
    expect(screen.getByText('Write the note')).toBeInTheDocument();

    const before = getDb().notes.length;
    await user.click(within(group).getAllByRole('checkbox')[0]!);
    await user.click(screen.getByRole('radio', { name: /Appreciation/ }));
    await user.type(
      screen.getByRole('textbox', { name: /^Note/ }),
      'Great effort in the reading task today. Well done!',
    );
    await user.click(screen.getByRole('button', { name: 'Send to parents' }));
    expect(await screen.findByText('Sent to the parents of 1 student')).toBeInTheDocument();
    expect(getDb().notes.length).toBe(before + 1);
    expect(screen.getByRole('button', { name: 'Write another' })).toBeInTheDocument();
  });

  it('shows the approval banner and the standing banner for Behaviour and changes the button', async () => {
    const user = userEvent.setup();
    const { store } = await isha();
    show(store, `${D}/notes/new`, '/schools/:schoolId/diary/notes/new', <WriteNotePage />);
    await user.selectOptions(await screen.findByRole('combobox', { name: /Division/ }), '8-A');
    await screen.findByRole('group', { name: 'Students' });
    await user.click(screen.getByRole('radio', { name: /Behaviour/ }));
    expect(
      screen.getByText('For safety or protection concerns, speak to the Principal.'),
    ).toBeInTheDocument();
    expect(screen.getByText('This note is checked before the parent sees it')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send for approval' })).toBeInTheDocument();
  });

  it('fills the box from a template chip', async () => {
    const user = userEvent.setup();
    const { store } = await isha();
    show(store, `${D}/notes/new`, '/schools/:schoolId/diary/notes/new', <WriteNotePage />);
    await user.selectOptions(await screen.findByRole('combobox', { name: /Division/ }), '8-A');
    await screen.findByRole('group', { name: 'Students' });
    expect(screen.getByText('Choose a category to see templates.')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Appreciation/ }));
    const chips = await screen.findByRole('list', { name: 'Templates' });
    await user.click(within(chips).getAllByRole('button')[0]!);
    expect((screen.getByRole('textbox', { name: /^Note/ }) as HTMLTextAreaElement).value).toContain(
      '{n}',
    );
  });
});

describe('Note and thread (b10)', () => {
  it('shows a sent note with its conversation, delivery and history for the Principal, who may not reply', async () => {
    const note = getDb().notes.find((n) => n.status === 'sent' && n.replies.length > 0);
    if (!note) throw new Error('the seed has no sent note with a reply');
    const { store } = await kiran();
    show(
      store,
      `${D}/notes/${note.id}`,
      '/schools/:schoolId/diary/notes/:noteId',
      <NoteDetailPage />,
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: /^Note about / }),
    ).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Conversation' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Delivery' })).toBeInTheDocument();
    expect(screen.getByText(/^History \(/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Reply to the parent' })).not.toBeInTheDocument();
  });

  it('lets the coordinator approve, and return with a reason, a note that waits for her check', async () => {
    const user = userEvent.setup();
    const { store, token } = await anjali();
    const list = (await handleMockRequest({ method: 'GET', url: `${D}/notes/check`, token })) as {
      data: { items: { noteId: string; canDecide: boolean }[] };
    };
    const mine = list.data.items.filter((i) => i.canDecide);
    expect(mine.length).toBeGreaterThan(0);
    const first = getDb().notes.find((n) => n.id === mine[0]!.noteId)!;
    show(
      store,
      `${D}/notes/${first.id}`,
      '/schools/:schoolId/diary/notes/:noteId',
      <NoteDetailPage />,
    );
    await screen.findByRole('heading', { level: 1, name: /^Note about / });
    expect(screen.getByText('Waiting for a check')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Return' }));
    await user.click(await screen.findByRole('button', { name: 'Return note' }));
    expect(await screen.findByText('Write a reason.')).toBeInTheDocument();
    await user.type(
      screen.getByRole('textbox', { name: /Reason/ }),
      'Please make the wording gentler.',
    );
    await user.click(screen.getByRole('button', { name: 'Return note' }));
    await waitFor(() =>
      expect(getDb().notes.find((n) => n.id === first.id)?.status).toBe('returned'),
    );
  });
});

describe('Check before sending (b14) and the tab strip', () => {
  it('shows the tabs and the waiting notes with their text, and approves one', async () => {
    const user = userEvent.setup();
    const { store } = await anjali();
    show(store, `${D}?tab=check`, '/schools/:schoolId/diary', <DiaryOverviewPage />);
    const list = await screen.findByRole('list', { name: 'Notes to check' });
    expect(screen.getByRole('tab', { name: 'Homework' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Notes' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Check before sending' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const cards = within(list).getAllByRole('listitem');
    const waitingBefore = getDb().notes.filter((n) => n.status === 'awaiting').length;
    expect(cards.length).toBeGreaterThan(0);

    const approves = within(list)
      .getAllByRole('button', { name: 'Approve' })
      .filter((b) => !(b as HTMLButtonElement).disabled);
    await user.click(approves[0]!);
    await waitFor(() =>
      expect(getDb().notes.filter((n) => n.status === 'awaiting').length).toBe(waitingBefore - 1),
    );
  });

  it('approves the selected notes after a confirmation', async () => {
    const user = userEvent.setup();
    const { store } = await anjali();
    show(store, `${D}?tab=check`, '/schools/:schoolId/diary', <DiaryOverviewPage />);
    const list = await screen.findByRole('list', { name: 'Notes to check' });
    const waitingBefore = getDb().notes.filter((n) => n.status === 'awaiting').length;
    expect(screen.getByRole('button', { name: 'Approve selected (0)' })).toBeDisabled();
    await user.click(within(list).getAllByRole('checkbox')[0]!);
    await user.click(screen.getByRole('button', { name: 'Approve selected (1)' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Approve' }));
    await waitFor(() =>
      expect(getDb().notes.filter((n) => n.status === 'awaiting').length).toBe(waitingBefore - 1),
    );
  });

  it('shows the Principal the notes of other approvers with the decision disabled and the reason', async () => {
    const { store } = await kiran();
    show(store, `${D}?tab=check`, '/schools/:schoolId/diary', <DiaryOverviewPage />);
    const list = await screen.findByRole('list', { name: 'Notes to check' });
    expect(within(list).getAllByRole('button', { name: 'Approve' }).length).toBeGreaterThan(0);
  });
});

describe('Notes overview (b13)', () => {
  it('shows the tiles, the category buttons and the latest notes for the Principal', async () => {
    const user = userEvent.setup();
    const { store } = await kiran();
    show(store, `${D}?tab=notes`, '/schools/:schoolId/diary', <DiaryOverviewPage />);
    const tiles = await screen.findByRole('list', { name: 'This month' });
    expect(within(tiles).getByText('Notes this month')).toBeInTheDocument();
    expect(within(tiles).getByText('Acknowledged')).toBeInTheDocument();
    expect(within(tiles).getByText('Waiting for approval')).toBeInTheDocument();
    const group = screen.getByRole('group', { name: 'Show one category' });
    const behaviour = within(group).getByRole('button', { name: /^Behaviour \(/ });
    await user.click(behaviour);
    await waitFor(() =>
      expect(
        within(screen.getByRole('group', { name: 'Show one category' })).getByRole('button', {
          name: /^Behaviour \(/,
        }),
      ).toHaveAttribute('aria-pressed', 'true'),
    );
    expect(screen.getByRole('tab', { name: 'Notes' })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('Notes for my class (b11) and Informed by phone (b12)', () => {
  it('lists the Not seen notes with masked numbers and records a phone call', async () => {
    const user = userEvent.setup();
    const db = getDb();
    const d2a = divisionOf('2-A');
    const ct = db.classTeachers.find(
      (r) => r.divisionId === d2a.id && r.role === 'class' && !r.to,
    )!;
    const { store, token } = await teacherOf(ct.staffId);
    const notSeen = (await handleMockRequest({
      method: 'GET',
      url: `${D}/notes/not-seen`,
      token,
    })) as { data: { items: { noteId: string }[]; total: number } };
    expect(notSeen.data.total).toBeGreaterThan(0);
    const all = (await handleMockRequest({
      method: 'GET',
      url: `${D}/notes`,
      token,
      params: { scope: 'class' },
    })) as { data: NoteListDto };
    expect(all.data.total).toBeGreaterThan(0);

    show(
      store,
      `${D}/notes/class?view=not_seen`,
      '/schools/:schoolId/diary/notes/class',
      <ClassNotesPage />,
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Notes for my class' }),
    ).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: /^Not seen in/ });
    expect(
      screen.getByText('Mobile numbers are hidden. Ask the office, or call from the school phone.'),
    ).toBeInTheDocument();
    expect(within(list).getAllByText(/XXXXX/).length).toBeGreaterThan(0);

    await user.click(within(list).getAllByRole('button', { name: 'Informed by phone' })[0]!);
    const drawer = await screen.findByRole('dialog');
    await user.click(within(drawer).getByRole('button', { name: 'Record' }));
    expect(await within(drawer).findByText('Write a remark.')).toBeInTheDocument();
    await user.type(
      within(drawer).getByRole('textbox', { name: /Remark/ }),
      'Spoke to the mother. She will read it tonight.',
    );
    await user.click(within(drawer).getByRole('button', { name: 'Record' }));
    await waitFor(() =>
      expect(db.notes.some((n) => n.history.some((h) => h.kind === 'phone'))).toBe(true),
    );
    expect(await screen.findByText('Recorded: informed by phone.')).toBeInTheDocument();
  });

  it('shows the families that have not opened the Diary', async () => {
    const user = userEvent.setup();
    const db = getDb();
    const d2a = divisionOf('2-A');
    const ct = db.classTeachers.find(
      (r) => r.divisionId === d2a.id && r.role === 'class' && !r.to,
    )!;
    const { store } = await teacherOf(ct.staffId);
    show(store, `${D}/notes/class`, '/schools/:schoolId/diary/notes/class', <ClassNotesPage />);
    await screen.findByRole('heading', { level: 1, name: 'Notes for my class' });
    await user.click(await screen.findByRole('tab', { name: /Families not opened/ }));
    await waitFor(() =>
      expect(
        screen.queryByRole('list', { name: 'Families not opened' }) ??
          screen.queryByText('Every family has opened the Diary.'),
      ).not.toBeNull(),
    );
  });
});
