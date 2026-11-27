import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { MarksModerationDto, MarksProgressDto, MarksRegisterDto } from '@/api/dto/marks';
import { createAppStore } from '@/app/store';
import { ToastHost } from '@/components/ui';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '@/mock';
import { pinWorkingDay } from '@/test/pinWorkingDay';
import { MarkSheetPage } from './pages/MarkSheetPage';
import { MarksModerationPage } from './pages/MarksModerationPage';
import { MarksProgressPage } from './pages/MarksProgressPage';
import { MarksRegisterPage } from './pages/MarksRegisterPage';
import { MarksSettingsPage } from './pages/MarksSettingsPage';

/** Flow 15b-2 screens b8 (lock, unlock), b9 (request a change), b11 (grace), b12 (register) and b13 (settings) against the simulated server. */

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
const M = `${S}/marks`;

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

const kiran = () => signIn('9825030001', (w) => w.roleKey === 'principal' && w.school?.id === 'sch_bop');

function show(store: ReturnType<typeof createAppStore>, path: string, routePath: string, element: ReactNode) {
  const router = createMemoryRouter([{ path: routePath, element }], { initialEntries: [path] });
  return render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <ToastHost />
    </Provider>,
  );
}

const get = async <T,>(token: string, url: string, params?: Record<string, string>): Promise<T> => ((await handleMockRequest({ method: 'GET', url, token, params })) as { data: T }).data;

/** The demo exam of Classes 9 and 10 that has Class 9 locked (Periodic Test 1), and its sheet of 9-A Mathematics. */
async function lockedExam(token: string) {
  const board = await get<MarksProgressDto>(token, `${M}/progress`);
  const exam = board.exams.find((e) => e.name === 'Periodic Test 1' && e.classLabels.includes('Class 9'));
  if (!exam) throw new Error('no Periodic Test 1 of Class 9 in the seed');
  const all = await get<MarksProgressDto>(token, `${M}/progress`, { examId: exam.id, all: 'true' });
  const sheet = all.rows.find((r) => r.divisionLabel === '9-A' && r.subjectName === 'Mathematics');
  if (!sheet) throw new Error('no 9-A Mathematics sheet in the seed');
  return { exam, sheet, classes: all.classes };
}

describe('b11 grace marks', () => {
  it('lists the papers just under the pass mark and gives grace to a chosen one', async () => {
    const { store, token } = await kiran();
    const { exam } = await lockedExam(token);
    const before = await get<MarksModerationDto>(token, `${M}/moderation`, { examId: exam.id });
    show(store, `${S}/exams/marks/moderation?exam=${exam.id}`, '/schools/:schoolId/exams/marks/moderation', <MarksModerationPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Grace marks' }, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText(before.limitText)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Register' })).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: 'Papers within the grace limit of the pass mark' });
    expect(within(table).getByText('+1 grace')).toBeInTheDocument();
    const give = screen.getByRole('button', { name: /^Give grace to selected \(0\)$/ });
    expect(give).toBeDisabled();
    const boxes = within(table).getAllByRole('checkbox', { name: /^Select .+, Mathematics$/ }).filter((b) => !(b as HTMLInputElement).disabled);
    expect(boxes.length).toBeGreaterThan(0);
    await userEvent.click(boxes[0] as HTMLElement);
    await userEvent.click(await screen.findByRole('button', { name: /^Give grace to selected \(1\)$/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Give grace to 1 paper?' })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Give grace' }));
    expect(await screen.findByText(/^Grace given on 1 paper\./)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(within(screen.getByRole('table', { name: 'Papers within the grace limit of the pass mark' })).getAllByText(/^\+\d grace$/).length).toBeGreaterThan(1));
  });

  it('removes a grace with a note and keeps the record', async () => {
    const { store, token } = await kiran();
    const { exam } = await lockedExam(token);
    show(store, `${S}/exams/marks/moderation?exam=${exam.id}`, '/schools/:schoolId/exams/marks/moderation', <MarksModerationPage />);
    const table = await screen.findByRole('table', { name: 'Papers within the grace limit of the pass mark' }, { timeout: 5000 });
    await userEvent.click(within(table).getByRole('button', { name: 'Remove grace' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Remove this grace?' })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove grace' }));
    expect(await screen.findByText(/^Grace removed\./)).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Grace record' })).toBeInTheDocument();
    expect(screen.getByText('Removed')).toBeInTheDocument();
  });
});

describe('b12 register', () => {
  it('shows a column per paper with the total, the grace and the status of each student', async () => {
    const { store, token } = await kiran();
    const { exam } = await lockedExam(token);
    const reg = await get<MarksRegisterDto>(token, `${M}/register`, { examId: exam.id });
    const nineA = reg.divisions.find((d) => d.label === '9-A');
    if (!nineA) throw new Error('no 9-A in the register');
    show(store, `${S}/exams/marks/register?exam=${exam.id}&division=${nineA.id}`, '/schools/:schoolId/exams/marks/register', <MarksRegisterPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Marks register' }, { timeout: 5000 })).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: 'Marks register of 9-A' });
    expect(await within(table).findByRole('columnheader', { name: /Mathematics/ })).toBeInTheDocument();
    expect(await screen.findByText('+1 grace')).toBeInTheDocument();
    expect(await screen.findByText('Locked')).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Class summary by subject' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Export' })).toBeInTheDocument();
  });
});

describe('b13 settings', () => {
  it('shows a preview, refuses a grace limit over 5 and saves a change', async () => {
    const { store } = await kiran();
    show(store, `${S}/exams/marks/settings`, '/schools/:schoolId/exams/marks/settings', <MarksSettingsPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Marks settings' }, { timeout: 5000 })).toBeInTheDocument();
    const limit = await screen.findByLabelText(/^Grace limit/);
    const save = screen.getByRole('button', { name: 'Save settings' });
    expect(save).toBeDisabled();
    await userEvent.clear(limit);
    await userEvent.type(limit, '9');
    expect(await screen.findByText('Use a whole number from 0 to 5.')).toBeInTheDocument();
    expect(save).toBeDisabled();
    await userEvent.clear(limit);
    await userEvent.type(limit, '3');
    const preview = screen.getByRole('complementary', { name: 'What these settings mean' });
    expect(within(preview).getByText(/^Grace of up to 3 marks/)).toBeInTheDocument();
    expect(save).toBeEnabled();
    await userEvent.click(save);
    expect(await screen.findByText('Marks settings saved.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save settings' })).toBeDisabled());
  });

  it('shows the settings read only to an exam cell member who is not the Principal, with the reason', async () => {
    const { store } = await signIn('9825030005', (w) => w.school?.id === 'sch_bop');
    show(store, `${S}/exams/marks/settings`, '/schools/:schoolId/exams/marks/settings', <MarksSettingsPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Marks settings' }, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText('Only the Principal changes marks settings.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Save settings' })).toBeDisabled();
    expect(screen.getByLabelText(/^Grace limit/)).toBeDisabled();
  });
});

describe('b8 lock and unlock', () => {
  it('lists the classes of the exam, says what blocks the open one and unlocks a locked class with a reason', async () => {
    const { store, token } = await kiran();
    const { exam } = await lockedExam(token);
    show(store, `${S}/exams/marks?exam=${exam.id}&panel=lock`, '/schools/:schoolId/exams/marks', <MarksProgressPage />);
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 5000 });
    expect(await within(dialog).findByRole('heading', { name: 'Lock marks for Periodic Test 1?' })).toBeInTheDocument();
    const list = await within(dialog).findByRole('list', { name: 'Classes of the exam' });
    expect(within(list).getByText('Locked')).toBeInTheDocument();
    expect(within(list).getByText(/^Class 10, \d+ of \d+ sheets submitted$/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^Lock 0 classes$/ })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Unlock Class 9' }));
    const unlock = await screen.findByRole('dialog', { name: 'Unlock Class 9?' });
    const go = within(unlock).getByRole('button', { name: 'Unlock' });
    expect(go).toBeDisabled();
    await userEvent.type(within(unlock).getByLabelText(/^Why are you unlocking/), 'A question paper was marked twice.');
    expect(go).toBeEnabled();
    await userEvent.click(go);
    expect(await screen.findByText('Class 9 is unlocked. Teachers can edit the marks again.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('b1 board gaps from 15b-1', () => {
  it('tells exams with the same name apart in the picker and filters by status over every page', async () => {
    const { store, token } = await kiran();
    const { exam } = await lockedExam(token);
    show(store, `${S}/exams/marks?exam=${exam.id}&status=locked`, '/schools/:schoolId/exams/marks', <MarksProgressPage />);
    const picker = (await screen.findByLabelText('Exam', undefined, { timeout: 5000 })) as HTMLSelectElement;
    const labels = [...picker.options].map((o) => o.textContent);
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels.some((l) => /Periodic Test 1, .*Class 9/.test(l ?? ''))).toBe(true);
    const cards = screen.getByRole('list', { name: 'Sheets by status' });
    expect(within(cards).getByRole('button', { name: /^Locked, \d+$/ })).toHaveAttribute('aria-pressed', 'true');
    expect((await screen.findAllByRole('link', { name: /^Open 9-A Mathematics$/ })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: /^Open 10-A / })).not.toBeInTheDocument();
  });
});

describe('b9 request a change', () => {
  it('lists the waiting change on a locked sheet and sends a new request', async () => {
    const { store, token } = await kiran();
    const { sheet } = await lockedExam(token);
    show(store, `${S}/exams/marks/sheets/${sheet.sheetId}?panel=change`, '/schools/:schoolId/exams/marks/sheets/:sheetId', <MarkSheetPage />);
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 5000 });
    expect(within(dialog).getByRole('heading', { name: 'Request a change to a locked mark' })).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Current mark')).toBeDisabled();
    const send = within(dialog).getByRole('button', { name: 'Send request' });
    expect(send).toBeDisabled();
    const student = within(dialog).getByLabelText(/^Student/) as HTMLSelectElement;
    const options = [...student.options].filter((o) => o.value !== '');
    // the demo already holds a waiting change for the 7th student of the sheet: pick the first one
    await userEvent.selectOptions(student, options[0]!.value);
    await userEvent.type(within(dialog).getByLabelText(/^New mark/), '19');
    await userEvent.type(within(dialog).getByLabelText(/^Why is the mark changing/), 'The total was added up wrong.');
    expect(send).toBeEnabled();
    await userEvent.click(send);
    expect(await screen.findByText(/^Sent to (the |a )?(Principal|Trustee) \(REQ-\d+\)$/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const changes = await screen.findByRole('region', { name: 'Marks changes of this sheet' });
    expect(within(changes).getAllByText('Pending').length).toBeGreaterThanOrEqual(2);
  });

  it('refuses a new mark that is the same as the old one', async () => {
    const { store, token } = await kiran();
    const { sheet } = await lockedExam(token);
    show(store, `${S}/exams/marks/sheets/${sheet.sheetId}?panel=change`, '/schools/:schoolId/exams/marks/sheets/:sheetId', <MarkSheetPage />);
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 5000 });
    const student = within(dialog).getByLabelText(/^Student/) as HTMLSelectElement;
    const options = [...student.options].filter((o) => o.value !== '');
    await userEvent.selectOptions(student, options[0]!.value);
    const current = (within(dialog).getByLabelText('Current mark') as HTMLInputElement).value;
    await userEvent.type(within(dialog).getByLabelText(/^New mark/), current);
    await userEvent.tab();
    expect(await within(dialog).findByText('The new mark is the same as the old mark.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Send request' })).toBeDisabled();
  });
});
