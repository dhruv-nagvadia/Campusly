/**
 * Flow 12 fee collection rules (SRS phase 19): which lines a payment pays, receipt numbers, the cash limit, cheque and reference
 * checks, the day-close difference, refund limits. Pure functions shared by the screens and the mock server.
 * Brief: docs/flows/12-fee-collection-receipts-dues/0-requirements.md sections 3 and 4. Money is in paise.
 */

import { addDaysIso } from './academic';
import { payNeedsReference, PAY_MODES, type PayMode } from './admissions';

export { PAY_MODES, payNeedsReference, type PayMode };

/* ---------- limits and defaults ---------- */

/** Income Tax Act s.269ST: cash of Rs 2,00,000 or more from one payer in a day is refused (R4). */
export const CASH_LIMIT = 20_000_000;
export const CASH_LIMIT_ERROR = 'Cash of Rs 2,00,000 or more cannot be accepted. Use UPI, cheque or bank transfer.';
/** Cheque bounce charge until the 12b settings exist: Rs 500. */
export const BOUNCE_CHARGE = 50_000;
export const REMARK_MAX = 200;
export const REASON_MAX = 200;
export const CHEQUE_MAX_AGE_MONTHS = 3;
export const MAX_PAISE = 999_999_900;

export const cashLimitHit = (cashToday: number, newCash: number): boolean => cashToday + newCash >= CASH_LIMIT;

/* ---------- statuses ---------- */

export const RECEIPT_STATUSES = ['Valid', 'Cancel requested', 'Cancelled', 'Cheque bounced'] as const;
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];
/** Valid and Cancel requested receipts still count as money received (R7). */
export const receiptCounts = (s: ReceiptStatus): boolean => s === 'Valid' || s === 'Cancel requested';

export const CHEQUE_STATUSES = ['Received', 'Deposited', 'Cleared', 'Bounced'] as const;
export type ChequeStatus = (typeof CHEQUE_STATUSES)[number];
export const CHEQUE_FILTERS = ['All', 'To deposit', 'At bank', 'Cleared', 'Bounced'] as const;
export const chequeFilterStatus: Record<(typeof CHEQUE_FILTERS)[number], ChequeStatus | null> = { All: null, 'To deposit': 'Received', 'At bank': 'Deposited', Cleared: 'Cleared', Bounced: 'Bounced' };

export const BOUNCE_REASONS = ['Insufficient funds', 'Signature mismatch', 'Account closed', 'Stale cheque', 'Other'] as const;
export type BounceReason = (typeof BOUNCE_REASONS)[number];

export const REFUND_MODES = ['Cash', 'Bank transfer', 'Cheque'] as const;
export type RefundMode = (typeof REFUND_MODES)[number];
export const REFUND_STATUSES = ['Requested', 'Approved', 'Paid', 'Rejected', 'Withdrawn'] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export const LEDGER_KINDS = ['Billed', 'Concession', 'Receipt', 'Cancelled receipt', 'Refund', 'Credit added', 'Credit used', 'Charge', 'Fine', 'Waiver', 'Cheque bounced'] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];

/* ---------- reference checks ---------- */

export const REFERENCE_REQUIRED = 'Enter the reference.';

/** UPI id (name@bank) or a transaction id; card last 4 digits; bank reference 6 to 30 letters and digits. Cash needs none. */
export function referenceError(mode: PayMode, reference: string): string | undefined {
  const ref = reference.trim();
  if (!payNeedsReference(mode)) return undefined;
  if (!ref) return REFERENCE_REQUIRED;
  switch (mode) {
    case 'UPI':
      if (ref.includes('@')) return /^[A-Za-z0-9._-]{2,}@[A-Za-z0-9]{2,}$/.test(ref) ? undefined : 'Enter a valid UPI id like name@bank.';
      return /^[A-Za-z0-9]{6,30}$/.test(ref) ? undefined : 'Enter the transaction id (6 to 30 letters and digits).';
    case 'Card':
      return /^\d{4}(\s?[A-Za-z0-9]{3,12})?$/.test(ref) ? undefined : 'Enter the last 4 digits of the card.';
    case 'Bank transfer':
      return /^[A-Za-z0-9]{6,30}$/.test(ref) ? undefined : 'Enter the bank reference (6 to 30 letters and digits).';
    default:
      return undefined;
  }
}

export interface ChequeInput {
  number: string;
  bank: string;
  date: string;
}

const addMonthsIso = (iso: string, months: number): string => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
};

/** Cheque number 6 digits, a bank name, a date that is not post-dated and not older than 3 months. */
export function chequeProblems(c: ChequeInput, today: string): Partial<Record<keyof ChequeInput, string>> {
  const out: Partial<Record<keyof ChequeInput, string>> = {};
  if (!/^\d{6}$/.test(c.number.trim())) out.number = 'Cheque number is 6 digits.';
  if (!c.bank.trim()) out.bank = 'Enter the bank name.';
  else if (c.bank.trim().length > 60) out.bank = 'Use 60 characters or fewer.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.date)) out.date = 'Enter the cheque date.';
  else if (c.date > today) out.date = 'Post-dated cheques are not accepted.';
  else if (c.date < addMonthsIso(today, -CHEQUE_MAX_AGE_MONTHS)) out.date = 'This cheque is too old.';
  return out;
}

/* ---------- allocation: which lines a payment pays ---------- */

export interface OpenLine {
  id: string;
  /** 0 for an opening balance or an ad-hoc charge. */
  instalment: number;
  opening: boolean;
  due: string;
  /** Position of the head in the structure, to keep a stable order inside an instalment. */
  headOrder: number;
  balance: number;
}

export interface LinePay {
  id: string;
  pay: number;
}

/** Opening balance first (BR-17-10), then by due date, instalment and head order (brief section 3, Allocation). */
export function orderLines<T extends OpenLine>(lines: readonly T[]): T[] {
  return [...lines].sort((a, b) => Number(b.opening) - Number(a.opening) || a.due.localeCompare(b.due) || a.instalment - b.instalment || a.headOrder - b.headOrder || a.id.localeCompare(b.id));
}

/** Pay every line's balance. */
export const payAll = (lines: readonly OpenLine[]): LinePay[] => orderLines(lines).filter((l) => l.balance > 0).map((l) => ({ id: l.id, pay: l.balance }));

/** "Collect up to instalment N": every balance of opening and ad-hoc lines and of instalments 1 to N. Lines of later instalments are left. */
export function payUpTo(lines: readonly OpenLine[], instalment: number): LinePay[] {
  return orderLines(lines)
    .filter((l) => l.balance > 0 && (l.opening || l.instalment === 0 || l.instalment <= instalment))
    .map((l) => ({ id: l.id, pay: l.balance }));
}

/** Spread a typed amount in the default order; a line may be part paid. `left` is what could not be placed. */
export function spreadAmount(lines: readonly OpenLine[], amount: number): { pays: LinePay[]; left: number } {
  const pays: LinePay[] = [];
  let left = amount;
  for (const l of orderLines(lines)) {
    if (left <= 0) break;
    if (l.balance <= 0) continue;
    const pay = Math.min(l.balance, left);
    pays.push({ id: l.id, pay });
    left -= pay;
  }
  return { pays, left };
}

/** Whether a chosen pay amount is allowed for a line (R3). */
export const overPay = (balance: number, pay: number): boolean => pay > balance;

/** Share credit across the pays in order: the first lines take it. Returns the credit used by each line. */
export function shareCredit(pays: readonly LinePay[], credit: number): Map<string, number> {
  const out = new Map<string, number>();
  let left = credit;
  for (const p of pays) {
    const use = Math.min(p.pay, left);
    out.set(p.id, use);
    left -= use;
  }
  return out;
}

/* ---------- receipt numbers and words ---------- */

/** '2026-27' becomes '26'. */
export const yearShort = (yearName: string): string => yearName.slice(2, 4);
export const receiptNumber = (prefix: string, yearName: string, n: number): string => `${prefix}/${yearShort(yearName)}/${String(n).padStart(6, '0')}`;

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function below1000(n: number): string {
  const parts: string[] = [];
  if (n >= 100) {
    parts.push(`${ONES[Math.floor(n / 100)]} hundred`);
    n %= 100;
  }
  if (n >= 20) parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : ''));
  else if (n > 0) parts.push(ONES[n] ?? '');
  return parts.join(' ');
}

/** 1750000 paise becomes "Rupees seventeen thousand five hundred only" (Indian grouping: crore, lakh, thousand). */
export function amountInWords(paise: number): string {
  const rupees = Math.floor(paise / 100);
  if (rupees === 0) return 'Rupees zero only';
  const parts: string[] = [];
  let n = rupees;
  const crore = Math.floor(n / 10_000_000);
  n %= 10_000_000;
  const lakh = Math.floor(n / 100_000);
  n %= 100_000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (crore) parts.push(`${below1000(crore)} crore`);
  if (lakh) parts.push(`${below1000(lakh)} lakh`);
  if (thousand) parts.push(`${below1000(thousand)} thousand`);
  if (n) parts.push(below1000(n));
  return `Rupees ${parts.join(' ')} only`;
}

/* ---------- day close ---------- */

export interface DayDifference {
  /** counted minus system. */
  amount: number;
  label: string;
}

export function dayDifference(systemCash: number, counted: number): DayDifference {
  const amount = counted - systemCash;
  const rupees = Math.abs(amount) / 100;
  const text = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(rupees);
  return { amount, label: amount === 0 ? 'Matches' : amount < 0 ? `Short Rs ${text}` : `Over Rs ${text}` };
}

export const COUNT_REQUIRED = 'Enter the cash counted.';
export const DIFFERENCE_REMARK = 'Write why the cash does not match.';

/* ---------- refunds ---------- */

/** What can still be refunded from a paid line or from credit. */
export const refundMax = (paid: number, alreadyRefunded: number): number => Math.max(0, paid - alreadyRefunded);
export const refundOverError = (max: number): string => `Refund no more than Rs ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(max / 100)}.`;

/* ---------- cancel, bounce ---------- */

/** Cancel is only for a Valid receipt that was not paid by cheque or online (R7). */
export function cancelBlock(status: ReceiptStatus, mode: string, refundOpen: boolean): string | null {
  if (status === 'Cancelled') return 'Already cancelled.';
  if (status === 'Cancel requested') return 'A cancel request is waiting.';
  if (status === 'Cheque bounced') return 'Already reversed by the cheque bounce.';
  if (mode === 'Cheque' || mode === 'Online') return 'Use the cheque or refund steps for this receipt.';
  if (refundOpen) return 'A refund is open on this receipt.';
  return null;
}

/** The next status a cheque may take, and the message when a step is skipped. */
export function chequeStepError(from: ChequeStatus, to: ChequeStatus): string | null {
  if (to === 'Deposited') return from === 'Received' ? null : 'This cheque is already deposited.';
  if (to === 'Cleared' || to === 'Bounced') return from === 'Deposited' ? null : from === 'Received' ? 'Mark deposited first.' : 'This cheque is already settled.';
  return 'This step is not allowed.';
}

/** The earliest date a cheque may be marked deposited, cleared or bounced. */
export const notBefore = (iso: string): string => addDaysIso(iso, 0);
