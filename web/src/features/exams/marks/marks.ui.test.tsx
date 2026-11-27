import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { MarksProgressDto, MarksSheetRowDto } from '@/api/dto/marks';
import { createAppStore } from '@/app/store';
import { ToastHost } from '@/components/ui';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '@/mock';
import { dayOf } from '@/mock/collectionService';
import { ownerOf } from '@/mock/marksCore';
import { pinWorkingDay } from '@/test/pinWorkingDay';
import { MarkSheetPage } from './pages/MarkSheetPage';
import { MarksClassViewPage } from './pages/MarksClassViewPage';
import { MarksProgressPage } from './pages/MarksProgressPage';
import { MyMarksPage } from './pages/MyMarksPage';
import { MarksHomeCards } from './parts/MarksHomeCards';

/** Flow 15b-1 screens b1, b3, b4, b6, b7, b14 and b15 rendered against the simulated server. */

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

const S = '/schools/sch_bop';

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

function show(store: ReturnType<typeof createAppStore>, path: string, routePath: string, element: ReactNode) {
  const router = createMemoryRouter([{ path: routePath, element }], { initialEntries: [path] });
  return render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <ToastHost />
    </Provider>,
  );
}

/** A sheet row of the seeded Periodic Test 1 of Class 7 (the Principal reads the board). */
async function findRow(token: string, division: string, subject: string): Promise<{ row: MarksSheetRowDto; examId: string }> {
  const first = ((await handleMockRequest({ method: 'GET', url: `${S}/marks/progress`, token })) as { data: MarksProgressDto }).data;
  for (const e of first.exams) {
    const board = ((await handleMockRequest({ method: 'GET', url: `${S}/marks/progress`, token, params: { examId: e.id } })) as { data: MarksProgressDto }).data;
    const row = board.rows.find((r) => r.divisionLabel === division && r.subjectName === subject);
    if (row) return { row, examId: e.id };
  }
  throw new Error(`no ${division} ${subject} sheet in the seed`);
}

/** Signs in as the teacher who owns a sheet (the allocation row of the seed). */
async function teacherOf(sheetId: string) {
  const db = getDb();
  const sheet = db.markSheets.find((s) => s.id === sheetId);
  if (!sheet) throw new Error('no such sheet');
  const owner = ownerOf(db, sheet, dayOf(Date.now()));
  const person = db.people.find((p) => p.id === owner.personId);
  if (!person) throw new Error('no owner for the sheet');
  return signIn(person.mobile, school('teacher'));
}

describe('b1 progress board', () => {
  it('shows the board with the counts, the class buttons and the sheets to the Principal', async () => {
    const { store, token } = await kiran();
    const { examId } = await findRow(token, '7-A', 'English');
    show(store, `${S}/exams/marks?exam=${examId}`, '/schools/:schoolId/exams/marks', <MarksProgressPage />);
    expect(await screen.findByRole('list', { name: 'Sheets by status' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Marks entry' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Classes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open marks entry' })).toBeInTheDocument();
    expect((await screen.findAllByRole('link', { name: /^Open 7-A English$/ })).length).toBeGreaterThan(0);
    expect(screen.getByText('Averages and Check flags are for staff only. Nothing here is shown to parents.')).toBeInTheDocument();
  });

  it('sends a submitted sheet back with a note', async () => {
    const { store, token } = await kiran();
    const { row, examId } = await findRow(token, '7-A', 'English');
    show(store, `${S}/exams/marks?exam=${examId}`, '/schools/:schoolId/exams/marks', <MarksProgressPage />);
    const buttons = await screen.findAllByRole('button', { name: 'Send 7-A English back' }, { timeout: 5000 });
    await userEvent.click(buttons[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Send back' })).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText(/^What should the teacher correct/), 'Please recheck question 3.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send back' }));
    expect(await screen.findByText('Sheet sent back to the teacher.')).toBeInTheDocument();
    const after = ((await handleMockRequest({ method: 'GET', url: `${S}/marks/sheets/${row.sheetId}`, token })) as { data: { status: string } }).data;
    expect(after.status).toBe('draft');
  });
});

describe('b2 extend the deadline', () => {
  it('moves the deadline of the open classes and says so', async () => {
    const { store, token } = await kiran();
    const { examId } = await findRow(token, '7-A', 'English');
    show(store, `${S}/exams/marks?exam=${examId}&panel=extend`, '/schools/:schoolId/exams/marks', <MarksProgressPage />);
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 5000 });
    expect(await within(dialog).findByRole('heading', { name: 'Extend the deadline' })).toBeInTheDocument();
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Extend deadline' }));
    expect(await within(dialog).findByText(/^The deadline is now /, undefined, { timeout: 5000 })).toBeInTheDocument();
  });
});

describe('b3 my marks entry', () => {
  it('lists the teacher own sheets with the button for each state', async () => {
    const { token } = await kiran();
    const { row } = await findRow(token, '7-A', 'Hindi');
    const { store } = await teacherOf(row.sheetId);
    show(store, `${S}/exams/marks/mine`, '/schools/:schoolId/exams/marks/mine', <MyMarksPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Marks entry' }, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Continue, 7-A Hindi' }, { timeout: 5000 })).toBeInTheDocument();
  });
});

describe('b4 marks grid', () => {
  it('lets the owner type, shows a wrong mark and saves a draft', async () => {
    const { token } = await kiran();
    const { row } = await findRow(token, '7-A', 'Hindi');
    const { store } = await teacherOf(row.sheetId);
    show(store, `${S}/exams/marks/sheets/${row.sheetId}`, '/schools/:schoolId/exams/marks/sheets/:sheetId', <MarkSheetPage />);
    expect(await screen.findByRole('heading', { level: 1, name: '7-A Hindi' }, { timeout: 5000 })).toBeInTheDocument();
    const inputs = (await screen.findAllByRole('textbox')) as HTMLInputElement[];
    const empty = inputs.find((i) => !i.disabled && !i.readOnly && i.value === '');
    if (!empty) throw new Error('no empty cell in the draft sheet');
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled();
    await userEvent.type(empty, '999');
    await userEvent.tab();
    expect(await screen.findByText(/"999" is not valid/)).toBeInTheDocument();
    await userEvent.clear(empty);
    await userEvent.type(empty, '5');
    expect(await screen.findByText('1 change not saved')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Draft saved')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('1 change not saved')).not.toBeInTheDocument());
  });

  it('asks for the students without marks before it submits a draft', async () => {
    const { token } = await kiran();
    const { row } = await findRow(token, '7-A', 'Hindi');
    const { store } = await teacherOf(row.sheetId);
    show(store, `${S}/exams/marks/sheets/${row.sheetId}`, '/schools/:schoolId/exams/marks/sheets/:sheetId', <MarkSheetPage />);
    await screen.findByRole('heading', { level: 1, name: '7-A Hindi' }, { timeout: 5000 });
    await userEvent.click(await screen.findByRole('button', { name: 'Submit' }));
    expect(await screen.findByText(/^\d+ students? (has|have) no marks\. Fill them or save as draft\.$/)).toBeInTheDocument();
  });

  it('asks the Principal for a reason before the first save on behalf of a teacher', async () => {
    const { store, token } = await kiran();
    const { row } = await findRow(token, '7-A', 'Hindi');
    show(store, `${S}/exams/marks/sheets/${row.sheetId}`, '/schools/:schoolId/exams/marks/sheets/:sheetId', <MarkSheetPage />);
    await screen.findByRole('heading', { level: 1, name: '7-A Hindi' }, { timeout: 5000 });
    const inputs = (await screen.findAllByRole('textbox')) as HTMLInputElement[];
    const empty = inputs.find((i) => !i.disabled && !i.readOnly && i.value === '');
    if (!empty) throw new Error('no empty cell in the draft sheet');
    await userEvent.type(empty, '4');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: /^Entering marks for/ })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Continue' })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Late entry' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Draft saved')).toBeInTheDocument();
    expect(await screen.findByText(/^Entered by .+ for .+/)).toBeInTheDocument();
  });

  it('shows the history of a submitted sheet in a drawer', async () => {
    const { store, token } = await kiran();
    const { row } = await findRow(token, '7-A', 'Mathematics');
    show(store, `${S}/exams/marks/sheets/${row.sheetId}?panel=history`, '/schools/:schoolId/exams/marks/sheets/:sheetId', <MarkSheetPage />);
    const drawer = await screen.findByRole('dialog', undefined, { timeout: 5000 });
    expect(within(drawer).getByRole('heading', { name: 'Sheet history' })).toBeInTheDocument();
    expect(await within(drawer).findByText('Submitted')).toBeInTheDocument();
  });
});

describe('b5 import', () => {
  it('reads a file and puts the marks in the grid as a draft', async () => {
    const { token } = await kiran();
    const { row } = await findRow(token, '7-A', 'Hindi');
    const owner = await teacherOf(row.sheetId);
    const template = ((await handleMockRequest({ method: 'GET', url: `${S}/marks/sheets/${row.sheetId}/import-template`, token: owner.token })) as { data: { csv: string } }).data.csv;
    const lines = template.split(/\r?\n/).filter((l) => l !== '');
    const first = lines[1]?.split(',') ?? [];
    // The last column is the first component: fill the first student with a mark.
    first[first.length - 1] = '7';
    const csv = [lines[0], first.join(','), ...lines.slice(2)].join('\n');
    show(owner.store, `${S}/exams/marks/sheets/${row.sheetId}?panel=import`, '/schools/:schoolId/exams/marks/sheets/:sheetId', <MarkSheetPage />);
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 5000 });
    expect(within(dialog).getByRole('button', { name: /^Download the template for / })).toBeInTheDocument();
    const input = dialog.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, new File([csv], 'marks.csv', { type: 'text/csv' }));
    await userEvent.click(await within(dialog).findByRole('button', { name: /^Import \d+ rows?$/ }));
    expect(await within(dialog).findByText(/read from marks\.csv\. Check them, then submit\./)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('b7 class view', () => {
  it('shows the sheets of a division and the student-wise table to the Principal', async () => {
    const { store, token } = await kiran();
    const { row, examId } = await findRow(token, '7-A', 'English');
    show(store, `${S}/exams/marks/class/${row.divisionId}?exam=${examId}`, '/schools/:schoolId/exams/marks/class/:divisionId', <MarksClassViewPage />);
    expect(await screen.findByRole('heading', { level: 1, name: '7-A marks' }, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Sheets of 7-A' })).toBeInTheDocument();
    expect(screen.getAllByRole('table').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Print' })).toBeInTheDocument();
  });
});

describe('b14 Home cards', () => {
  it('shows the Pending sheets card to the Principal', async () => {
    const { store } = await kiran();
    show(store, '/', '/', <MarksHomeCards schoolId="sch_bop" />);
    const card = await screen.findByRole('region', { name: 'Pending sheets' }, { timeout: 5000 });
    expect(within(card).getByRole('link', { name: /^See progress of / })).toBeInTheDocument();
  });

  it('shows the Marks to enter card to a teacher with sheets', async () => {
    const { token } = await kiran();
    const { row } = await findRow(token, '7-A', 'Hindi');
    const { store } = await teacherOf(row.sheetId);
    show(store, '/', '/', <MarksHomeCards schoolId="sch_bop" />);
    const card = await screen.findByRole('region', { name: 'Marks to enter' }, { timeout: 5000 });
    expect(within(card).getByText(/sheets? to enter for/)).toBeInTheDocument();
  });
});
