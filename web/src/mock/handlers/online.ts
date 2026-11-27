import type { ReceiptDto } from '@/api/dto/collection';
import type {
  GatewayOrderDto,
  OnlineCan,
  OnlineOrderDetailDto,
  OnlineOrderRowDto,
  OnlineOrdersDto,
  OnlineSettingsDto,
  OnlineTotals,
  OrderDto,
  ParentChildDto,
  ParentFeesDto,
  ParentReceiptRowDto,
  ParentReceiptsDto,
  ParentWaitingDto,
  SettlementsDto,
  WebhookRowDto,
  WebhooksDto,
} from '@/api/dto/online';
import { addDaysIso, daysBetween } from '@/domain/academic';
import { orderLines, receiptCounts, referenceError } from '@/domain/collection';
import { REMINDERS_ORDER_ERROR, REMINDERS_RANGE_ERROR } from '@/domain/dues';
import { NO_ONLINE, ORDER_STATUSES, PAY_METHODS, maskUpi, resolveNoteError, type PayMethod, type WebhookFilter } from '@/domain/onlinePay';
import { maskMobile } from '@/lib/format';
import { callbackSchema, onlineSettingsSchema, orderSchema, outcomeSchema, resolveSchema, startSchema } from '@/lib/validationOnline';
import { balanceOf, currentYear, dayOf, openLinesOf, periodOf, studentName } from '../collectionService';
import { getDb, type GatewayOrderRecord, type MockDb, type PersonRecord, type SchoolRecord, type StudentRecord, type WebhookRecord } from '../db';
import { requireFee, type FeeAcc } from '../feeAccess';
import { ensureBilled, structureForClass } from '../feeService';
import { badRequest, forbidden, HttpError, notFound } from '../http';
import {
  applyParked,
  checkOrder,
  childNames,
  childrenOfParent,
  createOrder,
  cancelOrder,
  methodsOn,
  onlineOpen,
  orderNo,
  receiveCallback,
  resolveParked,
  runOutcome,
  settingsError,
  settingsOf,
  settlementsOf,
  startOrder,
  sweepOrders,
} from '../onlineService';
import { route, requireSession, type RequestCtx } from '../server';
import { logEvent } from '../services';
import { validate } from './auth';
import { classOf, open, payYearOf, receiptDto, type Ctx } from './collection';
import { isFrozen, type Caller } from './schools';

/**
 * Flow 12c: the parent's Fees, Pay and Receipts, the simulated gateway (a public page and the signed confirmation), and the staff
 * Online payments page. A parent signs in to the Parent workspace; the children are found by the guardian's mobile number.
 */

const LOG_PAGE = 50;
const RECEIPT_PAGE = 25;
const FROZEN = 'This school is not taking changes now. Please contact the school.';
const NO_RESOLVE = 'Only the Accountant can resolve this.';
const NO_SETTINGS = 'Only the Accountant or the Principal can change online payment settings.';
const BAD_LINK = 'This payment link is not valid.';

/* ---------- the parent ---------- */

interface ParentCtx {
  db: MockDb;
  person: PersonRecord;
  school: SchoolRecord;
  children: StudentRecord[];
  ids: Set<string>;
  now: number;
}

function parentOpen(ctx: RequestCtx): ParentCtx {
  const { session, person } = requireSession(ctx);
  const db = getDb();
  const a = db.assignments.find((x) => x.id === session.activeWorkspaceId);
  if (!a || a.kind !== 'parent' || !a.schoolId) throw forbidden('NOT_PARENT', 'Open a Parent workspace to do this.');
  const school = db.schools.find((s) => s.id === a.schoolId && s.orgId === a.orgId);
  if (!school) throw notFound('This school was not found.');
  const children = childrenOfParent(db, school, person.mobile, a.studentId);
  return { db, person, school, children, ids: new Set(children.map((c) => c.id)), now: ctx.now };
}

const mine = (p: ParentCtx, o: GatewayOrderRecord): boolean => o.schoolId === p.school.id && o.studentIds.every((sid) => p.ids.has(sid));

const hasOpenPark = (db: MockDb, o: GatewayOrderRecord): boolean => db.webhookLog.some((w) => w.orderId === o.id && w.parked?.status === 'Open');

const liveOrder = (o: GatewayOrderRecord, now: number): boolean => (o.status === 'Created' || o.status === 'Pending') && (o.expiresAt > now || o.gateway === 'paid');

function waitingOf(p: ParentCtx): ParentWaitingDto[] {
  return p.db.gatewayOrders
    .filter((o) => mine(p, o) && o.status !== 'Paid' && o.status !== 'Failed' && (liveOrder(o, p.now) || hasOpenPark(p.db, o)))
    .map((o) => ({ orderId: o.id, amount: o.amount, at: o.createdAt, parked: hasOpenPark(p.db, o) }))
    .sort((a, b) => b.at - a.at);
}

function childDto(p: ParentCtx, st: StudentRecord, openOnline: boolean): ParentChildDto {
  const { db } = p;
  const year = payYearOf(db, p.school.id, st.id);
  const left = st.status !== 'active' && st.status !== 'detained';
  const base: ParentChildDto = { id: st.id, name: studentName(st), className: '', admissionNo: st.admissionNo, left, dueNow: 0, totalDue: 0, credit: 0, lines: [], note: null, payable: false };
  if (!year) return { ...base, note: 'No open academic year for this child. Ask the school office.' };
  const today = dayOf(p.now);
  if (year.status !== 'closed') ensureBilled(db, st.id, year.id, p.now);
  const all = db.feeItems.filter((i) => i.studentId === st.id && i.yearId === year.id);
  const lines = orderLines(openLinesOf(db, st.id, year.id)).map((l) => {
    const it = l.item;
    return {
      itemId: it.id,
      head: it.source === 'opening' && it.label ? it.label : (db.feeHeads.find((h) => h.id === it.headId)?.name ?? ''),
      period: periodOf(db, it),
      due: it.due,
      amount: it.amount,
      concession: it.concession,
      paid: it.paid,
      balance: balanceOf(it),
      overdue: it.due < today,
      fine: it.source === 'fine',
    };
  });
  const en = db.enrolments.find((e) => e.studentId === st.id && e.yearId === year.id);
  const structure = en ? structureForClass(db, year.id, en.classId) : undefined;
  let note: string | null = null;
  if (left) note = 'Left school. Please pay at the school office.';
  else if (year.status === 'closed') note = 'This academic year is closed.';
  else if (en && !structure && !all.some((i) => i.source === 'structure')) note = 'No approved structure yet. Ask the school office.';
  const credit = db.feeCredits.filter((c) => c.studentId === st.id && c.yearId === year.id).reduce((s, c) => s + c.amount, 0);
  return {
    ...base,
    className: classOf(db, st.id, year.id).name,
    dueNow: lines.filter((l) => l.due <= today).reduce((s, l) => s + l.balance, 0),
    totalDue: lines.reduce((s, l) => s + l.balance, 0),
    credit: Math.max(0, credit),
    lines,
    note,
    payable: !left && year.status !== 'closed' && lines.length > 0 && openOnline,
  };
}

route('GET', '/parent/fees', (ctx) => {
  const p = parentOpen(ctx);
  const { db, school } = p;
  sweepOrders(db, school.id, ctx.now);
  const settings = settingsOf(db, school);
  const open = onlineOpen(settings) && !isFrozen(school);
  const year = currentYear(db, school.id);
  const dto: ParentFeesDto = {
    school: { id: school.id, name: school.name },
    year: year ? { id: year.id, name: year.name, status: year.status === 'closed' ? 'closed' : 'current' } : null,
    children: p.children.map((c) => childDto(p, c, open)),
    online: { open, methods: methodsOn(settings), reason: isFrozen(school) ? FROZEN : open ? null : NO_ONLINE },
    waiting: waitingOf(p),
    today: dayOf(ctx.now),
  };
  return dto;
});

/* ---------- orders ---------- */

function orderDto(p: ParentCtx, o: GatewayOrderRecord): OrderDto {
  const { db } = p;
  const settings = settingsOf(db, p.school);
  const open = onlineOpen(settings) && !isFrozen(p.school);
  const payment = o.paymentId ? db.payments.find((x) => x.id === o.paymentId) : undefined;
  const startable = (o.status === 'Created' || o.status === 'Pending') && o.gateway === 'none';
  return {
    id: o.id,
    no: orderNo(o),
    status: o.status,
    amount: o.amount,
    method: o.method,
    methods: methodsOn(settings),
    createdAt: o.createdAt,
    expiresAt: o.expiresAt,
    lines: o.lines.map((l) => {
      const it = db.feeItems.find((i) => i.id === l.itemId);
      return {
        itemId: l.itemId,
        studentName: studentName(db.students.find((s) => s.id === l.studentId)),
        head: it ? (it.source === 'opening' && it.label ? it.label : (db.feeHeads.find((h) => h.id === it.headId)?.name ?? '')) : '',
        period: it ? periodOf(db, it) : '',
        amount: l.pay,
      };
    }),
    gatewayRef: o.gatewayRef,
    paidAt: o.paidAt ?? null,
    failReason: o.failReason ?? null,
    receipts: (payment?.receiptIds ?? []).flatMap((rid) => {
      const r = db.receipts.find((x) => x.id === rid);
      return r ? [{ id: r.id, no: r.no, studentName: studentName(db.students.find((s) => s.id === r.studentId)), amount: r.total - r.creditUsed }] : [];
    }),
    parked: hasOpenPark(db, o),
    canCheck: o.status === 'Pending',
    canPay: startable && open,
    canCancel: startable,
    maskedMobile: maskMobile(o.mobile),
    gatewayPath: o.status === 'Pending' && o.gateway === 'none' && open ? `/gateway/${o.token}` : null,
  };
}

function findOrder(p: ParentCtx, oid: string | undefined): GatewayOrderRecord {
  const o = p.db.gatewayOrders.find((x) => x.id === oid);
  if (!o || !mine(p, o)) throw notFound('This order was not found.');
  sweepOrders(p.db, p.school.id, p.now);
  return o;
}

function notFrozen(p: ParentCtx): void {
  if (isFrozen(p.school)) throw forbidden('SCHOOL_FROZEN', FROZEN);
}

route('POST', '/parent/orders', (ctx) => {
  const p = parentOpen(ctx);
  notFrozen(p);
  sweepOrders(p.db, p.school.id, ctx.now);
  const body = validate(orderSchema, ctx.body);
  return orderDto(p, createOrder(p.db, p.school, p.person, p.children, body.lines, ctx.now));
});

route('GET', '/parent/orders/:oid', (ctx) => {
  const p = parentOpen(ctx);
  return orderDto(p, findOrder(p, ctx.params.oid));
});

route('POST', '/parent/orders/:oid/start', (ctx) => {
  const p = parentOpen(ctx);
  notFrozen(p);
  const o = findOrder(p, ctx.params.oid);
  const body = validate(startSchema, ctx.body);
  startOrder(p.db, p.school, o, body.method, ctx.now);
  return { gatewayPath: `/gateway/${o.token}` };
});

route('POST', '/parent/orders/:oid/check', (ctx) => {
  const p = parentOpen(ctx);
  const o = findOrder(p, ctx.params.oid);
  checkOrder(p.db, o, ctx.now);
  return orderDto(p, o);
});

route('POST', '/parent/orders/:oid/cancel', (ctx) => {
  const p = parentOpen(ctx);
  const o = findOrder(p, ctx.params.oid);
  cancelOrder(o, ctx.now);
  return orderDto(p, o);
});

/* ---------- the test gateway (public) ---------- */

function gatewayDto(db: MockDb, o: GatewayOrderRecord): GatewayOrderDto {
  const school = db.schools.find((s) => s.id === o.schoolId);
  const open = (o.status === 'Created' || o.status === 'Pending') && o.gateway === 'none';
  let message: string | null = null;
  if (!open) {
    if (o.gateway === 'paid' && o.status !== 'Paid') message = 'Payment taken. The confirmation is on its way to the school.';
    else if (o.status === 'Expired') message = 'This payment link has ended.';
    else message = 'This payment is already finished.';
  }
  return { orderNo: orderNo(o), school: school?.name ?? '', amount: o.amount, method: o.method as PayMethod, open, message, returnPath: `/parent/pay/${o.id}`, status: o.gateway };
}

route('GET', '/gateway/orders/:token', (ctx) => {
  const db = getDb();
  sweepOrders(db, db.gatewayOrders.find((x) => x.token === ctx.params.token)?.schoolId ?? '', ctx.now);
  const o = db.gatewayOrders.find((x) => x.token === ctx.params.token);
  if (!o || !o.method) throw new HttpError(404, 'LINK_INVALID', BAD_LINK);
  return gatewayDto(db, o);
});

route('POST', '/gateway/orders/:token/outcome', (ctx) => {
  const db = getDb();
  const o = db.gatewayOrders.find((x) => x.token === ctx.params.token);
  if (!o || !o.method) throw new HttpError(404, 'LINK_INVALID', BAD_LINK);
  sweepOrders(db, o.schoolId, ctx.now);
  const body = validate(outcomeSchema, ctx.body);
  let detail = '';
  if (body.outcome !== 'failed' && body.outcome !== 'close') {
    if (o.method === 'UPI') {
      const upi = (body.upi ?? '').trim();
      const e = upi ? referenceError('UPI', upi) : 'Enter your UPI id.';
      if (e) throw badRequest('VALIDATION_ERROR', e, { upi: e });
      detail = maskUpi(upi);
    } else if (o.method === 'Net banking') detail = body.bank ?? 'SBI';
  }
  runOutcome(db, o, body.outcome, detail, ctx.now);
  return { returnPath: `/parent/pay/${o.id}` };
});

route('POST', '/gateway/callback', (ctx) => {
  const db = getDb();
  const body = validate(callbackSchema, ctx.body);
  const rec = receiveCallback(db, body, ctx.now);
  return { result: rec.result };
});

/* ---------- parent receipts ---------- */

route('GET', '/parent/receipts', (ctx) => {
  const p = parentOpen(ctx);
  const { db } = p;
  sweepOrders(db, p.school.id, ctx.now);
  const all = db.receipts.filter((r) => r.schoolId === p.school.id && p.ids.has(r.studentId));
  const years = [...new Set(all.map((r) => r.yearId))].flatMap((yid) => {
    const y = db.academicYears.find((x) => x.id === yid);
    return y ? [{ id: y.id, name: y.name, current: y.status === 'current' }] : [];
  });
  const cur = currentYear(db, p.school.id);
  const yearId = ctx.query.yearId === 'All' ? '' : ctx.query.yearId || cur?.id || '';
  const studentId = ctx.query.studentId && p.ids.has(ctx.query.studentId) ? ctx.query.studentId : '';
  const mode = ctx.query.mode && ctx.query.mode !== 'All' ? ctx.query.mode : '';
  const rows = all
    .filter((r) => (!yearId || r.yearId === yearId) && (!studentId || r.studentId === studentId) && (!mode || r.mode === mode))
    .sort((a, b) => b.at - a.at);
  const page = Math.max(1, Number(ctx.query.page ?? 1) || 1);
  const yearName = (yid: string): string => db.academicYears.find((y) => y.id === yid)?.name ?? '';
  const dto: ParentReceiptsDto = {
    rows: rows.slice((page - 1) * RECEIPT_PAGE, page * RECEIPT_PAGE).map(
      (r): ParentReceiptRowDto => ({ id: r.id, no: r.no, at: r.at, studentId: r.studentId, studentName: studentName(db.students.find((s) => s.id === r.studentId)), mode: r.mode, amount: r.total - r.creditUsed, status: r.status, chequePending: false, online: r.mode === 'Online', yearName: yearName(r.yearId) }),
    ),
    total: rows.filter((r) => receiptCounts(r.status)).reduce((s, r) => s + r.total - r.creditUsed, 0),
    count: rows.length,
    paidThisYear: all.filter((r) => r.yearId === cur?.id && receiptCounts(r.status)).reduce((s, r) => s + r.total - r.creditUsed, 0),
    children: p.children.map((c) => ({ id: c.id, name: studentName(c) })),
    years: years.sort((a, b) => b.name.localeCompare(a.name)).map(({ id, name }) => ({ id, name })),
    page,
    pageSize: RECEIPT_PAGE,
    waiting: waitingOf(p),
  };
  return dto;
});

route('GET', '/parent/receipts/:rid', (ctx) => {
  const p = parentOpen(ctx);
  const r = p.db.receipts.find((x) => x.id === ctx.params.rid && x.schoolId === p.school.id && p.ids.has(x.studentId));
  if (!r) throw notFound('This receipt was not found.');
  const acc = { collect: false, setup: false } as FeeAcc;
  const dto: ReceiptDto = receiptDto({ c: { db: p.db } as unknown as Caller, s: p.school, acc }, r);
  return { ...dto, history: [], sentTo: null, can: { collect: false, cancel: false, cancelReason: null, refund: false } };
});

/* ---------- staff: Online payments ---------- */

const canOf = (x: Ctx): OnlineCan => ({ settings: x.acc.setup || x.acc.principal, resolve: x.acc.setup });

function totalsOf(db: MockDb, schoolId: string, now: number): OnlineTotals {
  const today = dayOf(now);
  const paid = db.gatewayOrders.filter((o) => o.schoolId === schoolId && o.status === 'Paid' && o.paidAt);
  return {
    today: paid.filter((o) => dayOf(o.paidAt as number) === today).reduce((s, o) => s + o.amount, 0),
    month: paid.filter((o) => dayOf(o.paidAt as number).slice(0, 7) === today.slice(0, 7)).reduce((s, o) => s + o.amount, 0),
    waiting: db.gatewayOrders.filter((o) => o.schoolId === schoolId && o.status === 'Pending' && liveOrder(o, now)).length,
    attention: db.webhookLog.filter((w) => w.schoolId === schoolId && w.parked?.status === 'Open').length,
  };
}

/** The date range of a list, with the error text when it is wrong. */
function rangeOf(ctx: RequestCtx): { from: string; to: string; problem: string | null } {
  const to = ctx.query.to || dayOf(ctx.now);
  const from = ctx.query.from || addDaysIso(to, -29);
  if (from > to) return { from, to, problem: REMINDERS_ORDER_ERROR };
  if (daysBetween(from, to) > 365) return { from, to, problem: REMINDERS_RANGE_ERROR };
  return { from, to, problem: null };
}

function orderRow(db: MockDb, o: GatewayOrderRecord): OnlineOrderRowDto {
  const payment = o.paymentId ? db.payments.find((x) => x.id === o.paymentId) : undefined;
  return {
    id: o.id,
    no: orderNo(o),
    at: o.createdAt,
    parentName: db.guardians.find((g) => g.mobile === o.mobile)?.name ?? db.people.find((x) => x.id === o.personId)?.name ?? '',
    maskedMobile: maskMobile(o.mobile),
    children: childNames(db, o),
    method: o.method,
    amount: o.amount,
    status: o.status,
    gatewayRef: o.gatewayRef,
    receipts: (payment?.receiptIds ?? []).flatMap((rid) => {
      const r = db.receipts.find((x) => x.id === rid);
      return r ? [{ id: r.id, no: r.no }] : [];
    }),
    parked: hasOpenPark(db, o),
  };
}

const resultOf = (w: WebhookRecord): WebhookRowDto['result'] => (w.result === 'Parked' ? (w.parked?.status === 'Open' ? 'Needs attention' : 'Resolved') : w.result);

function webhookRow(db: MockDb, w: WebhookRecord): WebhookRowDto {
  const o = w.orderId ? db.gatewayOrders.find((x) => x.id === w.orderId) : undefined;
  return {
    id: w.id,
    receivedAt: w.receivedAt,
    event: w.event,
    orderId: w.orderId,
    orderNo: o ? orderNo(o) : '',
    amount: w.amount,
    payloadHash: w.payloadHash,
    signatureOk: w.signatureOk,
    handledAt: w.handledAt,
    result: resultOf(w),
    note: w.result === 'Parked' && w.parked?.status === 'Resolved' && w.parked.note ? `${w.parked.reason} Resolved: ${w.parked.note}` : w.note,
    open: w.parked?.status === 'Open',
    resolvedBy: w.parked?.status === 'Resolved' ? (w.parked.by ?? null) : null,
    resolvedNote: w.parked?.status === 'Resolved' ? (w.parked.note ?? null) : null,
  };
}

route('GET', '/schools/:id/fees/online/orders', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  sweepOrders(db, x.s.id, ctx.now);
  const { from, to, problem } = rangeOf(ctx);
  const totals = totalsOf(db, x.s.id, ctx.now);
  const base: OnlineOrdersDto = { rows: [], total: 0, page: 1, pageSize: LOG_PAGE, totals, from, to, problem };
  if (problem) return base;
  const status = (ORDER_STATUSES as readonly string[]).includes(ctx.query.status ?? '') ? ctx.query.status : '';
  const method = (PAY_METHODS as readonly string[]).includes(ctx.query.method ?? '') ? ctx.query.method : '';
  const q = (ctx.query.q ?? '').trim().toLowerCase();
  const rows = db.gatewayOrders
    .filter((o) => o.schoolId === x.s.id && dayOf(o.createdAt) >= from && dayOf(o.createdAt) <= to && (!status || o.status === status) && (!method || o.method === method))
    .map((o) => orderRow(db, o))
    .filter((r) => !q || `${r.no} ${r.gatewayRef} ${r.parentName} ${r.maskedMobile} ${r.children.join(' ')} ${r.receipts.map((c) => c.no).join(' ')}`.toLowerCase().includes(q))
    .sort((a, b) => b.at - a.at);
  const page = Math.max(1, Number(ctx.query.page ?? 1) || 1);
  return { ...base, rows: rows.slice((page - 1) * LOG_PAGE, page * LOG_PAGE), total: rows.length, page };
});

route('GET', '/schools/:id/fees/online/orders/:oid', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const o = db.gatewayOrders.find((r) => r.id === ctx.params.oid && r.schoolId === x.s.id);
  if (!o) throw notFound('This order was not found.');
  const dto: OnlineOrderDetailDto = {
    ...orderRow(db, o),
    lines: o.lines.map((l) => {
      const it = db.feeItems.find((i) => i.id === l.itemId);
      return { itemId: l.itemId, studentName: studentName(db.students.find((s) => s.id === l.studentId)), head: it ? (db.feeHeads.find((h) => h.id === it.headId)?.name ?? '') : '', period: it ? periodOf(db, it) : '', amount: l.pay };
    }),
    timeline: [...o.timeline].sort((a, b) => a.at - b.at),
    events: db.webhookLog.filter((w) => w.orderId === o.id).sort((a, b) => a.receivedAt - b.receivedAt).map((w) => webhookRow(db, w)),
    fee: o.fee,
    failReason: o.failReason ?? null,
  };
  return dto;
});

route('GET', '/schools/:id/fees/online/settlements', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const dto: SettlementsDto = {
    rows: settlementsOf(db, x.s, dayOf(ctx.now)).map((b) => ({
      date: b.date,
      count: b.orders.length,
      amount: b.amount,
      fee: b.fee,
      net: b.net,
      status: b.status,
      utr: b.utr,
      orders: b.orders.map((o) => ({ id: o.id, no: orderNo(o), amount: o.amount })),
    })),
    totals: totalsOf(db, x.s.id, ctx.now),
  };
  return dto;
});

route('GET', '/schools/:id/fees/online/webhooks', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const { from, to, problem } = rangeOf(ctx);
  const totals = totalsOf(db, x.s.id, ctx.now);
  const base: WebhooksDto = { rows: [], total: 0, page: 1, pageSize: LOG_PAGE, totals, can: canOf(x), from, to, problem };
  if (problem) return base;
  const filter = (ctx.query.result ?? 'All') as WebhookFilter;
  const rows = db.webhookLog
    .filter((w) => w.schoolId === x.s.id && dayOf(w.receivedAt) >= from && dayOf(w.receivedAt) <= to)
    .map((w) => webhookRow(db, w))
    .filter((r) => filter === 'All' || r.result === filter)
    .sort((a, b) => b.receivedAt - a.receivedAt);
  const page = Math.max(1, Number(ctx.query.page ?? 1) || 1);
  return { ...base, rows: rows.slice((page - 1) * LOG_PAGE, page * LOG_PAGE), total: rows.length, page };
});

function findWebhook(x: Ctx, wid: string | undefined): WebhookRecord {
  const w = x.c.db.webhookLog.find((r) => r.id === wid && r.schoolId === x.s.id);
  if (!w) throw notFound('This event was not found.');
  return w;
}

route('POST', '/schools/:id/fees/online/webhooks/:wid/apply', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, canOf(x).resolve, NO_RESOLVE);
  const w = findWebhook(x, ctx.params.wid);
  applyParked(x.c.db, w, x.c.person, ctx.now);
  return webhookRow(x.c.db, w);
});

route('POST', '/schools/:id/fees/online/webhooks/:wid/resolve', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, canOf(x).resolve, NO_RESOLVE);
  const w = findWebhook(x, ctx.params.wid);
  const body = validate(resolveSchema, ctx.body);
  const e = resolveNoteError(body.note);
  if (e) throw badRequest('VALIDATION_ERROR', e, { note: e });
  resolveParked(w, x.c.person, body.note, ctx.now);
  return webhookRow(x.c.db, w);
});

function settingsDto(x: Ctx, now: number): OnlineSettingsDto {
  const s = settingsOf(x.c.db, x.s);
  const can = canOf(x);
  return { enabled: s.enabled, methods: { ...s.methods }, feePayer: s.feePayer, updatedBy: s.updatedBy, updatedAt: s.updatedAt, can, reason: can.settings ? null : NO_SETTINGS, totals: totalsOf(x.c.db, x.s.id, now) };
}

route('GET', '/schools/:id/fees/online/settings', (ctx) => settingsDto(open(ctx), ctx.now));

route('PUT', '/schools/:id/fees/online/settings', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, canOf(x).settings, NO_SETTINGS);
  const body = validate(onlineSettingsSchema, ctx.body);
  const e = settingsError(body.enabled, body.methods);
  if (e) throw badRequest('VALIDATION_ERROR', e, { methods: e });
  const s = settingsOf(x.c.db, x.s);
  const before = `${s.enabled ? 'on' : 'off'}: ${methodsOn(s).join(', ') || 'none'}`;
  s.enabled = body.enabled;
  s.methods = { ...body.methods };
  s.updatedBy = x.c.person.name;
  s.updatedAt = ctx.now;
  logEvent('online_settings_changed', `${x.s.name}: ${before} -> ${s.enabled ? 'on' : 'off'}: ${methodsOn(s).join(', ') || 'none'}`, x.c.person.id);
  return settingsDto(x, ctx.now);
});

route('POST', '/schools/:id/fees/online/exports', (ctx) => {
  const x = open(ctx);
  const body = (ctx.body ?? {}) as { what?: unknown; count?: unknown };
  const count = typeof body.count === 'number' ? body.count : 0;
  logEvent('online_exported', `${x.s.name}: ${String(body.what ?? 'orders')}, ${count} rows`, x.c.person.id);
  return { count };
});

