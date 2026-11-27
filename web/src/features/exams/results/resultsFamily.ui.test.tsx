import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { ResultRemarksDto, ResultViewDto, ResultsBoardDto, ResultsFamilyListDto } from '@/api/dto/results';
import { createAppStore } from '@/app/store';
import { ToastHost } from '@/components/ui';
import { RESULTS_TEXTS } from '@/domain/results';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '@/mock';
import { ParentResultPage, ParentResultsPage, StudentResultPage, StudentResultsPage } from '../sheet/pages/FamilyResultsPages';
import { ResultRemarksPage } from './pages/ResultRemarksPage';
import { ResultPreviewDialog } from './parts/ResultPreviewDialog';
import { ResultView, type ResultViewer } from './parts/ResultView';

/**
 * Flow 15c-1 screens c2 (preview), c5 (subject remarks), c9 (parent results) and c10 (student results) rendered against the simulated server. The clock is Wednesday
 * 21 Oct 2026, 10:00 school time (the seed is relative to it).
 */

const NOW = new Date('2026-10-21T10:00:00+05:30');
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

// The pages use a data router. Its navigations build a `Request` with jsdom's AbortSignal, which Node's own `Request` refuses: drop the signal for this file.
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
const WAIT = { timeout: 8000 };

beforeEach(() => {
  vi.setSystemTime(NOW);
  setMockLatency(0, 0);
  useFreshMockDb();
}, 60_000);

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

const kiran = () => signIn('9825030001', (w) => w.roleKey === 'principal' && w.school?.id === 'sch_bop');
// the demo parent of Class 9-A (Ritu Bhansali), added by the results demo of the seed
const PARENT_MOBILE = '9825070099';
const ritu = () => signIn(PARENT_MOBILE, (w) => w.roleKey === 'parent');
const rituStudent = () => signIn(PARENT_MOBILE, (w) => w.roleKey === 'student');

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

/** The list of the demo parent (Ritu Bhansali): the first result of her child in 9-A, the one with the "New" tag. */
async function firstResult(token: string): Promise<{ list: ResultsFamilyListDto; pid: string; childId: string }> {
  const list = await get<ResultsFamilyListDto>(token, '/parent/exams/results');
  const item = list.items.find((i) => i.isNew) ?? list.items[0];
  if (!item || !list.childId) throw new Error('the demo parent has no result');
  return { list, pid: item.publicationId, childId: list.childId };
}

/** A second child in the family of the demo parent (a copy of the first), so the child tabs appear. */
function addSibling(): string {
  const d = getDb();
  const kid = d.students.find((s) => d.guardians.some((g) => g.mobile === PARENT_MOBILE && g.familyId === s.familyId))!;
  const en = d.enrolments.find((v) => v.studentId === kid.id && v.status === 'active')!;
  const copy = { ...kid, id: 'stu_test_sibling', admissionNo: 'TEST-SIB-1', firstName: 'Riya' };
  d.students.push(copy);
  d.enrolments.push({ ...en, id: 'enr_test_sibling', studentId: copy.id, roll: 99 });
  return copy.id;
}

const setSettings = async (token: string, values: Record<string, unknown>) => send(token, 'PUT', `${R}/settings`, { values });

describe('c9 parent results list', () => {
  it('lists the published results with the New tag, the headline and the Exams tab link', async () => {
    const { store } = await ritu();
    show(store, '/parent/exams/results', '/parent/exams/results', <ParentResultsPage />);
    const list = await screen.findByRole('list', { name: 'Results' }, WAIT);
    expect(screen.getByRole('heading', { level: 1, name: 'Results' })).toBeInTheDocument();
    expect(within(list).getAllByText(RESULTS_TEXTS.newResult).length).toBeGreaterThan(0);
    expect(within(list).getAllByRole('link').length).toBeGreaterThan(0);
  });

  it('shows a tab for each child and switches the list when another child is chosen', async () => {
    const sibling = addSibling();
    const { store } = await ritu();
    const view = show(store, '/parent/exams/results', '/parent/exams/results', <ParentResultsPage />);
    const tabs = await screen.findByRole('tablist', { name: 'Choose a child' }, WAIT);
    const tab = within(tabs).getByRole('tab', { name: /Riya/ });
    expect(within(tabs).getAllByRole('tab').length).toBe(2);
    await userEvent.click(tab);
    await waitFor(() => expect(view.router.state.location.search).toBe(`?child=${sibling}`));
    await waitFor(() => expect(within(screen.getByRole('tablist', { name: 'Choose a child' })).getByRole('tab', { name: /Riya/ })).toHaveAttribute('aria-selected', 'true'));
  });

  it('says in one sentence that a limited guardian has no results here', async () => {
    const d = getDb();
    const g = d.guardians.find((v) => v.mobile === PARENT_MOBILE)!;
    g.resultsBlocked = { reason: 'Written instruction', by: 'Test', byPersonId: 'test', at: Date.now() };
    const { store } = await ritu();
    show(store, '/parent/exams/results', '/parent/exams/results', <ParentResultsPage />);
    expect(await screen.findByText(RESULTS_TEXTS.limited, undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Results' })).not.toBeInTheDocument();
  });
});

describe('c9 one result', () => {
  it('draws the subject table with the columns the settings switch on, and the progress block', async () => {
    const { store, token } = await ritu();
    const { pid, childId } = await firstResult(token);
    show(store, `/parent/exams/results/${pid}?child=${childId}`, '/parent/exams/results/:publicationId', <ParentResultPage />);
    const table = await screen.findByRole('table', { name: 'Subject results' }, WAIT);
    const heads = within(table).getAllByRole('columnheader').map((h) => h.textContent);
    expect(heads).toEqual(expect.arrayContaining(['Subject', 'Marks', 'Percent', 'Grade']));
    expect(heads).not.toContain('Highest');
    expect(screen.getByRole('heading', { level: 2, name: /Periodic Test 1/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: RESULTS_TEXTS.progressTitle })).toBeInTheDocument();
  });

  it('hides the marks columns when the school shows grades only, and adds Highest when it is switched on', async () => {
    const k = await kiran();
    expect('error' in (await setSettings(k.token, { show: 'grades_only' }))).toBe(false);
    const { store, token } = await ritu();
    const { pid, childId } = await firstResult(token);
    const first = show(store, `/parent/exams/results/${pid}?child=${childId}`, '/parent/exams/results/:publicationId', <ParentResultPage />);
    const table = await screen.findByRole('table', { name: 'Subject results' }, WAIT);
    const heads = within(table).getAllByRole('columnheader').map((h) => h.textContent);
    expect(heads).toContain('Grade');
    expect(heads).not.toContain('Marks');
    expect(heads).not.toContain('Percent');
    first.unmount();
    expect('error' in (await setSettings(k.token, { show: 'marks_and_grades', highestMarks: true }))).toBe(false);
    show(store, `/parent/exams/results/${pid}?child=${childId}`, '/parent/exams/results/:publicationId', <ParentResultPage />);
    const table2 = await screen.findByRole('table', { name: 'Subject results' }, WAIT);
    await waitFor(() => expect(within(table2).queryAllByRole('columnheader').map((h) => h.textContent)).toContain('Highest'));
  });

  it('acknowledges the result once and then shows who did, with no button', async () => {
    const { store, token } = await ritu();
    const { pid, childId } = await firstResult(token);
    show(store, `/parent/exams/results/${pid}?child=${childId}`, '/parent/exams/results/:publicationId', <ParentResultPage />);
    const button = await screen.findByRole('button', { name: 'Acknowledge' }, WAIT);
    await userEvent.click(button);
    expect(await screen.findByText(RESULTS_TEXTS.acknowledged, undefined, WAIT)).toBeInTheDocument();
    expect(await screen.findByText(/^Acknowledged by Ritu Bhansali on /, undefined, WAIT)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Acknowledge' })).not.toBeInTheDocument());
  });

  it('checks the reason of a re-check and then asks for it', async () => {
    const { store, token } = await ritu();
    const { pid, childId } = await firstResult(token);
    show(store, `/parent/exams/results/${pid}?child=${childId}`, '/parent/exams/results/:publicationId', <ParentResultPage />);
    const asks = await screen.findAllByRole('button', { name: /^Ask for a re-check for / }, WAIT);
    await userEvent.click(asks[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(RESULTS_TEXTS.recheckReasonHint)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
    expect(await within(dialog).findByText(/^Write what should be checked, 3 to 300 characters\./)).toBeInTheDocument();
    await userEvent.type(within(dialog).getByRole('textbox'), 'Please add up the marks again.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), WAIT);
    expect((await screen.findAllByText(RESULTS_TEXTS.recheckOpenLine, undefined, WAIT)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/^Re-check asked on .* by Ritu Bhansali/).length).toBeGreaterThan(0);
  });

  it('tells a closed re-check window in words and draws no form', async () => {
    const first = await ritu();
    const { pid, childId } = await firstResult(first.token);
    // a month later the first session has ended: sign in again
    vi.setSystemTime(new Date('2026-11-30T10:00:00+05:30'));
    const { store } = await ritu();
    show(store, `/parent/exams/results/${pid}?child=${childId}`, '/parent/exams/results/:publicationId', <ParentResultPage />);
    expect((await screen.findAllByText(/^The re-check window closed on /, undefined, WAIT)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^Ask for a re-check/ })).not.toBeInTheDocument();
  });

  it('shows only the withdrawn message, with no marks, when the school has withdrawn the result', async () => {
    const k = await kiran();
    const { store, token } = await ritu();
    const { pid, childId } = await firstResult(token);
    const res = await send(k.token, 'POST', `${R}/publications/${pid}/withdraw`, { reason: 'A mark was entered wrongly.', clientRequestId: 'test-withdraw-1' });
    expect('error' in res).toBe(false);
    show(store, `/parent/exams/results/${pid}?child=${childId}`, '/parent/exams/results/:publicationId', <ParentResultPage />);
    expect(await screen.findByText(RESULTS_TEXTS.withdrawnFamily, undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Subject results' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Acknowledge' })).not.toBeInTheDocument();
  });

  it('says a result that is not the family is not found', async () => {
    const { store } = await ritu();
    show(store, '/parent/exams/results/nope', '/parent/exams/results/:publicationId', <ParentResultPage />);
    expect(await screen.findByText('This result was not found.', undefined, WAIT)).toBeInTheDocument();
  });
});

describe('c10 student results', () => {
  it('says why a student below the chosen class sees no result', async () => {
    const k = await kiran();
    expect('error' in (await setSettings(k.token, { studentFromClass: '10' }))).toBe(false);
    const { store } = await rituStudent();
    show(store, '/student/exams/results', '/student/exams/results', <StudentResultsPage />);
    expect(await screen.findByText(RESULTS_TEXTS.studentNotYet, undefined, WAIT)).toBeInTheDocument();
  });

  it('shows the result read only: no Acknowledge, no re-check form, and the sentences that send the student to the parents', async () => {
    const k = await kiran();
    expect('error' in (await setSettings(k.token, { studentFromClass: '1' }))).toBe(false);
    const { store, token } = await rituStudent();
    const list = await get<ResultsFamilyListDto>(token, '/student/exams/results');
    const pid = list.items[0]?.publicationId;
    expect(pid).toBeTruthy();
    show(store, `/student/exams/results/${pid}`, '/student/exams/results/:publicationId', <StudentResultPage />);
    expect(await screen.findByRole('table', { name: 'Subject results' }, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Acknowledge' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Ask for a re-check/ })).not.toBeInTheDocument();
    expect(screen.getByText(RESULTS_TEXTS.studentCannotAcknowledge)).toBeInTheDocument();
    expect(screen.getAllByText('Your parents can ask for a re-check.').length).toBeGreaterThan(0);
  });
});

describe('c2 result preview', () => {
  it('shows the result as the parent sees it, with the student picker and no way to acknowledge', async () => {
    const k = await kiran();
    const board = await get<ResultsBoardDto>(k.token, R);
    const cls = board.classes.find((c) => c.locked && c.divisions.some((d) => d.can.preview));
    if (!cls || !board.exam) throw new Error('no class to preview');
    const onChange = vi.fn();
    const onClose = vi.fn();
    show(
      k.store,
      '/preview',
      '/preview',
      <ResultPreviewDialog schoolId="sch_bop" examId={board.exam.id} classId={cls.classId} divisionId={cls.divisions[0]?.divisionId} onChange={onChange} onClose={onClose} />,
    );
    const dialog = await screen.findByRole('dialog', { name: 'Result preview' }, WAIT);
    expect(await within(dialog).findByText('This is a preview. Parents see this after you publish.', undefined, WAIT)).toBeInTheDocument();
    expect(within(dialog).getByText('Preview, not published')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Acknowledge' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /^Ask for a re-check/ })).not.toBeInTheDocument();
    const picker = within(dialog).getByRole('combobox', { name: 'Student' });
    const options = within(picker).getAllByRole('option');
    expect(options.length).toBeGreaterThan(1);
    await userEvent.selectOptions(picker, options[1] as HTMLElement);
    expect(onChange).toHaveBeenCalledWith({ studentId: (options[1] as HTMLOptionElement).value });
    await userEvent.click(within(dialog).getAllByRole('button', { name: 'Close' })[0] as HTMLElement);
    expect(onClose).toHaveBeenCalled();
  });
});

/** The subjects of unpublished divisions and of published ones, as the Principal sees them. */
async function remarkSets(token: string) {
  return (await get<ResultRemarksDto>(token, `${R}/remarks`)).sets;
}

/** Sign in as the teacher of a set (the teacher is a person of the school's staff). */
async function teacherOfSet(person: { id: string }) {
  const d = getDb();
  const staff = d.staff.find((s) => s.id === person.id || s.personId === person.id);
  const who = d.people.find((p) => p.id === (staff?.personId ?? person.id));
  if (!who) throw new Error('teacher not found');
  return signIn(who.mobile, (w) => w.roleKey === 'teacher' && w.school?.id === 'sch_bop');
}

describe('c5 subject remarks', () => {
  it('lets the teacher type a remark and save it', async () => {
    const k = await kiran();
    const set = (await remarkSets(k.token)).find((s) => s.teacher && ['not_published', 'awaiting', 'scheduled'].includes(s.status));
    if (!set?.teacher) throw new Error('no open set with a teacher');
    const t = await teacherOfSet(set.teacher);
    const query = `division=${set.divisionId}&subject=${set.subjectId}`;
    show(t.store, `${S}/exams/results/remarks?${query}`, '/schools/:schoolId/exams/results/remarks', <ResultRemarksPage />);
    const box = (await screen.findAllByRole('textbox', { name: /^Remark for / }, WAIT))[0] as HTMLTextAreaElement;
    expect(screen.getByRole('button', { name: 'Save remarks' })).toBeDisabled();
    expect(screen.getByText('Nothing is changed yet.')).toBeInTheDocument();
    await userEvent.clear(box);
    await userEvent.type(box, 'Good progress in algebra.');
    expect(screen.getByText(/1 remark changed, not saved\./)).toBeInTheDocument();
    expect(screen.getByText(`25 of 200 characters`)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save remarks' }));
    expect(await screen.findByText(/^1 remark saved\./, undefined, WAIT)).toBeInTheDocument();
  });

  it('keeps the boxes read only with the reason when the result is published', async () => {
    const k = await kiran();
    const set = (await remarkSets(k.token)).find((s) => s.teacher && s.status === 'published');
    if (!set?.teacher) throw new Error('no published set with a teacher');
    const t = await teacherOfSet(set.teacher);
    show(t.store, `${S}/exams/results/remarks?division=${set.divisionId}&subject=${set.subjectId}`, '/schools/:schoolId/exams/results/remarks', <ResultRemarksPage />);
    const box = (await screen.findAllByRole('textbox', { name: /^Remark for / }, WAIT))[0] as HTMLTextAreaElement;
    expect(box).toBeDisabled();
    expect(screen.getByText(/Only the Principal can correct a remark/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save remarks' })).not.toBeInTheDocument();
  });

  it('asks the Principal for a reason before a correction to a published remark is saved', async () => {
    const k = await kiran();
    const set = (await remarkSets(k.token)).find((s) => s.status === 'published');
    if (!set) throw new Error('no published set');
    show(k.store, `${S}/exams/results/remarks?division=${set.divisionId}&subject=${set.subjectId}`, '/schools/:schoolId/exams/results/remarks', <ResultRemarksPage />);
    const box = (await screen.findAllByRole('textbox', { name: /^Remark for / }, WAIT))[0] as HTMLTextAreaElement;
    expect(box).toBeEnabled();
    await userEvent.clear(box);
    await userEvent.type(box, 'Needs to revise the last chapter.');
    await userEvent.click(screen.getByRole('button', { name: 'Save correction' }));
    expect(await screen.findByText(/^Say why you are changing it/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Reason for the change/), 'The first remark was for another student.');
    await userEvent.click(screen.getByRole('button', { name: 'Save correction' }));
    expect(await screen.findByText(/^1 remark saved\./, undefined, WAIT)).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText('Corrected').length).toBeGreaterThan(0), WAIT);
  });
});

/* ---------- ResultView with a fixed result (no server): every column, code and state of the one component ---------- */

const NO_RECHECK = { canAsk: false, reason: null, requests: [] };
function fixture(over: Partial<ResultViewDto> = {}): ResultViewDto {
  return {
    publicationId: 'pub_fixed',
    examId: 'exam_fixed',
    examName: 'Periodic Test 1',
    termName: 'Term 1',
    classLabel: 'Class 5',
    divisionLabel: '5-A',
    child: { studentId: 'stu_fixed', name: 'Aarav Sharma', roll: 12 },
    state: 'ok',
    message: null,
    version: 1,
    publishedAt: Date.parse('2026-10-14T10:00:00+05:30'),
    correctedText: null,
    show: 'marks_and_grades',
    columns: { marks: true, percent: true, grade: true, remark: true, classAverage: true, highest: false, rank: false },
    overall: { percent: 76.5, grade: 'B1', rank: null, rankOf: null },
    subjects: [
      { subjectId: 'math', subjectName: 'Mathematics', marks: 18, max: 25, percent: 72, grade: 'B2', code: null, codeText: null, remark: 'Good progress in algebra.', remarkCorrected: false, classAverage: 16.5, classHighest: null, graceText: null, correctedText: 'Corrected on 16 Oct', recheck: { canAsk: true, reason: null, requests: [] }, answerSheetId: null },
      { subjectId: 'sci', subjectName: 'Science', marks: null, max: null, percent: null, grade: null, code: 'AB', codeText: 'Absent', remark: null, remarkCorrected: false, classAverage: null, classHighest: null, graceText: null, correctedText: null, recheck: NO_RECHECK, answerSheetId: null },
      {
        subjectId: 'eng',
        subjectName: 'English',
        marks: 21,
        max: 25,
        percent: 84,
        grade: 'A2',
        code: null,
        codeText: null,
        remark: null,
        remarkCorrected: false,
        classAverage: 17,
        classHighest: null,
        graceText: null,
        correctedText: null,
        recheck: {
          canAsk: false,
          reason: 'A re-check for this subject is already open.',
          requests: [{ id: 'rc1', subjectId: 'eng', subjectName: 'English', reason: 'Please check the total.', raisedAt: Date.parse('2026-10-15T10:00:00+05:30'), raisedByName: 'Nirav Sharma', status: 'open', reply: null, answeredByName: null, answeredAt: null }],
        },
        answerSheetId: null,
      },
    ],
    trend: {
      exams: [
        { examId: 'e0', name: 'Periodic Test 1', shortName: 'PT1', publishedAt: 1 },
        { examId: 'e1', name: 'Half-yearly', shortName: 'HY', publishedAt: 2 },
      ],
      subjects: [
        {
          subjectId: 'math',
          subjectName: 'Mathematics',
          points: [
            { examId: 'e0', shortName: 'PT1', percent: 72, grade: 'B2', text: '72%' },
            { examId: 'e1', shortName: 'HY', percent: 78, grade: 'B1', text: '78%' },
          ],
          arrow: 'up',
        },
      ],
      overall: [],
    },
    acknowledgement: { acknowledged: false, byName: null, at: null, method: null, text: null, canAcknowledge: true, reason: null },
    recheck: { state: 'open', lastDay: '2026-10-17', text: 'You can ask for a re-check until 17 Oct.', what: RESULTS_TEXTS.recheckWhat },
    isNew: true,
    ...over,
  };
}

function renderView(data: ResultViewDto, viewer: ResultViewer) {
  return show(createAppStore(), '/r', '/r', <ResultView data={data} viewer={viewer} />);
}

describe('ResultView with a fixed result', () => {
  it('draws only the columns the settings switch on, a code instead of marks, the remark, the corrected tag and the progress arrow', () => {
    renderView(fixture(), 'parent');
    const table = screen.getByRole('table', { name: 'Subject results' });
    const heads = within(table).getAllByRole('columnheader').map((h) => h.textContent);
    expect(heads).toEqual(['Subject', 'Marks', 'Percent', 'Grade', 'Class average']);
    expect(within(table).getByText('18 / 25')).toBeInTheDocument();
    expect(within(table).getByText('Absent')).toBeInTheDocument();
    expect(within(table).getByText('Good progress in algebra.')).toBeInTheDocument();
    expect(within(table).getByText('Corrected on 16 Oct')).toBeInTheDocument();
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.getByText('76.5%')).toBeInTheDocument();
    expect(screen.getByText('PT1 72% then HY 78%')).toBeInTheDocument();
    expect(screen.getByText('Up from 72%')).toBeInTheDocument();
    expect(screen.queryByText(/^Rank/)).not.toBeInTheDocument();
  });

  it('draws a grade-only table when marks, percent and class figures are hidden', () => {
    const base = fixture();
    renderView(
      fixture({
        show: 'grades_only',
        columns: { ...base.columns, marks: false, percent: false, classAverage: false },
        overall: { percent: null, grade: 'B1', rank: null, rankOf: null },
        subjects: base.subjects.map((s) => ({ ...s, marks: null, max: null, percent: null, classAverage: null })),
      }),
      'parent',
    );
    const heads = within(screen.getByRole('table', { name: 'Subject results' })).getAllByRole('columnheader').map((h) => h.textContent);
    expect(heads).toEqual(['Subject', 'Grade']);
    expect(screen.queryByText('Overall percent')).not.toBeInTheDocument();
    expect(screen.getByText('Overall grade')).toBeInTheDocument();
  });

  it('shows the rank with its own note only to the preview, and only when rank is on', () => {
    const base = fixture();
    renderView(fixture({ columns: { ...base.columns, rank: true }, overall: { percent: 76.5, grade: 'B1', rank: 3, rankOf: 40 } }), 'preview');
    expect(screen.getByText('3 of 40')).toBeInTheDocument();
    expect(screen.getByText('Rank is off by default: CBSE stopped publishing merit lists in 2023.')).toBeInTheDocument();
    expect(screen.getByText('Preview, not published')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Acknowledge' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Ask for a re-check/ })).not.toBeInTheDocument();
  });

  it('checks the reason of a re-check before it is sent (3 to 300 characters) and counts the characters', async () => {
    renderView(fixture(), 'parent');
    const ask = screen.getAllByRole('button', { name: 'Ask for a re-check for Mathematics' })[0] as HTMLElement;
    await userEvent.click(ask);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Write what should be checked.')).toBeInTheDocument();
    expect(within(dialog).getByText('0 of 300 characters')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
    expect(await within(dialog).findByText('Write what should be checked, 3 to 300 characters.')).toBeInTheDocument();
    await userEvent.type(within(dialog).getByRole('textbox'), 'Add up again');
    expect(within(dialog).getByText('12 of 300 characters')).toBeInTheDocument();
    expect(within(dialog).queryByText('Write what should be checked, 3 to 300 characters.')).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the open request and the reason the button is missing, and no form for a student', () => {
    renderView(fixture(), 'student');
    expect(screen.getAllByText('Re-check asked. Waiting for the subject teacher.').length).toBeGreaterThan(0);
    expect(screen.getAllByText('A re-check for this subject is already open.').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^Ask for a re-check/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Acknowledge' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Your parents can ask for a re-check.').length).toBeGreaterThan(0);
  });

  it('shows who acknowledged and no button, and the student sentence when the student cannot', () => {
    const ack = { acknowledged: true, byName: 'Nirav', at: Date.parse('2026-10-15T10:00:00+05:30'), method: 'app' as const, text: 'Acknowledged by Nirav on 15 Oct', canAcknowledge: false, reason: null };
    const first = renderView(fixture({ acknowledgement: ack, isNew: false }), 'parent');
    expect(screen.getByText('Acknowledged by Nirav on 15 Oct')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Acknowledge' })).not.toBeInTheDocument();
    expect(screen.queryByText('New')).not.toBeInTheDocument();
    first.unmount();
    renderView(fixture({ acknowledgement: { ...ack, acknowledged: false, text: null, reason: RESULTS_TEXTS.studentCannotAcknowledge } }), 'student');
    expect(screen.getByText(RESULTS_TEXTS.studentCannotAcknowledge)).toBeInTheDocument();
  });

  it('says the window is closed or off and draws no form for either', () => {
    const closed = { state: 'closed' as const, lastDay: '2026-10-17', text: RESULTS_TEXTS.recheckClosed('17 Oct'), what: RESULTS_TEXTS.recheckWhat };
    const base = fixture();
    const first = renderView(fixture({ recheck: closed, subjects: base.subjects.map((s) => ({ ...s, recheck: { ...s.recheck, canAsk: false } })) }), 'parent');
    expect(screen.getByText('The re-check window closed on 17 Oct.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Ask for a re-check/ })).not.toBeInTheDocument();
    first.unmount();
    renderView(fixture({ recheck: { state: 'off', lastDay: null, text: RESULTS_TEXTS.recheckOff, what: RESULTS_TEXTS.recheckWhat } }), 'parent');
    expect(screen.getByText(RESULTS_TEXTS.recheckOff)).toBeInTheDocument();
  });

  it('shows only the withdrawn message for a withdrawn result', () => {
    renderView(fixture({ state: 'withdrawn', message: RESULTS_TEXTS.withdrawnFamily, subjects: [], overall: { percent: null, grade: null, rank: null, rankOf: null } }), 'parent');
    expect(screen.getByText(RESULTS_TEXTS.withdrawnFamily)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Acknowledge' })).not.toBeInTheDocument();
  });
});
