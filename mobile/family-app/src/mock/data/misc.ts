import { daysFromNow } from '@/mock/data/dates';
import { PARENT, STUDENT, TEACHERS } from '@/mock/data/people';
import type { ChildProfile } from '@/redux/api/child/types';
import type { AppNotification } from '@/redux/api/notifications/types';
import type { PickupRequest } from '@/redux/api/pickup/types';

/** Early pickup asked at the front gate; the uncle is a generated demo name. */
export const buildPickup = (): PickupRequest => ({
  id: 'pk_today',
  personName: 'Vikas Sharma',
  initials: 'VS',
  relation: 'Uncle',
  verification: 'Photo ID checked at the front gate',
  studentName: STUDENT.name,
  classLabel: STUDENT.shortClass,
  requestedAt: daysFromNow(0, 11, 52),
  pickupAt: daysFromNow(0, 12, 40),
  reason: 'Doctor appointment',
  status: 'pending',
  releaseCode: null,
});

export const buildNotifications = (): AppNotification[] => [
  { id: 'n_pickup', kind: 'pickup', title: 'Early pickup needs your OK', body: 'Vikas Sharma (Uncle) wants to take Aarav at 12:40 pm.', at: daysFromNow(0, 11, 53), read: false, link: { screen: 'Pickup', id: 'pk_today' } },
  { id: 'n_bus', kind: 'bus', title: 'Bus 3 has left Ghuma Gam', body: 'Expected at Prahladnagar Garden by 7:27 am.', at: daysFromNow(0, 6, 56), read: false, link: { screen: 'BusTracking' } },
  { id: 'n_annual', kind: 'circular', title: 'Reply needed: Annual Day consent', body: 'Please confirm by Tuesday.', at: daysFromNow(0, 8, 31), read: false, link: { screen: 'CircularDetail', id: 'cir_annual' } },
  { id: 'n_hw', kind: 'homework', title: 'New homework: English', body: 'Write 10 sentences about your family. Due tomorrow.', at: daysFromNow(0, 9, 16), read: true, link: { screen: 'HomeworkDetail', id: 'hw_eng_06' } },
  { id: 'n_attendance', kind: 'attendance', title: 'Aarav is in school today', body: 'Marked present by Isha Menon at 8:05 am.', at: daysFromNow(0, 8, 5), read: true, link: { screen: 'Attendance' } },
  { id: 'n_result', kind: 'result', title: 'Half-yearly result published', body: 'Aarav scored 86.3% (A2). Tap to see subject marks.', at: '2026-11-20T16:05:00', read: true, link: { screen: 'ResultDetail', id: 'res_half' } },
  { id: 'n_chat', kind: 'chat', title: 'Isha Menon replied', body: 'Sure, I will share the reading list tomorrow.', at: daysFromNow(-1, 16, 20), read: true, link: { screen: 'ChatThread', id: 'chat_isha' } },
  { id: 'n_fees', kind: 'fees', title: 'Term 2 fee due on 10 December', body: '₹ 18,400. Pay by UPI, card or net banking.', at: daysFromNow(-9, 10, 0), read: true, link: { screen: 'Fees' } },
];

export const CHILD_PROFILE: ChildProfile = {
  id: STUDENT.id,
  name: STUDENT.name,
  initials: STUDENT.initials,
  classLabel: STUDENT.classLabel,
  roll: STUDENT.roll,
  admissionNo: STUDENT.admissionNo,
  dateOfBirth: '2016-03-14T00:00:00',
  bloodGroup: 'B+',
  house: 'Sardar House (blue)',
  transport: 'Bus 3 · Route Bopal East · Prahladnagar Garden',
  classTeacher: TEACHERS.English,
  teachers: Object.entries(TEACHERS).map(([subject, teacher]) => ({ subject, teacher })),
  guardians: [
    { name: PARENT.name, relation: 'Father', mobile: PARENT.mobile },
    { name: 'Kavita Sharma', relation: 'Mother', mobile: '9825070002' },
  ],
  medicalNote: 'Mild dust allergy. Carries an inhaler.',
};
