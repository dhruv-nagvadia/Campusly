import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { ResultsBoardDto, ResultsClassRowDto, ResultsDivisionRowDto, ResultsTrackerDto, RechecksDto } from '@/api/dto/results';
import type { GuardianDto } from '@/api/dto/students';
import { createAppStore } from '@/app/store';
import { ToastHost } from '@/components/ui';
import { RESULT_RANK_NOTE, RESULTS_ERRORS, RESULTS_TEXTS } from '@/domain/results';
import { HomePage } from '@/features/home/HomePage';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '@/mock';
import { RechecksPage } from './pages/RechecksPage';
import { ResultSettingsPage } from './pages/ResultSettingsPage';
import { ResultsBoardPage } from './pages/ResultsBoardPage';
import { ResultsTrackerPage } from './pages/ResultsTrackerPage';
import { GuardianResultsLimitControl } from './parts/GuardianResultsLimitControl';

/**
 * Flow 15c-1 UI, group `15c-1-ui`: the staff screens of results to parents (c1 board and its dialogs, c3 settings, c6 tracker, c7 re-checks, c11 guardian limit and
 * c12 Home cards) rendered against the simulated server. The clock is Wednesday 21 Oct 2026, 10:00 school time (the seed is relative to it).
 * In jsdom the CSS-module media queries do not apply, so the table and the phone cards are both in the page: queries are scoped or take the first match.
 */

const NOW = new Date('2026-10-21T10:00:00+05:30');
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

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
  vi.useRealTimers();
});

const S = '/schools/sch_bop';
const R = `${S}/results`;
const E = `${S}/exams/results`;
const WAIT = { timeout: 8000 };

// The real seed holds the 15c-1 demo (9-A Published, 9-B Awaiting). The board and tracker tests start from the seed without it (Class 9 locked, nothing published, the
// 15b-2 change waiting); the tests that need a published result and the parent login use the real seed.
let bare = true;
const withDemo = (): void => {
  beforeAll(() => {
    bare = false;
  });
  afterAll(() => {
    bare = true;
  });
};
beforeEach(() => {
  vi.setSystemTime(NOW);
  setMockLatency(0, 0);
  useFreshMockDb({ resultsDemo: !bare });
}, 90_000);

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

/** The marks change that waits since 15b-2 holds 9-A back (RS3); the board tests that publish a whole class decide it first. */
async function settleChange(): Promise<void> {
  const k = await kiran();
  for (const r of getDb().approvalRequests.filter((v) => v.action === 'marks_change' && (v.status === 'Pending' || v.status === 'Info requested'))) {
    await handleMockRequest({ method: 'POST', url: `/approvals/${r.id}/approve`, token: k.token, body: { note: 'Checked.' } });
  }
}

const kiran = () => signIn('9825030001', (w) => w.roleKey === 'principal' && w.school?.id === 'sch_bop');
/** Anjali Mehta, Coordinator of Classes 6 to 10: a member of the exam cell for Class 9, not the Principal. */
const sunil = () => signIn('9825030006', (w) => w.roleKey === 'coordinator' && w.school?.id === 'sch_bop');
const PARENT_MOBILE = '9825070099';
const ritu = () => signIn(PARENT_MOBILE, (w) => w.roleKey === 'parent');

function show(store: ReturnType<typeof createAppStore>, path: string, routePath: string, element: ReactNode) {
  const router = createMemoryRouter([{ path: routePath, element }], { initialEntries: [path] });
  const view = render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <ToastHost />
    </Provider>,
  );
  return { ...view, router };
}

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string } } };
async function get<T>(token: string, url: string, params?: Record<string, string>): Promise<T> {
  const res = (await handleMockRequest({ method: 'GET', url, token, ...(params ? { params } : {}) })) as Res;
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}`);
  return res.data as T;
}
async function send(token: string, method: string, url: string, body: unknown): Promise<Res> {
  return (await handleMockRequest({ method, url, token, body })) as Res;
}
const ok = (r: Res): boolean => !('error' in r);

/** The board of the first exam, and the first class (or division) whose `can` has the wanted flag; the seed decides which. */
async function boardWith(token: string, pick: (c: ResultsClassRowDto) => boolean): Promise<{ board: ResultsBoardDto; examId: string; row: ResultsClassRowDto }> {
  const board = await get<ResultsBoardDto>(token, R);
  for (const exam of board.exams) {
    const b = await get<ResultsBoardDto>(token, R, { examId: exam.id });
    const row = b.classes.find(pick);
    if (row) return { board: b, examId: exam.id, row };
  }
  throw new Error('no class row in the seed matches');
}

const divisionOf = (row: ResultsClassRowDto, pick: (d: ResultsDivisionRowDto) => boolean): ResultsDivisionRowDto => {
  const d = row.divisions.find(pick);
  if (!d) throw new Error(`no division of ${row.label} matches`);
  return d;
};

describe('c1 board and its dialogs', () => {
  beforeEach(settleChange, 30_000);

  it('shows the counts and the class table, with the button reasons from the server', async () => {
    const { store, token } = await kiran();
    const board = await get<ResultsBoardDto>(token, R);
    show(store, E, '/schools/:schoolId/exams/results', <ResultsBoardPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Results to parents' }, WAIT)).toBeInTheDocument();
    const counts = await screen.findByRole('list', { name: 'Classes by status' }, WAIT);
    expect(within(counts).getByText('Published')).toBeInTheDocument();
    expect(within(counts).getByText('Not published')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Classes/ })).toBeInTheDocument();
    const first = board.classes[0];
    if (!first) throw new Error('the seed has no class on the board');
    expect((await screen.findAllByText(first.label, undefined, WAIT)).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: `Preview ${first.label}` }).length).toBeGreaterThan(0);
  });

  it('lets the exam cell send a class for approval and then shows it as Awaiting Principal', async () => {
    const k = await kiran();
    // The exam cell can send only when the school asks for approval (the default).
    expect(ok(await send(k.token, 'PUT', `${R}/settings`, { values: { approvalRequired: true } }))).toBe(true);
    const { store, token } = await sunil();
    const { examId, row } = await boardWith(token, (c) => c.can.send);
    show(store, `${E}?exam=${examId}`, '/schools/:schoolId/exams/results', <ResultsBoardPage />);
    const buttons = await screen.findAllByRole('button', { name: `Send ${row.label} for approval` }, WAIT);
    await userEvent.click(buttons[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', undefined, WAIT);
    expect(within(dialog).getByRole('heading', { name: new RegExp(`^Send .* results for ${row.label} to the Principal\\?$`) })).toBeInTheDocument();
    expect(within(dialog).getByText('Divisions included')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send for approval' }));
    expect(await screen.findByText(/^Sent to the Principal/, undefined, WAIT)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), WAIT);
    await waitFor(() => expect(screen.getAllByText('Awaiting Principal').length).toBeGreaterThan(1), WAIT);
  });

  it('lets the Principal publish a class now', async () => {
    const { store, token } = await kiran();
    const { examId, row } = await boardWith(token, (c) => c.can.publish && c.status === 'not_published');
    show(store, `${E}?exam=${examId}`, '/schools/:schoolId/exams/results', <ResultsBoardPage />);
    const buttons = await screen.findAllByRole('button', { name: `Publish ${row.label}` }, WAIT);
    await userEvent.click(buttons[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', undefined, WAIT);
    expect(within(dialog).getByRole('heading', { name: new RegExp(`^Publish .* results for ${row.label}\\?$`) })).toBeInTheDocument();
    expect(within(dialog).getByText(/Marks are not in the message\./)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Schedule instead' })).toBeEnabled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Publish now' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), WAIT);
    await waitFor(() => expect(screen.getAllByText('Published').length).toBeGreaterThan(1), WAIT);
  });

  it('refuses a time in the past when scheduling and says so on the date field', async () => {
    const { store, token } = await kiran();
    const { examId, row } = await boardWith(token, (c) => c.can.schedule);
    show(store, `${E}?exam=${examId}&panel=schedule&class=${row.classId}`, '/schools/:schoolId/exams/results', <ResultsBoardPage />);
    const dialog = await screen.findByRole('dialog', undefined, WAIT);
    expect(within(dialog).getByRole('heading', { name: new RegExp(`^Schedule .* results for ${row.label}$`) })).toBeInTheDocument();
    const date = within(dialog).getByLabelText(/^Date/);
    await userEvent.clear(date);
    await userEvent.type(date, '2026-10-21');
    const time = within(dialog).getByLabelText(/^Time/);
    await userEvent.clear(time);
    await userEvent.type(time, '08:00');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Schedule' }));
    expect((await within(dialog).findAllByText(RESULTS_ERRORS.TIME_IN_PAST.message, undefined, WAIT)).length).toBeGreaterThan(0);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('asks for a reason of 5 to 200 characters before a published result is withdrawn', async () => {
    const k = await kiran();
    const { examId, row } = await boardWith(k.token, (c) => c.can.publish && c.status === 'not_published');
    expect(ok(await send(k.token, 'POST', `${R}/publish`, { examId, classId: row.classId, clientRequestId: 'req_test_publish_1' }))).toBe(true);
    const board = await get<ResultsBoardDto>(k.token, R, { examId });
    const published = board.classes.find((c) => c.classId === row.classId);
    const division = published ? divisionOf(published, (d) => d.can.withdraw) : null;
    if (!division) throw new Error('the published class has no division to withdraw');
    show(k.store, `${E}?exam=${examId}&panel=withdraw&class=${division.classId}&division=${division.divisionId}`, '/schools/:schoolId/exams/results', <ResultsBoardPage />);
    const dialog = await screen.findByRole('dialog', undefined, WAIT);
    expect(within(dialog).getByRole('heading', { name: `Withdraw results of ${division.label}?` })).toBeInTheDocument();
    const go = within(dialog).getByRole('button', { name: 'Withdraw' });
    expect(go).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText(/^Why are you withdrawing/), 'abc');
    expect(go).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText(/^Why are you withdrawing/), 'de, a wrong total was found');
    expect(go).toBeEnabled();
    await userEvent.click(go);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), WAIT);
    await waitFor(() => expect(screen.getAllByText('Withdrawn').length).toBeGreaterThan(0), WAIT);
  });
});

describe('c3 what parents see', () => {
  it('shows the form disabled with the reason to the exam cell', async () => {
    const { store } = await sunil();
    show(store, `${E}/settings`, '/schools/:schoolId/exams/results/settings', <ResultSettingsPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'What parents see' }, WAIT)).toBeInTheDocument();
    expect(await screen.findByText(RESULTS_TEXTS.principalOnlySettings, undefined, WAIT)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'Class average' })).toBeDisabled();
    expect(screen.getByLabelText(/^Re-check window/)).toBeDisabled();
  });

  it('lets the Principal switch rank on, shows the live preview and the rank note, and saves', async () => {
    const { store } = await kiran();
    show(store, `${E}/settings`, '/schools/:schoolId/exams/results/settings', <ResultSettingsPage />);
    const save = await screen.findByRole('button', { name: 'Save' }, WAIT);
    expect(save).toBeEnabled();
    const rank = screen.getByRole('switch', { name: 'Rank' });
    expect(screen.getByText(RESULT_RANK_NOTE)).toBeInTheDocument();
    const preview = screen.getByRole('complementary', { name: 'What parents will see' });
    expect(within(preview).queryByText(RESULT_RANK_NOTE)).not.toBeInTheDocument();
    await userEvent.click(rank);
    expect(within(preview).getByText(RESULT_RANK_NOTE)).toBeInTheDocument();
    await userEvent.click(save);
    expect(await screen.findByText(/^What parents see is saved\./, undefined, WAIT)).toBeInTheDocument();
  });

  it('marks a bad number on its field and keeps Save off', async () => {
    const { store } = await kiran();
    show(store, `${E}/settings`, '/schools/:schoolId/exams/results/settings', <ResultSettingsPage />);
    const window = await screen.findByLabelText(/^Re-check window/, undefined, WAIT);
    await userEvent.clear(window);
    await userEvent.type(window, '99');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(await screen.findByText(/^Fix the marked fields/)).toBeInTheDocument();
  });
});

describe('c6 acknowledgement tracker', () => {
  beforeEach(settleChange, 30_000);

  /** A published division of the demo class teacher's exam, so the tracker has rows. */
  async function publishedDivision(token: string): Promise<{ examId: string; division: ResultsDivisionRowDto }> {
    const { examId, row } = await boardWith(token, (c) => c.can.publish && c.status === 'not_published');
    expect(ok(await send(token, 'POST', `${R}/publish`, { examId, classId: row.classId, clientRequestId: 'req_test_publish_tracker' }))).toBe(true);
    const board = await get<ResultsBoardDto>(token, R, { examId });
    const done = board.classes.find((c) => c.classId === row.classId);
    if (!done) throw new Error('the class vanished from the board');
    return { examId, division: divisionOf(done, (d) => d.status === 'published') };
  }

  it('lists the students with their state, filters Not acknowledged, and sends a reminder', async () => {
    const { store, token } = await kiran();
    const { examId, division } = await publishedDivision(token);
    show(store, `${E}/tracker/${division.divisionId}?exam=${examId}`, '/schools/:schoolId/exams/results/tracker/:divisionId', <ResultsTrackerPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Result tracker' }, WAIT)).toBeInTheDocument();
    const counts = await screen.findByRole('list', { name: 'Students by state' }, WAIT);
    const filter = within(counts).getByRole('button', { name: /^Not acknowledged, \d+$/ });
    await userEvent.click(filter);
    expect(filter).toHaveAttribute('aria-pressed', 'true');
    const remind = screen.getByRole('button', { name: /^Remind/ });
    if ((remind as HTMLButtonElement).disabled) {
      // The reminder starts a few days after publishing: the reason is on the button.
      expect(remind).toHaveAttribute('title');
      return;
    }
    await userEvent.click(remind);
    const dialog = await screen.findByRole('dialog', undefined, WAIT);
    expect(within(dialog).getByText(/The message has no marks in it\./)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send reminder' }));
    expect(await screen.findByText(/^Reminder sent/, undefined, WAIT)).toBeInTheDocument();
  });

  it('marks a student informed in person with a date', async () => {
    const { store, token } = await kiran();
    const { examId, division } = await publishedDivision(token);
    const tracker = await get<ResultsTrackerDto>(token, `${R}/tracker`, { examId, divisionId: division.divisionId });
    const student = tracker.rows.find((r) => r.can.informed);
    if (!student) throw new Error('no student can be marked informed');
    show(store, `${E}/tracker/${division.divisionId}?exam=${examId}`, '/schools/:schoolId/exams/results/tracker/:divisionId', <ResultsTrackerPage />);
    const buttons = await screen.findAllByRole('button', { name: `Mark ${student.name} informed` }, WAIT);
    await userEvent.click(buttons[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', undefined, WAIT);
    expect(within(dialog).getByRole('heading', { name: `Mark ${student.name} as informed` })).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/^Date/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: /^(Save|Mark informed|Done)/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), WAIT);
    await waitFor(() => expect(screen.getAllByText(/^Informed in person|^Printed copy given/).length).toBeGreaterThan(0), WAIT);
  });
});

describe('c7 re-check requests', () => {
  withDemo();
  /** The demo parent asks for a re-check of the first result, so the teacher has something to answer. */
  async function askRecheck(): Promise<void> {
    const p = await ritu();
    const list = await get<{ items: { publicationId: string }[]; childId: string | null }>(p.token, '/parent/exams/results');
    const item = list.items[0];
    if (!item || !list.childId) throw new Error('the demo parent has no result');
    const view = await get<{ subjects: { subjectId: string }[] }>(p.token, `/parent/exams/results/${item.publicationId}`, { childId: list.childId });
    const subject = view.subjects[0];
    if (!subject) throw new Error('the result has no subject');
    const res = await send(p.token, 'POST', `/parent/exams/results/${item.publicationId}/recheck`, { childId: list.childId, subjectId: subject.subjectId, reason: 'Please add up the marks again.', clientRequestId: 'req_test_recheck_1' });
    expect(ok(res)).toBe(true);
  }

  it('lists the open requests and answers one with a reply of 1 to 500 characters', async () => {
    await askRecheck();
    const { store, token } = await kiran();
    const before = await get<RechecksDto>(token, `${R}/rechecks`);
    const row = before.items.find((r) => r.can.reply);
    if (!row) throw new Error('no re-check can be answered');
    show(store, `${E}/rechecks`, '/schools/:schoolId/exams/results/rechecks', <RechecksPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Re-check requests' }, WAIT)).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: /^Open/ }, WAIT)).toBeInTheDocument();
    const buttons = await screen.findAllByRole('button', { name: `Reply to ${row.no}` }, WAIT);
    await userEvent.click(buttons[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', undefined, WAIT);
    expect(within(dialog).getByRole('heading', { name: `Reply to re-check ${row.no}` })).toBeInTheDocument();
    const go = within(dialog).getByRole('button', { name: 'Send reply' });
    expect(go).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText(/^Your reply/), 'The marks were added again and are correct.');
    expect(go).toBeEnabled();
    await userEvent.click(go);
    expect(await screen.findByText('Reply sent to the parent.', undefined, WAIT)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), WAIT);
  });
});

describe('c11 guardian result access', () => {
  withDemo();
  /** The demo parent's family: a student and the guardian row as the Family tab would hand it to the control. */
  function family(): { studentId: string; studentName: string; guardian: GuardianDto } {
    const d = getDb();
    const g = d.guardians.find((v) => v.mobile === PARENT_MOBILE);
    const kid = d.students.find((s) => g && s.familyId === g.familyId);
    if (!g || !kid) throw new Error('the demo family is not in the seed');
    const guardian = { id: g.id, name: 'Ritu Bhansali', resultsLimit: null } as unknown as GuardianDto;
    return { studentId: kid.id, studentName: kid.firstName, guardian };
  }

  it('opens a reason drawer, checks the length and sends the request for approval', async () => {
    const { store } = await kiran();
    const f = family();
    show(store, `${S}/students/${f.studentId}`, '/schools/:schoolId/students/:studentId', <GuardianResultsLimitControl schoolId="sch_bop" studentId={f.studentId} studentName={f.studentName} guardian={f.guardian} />);
    const toggle = await screen.findByRole('switch', { name: 'No access to results' }, WAIT);
    expect(toggle).not.toBeChecked();
    expect(screen.getByText('Results access: Allowed')).toBeInTheDocument();
    await userEvent.click(toggle);
    const drawer = await screen.findByRole('dialog', undefined, WAIT);
    await userEvent.type(within(drawer).getByLabelText(/^Reason/), 'Short');
    await userEvent.click(within(drawer).getByRole('button', { name: 'Send for approval' }));
    expect(await within(drawer).findByText(/^Say why \(10 to 200 characters\)\./)).toBeInTheDocument();
    await userEvent.type(within(drawer).getByLabelText(/^Reason/), ' and written, as per the court order.');
    await userEvent.click(within(drawer).getByRole('button', { name: 'Send for approval' }));
    expect(await screen.findByText(/^Sent to the (Principal|Trustee)/, undefined, WAIT)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), WAIT);
  });

  it('draws nothing for a role the server sends no limit to', async () => {
    const { store } = await kiran();
    const f = family();
    const plain = { ...f.guardian } as Record<string, unknown>;
    delete plain.resultsLimit;
    show(store, `${S}/students/${f.studentId}`, '/schools/:schoolId/students/:studentId', <GuardianResultsLimitControl schoolId="sch_bop" studentId={f.studentId} studentName={f.studentName} guardian={plain as unknown as GuardianDto} />);
    await waitFor(() => expect(screen.queryByRole('switch', { name: 'No access to results' })).not.toBeInTheDocument());
  });
});

describe('c12 Home cards', () => {
  it('shows the Principal the results waiting for a decision', async () => {
    const k = await kiran();
    const c = await sunil();
    expect(ok(await send(k.token, 'PUT', `${R}/settings`, { values: { approvalRequired: true } }))).toBe(true);
    const { examId, row } = await boardWith(c.token, (v) => v.can.send);
    expect(ok(await send(c.token, 'POST', `${R}/send`, { examId, classId: row.classId, clientRequestId: 'req_test_send_home' }))).toBe(true);
    show(k.store, '/', '/', <HomePage />);
    const card = await screen.findByRole('region', { name: 'Results waiting' }, WAIT);
    expect(within(card).getByText(/publish requests? waits? for you\./)).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Open publish requests' })).toHaveAttribute('href', expect.stringContaining('type=results'));
  });

  it('shows the exam cell the classes ready to publish', async () => {
    const { store } = await sunil();
    show(store, '/', '/', <HomePage />);
    const card = await screen.findByRole('region', { name: 'Results to publish' }, WAIT);
    expect(within(card).getByRole('link', { name: /^Open results of / })).toBeInTheDocument();
  });

  describe('for a parent', () => {
    withDemo();

    it('shows a parent a New result card with a link to it', async () => {
      const { store } = await ritu();
      show(store, '/', '/', <HomePage />);
      const card = await screen.findByRole('region', { name: 'New result' }, WAIT);
      expect(within(card).getByRole('link', { name: 'See the result' })).toHaveAttribute('href', expect.stringContaining('/parent/exams/results'));
    });
  });
});
