import { SCHOOL } from '@/mock/data/accounts';
import { daysFromNow } from '@/mock/data/dates';
import { COLLECT_STUDENTS } from '@/mock/data/collection';
import { OTHER_CLASSES } from '@/mock/data/schoolAttendance';
import { TRIP_STOPS } from '@/mock/data/trip';
import { db } from '@/mock/db';
import type { HomeSummary } from '@/redux/api/home/types';
import type { StaffRole } from '@/redux/api/auth/types';
import { formatRupees } from '@/utils/formatRupees';

const waitingApprovals = () => db.approvals.filter((item) => item.status === 'waiting' && item.requester.name !== 'Kiran Desai');

const teacherHome = (): RoleHome => {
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

const principalHome = (): RoleHome => {
  const waiting = waitingApprovals();
  const leaves = waiting.filter((item) => item.type === 'leave').length;
  const concessions = waiting.filter((item) => item.type === 'fee_concession').length;
  const notMarked = OTHER_CLASSES.filter((c) => !c.marked).map((c) => c.classLabel.replace('Class ', ''));
  if (!db.attendance.submittedAt) notMarked.unshift('5-A');
  const unreadNotices = db.notices.filter((n) => !n.read).length;
  return {
    unreadCount: db.notifications.principal.filter((n) => !n.read).length,
    alert: waiting.length > 0
      ? { title: `${waiting.length} approvals waiting`, detail: `${leaves} leave, ${concessions} fee concessions and more`, actionLabel: 'Review', target: 'Approvals' }
      : null,
    peopleTitle: '',
    people: [],
    cards: [
      { id: 'students', title: 'Students present', value: '512 / 538', detail: '95.2% today', tone: 'success', icon: 'people-outline', target: 'StudentAttendance' },
      { id: 'staff', title: 'Staff present', value: '61 / 64', detail: '3 on leave', tone: 'info', icon: 'id-card-outline' },
      { id: 'collection', title: "Today's collection", value: formatRupees(db.modeTotals.reduce((sum, m) => sum + m.amount, 0)), detail: `${db.modeTotals.reduce((sum, m) => sum + m.count, 0)} receipts`, tone: 'warning', icon: 'cash-outline', target: 'Collection' },
      { id: 'approvals', title: 'Approvals', value: String(waiting.length), detail: waiting.length > 0 ? 'Waiting for you' : 'All done', tone: 'purple', icon: 'checkmark-done-outline', target: 'Approvals' },
    ],
    timetable: [],
    actions: [
      { id: 'a_approvals', label: 'Approvals', icon: 'checkmark-done-circle-outline', tone: 'purple', target: 'Approvals', badge: waiting.length },
      { id: 'a_attendance', label: 'Attendance', icon: 'people-outline', tone: 'success', target: 'StudentAttendance', badge: notMarked.length },
      { id: 'a_collection', label: 'Collection', icon: 'cash-outline', tone: 'warning', target: 'Collection', badge: 0 },
      { id: 'a_notices', label: 'Notices', icon: 'megaphone-outline', tone: 'info', target: 'AllNotices', badge: unreadNotices },
    ],
    progress: [
      { id: 'p_fees', title: 'Term 2 fee collection', value: '₹ 1,84,62,000 of ₹ 2,60,40,000', detail: '71% · 384 families paid, 154 pending · due 10 Dec', ratio: 0.71, tone: 'warning' },
      { id: 'p_syllabus', title: 'Syllabus covered', value: '64% across all classes', detail: 'On track for Unit Test 2 · 3 classes behind plan', ratio: 0.64, tone: 'info' },
      { id: 'p_admissions', title: 'Admissions 2027-28', value: '46 of 120 seats filled', detail: '12 new enquiries this week · 5 tests booked', ratio: 46 / 120, tone: 'success' },
      { id: 'p_attendance', title: 'Attendance this month', value: '94.6% average', detail: 'Target 95% · lowest Class 9-C (89%)', ratio: 0.946, tone: 'success' },
    ],
    lists: [
      {
        id: 'l_attention',
        title: 'Needs your attention',
        items: [
          ...(notMarked.length > 0
            ? [{ id: 'i_mark', icon: 'alert-circle-outline' as const, tone: 'danger' as const, title: `${notMarked.length} classes have not marked attendance`, detail: notMarked.join(', '), target: 'StudentAttendance' as const }]
            : []),
          ...(leaves > 0 ? [{ id: 'i_leave', icon: 'calendar-outline' as const, tone: 'warning' as const, title: `${leaves} leave requests`, detail: 'Karan Trivedi, Meera Joshi and others', target: 'Approvals' as const }] : []),
          ...(concessions > 0 ? [{ id: 'i_conc', icon: 'pricetag-outline' as const, tone: 'purple' as const, title: `${concessions} fee concessions to decide`, detail: 'Largest: ₹ 8,600 staff ward concession', target: 'Approvals' as const }] : []),
          { id: 'i_bus', icon: 'bus-outline', tone: 'info', title: 'Bus 3 is 4 minutes late', detail: 'Road work near Shilaj Circle · parents are told', trailing: 'Live' },
          { id: 'i_fees', icon: 'wallet-outline', tone: 'warning', title: '154 families yet to pay Term 2', detail: 'Reminder SMS goes out on 5 December', target: 'Collection' },
        ],
      },
      {
        id: 'l_leave',
        title: 'Staff on leave today',
        items: [
          { id: 's_pooja', icon: 'medkit-outline', tone: 'danger', title: 'Pooja Raval · Science', detail: 'Sick leave · classes covered by Manish Chauhan', trailing: 'Full day' },
          { id: 's_jignesh', icon: 'airplane-outline', tone: 'info', title: 'Jignesh Patel · Computer', detail: 'Casual leave · lab periods covered by Hetal Joshi', trailing: 'Full day' },
          { id: 's_mahesh', icon: 'time-outline', tone: 'warning', title: 'Mahesh Parmar · Security', detail: 'Half day · front gate covered by the relief guard', trailing: 'After 1 pm' },
        ],
      },
      {
        id: 'l_today',
        title: 'Today at school',
        items: [
          { id: 't_assembly', icon: 'mic-outline', tone: 'purple', title: 'Assembly: Class 7 on road safety', detail: 'School ground', trailing: '8:15 am' },
          { id: 't_parents', icon: 'people-circle-outline', tone: 'info', title: 'Admission visits: 4 families', detail: 'Neha Shah will bring them to your office', trailing: '11:30 am' },
          { id: 't_meeting', icon: 'briefcase-outline', tone: 'neutral', title: 'Staff meeting', detail: 'Conference room · Unit Test 2 duties, Annual Day roles', trailing: '2:45 pm', target: 'AllNotices' },
          { id: 't_rehearsal', icon: 'musical-notes-outline', tone: 'success', title: 'Annual Day rehearsal review', detail: 'Auditorium · with Anjali Mehta', trailing: '4:00 pm' },
        ],
      },
      {
        id: 'l_activity',
        title: 'Recent activity',
        items: [
          { id: 'r_pay', icon: 'card-outline', tone: 'success', title: 'Online payment ₹ 18,400', detail: 'Anand Nair for Kavya Nair (5-A)', trailing: '10:12 am', target: 'Collection' },
          { id: 'r_plan', icon: 'document-text-outline', tone: 'info', title: 'Lesson plans submitted', detail: '18 of 22 teachers for this week', trailing: '9:40 am' },
          { id: 'r_enquiry', icon: 'person-add-outline', tone: 'purple', title: '2 new admission enquiries', detail: 'Class 1 and Class 6 · from the website', trailing: '9:05 am' },
          { id: 'r_marks', icon: 'create-outline', tone: 'warning', title: 'Marks change asked', detail: 'Dipti Thakkar · Maths Unit Test 2, Class 5-B', trailing: 'Yesterday', target: 'Approvals' },
        ],
      },
    ],
  };
};

const cashierHome = (): RoleHome => {
  const collected = db.modeTotals.reduce((sum, m) => sum + m.amount, 0);
  const receipts = db.modeTotals.reduce((sum, m) => sum + m.count, 0);
  const online = db.modeTotals.filter((m) => m.mode === 'upi' || m.mode === 'card').reduce((sum, m) => sum + m.amount, 0);
  const cheques = db.modeTotals.find((m) => m.mode === 'cheque');
  const cashCollected = db.modeTotals.find((m) => m.mode === 'cash')?.amount ?? 0;
  const today = new Date().toISOString().slice(0, 10);
  const dueRows = COLLECT_STUDENTS.flatMap((student) =>
    (db.dues[student.id] ?? [])
      .filter((due) => due.status !== 'upcoming')
      .map((due) => ({ student, due })),
  ).sort((a, b) => a.due.dueDate.localeCompare(b.due.dueDate));
  return {
    unreadCount: db.notifications.cashier.filter((n) => !n.read).length,
    alert: db.cashInHand > 0 && !db.handedOverAt
      ? { title: `Hand over ${formatRupees(db.cashInHand)} by 5:00 pm`, detail: 'Count the cash with Rakesh Shah, accountant', actionLabel: 'Open', target: 'Collection' }
      : null,
    peopleTitle: '',
    people: [],
    cards: [
      { id: 'collected', title: 'Collected today', value: formatRupees(collected), detail: `${receipts} receipts`, tone: 'success', icon: 'cash-outline', target: 'Collection' },
      { id: 'cash', title: 'Cash in hand', value: formatRupees(db.cashInHand), detail: db.handedOverAt ? 'Handed over' : 'Hand over by 5:00 pm', tone: 'warning', icon: 'wallet-outline', target: 'Collection' },
      { id: 'dues', title: 'Open dues', value: '126', detail: 'Term 2 · due 10 Dec 2026', tone: 'info', icon: 'receipt-outline', target: 'CollectFees' },
      { id: 'cheques', title: 'Cheques to deposit', value: String(cheques?.count ?? 0), detail: formatRupees(cheques?.amount ?? 0), tone: 'purple', icon: 'document-outline' },
    ],
    timetable: [],
    actions: [
      { id: 'a_collect', label: 'Collect', icon: 'add-circle-outline', tone: 'info', target: 'CollectFees', badge: 0 },
      { id: 'a_receipts', label: 'Receipts', icon: 'receipt-outline', tone: 'purple', target: 'Receipts', badge: 0 },
      { id: 'a_collection', label: 'Today', icon: 'stats-chart-outline', tone: 'success', target: 'Collection', badge: 0 },
      { id: 'a_notices', label: 'Notices', icon: 'megaphone-outline', tone: 'warning', target: 'AllNotices', badge: db.notices.filter((n) => !n.read).length },
    ],
    progress: [
      { id: 'p_target', title: 'Today’s counter target', value: `${formatRupees(collected)} of ₹ 3,00,000`, detail: `${Math.round((collected / 300000) * 100)}% · busiest hour 9 to 10 am`, ratio: Math.min(1, collected / 300000), tone: 'success' },
      { id: 'p_term', title: 'Term 2 dues collected', value: '384 of 538 families', detail: '71% · last date 10 December · late fee after that', ratio: 384 / 538, tone: 'warning' },
      { id: 'p_cheques', title: 'Cheques cleared this week', value: '9 of 13', detail: '4 to deposit today · 0 bounced', ratio: 9 / 13, tone: 'purple' },
    ],
    lists: [
      {
        id: 'l_counter',
        title: 'My counter today',
        items: [
          { id: 'c_open', icon: 'lock-open-outline', tone: 'neutral', title: 'Counter opened', detail: 'Opening cash ₹ 0 · checked by Rakesh Shah', trailing: '8:21 am' },
          { id: 'c_cash', icon: 'cash-outline', tone: 'success', title: 'Cash collected', detail: db.handedOverAt ? 'Handed over to the accounts office' : 'In the cash box', trailing: formatRupees(cashCollected) },
          { id: 'c_online', icon: 'phone-portrait-outline', tone: 'info', title: 'UPI and card', detail: 'Goes straight to the school bank account', trailing: formatRupees(online) },
          { id: 'c_cheque', icon: 'document-text-outline', tone: 'purple', title: `${cheques?.count ?? 0} cheques`, detail: 'Deposit at HDFC Bopal before 3:00 pm', trailing: formatRupees(cheques?.amount ?? 0) },
        ],
      },
      {
        id: 'l_due',
        title: 'Follow up: due now',
        items: dueRows.slice(0, 5).map(({ student, due }) => ({
          id: due.id,
          icon: due.status === 'overdue' ? ('alert-circle-outline' as const) : ('time-outline' as const),
          tone: due.status === 'overdue' ? ('danger' as const) : ('warning' as const),
          title: `${student.name} · ${student.classLabel.replace('Class ', '')}`,
          detail: `${due.title} · ${due.dueDate.slice(0, 10) < today ? 'overdue' : `due ${Number(due.dueDate.slice(8, 10))} Dec`} · ${student.parentName}`,
          trailing: formatRupees(due.amount),
          target: 'CollectFees' as const,
        })),
      },
      {
        id: 'l_cheques',
        title: 'Cheques to deposit',
        items: [
          { id: 'q_1', icon: 'document-text-outline', tone: 'purple', title: 'Dev Mistry · 12 Science', detail: 'SBI · cheque 118870', trailing: '₹ 24,800' },
          { id: 'q_2', icon: 'document-text-outline', tone: 'purple', title: 'Riya Kothari · 1-A', detail: 'HDFC · cheque 004512', trailing: '₹ 16,200' },
          { id: 'q_3', icon: 'document-text-outline', tone: 'purple', title: 'Arnav Sheth · 2-C', detail: 'ICICI · cheque 301977', trailing: '₹ 16,500' },
          { id: 'q_4', icon: 'document-text-outline', tone: 'purple', title: 'Zoya Khan · 6-A', detail: 'Bank of Baroda · cheque 552019', trailing: '₹ 14,500' },
        ],
      },
      {
        id: 'l_recent',
        title: 'Latest receipts',
        items: db.receipts.slice(0, 4).map((r) => ({
          id: r.id,
          icon: r.mode === 'cash' ? ('cash-outline' as const) : r.mode === 'cheque' ? ('document-text-outline' as const) : r.mode === 'card' ? ('card-outline' as const) : ('phone-portrait-outline' as const),
          tone: 'success' as const,
          title: `${r.studentName} · ${r.classLabel.replace('Class ', '')}`,
          detail: `${r.number} · ${r.items.map((i) => i.title).join(', ')}`,
          trailing: formatRupees(r.amount),
          target: 'Receipts' as const,
        })),
      },
    ],
  };
};

const driverHome = (): RoleHome => {
  const finished = db.tripIndex >= TRIP_STOPS.length - 1;
  const onBoard = db.riders.filter((r) => r.status === 'picked').length;
  const absent = db.riders.filter((r) => r.status === 'absent').length;
  const me = db.me.usr_suresh;
  const pendingLeave = me.leaves.filter((l) => l.status === 'pending').length;
  const upcoming = TRIP_STOPS.slice(db.tripIndex + 1, db.tripIndex + 4);
  return {
    unreadCount: db.notifications.driver.filter((n) => !n.read).length,
    alert: finished
      ? null
      : { title: `Morning trip · stop ${db.tripIndex + 1} of ${TRIP_STOPS.length}`, detail: `Now at ${TRIP_STOPS[db.tripIndex].name} · ${onBoard} on board`, actionLabel: 'Open trip', target: 'Trip' },
    peopleTitle: 'Your bus',
    people: [{ id: 'bus_3', name: 'Bus 3 · Route Bopal East', badge: 'B3', detail: `GJ 01 AB 1234 · ${db.riders.length} students · 40 seats`, pills: [{ label: 'GPS on', tone: 'success' }] }],
    cards: [
      { id: 'trip', title: 'Morning trip', value: finished ? 'Done' : `Stop ${db.tripIndex + 1} of 9`, detail: finished ? 'All students at school' : `${onBoard} on board`, tone: 'info', icon: 'bus-outline', target: 'Trip' },
      { id: 'absent', title: 'Absent today', value: String(absent), detail: 'Parents are told by SMS', tone: 'danger', icon: 'person-remove-outline', target: 'Trip' },
      { id: 'attendance', title: 'My attendance', value: me.today.inAt ? 'Present' : 'Not in', detail: me.today.inAt ? `Punched in ${Number(me.today.inAt.slice(11, 13))}:${me.today.inAt.slice(14, 16)} am` : 'Punch in before the trip', tone: 'success', icon: 'finger-print-outline', target: 'MyAttendance' },
      { id: 'leave', title: 'Leave', value: pendingLeave > 0 ? `${pendingLeave} waiting` : `${me.balance[0].left} days left`, detail: pendingLeave > 0 ? 'Waiting for the Principal' : 'Casual leave balance', tone: 'warning', icon: 'calendar-outline', target: 'Leave' },
    ],
    timetable: [],
    actions: [
      { id: 'a_trip', label: 'Trip', icon: 'bus-outline', tone: 'info', target: 'Trip', badge: 0 },
      { id: 'a_route', label: 'Route', icon: 'map-outline', tone: 'danger', target: 'TripRoute', badge: 0 },
      { id: 'a_punch', label: 'Attendance', icon: 'finger-print-outline', tone: 'success', target: 'MyAttendance', badge: 0 },
      { id: 'a_notices', label: 'Notices', icon: 'megaphone-outline', tone: 'purple', target: 'AllNotices', badge: db.notices.filter((n) => !n.read).length },
    ],
    progress: [
      { id: 'p_trip', title: 'Morning pickup', value: finished ? 'Reached school' : `${db.tripIndex} of ${TRIP_STOPS.length - 1} stops done`, detail: `${onBoard} picked up · ${absent} absent · ${db.riders.length} on route`, ratio: db.tripIndex / (TRIP_STOPS.length - 1), tone: 'info' },
      { id: 'p_ontime', title: 'On-time trips this month', value: '41 of 44', detail: '93% · late days: road work near Shilaj', ratio: 41 / 44, tone: 'success' },
      { id: 'p_fuel', title: 'Fuel', value: '62% · about 210 km left', detail: 'Refill at the school pump on Saturday', ratio: 0.62, tone: 'warning' },
      { id: 'p_service', title: 'Next service', value: 'in 1,240 km', detail: 'Last service 14 Oct 2026 · 48,760 km on the meter', ratio: 1 - 1240 / 5000, tone: 'purple' },
    ],
    lists: [
      {
        id: 'l_trips',
        title: 'Today’s trips',
        items: [
          { id: 't_morning', icon: 'sunny-outline', tone: finished ? 'success' : 'info', title: 'Morning pickup · 9 stops', detail: finished ? 'Completed · all students reached school' : `In progress · next: ${upcoming[0]?.name ?? 'school'} · tap for the map`, trailing: '6:55 am', target: 'TripRoute' },
          { id: 't_afternoon', icon: 'partly-sunny-outline', tone: 'neutral', title: 'Afternoon drop · 14 stops', detail: 'Leaves school after the last period', trailing: '2:40 pm' },
          { id: 't_special', icon: 'trophy-outline', tone: 'purple', title: 'Sports Day practice drop', detail: '12 students · Class 7 and 8 · on 15 December', trailing: '4:30 pm' },
        ],
      },
      ...(finished
        ? []
        : [
            {
              id: 'l_next',
              title: 'Next stops',
              items: upcoming.map((stop) => ({
                id: `n_${stop.id}`,
                icon: 'location-outline' as const,
                tone: 'info' as const,
                title: stop.name,
                detail: `${db.riders.filter((r) => r.stopId === stop.id).length} students to pick up`,
                trailing: stop.scheduledAt,
                target: 'TripRoute' as const,
              })),
            },
          ]),
      {
        id: 'l_checks',
        title: 'Vehicle checks',
        items: [
          { id: 'v_check', icon: 'checkmark-circle-outline', tone: 'success', title: 'Morning check done', detail: 'Tyres, brakes, lights, wipers, doors · 6:40 am', trailing: 'OK' },
          { id: 'v_kit', icon: 'medkit-outline', tone: 'success', title: 'First aid kit and fire extinguisher', detail: 'Extinguisher valid till March 2027', trailing: 'OK' },
          { id: 'v_cctv', icon: 'videocam-outline', tone: 'success', title: 'CCTV and GPS', detail: 'Recording · location shared with parents', trailing: 'On' },
          { id: 'v_puc', icon: 'document-text-outline', tone: 'warning', title: 'PUC certificate', detail: 'Renew before 12 January 2027', trailing: '45 days' },
          { id: 'v_insurance', icon: 'shield-checkmark-outline', tone: 'success', title: 'Insurance and permit', detail: 'Valid till 31 March 2027', trailing: 'Valid' },
        ],
      },
      {
        id: 'l_contacts',
        title: 'Important contacts',
        items: [
          { id: 'k_desk', icon: 'call-outline', tone: 'info', title: 'Transport desk', detail: 'For delays, breakdowns and route changes', trailing: '079 4000 1240' },
          { id: 'k_attendant', icon: 'person-outline', tone: 'info', title: 'Bus attendant · Geeta Ben', detail: 'Rides with you on Route 3', trailing: '98250 61003' },
          { id: 'k_principal', icon: 'school-outline', tone: 'neutral', title: 'Kiran Desai · Principal', detail: 'Only for emergencies; SOS also alerts her', trailing: '98250 30001' },
        ],
      },
    ],
  };
};

type RoleHome = Omit<HomeSummary, 'greetingName' | 'initials' | 'subtitle' | 'actions' | 'progress' | 'lists'> &
  Partial<Pick<HomeSummary, 'actions' | 'progress' | 'lists'>>;

const BY_ROLE: Record<StaffRole, () => RoleHome> = {
  teacher: teacherHome,
  principal: principalHome,
  cashier: cashierHome,
  driver: driverHome,
};

export const buildHome = (name: string, initials: string, role: StaffRole, roleLabel: string): HomeSummary => ({
  greetingName: name.split(' ')[0],
  initials,
  subtitle: `${SCHOOL} · ${roleLabel}`,
  actions: [],
  progress: [],
  lists: [],
  ...BY_ROLE[role](),
});

export const badgeCounts = (role: StaffRole) => ({
  Approvals: role === 'principal' ? waitingApprovals().length : 0,
  ParentChat: role === 'teacher' ? db.chats.reduce((sum, chat) => sum + chat.thread.unread, 0) : 0,
});
