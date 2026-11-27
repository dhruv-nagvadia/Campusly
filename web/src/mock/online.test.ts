import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { CollectStudentDto, PayResultDto, ReceiptDto } from '@/api/dto/collection';
import type {
  GatewayOrderDto,
  OnlineOrderDetailDto,
  OnlineOrdersDto,
  OnlineSettingsDto,
  OrderDto,
  ParentFeesDto,
  ParentReceiptsDto,
  SettlementsDto,
  WebhooksDto,
} from '@/api/dto/online';
import { defaultTickCount, gatewayFee, maskUpi, payloadHash, resolveNoteError, settlementDate, signPayload, signatureOk, utrOf } from '@/domain/onlinePay';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';
import { dayOf } from './collectionService';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string> } } };

const call = (method: string, url: string, token: string, body?: unknown, params?: Record<string, string>): Promise<Res> => handleMockRequest({ method, url, body, token, params });
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
const message = (res: Res) => ('error' in res ? res.error.data.message : '');
const lastSms = () => getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '';
const lastOtp = () => /^(\d{6})/.exec(lastSms())?.[1] ?? '';

async function signIn(mobile: string, pick: (w: WorkspaceDto) => boolean): Promise<string> {
  const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } }));
  const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
  const ws = auth.session.workspaces.find(pick);
  if (!ws) throw new Error('no matching workspace');
  if (auth.session.activeWorkspaceId !== ws.id) ok(await call('POST', '/auth/session/workspace', auth.token, { workspaceId: ws.id }));
  return auth.token;
}

const accountant = () => signIn('9825040004', (w) => w.roleKey === 'accountant');
const principal = () => signIn('9825030001', (w) => w.roleKey === 'principal');
const cashier = () => signIn('9825040005', (w) => w.roleKey === 'cashier');
const owner = () => signIn('9825020001', (w) => w.kind === 'trust');
const parent = () => signIn('9825070001', (w) => w.roleKey === 'parent');

const F = '/schools/sch_bop/fees';
const O = `${F}/online`;

beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0, 0);
});

const fees = async (tok: string) => ok<ParentFeesDto>(await call('GET', '/parent/fees', tok));
const makeOrder = (tok: string, lines: { itemId: string; balance: number }[]) => call('POST', '/parent/orders', tok, { lines });
const firstLines = (d: ParentFeesDto, n = 1) => d.children.flatMap((c) => c.lines.slice(0, n).map((l) => ({ itemId: l.itemId, balance: l.balance })));
const gateway = async (tok: string, order: OrderDto, method: string) => {
  const start = ok<{ gatewayPath: string }>(await call('POST', `/parent/orders/${order.id}/start`, tok, { method }));
  return start.gatewayPath.replace('/gateway/', '');
};
const outcome = (token: string, o: string, body: Record<string, unknown> = {}) => handleMockRequest({ method: 'POST', url: `/gateway/orders/${token}/outcome`, body: { outcome: o, upi: 'family@okhdfc', ...body } });
const order = async (tok: string, id: string) => ok<OrderDto>(await call('GET', `/parent/orders/${id}`, tok));
const gwPayments = (orderId: string) => {
  const db = getDb();
  const ref = db.gatewayOrders.find((x) => x.id === orderId)?.paymentRef;
  return db.payments.filter((p) => ref && p.key === `gw:${ref}`);
};
const webhooks = async (tok: string, params: Record<string, string> = {}) => ok<WebhooksDto>(await call('GET', `${O}/webhooks`, tok, undefined, params));

describe('domain rules', () => {
  it('works out the gateway fee, the settlement date and the masks', () => {
    expect(gatewayFee(100_000, 'UPI')).toBe(0);
    expect(gatewayFee(100_000, 'Card')).toBe(2_000);
    expect(gatewayFee(100_000, 'Net banking')).toBe(1_500);
    expect(settlementDate('2026-10-16')).toBe('2026-10-17');
    expect(settlementDate('2026-10-17')).toBe('2026-10-19'); // Sunday skipped
    expect(maskUpi('family@okhdfc')).toBe('fa****@okhdfc');
    expect(maskUpi('nobank')).toBe('');
    expect(utrOf('BOP', '2026-10-19')).toBe('UTRBOP20261019');
  });

  it('signs and checks a payload, and fingerprints it', () => {
    const text = 'payment.captured|order_1|pay_1|1000';
    expect(signatureOk(text, signPayload(text))).toBe(true);
    expect(signatureOk(`${text}0`, signPayload(text))).toBe(false);
    expect(payloadHash(text)).toHaveLength(16);
    expect(payloadHash(text)).toBe(payloadHash(text));
  });

  it('ticks everything due, else the first instalment', () => {
    expect(defaultTickCount(['2026-04-10', '2026-07-10', '2026-12-10'], '2026-10-18')).toBe(2);
    expect(defaultTickCount(['2026-12-10', '2026-12-10', '2027-03-10'], '2026-10-18')).toBe(2);
    expect(defaultTickCount([], '2026-10-18')).toBe(0);
  });

  it('checks the resolve note', () => {
    expect(resolveNoteError('ok')).toBeTruthy();
    expect(resolveNoteError('Refunded on the gateway')).toBeUndefined();
    expect(resolveNoteError('x'.repeat(201))).toBeTruthy();
  });
});

describe('parent fees', () => {
  it('shows every child of the family, with open lines in payment order', async () => {
    const tok = await parent();
    const d = await fees(tok);
    expect(d.children.length).toBeGreaterThanOrEqual(2);
    expect(d.children.every((c) => c.name.endsWith('Sharma'))).toBe(true);
    expect(d.online.open).toBe(true);
    expect(d.online.methods).toEqual(['UPI', 'Card', 'Net banking']);
    for (const c of d.children) {
      expect(c.lines.length).toBeGreaterThan(0);
      expect(c.totalDue).toBe(c.lines.reduce((s, l) => s + l.balance, 0));
      expect(c.dueNow).toBeLessThanOrEqual(c.totalDue);
      expect(c.payable).toBe(true);
    }
  });

  it('is only for a parent workspace', async () => {
    expect(code(await call('GET', '/parent/fees', await accountant()))).toBe('NOT_PARENT');
    expect(code(await call('GET', `${O}/orders`, await parent()))).not.toBe('OK');
  });
});

describe('paying online', () => {
  it('pays two children in one go: one payment, one receipt for each child, shared payment id', async () => {
    const tok = await parent();
    const before = await fees(tok);
    const picks = firstLines(before);
    const o = ok<OrderDto>(await makeOrder(tok, picks));
    expect(o.status).toBe('Created');
    expect(o.amount).toBe(before.children.reduce((s, c) => s + (c.lines[0]?.balance ?? 0), 0));
    expect(o.canPay).toBe(true);
    const gw = await gateway(tok, o, 'UPI');
    expect((await order(tok, o.id)).status).toBe('Pending');
    const page = ok<GatewayOrderDto>(await handleMockRequest({ method: 'GET', url: `/gateway/orders/${gw}` }));
    expect(page.open).toBe(true);
    expect(page.amount).toBe(o.amount);
    expect(ok(await outcome(gw, 'paid'))).toEqual({ returnPath: `/parent/pay/${o.id}` });

    const paid = await order(tok, o.id);
    expect(paid.status).toBe('Paid');
    expect(paid.receipts).toHaveLength(before.children.length);
    expect(paid.receipts.reduce((s, r) => s + r.amount, 0)).toBe(o.amount);
    const db = getDb();
    const rec = db.receipts.filter((r) => paid.receipts.some((x) => x.id === r.id));
    expect(rec.every((r) => r.mode === 'Online' && r.paymentId === rec[0]?.paymentId)).toBe(true);
    expect(db.payments.find((p) => p.id === rec[0]?.paymentId)?.source).toBe('Gateway callback');
    expect(rec[0]?.collectedBy).toBe('Online payment');
    expect(db.webhookLog.filter((w) => w.orderId === o.id).map((w) => w.result)).toEqual(['Applied']);

    const after = await fees(tok);
    for (const [n, c] of after.children.entries()) expect(c.totalDue).toBe((before.children[n]?.totalDue ?? 0) - (before.children[n]?.lines[0]?.balance ?? 0));
    const list = ok<ParentReceiptsDto>(await call('GET', '/parent/receipts', tok));
    expect(list.rows.filter((r) => r.online)).toHaveLength(before.children.length);
    expect(list.paidThisYear).toBeGreaterThanOrEqual(o.amount);
    const first = list.rows.find((r) => r.online);
    const r = ok<ReceiptDto>(await call('GET', `/parent/receipts/${first?.id}`, tok));
    expect(r.mode).toBe('Online');
    expect(r.can.cancel).toBe(false);
  });

  it('refuses a line that skips the school order, and a double order for the same lines', async () => {
    const tok = await parent();
    const d = await fees(tok);
    const c = d.children.find((x) => x.lines.length >= 2);
    expect(c).toBeTruthy();
    const second = c?.lines[1];
    expect(code(await makeOrder(tok, [{ itemId: second?.itemId ?? '', balance: second?.balance ?? 0 }]))).toBe('ORDER_SEQUENCE');
    const picks = firstLines(d);
    ok(await makeOrder(tok, picks));
    const again = await makeOrder(tok, picks);
    expect(code(again)).toBe('ORDER_WAITING');
    expect(message(again)).toBe('A payment for these fees is already waiting. Check its status first.');
    expect((await fees(tok)).waiting).toHaveLength(1);
  });

  it('refuses a stale balance, an empty tick and another family’s line', async () => {
    const tok = await parent();
    const d = await fees(tok);
    const l = d.children[0]?.lines[0];
    expect(code(await makeOrder(tok, [{ itemId: l?.itemId ?? '', balance: (l?.balance ?? 0) + 100 }]))).toBe('STALE_BALANCE');
    expect(code(await makeOrder(tok, []))).toBe('VALIDATION_ERROR');
    const strange = getDb().feeItems.find((i) => !d.children.some((c) => c.id === i.studentId) && i.paid === 0 && i.amount > 0);
    expect(code(await makeOrder(tok, [{ itemId: strange?.id ?? '', balance: strange?.amount ?? 0 }]))).toBe('NOT_FOUND');
  });

  it('marks the order Failed when the bank declines, and allows a new order on the same lines', async () => {
    const tok = await parent();
    const d = await fees(tok);
    const o = ok<OrderDto>(await makeOrder(tok, firstLines(d)));
    const gw = await gateway(tok, o, 'Card');
    ok(await outcome(gw, 'failed'));
    const failed = await order(tok, o.id);
    expect(failed.status).toBe('Failed');
    expect(failed.failReason).toBe('Declined by the bank');
    expect(failed.receipts).toHaveLength(0);
    expect(code(await handleMockRequest({ method: 'POST', url: `/gateway/orders/${gw}/outcome`, body: { outcome: 'paid', upi: 'family@okhdfc' } }))).toBe('ORDER_CLOSED');
    ok(await makeOrder(tok, firstLines(d)));
    expect(await fees(tok)).toMatchObject({ children: expect.any(Array) });
  });

  it('leaves the order Pending when the parent closes the gateway page, and lets them pay again', async () => {
    const tok = await parent();
    const d = await fees(tok);
    const o = ok<OrderDto>(await makeOrder(tok, firstLines(d)));
    const gw = await gateway(tok, o, 'UPI');
    ok(await outcome(gw, 'close'));
    const pending = await order(tok, o.id);
    expect(pending.status).toBe('Pending');
    expect(pending.gatewayPath).toBe(`/gateway/${gw}`);
    ok(await call('POST', `/parent/orders/${o.id}/check`, tok));
    expect((await order(tok, o.id)).status).toBe('Pending');
    ok(await outcome(gw, 'paid'));
    expect((await order(tok, o.id)).status).toBe('Paid');
  });

  it('asks UPI for a valid id on the gateway page', async () => {
    const tok = await parent();
    const o = ok<OrderDto>(await makeOrder(tok, firstLines(await fees(tok))));
    const gw = await gateway(tok, o, 'UPI');
    const bad = await outcome(gw, 'paid', { upi: 'nope' });
    expect(code(bad)).toBe('VALIDATION_ERROR');
    expect((bad as { error: { data: { fields?: Record<string, string> } } }).error.data.fields?.upi).toBeTruthy();
  });

  it('applies a duplicate confirmation once', async () => {
    const tok = await parent();
    const o = ok<OrderDto>(await makeOrder(tok, firstLines(await fees(tok))));
    const gw = await gateway(tok, o, 'UPI');
    ok(await outcome(gw, 'twice'));
    const db = getDb();
    expect(gwPayments(o.id)).toHaveLength(1);
    expect(db.webhookLog.filter((w) => w.orderId === o.id).map((w) => w.result)).toEqual(['Applied', 'Duplicate']);
    expect(db.receipts.filter((r) => r.mode === 'Online' && o.lines.some((l) => db.feeItems.find((i) => i.id === l.itemId)?.studentId === r.studentId)).length).toBeGreaterThan(0);
  });

  it('settles a delayed confirmation with Check status, as a Parent web payment', async () => {
    const tok = await parent();
    const o = ok<OrderDto>(await makeOrder(tok, firstLines(await fees(tok))));
    const gw = await gateway(tok, o, 'Net banking');
    ok(await outcome(gw, 'delayed', { bank: 'SBI' }));
    expect((await order(tok, o.id)).status).toBe('Pending');
    const page = ok<GatewayOrderDto>(await handleMockRequest({ method: 'GET', url: `/gateway/orders/${gw}` }));
    expect(page.open).toBe(false);
    expect(page.message).toContain('confirmation is on its way');
    const checked = ok<OrderDto>(await call('POST', `/parent/orders/${o.id}/check`, tok));
    expect(checked.status).toBe('Paid');
    const db = getDb();
    expect(db.payments.find((p) => p.id === db.gatewayOrders.find((x) => x.id === o.id)?.paymentId)?.source).toBe('Parent web');
    // a second check changes nothing
    ok(await call('POST', `/parent/orders/${o.id}/check`, tok));
    expect(gwPayments(o.id)).toHaveLength(1);
  });

  it('rejects a confirmation with a wrong signature and changes nothing', async () => {
    const tok = await parent();
    const o = ok<OrderDto>(await makeOrder(tok, firstLines(await fees(tok))));
    const gw = await gateway(tok, o, 'UPI');
    ok(await outcome(gw, 'bad_signature'));
    expect((await order(tok, o.id)).status).toBe('Pending');
    const w = getDb().webhookLog.filter((x) => x.orderId === o.id);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ signatureOk: false, result: 'Rejected' });
    expect(gwPayments(o.id)).toHaveLength(0);
    const callback = await handleMockRequest({ method: 'POST', url: '/gateway/callback', body: { event: 'payment.captured', orderRef: o.gatewayRef, paymentRef: 'pay_x', amount: o.amount, signature: 'sig_bad' } });
    expect(ok<{ result: string }>(callback).result).toBe('Rejected');
  });

  it('ends an order that got no result in 30 minutes, and parks money that arrives after that', async () => {
    const tok = await parent();
    const o = ok<OrderDto>(await makeOrder(tok, firstLines(await fees(tok))));
    const rec = getDb().gatewayOrders.find((x) => x.id === o.id);
    if (!rec) throw new Error('no order');
    rec.expiresAt = Date.now() - 1000;
    expect((await order(tok, o.id)).status).toBe('Expired');
    const text = `payment.captured|${o.gatewayRef}|pay_late1|${o.amount}`;
    const res = await handleMockRequest({ method: 'POST', url: '/gateway/callback', body: { event: 'payment.captured', orderRef: o.gatewayRef, paymentRef: 'pay_late1', amount: o.amount, signature: signPayload(text) } });
    expect(ok<{ result: string }>(res).result).toBe('Parked');
    const acc = await accountant();
    const log = await webhooks(acc, { result: 'Needs attention' });
    const rows = log.rows.filter((r) => r.orderId === o.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.note).toBe('The order had ended.');
    expect((await fees(tok)).waiting.some((w) => w.parked)).toBe(true);
  });

  it('is refused when the day is closed', async () => {
    const tok = await parent();
    const d = await fees(tok);
    const db = getDb();
    db.dayCloses.push({ id: 'dc_test', orgId: 'org_demo', schoolId: 'sch_bop', date: dayOf(Date.now()), status: 'Closed' } as (typeof db.dayCloses)[number]);
    const res = await makeOrder(tok, firstLines(d));
    expect(code(res)).toBe('DAY_CLOSED');
    expect(message(res)).toBe('Today is closed. Please try again tomorrow or pay at the school counter.');
  });

  it('can be cancelled by the parent while nothing has been taken', async () => {
    const tok = await parent();
    const o = ok<OrderDto>(await makeOrder(tok, firstLines(await fees(tok))));
    expect(ok<OrderDto>(await call('POST', `/parent/orders/${o.id}/cancel`, tok)).status).toBe('Expired');
    expect(code(await call('POST', `/parent/orders/${o.id}/cancel`, tok))).toBe('ORDER_CLOSED');
    ok(await makeOrder(tok, firstLines(await fees(tok))));
  });
});

describe('the cashier collects while the parent pays', () => {
  it('refuses a new order on a line already paid at the counter, and parks the order already in flight', async () => {
    const tok = await parent();
    const d = await fees(tok);
    const c = d.children[0];
    const line = c?.lines[0];
    if (!c || !line) throw new Error('no line');
    const inflight = ok<OrderDto>(await makeOrder(tok, [{ itemId: line.itemId, balance: line.balance }]));
    const gw = await gateway(tok, inflight, 'UPI');

    const cash = await cashier();
    const st = ok<CollectStudentDto>(await call('GET', `${F}/collection/students/${c.id}`, cash));
    const counter = st.lines.find((l) => l.itemId === line.itemId);
    expect(counter?.balance).toBe(line.balance);
    ok<PayResultDto>(await call('POST', `${F}/collection/pay`, cash, { lines: [{ itemId: line.itemId, pay: line.balance, balance: line.balance }], mode: 'Cash', useCredit: false, key: 'counter-key-1' }));

    // the parent's page is now stale
    const stale = await makeOrder(tok, [{ itemId: line.itemId, balance: line.balance }]);
    expect(['STALE_BALANCE', 'ORDER_WAITING']).toContain(code(stale));
    // the gateway still takes the money: it is parked, not applied twice
    ok(await outcome(gw, 'paid'));
    const log = await webhooks(await accountant(), { result: 'Needs attention' });
    const rows = log.rows.filter((r) => r.orderId === inflight.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.note).toBe('A fee balance changed (paid at the counter).');
    expect(gwPayments(inflight.id)).toHaveLength(0);
    const after = await order(tok, inflight.id);
    expect(after.parked).toBe(true);
  });
});

describe('the Accountant and parked payments', () => {
  const park = async (tok: string) => {
    const o = ok<OrderDto>(await makeOrder(tok, firstLines(await fees(tok))));
    const gw = await gateway(tok, o, 'UPI');
    ok(await outcome(gw, 'wrong_amount'));
    return o;
  };

  it('parks a confirmed amount that differs and will not apply it', async () => {
    const tok = await parent();
    const o = await park(tok);
    const acc = await accountant();
    const log = await webhooks(acc, { result: 'Needs attention' });
    const row = log.rows.find((r) => r.orderId === o.id);
    expect(row?.note).toBe('Amount differs from the order.');
    expect(row?.amount).toBe(o.amount - 100);
    expect(row?.signatureOk).toBe(true);
    expect(row?.payloadHash).toHaveLength(16);
    expect(log.can).toEqual({ settings: true, resolve: true });
    const apply = await call('POST', `${O}/webhooks/${row?.id}/apply`, acc);
    expect(code(apply)).toBe('AMOUNT_DIFFERS');
    expect(message(apply)).toContain('Refund it on the gateway');
    const short = await call('POST', `${O}/webhooks/${row?.id}/resolve`, acc, { note: 'ok' });
    expect(code(short)).toBe('VALIDATION_ERROR');
    const done = ok<{ result: string; resolvedBy: string; open: boolean }>(await call('POST', `${O}/webhooks/${row?.id}/resolve`, acc, { note: 'Refunded on the gateway dashboard' }));
    expect(done).toMatchObject({ result: 'Resolved', resolvedBy: 'Rakesh Shah', open: false });
    expect((await webhooks(acc)).totals.attention).toBe(log.totals.attention - 1);
    expect(code(await call('POST', `${O}/webhooks/${row?.id}/resolve`, acc, { note: 'Refunded on the gateway dashboard' }))).toBe('NOT_PARKED');
  });

  it('applies a parked payment once the reason has gone', async () => {
    const tok = await parent();
    const db = getDb();
    const o = ok<OrderDto>(await makeOrder(tok, firstLines(await fees(tok))));
    const gw = await gateway(tok, o, 'UPI');
    db.dayCloses.push({ id: 'dc_test', orgId: 'org_demo', schoolId: 'sch_bop', date: dayOf(Date.now()), status: 'Closed' } as (typeof db.dayCloses)[number]);
    ok(await outcome(gw, 'paid'));
    const acc = await accountant();
    const row = (await webhooks(acc, { result: 'Needs attention' })).rows.find((r) => r.orderId === o.id);
    expect(row?.note).toBe('Today was closed.');
    expect(code(await call('POST', `${O}/webhooks/${row?.id}/apply`, acc))).toBe('CANNOT_APPLY');
    db.dayCloses.pop();
    const applied = ok<{ result: string }>(await call('POST', `${O}/webhooks/${row?.id}/apply`, acc));
    expect(applied.result).toBe('Resolved');
    const detail = ok<OnlineOrderDetailDto>(await call('GET', `${O}/orders/${o.id}`, acc));
    expect(detail.status).toBe('Paid');
    expect(detail.receipts.length).toBeGreaterThan(0);
    expect(gwPayments(o.id)).toHaveLength(1);
  });

  it('lets only the Accountant resolve', async () => {
    const tok = await parent();
    const o = await park(tok);
    const owner1 = await owner();
    const row = (await webhooks(owner1, { result: 'Needs attention' })).rows.find((r) => r.orderId === o.id);
    expect((await webhooks(owner1)).can.resolve).toBe(false);
    expect(code(await call('POST', `${O}/webhooks/${row?.id}/resolve`, owner1, { note: 'Refunded on the gateway' }))).not.toBe('OK');
    expect(code(await call('POST', `${O}/webhooks/${row?.id}/resolve`, await cashier(), { note: 'Refunded on the gateway' }))).not.toBe('OK');
  });
});

describe('staff pages', () => {
  it('lists orders with filters, totals and a detail view', async () => {
    const tok = await parent();
    const o = ok<OrderDto>(await makeOrder(tok, firstLines(await fees(tok))));
    ok(await outcome(await gateway(tok, o, 'Card'), 'paid'));
    const acc = await accountant();
    const list = ok<OnlineOrdersDto>(await call('GET', `${O}/orders`, acc));
    expect(list.total).toBeGreaterThan(5); // the demo orders and this one
    expect(list.totals.today).toBeGreaterThanOrEqual(o.amount);
    const mine = list.rows.find((r) => r.id === o.id);
    expect(mine).toMatchObject({ status: 'Paid', method: 'Card', parentName: 'Nirav Sharma' });
    expect(mine?.maskedMobile).toContain('xxx');
    expect(mine?.receipts.length).toBeGreaterThan(0);
    const paidOnly = ok<OnlineOrdersDto>(await call('GET', `${O}/orders`, acc, undefined, { status: 'Paid' }));
    expect(paidOnly.rows.every((r) => r.status === 'Paid')).toBe(true);
    const byMethod = ok<OnlineOrdersDto>(await call('GET', `${O}/orders`, acc, undefined, { method: 'Net banking' }));
    expect(byMethod.rows.every((r) => r.method === 'Net banking')).toBe(true);
    const search = ok<OnlineOrdersDto>(await call('GET', `${O}/orders`, acc, undefined, { q: o.gatewayRef }));
    expect(search.rows.map((r) => r.id)).toEqual([o.id]);
    const detail = ok<OnlineOrderDetailDto>(await call('GET', `${O}/orders/${o.id}`, acc));
    expect(detail.fee).toBe(gatewayFee(o.amount, 'Card'));
    expect(detail.timeline.length).toBeGreaterThanOrEqual(3);
    expect(detail.events.map((e) => e.result)).toEqual(['Applied']);
    const bad = ok<OnlineOrdersDto>(await call('GET', `${O}/orders`, acc, undefined, { from: '2026-10-10', to: '2026-10-01' }));
    expect(bad.problem).toBe('Pick a start date that is not after the end date.');
    expect(code(await call('GET', `${O}/orders/nope`, acc))).toBe('NOT_FOUND');
  });

  it('shows the demo orders in every state', async () => {
    const acc = await accountant();
    const list = ok<OnlineOrdersDto>(await call('GET', `${O}/orders`, acc));
    const states = new Set(list.rows.map((r) => r.status));
    for (const s of ['Paid', 'Failed', 'Pending', 'Expired']) expect(states.has(s as never)).toBe(true);
    const log = await webhooks(acc);
    const results = new Set(log.rows.map((r) => r.result));
    for (const r of ['Applied', 'Duplicate', 'Needs attention']) expect(results.has(r as never)).toBe(true);
    expect(log.totals.attention).toBeGreaterThan(0);
  });

  it('groups paid orders into settlement batches, the next working day', async () => {
    const acc = await accountant();
    const s = ok<SettlementsDto>(await call('GET', `${O}/settlements`, acc));
    expect(s.rows.length).toBeGreaterThan(0);
    for (const b of s.rows) {
      expect(b.net).toBe(b.amount - b.fee);
      expect(b.count).toBe(b.orders.length);
      expect(b.status).toBe(b.date <= dayOf(Date.now()) ? 'Settled' : 'Pending');
      expect(b.utr !== '').toBe(b.status === 'Settled');
    }
    expect(s.rows.map((b) => b.date)).toEqual([...s.rows.map((b) => b.date)].sort().reverse());
  });

  it('opens to every role that reads the collection pages', async () => {
    for (const tok of [await cashier(), await principal(), await owner()]) expect(code(await call('GET', `${O}/orders`, tok))).toBe('OK');
    const teacher = await signIn('9825050001', (w) => w.roleKey === 'teacher');
    expect(code(await call('GET', `${O}/orders`, teacher))).not.toBe('OK');
  });
});

describe('settings', () => {
  const settings = async (tok: string) => ok<OnlineSettingsDto>(await call('GET', `${O}/settings`, tok));

  it('starts on with every method, the school paying the fee', async () => {
    const s = await settings(await accountant());
    expect(s).toMatchObject({ enabled: true, feePayer: 'School', methods: { UPI: true, Card: true, 'Net banking': true } });
    expect(s.can.settings).toBe(true);
    expect((await settings(await cashier())).can.settings).toBe(false);
    expect((await settings(await cashier())).reason).toBe('Only the Accountant or the Principal can change online payment settings.');
    expect((await settings(await principal())).can.settings).toBe(true);
  });

  it('switches a method or everything off, and the parent pages follow', async () => {
    const acc = await accountant();
    const tok = await parent();
    ok(await call('PUT', `${O}/settings`, acc, { enabled: true, methods: { UPI: true, Card: false, 'Net banking': true } }));
    expect((await fees(tok)).online.methods).toEqual(['UPI', 'Net banking']);
    const o = ok<OrderDto>(await makeOrder(tok, firstLines(await fees(tok))));
    const res = await call('POST', `/parent/orders/${o.id}/start`, tok, { method: 'Card' });
    expect(code(res)).toBe('VALIDATION_ERROR');
    const none = await call('PUT', `${O}/settings`, acc, { enabled: true, methods: { UPI: false, Card: false, 'Net banking': false } });
    expect(code(none)).toBe('VALIDATION_ERROR');
    expect(message(none)).toBe('Keep at least one method on.');
    ok(await call('PUT', `${O}/settings`, acc, { enabled: false, methods: { UPI: true, Card: true, 'Net banking': true } }));
    const d = await fees(tok);
    expect(d.online).toMatchObject({ open: false, reason: 'Online payment is not available now. Please pay at the school counter.' });
    expect(d.children.every((c) => !c.payable)).toBe(true);
    expect(code(await makeOrder(tok, firstLines(d)))).toBe('ONLINE_OFF');
    expect(getDb().events.some((e) => e.type === 'online_settings_changed')).toBe(true);
  });

  it('is read only for a Cashier and a Trustee without rights', async () => {
    const body = { enabled: false, methods: { UPI: true, Card: true, 'Net banking': true } };
    expect(code(await call('PUT', `${O}/settings`, await cashier(), body))).not.toBe('OK');
    expect(code(await call('PUT', `${O}/settings`, await principal(), body))).toBe('OK');
  });
});

describe('gateway page and receipts safety', () => {
  it('answers an unknown link, and hides other families’ receipts', async () => {
    expect(code(await handleMockRequest({ method: 'GET', url: '/gateway/orders/nope' }))).toBe('LINK_INVALID');
    expect(code(await handleMockRequest({ method: 'POST', url: '/gateway/orders/nope/outcome', body: { outcome: 'paid' } }))).toBe('LINK_INVALID');
    expect(code(await handleMockRequest({ method: 'POST', url: '/gateway/callback', body: { event: 'payment.captured', orderRef: 'order_0', paymentRef: 'p', amount: 1, signature: 's' } }))).toBe('NOT_FOUND');
    const tok = await parent();
    const db = getDb();
    const own = new Set((await fees(tok)).children.map((c) => c.id));
    const strange = db.receipts.find((r) => r.schoolId === 'sch_bop' && !own.has(r.studentId));
    expect(code(await call('GET', `/parent/receipts/${strange?.id}`, tok))).toBe('NOT_FOUND');
    const list = ok<ParentReceiptsDto>(await call('GET', '/parent/receipts', tok));
    expect(list.rows.every((r) => own.has(r.studentId))).toBe(true);
    const online = ok<ParentReceiptsDto>(await call('GET', '/parent/receipts', tok, undefined, { mode: 'Online' }));
    expect(online.rows.every((r) => r.mode === 'Online')).toBe(true);
  });

  it('never stores card data: orders keep a masked UPI id or a bank name only', async () => {
    const tok = await parent();
    const o = ok<OrderDto>(await makeOrder(tok, firstLines(await fees(tok))));
    ok(await outcome(await gateway(tok, o, 'UPI'), 'paid', { upi: 'secret.name@okhdfc' }));
    const rec = getDb().gatewayOrders.find((x) => x.id === o.id);
    expect(rec?.detail).toBe('se****@okhdfc');
    expect(JSON.stringify(rec)).not.toContain('secret.name');
  });
});
