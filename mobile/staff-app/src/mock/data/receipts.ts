import { daysFromNow } from '@/mock/data/dates';
import type { DayTotal, ModeTotal, PaymentMode, ReceiptDetail } from '@/redux/api/collection/types';

/** Today's counter: 41 receipts, ₹ 2,14,500 (matches the Home cards). The list keeps the latest ones. */
export const MODE_TOTALS = (): ModeTotal[] => [
  { mode: 'upi', label: 'UPI', amount: 89300, count: 24 },
  { mode: 'cheque', label: 'Cheque', amount: 72000, count: 4 },
  { mode: 'cash', label: 'Cash', amount: 38200, count: 9 },
  { mode: 'card', label: 'Card', amount: 15000, count: 4 },
];

export const WEEK_TOTALS: DayTotal[] = [
  { day: 'Mon', amount: 152400 },
  { day: 'Tue', amount: 98600 },
  { day: 'Wed', amount: 176300 },
  { day: 'Thu', amount: 121900 },
  { day: 'Fri', amount: 186200 },
];

const r = (id: string, serial: number, student: string, cls: string, parent: string, amount: number, mode: PaymentMode, h: number, m: number, title: string, reference: string | null): ReceiptDetail => ({
  id,
  number: `BOP/26-27/${String(serial).padStart(4, '0')}`,
  studentName: student,
  classLabel: cls,
  amount,
  mode,
  at: daysFromNow(0, h, m),
  items: [{ title, amount }],
  reference,
  parentName: parent,
  collectedBy: 'Hiral Modi',
});

/** Generated families. */
export const buildReceipts = (): ReceiptDetail[] => [
  r('rc_412', 412, 'Kavya Nair', 'Class 5-A', 'Anand Nair', 18400, 'upi', 10, 12, 'Term 2 tuition', 'UPI 640211893301'),
  r('rc_411', 411, 'Riya Kothari', 'Class 1-A', 'Sejal Kothari', 16200, 'cheque', 10, 4, 'Term 2 tuition', 'Cheque 004512 · HDFC'),
  r('rc_410', 410, 'Neel Gandhi', 'Nursery', 'Amit Gandhi', 4200, 'cash', 9, 51, 'Transport · Oct-Dec', null),
  r('rc_409', 409, 'Hetvi Patel', 'Class 6-A', 'Rakesh Patel', 19800, 'upi', 9, 40, 'Term 2 tuition', 'UPI 640211877120'),
  r('rc_408', 408, 'Jay Soni', 'Class 6-A', 'Bharat Soni', 3750, 'card', 9, 33, 'Activity fee', 'Card approval 82341'),
  r('rc_407', 407, 'Saanvi Dave', 'Class 8-A', 'Chirag Dave', 21600, 'upi', 9, 20, 'Term 2 tuition', 'UPI 640211860045'),
  r('rc_406', 406, 'Dev Mistry', 'Class 12 Science', 'Paresh Mistry', 24800, 'cheque', 9, 2, 'Term 2 tuition', 'Cheque 118870 · SBI'),
  r('rc_405', 405, 'Mira Doshi', 'Nursery', 'Pooja Doshi', 2500, 'cash', 8, 55, 'Books and notebooks', null),
  r('rc_404', 404, 'Krisha Shah', 'Class 12 Science', 'Manan Shah', 6500, 'upi', 8, 47, 'Transport · Jan-Mar', 'UPI 640211832271'),
  r('rc_403', 403, 'Ved Parmar', 'Class 5-B', 'Jignesh Parmar', 18400, 'upi', 8, 40, 'Term 2 tuition', 'UPI 640211820019'),
];
