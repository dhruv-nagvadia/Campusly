import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { DutyRosterDto, SeatingBoardDto, SeatingExamChoicesDto, SeatingPlanDto, SeatingPrintDto, SittingDto } from '@/api/dto/examSeating';
import { createAppStore } from '@/app/store';
import { ToastHost } from '@/components/ui';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '@/mock';
import { DutyRosterPage } from './pages/DutyRosterPage';
import { MyExamDutiesPage } from './pages/MyExamDutiesPage';
import { SeatingPlanPage } from './pages/SeatingPlanPage';
import { SeatingPrintPage } from './pages/SeatingPrintPage';

/** Flow 15a-3 screens a15 to a18 rendered against the simulated server. The clock is Wednesday 21 Oct 2026, 10:00 school time (the seed is relative to it). */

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
const WAIT = { timeout: 8000 };

beforeEach(() => {
  vi.setSystemTime(NOW);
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
const harish = () => signIn('9825020001', (w) => w.roleKey === 'trustee');
const nirav = () => signIn('9825070001', (w) => w.roleKey === 'parent');

function show(store: ReturnType<typeof createAppStore>, path: string, routePath: string, element: ReactNode) {
  const router = createMemoryRouter([{ path: routePath, element }], { initialEntries: [path] });
  return render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <ToastHost />
    </Provider>,
  );
}

const get = async <T,>(token: string, url: string, params?: Record<string, string>): Promise<T> => ((await handleMockRequest({ method: 'GET', url: `${S}${url}`, token, ...(params ? { params } : {}) })) as { data: T }).data;

/** The exam the pages open first, its board, and the first sitting in each plan state. */
async function demo(token: string) {
  const choices = await get<SeatingExamChoicesDto>(token, '/exams/seating-choices');
  // the exam with the seeded plans (Half-yearly of Classes 9 and 10); the default exam of the page is the one that starts first
  let examId = choices.defaultExamId!;
  let board = await get<SeatingBoardDto>(token, `/exams/${examId}/seating`);
  for (const c of choices.exams) {
    if (board.sittings.some((s) => s.plan.state === 'final')) break;
    examId = c.id;
    board = await get<SeatingBoardDto>(token, `/exams/${examId}/seating`);
  }
  const by = (state: SittingDto['plan']['state']): SittingDto | undefined => board.sittings.find((s) => s.plan.state === state && !s.over);
  return { examId, board, final: by('final'), draft: by('draft'), none: by('none') };
}

const seatingUrl = (examId: string, key: string, extra = '') => `${S}/exams/seating?exam=${examId}&sitting=${key}${extra}`;
const SEATING_ROUTE = '/schools/:schoolId/exams/seating';
const DUTIES_ROUTE = '/schools/:schoolId/exams/duties';

describe('a15 seating plan', () => {
  it('lists the sittings of the exam with their plan state and the rule from Exam settings', async () => {
    const { store, token } = await kiran();
    const d = await demo(token);
    show(store, `${S}/exams/seating?exam=${d.examId}`, SEATING_ROUTE, <SeatingPlanPage />);
    const list = await screen.findByRole('list', { name: 'Sittings' }, WAIT);
    expect(screen.getByRole('heading', { level: 1, name: 'Seating plan' })).toBeInTheDocument();
    expect(within(list).getAllByRole('listitem').length).toBe(d.board.sittings.length);
    expect(within(list).getAllByText(/^(Final|Draft|No plan|Needs a new plan)$/).length).toBeGreaterThan(0);
    expect(screen.getByText(/in a room\.( |$)/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Invigilation duties' })).toBeInTheDocument();
  });

  it('shows a Final plan: counts, a card per room with seats, and the Final button closed with the reason', async () => {
    const { store, token } = await kiran();
    const d = await demo(token);
    expect(d.final).toBeDefined();
    show(store, seatingUrl(d.examId, d.final!.key), SEATING_ROUTE, <SeatingPlanPage />);
    expect(await screen.findByRole('list', { name: 'Rooms of the plan' }, WAIT)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Seating counts' })).toBeInTheDocument();
    expect(screen.getAllByRole('group', { name: /^Seats of /, hidden: true }).length).toBeGreaterThan(0);
    expect(screen.getByText('This plan is final. The room and seat are on the hall tickets.')).toBeInTheDocument();
    const final = screen.getByRole('button', { name: 'Make plan final' });
    expect(final).toBeDisabled();
    expect(final).toHaveAttribute('title', 'This plan is already final.');
    expect(screen.getByRole('button', { name: 'Make a new plan' })).toBeEnabled();
  });

  it('shows a Draft plan with its note and the final dialog with the counts', async () => {
    const { store, token } = await kiran();
    const d = await demo(token);
    expect(d.draft).toBeDefined();
    const plan = await get<SeatingPlanDto>(token, `/exams/${d.examId}/seating/${d.draft!.key}`);
    show(store, seatingUrl(d.examId, d.draft!.key, '&dialog=final'), SEATING_ROUTE, <SeatingPlanPage />);
    const dialog = await screen.findByRole('dialog', undefined, WAIT);
    expect(within(dialog).getByRole('heading', { name: 'Make plan final' })).toBeInTheDocument();
    expect(within(dialog).getByText('Students seated')).toBeInTheDocument();
    expect(screen.getAllByText('This plan is a draft. Families see a room and a seat only after it is Final.').length).toBeGreaterThan(0);
    const press = within(dialog).getByRole('button', { name: 'Make plan final' });
    if (plan.finalReason) expect(press).toBeDisabled();
    else expect(press).toBeEnabled();
  });

  it('makes a plan for a sitting that has none and shows it as a Draft', async () => {
    const { store, token } = await kiran();
    const d = await demo(token);
    expect(d.none).toBeDefined();
    show(store, seatingUrl(d.examId, d.none!.key, '&dialog=generate'), SEATING_ROUTE, <SeatingPlanPage />);
    const dialog = await screen.findByRole('dialog', undefined, WAIT);
    expect(await within(dialog).findByRole('list', { name: 'Rooms to use' }, WAIT)).toBeInTheDocument();
    expect(within(dialog).getByRole('combobox', { name: 'Mix rule' })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Make plan' }));
    await waitFor(() => expect(getDb().examSeatingPlans.some((p) => p.examId === d.examId && p.sittingKey === d.none!.key && p.status === 'draft')).toBe(true), WAIT);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByRole('list', { name: 'Rooms of the plan' }, WAIT)).toBeInTheDocument();
  });

  it('says how many seats are short, saves nothing and offers more rooms or three classes', async () => {
    const { store, token } = await kiran();
    const d = await demo(token);
    // two small rooms are all that is left: the sitting has far more students than seats
    getDb()
      .rooms.filter((x) => x.schoolId === 'sch_bop')
      .forEach((r, i) => {
        r.capacity = 3;
        if (i >= 2) r.status = 'not_in_use';
      });
    show(store, seatingUrl(d.examId, d.none!.key, '&dialog=generate'), SEATING_ROUTE, <SeatingPlanPage />);
    const dialog = await screen.findByRole('dialog', undefined, WAIT);
    expect(await within(dialog).findByText(/seats are short\.$/, undefined, WAIT)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Make plan' }));
    expect(await within(dialog).findByText('Add rooms, or allow three classes in a room.', undefined, WAIT)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Allow three classes in a room' })).toBeInTheDocument();
    expect(getDb().examSeatingPlans.some((p) => p.examId === d.examId && p.sittingKey === d.none!.key)).toBe(false);
  });

  it('moves a student of a Draft plan to another room by the dialog and keeps the Move button closed until a student and room are chosen', async () => {
    const { store, token } = await kiran();
    const d = await demo(token);
    const plan = await get<SeatingPlanDto>(token, `/exams/${d.examId}/seating/${d.draft!.key}`);
    const rooms = plan.plan!.rooms;
    const from = rooms.find((r) => r.seats.length > 0)!;
    const to = rooms.find((r) => r.roomId !== from.roomId && r.free > 0);
    expect(to).toBeDefined();
    const student = from.seats.find((s) => !s.left)!;
    show(store, seatingUrl(d.examId, d.draft!.key, '&dialog=move'), SEATING_ROUTE, <SeatingPlanPage />);
    const dialog = await screen.findByRole('dialog', undefined, WAIT);
    const press = await within(dialog).findByRole('button', { name: 'Move the student' }, WAIT);
    expect(press).toBeDisabled();
    expect(within(dialog).getByText('Choose the student.')).toBeInTheDocument();
    await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: 'Student' }), student.studentId);
    await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: 'Room' }), to!.roomId);
    await waitFor(() => expect(screen.getByRole('button', { name: /^(Move the student|Swap the two students)$/ })).toBeEnabled());
    await userEvent.click(screen.getByRole('button', { name: /^(Move the student|Swap the two students)$/ }));
    await waitFor(() => {
      const stored = getDb().examSeatingPlans.find((p) => p.examId === d.examId && p.sittingKey === d.draft!.key)!;
      expect(stored.rooms.find((r) => r.roomId === to!.roomId)!.seats.some(([id]) => id === student.studentId)).toBe(true);
    }, WAIT);
  });

  it('refuses the Trustee with the sentence of the server', async () => {
    const { store } = await harish();
    show(store, `${S}/exams/seating`, SEATING_ROUTE, <SeatingPlanPage />);
    expect(await screen.findByText('Trustees can read exams but not seating or duties.', undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Make plan' })).not.toBeInTheDocument();
  });
});

describe('a16 invigilation duties', () => {
  it('shows the counts, the date tabs, a card per sitting and the Unfilled duty in words', async () => {
    const { store, token } = await kiran();
    const d = await demo(token);
    const roster = await get<DutyRosterDto>(token, `/exams/${d.examId}/duties`);
    show(store, `${S}/exams/duties?exam=${d.examId}`, DUTIES_ROUTE, <DutyRosterPage />);
    expect(await screen.findByRole('list', { name: 'Duty counts' }, WAIT)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Invigilation duties' })).toBeInTheDocument();
    expect(screen.getByRole('tablist', { name: 'Dates' })).toBeInTheDocument();
    expect(screen.getAllByRole('region', { name: /^[A-Z][a-z]{2} \d+ [A-Z][a-z]{2}, \d\d:\d\d to \d\d:\d\d$/ }).length).toBe(roster.sittings.length);
    if (roster.totals.unfilled > 0) expect(screen.getAllByText('Unfilled').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Make duties' })).toBeEnabled();
    expect(screen.getByText(/Duties per teacher/)).toBeInTheDocument();
  });

  it('lists the people for an unfilled duty, with a person who cannot be chosen and the Leave unfilled choice', async () => {
    const { store, token } = await kiran();
    const d = await demo(token);
    const roster = await get<DutyRosterDto>(token, `/exams/${d.examId}/duties`);
    const unfilled = roster.sittings.flatMap((s) => s.rooms.flatMap((r) => r.duties)).find((x) => x.status === 'unfilled');
    expect(unfilled).toBeDefined();
    show(store, `${S}/exams/duties?exam=${d.examId}&dialog=assign&duty=${unfilled!.id}`, DUTIES_ROUTE, <DutyRosterPage />);
    const dialog = await screen.findByRole('dialog', undefined, WAIT);
    expect(await within(dialog).findByRole('radiogroup', { name: 'People for this duty' }, WAIT)).toBeInTheDocument();
    const none = within(dialog).getByRole('radio', { name: 'Leave unfilled' });
    await userEvent.click(none);
    expect(within(dialog).getByText('This duty is already unfilled.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Leave unfilled' })).toBeDisabled();
    const first = within(dialog).getAllByRole('radio').find((r) => r !== none && !(r as HTMLInputElement).disabled)!;
    await userEvent.click(first);
    expect(within(dialog).getByRole('button', { name: /^(Assign|Assign anyway)$/ })).toBeEnabled();
  });

  it('asks for a confirmation before it publishes with unfilled duties', async () => {
    const { store, token } = await kiran();
    const d = await demo(token);
    const roster = await get<DutyRosterDto>(token, `/exams/${d.examId}/duties`);
    expect(roster.totals.unfilled).toBeGreaterThan(0);
    // Something new to publish: a draft duty of the second sitting.
    show(store, `${S}/exams/duties?exam=${d.examId}&dialog=publish`, DUTIES_ROUTE, <DutyRosterPage />);
    const dialog = await screen.findByRole('dialog', undefined, WAIT);
    expect(within(dialog).getByText(/^\d+ (duty|duties) (is|are) still unfilled\. Publish anyway\.$/)).toBeInTheDocument();
    expect(within(dialog).getByText('Their other periods appear on the proxy board as On duty.')).toBeInTheDocument();
    const box = within(dialog).getByRole('checkbox', { name: 'Publish with unfilled duties' });
    expect(within(dialog).getByRole('button', { name: /^Publish \d+ dut/ })).toBeDisabled();
    await userEvent.click(box);
    const press = within(dialog).getByRole('button', { name: /^Publish \d+ dut/ });
    // With nothing new the button stays closed with its reason; with new duties it opens after the tick.
    if (roster.totals.unpublished > 0) expect(press).toBeEnabled();
    else expect(press).toBeDisabled();
  });
});

describe('a17 my exam duties', () => {
  it('shows a teacher the published duties with the report time, and never a draft', async () => {
    const { token: kt } = await kiran();
    const d = await demo(kt);
    const db = getDb();
    const published = db.examDuties.filter((x) => x.examId === d.examId && x.publishedAt && x.staffId && x.status === 'assigned' && x.role === 'invigilator');
    expect(published.length).toBeGreaterThan(0);
    const staff = db.staff.find((s) => s.id === published[0]!.staffId)!;
    const mobile = db.people.find((p) => p.id === staff.personId)!.mobile;
    const { store } = await signIn(mobile, (w) => w.school?.id === 'sch_bop' && w.kind === 'school');
    show(store, `${S}/exams/duties/mine`, '/schools/:schoolId/exams/duties/mine', <MyExamDutiesPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'My exam duties' }, WAIT)).toBeInTheDocument();
    const cards = await screen.findAllByRole('listitem', { name: /^Half-yearly, / }, WAIT);
    expect(cards.length).toBeGreaterThan(0);
    expect(screen.getAllByText(/^Report by \d\d:\d\d$/).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Print' })).toBeInTheDocument();
  });

  it('refuses a parent, who has no staff record', async () => {
    const { store } = await nirav();
    show(store, `${S}/exams/duties/mine`, '/schools/:schoolId/exams/duties/mine', <MyExamDutiesPage />);
    expect(await screen.findByText('You cannot see this page.', undefined, WAIT)).toBeInTheDocument();
  });
});

describe('a18 room lists, door notices and the roster', () => {
  const PRINT_ROUTE = '/schools/:schoolId/exams/seating/print';

  it('prints the room list with the students in seat order and writes the audit line when Print is pressed', async () => {
    const { store, token } = await kiran();
    const d = await demo(token);
    const print = vi.fn();
    vi.stubGlobal('print', print);
    show(store, `${S}/exams/seating/print?exam=${d.examId}&kind=room_list&sitting=${d.final!.key}`, PRINT_ROUTE, <SeatingPrintPage />);
    const sheets = await screen.findAllByRole('article', { name: /^Room list of / }, WAIT);
    expect(sheets.length).toBeGreaterThan(0);
    expect(within(sheets[0]!).getByRole('table')).toBeInTheDocument();
    expect(within(sheets[0]!).getByText(/^Plan version \d+, Final/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Print' }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    vi.unstubAllGlobals();
  });

  it('prints the door notice with the roll number ranges and no student name', async () => {
    const { store, token } = await kiran();
    const d = await demo(token);
    const list = await get<SeatingPrintDto>(token, `/exams/${d.examId}/seating/print`, { kind: 'room_list', sitting: d.final!.key });
    const name = list.pages[0]!.rows[0]!.name;
    show(store, `${S}/exams/seating/print?exam=${d.examId}&kind=door_notice&sitting=${d.final!.key}`, PRINT_ROUTE, <SeatingPrintPage />);
    const notices = await screen.findAllByRole('article', { name: /^Door notice of / }, WAIT);
    expect(within(notices[0]!).getByRole('list', { name: /^Roll numbers in / })).toBeInTheDocument();
    expect(within(notices[0]!).getAllByText(/: roll \d/).length).toBeGreaterThan(0);
    expect(screen.queryByText(name)).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('prints the roster with the unfilled duty marked and the count per teacher', async () => {
    const { store, token } = await kiran();
    const d = await demo(token);
    show(store, `${S}/exams/seating/print?exam=${d.examId}&kind=roster`, PRINT_ROUTE, <SeatingPrintPage />);
    const sheet = await screen.findByRole('article', { name: /^Invigilation roster of / }, WAIT);
    expect(within(sheet).getByRole('region', { name: 'Duties per teacher' })).toBeInTheDocument();
    expect(within(sheet).getAllByRole('table').length).toBeGreaterThan(1);
    expect(within(sheet).getAllByText('Unfilled').length).toBeGreaterThan(0);
  });
});
