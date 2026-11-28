import { daysFromNow } from '@/mock/data/dates';
import type { MeState } from '@/mock/types';
import type { LeaveBalance, PunchDay } from '@/redux/api/me/types';


const day = (offset: number, inH: number, inM: number, outH: number, outM: number, status: PunchDay['status'] = 'present'): PunchDay => ({
  date: daysFromNow(offset),
  inAt: status === 'leave' || status === 'holiday' ? null : daysFromNow(offset, inH, inM),
  outAt: status === 'leave' || status === 'holiday' ? null : daysFromNow(offset, outH, outM),
  status,
});

const balance = (casual: number, sick: number, earned: number): LeaveBalance[] => [
  { type: 'casual', label: 'Casual', left: casual, total: 12 },
  { type: 'sick', label: 'Sick', left: sick, total: 7 },
  { type: 'earned', label: 'Earned', left: earned, total: 15 },
];

const recent = (): PunchDay[] => [day(-1, 7, 52, 14, 41), day(-2, 7, 55, 14, 38), day(-3, 8, 12, 14, 35, 'late'), day(-4, 7, 49, 14, 44), day(-5, 7, 58, 14, 40)];

/** Per signed-in user. The driver has already punched in (his Home says 6:52 am); the others have not. */
export const buildMe = (): Record<string, MeState> => ({
  usr_isha: {
    shiftLabel: 'Shift 8:00 am to 2:30 pm',
    today: { date: daysFromNow(0), inAt: null, outAt: null, status: 'absent' },
    recent: recent(),
    month: { present: 19, late: 1, leave: 1, absent: 0 },
    balance: balance(8, 5, 10),
    leaves: [
      { id: 'lv_isha_1', type: 'sick', from: daysFromNow(-12), to: daysFromNow(-12), days: 1, halfDay: false, reason: 'Fever and cold.', status: 'approved', appliedAt: daysFromNow(-13, 19, 0), decidedBy: 'Kiran Desai', remark: null, approvalId: null },
    ],
  },
  usr_kiran: {
    shiftLabel: 'Shift 7:45 am to 3:30 pm',
    today: { date: daysFromNow(0), inAt: daysFromNow(0, 7, 41), outAt: null, status: 'present' },
    recent: recent(),
    month: { present: 21, late: 0, leave: 0, absent: 0 },
    balance: balance(11, 7, 14),
    leaves: [],
  },
  usr_hiral: {
    shiftLabel: 'Counter 8:30 am to 1:30 pm',
    today: { date: daysFromNow(0), inAt: daysFromNow(0, 8, 21), outAt: null, status: 'present' },
    recent: recent(),
    month: { present: 20, late: 1, leave: 0, absent: 0 },
    balance: balance(9, 6, 12),
    leaves: [],
  },
  usr_suresh: {
    shiftLabel: 'Route 3 · 6:30 am to 3:30 pm',
    today: { date: daysFromNow(0), inAt: daysFromNow(0, 6, 52), outAt: null, status: 'present' },
    recent: recent(),
    month: { present: 21, late: 0, leave: 0, absent: 0 },
    balance: balance(10, 7, 12),
    leaves: [
      { id: 'lv_suresh_1', type: 'casual', from: '2026-12-02T00:00:00', to: '2026-12-03T00:00:00', days: 2, halfDay: false, reason: 'Wedding in the family. Route 3 covered by the relief driver.', status: 'pending', appliedAt: daysFromNow(-2, 9, 5), decidedBy: null, remark: null, approvalId: 'apr_09' },
    ],
  },
});
