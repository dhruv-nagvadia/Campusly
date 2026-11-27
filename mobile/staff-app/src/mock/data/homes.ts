import { SCHOOL } from '@/mock/data/accounts';
import { daysFromNow } from '@/mock/data/dates';
import { db } from '@/mock/db';
import type { HomeSummary } from '@/redux/api/home/types';
import type { StaffRole } from '@/redux/api/auth/types';
import { formatRupees } from '@/utils/formatRupees';

const waitingApprovals = () => db.approvals.filter((item) => item.status === 'waiting');

const teacherHome = (): Omit<HomeSummary, 'greetingName' | 'initials' | 'subtitle'> => {
  const { students, submittedAt } = db.attendance;
  const present = students.filter((student) => student.mark !== 'A').length;
  const absent = students.length - present;
  return {
    unreadCount: 2,
    alert: submittedAt
      ? null
      : { title: 'Attendance not marked', detail: `Class 5-A, period 1 · ${students.length} students`, actionLabel: 'Mark now', target: 'Attendance' },
    peopleTitle: 'Your class',
    people: [
      {
        id: 'div_5a',
        name: 'Class 5-A',
        badge: '5A',
        detail: `${students.length} students · Class teacher`,
        pills: submittedAt
          ? [
              { label: `Present ${present}`, tone: 'success' },
              { label: `Absent ${absent}`, tone: absent > 0 ? 'danger' : 'neutral' },
            ]
          : [{ label: 'Not marked yet', tone: 'warning' }],
      },
    ],
    cards: [
      { id: 'periods', title: 'Periods today', value: '6', detail: 'Next: Maths, 5-B at 10:40', tone: 'info', icon: 'book-outline' },
      { id: 'homework', title: 'Homework to check', value: '12', detail: 'English, 5-A', tone: 'warning', icon: 'document-text-outline', target: 'Homework' },
      { id: 'chats', title: 'Parent chats', value: '2 new', detail: 'Reply within school hours', tone: 'purple', icon: 'chatbubbles-outline', target: 'ParentChat' },
      { id: 'plan', title: 'Lesson plan', value: 'Approved', detail: 'Week of 24 Nov', tone: 'success', icon: 'checkmark-circle-outline' },
    ],
    timetable: [
      { id: 'tt_1', startsAt: daysFromNow(0, 9, 0), endsAt: daysFromNow(0, 9, 40), subject: 'English', detail: 'Class 5-A · Room 12' },
      { id: 'tt_2', startsAt: daysFromNow(0, 10, 40), endsAt: daysFromNow(0, 11, 20), subject: 'Maths', detail: 'Class 5-B · Room 14' },
      { id: 'tt_3', startsAt: daysFromNow(0, 12, 10), endsAt: daysFromNow(0, 12, 50), subject: 'English', detail: 'Class 4-A · Room 9' },
    ],
  };
};

const principalHome = (): Omit<HomeSummary, 'greetingName' | 'initials' | 'subtitle'> => {
  const waiting = waitingApprovals().length;
  return {
    unreadCount: 3,
    alert: waiting > 0
      ? { title: `${waiting} approvals waiting`, detail: 'Leave, fee concessions and marks changes', actionLabel: 'Review', target: 'Approvals' }
      : null,
    peopleTitle: '',
    people: [],
    cards: [
      { id: 'students', title: 'Students present', value: '512 / 538', detail: '95% today', tone: 'success', icon: 'people-outline' },
      { id: 'staff', title: 'Staff present', value: '61 / 64', detail: '3 on leave', tone: 'info', icon: 'id-card-outline' },
      { id: 'collection', title: "Today's collection", value: formatRupees(db.collectedToday.amount), detail: `${db.collectedToday.receipts} receipts`, tone: 'warning', icon: 'cash-outline', target: 'Collection' },
      { id: 'approvals', title: 'Approvals', value: String(waiting), detail: waiting > 0 ? 'Waiting for you' : 'All done', tone: 'purple', icon: 'checkmark-done-outline', target: 'Approvals' },
    ],
    timetable: [],
  };
};

const cashierHome = (): Omit<HomeSummary, 'greetingName' | 'initials' | 'subtitle'> => ({
  unreadCount: 1,
  alert: null,
  peopleTitle: '',
  people: [],
  cards: [
    { id: 'collected', title: 'Collected today', value: formatRupees(db.collectedToday.amount), detail: `${db.collectedToday.receipts} receipts`, tone: 'success', icon: 'cash-outline', target: 'Collection' },
    { id: 'cash', title: 'Cash in hand', value: formatRupees(db.cashInHand), detail: 'Hand over by 5:00 pm', tone: 'warning', icon: 'wallet-outline' },
    { id: 'dues', title: 'Open dues', value: '126', detail: 'Term 2 · due 10 Dec 2026', tone: 'info', icon: 'receipt-outline', target: 'CollectFees' },
    { id: 'cheques', title: 'Cheques to deposit', value: '4', detail: formatRupees(72000), tone: 'purple', icon: 'document-outline' },
  ],
  timetable: [],
});

const driverHome = (): Omit<HomeSummary, 'greetingName' | 'initials' | 'subtitle'> => ({
  unreadCount: 0,
  alert: null,
  peopleTitle: 'Your bus',
  people: [{ id: 'bus_3', name: 'Bus 3 · Route Bopal East', badge: 'B3', detail: 'GJ 01 AB 1234 · 34 students', pills: [] }],
  cards: [
    { id: 'trip', title: 'Next trip', value: '2:40 pm', detail: 'Drop, 14 stops', tone: 'info', icon: 'bus-outline' },
    { id: 'attendance', title: 'My attendance', value: 'Present', detail: 'Punched in 6:52 am', tone: 'success', icon: 'finger-print-outline', target: 'MyAttendance' },
  ],
  timetable: [],
});

const BY_ROLE: Record<StaffRole, () => Omit<HomeSummary, 'greetingName' | 'initials' | 'subtitle'>> = {
  teacher: teacherHome,
  principal: principalHome,
  cashier: cashierHome,
  driver: driverHome,
};

export const buildHome = (name: string, initials: string, role: StaffRole, roleLabel: string): HomeSummary => ({
  greetingName: name.split(' ')[0],
  initials,
  subtitle: `${SCHOOL} · ${roleLabel}`,
  ...BY_ROLE[role](),
});

export const badgeCounts = (role: StaffRole) => ({
  Approvals: role === 'principal' ? waitingApprovals().length : 0,
  ParentChat: role === 'teacher' ? 2 : 0,
});
