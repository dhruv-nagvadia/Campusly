import { DEMO_OTP } from '@/mock/data/accounts';
import { AARAV, INSTALMENTS, RECEIPTS, UPCOMING } from '@/mock/data/family';
import { db } from '@/mock/db';
import { MockHttpError } from '@/mock/mockError';
import type { MockHandler, MockRequest } from '@/mock/types';
import type { RequestOtpBody, RequestOtpResponse, VerifyOtpBody, VerifyOtpResponse } from '@/redux/api/auth/types';
import type { DiaryFeed, HomeworkEntry, MarkHomeworkBody, NoteEntry } from '@/redux/api/diary/types';
import type { FeesSummary } from '@/redux/api/fees/types';
import type { HomeSummary } from '@/redux/api/home/types';
import type { MarkCircularReadBody, MessagesSummary } from '@/redux/api/messages/types';
import { formatRupees } from '@/utils/formatRupees';
import { formatShortDate } from '@/utils/formatDate';
import { maskMobile } from '@/utils/formatMobile';

const requireAccount = () => {
  const account = db.currentAccount();
  if (!account) throw new MockHttpError(401, 'Your session has ended. Please sign in again.');
  return account;
};

const homework = () => db.diary.filter((entry): entry is HomeworkEntry => entry.kind === 'homework');
const notes = () => db.diary.filter((entry): entry is NoteEntry => entry.kind === 'note');
const unreadCirculars = () => db.circulars.filter((circular) => !circular.read).length;
const unreadNotes = () => notes().filter((note) => !note.read).length;

const fees = (): FeesSummary => {
  const dueNow = INSTALMENTS.filter((item) => item.status === 'due' || item.status === 'overdue');
  return {
    student: AARAV,
    totalDue: dueNow.reduce((sum, item) => sum + item.amount, 0),
    nextDueDate: dueNow.map((item) => item.dueDate).sort()[0] ?? null,
    paidThisYear: RECEIPTS.reduce((sum, receipt) => sum + receipt.amount, 0),
    instalments: INSTALMENTS,
    receipts: RECEIPTS,
  };
};

const home = (): HomeSummary => {
  const account = requireAccount();
  const feeSummary = fees();
  const pending = homework().filter((item) => !item.done);
  const unread = unreadCirculars();
  const nextEvent = UPCOMING.find((event) => event.id === 'evt_annual');
  return {
    greetingName: account.user.name.split(' ')[0],
    initials: account.user.initials,
    schoolName: account.user.schoolName,
    unreadCount: unread + unreadNotes(),
    peopleTitle: 'Your children',
    people: [
      {
        id: AARAV.id,
        name: 'Aarav Sharma',
        initials: 'AS',
        detail: 'Class 5-A · Roll 12',
        status: { label: 'Present today', tone: 'success', icon: 'checkmark-circle-outline' },
      },
    ],
    cards: [
      {
        id: 'fees',
        title: 'Fees due',
        value: feeSummary.totalDue > 0 ? formatRupees(feeSummary.totalDue) : 'All paid',
        detail: feeSummary.nextDueDate ? `Term 2 · due ${formatShortDate(feeSummary.nextDueDate)}` : 'Nothing due now',
        tone: feeSummary.totalDue > 0 ? 'warning' : 'success',
        icon: 'cash-outline',
        target: 'Fees',
      },
      { id: 'attendance', title: 'Attendance', value: '96%', detail: 'This month', tone: 'success', icon: 'calendar-outline' },
      {
        id: 'homework',
        title: 'Homework',
        value: pending.length > 0 ? `${pending.length} due` : 'All done',
        detail: pending.length > 0 ? pending.map((item) => item.subject).join(', ') : 'Nothing pending',
        tone: 'info',
        icon: 'book-outline',
        target: 'Diary',
      },
      {
        id: 'circulars',
        title: 'Circulars',
        value: unread > 0 ? `${unread} new` : 'All read',
        detail: nextEvent ? `Annual Day on ${formatShortDate(nextEvent.startsAt)}` : 'No new circulars',
        tone: 'purple',
        icon: 'megaphone-outline',
        target: 'Messages',
      },
    ],
    upcoming: UPCOMING,
  };
};

const routes: Record<string, MockHandler> = {
  'POST /auth/otp': (body): RequestOtpResponse => {
    const { mobile } = body as RequestOtpBody;
    if (!db.findAccount(mobile)) {
      throw new MockHttpError(404, 'This mobile number is not registered with your school.');
    }
    return { maskedMobile: maskMobile(mobile), demoCode: DEMO_OTP };
  },
  'POST /auth/verify': (body): VerifyOtpResponse => {
    const { mobile, code } = body as VerifyOtpBody;
    const account = db.findAccount(mobile);
    if (!account) throw new MockHttpError(404, 'This mobile number is not registered with your school.');
    if (code !== DEMO_OTP) throw new MockHttpError(422, 'That code is not right. Check the SMS and try again.');
    db.signIn(mobile);
    return { token: `demo-token-${account.user.id}`, user: account.user };
  },
  'POST /auth/logout': () => {
    db.signOut();
    return { ok: true };
  },
  'GET /home': () => home(),
  'GET /fees': (): FeesSummary => {
    requireAccount();
    return fees();
  },
  'GET /diary': (): DiaryFeed => {
    requireAccount();
    const entries = [...db.diary].sort((a, b) => b.postedAt.localeCompare(a.postedAt));
    return { entries, unreadNotes: unreadNotes() };
  },
  'POST /diary/homework/done': (body) => {
    requireAccount();
    const { id, done } = body as MarkHomeworkBody;
    const item = homework().find((entry) => entry.id === id);
    if (!item) throw new MockHttpError(404, 'This homework was removed by the teacher.');
    item.done = done;
    return { ok: true };
  },
  'POST /diary/notes/read': () => {
    requireAccount();
    notes().forEach((note) => {
      note.read = true;
    });
    return { ok: true };
  },
  'GET /messages': (): MessagesSummary => {
    requireAccount();
    const circulars = [...db.circulars].sort((a, b) => b.sentAt.localeCompare(a.sentAt));
    return { circulars, threads: db.threads, unreadCirculars: unreadCirculars() };
  },
  'POST /circulars/read': (body) => {
    requireAccount();
    const { id } = body as MarkCircularReadBody;
    const circular = db.circulars.find((item) => item.id === id);
    if (!circular) throw new MockHttpError(404, 'This circular was withdrawn by the school.');
    circular.read = true;
    return { ok: true };
  },
};

export const handleRequest = (request: MockRequest): unknown => {
  const key = `${request.method ?? 'GET'} ${request.url}`;
  const handler = routes[key];
  if (!handler) throw new MockHttpError(404, `No mock route for ${key}`);
  return handler(request.body);
};
