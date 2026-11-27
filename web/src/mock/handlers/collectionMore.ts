import type {
  ChargeOptionsDto,
  ChequeRowDto,
  ChequesDto,
  DayCloseDto,
  LedgerDto,
  LedgerRowDto,
  PublicReceiptCheckDto,
  ReceiptMode,
  RefundDto,
  RefundOptionsDto,
  RefundSourceDto,
  RequestSentDto,
} from '@/api/dto/collection';
import { addDaysIso } from '@/domain/academic';
import { requestNo } from '@/domain/approvals';
import {
  BOUNCE_CHARGE,
  chequeFilterStatus,
  CHEQUE_FILTERS,
  chequeStepError,
  DIFFERENCE_REMARK,
  dayDifference,
  receiptCounts,
  refundMax,
  refundOverError,
} from '@/domain/collection';
import { ACCOUNT_NO_ERROR, accountNoOk, IFSC_ERROR, ifscOk, rupeeText } from '@/domain/fees';
import { id } from '@/lib/ids';
import {
  cancelReceiptSchema,
  chargeSchema,
  chequeBounceSchema,
  chequeBulkSchema,
  chequeStepSchema,
  closeDaySchema,
  refundPaySchema,
  refundSchema,
  reopenDaySchema,
} from '@/lib/validationCollection';
import { getDb, type AcademicYearRecord, type ChequeRecord, type MockDb } from '../db';
import { openRequestOf, raiseRequest } from '../approvalService';
import {
  addLedger,
  balanceOf,
  bounceCheque,
  currentYear,
  dayClosed,
  dayOf,
  ledgerOf,
  refundableLines,
  refundOpenOn,
  studentName,
} from '../collectionService';
import { creditOf, ensureBilled } from '../feeService';
import { badRequest, forbidden, HttpError, notFound } from '../http';
import { route, type RequestCtx } from '../server';
import { logEvent, sendMessage } from '../services';
import { validate } from './auth';
import { cancelBlockOf, canOf, open, payYearOf, receiptDto, type Ctx } from './collection';
import { caller, findSchool } from './schools';
import { feeAccess, requireFee } from '../feeAccess';

/**
 * Flow 12a (screens 5 to 10): cheques, day close, receipt cancel request, refund, ad-hoc charge and the student ledger.
 * Cancel, refund and charge are requests that the approvals engine decides; their effects are in collectionService.ts.
 */

const ACCOUNTANT_ONLY = 'Only the Accountant can do this.';
const YEAR_CLOSED = 'This academic year is closed.';
const MODES: ReceiptMode[] = ['Cash', 'UPI', 'Card', 'Cheque', 'Bank transfer', 'Online'];

const sentDto = (db: MockDb, requestId: string): RequestSentDto => {
  const r = db.approvalRequests.find((q) => q.id === requestId);
  return { requestId, no: r ? requestNo(r.seq) : '' };
};

const tellRole = (db: MockDb, schoolId: string, roleKeys: string[], text: string): void => {
  for (const a of db.assignments.filter((x) => x.schoolId === schoolId && roleKeys.includes(x.roleKey ?? ''))) {
    const p = db.people.find((q) => q.id === a.personId);
    if (p?.mobile) sendMessage('sms', p.mobile, text);
  }
};

/* ---------- cheques (screen 5) ---------- */

function chequeRow(db: MockDb, c: ChequeRecord): ChequeRowDto {
  return {
    id: c.id,
    receivedAt: c.receivedAt,
    studentId: c.studentId,
    studentName: studentName(db.students.find((s) => s.id === c.studentId)),
    receiptId: c.receiptId,
    receiptNo: db.receipts.find((r) => r.id === c.receiptId)?.no ?? '',
    number: c.number,
    bank: c.bank,
    date: c.date,
    amount: c.amount,
    status: c.status,
    depositedOn: c.depositedOn ?? null,
    clearedOn: c.clearedOn ?? null,
    bouncedOn: c.bouncedOn ?? null,
    bounceReason: c.bounceReason ?? null,
  };
}

route('GET', '/schools/:id/fees/cheques', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const year = currentYear(db, x.s.id);
  const ownOnly = x.c.kind === 'school' && x.c.assignment.roleKey === 'cashier';
  const all = db.cheques
    .filter((c) => c.schoolId === x.s.id)
    .filter((c) => !ownOnly || db.receipts.find((r) => r.id === c.receiptId)?.collectedById === x.c.person.id)
    .sort((a, b) => b.receivedAt - a.receivedAt);
  const filter = CHEQUE_FILTERS.find((f) => f === ctx.query.filter) ?? 'All';
  const status = chequeFilterStatus[filter];
  const rows = all.filter((c) => !status || c.status === status).map((c) => chequeRow(db, c));
  const count = (s: ChequeRecord['status']): number => all.filter((c) => c.status === s).length;
  const act = canOf(x, year).cheque;
  const dto: ChequesDto = { rows, counts: { all: all.length, toDeposit: count('Received'), atBank: count('Deposited'), cleared: count('Cleared'), bounced: count('Bounced') }, bounceCharge: BOUNCE_CHARGE, can: { act }, reason: act ? null : year?.status === 'closed' ? YEAR_CLOSED : ACCOUNTANT_ONLY };
  return dto;
});

function chequeOf(x: Ctx, cid: string | undefined): ChequeRecord {
  requireFee(x.c, x.s, x.acc.setup, ACCOUNTANT_ONLY);
  const c = x.c.db.cheques.find((q) => q.id === cid && q.schoolId === x.s.id);
  if (!c) throw notFound('This cheque was not found.');
  const receipt = x.c.db.receipts.find((r) => r.id === c.receiptId);
  const year = receipt && x.c.db.academicYears.find((y) => y.id === receipt.yearId);
  if (year?.status === 'closed') throw new HttpError(409, 'YEAR_CLOSED', YEAR_CLOSED);
  return c;
}

function dateWindow(date: string, from: string, today: string, label: string): void {
  if (date > today) throw badRequest('VALIDATION_ERROR', `${label} cannot be in the future.`, { date: `${label} cannot be in the future.` });
  if (date < from) throw badRequest('VALIDATION_ERROR', `${label} cannot be before ${from}.`, { date: `${label} cannot be before ${from}.` });
}

function step(c: ChequeRecord, to: ChequeRecord['status']): void {
  const err = chequeStepError(c.status, to);
  if (err) throw new HttpError(409, 'CHEQUE_STEP', err);
}

route('PUT', '/schools/:id/fees/cheques/:cid/deposit', (ctx) => {
  const x = open(ctx);
  const c = chequeOf(x, ctx.params.cid);
  const body = validate(chequeStepSchema, ctx.body);
  step(c, 'Deposited');
  dateWindow(body.date, dayOf(c.receivedAt), dayOf(ctx.now), 'Deposit date');
  c.status = 'Deposited';
  c.depositedOn = body.date;
  logEvent('cheque_deposited', c.number, x.c.person.id);
  return chequeRow(x.c.db, c);
});

route('POST', '/schools/:id/fees/cheques/deposit', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup, ACCOUNTANT_ONLY);
  const body = validate(chequeBulkSchema, ctx.body);
  const list = body.ids.map((cid) => chequeOf(x, cid));
  for (const c of list) {
    step(c, 'Deposited');
    dateWindow(body.date, dayOf(c.receivedAt), dayOf(ctx.now), 'Deposit date');
  }
  for (const c of list) {
    c.status = 'Deposited';
    c.depositedOn = body.date;
  }
  logEvent('cheque_deposited', `${list.length} cheques`, x.c.person.id);
  return list.map((c) => chequeRow(x.c.db, c));
});

route('PUT', '/schools/:id/fees/cheques/:cid/clear', (ctx) => {
  const x = open(ctx);
  const c = chequeOf(x, ctx.params.cid);
  const body = validate(chequeStepSchema, ctx.body);
  step(c, 'Cleared');
  dateWindow(body.date, c.depositedOn ?? dayOf(c.receivedAt), dayOf(ctx.now), 'Cleared date');
  c.status = 'Cleared';
  c.clearedOn = body.date;
  logEvent('cheque_cleared', c.number, x.c.person.id);
  return chequeRow(x.c.db, c);
});

route('PUT', '/schools/:id/fees/cheques/:cid/bounce', (ctx) => {
  const x = open(ctx);
  const c = chequeOf(x, ctx.params.cid);
  const body = validate(chequeBounceSchema, ctx.body);
  step(c, 'Bounced');
  dateWindow(body.date, c.depositedOn ?? dayOf(c.receivedAt), dayOf(ctx.now), 'Bounce date');
  if (body.reason === 'Other' && !(body.note ?? '').trim()) throw badRequest('VALIDATION_ERROR', 'Write a short note.', { note: 'Write a short note.' });
  bounceCheque(x.c.db, c.id, { date: body.date, reason: body.reason, note: body.note ?? '', charge: body.charge }, ctx.now, x.c.person);
  return chequeRow(x.c.db, c);
});

/* ---------- day close (screen 6) ---------- */

function dayDto(x: Ctx, date: string, today: string): DayCloseDto {
  const { db } = x.c;
  const year = currentYear(db, x.s.id);
  const receipts = db.receipts.filter((r) => r.schoolId === x.s.id && dayOf(r.at) === date && receiptCounts(r.status));
  const byMode = MODES.map((mode) => {
    const list = receipts.filter((r) => r.mode === mode);
    return { mode, count: list.length, amount: list.reduce((s, r) => s + r.total - r.creditUsed, 0) };
  }).filter((m) => m.count > 0);
  const cashSystem = byMode.find((m) => m.mode === 'Cash')?.amount ?? 0;
  const cancelled = db.receipts.filter((r) => r.schoolId === x.s.id && r.status === 'Cancelled' && r.cancel?.decidedAt !== undefined && dayOf(r.cancel.decidedAt) === date);
  const bounced = db.cheques.filter((c) => c.schoolId === x.s.id && c.bouncedOn === date);
  const rec = db.dayCloses.find((d) => d.schoolId === x.s.id && d.date === date);
  const closed = rec?.status === 'Closed';
  const ownDay = x.acc.setup || date === today;
  const days = new Set<string>([...db.receipts.filter((r) => r.schoolId === x.s.id).map((r) => dayOf(r.at)), ...db.dayCloses.filter((d) => d.schoolId === x.s.id).map((d) => d.date), today]);
  const cashOn = (d: string): number => db.receipts.filter((r) => r.schoolId === x.s.id && r.mode === 'Cash' && dayOf(r.at) === d && receiptCounts(r.status)).reduce((s, r) => s + r.total - r.creditUsed, 0);
  const diff = rec && closed ? dayDifference(cashOn(date), rec.counted) : null;
  const canAct = canOf(x, year);
  const dto: DayCloseDto = {
    date,
    status: closed ? 'Closed' : 'Open',
    byMode,
    total: byMode.reduce((s, m) => s + m.amount, 0),
    cashSystem,
    cancelled: { count: cancelled.length, amount: cancelled.reduce((s, r) => s + r.total, 0) },
    bounced: { count: bounced.length, amount: bounced.reduce((s, c) => s + c.amount, 0) },
    counted: rec && closed ? rec.counted : null,
    difference: diff ? diff.amount : null,
    differenceLabel: diff ? diff.label : null,
    remark: rec && closed ? rec.remark : '',
    closedBy: rec && closed ? (rec.closedBy ?? null) : null,
    closedAt: rec && closed ? (rec.closedAt ?? null) : null,
    reopened: rec?.reopenedBy && rec.reopenedAt ? { by: rec.reopenedBy, at: rec.reopenedAt, reason: rec.reopenReason ?? '' } : null,
    nothingToClose: !closed && receipts.length === 0 && cancelled.length === 0,
    recent: [...days]
      .sort((a, b) => b.localeCompare(a))
      .slice(0, 10)
      .map((d) => {
        const r = db.dayCloses.find((q) => q.schoolId === x.s.id && q.date === d);
        const isClosed = r?.status === 'Closed';
        return { date: d, status: isClosed ? ('Closed' as const) : ('Open' as const), cashSystem: cashOn(d), counted: isClosed ? (r?.counted ?? null) : null, difference: isClosed ? (r?.difference ?? null) : null, closedBy: isClosed ? (r?.closedBy ?? null) : null };
      }),
    can: { close: canAct.closeDay && ownDay && !closed && date <= today, reopen: canAct.reopenDay && closed, pickDate: x.acc.setup },
    reason: year?.status === 'closed' ? YEAR_CLOSED : null,
  };
  return dto;
}

route('GET', '/schools/:id/fees/day-close', (ctx) => {
  const x = open(ctx);
  const today = dayOf(ctx.now);
  const asked = ctx.query.date && /^\d{4}-\d{2}-\d{2}$/.test(ctx.query.date) ? ctx.query.date : today;
  const date = x.acc.setup || x.c.kind === 'trust' || x.acc.principal ? asked : today;
  return dayDto(x, date > today ? today : date, today);
});

route('POST', '/schools/:id/fees/day-close', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.collect, 'Only the Cashier and the Accountant can close the day.');
  const { db } = x.c;
  const today = dayOf(ctx.now);
  const body = validate(closeDaySchema, ctx.body);
  if (body.date > today) throw badRequest('VALIDATION_ERROR', 'You cannot close a day that has not come.', { date: 'You cannot close a day that has not come.' });
  if (!x.acc.setup && body.date !== today) throw forbidden('NOT_ALLOWED', 'The Cashier closes today only.');
  const year = currentYear(db, x.s.id);
  if (year?.status === 'closed') throw new HttpError(409, 'YEAR_CLOSED', YEAR_CLOSED);
  if (dayClosed(db, x.s.id, body.date)) throw new HttpError(409, 'ALREADY_CLOSED', 'This day is already closed.');
  const before = dayDto(x, body.date, today);
  if (before.nothingToClose) throw badRequest('NOTHING_TO_CLOSE', 'There is nothing to close for this date.');
  const diff = dayDifference(before.cashSystem, body.counted);
  const remark = (body.remark ?? '').trim();
  if (diff.amount !== 0 && !remark) throw badRequest('VALIDATION_ERROR', DIFFERENCE_REMARK, { remark: DIFFERENCE_REMARK });
  const totals: Record<string, number> = {};
  for (const m of before.byMode) totals[m.mode] = m.amount;
  const existing = db.dayCloses.find((d) => d.schoolId === x.s.id && d.date === body.date);
  const rec = existing ?? { id: id('day'), orgId: x.s.orgId, schoolId: x.s.id, date: body.date, status: 'Open' as const, totals: {}, counted: 0, difference: 0, remark: '' };
  rec.status = 'Closed';
  rec.totals = totals;
  rec.counted = body.counted;
  rec.difference = diff.amount;
  rec.remark = remark;
  rec.closedBy = x.c.person.name;
  rec.closedAt = ctx.now;
  if (!existing) db.dayCloses.push(rec);
  logEvent('day_closed', `${x.s.name} ${body.date}: ${diff.label}`, x.c.person.id);
  if (diff.amount !== 0) tellRole(db, x.s.id, ['accountant', 'principal'], `${x.s.name}: the day ${body.date} was closed with cash ${diff.label.toLowerCase()}. ${remark}`);
  return dayDto(x, body.date, today);
});

route('POST', '/schools/:id/fees/day-close/:date/reopen', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup, ACCOUNTANT_ONLY);
  const { db } = x.c;
  const body = validate(reopenDaySchema, ctx.body);
  const rec = db.dayCloses.find((d) => d.schoolId === x.s.id && d.date === ctx.params.date);
  if (!rec || rec.status !== 'Closed') throw new HttpError(409, 'NOT_CLOSED', 'This day is not closed.');
  rec.status = 'Open';
  rec.reopenedBy = x.c.person.name;
  rec.reopenedAt = ctx.now;
  rec.reopenReason = body.reason;
  logEvent('day_reopened', `${x.s.name} ${rec.date}: ${body.reason}`, x.c.person.id);
  return dayDto(x, rec.date, dayOf(ctx.now));
});

/* ---------- cancel a receipt (screen 7) ---------- */

route('POST', '/schools/:id/fees/receipts/:rid/cancel', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.collect, 'Only the Cashier and the Accountant can request a cancel.');
  const { db } = x.c;
  const r = db.receipts.find((q) => q.id === ctx.params.rid && q.schoolId === x.s.id);
  if (!r) throw notFound('This receipt was not found.');
  const body = validate(cancelReceiptSchema, ctx.body);
  const year = db.academicYears.find((y) => y.id === r.yearId);
  const block = cancelBlockOf(r, refundOpenOn(db, r.id), year?.status === 'closed');
  if (block) throw new HttpError(409, 'CANNOT_CANCEL', block);
  if (openRequestOf(db, 'receipt', r.id)) throw new HttpError(409, 'REQUEST_OPEN', 'A cancel request is already waiting for this receipt.');
  const st = db.students.find((s) => s.id === r.studentId);
  const req = raiseRequest(
    db,
    { orgId: x.s.orgId, action: 'receipt_cancel', schoolId: x.s.id, recordKind: 'receipt', recordId: r.id, amount: r.total, title: `Cancel receipt ${r.no} · ${studentName(st)}`, detail: body.reason, maker: x.c.person, ...(body.attachments ? { attachments: body.attachments } : {}) },
    ctx.now,
    x.c.today,
  );
  r.status = 'Cancel requested';
  r.cancel = { requestId: req.id, requestedBy: x.c.person.name, requestedById: x.c.person.id, reason: body.reason, at: ctx.now };
  logEvent('receipt_cancel_requested', `${r.no} (${requestNo(req.seq)})`, x.c.person.id);
  return sentDto(db, req.id);
});

/* ---------- refund (screen 8) ---------- */

function studentOf(x: Ctx, sid: string | undefined) {
  const st = x.c.db.students.find((s) => s.id === sid && s.schoolId === x.s.id);
  if (!st) throw notFound('This student was not found.');
  return st;
}

function pendingCredit(db: MockDb, studentId: string, yearId: string): number {
  return db.refunds.filter((f) => f.studentId === studentId && f.yearId === yearId && f.source === 'credit' && (f.status === 'Requested' || f.status === 'Approved')).reduce((s, f) => s + f.amount, 0);
}

route('GET', '/schools/:id/students/:sid/refund-options', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const st = studentOf(x, ctx.params.sid);
  const year = payYearOf(db, x.s.id, st.id) ?? currentYear(db, x.s.id);
  const sources: RefundSourceDto[] = [];
  if (year) {
    for (const l of refundableLines(db, st.id, year.id)) {
      const head = db.feeHeads.find((h) => h.id === l.line.headId)?.name ?? '';
      sources.push({ key: `line:${l.item.id}`, kind: 'line', itemId: l.item.id, receiptId: l.receipt.id, label: `${head} · ${l.line.period}, ${rupeeText(l.max)} paid on ${l.receipt.no}`, max: l.max });
    }
    const credit = creditOf(db, st.id, year.id) - pendingCredit(db, st.id, year.id);
    if (credit > 0) sources.push({ key: 'credit', kind: 'credit', label: `Credit ${rupeeText(credit)}`, max: credit });
  }
  const awaiting = db.refunds
    .filter((f) => f.studentId === st.id && f.status === 'Approved')
    .map((f) => ({ id: f.id, requestNo: sentDto(db, f.requestId).no, amount: f.amount, label: f.source === 'credit' ? 'Credit' : (db.feeHeads.find((h) => h.id === db.feeItems.find((i) => i.id === f.itemId)?.headId)?.name ?? 'Refund'), mode: f.mode }));
  const dto: RefundOptionsDto = { studentId: st.id, studentName: studentName(st), sources, awaiting, can: x.acc.setup && year?.status !== 'closed', reason: !x.acc.setup ? ACCOUNTANT_ONLY : year?.status === 'closed' ? YEAR_CLOSED : null };
  return dto;
});

route('POST', '/schools/:id/students/:sid/refunds', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup, ACCOUNTANT_ONLY);
  const { db } = x.c;
  const st = studentOf(x, ctx.params.sid);
  const year = payYearOf(db, x.s.id, st.id) ?? currentYear(db, x.s.id);
  if (!year) throw notFound('This student has no open academic year.');
  const body = validate(refundSchema, ctx.body);
  let max = 0;
  let line: ReturnType<typeof refundableLines>[number] | undefined;
  if (body.kind === 'line') {
    line = refundableLines(db, st.id, year.id).find((l) => l.item.id === body.itemId);
    if (!line) throw badRequest('NOTHING_TO_REFUND', 'Nothing can be refunded for this student.', { itemId: 'Pick what to refund.' });
    max = refundMax(line.line.amount - line.line.refunded, 0);
    max = Math.min(max, line.max);
  } else {
    max = creditOf(db, st.id, year.id) - pendingCredit(db, st.id, year.id);
  }
  if (body.amount > max) throw badRequest('VALIDATION_ERROR', refundOverError(max), { amount: refundOverError(max) });
  const fields: Record<string, string> = {};
  if (body.mode === 'Bank transfer') {
    if (!body.holder) fields.holder = 'Enter the account holder.';
    if (!body.accountNo || !accountNoOk(body.accountNo)) fields.accountNo = ACCOUNT_NO_ERROR;
    if (!body.ifsc || !ifscOk(body.ifsc)) fields.ifsc = IFSC_ERROR;
  }
  if (body.mode === 'Cheque' && !body.payee) fields.payee = 'Enter the payee name.';
  const firstErr = Object.values(fields)[0];
  if (firstErr) throw badRequest('VALIDATION_ERROR', firstErr, fields);
  const fid = id('rfd');
  const req = raiseRequest(
    db,
    { orgId: x.s.orgId, action: 'refund', schoolId: x.s.id, recordKind: 'refund', recordId: fid, amount: body.amount, title: `Refund ${rupeeText(body.amount)} · ${studentName(st)}`, detail: body.reason, maker: x.c.person },
    ctx.now,
    x.c.today,
  );
  db.refunds.push({
    id: fid,
    orgId: x.s.orgId,
    schoolId: x.s.id,
    studentId: st.id,
    yearId: year.id,
    source: body.kind,
    ...(line ? { receiptId: line.receipt.id, itemId: line.item.id } : {}),
    amount: body.amount,
    reason: body.reason,
    mode: body.mode,
    ...(body.holder ? { holder: body.holder } : {}),
    ...(body.accountNo ? { accountNo: body.accountNo } : {}),
    ...(body.ifsc ? { ifsc: body.ifsc.toUpperCase() } : {}),
    ...(body.payee ? { payee: body.payee } : {}),
    requestId: req.id,
    status: 'Requested',
    createdBy: x.c.person.name,
    createdAt: ctx.now,
  });
  logEvent('refund_requested', `${requestNo(req.seq)} ${rupeeText(body.amount)}`, x.c.person.id);
  const dto: RefundDto = { id: fid, requestNo: requestNo(req.seq), status: 'Requested', amount: body.amount };
  return dto;
});

route('PUT', '/schools/:id/fees/refunds/:fid/pay', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup, ACCOUNTANT_ONLY);
  const { db } = x.c;
  const f = db.refunds.find((q) => q.id === ctx.params.fid && q.schoolId === x.s.id);
  if (!f) throw notFound('This refund was not found.');
  const body = validate(refundPaySchema, ctx.body);
  if (f.status !== 'Approved') throw new HttpError(409, 'NOT_APPROVED', f.status === 'Paid' ? 'This refund is already paid.' : 'This refund is not approved yet.');
  const today = dayOf(ctx.now);
  if (body.paidOn > today) throw badRequest('VALIDATION_ERROR', 'Paid on cannot be in the future.', { paidOn: 'Paid on cannot be in the future.' });
  if (f.mode !== 'Cash' && !(body.reference ?? '').trim()) throw badRequest('VALIDATION_ERROR', 'Enter the reference.', { reference: 'Enter the reference.' });
  if (f.source === 'line') {
    const item = db.feeItems.find((i) => i.id === f.itemId);
    const receipt = db.receipts.find((r) => r.id === f.receiptId);
    const line = receipt?.lines.find((l) => l.itemId === f.itemId);
    if (!item || !line) throw new HttpError(409, 'CANNOT_PAY', 'The paid line no longer exists.');
    item.refunded = (item.refunded ?? 0) + f.amount;
    line.refunded += f.amount;
  } else {
    db.feeCredits.push({ id: id('fcr'), studentId: f.studentId, yearId: f.yearId, amount: -f.amount, reason: 'Refunded to the family', at: ctx.now });
  }
  f.status = 'Paid';
  f.paidOn = body.paidOn;
  f.paidBy = x.c.person.name;
  if (body.reference) f.reference = body.reference.trim();
  addLedger(db, { studentId: f.studentId, yearId: f.yearId, at: ctx.now, kind: 'Refund', detail: `Refund ${f.mode.toLowerCase()} · ${f.reason}`, amount: f.amount, effect: 0, ref: { kind: 'request', id: f.requestId }, by: x.c.person.name });
  logEvent('refund_paid', `${rupeeText(f.amount)} ${f.mode}`, x.c.person.id);
  const dto: RefundDto = { id: f.id, requestNo: sentDto(db, f.requestId).no, status: 'Paid', amount: f.amount };
  return dto;
});

/* ---------- ad-hoc charge (screen 9) ---------- */

function chargeYear(db: MockDb, x: Ctx, studentId: string): AcademicYearRecord | undefined {
  return payYearOf(db, x.s.id, studentId) ?? currentYear(db, x.s.id);
}

route('GET', '/schools/:id/students/:sid/charge-options', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const st = studentOf(x, ctx.params.sid);
  const year = chargeYear(db, x, st.id);
  const today = dayOf(ctx.now);
  const last = year?.end ?? today;
  const week = addDaysIso(today, 7);
  const dto: ChargeOptionsDto = {
    studentId: st.id,
    studentName: studentName(st),
    heads: db.feeHeads.filter((h) => h.orgId === x.s.orgId && h.type === 'Ad-hoc' && h.active).map((h) => ({ id: h.id, name: h.name, account: db.feeAccounts.find((a) => a.id === h.accountId)?.shortName ?? '' })),
    firstDay: today,
    lastDay: last,
    defaultDue: week > last ? last : week,
    can: x.acc.setup && !!year && year.status !== 'closed',
    reason: !x.acc.setup ? ACCOUNTANT_ONLY : year?.status === 'closed' ? YEAR_CLOSED : null,
  };
  return dto;
});

route('POST', '/schools/:id/students/:sid/charges', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup, ACCOUNTANT_ONLY);
  const { db } = x.c;
  const st = studentOf(x, ctx.params.sid);
  const year = chargeYear(db, x, st.id);
  if (!year) throw notFound('This student has no open academic year.');
  if (year.status === 'closed') throw new HttpError(409, 'YEAR_CLOSED', YEAR_CLOSED);
  const body = validate(chargeSchema, ctx.body);
  const head = db.feeHeads.find((h) => h.id === body.headId && h.orgId === x.s.orgId);
  if (!head || head.type !== 'Ad-hoc' || !head.active) throw badRequest('VALIDATION_ERROR', 'Pick a fee head', { headId: 'Pick a fee head' });
  const today = dayOf(ctx.now);
  if (body.due < today || body.due > year.end) throw badRequest('VALIDATION_ERROR', 'Choose a date from today to the end of the year.', { due: 'Choose a date from today to the end of the year.' });
  const key = `${st.id}:${head.id}`;
  if (openRequestOf(db, 'charge', key)) throw new HttpError(409, 'REQUEST_OPEN', 'A request for this charge is already waiting.');
  ensureBilled(db, st.id, year.id, ctx.now);
  const req = raiseRequest(
    db,
    {
      orgId: x.s.orgId,
      action: 'adhoc_charge',
      schoolId: x.s.id,
      recordKind: 'charge',
      recordId: key,
      amount: body.amount,
      title: `Charge ${head.name} ${rupeeText(body.amount)} · ${studentName(st)}`,
      detail: body.reason,
      maker: x.c.person,
      payload: { studentId: st.id, yearId: year.id, headId: head.id, amount: body.amount, reason: body.reason, due: body.due },
      ...(body.attachments ? { attachments: body.attachments } : {}),
    },
    ctx.now,
    x.c.today,
  );
  logEvent('charge_requested', `${requestNo(req.seq)} ${head.name}`, x.c.person.id);
  return sentDto(db, req.id);
});

/* ---------- student ledger (screen 10) ---------- */

route('GET', '/schools/:id/students/:sid/ledger', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const acc = feeAccess(c);
  if (!acc.plan) throw forbidden('NOT_ALLOWED', 'Your role cannot open student fees.');
  const { db } = c;
  const st = db.students.find((q) => q.id === ctx.params.sid && q.schoolId === s.id);
  if (!st) throw notFound('This student was not found.');
  const enrolled = db.enrolments.filter((e) => e.studentId === st.id);
  const years = db.academicYears.filter((y) => y.schoolId === s.id && enrolled.some((e) => e.yearId === y.id)).sort((a, b) => b.start.localeCompare(a.start));
  const year = years.find((y) => y.id === ctx.query.yearId) ?? years.find((y) => y.status === 'current') ?? years[0];
  const empty: LedgerDto = { studentId: st.id, year: null, years: [], summary: { billed: 0, concessions: 0, paid: 0, refunded: 0, balance: 0, credit: 0 }, rows: [], creditNote: null, left: false, can: { collect: false, charge: false, refund: false }, reason: null };
  if (!year) return empty;
  const closed = year.status === 'closed';
  if (!closed) ensureBilled(db, st.id, year.id, ctx.now);
  const items = db.feeItems.filter((i) => i.studentId === st.id && i.yearId === year.id);
  const credit = creditOf(db, st.id, year.id);
  const rows: LedgerRowDto[] = ledgerOf(db, st.id, year)
    .reverse()
    .map((r) => ({ id: r.id, at: r.at, kind: r.kind, detail: r.detail, amount: r.amount, balanceAfter: r.balanceAfter, by: r.by, receiptId: r.ref?.kind === 'receipt' ? r.ref.id : null, requestId: r.ref?.kind === 'request' ? r.ref.id : null }));
  const left = st.status !== 'active' && st.status !== 'detained';
  const live = !closed;
  const balance = items.reduce((t, i) => t + balanceOf(i), 0);
  const dto: LedgerDto = {
    studentId: st.id,
    year: { id: year.id, name: year.name, status: closed ? 'closed' : year.status === 'upcoming' ? 'upcoming' : 'current' },
    years: years.map((y) => ({ id: y.id, name: y.name })),
    summary: { billed: items.reduce((t, i) => t + i.amount, 0), concessions: items.reduce((t, i) => t + i.concession, 0), paid: items.reduce((t, i) => t + i.paid, 0), refunded: items.reduce((t, i) => t + (i.refunded ?? 0), 0), balance, credit },
    rows,
    creditNote: credit > 0 ? `Credit ${rupeeText(credit)} will be used on the next due.` : null,
    left,
    can: { collect: acc.collect && live && balance > 0, charge: acc.setup && live, refund: acc.setup && live },
    reason: closed ? 'This academic year is closed.' : null,
  };
  return dto;
});

export type { RequestCtx };
export { receiptDto };

/* ---------- public receipt check (the QR on a printed receipt; no sign in, no personal data) ---------- */

route('GET', '/public/receipts/check', (ctx) => {
  const no = (ctx.query.no ?? '').trim();
  const db = getDb();
  const r = no ? db.receipts.find((q) => q.no === no) : undefined;
  if (!r) throw notFound('No receipt with this number was found.');
  const school = db.schools.find((x) => x.id === r.schoolId);
  const dto: PublicReceiptCheckDto = { no: r.no, school: school?.name ?? '', amount: r.total, date: dayOf(r.at), status: r.status };
  return dto;
});
