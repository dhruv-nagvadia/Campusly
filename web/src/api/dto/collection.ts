import type { BounceReason, ChequeStatus, LedgerKind, ReceiptStatus, RefundMode, RefundStatus } from '@/domain/collection';
import type { PayMode } from '@/domain/admissions';

/**
 * Flow 12a (fee collection) shapes. Money is in paise everywhere. Brief: docs/flows/12-fee-collection-receipts-dues/0-requirements.md.
 */

export type ReceiptMode = PayMode | 'Online';

export interface CollectionCan {
  collect: boolean;
  closeDay: boolean;
  reopenDay: boolean;
  cheque: boolean;
  refund: boolean;
  charge: boolean;
}

/* ---------- dashboard (screen 1) ---------- */

export interface AttentionDto {
  key: string;
  text: string;
  count: number;
  href: string;
  yours?: boolean;
}

export interface ReceiptRowDto {
  id: string;
  no: string;
  at: number;
  studentId: string;
  studentName: string;
  className: string;
  series: string;
  mode: ReceiptMode;
  amount: number;
  collectedBy: string;
  status: ReceiptStatus;
  chequePending: boolean;
  /** Cheque number and bank, or the UPI, card or transfer reference. */
  reference: string;
  remark: string;
}

export interface CollectionDashboardDto {
  schoolId: string;
  schoolName: string;
  year: { id: string; name: string; status: 'current' | 'closed' } | null;
  today: { total: number; byMode: { mode: ReceiptMode; amount: number }[] };
  /** Paise collected on each of the last 7 days, oldest first, today last ("2026-11-23"). */
  lastDays: { date: string; amount: number }[];
  thisYear: { collected: number; billed: number };
  overdue: { amount: number; students: number };
  next: { label: string; due: string; amount: number } | null;
  byClass: { className: string; collected: number; billed: number }[];
  bySeries: { series: string; receiptsToday: number; amountToday: number; amountYear: number }[];
  attention: AttentionDto[];
  latest: ReceiptRowDto[];
  empty: boolean;
  can: CollectionCan;
  reason: string | null;
}

/* ---------- counter (screen 2) ---------- */

export interface CollectHitDto {
  id: string;
  name: string;
  className: string;
  admissionNo: string;
  due: number;
  note: string | null;
}

export interface CollectLineDto {
  itemId: string;
  headName: string;
  period: string;
  instalment: number;
  opening: boolean;
  due: string;
  amount: number;
  concession: number;
  paid: number;
  balance: number;
  overdue: boolean;
}

export interface CollectStudentDto {
  id: string;
  name: string;
  className: string;
  admissionNo: string;
  parent: string;
  balance: number;
  credit: number;
  banners: { tone: 'info' | 'warning'; text: string }[];
  lines: CollectLineDto[];
  /** For "Collect up to": instalment number, label and the balance up to and including it. */
  upTo: { no: number; label: string; amount: number }[];
  siblings: { id: string; name: string; className: string; due: number }[];
  canCollect: boolean;
  reason: string | null;
}

export interface PayLineDto {
  itemId: string;
  pay: number;
  /** The balance the screen showed. */
  balance: number;
}

export interface PayInput {
  lines: PayLineDto[];
  mode: ReceiptMode;
  reference?: string;
  remark?: string;
  useCredit: boolean;
  /** Same key, same payment: a double click never makes two. */
  key: string;
  cheque?: { number: string; bank: string; date: string };
}

export interface PayPreviewDto {
  receipts: { no: string; account: string; studentName: string; total: number }[];
  total: number;
  creditUsed: number;
  received: number;
}

export interface PayResultDto {
  paymentId: string;
  receipts: { id: string; no: string; studentName: string; total: number }[];
  repeated: boolean;
}

/* ---------- receipts (screens 3, 4) ---------- */

export interface ReceiptsDto {
  rows: ReceiptRowDto[];
  /** Total of the rows that count. */
  total: number;
  count: number;
  series: string[];
  classes: { id: string; name: string }[];
  collectors: string[];
  ownOnly: boolean;
  can: CollectionCan;
}

export interface ReceiptLineDto {
  head: string;
  period: string;
  amount: number;
  refunded: number;
}

export interface ReceiptDto {
  id: string;
  no: string;
  at: number;
  status: ReceiptStatus;
  mode: ReceiptMode;
  reference: string;
  remark: string;
  school: { name: string; address: string; phone: string };
  accountHolder: string;
  student: { id: string; name: string; className: string; admissionNo: string; parent: string };
  yearName: string;
  lines: ReceiptLineDto[];
  total: number;
  totalWords: string;
  creditUsed: number;
  balanceAfter: number;
  collectedBy: string;
  cheque: { number: string; bank: string; date: string; status: ChequeStatus } | null;
  chequePending: boolean;
  cancel: { no: string; reason: string; requestedBy: string; at: number; decidedAt: number | null; approved: boolean | null; note: string } | null;
  history: { at: number; by: string; text: string }[];
  samePayment: { id: string; no: string }[];
  sentTo: string | null;
  can: { collect: boolean; cancel: boolean; cancelReason: string | null; refund: boolean };
}

export interface CancelReceiptInput {
  reason: string;
  attachments?: { name: string; size: number }[];
}

export interface RequestSentDto {
  requestId: string;
  no: string;
}

/* ---------- cheques (screen 5) ---------- */

export interface ChequeRowDto {
  id: string;
  receivedAt: number;
  studentId: string;
  studentName: string;
  receiptId: string;
  receiptNo: string;
  number: string;
  bank: string;
  date: string;
  amount: number;
  status: ChequeStatus;
  depositedOn: string | null;
  clearedOn: string | null;
  bouncedOn: string | null;
  bounceReason: string | null;
}

export interface ChequesDto {
  rows: ChequeRowDto[];
  counts: { all: number; toDeposit: number; atBank: number; cleared: number; bounced: number };
  bounceCharge: number;
  can: { act: boolean };
  reason: string | null;
}

export interface ChequeStepInput {
  date: string;
}

export interface ChequeBounceInput {
  date: string;
  reason: BounceReason;
  note?: string;
  charge: boolean;
}

export interface ChequeBulkInput {
  ids: string[];
  date: string;
}

/* ---------- day close (screen 6) ---------- */

export interface DayCloseDto {
  date: string;
  status: 'Open' | 'Closed';
  byMode: { mode: ReceiptMode; count: number; amount: number }[];
  total: number;
  cashSystem: number;
  cancelled: { count: number; amount: number };
  bounced: { count: number; amount: number };
  counted: number | null;
  difference: number | null;
  differenceLabel: string | null;
  remark: string;
  closedBy: string | null;
  closedAt: number | null;
  reopened: { by: string; at: number; reason: string } | null;
  nothingToClose: boolean;
  recent: { date: string; status: 'Open' | 'Closed'; cashSystem: number; counted: number | null; difference: number | null; closedBy: string | null }[];
  can: { close: boolean; reopen: boolean; pickDate: boolean };
  reason: string | null;
}

export interface CloseDayInput {
  date: string;
  counted: number;
  remark?: string;
}

export interface ReopenDayInput {
  reason: string;
}

/* ---------- refund (screen 8) and ad-hoc charge (screen 9) ---------- */

export interface RefundSourceDto {
  key: string;
  kind: 'line' | 'credit';
  itemId?: string;
  receiptId?: string;
  label: string;
  max: number;
}

export interface RefundOptionsDto {
  studentId: string;
  studentName: string;
  sources: RefundSourceDto[];
  /** Refunds of this child that are approved and waiting for the payment to be recorded. */
  awaiting: { id: string; requestNo: string; amount: number; label: string; mode: RefundMode }[];
  can: boolean;
  reason: string | null;
}

export interface RefundInput {
  kind: 'line' | 'credit';
  itemId?: string;
  amount: number;
  reason: string;
  mode: RefundMode;
  holder?: string;
  accountNo?: string;
  ifsc?: string;
  payee?: string;
}

export interface RefundPayInput {
  paidOn: string;
  reference?: string;
}

export interface RefundDto {
  id: string;
  requestNo: string;
  status: RefundStatus;
  amount: number;
}

export interface ChargeOptionsDto {
  studentId: string;
  studentName: string;
  heads: { id: string; name: string; account: string }[];
  firstDay: string;
  lastDay: string;
  defaultDue: string;
  can: boolean;
  reason: string | null;
}

export interface ChargeInput {
  headId: string;
  amount: number;
  reason: string;
  due: string;
  attachments?: { name: string; size: number }[];
}

/* ---------- ledger (screen 10) ---------- */

export interface LedgerRowDto {
  id: string;
  at: number;
  kind: LedgerKind;
  detail: string;
  amount: number;
  balanceAfter: number;
  by: string;
  receiptId: string | null;
  requestId: string | null;
}

export interface LedgerDto {
  studentId: string;
  year: { id: string; name: string; status: 'current' | 'upcoming' | 'closed' } | null;
  years: { id: string; name: string }[];
  summary: { billed: number; concessions: number; paid: number; refunded: number; balance: number; credit: number };
  rows: LedgerRowDto[];
  creditNote: string | null;
  left: boolean;
  can: { collect: boolean; charge: boolean; refund: boolean };
  reason: string | null;
}

/* ---------- public receipt check ---------- */

export interface PublicReceiptCheckDto {
  no: string;
  school: string;
  amount: number;
  /** YYYY-MM-DD */
  date: string;
  status: ReceiptStatus;
}
