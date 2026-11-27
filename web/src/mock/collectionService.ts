import {
  BOUNCE_CHARGE,
  cashLimitHit,
  CASH_LIMIT_ERROR,
  orderLines,
  receiptCounts,
  receiptNumber,
  shareCredit,
  type LinePay,
  type OpenLine,
} from '@/domain/collection';
import { requestNo } from '@/domain/approvals';
import { rupeeText } from '@/domain/fees';
import { id } from '@/lib/ids';
import { registerAction } from './approvalService';
import type {
  AcademicYearRecord,
  FeeAccountRecord,
  FeeItemRecord,
  LedgerEntryRecord,
  MockDb,
  PersonRecord,
  ReceiptLineRecord,
  ReceiptRecord,
  RefundRecord,
  SchoolRecord,
  StudentRecord,
} from './db';
import { creditOf, headOf, instalmentLabel, structureOf } from './feeService';
import { HttpError } from './http';
import { istDate } from './handlers/schools';
import { logEvent, sendMessage } from './services';

/**
 * Flow 12a building blocks for the mock handlers: open lines, posting a payment into receipts, the ledger, cancel, cheque bounce,
 * refund and ad-hoc charge effects. Rules are in src/domain/collection.ts; nothing here knows about HTTP routes.
 */

const DAY = 86_400_000;

export const studentName = (st: StudentRecord | undefined): string => (st ? `${st.firstName} ${st.lastName}` : '');

export function currentYear(db: MockDb, schoolId: string): AcademicYearRecord | undefined {
  return db.academicYears.find((y) => y.schoolId === schoolId && y.status === 'current');
}

const tell = (db: MockDb, personId: string | undefined, text: string): void => {
  const p = personId ? db.people.find((x) => x.id === personId) : undefined;
  if (p?.mobile) sendMessage('sms', p.mobile, text);
};

/** The primary guardian's mobile (receipts and notices go there). */
export function parentMobile(db: MockDb, st: StudentRecord): string | undefined {
  const gs = db.guardians.filter((g) => g.familyId === st.familyId);
  return (gs.find((g) => g.primary) ?? gs[0])?.mobile;
}

/* ---------- lines ---------- */

export const balanceOf = (i: FeeItemRecord): number => i.amount - i.concession - i.paid;

/** What an item pays for, as a receipt or the counter shows it. */
export function periodOf(db: MockDb, i: FeeItemRecord): string {
  if (i.source === 'opening') return i.label ?? 'Opening balance';
  if (i.source === 'adhoc') return i.label ?? headOf(db, i.headId)?.name ?? 'Charge';
  const label = instalmentLabel(i.structureId ? structureOf(db, i.structureId) : undefined, i.instalment);
  return i.source === 'service' && i.label ? `${i.label} · ${label}` : label;
}

export interface OpenLineFacts extends OpenLine {
  item: FeeItemRecord;
}

export function openLinesOf(db: MockDb, studentId: string, yearId: string): OpenLineFacts[] {
  const order = new Map(db.feeHeads.map((h, n) => [h.id, n]));
  return db.feeItems
    .filter((i) => i.studentId === studentId && i.yearId === yearId && balanceOf(i) > 0)
    .map((i) => ({ id: i.id, instalment: i.instalment, opening: i.source === 'opening', due: i.due, headOrder: i.source === 'fine' ? -1 : (order.get(i.headId) ?? 0), balance: balanceOf(i), item: i }));
}

export function balanceTotal(db: MockDb, studentId: string, yearId: string): number {
  return db.feeItems.filter((i) => i.studentId === studentId && i.yearId === yearId).reduce((s, i) => s + balanceOf(i), 0);
}

/* ---------- numbers ---------- */

function seqKey(account: FeeAccountRecord, school: SchoolRecord, yearName: string): string {
  return account.main ? `main:${school.id}:${yearName}` : `${account.id}:${yearName}`;
}

export function nextReceiptNo(db: MockDb, account: FeeAccountRecord, school: SchoolRecord, year: AcademicYearRecord): string {
  const key = seqKey(account, school, year.name);
  let seq = db.receiptSeqs.find((x) => x.key === key);
  if (!seq) {
    seq = { key, last: account.main ? Math.max(0, school.receiptStart - 1) : 0 };
    db.receiptSeqs.push(seq);
  }
  seq.last += 1;
  account.lastNo = Math.max(account.lastNo, seq.last);
  school.numbersIssued = true;
  return receiptNumber(account.main ? school.receiptPrefix : account.prefix, year.name, seq.last);
}

/* ---------- ledger ---------- */

export function addLedger(db: MockDb, e: Omit<LedgerEntryRecord, 'id'>): void {
  db.ledger.push({ id: id('led'), ...e });
}

/* ---------- days ---------- */

export const dayOf = (at: number): string => istDate(at);
export const dayClosed = (db: MockDb, schoolId: string, date: string): boolean => db.dayCloses.some((d) => d.schoolId === schoolId && d.date === date && d.status === 'Closed');

/* ---------- paying ---------- */

export interface PayLineInput {
  itemId: string;
  pay: number;
  /** The balance the screen showed; a different one now means someone paid in between. */
  balance: number;
}

export interface PlanInput {
  school: SchoolRecord;
  year: AcademicYearRecord;
  lines: PayLineInput[];
  useCredit: boolean;
}

export interface PlanGroup {
  studentId: string;
  accountId: string;
  lines: ReceiptLineRecord[];
  creditUsed: number;
}

export interface Plan {
  items: Map<string, FeeItemRecord>;
  studentIds: string[];
  groups: PlanGroup[];
  creditByItem: Map<string, number>;
  total: number;
  creditTotal: number;
  received: number;
}

/** Works out what a payment would do, and refuses what cannot be paid. Changes nothing. */
export function planPayment(db: MockDb, input: PlanInput): Plan {
  const picked = input.lines.filter((l) => l.pay > 0);
  if (picked.length === 0) throw new HttpError(400, 'VALIDATION_ERROR', 'Pick what is being paid.', { fields: { lines: 'Pick what is being paid.' } });
  const items = new Map<string, FeeItemRecord>();
  for (const l of picked) {
    const it = db.feeItems.find((x) => x.id === l.itemId && x.yearId === input.year.id);
    const st = it && db.students.find((s) => s.id === it.studentId && s.schoolId === input.school.id);
    if (!it || !st) throw new HttpError(404, 'NOT_FOUND', 'A fee line was not found.');
    if (balanceOf(it) !== l.balance) throw new HttpError(409, 'STALE_BALANCE', 'The balance changed. Please check the amounts again.');
    if (l.pay > balanceOf(it)) throw new HttpError(400, 'OVER_PAYMENT', `Pay no more than ${rupeeText(balanceOf(it))}.`);
    if (items.has(it.id)) throw new HttpError(400, 'VALIDATION_ERROR', 'A fee line is listed twice.');
    items.set(it.id, it);
  }
  const order = new Map(db.feeHeads.map((h, n) => [h.id, n]));
  const byStudent = new Map<string, FeeItemRecord[]>();
  for (const it of items.values()) byStudent.set(it.studentId, [...(byStudent.get(it.studentId) ?? []), it]);
  const orderedOf = (list: FeeItemRecord[]) =>
    orderLines(list.map((it) => ({ id: it.id, instalment: it.instalment, opening: it.source === 'opening', due: it.due, headOrder: it.source === 'fine' ? -1 : (order.get(it.headId) ?? 0), balance: balanceOf(it) })));
  const payOf = (itemId: string): number => picked.find((p) => p.itemId === itemId)?.pay ?? 0;

  // credit: the first lines of each child take it
  const creditByItem = new Map<string, number>();
  for (const [sid, list] of byStudent) {
    const pays: LinePay[] = orderedOf(list).map((o) => ({ id: o.id, pay: payOf(o.id) }));
    const use = input.useCredit ? Math.min(creditOf(db, sid, input.year.id), pays.reduce((s, p) => s + p.pay, 0)) : 0;
    for (const [k, v] of shareCredit(pays, use)) creditByItem.set(k, v);
  }
  const total = picked.reduce((s, l) => s + l.pay, 0);
  const creditTotal = [...creditByItem.values()].reduce((s, v) => s + v, 0);

  const groups: PlanGroup[] = [];
  for (const [sid, list] of byStudent) {
    const byAccount = new Map<string, PlanGroup>();
    for (const o of orderedOf(list)) {
      const it = items.get(o.id);
      if (!it) continue;
      const accountId = headOf(db, it.headId)?.accountId ?? '';
      const g = byAccount.get(accountId) ?? { studentId: sid, accountId, lines: [], creditUsed: 0 };
      g.lines.push({ itemId: it.id, headId: it.headId, period: periodOf(db, it), amount: payOf(it.id), refunded: 0 });
      g.creditUsed += creditByItem.get(it.id) ?? 0;
      byAccount.set(accountId, g);
    }
    groups.push(...byAccount.values());
  }
  for (const g of groups) {
    const account = db.feeAccounts.find((a) => a.id === g.accountId);
    if (!account || !account.active) {
      const head = headOf(db, g.lines[0]?.headId ?? '');
      throw new HttpError(409, 'ACCOUNT_INACTIVE', `The receiving account of ${head?.name ?? 'a fee head'} is inactive.`);
    }
  }
  return { items, studentIds: [...byStudent.keys()], groups, creditByItem, total, creditTotal, received: total - creditTotal };
}

/** The number a receipt would get next (several receipts of one series in one payment count up). */
export function peekReceiptNo(db: MockDb, account: FeeAccountRecord, school: SchoolRecord, year: AcademicYearRecord, ahead: number): string {
  const seq = db.receiptSeqs.find((x) => x.key === seqKey(account, school, year.name));
  const last = seq ? seq.last : account.main ? Math.max(0, school.receiptStart - 1) : 0;
  return receiptNumber(account.main ? school.receiptPrefix : account.prefix, year.name, last + 1 + ahead);
}

export interface PostInput {
  school: SchoolRecord;
  year: AcademicYearRecord;
  lines: PayLineInput[];
  mode: ReceiptRecord['mode'];
  reference: string;
  remark: string;
  useCredit: boolean;
  source: 'Counter' | 'Parent web' | 'Gateway callback';
  key: string;
  cheque?: { number: string; bank: string; date: string };
  actor: PersonRecord;
}

export interface PostResult {
  paymentId: string;
  receipts: ReceiptRecord[];
  repeated: boolean;
}

export const paymentByKey = (db: MockDb, orgId: string, key: string) => db.payments.find((p) => p.orgId === orgId && p.key === key);

/** Posts a payment: one receipt per child and receiving account. Refuses before changing anything. */
export function postPayment(db: MockDb, input: PostInput, now: number): PostResult {
  const orgId = input.school.orgId;
  const again = paymentByKey(db, orgId, input.key);
  if (again) return { paymentId: again.id, receipts: db.receipts.filter((r) => again.receiptIds.includes(r.id)), repeated: true };

  const today = dayOf(now);
  if (dayClosed(db, input.school.id, today)) throw new HttpError(409, 'DAY_CLOSED', 'Today is closed. Ask the Accountant to reopen it.');
  if (input.year.status === 'closed') throw new HttpError(409, 'YEAR_CLOSED', 'This academic year is closed.');
  const plan = planPayment(db, input);

  if (input.mode === 'Cash' && plan.received > 0) {
    const families = new Set(plan.studentIds.map((sid) => db.students.find((s) => s.id === sid)?.familyId));
    const earlier = db.receipts
      .filter((r) => r.schoolId === input.school.id && r.mode === 'Cash' && receiptCounts(r.status) && dayOf(r.at) === today && families.has(db.students.find((s) => s.id === r.studentId)?.familyId))
      .reduce((s, r) => s + r.total - r.creditUsed, 0);
    if (cashLimitHit(earlier, plan.received)) throw new HttpError(400, 'CASH_LIMIT', CASH_LIMIT_ERROR);
  }

  // from here nothing can fail: apply
  const paymentId = id('pay');
  const chequeId = input.mode === 'Cheque' && input.cheque && plan.received > 0 ? id('chq') : undefined;
  const receipts: ReceiptRecord[] = plan.groups.map((g) => ({
    id: id('rcp'),
    orgId,
    schoolId: input.school.id,
    yearId: input.year.id,
    accountId: g.accountId,
    paymentId,
    studentId: g.studentId,
    no: '',
    at: now,
    mode: input.mode,
    reference: input.reference.trim(),
    ...(chequeId ? { chequeId } : {}),
    remark: input.remark.trim(),
    lines: g.lines,
    total: g.lines.reduce((s, l) => s + l.amount, 0),
    creditUsed: g.creditUsed,
    balanceAfter: 0,
    status: 'Valid' as const,
    collectedBy: input.actor.name,
    collectedById: input.actor.id,
    printed: 0,
  }));
  for (const r of receipts) {
    const account = db.feeAccounts.find((a) => a.id === r.accountId) as FeeAccountRecord;
    r.no = nextReceiptNo(db, account, input.school, input.year);
    for (const l of r.lines) {
      const it = plan.items.get(l.itemId);
      if (it) it.paid += l.amount;
    }
    r.balanceAfter = balanceTotal(db, r.studentId, input.year.id);
    db.receipts.push(r);
    addLedger(db, { studentId: r.studentId, yearId: input.year.id, at: now, kind: 'Receipt', detail: `Receipt ${r.no} · ${r.mode}`, amount: -r.total, effect: -r.total, ref: { kind: 'receipt', id: r.id }, by: input.actor.name });
    if (r.creditUsed > 0) {
      db.feeCredits.push({ id: id('fcr'), studentId: r.studentId, yearId: input.year.id, amount: -r.creditUsed, reason: `Used on receipt ${r.no}`, at: now });
      addLedger(db, { studentId: r.studentId, yearId: input.year.id, at: now, kind: 'Credit used', detail: `Receipt ${r.no}`, amount: -r.creditUsed, effect: 0, ref: { kind: 'receipt', id: r.id }, by: input.actor.name });
    }
  }
  if (chequeId && input.cheque && receipts[0]) {
    db.cheques.push({
      id: chequeId,
      orgId,
      schoolId: input.school.id,
      studentId: receipts[0].studentId,
      receiptId: receipts[0].id,
      number: input.cheque.number.trim(),
      bank: input.cheque.bank.trim(),
      date: input.cheque.date,
      amount: plan.received,
      status: 'Received',
      receivedAt: now,
      receivedBy: input.actor.name,
    });
  }
  db.payments.push({ id: paymentId, orgId, schoolId: input.school.id, studentIds: plan.studentIds, total: plan.total, received: plan.received, mode: input.mode, reference: input.reference.trim(), source: input.source, key: input.key, receiptIds: receipts.map((r) => r.id), by: input.actor.name, byId: input.actor.id, at: now });
  logEvent('fee_payment', `${receipts.map((r) => r.no).join(', ')} · ${rupeeText(plan.total)} · ${input.mode}`, input.actor.id);
  for (const r of receipts) {
    const st = db.students.find((s) => s.id === r.studentId);
    const mobile = st ? parentMobile(db, st) : undefined;
    if (mobile) sendMessage('sms', mobile, `Receipt ${r.no}: ${rupeeText(r.total)} received for ${studentName(st)}. Thank you.`);
  }
  return { paymentId, receipts, repeated: false };
}

/* ---------- reversing a receipt (cancel, cheque bounce) ---------- */

/** Puts the money of a receipt back on the items and returns the credit it used. Status and ledger text are the caller's. */
function reopen(db: MockDb, r: ReceiptRecord, now: number, kind: 'Cancelled receipt' | 'Cheque bounced', note: string, by: string): number {
  let back = 0;
  for (const l of r.lines) {
    const it = db.feeItems.find((x) => x.id === l.itemId);
    if (!it) continue;
    const take = Math.min(it.paid, l.amount);
    it.paid -= take;
    back += take;
  }
  if (r.creditUsed > 0) {
    db.feeCredits.push({ id: id('fcr'), studentId: r.studentId, yearId: r.yearId, amount: r.creditUsed, reason: `Returned: receipt ${r.no} ${kind === 'Cheque bounced' ? 'was reversed' : 'was cancelled'}`, at: now });
    addLedger(db, { studentId: r.studentId, yearId: r.yearId, at: now, kind: 'Credit added', detail: `Receipt ${r.no} ${kind === 'Cheque bounced' ? 'reversed' : 'cancelled'}`, amount: r.creditUsed, effect: 0, ref: { kind: 'receipt', id: r.id }, by });
  }
  addLedger(db, { studentId: r.studentId, yearId: r.yearId, at: now, kind, detail: `Receipt ${r.no}${note ? ` · ${note}` : ''}`, amount: back, effect: back, ref: { kind: 'receipt', id: r.id }, by });
  r.balanceAfter = balanceTotal(db, r.studentId, r.yearId);
  return back;
}

export const refundOpenOn = (db: MockDb, receiptId: string): boolean => db.refunds.some((f) => f.receiptId === receiptId && (f.status === 'Requested' || f.status === 'Approved' || f.status === 'Paid'));

/** The cheque bounce: every receipt of the cheque is reversed, and the bounce charge becomes due. */
export function bounceCheque(db: MockDb, chequeId: string, input: { date: string; reason: string; note: string; charge: boolean }, now: number, actor: PersonRecord): void {
  const c = db.cheques.find((x) => x.id === chequeId);
  if (!c) return;
  c.status = 'Bounced';
  c.bouncedOn = input.date;
  c.bounceReason = input.reason;
  if (input.note.trim()) c.bounceNote = input.note.trim();
  for (const r of db.receipts.filter((x) => x.chequeId === chequeId && receiptCounts(x.status))) {
    r.status = 'Cheque bounced';
    reopen(db, r, now, 'Cheque bounced', input.reason, actor.name);
  }
  let charged = 0;
  const head = db.feeHeads.find((h) => h.orgId === c.orgId && h.system && h.code === 'CHQ');
  const receipt = db.receipts.find((x) => x.id === c.receiptId);
  if (input.charge && head && receipt && BOUNCE_CHARGE > 0) {
    db.feeItems.push({ id: id('fit'), studentId: c.studentId, yearId: receipt.yearId, headId: head.id, instalment: 0, label: 'Cheque bounce charge', amount: BOUNCE_CHARGE, concession: 0, paid: 0, due: dayOf(now), source: 'adhoc' });
    addLedger(db, { studentId: c.studentId, yearId: receipt.yearId, at: now, kind: 'Charge', detail: `Cheque bounce charge · cheque ${c.number}`, amount: BOUNCE_CHARGE, effect: BOUNCE_CHARGE, by: actor.name });
    charged = BOUNCE_CHARGE;
  }
  c.bounceCharge = charged;
  const st = db.students.find((s) => s.id === c.studentId);
  const mobile = st ? parentMobile(db, st) : undefined;
  if (mobile) sendMessage('sms', mobile, `Cheque ${c.number} for ${studentName(st)} was returned by the bank. The fees are due again${charged ? ` with a charge of ${rupeeText(charged)}` : ''}.`);
  logEvent('cheque_bounced', `${c.number} · ${input.reason}`, actor.id);
}

/* ---------- the ledger ---------- */

export interface LedgerRow {
  id: string;
  at: number;
  kind: LedgerEntryRecord['kind'];
  detail: string;
  amount: number;
  effect: number;
  ref?: { kind: 'receipt' | 'request'; id: string };
  by: string;
  balanceAfter: number;
}

/** Stored entries plus Billed, Concession and "advance paid" rows worked out from the items, oldest first with a running balance. */
export function ledgerOf(db: MockDb, studentId: string, year: AcademicYearRecord): LedgerRow[] {
  const items = db.feeItems.filter((i) => i.studentId === studentId && i.yearId === year.id);
  const startAt = Date.parse(`${year.start}T00:00:00Z`);
  const raw: (Omit<LedgerRow, 'id' | 'balanceAfter'> & { id: string; order: number })[] = [];
  const groups = new Map<string, FeeItemRecord[]>();
  for (const i of items) {
    if (i.source === 'adhoc' || i.source === 'fine') continue;
    const key = i.source === 'structure' ? `s:${i.instalment}` : i.source === 'opening' ? 'o' : `v:${i.enrolmentId ?? ''}`;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  }
  let n = 0;
  for (const [key, list] of groups) {
    const first = list[0] as FeeItemRecord;
    const structure = first.structureId ? structureOf(db, first.structureId) : undefined;
    const enrol = first.enrolmentId ? db.serviceEnrolments.find((e) => e.id === first.enrolmentId) : undefined;
    const batch = first.batchId ? db.openingBatches.find((b) => b.id === first.batchId) : undefined;
    const at = key.startsWith('s:') ? (structure?.approvedAt ?? startAt) : key === 'o' ? (batch?.importedAt ?? startAt) : (enrol?.enteredAt ?? startAt);
    const detail = key === 'o' ? 'Opening balance' : key.startsWith('v:') ? (first.label ?? 'Service') : `${periodOf(db, first)} fees`;
    const amount = list.reduce((s, i) => s + i.amount, 0);
    const concession = list.reduce((s, i) => s + i.concession, 0);
    raw.push({ id: `bill:${key}`, at, kind: 'Billed', detail, amount, effect: amount, by: 'System', order: n++ });
    if (concession > 0) raw.push({ id: `conc:${key}`, at: at + 1, kind: 'Concession', detail, amount: -concession, effect: -concession, by: 'System', order: n++ });
  }
  const receiptsNet = db.receipts.filter((r) => r.studentId === studentId && r.yearId === year.id && receiptCounts(r.status)).reduce((s, r) => s + r.total, 0);
  const unreceipted = items.reduce((s, i) => s + i.paid, 0) - receiptsNet;
  if (unreceipted > 0) raw.push({ id: 'advance', at: startAt + 2, kind: 'Receipt', detail: 'Advance paid at admission', amount: -unreceipted, effect: -unreceipted, by: 'System', order: n++ });
  for (const e of db.ledger.filter((x) => x.studentId === studentId && x.yearId === year.id)) {
    raw.push({ id: e.id, at: e.at, kind: e.kind, detail: e.detail, amount: e.amount, effect: e.effect, ...(e.ref ? { ref: e.ref } : {}), by: e.by, order: n++ });
  }
  raw.sort((a, b) => a.at - b.at || a.order - b.order);
  let balance = 0;
  return raw.map((r) => {
    balance += r.effect;
    const { order: _o, ...rest } = r;
    void _o;
    return { ...rest, balanceAfter: balance };
  });
}

/* ---------- approval effects ---------- */

registerAction('receipt_cancel', {
  apply(db, req, now, actor) {
    const r = db.receipts.find((x) => x.id === req.recordId);
    if (!r || r.status !== 'Cancel requested') throw new HttpError(409, 'CANNOT_APPLY', 'This receipt is not waiting to be cancelled. Reject the request.');
    if (refundOpenOn(db, r.id)) throw new HttpError(409, 'CANNOT_APPLY', 'A refund was made on this receipt. Reject the request.');
    const when = dayOf(now);
    const note = dayClosed(db, r.schoolId, dayOf(r.at)) && dayOf(r.at) !== when ? `receipt day was closed, applied on ${when}` : '';
    r.status = 'Cancelled';
    reopen(db, r, now, 'Cancelled receipt', note, actor.name);
    if (r.cancel) {
      r.cancel.decidedBy = actor.name;
      r.cancel.decidedAt = now;
      r.cancel.approved = true;
    }
    logEvent('receipt_cancelled', `${r.no} (${requestNo(req.seq)})`, actor.id);
    tell(db, req.makerId, `${requestNo(req.seq)}: receipt ${r.no} was cancelled.`);
  },
  closed(db, req, kind, now, actor) {
    const r = db.receipts.find((x) => x.id === req.recordId);
    if (!r || r.status !== 'Cancel requested') return;
    r.status = 'Valid';
    if (r.cancel) {
      r.cancel.decidedBy = actor.name;
      r.cancel.decidedAt = now;
      r.cancel.approved = false;
      r.cancel.note = kind === 'Withdrawn' ? 'Withdrawn' : ([...req.history].reverse().find((h) => h.note)?.note ?? '');
    }
  },
});

registerAction('adhoc_charge', {
  apply(db, req, now, actor) {
    const p = req.payload ?? {};
    const studentId = String(p.studentId ?? '');
    const yearId = String(p.yearId ?? '');
    const st = db.students.find((s) => s.id === studentId);
    const year = db.academicYears.find((y) => y.id === yearId);
    const head = db.feeHeads.find((h) => h.id === p.headId);
    if (!st || !year || !head || head.type !== 'Ad-hoc' || !head.active) throw new HttpError(409, 'CANNOT_APPLY', 'This charge can no longer be raised. Reject the request.');
    if (year.status === 'closed') throw new HttpError(409, 'CANNOT_APPLY', 'This academic year is closed. Reject the request.');
    const amount = Number(p.amount ?? 0);
    db.feeItems.push({ id: id('fit'), studentId, yearId, headId: head.id, instalment: 0, label: head.name, amount, concession: 0, paid: 0, due: String(p.due ?? dayOf(now)), source: 'adhoc', requestId: req.id });
    addLedger(db, { studentId, yearId, at: now, kind: 'Charge', detail: `${head.name} · ${String(p.reason ?? '')}`.trim(), amount, effect: amount, ref: { kind: 'request', id: req.id }, by: actor.name });
    logEvent('charge_approved', `${requestNo(req.seq)} ${head.name} ${rupeeText(amount)}`, actor.id);
    tell(db, req.makerId, `${requestNo(req.seq)}: the charge was approved and is now due.`);
    const mobile = parentMobile(db, st);
    if (mobile) sendMessage('sms', mobile, `A charge of ${rupeeText(amount)} (${head.name}) was added for ${studentName(st)}.`);
  },
});

registerAction('refund', {
  apply(db, req, now) {
    const f = db.refunds.find((x) => x.id === req.recordId);
    if (!f || f.status !== 'Requested') throw new HttpError(409, 'CANNOT_APPLY', 'This refund is not waiting any more. Reject the request.');
    f.status = 'Approved';
    logEvent('refund_approved', `${requestNo(req.seq)} ${rupeeText(f.amount)}`, undefined);
    tell(db, req.makerId, `${requestNo(req.seq)}: the refund was approved. Record the payment.`);
    void now;
  },
  closed(db, req, kind) {
    const f = db.refunds.find((x) => x.id === req.recordId);
    if (!f || f.status !== 'Requested') return;
    f.status = kind === 'Withdrawn' ? 'Withdrawn' : 'Rejected';
  },
});

/** Money that can still be refunded from a paid line of a counting receipt on a refundable head. */
export function refundableLines(db: MockDb, studentId: string, yearId: string): { receipt: ReceiptRecord; line: ReceiptLineRecord; max: number; item: FeeItemRecord }[] {
  const out: { receipt: ReceiptRecord; line: ReceiptLineRecord; max: number; item: FeeItemRecord }[] = [];
  for (const r of db.receipts.filter((x) => x.studentId === studentId && x.yearId === yearId && x.status === 'Valid')) {
    for (const l of r.lines) {
      const head = headOf(db, l.headId);
      const it = db.feeItems.find((x) => x.id === l.itemId);
      if (!head?.refundable || !it) continue;
      const pending = db.refunds.filter((f) => f.itemId === it.id && (f.status === 'Requested' || f.status === 'Approved')).reduce((s, f) => s + f.amount, 0);
      const max = l.amount - l.refunded - pending;
      if (max > 0) out.push({ receipt: r, line: l, max, item: it });
    }
  }
  return out;
}

export const DAYS = DAY;
export type { RefundRecord };
