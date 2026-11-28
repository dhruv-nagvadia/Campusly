import { PARENT, STUDENT } from '@/mock/data/people';
import type { FeeInstalment, FeeReceipt } from '@/redux/api/fees/types';

/** Academic year 2026-27, fixed dates. */
export const buildInstalments = (): FeeInstalment[] => [
  { id: 'ins_kit', title: 'Admission kit and books', amount: 4500, status: 'paid', dueDate: '2026-04-15T00:00:00', paidOn: '2026-04-12T10:05:00', receiptId: 'rcp_0157' },
  { id: 'ins_t1', title: 'Term 1 tuition', amount: 36800, status: 'paid', dueDate: '2026-06-10T00:00:00', paidOn: '2026-06-08T11:20:00', receiptId: 'rcp_0412' },
  { id: 'ins_t2', title: 'Term 2 tuition', amount: 18400, status: 'due', dueDate: '2026-12-10T00:00:00', paidOn: null, receiptId: null },
  { id: 'ins_tr4', title: 'Transport · Jan-Mar', amount: 6500, status: 'upcoming', dueDate: '2027-01-10T00:00:00', paidOn: null, receiptId: null },
];

const receipt = (id: string, number: string, paidOn: string, method: string, reference: string, items: FeeReceipt['items']): FeeReceipt => ({
  id,
  number,
  paidOn,
  amount: items.reduce((sum, item) => sum + item.amount, 0),
  method,
  reference,
  payer: PARENT.name,
  studentName: STUDENT.name,
  classLabel: `${STUDENT.classLabel} · Roll ${STUDENT.roll}`,
  items,
});

export const buildReceipts = (): FeeReceipt[] => [
  receipt('rcp_0412', 'BOP/26-27/0412', '2026-06-08T11:20:00', 'UPI', 'UPI 615822904417', [
    { title: 'Term 1 tuition', amount: 32800 },
    { title: 'Transport · Apr-Jun', amount: 4000 },
  ]),
  receipt('rcp_0157', 'BOP/26-27/0157', '2026-04-12T10:05:00', 'Net banking', 'NB HDFC 88410273', [
    { title: 'Books and notebooks', amount: 3100 },
    { title: 'Uniform and ID card', amount: 1400 },
  ]),
];

export const FIRST_NEW_RECEIPT_SERIAL = 413;
