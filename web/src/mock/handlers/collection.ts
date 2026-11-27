import type {
  AttentionDto,
  CollectHitDto,
  CollectLineDto,
  CollectionCan,
  CollectionDashboardDto,
  CollectStudentDto,
  PayPreviewDto,
  PayResultDto,
  ReceiptDto,
  ReceiptMode,
  ReceiptRowDto,
  ReceiptsDto,
} from '@/api/dto/collection';
import { amountInWords, chequeProblems, PAY_MODES, receiptCounts, referenceError } from '@/domain/collection';
import { rupeeText } from '@/domain/fees';
import { CLASS_LABELS } from '@/domain/school';
import { paySchema } from '@/lib/validationCollection';
import type { AcademicYearRecord, MockDb, ReceiptRecord, SchoolRecord, StudentRecord } from '../db';
import {
  balanceOf,
  balanceTotal,
  currentYear,
  dayClosed,
  dayOf,
  openLinesOf,
  parentMobile,
  paymentByKey,
  peekReceiptNo,
  planPayment,
  postPayment,
  studentName,
} from '../collectionService';
import { feeAccess, requireFee, type FeeAcc } from '../feeAccess';
import { creditOf, ensureBilled, ensureFeeDefaults, instalmentLabel, structureForClass } from '../feeService';
import { badRequest, forbidden, notFound } from '../http';
import { route, type RequestCtx } from '../server';
import { logEvent, sendMessage } from '../services';
import { validate } from './auth';
import { caller, findSchool, type Caller } from './schools';

/**
 * Flow 12a (screens 1 to 4): the collection dashboard, the counter, the receipt and the receipts list.
 * Money is taken only by `collect` roles (Cashier, Accountant); everyone else with access reads.
 */

const NO_VIEW = 'Your role cannot open fee collection.';
const NO_COLLECT = 'Only the Cashier and the Accountant can collect fees.';

export interface Ctx {
  c: Caller;
  s: SchoolRecord;
  acc: FeeAcc;
}

export function open(ctx: RequestCtx): Ctx {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const acc = feeAccess(c);
  if (!acc.collectView) throw forbidden('NOT_ALLOWED', NO_VIEW);
  ensureFeeDefaults(c.db, c.org.id, ctx.now);
  return { c, s, acc };
}

export const canOf = (x: Ctx, year: AcademicYearRecord | undefined): CollectionCan => {
  const live = !!year && year.status !== 'closed';
  return { collect: x.acc.collect && live, closeDay: x.acc.collect && live, reopenDay: x.acc.setup && live, cheque: x.acc.setup && live, refund: x.acc.setup && live, charge: x.acc.setup && live };
};

export function classOf(db: MockDb, studentId: string, yearId: string): { id: string; name: string } {
  const en = db.enrolments.find((e) => e.studentId === studentId && e.yearId === yearId);
  const cls = en && db.classes.find((k) => k.id === en.classId);
  return { id: cls?.id ?? '', name: cls ? CLASS_LABELS[cls.key] : '' };
}

export const seriesOf = (no: string): string => no.split('/')[0] ?? '';

export function chequePending(db: MockDb, r: ReceiptRecord): boolean {
  if (!r.chequeId || r.status !== 'Valid') return false;
  const c = db.cheques.find((x) => x.id === r.chequeId);
  return !!c && c.status !== 'Cleared';
}

/** What the parent gave to identify the payment: cheque number and bank, or the typed reference. */
function referenceOf(db: MockDb, r: ReceiptRecord): string {
  const c = r.chequeId ? db.cheques.find((q) => q.id === r.chequeId) : undefined;
  return c ? `Cheque ${c.number}, ${c.bank}` : r.reference;
}

export function rowDto(db: MockDb, r: ReceiptRecord): ReceiptRowDto {
  return {
    id: r.id,
    no: r.no,
    at: r.at,
    studentId: r.studentId,
    studentName: studentName(db.students.find((s) => s.id === r.studentId)),
    className: classOf(db, r.studentId, r.yearId).name,
    series: seriesOf(r.no),
    mode: r.mode,
    amount: r.total - r.creditUsed,
    collectedBy: r.collectedBy,
    status: r.status,
    chequePending: chequePending(db, r),
    reference: referenceOf(db, r),
    remark: r.remark,
  };
}

const MODES: ReceiptMode[] = [...PAY_MODES, 'Online'];
const DAY_MS = 86_400_000;

/* ---------- dashboard (screen 1) ---------- */

route('GET', '/schools/:id/fees/collection/dashboard', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const year = currentYear(db, x.s.id);
  const today = dayOf(ctx.now);
  const can = canOf(x, year);
  const empty: CollectionDashboardDto = { schoolId: x.s.id, schoolName: x.s.name, year: null, today: { total: 0, byMode: [] }, lastDays: [], thisYear: { collected: 0, billed: 0 }, overdue: { amount: 0, students: 0 }, next: null, byClass: [], bySeries: [], attention: [], latest: [], empty: true, can, reason: null };
  if (!year) return empty;
  const students = new Set(db.students.filter((s) => s.schoolId === x.s.id).map((s) => s.id));
  const items = db.feeItems.filter((i) => i.yearId === year.id && students.has(i.studentId));
  const receipts = db.receipts.filter((r) => r.schoolId === x.s.id && r.yearId === year.id && receiptCounts(r.status));
  const todays = receipts.filter((r) => dayOf(r.at) === today);
  const byMode = MODES.map((mode) => ({ mode, amount: todays.filter((r) => r.mode === mode).reduce((s, r) => s + r.total - r.creditUsed, 0) })).filter((m) => m.amount > 0);

  const unpaid = items.filter((i) => balanceOf(i) > 0);
  const overdueItems = unpaid.filter((i) => i.due < today);
  const nextDue = unpaid.filter((i) => i.due >= today).map((i) => i.due).sort()[0];
  const nextItems = nextDue ? unpaid.filter((i) => i.due === nextDue) : [];
  const first = nextItems[0];
  const nextStructure = first?.structureId ? db.feeStructures.find((s) => s.id === first.structureId) : undefined;

  const byClassMap = new Map<string, { className: string; collected: number; billed: number }>();
  for (const i of items) {
    const cls = classOf(db, i.studentId, year.id);
    const row = byClassMap.get(cls.id) ?? { className: cls.name || 'No class', collected: 0, billed: 0 };
    row.collected += i.paid;
    row.billed += i.amount - i.concession;
    byClassMap.set(cls.id, row);
  }
  const seriesMap = new Map<string, { series: string; receiptsToday: number; amountToday: number; amountYear: number }>();
  for (const r of receipts) {
    const k = seriesOf(r.no);
    const row = seriesMap.get(k) ?? { series: k, receiptsToday: 0, amountToday: 0, amountYear: 0 };
    row.amountYear += r.total - r.creditUsed;
    if (dayOf(r.at) === today) {
      row.receiptsToday += 1;
      row.amountToday += r.total - r.creditUsed;
    }
    seriesMap.set(k, row);
  }

  const attention: AttentionDto[] = [];
  const add = (key: string, text: string, count: number, href: string): void => {
    if (count > 0) attention.push({ key, text, count, href });
  };
  const cheques = db.cheques.filter((c) => c.schoolId === x.s.id);
  add('deposit', 'Cheques waiting to be deposited', cheques.filter((c) => c.status === 'Received').length, `/schools/${x.s.id}/fees/cheques`);
  add('bounced', 'Bounced cheques', cheques.filter((c) => c.status === 'Bounced').length, `/schools/${x.s.id}/fees/cheques`);
  add('cancel', 'Receipts with a cancel request', db.receipts.filter((r) => r.schoolId === x.s.id && r.status === 'Cancel requested').length, `/schools/${x.s.id}/fees/receipts`);
  add('refund', 'Refunds approved and waiting to be paid', db.refunds.filter((f) => f.schoolId === x.s.id && f.status === 'Approved').length, `/schools/${x.s.id}/fees/receipts`);
  const openDays = new Set(db.receipts.filter((r) => r.schoolId === x.s.id && dayOf(r.at) < today).map((r) => dayOf(r.at)));
  const closed = new Set(db.dayCloses.filter((d) => d.schoolId === x.s.id && d.status === 'Closed').map((d) => d.date));
  add('days', 'Days not closed', [...openDays].filter((d) => !closed.has(d)).length, `/schools/${x.s.id}/fees/day-close`);
  const noStructure = db.enrolments.filter((e) => e.schoolId === x.s.id && e.yearId === year.id && (e.status === 'active' || e.status === 'detained') && !structureForClass(db, year.id, e.classId)).length;
  add('structure', 'Students with no approved structure', noStructure, `/schools/${x.s.id}/fees/structures`);

  const dto: CollectionDashboardDto = {
    schoolId: x.s.id,
    schoolName: x.s.name,
    year: { id: year.id, name: year.name, status: year.status === 'closed' ? 'closed' : 'current' },
    today: { total: byMode.reduce((s, m) => s + m.amount, 0), byMode },
    lastDays: Array.from({ length: 7 }, (_, i) => {
      const date = dayOf(ctx.now - (6 - i) * DAY_MS);
      return { date, amount: receipts.filter((r) => dayOf(r.at) === date).reduce((s, r) => s + r.total - r.creditUsed, 0) };
    }),
    thisYear: { collected: items.reduce((s, i) => s + i.paid, 0), billed: items.reduce((s, i) => s + i.amount - i.concession, 0) },
    overdue: { amount: overdueItems.reduce((s, i) => s + balanceOf(i), 0), students: new Set(overdueItems.map((i) => i.studentId)).size },
    next: nextDue && first ? { label: instalmentLabel(nextStructure, first.instalment), due: nextDue, amount: nextItems.reduce((s, i) => s + balanceOf(i), 0) } : null,
    byClass: [...byClassMap.values()].sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true })),
    bySeries: [...seriesMap.values()].sort((a, b) => a.series.localeCompare(b.series)),
    attention,
    latest: [...db.receipts].filter((r) => r.schoolId === x.s.id && r.yearId === year.id).sort((a, b) => b.at - a.at).slice(0, 8).map((r) => rowDto(db, r)),
    empty: items.length === 0,
    can,
    reason: year.status === 'closed' ? 'This academic year is closed. Figures are read only.' : null,
  };
  return dto;
});

/* ---------- counter (screen 2) ---------- */

/** The year a child pays in: the Current year, else the Upcoming year they join. */
export function payYearOf(db: MockDb, schoolId: string, studentId: string): AcademicYearRecord | undefined {
  const years = db.academicYears.filter((y) => y.schoolId === schoolId && y.status !== 'closed');
  const mine = db.enrolments.filter((e) => e.studentId === studentId);
  return years.find((y) => y.status === 'current' && mine.some((e) => e.yearId === y.id)) ?? years.find((y) => y.status === 'upcoming' && mine.some((e) => e.yearId === y.id));
}

function findStudent(x: Ctx, sid: string | undefined): StudentRecord {
  const st = x.c.db.students.find((s) => s.id === sid && s.schoolId === x.s.id);
  if (!st) throw notFound('This student was not found.');
  return st;
}

function requireCollect(x: Ctx): void {
  requireFee(x.c, x.s, x.acc.collect, NO_COLLECT);
}

route('GET', '/schools/:id/fees/collection/students', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const q = (ctx.query.q ?? '').trim().toLowerCase();
  if (q.length < 2) return [] as CollectHitDto[];
  const families = new Set(db.guardians.filter((g) => g.mobile.includes(q.replace(/\s/g, ''))).map((g) => g.familyId));
  const hits: CollectHitDto[] = [];
  for (const st of db.students.filter((s) => s.schoolId === x.s.id && (s.status === 'active' || s.status === 'detained'))) {
    const name = studentName(st).toLowerCase();
    if (!(name.includes(q) || st.admissionNo.toLowerCase().includes(q) || (q.replace(/\s/g, '').length >= 4 && families.has(st.familyId)))) continue;
    const year = payYearOf(db, x.s.id, st.id);
    if (!year) continue;
    if (year.status !== 'closed') ensureBilled(db, st.id, year.id, ctx.now);
    hits.push({ id: st.id, name: studentName(st), className: classOf(db, st.id, year.id).name, admissionNo: st.admissionNo, due: balanceTotal(db, st.id, year.id), note: year.status === 'upcoming' ? `Joins ${year.name}` : null });
    if (hits.length >= 20) break;
  }
  return hits;
});

route('GET', '/schools/:id/fees/collection/students/:sid', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const st = findStudent(x, ctx.params.sid);
  const year = payYearOf(db, x.s.id, st.id);
  if (!year) throw notFound('This student has no open academic year.');
  ensureBilled(db, st.id, year.id, ctx.now);
  const today = dayOf(ctx.now);
  const lines = openLinesOf(db, st.id, year.id);
  const all = db.feeItems.filter((i) => i.studentId === st.id && i.yearId === year.id);
  const en = db.enrolments.find((e) => e.studentId === st.id && e.yearId === year.id);
  const structure = en ? structureForClass(db, year.id, en.classId) : undefined;
  const banners: CollectStudentDto['banners'] = [];
  if (en && !structure && !all.some((i) => i.source === 'structure')) banners.push({ tone: 'warning', text: 'No approved structure for this class.' });
  if (st.rte && all.length > 0 && balanceTotal(db, st.id, year.id) === 0) banners.push({ tone: 'info', text: 'RTE: nothing to collect.' });
  if (st.status !== 'active' && st.status !== 'detained') banners.push({ tone: 'warning', text: 'Left school.' });
  const concession = all.reduce((s, i) => s + i.concession, 0);
  if (concession > 0) banners.push({ tone: 'info', text: `Concession ${rupeeText(concession)} applied.` });
  const order = new Map(db.feeHeads.map((h, n) => [h.id, n]));
  const lineDtos: CollectLineDto[] = lines
    .sort((a, b) => Number(b.opening) - Number(a.opening) || a.due.localeCompare(b.due) || a.instalment - b.instalment || (order.get(a.item.headId) ?? 0) - (order.get(b.item.headId) ?? 0))
    .map((l) => ({
      itemId: l.item.id,
      headName: l.item.source === 'opening' && l.item.label ? l.item.label : (db.feeHeads.find((h) => h.id === l.item.headId)?.name ?? ''),
      period: l.item.source === 'opening' ? 'Opening balance' : l.item.source === 'adhoc' ? 'Charge' : l.item.source === 'service' ? (l.item.label ?? '') : instalmentLabel(structure, l.item.instalment),
      instalment: l.item.instalment,
      opening: l.opening,
      due: l.item.due,
      amount: l.item.amount,
      concession: l.item.concession,
      paid: l.item.paid,
      balance: l.balance,
      overdue: l.item.due < today,
    }));
  const nos = [...new Set(lines.filter((l) => !l.opening && l.instalment > 0).map((l) => l.instalment))].sort((a, b) => a - b);
  const upTo = nos.map((no) => ({ no, label: instalmentLabel(structure, no), amount: lines.filter((l) => l.opening || l.instalment === 0 || l.instalment <= no).reduce((s, l) => s + l.balance, 0) }));
  const siblings = db.students
    .filter((s) => s.familyId === st.familyId && s.id !== st.id && s.schoolId === x.s.id && (s.status === 'active' || s.status === 'detained'))
    .flatMap((s) => {
      const y = payYearOf(db, x.s.id, s.id);
      return y ? [{ id: s.id, name: studentName(s), className: classOf(db, s.id, y.id).name, due: balanceTotal(db, s.id, y.id) }] : [];
    });
  const parent = db.guardians.filter((g) => g.familyId === st.familyId);
  const dto: CollectStudentDto = {
    id: st.id,
    name: studentName(st),
    className: classOf(db, st.id, year.id).name,
    admissionNo: st.admissionNo,
    parent: (parent.find((g) => g.primary) ?? parent[0])?.name ?? '',
    balance: balanceTotal(db, st.id, year.id),
    credit: creditOf(db, st.id, year.id),
    banners,
    lines: lineDtos,
    upTo,
    siblings,
    canCollect: x.acc.collect && year.status !== 'closed' && !dayClosed(db, x.s.id, today),
    reason: !x.acc.collect ? NO_COLLECT : year.status === 'closed' ? 'This academic year is closed.' : dayClosed(db, x.s.id, today) ? 'Today is closed. Ask the Accountant to reopen it.' : null,
  };
  return dto;
});

/** Checks the mode, reference and cheque of a payment that takes money; answers field errors. */
function checkTaking(mode: ReceiptMode, reference: string, cheque: { number: string; bank: string; date: string } | undefined, today: string, received: number): void {
  if (received <= 0) return;
  const fields: Record<string, string> = {};
  if (mode === 'Cheque') {
    const p = chequeProblems(cheque ?? { number: '', bank: '', date: '' }, today);
    if (p.number) fields.chequeNumber = p.number;
    if (p.bank) fields.bank = p.bank;
    if (p.date) fields.chequeDate = p.date;
  } else if (mode !== 'Online') {
    const e = referenceError(mode, reference);
    if (e) fields.reference = e;
  }
  const first = Object.values(fields)[0];
  if (first) throw badRequest('VALIDATION_ERROR', first, fields);
}

route('POST', '/schools/:id/fees/collection/preview', (ctx) => {
  const x = open(ctx);
  requireCollect(x);
  const { db } = x.c;
  const body = validate(paySchema.partial({ key: true, mode: true }), ctx.body);
  const year = currentYearFor(db, x.s.id, body.lines);
  const plan = planPayment(db, { school: x.s, year, lines: body.lines, useCredit: body.useCredit });
  const ahead = new Map<string, number>();
  const receipts: PayPreviewDto['receipts'] = plan.groups.map((g) => {
    const account = db.feeAccounts.find((a) => a.id === g.accountId);
    if (!account) throw notFound('The receiving account was not found.');
    const n = ahead.get(account.main ? `m:${account.id}` : account.id) ?? 0;
    ahead.set(account.main ? `m:${account.id}` : account.id, n + 1);
    return { no: peekReceiptNo(db, account, x.s, year, n), account: account.shortName || account.holder, studentName: studentName(db.students.find((s) => s.id === g.studentId)), total: g.lines.reduce((s, l) => s + l.amount, 0) };
  });
  const dto: PayPreviewDto = { receipts, total: plan.total, creditUsed: plan.creditTotal, received: plan.received };
  return dto;
});

/** The year of the lines being paid (all lines of one payment belong to one year). */
function currentYearFor(db: MockDb, schoolId: string, lines: { itemId: string }[]): AcademicYearRecord {
  const item = db.feeItems.find((i) => i.id === lines[0]?.itemId);
  const year = item && db.academicYears.find((y) => y.id === item.yearId && y.schoolId === schoolId);
  if (!year) throw notFound('A fee line was not found.');
  if (lines.some((l) => db.feeItems.find((i) => i.id === l.itemId)?.yearId !== year.id)) throw badRequest('VALIDATION_ERROR', 'Pay one academic year at a time.', { lines: 'Pay one academic year at a time.' });
  return year;
}

route('POST', '/schools/:id/fees/collection/pay', (ctx) => {
  const x = open(ctx);
  requireCollect(x);
  const { db } = x.c;
  const body = validate(paySchema, ctx.body);
  const again = paymentByKey(db, x.s.orgId, body.key);
  const year = currentYearFor(db, x.s.id, body.lines);
  if (!again) {
    const plan = planPayment(db, { school: x.s, year, lines: body.lines, useCredit: body.useCredit });
    checkTaking(body.mode, body.reference ?? '', body.cheque, dayOf(ctx.now), plan.received);
  }
  const mode: ReceiptMode = body.mode;
  const r = postPayment(
    db,
    { school: x.s, year, lines: body.lines, mode, reference: body.reference ?? '', remark: body.remark ?? '', useCredit: body.useCredit, source: 'Counter', key: body.key, ...(body.cheque ? { cheque: body.cheque } : {}), actor: x.c.person },
    ctx.now,
  );
  const dto: PayResultDto = { paymentId: r.paymentId, receipts: r.receipts.map((rc) => ({ id: rc.id, no: rc.no, studentName: studentName(db.students.find((s) => s.id === rc.studentId)), total: rc.total })), repeated: r.repeated };
  return dto;
});

/* ---------- receipts (screens 3, 4) ---------- */

route('GET', '/schools/:id/fees/receipts', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const year = currentYear(db, x.s.id);
  const today = dayOf(ctx.now);
  const from = ctx.query.from || today;
  const to = ctx.query.to || today;
  const q = (ctx.query.q ?? '').trim().toLowerCase();
  // the Cashier sees their own receipts unless the counter switch is on
  const ownOnly = x.c.kind === 'school' && x.c.assignment.roleKey === 'cashier' && ctx.query.whole !== '1';
  const rows = db.receipts
    .filter((r) => r.schoolId === x.s.id)
    .filter((r) => dayOf(r.at) >= from && dayOf(r.at) <= to)
    .filter((r) => !ctx.query.series || seriesOf(r.no) === ctx.query.series)
    .filter((r) => !ctx.query.mode || r.mode === ctx.query.mode)
    .filter((r) => !ctx.query.classId || classOf(db, r.studentId, r.yearId).id === ctx.query.classId)
    .filter((r) => !ctx.query.by || r.collectedBy === ctx.query.by)
    .filter((r) => !ownOnly || r.collectedById === x.c.person.id)
    .filter((r) => {
      const s = ctx.query.status;
      if (!s) return true;
      if (s === 'Cheque pending') return chequePending(db, r);
      return r.status === s;
    })
    .filter((r) => {
      if (!q) return true;
      const st = db.students.find((s) => s.id === r.studentId);
      return r.no.toLowerCase().includes(q) || studentName(st).toLowerCase().includes(q) || (st?.admissionNo ?? '').toLowerCase().includes(q) || r.reference.toLowerCase().includes(q);
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, 500);
  const dto: ReceiptsDto = {
    rows: rows.map((r) => rowDto(db, r)),
    total: rows.filter((r) => receiptCounts(r.status)).reduce((s, r) => s + r.total - r.creditUsed, 0),
    count: rows.length,
    series: [...new Set(db.receipts.filter((r) => r.schoolId === x.s.id).map((r) => seriesOf(r.no)))].sort(),
    classes: db.classes.filter((k) => year && k.yearId === year.id && k.schoolId === x.s.id).map((k) => ({ id: k.id, name: CLASS_LABELS[k.key] })),
    collectors: [...new Set(db.receipts.filter((r) => r.schoolId === x.s.id).map((r) => r.collectedBy))].sort(),
    ownOnly,
    can: canOf(x, year),
  };
  return dto;
});

export function receiptDto(x: Ctx, r: ReceiptRecord): ReceiptDto {
  const { db } = x.c;
  const st = db.students.find((s) => s.id === r.studentId);
  const year = db.academicYears.find((y) => y.id === r.yearId);
  const account = db.feeAccounts.find((a) => a.id === r.accountId);
  const cheque = r.chequeId ? db.cheques.find((c) => c.id === r.chequeId) : undefined;
  const guardians = st ? db.guardians.filter((g) => g.familyId === st.familyId) : [];
  const req = r.cancel ? db.approvalRequests.find((q) => q.id === r.cancel?.requestId) : undefined;
  const history: ReceiptDto['history'] = [{ at: r.at, by: r.collectedBy, text: 'Issued' }];
  if (r.printed > 0) history.push({ at: r.at, by: r.collectedBy, text: `Printed ${r.printed} time${r.printed === 1 ? '' : 's'}` });
  if (r.sentTo) history.push({ at: r.at, by: r.collectedBy, text: `Sent to ${r.sentTo}` });
  if (r.cancel) history.push({ at: r.cancel.at, by: r.cancel.requestedBy, text: 'Cancel requested' });
  if (r.cancel?.decidedAt) history.push({ at: r.cancel.decidedAt, by: r.cancel.decidedBy ?? '', text: r.cancel.approved ? 'Cancelled' : 'Cancel request refused' });
  if (cheque) {
    if (cheque.depositedOn) history.push({ at: Date.parse(`${cheque.depositedOn}T12:00:00Z`), by: 'Accountant', text: 'Cheque deposited' });
    if (cheque.clearedOn) history.push({ at: Date.parse(`${cheque.clearedOn}T12:00:00Z`), by: 'Accountant', text: 'Cheque cleared' });
    if (cheque.bouncedOn) history.push({ at: Date.parse(`${cheque.bouncedOn}T12:00:00Z`), by: 'Accountant', text: `Cheque bounced: ${cheque.bounceReason ?? ''}` });
  }
  const refundOpen = db.refunds.some((f) => f.receiptId === r.id && (f.status === 'Requested' || f.status === 'Approved' || f.status === 'Paid'));
  const block = x.acc.collect ? cancelBlockOf(r, refundOpen, year?.status === 'closed') : 'Only the Cashier and the Accountant can request a cancel.';
  const dto: ReceiptDto = {
    id: r.id,
    no: r.no,
    at: r.at,
    status: r.status,
    mode: r.mode,
    reference: r.mode === 'Card' ? r.reference.slice(0, 4) : r.reference,
    remark: r.remark,
    school: { name: x.s.name, address: [x.s.address, x.s.city].filter(Boolean).join(', '), phone: x.s.phone },
    accountHolder: account?.holder ?? '',
    student: { id: r.studentId, name: studentName(st), className: classOf(db, r.studentId, r.yearId).name, admissionNo: st?.admissionNo ?? '', parent: (guardians.find((g) => g.primary) ?? guardians[0])?.name ?? '' },
    yearName: year?.name ?? '',
    lines: r.lines.map((l) => ({ head: db.feeHeads.find((h) => h.id === l.headId)?.name ?? '', period: l.period, amount: l.amount, refunded: l.refunded })),
    total: r.total,
    totalWords: amountInWords(r.total),
    creditUsed: r.creditUsed,
    balanceAfter: r.balanceAfter,
    collectedBy: r.collectedBy,
    cheque: cheque ? { number: cheque.number, bank: cheque.bank, date: cheque.date, status: cheque.status } : null,
    chequePending: chequePending(db, r),
    cancel: r.cancel ? { no: req ? `REQ-${String(req.seq).padStart(4, '0')}` : '', reason: r.cancel.reason, requestedBy: r.cancel.requestedBy, at: r.cancel.at, decidedAt: r.cancel.decidedAt ?? null, approved: r.cancel.approved ?? null, note: r.cancel.note ?? '' } : null,
    history: history.sort((a, b) => a.at - b.at),
    samePayment: db.receipts.filter((o) => o.paymentId === r.paymentId && o.id !== r.id).map((o) => ({ id: o.id, no: o.no })),
    sentTo: r.sentTo ?? null,
    can: { collect: x.acc.collect && year?.status !== 'closed', cancel: x.acc.collect && block === null, cancelReason: block, refund: x.acc.setup && r.status === 'Valid' && year?.status !== 'closed' },
  };
  return dto;
}

function cancelBlockOf(r: ReceiptRecord, refundOpen: boolean, closedYear: boolean): string | null {
  if (closedYear) return 'This academic year is closed.';
  if (r.status === 'Cancelled') return 'Already cancelled.';
  if (r.status === 'Cancel requested') return 'A cancel request is waiting.';
  if (r.status === 'Cheque bounced') return 'Already reversed by the cheque bounce.';
  if (r.mode === 'Cheque' || r.mode === 'Online') return 'Use the cheque or refund steps for this receipt.';
  if (refundOpen) return 'A refund is open on this receipt.';
  return null;
}
export { cancelBlockOf };

route('GET', '/schools/:id/fees/receipts/:rid', (ctx) => {
  const x = open(ctx);
  const r = x.c.db.receipts.find((q) => q.id === ctx.params.rid && q.schoolId === x.s.id);
  if (!r) throw notFound('This receipt was not found.');
  return receiptDto(x, r);
});

route('POST', '/schools/:id/fees/receipts/export', (ctx) => {
  const x = open(ctx);
  const body = (ctx.body ?? {}) as { count?: unknown; from?: unknown; to?: unknown };
  const count = typeof body.count === 'number' ? body.count : 0;
  logEvent('receipts_exported', `${x.s.name}: ${count} receipts, ${String(body.from ?? '')} to ${String(body.to ?? '')}`, x.c.person.id);
  return { count };
});

route('POST', '/schools/:id/fees/receipts/:rid/print', (ctx) => {
  const x = open(ctx);
  const r = x.c.db.receipts.find((q) => q.id === ctx.params.rid && q.schoolId === x.s.id);
  if (!r) throw notFound('This receipt was not found.');
  r.printed += 1;
  logEvent('receipt_printed', r.no, x.c.person.id);
  return receiptDto(x, r);
});

route('POST', '/schools/:id/fees/receipts/:rid/send', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const r = db.receipts.find((q) => q.id === ctx.params.rid && q.schoolId === x.s.id);
  if (!r) throw notFound('This receipt was not found.');
  const st = db.students.find((s) => s.id === r.studentId);
  const mobile = st ? parentMobile(db, st) : undefined;
  if (!mobile) throw badRequest('NO_MOBILE', 'This family has no mobile number on record.');
  sendMessage('sms', mobile, `Receipt ${r.no}: ${rupeeText(r.total)} received for ${studentName(st)}.`);
  r.sentTo = `${mobile.slice(0, 2)}XXXXXX${mobile.slice(-2)}`;
  logEvent('receipt_sent', r.no, x.c.person.id);
  return receiptDto(x, r);
});

export type { MockDb };
