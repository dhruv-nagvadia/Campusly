import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { ExamListDto, FormulaOverviewDto } from '@/api/dto/exams';
import { createAppStore } from '@/app/store';
import { ToastHost } from '@/components/ui';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '@/mock';
import { pinWorkingDay } from '@/test/pinWorkingDay';
import { ExamListPage } from './pages/ExamListPage';
import { ExamSettingsPage } from './pages/ExamSettingsPage';
import { ExamSetupPage } from './pages/ExamSetupPage';
import { GradingScalesPage } from './pages/GradingScalesPage';
import { TermFormulaPage } from './pages/TermFormulaPage';

/** Flow 15a-1 screens a1 to a6 rendered against the simulated server. */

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
const isha = () => signIn('9825050001', school('teacher'));

function show(store: ReturnType<typeof createAppStore>, path: string, routePath: string, element: ReactNode) {
  const router = createMemoryRouter([{ path: routePath, element }], { initialEntries: [path] });
  return render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <ToastHost />
    </Provider>,
  );
}

const list = async (token: string) => ((await handleMockRequest({ method: 'GET', url: `${S}/exams`, token })) as { data: ExamListDto }).data;

describe('a1 exam list and a3 dialogs', () => {
  it('shows the tiles, the order of work and the exams to the Principal', async () => {
    const { store, token } = await kiran();
    const data = await list(token);
    expect(data.items.length).toBeGreaterThan(0);
    show(store, `${S}/exams`, '/schools/:schoolId/exams', <ExamListPage />);
    // The heading is first drawn by the loading state and then redrawn; check the one that is there when the wait ends.
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Exams' })).toBeInTheDocument(), { timeout: 5000 });
    expect(await screen.findByRole('button', { name: /^Planned, \d+ exams?$/ }, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByRole('list', { name: 'Order of work' }, { timeout: 5000 })).toBeInTheDocument();
    expect((await screen.findAllByText(data.items[0]?.name ?? '', {}, { timeout: 5000 })).length).toBeGreaterThan(0);
    expect(await screen.findByRole('tab', { name: 'Grading scales' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Export CSV' })).toBeInTheDocument();
  });

  it('opens the board pack dialog with the starter note and writes nothing', async () => {
    const { store, token } = await kiran();
    const before = (await list(token)).items.length;
    show(store, `${S}/exams`, '/schools/:schoolId/exams', <ExamListPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Use board pack' }, { timeout: 5000 }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Starter list. Confirm with a school before launch.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Create exams' })).toBeDisabled();
    expect((await list(token)).items.length).toBe(before);
  });

  it('shows a teacher the list with Add exam disabled and no setup tabs', async () => {
    const { store } = await isha();
    show(store, `${S}/exams`, '/schools/:schoolId/exams', <ExamListPage />);
    expect(await screen.findByRole('button', { name: 'Add exam' }, { timeout: 5000 })).toBeDisabled();
    expect(screen.queryByRole('tab', { name: 'Grading scales' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();
  });
});

describe('a2 exam setup', () => {
  it('opens a saved exam with its papers and enables Save only after a change', async () => {
    const { store, token } = await kiran();
    const exam = (await list(token)).items[0];
    if (!exam) throw new Error('no exam in the seed');
    show(store, `${S}/exams/${exam.id}`, '/schools/:schoolId/exams/:examId', <ExamSetupPage />);
    expect(await screen.findByRole('heading', { level: 1, name: exam.name }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Papers' })).toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
    const name = screen.getByLabelText(/^Name/);
    await userEvent.type(name, ' B');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
  });

  it('shows the empty form for a new exam', async () => {
    const { store } = await kiran();
    show(store, `${S}/exams/new`, '/schools/:schoolId/exams/new', <ExamSetupPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Add exam' }, { timeout: 5000 })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter the exam name.')).toBeInTheDocument();
    expect(screen.getByText('Choose a term.')).toBeInTheDocument();
  });
});

describe('a4 grading scales', () => {
  it('lists the scales and opens the editor with the bands', async () => {
    const { store } = await kiran();
    show(store, `${S}/exams/grading`, '/schools/:schoolId/exams/grading', <GradingScalesPage />);
    const cards = await screen.findByRole('list', { name: 'Grading scales' }, { timeout: 5000 });
    await userEvent.click(within(cards).getAllByRole('button')[0] as HTMLElement);
    expect(await screen.findByRole('list', { name: 'Bands' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('opens the Add a scale dialog with the starter note', async () => {
    const { store } = await kiran();
    show(store, `${S}/exams/grading`, '/schools/:schoolId/exams/grading', <GradingScalesPage />);
    await screen.findByRole('heading', { level: 1, name: 'Grading scales' }, { timeout: 5000 });
    await userEvent.click(await screen.findByRole('button', { name: 'Add a scale' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Starter list. Confirm with a school before launch.')).toBeInTheDocument();
    expect(within(dialog).getByRole('list', { name: 'Starter scales' })).toBeInTheDocument();
  });
});

describe('a5 term formula', () => {
  it('shows the group chips, the term tabs and the weight line', { timeout: 20000 }, async () => {
    const { store, token } = await kiran();
    const overview = ((await handleMockRequest({ method: 'GET', url: `${S}/exams/formula/overview`, token })) as { data: FormulaOverviewDto }).data;
    const withFormula = overview.groups.find((g) => g.tabs.some((t) => t.status !== 'none'));
    const tab = withFormula?.tabs.find((t) => t.status !== 'none');
    if (!withFormula || !tab) throw new Error('no formula in the seed');
    show(store, `${S}/exams/formula?group=${withFormula.group.id}&term=${tab.termId ?? 'year'}`, '/schools/:schoolId/exams/formula', <TermFormulaPage />);
    expect(await screen.findByRole('list', { name: 'Exam groups' }, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText(/^Weights add up to/, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add line' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Calculator' })).toBeInTheDocument();
  });
});

describe('a6 exam settings', () => {
  it('shows the groups, the exam cell, the rules and the summary to the Principal', async () => {
    const { store } = await kiran();
    show(store, `${S}/exams/settings`, '/schools/:schoolId/exams/settings', <ExamSettingsPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Exam settings' }, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Exam groups' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Exam cell' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'In short' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save settings' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save groups' })).toBeDisabled();
    await userEvent.clear(screen.getByLabelText(/^Date sheet notice/));
    await userEvent.type(screen.getByLabelText(/^Date sheet notice/), '9');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save settings' })).toBeEnabled());
  });
});
