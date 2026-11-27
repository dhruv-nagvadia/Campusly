import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { DiaryRulesResultDto } from '@/api/dto/diary';
import { createAppStore } from '@/app/store';
import { ToastHost } from '@/components/ui';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '@/mock';
import { pinWorkingDay } from '@/test/pinWorkingDay';
import { NewNotesHomeCard } from '../parentDiary/parts/NewNotesHomeCard';
import { BehaviourLogPage } from './pages/BehaviourLogPage';
import { DiaryOverviewPage } from './pages/DiaryOverviewPage';
import { DiaryRulesPage } from './pages/DiaryRulesPage';
import { NotesHomeCards } from './parts/NotesHomeCards';

/** Flow 14b-III screens: the behaviour log (b20), the rules switch and the notes Home cards (b21) rendered against the simulated server. */

pinWorkingDay();

// The rules page uses a data router (leave guard). Its navigations build a `Request` with jsdom's AbortSignal, which Node's own `Request` refuses: drop the signal for this file.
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

const lastOtp = () => /^(\d{6})/.exec(getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '')?.[1] ?? '';

async function signIn(mobile: string, pick: (w: WorkspaceDto) => boolean) {
  const ch = (await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } })) as { data: OtpChallengeDto };
  const auth = (await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.data.challengeId, otp: lastOtp() } })) as { data: AuthResult };
  const ws = auth.data.session.workspaces.find(pick);
  if (!ws) throw new Error('workspace not found');
  let session = auth.data.session;
  if (session.activeWorkspaceId !== ws.id) {
    const res = (await handleMockRequest({ method: 'POST', url: '/auth/session/workspace', token: auth.data.token, body: { workspaceId: ws.id } })) as { data: { session?: typeof session } };
    session = res.data.session ?? { ...session, activeWorkspaceId: ws.id };
  }
  return { token: auth.data.token, store: createAppStore({ session: { token: auth.data.token, data: session, endedReason: null } }) };
}

const school = (roleKey: string) => (w: WorkspaceDto) => w.roleKey === roleKey && w.school?.id === 'sch_bop';
const kiran = () => signIn('9825030001', school('principal'));
const anjali = () => signIn('9825030006', school('coordinator'));
const nirav = () => signIn('9825070001', (w) => w.roleKey === 'parent');

/** The class teacher of a division of the demo school (the allocation is what counts; a login is added when the person has none). */
async function classTeacherOf(label: string) {
  const db = getDb();
  const division = db.divisions.find((v) => v.schoolId === 'sch_bop' && `${db.classes.find((c) => c.id === v.classId)?.key}-${v.name}` === label && db.academicYears.find((y) => y.id === v.yearId)?.status === 'current');
  if (!division) throw new Error(`no division ${label}`);
  const row = db.classTeachers.find((r) => r.divisionId === division.id && r.role === 'class' && !r.to)!;
  const staff = db.staff.find((s) => s.id === row.staffId)!;
  const person = db.people.find((p) => p.id === staff.personId)!;
  if (!db.assignments.some((a) => a.personId === person.id && a.roleKey === 'teacher' && a.schoolId === 'sch_bop')) {
    db.assignments.push({ id: `asg_test_${staff.id}`, personId: person.id, roleKey: 'teacher', kind: 'school', startsOn: '2026-04-01', orgId: 'org_demo', schoolId: 'sch_bop' });
  }
  return signIn(person.mobile, school('teacher'));
}

function show(store: ReturnType<typeof createAppStore>, path: string, routePath: string, element: ReactNode) {
  const router = createMemoryRouter([{ path: routePath, element }], { initialEntries: [path] });
  return render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <ToastHost />
    </Provider>,
  );
}

const rulesOf = async (token: string) => ((await handleMockRequest({ method: 'GET', url: `${D}/rules`, token })) as { data: DiaryRulesResultDto }).data.rules;

describe('Behaviour log (b20)', () => {
  it('shows the tab, the tiles, the two lists and the tables for the Principal, and a month tap sets the period', async () => {
    const user = userEvent.setup();
    const { store } = await kiran();
    show(store, `${D}?tab=behaviour`, '/schools/:schoolId/diary', <DiaryOverviewPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Behaviour log' })).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Behaviour log' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Notes' })).toBeInTheDocument();
    const tiles = await screen.findByRole('list', { name: 'Totals for the period' });
    for (const label of ['Appreciation notes', 'Behaviour notes', 'Points', 'Children']) expect(within(tiles).getByText(label)).toBeInTheDocument();
    expect(screen.getByText('Points are for staff only.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download behaviour log' })).toBeInTheDocument();
    expect(screen.getByText('The file has no note text.')).toBeInTheDocument();
    for (const title of ['Most appreciated', 'Behaviour concerns', 'By division', 'By month']) expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();

    const period = screen.getByRole('combobox', { name: 'Period' }) as HTMLSelectElement;
    expect(period.value).toBe('');
    const taps = screen.getAllByRole('button', { name: /^Show / });
    await user.click(taps[0]!);
    await waitFor(() => expect((screen.getByRole('combobox', { name: 'Period' }) as HTMLSelectElement).value).toMatch(/^month:\d{4}-\d{2}$/));
    expect(screen.getAllByRole('button', { name: 'Clear filters' }).length).toBeGreaterThan(0);
  });

  it('shows the log to a Coordinator with the scope line, and a class teacher on its own page without the tab strip or Download', async () => {
    const { store } = await anjali();
    const first = show(store, `${D}?tab=behaviour`, '/schools/:schoolId/diary', <DiaryOverviewPage />);
    expect(await screen.findByText(/Your scope/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download behaviour log' })).toBeInTheDocument();
    first.unmount();

    const teacher = await classTeacherOf('2-A');
    show(teacher.store, `${D}/behaviour`, '/schools/:schoolId/diary/behaviour', <BehaviourLogPage />);
    expect(await screen.findByRole('list', { name: 'Totals for the period' })).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Download behaviour log' })).not.toBeInTheDocument();
    expect(screen.getByText(/download the log/i)).toBeInTheDocument();
    expect(screen.getByText(/Your division/)).toBeInTheDocument();
  });

  it('says the log is switched off, with a link to the Diary rules for the Principal', async () => {
    const k = await kiran();
    const cur = await rulesOf(k.token);
    await handleMockRequest({ method: 'PUT', url: `${D}/rules`, token: k.token, body: { ...cur, behaviourLogOn: false } });
    show(k.store, `${D}/behaviour`, '/schools/:schoolId/diary/behaviour', <BehaviourLogPage />);
    expect(await screen.findByText('The behaviour log is switched off.')).toBeInTheDocument();
    expect(screen.getByText('The Principal can turn it on in the Diary rules.')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Diary rules' })).toBeInTheDocument();
  });
});

describe('Diary rules: the Behaviour log switch (Q10)', () => {
  it('can be changed and saved by the Principal', async () => {
    const user = userEvent.setup();
    const k = await kiran();
    show(k.store, `${D}/rules`, '/schools/:schoolId/diary/rules', <DiaryRulesPage />);
    const sw = await screen.findByRole('switch', { name: 'Behaviour log' });
    expect(sw).toBeEnabled();
    expect(sw).toBeChecked();
    await user.click(sw);
    await user.click(screen.getByRole('button', { name: 'Save rules' }));
    expect(await screen.findByText('Diary rules saved')).toBeInTheDocument();
    expect((await rulesOf(k.token)).behaviourLogOn).toBe(false);
    expect(screen.getByText(/The behaviour log is off/)).toBeInTheDocument();
  });
});

describe('Home cards of notes to parents (b21)', () => {
  it('shows the Principal this month’s figures and the notes waiting for approval', async () => {
    const { store } = await kiran();
    show(store, '/', '/', <NotesHomeCards />);
    expect(await screen.findByRole('heading', { name: /^Notes to parents, / })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /this month: \d+ appreciation, \d+ behaviour/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /waiting for approval|No note is waiting for approval/ })).toBeInTheDocument();
  });

  it('shows a Coordinator the notes to check and a teacher the notes waiting for a reply', async () => {
    const c = await anjali();
    const first = show(c.store, '/', '/', <NotesHomeCards />);
    expect(await screen.findByRole('heading', { name: 'Notes to check' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /waiting for your check|No notes are waiting for your check/ })).toHaveAttribute('href', `${D}?tab=check`);
    expect(screen.queryByRole('heading', { name: 'Notes to parents' })).not.toBeInTheDocument();
    first.unmount();

    const t = await classTeacherOf('2-A');
    show(t.store, '/', '/', <NotesHomeCards />);
    expect(await screen.findByRole('heading', { name: 'Notes to parents' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Notes to check' })).not.toBeInTheDocument();
  });

  it('shows a parent one line per child with a new note, linking to the notes, and no points', async () => {
    const { store } = await nirav();
    show(store, '/', '/', <NewNotesHomeCard />);
    expect(await screen.findByRole('heading', { name: 'New notes' })).toBeInTheDocument();
    expect(screen.getAllByText(/^\d+ new notes?$/).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Open notes' })).toHaveAttribute('href', '/parent/diary/notes');
    expect(screen.queryByText(/point/i)).not.toBeInTheDocument();
  });
});
