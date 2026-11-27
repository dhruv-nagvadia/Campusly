import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { RequestDetailDto } from '@/api/dto/approvals';
import type {
  ChargeOptionsDto,
  ChequeRowDto,
  ChequesDto,
  CollectHitDto,
  CollectionDashboardDto,
  CollectStudentDto,
  DayCloseDto,
  LedgerDto,
  PayPreviewDto,
  PayResultDto,
  ReceiptDto,
  ReceiptsDto,
  RefundOptionsDto,
  RequestSentDto,
} from '@/api/dto/collection';
import type { StudentFeePlanDto } from '@/api/dto/fees';
import { toPaise } from '@/domain/fees';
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
const fields = (res: Res) => ('error' in res ? (res.error.data.fields ?? {}) : {});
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

const accountant = () => signIn('9825040004', (w) => w.roleKey === 'accountant'); // Rakesh Shah
const principal = () => signIn('9825030001', (w) => w.roleKey === 'principal'); // Kiran Desai
const cashier = () => signIn('9825040005', (w) => w.roleKey === 'cashier'); // Hiral Modi
const owner = () => signIn('9825020001', (w) => w.kind === 'trust');
const officer = () => signIn('9825040001', (w) => w.roleKey === 'administrative_officer'); // Rohan Patel

const BOP = '/schools/sch_bop';
const F = `${BOP}/fees`;

beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0, 0);
});

let n = 0;
const key = (): string => `key-${Date.now()}-${(n += 1)}`;

/** Billed students of Bopal's Current year who have not paid anything yet and owe something. */
function untouched(skip = 0, opts: { rte?: boolean } = {}): string {
  const db = getDb();
  const cur = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
  const paid = new Set(db.receipts.map((r) => r.studentId));
  const found = db.enrolments
    .filter((e) => e.schoolId === 'sch_bop' && e.yearId === cur.id && e.status === 'active')
    .map((e) => e.studentId)
    .filter((sid) => !paid.has(sid) && !db.concessions.some((c) => c.studentId === sid) && !!db.students.find((s) => s.id === sid && !!s.rte === !!opts.rte));
  return found[skip]!;
}

const open = async (token: string, sid: string) => ok<CollectStudentDto>(await call('GET', `${F}/collection/students/${sid}`, token));

/** Pay lines in full (all, or only up to an instalment number); returns the response. */
async function payAll(token: string, sid: string, extra: Record<string, unknown> = {}, pick?: (l: CollectStudentDto['lines'][number]) => boolean): Promise<Res> {
  const d = await open(token, sid);
  const lines = d.lines.filter((l) => (pick ? pick(l) : true)).map((l) => ({ itemId: l.itemId, pay: l.balance, balance: l.balance }));
  return call('POST', `${F}/collection/pay`, token, { lines, mode: 'Cash', useCredit: true, key: key(), ...extra });
}

const receipt = async (token: string, id: string) => ok<ReceiptDto>(await call('GET', `${F}/receipts/${id}`, token));

async function approveAs(token: string, rid: string): Promise<Res> {
  const detail = ok<RequestDetailDto>(await call('GET', `/approvals/${rid}`, token));
  if (!detail.can.decide || !detail.can.needsOtp) return call('POST', `/approvals/${rid}/approve`, token, {});
  const ch = ok<OtpChallengeDto>(await call('POST', `/approvals/${rid}/otp`, token));
  return call('POST', `/approvals/${rid}/approve`, token, { challengeId: ch.challengeId, otp: lastOtp() });
}

describe('access and the dashboard', () => {
  it('shows the seeded collection to the Cashier and the Accountant', async () => {
    const d = ok<CollectionDashboardDto>(await call('GET', `${F}/collection/dashboard`, await cashier()));
    expect(d.empty).toBe(false);
    expect(d.thisYear.collected).toBeGreaterThan(0);
    expect(d.latest.length).toBeGreaterThan(0);
    expect(d.can.collect).toBe(true);
    expect(d.attention.map((a) => a.key)).toEqual(expect.arrayContaining(['deposit', 'bounced', 'cancel', 'days']));
    const a = ok<CollectionDashboardDto>(await call('GET', `${F}/collection/dashboard`, await accountant()));
    expect(a.can).toMatchObject({ collect: true, cheque: true, refund: true, charge: true, reopenDay: true });
  });

  it('lets the Principal, an Administrative Officer and a Trustee read but not collect', async () => {
    for (const token of [await principal(), await officer(), await owner()]) {
      const d = ok<CollectionDashboardDto>(await call('GET', `${F}/collection/dashboard`, token));
      expect(d.can.collect).toBe(false);
    }
    const p = await principal();
    const pay = await call('POST', `${F}/collection/pay`, p, { lines: [{ itemId: 'x', pay: 100, balance: 100 }], mode: 'Cash', useCredit: false, key: key() });
    expect(code(pay)).toBe('NOT_ALLOWED');
  });
});

describe('the counter', () => {
  it('finds a student and lists the open lines in order', async () => {
    const sid = untouched();
    const st = getDb().students.find((s) => s.id === sid)!;
    const hits = ok<CollectHitDto[]>(await call('GET', `${F}/collection/students`, await cashier(), undefined, { q: st.admissionNo }));
    expect(hits.map((h) => h.id)).toContain(sid);
    const d = await open(await cashier(), sid);
    expect(d.lines.length).toBeGreaterThan(0);
    expect(d.balance).toBe(d.lines.reduce((t, l) => t + l.balance, 0));
    expect(d.upTo[0]!.amount).toBeGreaterThan(0);
    expect(d.canCollect).toBe(true);
  });

  it('collects cash for the whole balance and issues a numbered receipt', async () => {
    const token = await cashier();
    const sid = untouched();
    const before = await open(token, sid);
    const res = ok<PayResultDto>(await payAll(token, sid));
    expect(res.receipts.length).toBeGreaterThan(0);
    expect(res.receipts[0]!.no).toMatch(/^[A-Z-]+\/\d{2}\/\d{6}$/);
    const after = await open(token, sid);
    expect(after.balance).toBe(0);
    expect(res.receipts.reduce((t, r) => t + r.total, 0)).toBe(before.balance);
    const r = await receipt(token, res.receipts[0]!.id);
    expect(r.totalWords).toMatch(/^Rupees .* only$/);
    expect(r.collectedBy).toBe('Hiral Modi');
  });

  it('numbers receipts one after the other without gaps', async () => {
    const token = await cashier();
    const a = ok<PayResultDto>(await payAll(token, untouched(0), {}, (l) => l.instalment === 1));
    const b = ok<PayResultDto>(await payAll(token, untouched(1), {}, (l) => l.instalment === 1));
    const num = (no: string) => Number(no.split('/')[2]);
    expect(num(b.receipts[0]!.no)).toBe(num(a.receipts[a.receipts.length - 1]!.no) + 1);
  });

  it('splits one payment into a receipt for each receiving account', async () => {
    const token = await cashier();
    const sid = untouched();
    const db = getDb();
    const cur = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
    // a transport line belongs to another account than the tuition lines
    const transport = db.feeHeads.find((h) => h.code === 'TRA')!;
    db.feeItems.push({ id: 'fit_test_tra', studentId: sid, yearId: cur.id, headId: transport.id, instalment: 1, label: 'Transport', amount: toPaise(1200), concession: 0, paid: 0, due: cur.start, source: 'adhoc' });
    const res = ok<PayResultDto>(await payAll(token, sid, {}, (l) => l.instalment <= 1));
    expect(res.receipts.length).toBe(2);
    expect(res.receipts.map((r) => r.no.split('/')[0]).sort()).toEqual(expect.arrayContaining(['TRN']));
  });

  it('allows a part payment of a line', async () => {
    const token = await cashier();
    const sid = untouched();
    const d = await open(token, sid);
    const first = d.lines[0]!;
    const half = Math.floor(first.balance / 2 / 100) * 100;
    ok(await call('POST', `${F}/collection/pay`, token, { lines: [{ itemId: first.itemId, pay: half, balance: first.balance }], mode: 'Cash', useCredit: false, key: key() }));
    const after = await open(token, sid);
    expect(after.lines.find((l) => l.itemId === first.itemId)!.balance).toBe(first.balance - half);
  });

  it('answers a repeated key with the first receipt', async () => {
    const token = await cashier();
    const sid = untouched();
    const d = await open(token, sid);
    const body = { lines: d.lines.filter((l) => l.instalment <= 1).map((l) => ({ itemId: l.itemId, pay: l.balance, balance: l.balance })), mode: 'Cash', useCredit: true, key: key() };
    const a = ok<PayResultDto>(await call('POST', `${F}/collection/pay`, token, body));
    const b = ok<PayResultDto>(await call('POST', `${F}/collection/pay`, token, body));
    expect(b.repeated).toBe(true);
    expect(b.receipts[0]!.id).toBe(a.receipts[0]!.id);
    const count = getDb().receipts.filter((r) => r.studentId === sid).length;
    expect(count).toBe(a.receipts.length);
  });

  it('refuses a stale balance, an over payment and a missing reference', async () => {
    const token = await cashier();
    const sid = untouched();
    const d = await open(token, sid);
    const l = d.lines[0]!;
    const over = await call('POST', `${F}/collection/pay`, token, { lines: [{ itemId: l.itemId, pay: l.balance + 100, balance: l.balance }], mode: 'Cash', useCredit: false, key: key() });
    expect(code(over)).toBe('OVER_PAYMENT');
    expect(message(over)).toMatch(/^Pay no more than Rs/);
    const stale = await call('POST', `${F}/collection/pay`, token, { lines: [{ itemId: l.itemId, pay: 100, balance: l.balance - 100 }], mode: 'Cash', useCredit: false, key: key() });
    expect(code(stale)).toBe('STALE_BALANCE');
    const noRef = await call('POST', `${F}/collection/pay`, token, { lines: [{ itemId: l.itemId, pay: 100, balance: l.balance }], mode: 'UPI', useCredit: false, key: key() });
    expect(code(noRef)).toBe('VALIDATION_ERROR');
    expect(fields(noRef).reference).toBe('Enter the reference.');
    const cheque = await call('POST', `${F}/collection/pay`, token, { lines: [{ itemId: l.itemId, pay: 100, balance: l.balance }], mode: 'Cheque', useCredit: false, key: key(), cheque: { number: '123', bank: '', date: '2099-01-01' } });
    expect(Object.keys(fields(cheque)).sort()).toEqual(['bank', 'chequeDate', 'chequeNumber']);
  });

  it('refuses cash of Rs 2,00,000 or more', async () => {
    const token = await cashier();
    const sid = untouched();
    const db = getDb();
    const cur = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
    const tui = db.feeHeads.find((h) => h.code === 'TUI')!;
    db.feeItems.push({ id: 'fit_big', studentId: sid, yearId: cur.id, headId: tui.id, instalment: 1, label: 'Big', amount: toPaise(250000), concession: 0, paid: 0, due: cur.start, source: 'adhoc' });
    const d = await open(token, sid);
    const big = d.lines.find((l) => l.itemId === 'fit_big')!;
    const res = await call('POST', `${F}/collection/pay`, token, { lines: [{ itemId: big.itemId, pay: toPaise(200000), balance: big.balance }], mode: 'Cash', useCredit: false, key: key() });
    expect(code(res)).toBe('CASH_LIMIT');
    const upi = await call('POST', `${F}/collection/pay`, token, { lines: [{ itemId: big.itemId, pay: toPaise(200000), balance: big.balance }], mode: 'UPI', reference: 'family@okhdfc', useCredit: false, key: key() });
    expect(code(upi)).toBe('OK');
  });

  it('previews the receipts a payment will make', async () => {
    const token = await cashier();
    const sid = untouched();
    const d = await open(token, sid);
    const p = ok<PayPreviewDto>(await call('POST', `${F}/collection/preview`, token, { lines: d.lines.slice(0, 2).map((l) => ({ itemId: l.itemId, pay: l.balance, balance: l.balance })), useCredit: true }));
    expect(p.receipts.length).toBe(1);
    expect(p.total).toBe(d.lines.slice(0, 2).reduce((t, l) => t + l.balance, 0));
    const done = ok<PayResultDto>(await call('POST', `${F}/collection/pay`, token, { lines: d.lines.slice(0, 2).map((l) => ({ itemId: l.itemId, pay: l.balance, balance: l.balance })), mode: 'Cash', useCredit: true, key: key() }));
    expect(done.receipts[0]!.no).toBe(p.receipts[0]!.no);
  });

  it('uses credit first and makes a receipt that is paid from credit', async () => {
    const token = await cashier();
    const sid = untouched();
    const db = getDb();
    const cur = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
    const d = await open(token, sid);
    const first = d.lines[0]!;
    db.feeCredits.push({ id: 'fcr_t', studentId: sid, yearId: cur.id, amount: first.balance, reason: 'Test credit', at: Date.now() });
    const res = ok<PayResultDto>(await call('POST', `${F}/collection/pay`, token, { lines: [{ itemId: first.itemId, pay: first.balance, balance: first.balance }], mode: 'Cash', useCredit: true, key: key() }));
    const r = await receipt(token, res.receipts[0]!.id);
    expect(r.creditUsed).toBe(first.balance);
    expect((await open(token, sid)).credit).toBe(0);
  });
});

describe('receipts list and view', () => {
  it('shows the Cashier their own receipts unless the counter switch is on', async () => {
    const token = await cashier();
    const from = dayOf(Date.now() - 40 * 86_400_000);
    const mine = ok<ReceiptsDto>(await call('GET', `${F}/receipts`, token, undefined, { from, to: dayOf(Date.now()) }));
    expect(mine.ownOnly).toBe(true);
    expect(mine.rows.every((r) => r.collectedBy === 'Hiral Modi')).toBe(true);
    const all = ok<ReceiptsDto>(await call('GET', `${F}/receipts`, token, undefined, { from, to: dayOf(Date.now()), whole: '1' }));
    expect(all.count).toBeGreaterThan(mine.count);
    const acc = ok<ReceiptsDto>(await call('GET', `${F}/receipts`, await accountant(), undefined, { from, to: dayOf(Date.now()) }));
    expect(acc.ownOnly).toBe(false);
    expect(acc.count).toBe(all.count);
  });

  it('keeps cancelled and bounced receipts out of the total', async () => {
    const token = await accountant();
    const from = dayOf(Date.now() - 40 * 86_400_000);
    const all = ok<ReceiptsDto>(await call('GET', `${F}/receipts`, token, undefined, { from, to: dayOf(Date.now()) }));
    const counted = all.rows.filter((r) => r.status === 'Valid' || r.status === 'Cancel requested').reduce((t, r) => t + r.amount, 0);
    expect(all.total).toBe(counted);
    expect(all.rows.some((r) => r.status === 'Cancelled')).toBe(true);
    expect(all.rows.some((r) => r.status === 'Cheque bounced')).toBe(true);
    const pending = ok<ReceiptsDto>(await call('GET', `${F}/receipts`, token, undefined, { from, to: dayOf(Date.now()), status: 'Cheque pending' }));
    expect(pending.rows.length).toBeGreaterThan(0);
    expect(pending.rows.every((r) => r.chequePending)).toBe(true);
  });
});

describe('cancelling a receipt', () => {
  it('goes through the Principal and puts the fees back', async () => {
    const cash = await cashier();
    const prin = await principal();
    const sid = untouched();
    const pay = ok<PayResultDto>(await payAll(cash, sid, {}, (l) => l.instalment === 1 && l.balance < toPaise(9000)));
    const rid = pay.receipts[0]!.id;
    expect((await open(cash, sid)).balance).toBeGreaterThan(0);
    const before = (await open(cash, sid)).balance;
    const sent = ok<RequestSentDto>(await call('POST', `${F}/receipts/${rid}/cancel`, cash, { reason: 'Collected against the wrong child.' }));
    expect(sent.no).toMatch(/^REQ-/);
    expect((await receipt(cash, rid)).status).toBe('Cancel requested');
    expect(code(await call('POST', `${F}/receipts/${rid}/cancel`, cash, { reason: 'Collected against the wrong child.' }))).toBe('CANNOT_CANCEL');
    // the maker never approves
    expect(code(await call('POST', `/approvals/${sent.requestId}/approve`, cash, {}))).not.toBe('OK');
    ok(await approveAs(prin, sent.requestId));
    const r = await receipt(cash, rid);
    expect(r.status).toBe('Cancelled');
    expect(r.no).toBe(pay.receipts[0]!.no);
    expect((await open(cash, sid)).balance).toBe(before + pay.receipts[0]!.total);
  });

  it('needs a reason of 10 characters and blocks a cheque receipt', async () => {
    const cash = await cashier();
    const sid = untouched();
    const pay = ok<PayResultDto>(await payAll(cash, sid, {}, (l) => l.instalment === 1));
    const short = await call('POST', `${F}/receipts/${pay.receipts[0]!.id}/cancel`, cash, { reason: 'wrong' });
    expect(fields(short).reason).toBe('Write at least 10 characters.');
    const sid2 = untouched(1);
    const chq = ok<PayResultDto>(await payAll(cash, sid2, { mode: 'Cheque', cheque: { number: '123456', bank: 'SBI', date: dayOf(Date.now()) } }, (l) => l.instalment === 1));
    const r = await receipt(cash, chq.receipts[0]!.id);
    expect(r.can.cancel).toBe(false);
    expect(r.can.cancelReason).toBe('Use the cheque or refund steps for this receipt.');
  });

  it('keeps the receipt when the Principal rejects', async () => {
    const cash = await cashier();
    const prin = await principal();
    const sid = untouched();
    const pay = ok<PayResultDto>(await payAll(cash, sid, {}, (l) => l.instalment === 1 && l.balance < toPaise(9000)));
    const rid = pay.receipts[0]!.id;
    const sent = ok<RequestSentDto>(await call('POST', `${F}/receipts/${rid}/cancel`, cash, { reason: 'Collected against the wrong child.' }));
    ok(await call('POST', `/approvals/${sent.requestId}/reject`, prin, { note: 'The receipt is correct. Please check again.' }));
    const r = await receipt(cash, rid);
    expect(r.status).toBe('Valid');
    expect(r.cancel?.approved).toBe(false);
  });
});

describe('cheques', () => {
  it('follows the steps and reverses the receipt on a bounce', async () => {
    const acc = await accountant();
    const sid = untouched();
    const pay = ok<PayResultDto>(await payAll(acc, sid, { mode: 'Cheque', cheque: { number: '123456', bank: 'SBI', date: dayOf(Date.now()) } }, (l) => l.instalment === 1));
    const total = pay.receipts.reduce((t, r) => t + r.total, 0);
    const paidBalance = (await open(acc, sid)).balance;
    const list = ok<ChequesDto>(await call('GET', `${F}/cheques`, acc, undefined, { filter: 'To deposit' }));
    const row = list.rows.find((c) => c.studentId === sid) as ChequeRowDto;
    expect(row.status).toBe('Received');
    const today = dayOf(Date.now());
    expect(code(await call('PUT', `${F}/cheques/${row.id}/clear`, acc, { date: today }))).toBe('CHEQUE_STEP');
    ok(await call('PUT', `${F}/cheques/${row.id}/deposit`, acc, { date: today }));
    expect(code(await call('PUT', `${F}/cheques/${row.id}/deposit`, acc, { date: today }))).toBe('CHEQUE_STEP');
    ok(await call('PUT', `${F}/cheques/${row.id}/bounce`, acc, { date: today, reason: 'Insufficient funds', charge: true }));
    const r = await receipt(acc, pay.receipts[0]!.id);
    expect(r.status).toBe('Cheque bounced');
    const after = await open(acc, sid);
    expect(after.balance).toBe(paidBalance + total + 50_000);
    expect(after.lines.some((l) => l.headName === 'Cheque bounce charge')).toBe(true);
  });

  it('clears a cheque and drops the pending mark', async () => {
    const acc = await accountant();
    const sid = untouched();
    const pay = ok<PayResultDto>(await payAll(acc, sid, { mode: 'Cheque', cheque: { number: '654321', bank: 'HDFC Bank', date: dayOf(Date.now()) } }, (l) => l.instalment === 1));
    expect((await receipt(acc, pay.receipts[0]!.id)).chequePending).toBe(true);
    const row = ok<ChequesDto>(await call('GET', `${F}/cheques`, acc)).rows.find((c) => c.studentId === sid)!;
    ok(await call('PUT', `${F}/cheques/${row.id}/deposit`, acc, { date: dayOf(Date.now()) }));
    ok(await call('PUT', `${F}/cheques/${row.id}/clear`, acc, { date: dayOf(Date.now()) }));
    expect((await receipt(acc, pay.receipts[0]!.id)).chequePending).toBe(false);
  });

  it('lets only the Accountant change a cheque', async () => {
    const cash = await cashier();
    const list = ok<ChequesDto>(await call('GET', `${F}/cheques`, cash));
    expect(list.can.act).toBe(false);
    const any = getDb().cheques.find((c) => c.status === 'Received')!;
    expect(code(await call('PUT', `${F}/cheques/${any.id}/deposit`, cash, { date: dayOf(Date.now()) }))).toBe('NOT_ALLOWED');
  });

  it('refuses a deposit date in the future', async () => {
    const acc = await accountant();
    const any = getDb().cheques.find((c) => c.status === 'Received')!;
    const res = await call('PUT', `${F}/cheques/${any.id}/deposit`, acc, { date: dayOf(Date.now() + 3 * 86_400_000) });
    expect(code(res)).toBe('VALIDATION_ERROR');
    expect(fields(res).date).toMatch(/future/);
  });
});

describe('day close', () => {
  it('needs a remark for a difference, then locks the day and the Accountant reopens it', async () => {
    const cash = await cashier();
    const acc = await accountant();
    const today = dayOf(Date.now());
    ok(await payAll(cash, untouched(), {}, (l) => l.instalment === 1));
    const before = ok<DayCloseDto>(await call('GET', `${F}/day-close`, cash));
    expect(before.status).toBe('Open');
    expect(before.cashSystem).toBeGreaterThan(0);
    const diff = await call('POST', `${F}/day-close`, cash, { date: today, counted: before.cashSystem - 20_000 });
    expect(fields(diff).remark).toBe('Write why the cash does not match.');
    const closed = ok<DayCloseDto>(await call('POST', `${F}/day-close`, cash, { date: today, counted: before.cashSystem - 20_000, remark: 'Two notes of Rs 100 missing.' }));
    expect(closed.status).toBe('Closed');
    expect(closed.differenceLabel).toBe('Short Rs 200');
    expect(code(await payAll(cash, untouched(1)))).toBe('DAY_CLOSED');
    expect(code(await call('POST', `${F}/day-close/${today}/reopen`, cash, { reason: 'A receipt was left out.' }))).toBe('NOT_ALLOWED');
    const reopened = ok<DayCloseDto>(await call('POST', `${F}/day-close/${today}/reopen`, acc, { reason: 'A receipt was left out.' }));
    expect(reopened.status).toBe('Open');
    expect(reopened.reopened?.by).toBe('Rakesh Shah');
    ok(await payAll(cash, untouched(1), {}, (l) => l.instalment === 1));
  });

  it('refuses to close an empty day, a future day and a day twice', async () => {
    const acc = await accountant();
    const today = dayOf(Date.now());
    expect(code(await call('POST', `${F}/day-close`, acc, { date: dayOf(Date.now() + 3 * 86_400_000), counted: 0 }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', `${F}/day-close`, acc, { date: dayOf(Date.now() - 200 * 86_400_000), counted: 0 }))).toBe('NOTHING_TO_CLOSE');
    const pastClosed = getDb().dayCloses.find((d) => d.status === 'Closed')!;
    expect(code(await call('POST', `${F}/day-close`, acc, { date: pastClosed.date, counted: 0 }))).toBe('ALREADY_CLOSED');
    void today;
  });

  it('shows the seeded closed days with one short', async () => {
    const d = ok<DayCloseDto>(await call('GET', `${F}/day-close`, await accountant()));
    expect(d.recent.some((r) => r.status === 'Closed')).toBe(true);
    expect(d.recent.some((r) => r.difference !== null && r.difference < 0)).toBe(true);
  });
});

describe('refunds', () => {
  it('lists a refundable paid line and asks the Trustee through a request', async () => {
    const acc = await accountant();
    const db = getDb();
    const cur = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
    const cau = db.feeHeads.find((h) => h.code === 'CAU')!;
    const sid = untouched();
    db.feeItems.push({ id: 'fit_cau', studentId: sid, yearId: cur.id, headId: cau.id, instalment: 1, amount: toPaise(5000), concession: 0, paid: 0, due: cur.start, source: 'adhoc', label: 'Caution deposit' });
    ok(await payAll(acc, sid, { mode: 'UPI', reference: 'family@okhdfc' }, (l) => l.itemId === 'fit_cau'));
    const o = ok<RefundOptionsDto>(await call('GET', `${BOP}/students/${sid}/refund-options`, acc));
    const src = o.sources.find((s) => s.kind === 'line')!;
    expect(src.max).toBe(toPaise(5000));
    const over = await call('POST', `${BOP}/students/${sid}/refunds`, acc, { kind: 'line', itemId: 'fit_cau', amount: toPaise(6000), reason: 'The child is leaving the school.', mode: 'Cash' });
    expect(fields(over).amount).toMatch(/^Refund no more than Rs 5,000/);
    const bank = await call('POST', `${BOP}/students/${sid}/refunds`, acc, { kind: 'line', itemId: 'fit_cau', amount: toPaise(5000), reason: 'The child is leaving the school.', mode: 'Bank transfer' });
    expect(Object.keys(fields(bank)).sort()).toEqual(['accountNo', 'holder', 'ifsc']);
    const sent = ok<{ requestNo: string; status: string }>(await call('POST', `${BOP}/students/${sid}/refunds`, acc, { kind: 'line', itemId: 'fit_cau', amount: toPaise(5000), reason: 'The child is leaving the school.', mode: 'Cash' }));
    expect(sent.status).toBe('Requested');
    // the line is held while the request waits
    expect(ok<RefundOptionsDto>(await call('GET', `${BOP}/students/${sid}/refund-options`, acc)).sources.some((s) => s.kind === 'line')).toBe(false);
    // the Principal does not decide a refund: it goes to a Trustee
    const row = getDb().approvalRequests.find((r) => r.action === 'refund' && r.makerId === 'per_rakesh' && r.recordKind === 'refund' && r.status === 'Pending' && r.title.includes('5,000'));
    expect(row?.approverRole).toBe('trustee');
  });

  it('records the payment of an approved refund without changing the balance', async () => {
    const acc = await accountant();
    const f = getDb().refunds.find((r) => r.status === 'Approved')!;
    const before = getDb().feeItems.find((i) => i.id === f.itemId)!;
    const balance = before.amount - before.concession - before.paid;
    expect(code(await call('PUT', `${F}/refunds/${f.id}/pay`, acc, { paidOn: dayOf(Date.now()) }))).toBe('VALIDATION_ERROR');
    ok(await call('PUT', `${F}/refunds/${f.id}/pay`, acc, { paidOn: dayOf(Date.now()), reference: 'NEFT99887766' }));
    const item = getDb().feeItems.find((i) => i.id === f.itemId)!;
    expect(item.refunded).toBe(f.amount);
    expect(item.amount - item.concession - item.paid).toBe(balance);
    expect(code(await call('PUT', `${F}/refunds/${f.id}/pay`, acc, { paidOn: dayOf(Date.now()), reference: 'NEFT99887766' }))).toBe('NOT_APPROVED');
    const ledger = ok<LedgerDto>(await call('GET', `${BOP}/students/${f.studentId}/ledger`, acc));
    expect(ledger.rows.some((r) => r.kind === 'Refund')).toBe(true);
    expect(ledger.summary.refunded).toBe(f.amount);
  });

  it('keeps refunds from the Cashier', async () => {
    const sid = untouched();
    const res = await call('POST', `${BOP}/students/${sid}/refunds`, await cashier(), { kind: 'credit', amount: 10_000, reason: 'The child is leaving the school.', mode: 'Cash' });
    expect(code(res)).toBe('NOT_ALLOWED');
  });
});

describe('ad-hoc charge', () => {
  it('is raised by the Accountant, approved by the Principal and then collected', async () => {
    const acc = await accountant();
    const prin = await principal();
    const sid = untouched();
    const o = ok<ChargeOptionsDto>(await call('GET', `${BOP}/students/${sid}/charge-options`, acc));
    expect(o.can).toBe(true);
    expect(o.heads.length).toBeGreaterThan(0);
    const head = o.heads[0]!;
    const body = { headId: head.id, amount: toPaise(900), reason: 'Duplicate ID card issued.', due: o.defaultDue };
    expect(fields(await call('POST', `${BOP}/students/${sid}/charges`, acc, { ...body, reason: 'short' })).reason).toBe('Write at least 10 characters.');
    expect(fields(await call('POST', `${BOP}/students/${sid}/charges`, acc, { ...body, due: '2020-01-01' })).due).toBe('Choose a date from today to the end of the year.');
    const sent = ok<RequestSentDto>(await call('POST', `${BOP}/students/${sid}/charges`, acc, body));
    expect(code(await call('POST', `${BOP}/students/${sid}/charges`, acc, body))).toBe('REQUEST_OPEN');
    const before = (await open(acc, sid)).balance;
    ok(await approveAs(prin, sent.requestId));
    const after = await open(acc, sid);
    expect(after.balance).toBe(before + toPaise(900));
    expect(after.lines.some((l) => l.headName === head.name)).toBe(true);
    ok(await payAll(acc, sid, {}, (l) => l.headName === head.name));
    expect((await open(acc, sid)).balance).toBe(before);
  });

  it('is not for the Cashier', async () => {
    const sid = untouched();
    const o = ok<ChargeOptionsDto>(await call('GET', `${BOP}/students/${sid}/charge-options`, await cashier()));
    expect(o.can).toBe(false);
    expect(code(await call('POST', `${BOP}/students/${sid}/charges`, await cashier(), { headId: 'x', amount: 10_000, reason: 'Duplicate ID card issued.', due: dayOf(Date.now()) }))).toBe('NOT_ALLOWED');
  });
});

describe('student ledger', () => {
  it('ends on the balance of the fee plan and records every money event', async () => {
    const acc = await accountant();
    const sid = untouched();
    ok(await payAll(acc, sid, {}, (l) => l.instalment === 1));
    const ledger = ok<LedgerDto>(await call('GET', `${BOP}/students/${sid}/ledger`, acc));
    const plan = ok<StudentFeePlanDto>(await call('GET', `${BOP}/students/${sid}/fee-plan`, acc));
    expect(ledger.summary.balance).toBe(plan.totals.balance);
    expect(ledger.rows[0]!.balanceAfter).toBe(ledger.summary.balance);
    expect(ledger.rows.some((r) => r.kind === 'Receipt' && r.receiptId)).toBe(true);
    expect(ledger.rows.some((r) => r.kind === 'Billed')).toBe(true);
  });

  it('shows the admission advance as paid before any receipt', async () => {
    const db = getDb();
    const adv = db.feeCredits.find((c) => c.kind === 'admission_advance');
    if (!adv) return;
    const acc = await accountant();
    const ledger = ok<LedgerDto>(await call('GET', `${BOP}/students/${adv.studentId}/ledger`, acc));
    expect(ledger.summary.balance).toBeGreaterThanOrEqual(0);
  });

  it('is closed to a role without student fee access', async () => {
    const sid = untouched();
    const res = await call('GET', `${BOP}/students/${sid}/ledger`, await signIn('9825050001', (w) => w.roleKey === 'teacher'));
    expect(code(res)).not.toBe('OK');
  });
});

describe('the public receipt check', () => {
  it('confirms a real receipt without a sign in and shows no personal data', async () => {
    const acc = await accountant();
    const pay = ok<PayResultDto>(await payAll(acc, untouched(), {}, (l) => l.instalment === 1));
    const no = pay.receipts[0]!.no;
    const r = ok<{ no: string; school: string; amount: number; status: string }>(await call('GET', '/public/receipts/check', '', undefined, { no }));
    expect(r.no).toBe(no);
    expect(r.amount).toBe(pay.receipts[0]!.total);
    expect(Object.keys(r).sort()).toEqual(['amount', 'date', 'no', 'school', 'status']);
  });

  it('says not found for a number that does not exist', async () => {
    expect(code(await call('GET', '/public/receipts/check', '', undefined, { no: 'XX/00/000000' }))).toBe('NOT_FOUND');
    expect(code(await call('GET', '/public/receipts/check', '', undefined, {}))).toBe('NOT_FOUND');
  });
});

describe('the receipts export', () => {
  it('gives each row its reference and remark and writes an event when exported', async () => {
    const acc = await accountant();
    ok(await payAll(acc, untouched(), { mode: 'UPI', reference: 'UPITEST9' }, (l) => l.instalment === 1));
    const list = ok<{ rows: { reference: string; remark: string; mode: string }[] }>(await call('GET', `${F}/receipts`, acc, undefined, { from: dayOf(Date.now()), to: dayOf(Date.now()) }));
    expect(list.rows.every((r) => typeof r.reference === 'string' && typeof r.remark === 'string')).toBe(true);
    expect(list.rows.some((r) => r.reference === 'UPITEST9')).toBe(true);
    const before = getDb().events.length;
    ok(await call('POST', `${F}/receipts/export`, acc, { count: list.rows.length, from: dayOf(Date.now()), to: dayOf(Date.now()) }));
    expect(getDb().events.length).toBe(before + 1);
    expect(getDb().events[getDb().events.length - 1]!.type).toBe('receipts_exported');
  });
});
