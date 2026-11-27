import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { HallTicketDto, HallTicketsDto } from '@/api/dto/examSheet';
import { createAppStore } from '@/app/store';
import { ToastHost } from '@/components/ui';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '@/mock';
import type { ExamRecord } from '@/mock/db';
import { classId, currentYear } from '@/mock/syllabusTestKit';
import { ExamHomeCards } from './parts/ExamHomeCards';
import { DateSheetPage } from './pages/DateSheetPage';
import { ParentExamsPage, StudentExamsPage } from './pages/FamilyExamsPages';
import { HallTicketsPage } from './pages/HallTicketsPage';
import { ParentHallTicketPage, StaffHallTicketPage } from './pages/HallTicketPage';
import { PublicHallTicketCheckPage } from './pages/PublicHallTicketCheckPage';

/** Flow 15a-2 screens a7 to a14 rendered against the simulated server. The clock is Wednesday 21 Oct 2026, 10:00 school time (the seed is relative to it). */

const NOW = new Date('2026-10-21T10:00:00+05:30');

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
const nirav = () => signIn('9825070001', (w) => w.roleKey === 'parent');
const niravStudent = () => signIn('9825070001', (w) => w.roleKey === 'student');

function show(store: ReturnType<typeof createAppStore>, path: string, routePath: string, element: ReactNode) {
  const router = createMemoryRouter([{ path: routePath, element }], { initialEntries: [path] });
  return render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <ToastHost />
    </Provider>,
  );
}

const hy = (key: string): ExamRecord => getDb().exams.find((e) => e.schoolId === 'sch_bop' && e.yearId === currentYear().id && e.name === 'Half-yearly' && e.classIds.includes(classId(key)))!;

async function ticketsOf(token: string, e: ExamRecord, key: string): Promise<HallTicketsDto> {
  return ((await handleMockRequest({ method: 'GET', url: `${S}/exams/${e.id}/tickets`, token, params: { classId: classId(key) } })) as { data: HallTicketsDto }).data;
}

/** The demo has no parent login in a class with a Sent date sheet: the child of the demo parent moves to Class 7. */
function moveNiravChildToClass7(): void {
  const d = getDb();
  const kid = d.students.find((s) => d.guardians.some((g) => g.mobile === '9825070001' && g.familyId === s.familyId))!;
  const en = d.enrolments.find((v) => v.studentId === kid.id && v.yearId === currentYear().id && v.status === 'active')!;
  en.classId = classId('7');
  en.divisionId = d.divisions.find((v) => v.classId === classId('7'))!.id;
  en.roll = 99;
}

describe('a7 date sheet', () => {
  it('shows the Sent date sheet of Class 7 with its checks, the syllabus line and the changes sent', async () => {
    const { store } = await kiran();
    const e = hy('7');
    show(store, `${S}/exams/${e.id}/datesheet?class=${classId('7')}`, '/schools/:schoolId/exams/:examId/datesheet', <DateSheetPage />);
    expect(await screen.findByRole('list', { name: 'Papers of Class 7' }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Date sheet' })).toBeInTheDocument();
    expect(screen.getByRole('tablist', { name: 'Classes' })).toBeInTheDocument();
    expect(screen.getByText('Sent, version 2')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Changes sent' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Syllabus of / }).length).toBe(8);
    // Nothing is changed yet: the save button says why it cannot be pressed.
    expect(screen.getByRole('button', { name: 'Save and tell the families' })).toBeDisabled();
  });

  it('marks a typed change as not saved and asks for a reason only on a Sent sheet', async () => {
    const { store } = await kiran();
    const e = hy('7');
    show(store, `${S}/exams/${e.id}/datesheet?class=${classId('7')}`, '/schools/:schoolId/exams/:examId/datesheet', <DateSheetPage />);
    const room = (await screen.findAllByLabelText(/room$/, undefined, { timeout: 8000 }))[0] as HTMLElement;
    await userEvent.type(room, 'Hall A');
    expect(screen.getByText('Not saved')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Reason for the change/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save and tell the families' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    await waitFor(() => expect(screen.queryByText('Not saved')).not.toBeInTheDocument());
  });

  it('shows what is wrong in a Draft and keeps Send closed with the reason', async () => {
    const { store } = await kiran();
    const e = hy('5');
    show(store, `${S}/exams/${e.id}/datesheet?class=${classId('5')}`, '/schools/:schoolId/exams/:examId/datesheet', <DateSheetPage />);
    expect(await screen.findByRole('list', { name: 'Papers of Class 5' }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();
    expect(screen.getByText(/^The date sheet is a draft\. Parents cannot see it yet\./)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send to families' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('button', { name: /^Send to \d+ famil/ }, { timeout: 5000 })).toBeDisabled();
  });

  it('opens Suggest dates for a Planned class and shows the suggestion without saving it', async () => {
    const { store } = await kiran();
    const e = hy('6');
    show(store, `${S}/exams/${e.id}/datesheet?class=${classId('6')}&dialog=suggest`, '/schools/:schoolId/exams/:examId/datesheet', <DateSheetPage />);
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 8000 });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Show suggestion' }));
    expect(await within(dialog).findByRole('list', { name: 'Suggested dates' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Use these dates' })).toBeEnabled();
    expect(getDb().examDateSheets.find((s) => s.examId === e.id && s.classId === classId('6'))?.status ?? 'none').not.toBe('sent');
  });
});

describe('a10 hall tickets', () => {
  it('lists the students of Class 7 with the counts and a button to make every ticket', async () => {
    const { store } = await kiran();
    const e = hy('7');
    show(store, `${S}/exams/${e.id}/tickets?class=${classId('7')}`, '/schools/:schoolId/exams/:examId/tickets', <HallTicketsPage />);
    expect(await screen.findByRole('list', { name: 'Hall ticket counts' }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Hall tickets' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Generate for all \d+ students$/ })).toBeEnabled();
    expect(screen.getAllByRole('link', { name: /^Open the hall ticket of /, hidden: false }).length).toBeGreaterThan(0);
    expect(screen.getByRole('searchbox', { name: 'Admission number or name' })).toBeInTheDocument();
  });

  it('explains a class whose date sheet is not sent and keeps the button closed', async () => {
    const { store } = await kiran();
    const e = hy('6');
    show(store, `${S}/exams/${e.id}/tickets?class=${classId('6')}`, '/schools/:schoolId/exams/:examId/tickets', <HallTicketsPage />);
    expect(await screen.findByText(/^Hall tickets are made after the date sheet is sent/, undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Generate for all \d+ students$/ })).toBeDisabled();
  });
});

describe('a11 one hall ticket and the public check', () => {
  it('shows the papers of the date sheet and prints and logs on Print', async () => {
    const { store, token } = await kiran();
    const e = hy('7');
    const row = (await ticketsOf(token, e, '7')).rows.find((r) => r.ticketId)!;
    const print = vi.fn();
    vi.stubGlobal('print', print);
    show(store, `${S}/exams/tickets/${row.ticketId}`, '/schools/:schoolId/exams/tickets/:ticketId', <StaffHallTicketPage />);
    expect(await screen.findByRole('article', { name: `Hall ticket of ${row.name}` }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Papers of Half-yearly' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Print' }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    vi.unstubAllGlobals();
  });

  it('checks a code without a name, and refuses a wrong code', async () => {
    const { token } = await kiran();
    const e = hy('7');
    const row = (await ticketsOf(token, e, '7')).rows.find((r) => r.ticketId)!;
    const ticket = ((await handleMockRequest({ method: 'GET', url: `${S}/exams/tickets/${row.ticketId}`, token })) as { data: HallTicketDto }).data;
    const anon = createAppStore();
    const first = show(anon, `/public/hall-ticket/${ticket.code}`, '/public/hall-ticket/:token', <PublicHallTicketCheckPage />);
    expect(await screen.findByText('Genuine hall ticket', undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(row.name))).not.toBeInTheDocument();
    first.unmount();
    show(anon, '/public/hall-ticket/not-a-real-code', '/public/hall-ticket/:token', <PublicHallTicketCheckPage />);
    expect(await screen.findByText('Not a current hall ticket', undefined, { timeout: 8000 })).toBeInTheDocument();
  });
});

describe('a12 parent Exams tab', () => {
  it('shows the next exam with its papers and says when the hall ticket is not made', async () => {
    moveNiravChildToClass7();
    const { store } = await nirav();
    show(store, '/parent/exams', '/parent/exams', <ParentExamsPage />);
    expect(await screen.findByRole('list', { name: 'Papers of Half-yearly' }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Exams' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /^Half-yearly, / })).toBeInTheDocument();
    expect(screen.getByText('The hall ticket is not ready yet.')).toBeInTheDocument();
  });

  it('opens the hall ticket of the child once the school has made it', async () => {
    moveNiravChildToClass7();
    const k = await kiran();
    const e = hy('7');
    await handleMockRequest({ method: 'POST', url: `${S}/exams/${e.id}/tickets/generate`, token: k.token, body: { classIds: [classId('7')] } });
    const { store, token } = await nirav();
    const family = ((await handleMockRequest({ method: 'GET', url: '/parent/exams', token, params: { peek: '1' } })) as { data: { exam: { ticket: { ticketId: string | null } } } }).data;
    const ticketId = family.exam.ticket.ticketId;
    expect(ticketId).toBeTruthy();
    show(store, `/parent/exams/tickets/${ticketId}`, '/parent/exams/tickets/:ticketId', <ParentHallTicketPage />);
    expect(await screen.findByRole('article', undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download' })).toBeInTheDocument();
  });

  it('shows the sentence of a student whose date sheet is shared with the parents', async () => {
    moveNiravChildToClass7();
    getDb().examSettings.find((s) => s.schoolId === 'sch_bop')!.values.studentFromClass = '8';
    const { store } = await niravStudent();
    show(store, '/student/exams', '/student/exams', <StudentExamsPage />);
    expect(await screen.findByText('Your date sheet is shared with your parents.', undefined, { timeout: 8000 })).toBeInTheDocument();
  });
});

describe('a14 Home cards', () => {
  it('shows the exam card to the Principal with the line of the exam and a link to the date sheet', async () => {
    const { store } = await kiran();
    show(store, '/home', '/home', <ExamHomeCards schoolId="sch_bop" />);
    expect(await screen.findByRole('region', { name: 'Exams and date sheets' }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Open the date sheet of / })).toBeInTheDocument();
  });

  it('shows the parent the next exam and leaves the card out for a student', async () => {
    moveNiravChildToClass7();
    const parent = await nirav();
    const first = show(parent.store, '/home', '/home', <ExamHomeCards schoolId="" />);
    expect(await screen.findByRole('region', { name: 'Next exam' }, { timeout: 8000 })).toBeInTheDocument();
    first.unmount();
    const student = await niravStudent();
    show(student.store, '/home', '/home', <ExamHomeCards schoolId="" />);
    await waitFor(() => expect(screen.queryByRole('region')).not.toBeInTheDocument());
  });
});
