import { PARENT_REPLIES } from '@/mock/data/chat';
import { HOMEWORK_OPTIONS } from '@/mock/data/homework';
import { OTHER_CLASSES, PARENTS_5A, WEEK_PERCENT } from '@/mock/data/schoolAttendance';
import { WEEK_TOTALS } from '@/mock/data/receipts';
import { buildWeek } from '@/mock/data/timetable';
import { ROUTE_KM, ROUTE_MINUTES, ROUTE_PATH, ROUTE_STOP_INDEX } from '@/mock/data/routePath';
import { TRIP_STOPS } from '@/mock/data/trip';
import { db } from '@/mock/db';
import { MockHttpError } from '@/mock/mockError';
import { newId, nowIso, requireAccount } from '@/mock/session';
import type { MockHandler } from '@/mock/types';
import type { StaffRole } from '@/redux/api/auth/types';
import type { ChatThread, ChatThreadDetail, SendMessageBody } from '@/redux/api/chat/types';
import type { CollectionSummary, PaymentMode, ReceiptDetail, ReceiptSummary } from '@/redux/api/collection/types';
import type { CheckHomeworkBody, GiveHomeworkBody, HomeworkDetail, HomeworkItem } from '@/redux/api/homework/types';
import type { ApplyLeaveBody, LeaveOverview, MyAttendance, PunchResponse } from '@/redux/api/me/types';
import type { AppNotification } from '@/redux/api/notifications/types';
import type { ClassAttendanceSummary, SchoolAttendance } from '@/redux/api/schoolAttendance/types';
import type { MarkRiderBody, Trip } from '@/redux/api/trip/types';
import { formatRupees } from '@/utils/formatRupees';

const REPLY_DELAY_MS = 2500;
let replyIndex = 0;
const MS_PER_DAY = 86_400_000;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const initialsOf = (name: string) => name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();

const notify = (role: StaffRole, item: Omit<AppNotification, 'id' | 'at' | 'read'>) => {
  db.notifications[role].unshift({ ...item, id: newId('n'), at: nowIso(), read: false });
};

/* ---------------- chat ---------------- */
const findChat = (id: string) => {
  const chat = db.chats.find((c) => c.thread.id === id);
  if (!chat) throw new MockHttpError(404, 'This chat was closed.');
  return chat;
};

const summary = (chat: (typeof db.chats)[number]): ChatThread => {
  const last = chat.messages[chat.messages.length - 1];
  return { ...chat.thread, lastMessage: last ? `${last.from === 'teacher' ? 'You: ' : ''}${last.text}` : '', lastAt: last?.at ?? nowIso() };
};

/* ---------------- homework ---------------- */
const NAMES = db.attendance.students.map((s) => s.name);
const homeworkItem = (state: (typeof db.homework)[number]): HomeworkItem => ({
  ...state.item,
  submitted: state.statuses.filter((s) => s !== 'pending').length,
  checked: state.statuses.filter((s) => s === 'checked').length,
});

/* ---------------- my attendance and leave ---------------- */
const meOf = (userId: string) => {
  const me = db.me[userId];
  if (!me) throw new MockHttpError(404, 'No attendance record.');
  return me;
};

/* ---------------- trip ---------------- */
const trip = (): Trip => {
  const current = TRIP_STOPS[db.tripIndex];
  return {
    routeLabel: 'Route 3 · Morning pickup',
    busLabel: 'Bus 3 · GJ 01 AB 1234',
    path: ROUTE_PATH,
    stopPathIndex: ROUTE_STOP_INDEX,
    distanceKm: ROUTE_KM,
    durationMinutes: ROUTE_MINUTES,
    stops: TRIP_STOPS.map((stop, index) => ({
      id: stop.id,
      name: stop.name,
      scheduledAt: stop.scheduledAt,
      lat: stop.lat,
      lng: stop.lng,
      status: index < db.tripIndex ? 'done' : index === db.tripIndex ? 'current' : 'upcoming',
      students: db.riders.filter((r) => r.stopId === stop.id).length,
    })),
    currentIndex: db.tripIndex,
    studentsAtStop: db.riders
      .filter((r) => r.stopId === current.id)
      .map((r) => ({ id: r.id, name: r.name, initials: initialsOf(r.name), classLabel: r.classLabel, status: r.status })),
    onBoard: db.riders.filter((r) => r.status === 'picked').length,
    absentToday: db.riders.filter((r) => r.status === 'absent').length,
    totalStudents: db.riders.length,
    papersValidTill: '2027-03-31T00:00:00',
    finished: db.tripIndex >= TRIP_STOPS.length - 1,
    sosSentAt: db.sosSentAt,
  };
};

/* ---------------- school attendance ---------------- */
const classFiveA = (): ClassAttendanceSummary => {
  const { students, submittedAt } = db.attendance;
  const absent = students.filter((s) => s.mark === 'A');
  return {
    id: 'c_5a',
    classLabel: 'Class 5-A',
    teacher: 'Isha Menon',
    present: submittedAt ? students.length - absent.length : 0,
    total: students.length,
    marked: submittedAt !== null,
    absentees: submittedAt
      ? absent.map((s) => ({
          id: s.id,
          roll: s.roll,
          name: s.name,
          parentName: PARENTS_5A[s.roll]?.name ?? 'Parent',
          parentMobile: PARENTS_5A[s.roll]?.mobile ?? '9825071000',
          reason: s.roll === 3 ? 'Fever (parent told the class teacher)' : null,
        }))
      : [],
  };
};

/* ---------------- collection ---------------- */
const toSummary = ({ id, number, studentName, classLabel, amount, mode, at }: ReceiptDetail): ReceiptSummary => ({
  id, number, studentName, classLabel, amount, mode, at,
});

export const staffRoutes: Record<string, MockHandler> = {
  // chat
  'GET /chat/threads': (): ChatThread[] => {
    requireAccount('teacher');
    return db.chats.map(summary).sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  },
  'GET /chat/thread': (_b, params): ChatThreadDetail => {
    requireAccount('teacher');
    const chat = findChat(params.id);
    const last = chat.messages[chat.messages.length - 1];
    return { thread: summary(chat), messages: chat.messages, typing: last?.from === 'teacher' && last.id.startsWith('msg_'), quietHours: 'Parents can message you between 8 am and 6 pm. Your number is never shown.' };
  },
  'POST /chat/send': (body) => {
    requireAccount('teacher');
    const { threadId, text } = body as SendMessageBody;
    if (!text.trim()) throw new MockHttpError(422, 'Write a message first.');
    const chat = findChat(threadId);
    chat.messages.push({ id: newId('msg'), from: 'teacher', text: text.trim(), at: nowIso() });
    chat.thread.unread = 0;
    setTimeout(() => {
      chat.messages.push({ id: newId('rep'), from: 'parent', text: PARENT_REPLIES[replyIndex % PARENT_REPLIES.length], at: nowIso() });
      replyIndex += 1;
    }, REPLY_DELAY_MS);
    return { ok: true };
  },
  'POST /chat/read': (body) => {
    requireAccount('teacher');
    findChat((body as { threadId: string }).threadId).thread.unread = 0;
    return { ok: true };
  },

  // homework
  'GET /homework': (): HomeworkItem[] => {
    requireAccount('teacher');
    return db.homework.map(homeworkItem).sort((a, b) => b.assignedAt.localeCompare(a.assignedAt));
  },
  'GET /homework/detail': (_b, params): HomeworkDetail => {
    requireAccount('teacher');
    const state = db.homework.find((h) => h.item.id === params.id);
    if (!state) throw new MockHttpError(404, 'This homework was removed.');
    return {
      homework: homeworkItem(state),
      students: state.statuses.map((status, index) => ({
        id: `${state.item.id}_${index + 1}`,
        roll: index + 1,
        name: NAMES[index % NAMES.length],
        status,
        submittedAt: status === 'pending' ? null : state.submittedAt,
      })),
    };
  },
  'GET /homework/options': () => {
    requireAccount('teacher');
    return HOMEWORK_OPTIONS;
  },
  'POST /homework': (body) => {
    requireAccount('teacher');
    const input = body as GiveHomeworkBody;
    const option = HOMEWORK_OPTIONS.find((o) => o.classLabel === input.classLabel);
    if (!option || !option.subjects.includes(input.subject)) throw new MockHttpError(422, 'Choose one of your classes and subjects.');
    if (input.title.trim().length < 5) throw new MockHttpError(422, 'Write a title of at least 5 characters.');
    const total = input.classLabel === 'Class 5-A' ? 38 : input.classLabel === 'Class 5-B' ? 37 : 36;
    const id = newId('thw');
    db.homework.unshift({
      item: { id, classLabel: input.classLabel, subject: input.subject, title: input.title.trim(), details: input.details.trim(), assignedAt: nowIso(), dueDate: input.dueDate, hasAttachment: input.hasAttachment, total, submitted: 0, checked: 0 },
      statuses: Array.from({ length: total }, () => 'pending'),
      submittedAt: nowIso(),
    });
    return { id };
  },
  'POST /homework/check': (body) => {
    requireAccount('teacher');
    const { homeworkId, studentIds } = body as CheckHomeworkBody;
    const state = db.homework.find((h) => h.item.id === homeworkId);
    if (!state) throw new MockHttpError(404, 'This homework was removed.');
    studentIds.forEach((sid) => {
      const index = Number(sid.split('_').pop()) - 1;
      if (state.statuses[index] === 'submitted') state.statuses[index] = 'checked';
    });
    return { ok: true };
  },

  // my attendance and leave
  'GET /me/attendance': (): MyAttendance => {
    const { user } = requireAccount();
    const me = meOf(user.id);
    const today = new Date();
    return {
      today: me.today,
      shiftLabel: me.shiftLabel,
      insideCampus: true,
      locationLabel: user.role === 'driver' ? 'At the bus depot · GPS verified' : 'Inside school campus · GPS verified',
      monthLabel: `${MONTHS[today.getMonth()]} so far`,
      month: me.month,
      recent: me.recent,
    };
  },
  'POST /me/attendance/punch': (): PunchResponse => {
    const { user } = requireAccount();
    const me = meOf(user.id);
    const at = nowIso();
    if (!me.today.inAt) {
      me.today = { ...me.today, inAt: at, status: new Date().getHours() >= 8 && new Date().getMinutes() > 10 ? 'late' : 'present' };
      me.month = { ...me.month, present: me.month.present + 1 };
      return { action: 'in', at };
    }
    if (!me.today.outAt) {
      me.today = { ...me.today, outAt: at };
      return { action: 'out', at };
    }
    throw new MockHttpError(409, 'You have already punched out today.');
  },
  'GET /me/leaves': (): LeaveOverview => {
    const { user } = requireAccount();
    const me = meOf(user.id);
    return { balance: me.balance, requests: [...me.leaves].sort((a, b) => b.appliedAt.localeCompare(a.appliedAt)).map(({ approvalId: _id, ...leave }) => leave) };
  },
  'POST /me/leaves': (body) => {
    const { user } = requireAccount();
    const me = meOf(user.id);
    const input = body as ApplyLeaveBody;
    const from = new Date(input.from);
    const to = new Date(input.to);
    if (to < from) throw new MockHttpError(422, 'The end date is before the start date.');
    if (input.reason.trim().length < 10) throw new MockHttpError(422, 'Write a reason of at least 10 characters.');
    const days = input.halfDay ? 0.5 : Math.round((to.getTime() - from.getTime()) / MS_PER_DAY) + 1;
    const balance = me.balance.find((b) => b.type === input.type);
    if (!balance || balance.left < days) throw new MockHttpError(422, `Only ${balance?.left ?? 0} ${balance?.label.toLowerCase() ?? ''} leave days left.`);
    const id = newId('lv');
    const approvalId = newId('apr');
    const label = days === 1 ? '1 day' : days === 0.5 ? 'half day' : `${days} days`;
    me.leaves.unshift({ id, type: input.type, from: input.from, to: input.to, days, halfDay: input.halfDay, reason: input.reason.trim(), status: 'pending', appliedAt: nowIso(), decidedBy: null, remark: null, approvalId });
    db.approvals.unshift({
      id: approvalId,
      type: 'leave',
      title: `Leave · ${label}`,
      detail: input.reason.trim(),
      requestedAt: nowIso(),
      requester: { name: user.name, initials: user.initials, role: user.roleLabel },
      status: 'waiting',
      decidedAt: null,
      remark: null,
    });
    notify('principal', { title: `Leave request from ${user.name}`, body: `${label} · ${input.reason.trim()}`, icon: 'calendar-outline', tone: 'warning', target: 'Approvals' });
    return { id };
  },
  'POST /me/leaves/cancel': (body) => {
    const { user } = requireAccount();
    const leave = meOf(user.id).leaves.find((l) => l.id === (body as { id: string }).id);
    if (!leave) throw new MockHttpError(404, 'Leave request not found.');
    if (leave.status !== 'pending') throw new MockHttpError(409, 'Only waiting requests can be cancelled.');
    leave.status = 'cancelled';
    db.approvals = db.approvals.filter((a) => a.id !== leave.approvalId);
    return { ok: true };
  },

  // notices and notifications
  'GET /notices': () => {
    const { user } = requireAccount();
    return db.notices.filter((n) => user.role === 'driver' || n.category !== 'transport' || n.important);
  },
  'POST /notices/read': (body) => {
    requireAccount();
    const notice = db.notices.find((n) => n.id === (body as { id: string }).id);
    if (notice) notice.read = true;
    return { ok: true };
  },
  'GET /notifications': () => {
    const { user } = requireAccount();
    return [...db.notifications[user.role]].sort((a, b) => b.at.localeCompare(a.at));
  },
  'POST /notifications/read': (body) => {
    const { user } = requireAccount();
    const item = db.notifications[user.role].find((n) => n.id === (body as { id: string }).id);
    if (item) item.read = true;
    return { ok: true };
  },
  'POST /notifications/read-all': () => {
    const { user } = requireAccount();
    db.notifications[user.role].forEach((n) => {
      n.read = true;
    });
    return { ok: true };
  },

  // timetable
  'GET /timetable/week': () => {
    requireAccount('teacher');
    return buildWeek();
  },

  // trip
  'GET /trip': (): Trip => {
    requireAccount('driver');
    return trip();
  },
  'POST /trip/student': (body) => {
    requireAccount('driver');
    const { studentId, status } = body as MarkRiderBody;
    const rider = db.riders.find((r) => r.id === studentId);
    if (!rider) throw new MockHttpError(404, 'Student not on this route.');
    rider.status = status;
    return { ok: true };
  },
  'POST /trip/next': () => {
    requireAccount('driver');
    if (db.tripIndex >= TRIP_STOPS.length - 1) throw new MockHttpError(409, 'The trip is already finished.');
    const current = TRIP_STOPS[db.tripIndex];
    db.riders.forEach((r) => {
      if (r.stopId === current.id && r.status === 'waiting') r.status = 'absent';
    });
    db.tripIndex += 1;
    return { finished: db.tripIndex >= TRIP_STOPS.length - 1 };
  },
  'POST /trip/sos': () => {
    requireAccount('driver');
    db.sosSentAt = nowIso();
    notify('principal', { title: 'SOS from Bus 3 (Suresh Rana)', body: `Near ${TRIP_STOPS[db.tripIndex].name}. Call the driver now.`, icon: 'warning-outline', tone: 'danger', target: null });
    return { at: db.sosSentAt };
  },

  // school attendance (Principal)
  'GET /attendance/school': (): SchoolAttendance => {
    requireAccount('principal');
    const classes = [classFiveA(), ...OTHER_CLASSES].sort((a, b) => Number(a.marked) - Number(b.marked));
    const marked = classes.filter((c) => c.marked);
    return {
      dateLabel: 'Today',
      present: marked.reduce((sum, c) => sum + c.present, 0),
      total: marked.reduce((sum, c) => sum + c.total, 0),
      staffPresent: 61,
      staffTotal: 64,
      notMarked: classes.length - marked.length,
      week: WEEK_PERCENT,
      classes,
    };
  },

  // collection and receipts
  'GET /collection/summary': (): CollectionSummary => {
    const { user } = requireAccount('principal', 'cashier');
    const total = db.modeTotals.reduce((sum, m) => sum + m.amount, 0);
    return {
      scopeLabel: user.role === 'principal' ? 'Whole school' : 'Your counter',
      dateLabel: 'Today',
      total,
      receipts: db.modeTotals.reduce((sum, m) => sum + m.count, 0),
      byMode: [...db.modeTotals].sort((a, b) => b.amount - a.amount),
      week: [...WEEK_TOTALS, { day: 'Today', amount: total }],
      cashInHand: db.cashInHand,
      handedOverAt: db.handedOverAt,
      canHandOver: user.role === 'cashier' && db.cashInHand > 0,
      recent: db.receipts.slice(0, 5).map(toSummary),
    };
  },
  'POST /collection/hand-over': () => {
    requireAccount('cashier');
    if (db.cashInHand <= 0) throw new MockHttpError(409, 'There is no cash to hand over.');
    notify('principal', { title: 'Cash handed over', body: `${formatRupees(db.cashInHand)} by Hiral Modi to the accounts office.`, icon: 'wallet-outline', tone: 'success', target: 'Collection' });
    db.handedOverAt = nowIso();
    db.cashInHand = 0;
    return { ok: true };
  },
  'GET /receipts': (_b, params): ReceiptSummary[] => {
    requireAccount('principal', 'cashier');
    const q = (params.q ?? '').trim().toLowerCase();
    const mode = (params.mode ?? 'all') as PaymentMode | 'all';
    return db.receipts
      .filter((r) => mode === 'all' || r.mode === mode)
      .filter((r) => !q || `${r.number} ${r.studentName} ${r.parentName} ${r.classLabel}`.toLowerCase().includes(q))
      .map(toSummary);
  },
  'GET /receipts/detail': (_b, params): ReceiptDetail => {
    requireAccount('principal', 'cashier');
    const receipt = db.receipts.find((r) => r.id === params.id);
    if (!receipt) throw new MockHttpError(404, 'Receipt not found.');
    return receipt;
  },
};
