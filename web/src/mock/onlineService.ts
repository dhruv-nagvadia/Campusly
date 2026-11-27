import { orderLines } from '@/domain/collection';
import { rupeeText } from '@/domain/fees';
import {
  gatewayFee,
  MAX_ORDER,
  MIN_ORDER,
  NO_METHODS,
  NO_ONLINE,
  ORDER_DAY_CLOSED,
  ORDER_STALE,
  ORDER_TTL_MS,
  ORDER_WAITING,
  PARK_REASONS,
  PAY_METHODS,
  payloadHash,
  settlementDate,
  signPayload,
  signatureOk,
  utrOf,
  type GatewayOutcome,
  type PayMethod,
  type WebhookEvent,
} from '@/domain/onlinePay';
import { id, numericCode } from '@/lib/ids';
import { balanceOf, dayClosed, dayOf, openLinesOf, planPayment, postPayment, studentName } from './collectionService';
import type { GatewayOrderRecord, GatewaySettingsRecord, MockDb, PersonRecord, SchoolRecord, StudentRecord, WebhookRecord } from './db';
import { HttpError } from './http';
import { logEvent, sendMessage } from './services';

/**
 * Flow 12c building blocks for the mock handlers: who a parent pays for, orders, the simulated gateway, the signed confirmation
 * (webhook), parking what cannot be applied, and settlement batches. Rules are in src/domain/onlinePay.ts.
 */

/* ---------- settings ---------- */

export function settingsOf(db: MockDb, school: SchoolRecord): GatewaySettingsRecord {
  let s = db.gatewaySettings.find((x) => x.schoolId === school.id);
  if (!s) {
    s = { orgId: school.orgId, schoolId: school.id, enabled: true, methods: { UPI: true, Card: true, 'Net banking': true }, feePayer: 'School', updatedBy: null, updatedAt: null };
    db.gatewaySettings.push(s);
  }
  return s;
}

export const methodsOn = (s: GatewaySettingsRecord): PayMethod[] => PAY_METHODS.filter((m) => s.methods[m]);
export const onlineOpen = (s: GatewaySettingsRecord): boolean => s.enabled && methodsOn(s).length > 0;

export function settingsError(enabled: boolean, methods: Record<PayMethod, boolean>): string | undefined {
  return enabled && !PAY_METHODS.some((m) => methods[m]) ? NO_METHODS : undefined;
}

/* ---------- who a parent pays for ---------- */

/** Every child of the families whose guardian has this mobile, in this school; the workspace's own child first. */
export function childrenOfParent(db: MockDb, school: SchoolRecord, mobile: string, ownStudentId?: string): StudentRecord[] {
  const families = new Set(db.guardians.filter((g) => g.mobile === mobile).map((g) => g.familyId));
  const list = db.students.filter((s) => s.schoolId === school.id && families.has(s.familyId) && (s.status === 'active' || s.status === 'detained' || s.status === 'left'));
  return list.sort((a, b) => Number(b.id === ownStudentId) - Number(a.id === ownStudentId) || a.admissionNo.localeCompare(b.admissionNo));
}

/* ---------- orders ---------- */

export const orderNo = (o: GatewayOrderRecord): string => `ORD-${o.gatewayRef.slice(-8)}`;

/** Created and Pending orders that ran out of time end; money the gateway already holds keeps the order open. */
export function sweepOrders(db: MockDb, schoolId: string, now: number): void {
  for (const o of db.gatewayOrders) {
    if (o.schoolId !== schoolId || (o.status !== 'Created' && o.status !== 'Pending')) continue;
    if (o.expiresAt <= now && o.gateway !== 'paid') {
      o.status = 'Expired';
      o.updatedAt = now;
      o.timeline.push({ at: now, text: 'Order ended: no result within 30 minutes' });
    }
  }
}

const liveOrder = (o: GatewayOrderRecord, now: number): boolean => (o.status === 'Created' || o.status === 'Pending') && (o.expiresAt > now || o.gateway === 'paid');

export interface PickInput {
  itemId: string;
  balance: number;
}

export function createOrder(db: MockDb, school: SchoolRecord, parent: PersonRecord, children: StudentRecord[], picks: PickInput[], now: number): GatewayOrderRecord {
  const settings = settingsOf(db, school);
  if (!onlineOpen(settings)) throw new HttpError(409, 'ONLINE_OFF', NO_ONLINE);
  if (picks.length === 0) throw new HttpError(400, 'VALIDATION_ERROR', 'Tick what you want to pay.', { fields: { lines: 'Tick what you want to pay.' } });
  const childIds = new Set(children.map((c) => c.id));
  const items = picks.map((p) => db.feeItems.find((i) => i.id === p.itemId));
  if (items.some((i) => !i || !childIds.has(i.studentId))) throw new HttpError(404, 'NOT_FOUND', 'A fee line was not found.');
  const first = items[0];
  const year = first && db.academicYears.find((y) => y.id === first.yearId && y.schoolId === school.id);
  if (!year || items.some((i) => i?.yearId !== year.id)) throw new HttpError(400, 'VALIDATION_ERROR', 'Pay one academic year at a time.', { fields: { lines: 'Pay one academic year at a time.' } });
  if (year.status === 'closed') throw new HttpError(409, 'YEAR_CLOSED', 'This academic year is closed.');
  if (dayClosed(db, school.id, dayOf(now))) throw new HttpError(409, 'DAY_CLOSED', ORDER_DAY_CLOSED);
  // checks the balances and the receiving accounts exactly as the counter does; nothing is changed
  planPayment(db, { school, year, lines: picks.map((p) => ({ itemId: p.itemId, pay: p.balance, balance: p.balance })), useCredit: false });

  // lines are paid in the school's order: what is picked of a child must be the first lines of their open list
  const byChild = new Map<string, string[]>();
  for (const p of picks) {
    const sid = items.find((i) => i?.id === p.itemId)?.studentId ?? '';
    byChild.set(sid, [...(byChild.get(sid) ?? []), p.itemId]);
  }
  for (const [sid, ids] of byChild) {
    const ordered = orderLines(openLinesOf(db, sid, year.id)).slice(0, ids.length).map((l) => l.id);
    if (ordered.length !== ids.length || ordered.some((x) => !ids.includes(x))) throw new HttpError(400, 'ORDER_SEQUENCE', 'Pay the earlier fees first.', { fields: { lines: 'Pay the earlier fees first.' } });
  }
  const taken = new Set(db.gatewayOrders.filter((o) => o.schoolId === school.id && liveOrder(o, now)).flatMap((o) => o.lines.map((l) => l.itemId)));
  if (picks.some((p) => taken.has(p.itemId))) throw new HttpError(409, 'ORDER_WAITING', ORDER_WAITING);

  const lines = picks.map((p) => {
    const it = items.find((i) => i?.id === p.itemId);
    return { itemId: p.itemId, studentId: it?.studentId ?? '', pay: balanceOf(it as NonNullable<typeof it>), balance: p.balance };
  });
  const amount = lines.reduce((s, l) => s + l.pay, 0);
  if (amount < MIN_ORDER) throw new HttpError(400, 'VALIDATION_ERROR', 'The amount must be at least Rs 1.', { fields: { lines: 'The amount must be at least Rs 1.' } });
  if (amount > MAX_ORDER) throw new HttpError(400, 'VALIDATION_ERROR', 'One online payment can be at most Rs 9,99,999. Pay in two parts.', { fields: { lines: 'One online payment can be at most Rs 9,99,999. Pay in two parts.' } });
  const o: GatewayOrderRecord = {
    id: id('ord'),
    orgId: school.orgId,
    schoolId: school.id,
    yearId: year.id,
    personId: parent.id,
    mobile: parent.mobile,
    studentIds: [...byChild.keys()],
    lines,
    amount,
    fee: 0,
    method: null,
    status: 'Created',
    gateway: 'none',
    gatewayRef: `order_${numericCode(12)}`,
    token: id('gwt'),
    createdAt: now,
    updatedAt: now,
    expiresAt: now + ORDER_TTL_MS,
    timeline: [{ at: now, text: `Order created for ${rupeeText(amount)}` }],
  };
  db.gatewayOrders.push(o);
  logEvent('online_order_created', `${orderNo(o)} · ${rupeeText(amount)}`, parent.id);
  return o;
}

export function startOrder(db: MockDb, school: SchoolRecord, o: GatewayOrderRecord, method: PayMethod, now: number): void {
  const settings = settingsOf(db, school);
  if (!onlineOpen(settings)) throw new HttpError(409, 'ONLINE_OFF', NO_ONLINE);
  if (!settings.methods[method]) throw new HttpError(400, 'VALIDATION_ERROR', 'This method is not available. Pick another.', { fields: { method: 'This method is not available. Pick another.' } });
  if ((o.status !== 'Created' && o.status !== 'Pending') || o.gateway !== 'none') throw new HttpError(409, 'ORDER_CLOSED', 'This order cannot be paid now. Please start again from Fees.');
  o.method = method;
  o.fee = gatewayFee(o.amount, method);
  o.status = 'Pending';
  o.updatedAt = now;
  o.timeline.push({ at: now, text: `Gateway page opened (${method})` });
}

export function cancelOrder(o: GatewayOrderRecord, now: number): void {
  if ((o.status !== 'Created' && o.status !== 'Pending') || o.gateway === 'paid') throw new HttpError(409, 'ORDER_CLOSED', 'This order cannot be cancelled now.');
  o.status = 'Expired';
  o.updatedAt = now;
  o.timeline.push({ at: now, text: 'Cancelled by the parent' });
}

/* ---------- applying money the gateway captured ---------- */

/** The parent who ordered; a guardian who has no account of their own (the demo data) is stood in for by a plain record. */
export const actorOf = (db: MockDb, o: GatewayOrderRecord): PersonRecord =>
  db.people.find((p) => p.id === o.personId) ?? ({ id: o.personId, name: 'Parent', mobile: o.mobile } as unknown as PersonRecord);

const accountants = (db: MockDb, schoolId: string): PersonRecord[] =>
  db.assignments.filter((a) => a.roleKey === 'accountant' && a.schoolId === schoolId).flatMap((a) => db.people.filter((p) => p.id === a.personId));

function park(db: MockDb, o: GatewayOrderRecord, rec: WebhookRecord, reason: string, now: number): void {
  rec.result = 'Parked';
  rec.note = reason;
  rec.handledAt = now;
  rec.parked = { reason, status: 'Open' };
  o.gateway = 'paid';
  o.paymentRef = rec.paymentRef;
  o.updatedAt = now;
  o.timeline.push({ at: now, text: `Money reached the gateway but was not applied: ${reason}` });
  logEvent('online_webhook_parked', `${orderNo(o)} · ${rupeeText(rec.amount)} · ${reason}`);
  for (const a of accountants(db, o.schoolId)) if (a.mobile) sendMessage('sms', a.mobile, `Online payment ${orderNo(o)} of ${rupeeText(rec.amount)} needs your attention: ${reason}`);
  if (o.mobile) sendMessage('sms', o.mobile, `We received your payment of ${rupeeText(rec.amount)} but could not apply it to the fees yet. The school office will sort it out. Please do not pay again.`);
}

function parkKeyOf(e: unknown): string {
  if (e instanceof HttpError) {
    if (e.body.code === 'STALE_BALANCE' || e.body.code === 'OVER_PAYMENT' || e.body.code === 'NOT_FOUND') return PARK_REASONS.balance;
    if (e.body.code === 'DAY_CLOSED') return PARK_REASONS.closed;
    if (e.body.code === 'YEAR_CLOSED') return PARK_REASONS.year;
    return e.message || PARK_REASONS.other;
  }
  return PARK_REASONS.other;
}

/** Posts the payment of a captured order. Returns the reason in words when it cannot be applied (nothing is changed then). */
function applyCaptured(db: MockDb, o: GatewayOrderRecord, paymentRef: string, via: 'Gateway callback' | 'Parent web', actor: PersonRecord, now: number): string | null {
  const school = db.schools.find((s) => s.id === o.schoolId);
  const year = db.academicYears.find((y) => y.id === o.yearId);
  if (!school || !year) return PARK_REASONS.other;
  try {
    const res = postPayment(
      db,
      { school, year, lines: o.lines.map((l) => ({ itemId: l.itemId, pay: l.pay, balance: l.balance })), mode: 'Online', reference: paymentRef, remark: '', useCredit: false, source: via, key: `gw:${paymentRef}`, actor: { ...actor, name: 'Online payment' } },
      now,
    );
    o.status = 'Paid';
    o.gateway = 'paid';
    o.paymentRef = paymentRef;
    o.paymentId = res.paymentId;
    o.paidAt = now;
    o.updatedAt = now;
    o.timeline.push({ at: now, text: `Payment received: ${res.receipts.map((r) => r.no).join(', ')}` });
    logEvent('online_payment_paid', `${orderNo(o)} · ${rupeeText(o.amount)} · ${res.receipts.map((r) => r.no).join(', ')}`, o.personId);
    return null;
  } catch (e) {
    return parkKeyOf(e);
  }
}

export interface CallbackInput {
  event: WebhookEvent;
  orderRef: string;
  paymentRef: string;
  amount: number;
  reason?: string;
  signature: string;
}

export const payloadText = (i: Pick<CallbackInput, 'event' | 'orderRef' | 'paymentRef' | 'amount'>): string => `${i.event}|${i.orderRef}|${i.paymentRef}|${i.amount}`;

/** The gateway's confirmation. Idempotent on the payment id; what cannot be applied is parked, never forced (R12). */
export function receiveCallback(db: MockDb, input: CallbackInput, now: number, via: 'Gateway callback' | 'Parent web' = 'Gateway callback', note = ''): WebhookRecord {
  const o = db.gatewayOrders.find((x) => x.gatewayRef === input.orderRef);
  if (!o) throw new HttpError(404, 'NOT_FOUND', 'Unknown order.');
  const text = payloadText(input);
  const rec: WebhookRecord = {
    id: id('whk'),
    orgId: o.orgId,
    schoolId: o.schoolId,
    orderId: o.id,
    event: input.event,
    paymentRef: input.paymentRef,
    amount: input.amount,
    payloadHash: payloadHash(text),
    signatureOk: signatureOk(text, input.signature),
    receivedAt: now,
    handledAt: null,
    result: 'Ignored',
    note: note,
  };
  db.webhookLog.push(rec);
  const done = (result: WebhookRecord['result'], why: string): WebhookRecord => {
    rec.result = result;
    rec.note = why;
    rec.handledAt = now;
    return rec;
  };
  if (!rec.signatureOk) {
    logEvent('online_webhook_rejected', `${orderNo(o)}: wrong signature`);
    return done('Rejected', 'Wrong signature. Nothing was changed.');
  }

  if (input.event === 'payment.failed') {
    if (o.status !== 'Created' && o.status !== 'Pending') return done('Ignored', `The order is already ${o.status}.`);
    o.status = 'Failed';
    o.gateway = 'failed';
    o.failReason = input.reason || 'Declined by the bank';
    o.updatedAt = now;
    o.timeline.push({ at: now, text: `Payment failed: ${o.failReason}` });
    logEvent('online_payment_failed', `${orderNo(o)} · ${o.failReason}`, o.personId);
    if (o.mobile) sendMessage('sms', o.mobile, `Your payment of ${rupeeText(o.amount)} could not be completed. No money was taken. You can try again from Fees.`);
    return done('Applied', 'Order marked Failed.');
  }

  // payment.captured
  if ((o.status === 'Paid' && o.paymentRef === input.paymentRef) || db.payments.some((p) => p.orgId === o.orgId && p.key === `gw:${input.paymentRef}`)) return done('Duplicate', 'Already applied. Nothing changed.');
  if (o.status === 'Paid') {
    park(db, o, rec, 'This order was already paid with another payment id.', now);
    return rec;
  }
  if (input.amount !== o.amount) {
    park(db, o, rec, PARK_REASONS.amount, now);
    return rec;
  }
  if (o.status === 'Expired') {
    park(db, o, rec, PARK_REASONS.expired, now);
    return rec;
  }
  if (o.status === 'Failed') {
    park(db, o, rec, 'The order had been marked Failed.', now);
    return rec;
  }
  const why = applyCaptured(db, o, input.paymentRef, via, actorOf(db, o), now);
  if (why) {
    park(db, o, rec, why, now);
    return rec;
  }
  const nos = db.payments.find((p) => p.id === o.paymentId)?.receiptIds.map((rid) => db.receipts.find((r) => r.id === rid)?.no ?? '').join(', ');
  return done('Applied', `Receipts ${nos}.`);
}

/** Builds the confirmation the simulated gateway sends and feeds it to `receiveCallback`. */
export function sendConfirmation(db: MockDb, o: GatewayOrderRecord, event: WebhookEvent, over: { amount?: number; badSignature?: boolean; reason?: string }, now: number, via: 'Gateway callback' | 'Parent web' = 'Gateway callback', note = ''): WebhookRecord {
  const base = { event, orderRef: o.gatewayRef, paymentRef: o.paymentRef ?? `pay_${numericCode(12)}`, amount: over.amount ?? o.amount };
  const signature = over.badSignature ? 'sig_0000000000000000' : signPayload(payloadText(base));
  return receiveCallback(db, { ...base, ...(over.reason ? { reason: over.reason } : {}), signature }, now, via, note);
}

/** What the simulated gateway page does for each button. Returns nothing; the order shows the result. */
export function runOutcome(db: MockDb, o: GatewayOrderRecord, outcome: GatewayOutcome, detail: string, now: number): void {
  if (o.status !== 'Created' && o.status !== 'Pending') throw new HttpError(409, 'ORDER_CLOSED', 'This payment is already finished.');
  if (o.gateway !== 'none') throw new HttpError(409, 'ORDER_CLOSED', 'This payment is already finished.');
  if (outcome === 'close') return;
  if (detail) o.detail = detail;
  o.updatedAt = now;
  if (outcome === 'failed') {
    o.timeline.push({ at: now, text: 'Gateway: the bank declined the payment' });
    sendConfirmation(db, o, 'payment.failed', { reason: 'Declined by the bank' }, now);
    return;
  }
  o.paymentRef = `pay_${numericCode(12)}`;
  o.gateway = 'paid';
  o.timeline.push({ at: now, text: 'Gateway: payment captured' });
  if (outcome === 'delayed') return;
  if (outcome === 'wrong_amount') {
    sendConfirmation(db, o, 'payment.captured', { amount: o.amount - 100 }, now);
    return;
  }
  if (outcome === 'bad_signature') {
    sendConfirmation(db, o, 'payment.captured', { badSignature: true }, now);
    return;
  }
  sendConfirmation(db, o, 'payment.captured', {}, now);
  if (outcome === 'twice') sendConfirmation(db, o, 'payment.captured', {}, now);
}

/** The parent's "Check status": asks the gateway what it knows and applies it the same way a confirmation would. */
export function checkOrder(db: MockDb, o: GatewayOrderRecord, now: number): void {
  if (o.status !== 'Created' && o.status !== 'Pending') return;
  if (o.gateway === 'paid' && o.paymentRef) {
    sendConfirmation(db, o, 'payment.captured', {}, now, 'Parent web', 'Found by a status check.');
    return;
  }
  if (o.gateway === 'failed') {
    sendConfirmation(db, o, 'payment.failed', { reason: 'Declined by the bank' }, now, 'Parent web', 'Found by a status check.');
  }
}

/* ---------- the Accountant on a parked event ---------- */

export function applyParked(db: MockDb, rec: WebhookRecord, actor: PersonRecord, now: number): void {
  const o = db.gatewayOrders.find((x) => x.id === rec.orderId);
  if (!o || !rec.parked || rec.parked.status !== 'Open') throw new HttpError(409, 'NOT_PARKED', 'This event is not waiting.');
  if (rec.amount !== o.amount) throw new HttpError(409, 'AMOUNT_DIFFERS', 'The amount differs from the order, so it cannot be applied. Refund it on the gateway and mark it resolved.');
  if (o.status === 'Paid') throw new HttpError(409, 'ALREADY_PAID', 'This order is already paid. Mark it resolved instead.');
  const why = applyCaptured(db, o, rec.paymentRef, 'Gateway callback', actor, now);
  if (why) throw new HttpError(409, 'CANNOT_APPLY', `Cannot apply yet: ${why}`);
  rec.parked = { ...rec.parked, status: 'Resolved', applied: true, by: actor.name, at: now, note: 'Applied by the Accountant.' };
  logEvent('online_webhook_applied', `${orderNo(o)} · ${rupeeText(o.amount)}`, actor.id);
}

export function resolveParked(rec: WebhookRecord, actor: PersonRecord, note: string, now: number): void {
  if (!rec.parked || rec.parked.status !== 'Open') throw new HttpError(409, 'NOT_PARKED', 'This event is not waiting.');
  rec.parked = { ...rec.parked, status: 'Resolved', by: actor.name, at: now, note: note.trim() };
  logEvent('online_webhook_resolved', `${rec.paymentRef}: ${note.trim()}`, actor.id);
}

/* ---------- settlements (worked out when read) ---------- */

export interface Batch {
  date: string;
  orders: GatewayOrderRecord[];
  amount: number;
  fee: number;
  net: number;
  status: 'Pending' | 'Settled';
  utr: string;
}

export function settlementsOf(db: MockDb, school: SchoolRecord, today: string): Batch[] {
  const by = new Map<string, GatewayOrderRecord[]>();
  for (const o of db.gatewayOrders) {
    if (o.schoolId !== school.id || o.status !== 'Paid' || !o.paidAt) continue;
    const date = settlementDate(dayOf(o.paidAt));
    by.set(date, [...(by.get(date) ?? []), o]);
  }
  return [...by.entries()]
    .map(([date, orders]): Batch => {
      const amount = orders.reduce((s, o) => s + o.amount, 0);
      const fee = orders.reduce((s, o) => s + o.fee, 0);
      const settled = date <= today;
      return { date, orders, amount, fee, net: amount - fee, status: settled ? 'Settled' : 'Pending', utr: settled ? utrOf(school.code, date) : '' };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export const childNames = (db: MockDb, o: GatewayOrderRecord): string[] => o.studentIds.map((sid) => studentName(db.students.find((s) => s.id === sid)));

export { ORDER_STALE };
