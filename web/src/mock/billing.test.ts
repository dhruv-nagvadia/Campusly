import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { BillingOverviewDto, CatalogDto, PayRequest, PayResultDto, QuoteDto, SchoolBillingDto } from '@/api/dto/billing';
import type { CreateSchoolRequest, SchoolDto } from '@/api/dto/school';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string> } } };

const call = (method: string, url: string, token: string, body?: unknown): Promise<Res> => handleMockRequest({ method, url, body, token });
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
const fields = (res: Res) => ('error' in res ? (res.error.data.fields ?? {}) : {});
const lastOtp = () => /^(\d{6})/.exec(getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '')?.[1] ?? '';

async function signIn(mobile: string, pick: (w: WorkspaceDto) => boolean): Promise<string> {
  const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } }));
  const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
  const ws = auth.session.workspaces.find(pick);
  if (!ws) throw new Error('no matching workspace');
  if (auth.session.activeWorkspaceId !== ws.id) ok(await call('POST', '/auth/session/workspace', auth.token, { workspaceId: ws.id }));
  return auth.token;
}
const trust = (mobile: string) => signIn(mobile, (w) => w.kind === 'trust');
const owner = () => trust('9825020001'); // Harish Patel, Owner of Demo Education Trust
const fullAccess = () => trust('9825020002');
const approver = () => trust('9825020003');
const viewOnly = () => trust('9825020004'); // Demo School Bopal only
const exampleOwner = () => trust('9825080004'); // Jaydeep Bhatt, Owner of Example Group of Schools

const DAY = 86_400_000;
const NEW_SCHOOL: CreateSchoolRequest = {
  name: 'Demo Pre-school Thaltej',
  code: 'dpt',
  city: 'Ahmedabad',
  address: '',
  district: '',
  state: 'Gujarat',
  pin: '',
  phone: '',
  email: '',
  logoName: '',
  ranges: [{ from: 'nursery', to: 'sr_kg', board: 'NONE', medium: 'English' }],
  management: 'private_unaided',
  campus: 'day',
  intake: 'coed',
  udise: '',
  affiliationNo: '',
  schoolCode: '',
  recognitionNo: '',
  recognitionDate: '',
  yearStartMonth: 6,
  billing: { planKey: 'up_to_500', students: 300, addOns: [], startTrial: false },
};

const pay = (over: Partial<PayRequest> = {}): PayRequest => ({ planKey: 'up_to_500', students: 300, addOns: [], method: 'upi', ...over });
const payCall = (token: string, schoolId: string, body: PayRequest) => call('POST', `/billing/schools/${schoolId}/pay`, token, body);
const newSchool = async (token: string, over: Partial<CreateSchoolRequest> = {}) => ok<SchoolDto>(await call('POST', '/schools', token, { ...NEW_SCHOOL, ...over }));
const billingOf = async (token: string, schoolId: string) => ok<SchoolBillingDto>(await call('GET', `/billing/schools/${schoolId}`, token));

beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0);
});

describe('catalogue and quote', () => {
  it('gives the plans, perks and add-ons but never the coupons', async () => {
    const cat = ok<CatalogDto>(await call('GET', '/billing/catalog', await owner()));
    expect(cat.plans.map((p) => [p.key, p.maxStudents, p.price])).toEqual([
      ['up_to_500', 500, 25_000],
      ['up_to_1000', 1000, 45_000],
      ['enterprise', null, null],
    ]);
    expect(cat.plans[1]?.perks).toEqual([{ key: 'message_credits', label: 'Message credits', quantity: 2000 }]);
    expect(cat.settings).toMatchObject({ gstPercent: 18, trialDays: 14, goLiveDays: 90, refundWindowDays: 14, graceDays: 7 });
    expect(JSON.stringify(cat)).not.toContain('WELCOME10');
  });

  it('prices an order with a coupon before GST, and explains a bad code without failing', async () => {
    const t = await owner();
    const q = ok<QuoteDto>(await call('POST', '/billing/quote', t, { planKey: 'up_to_500', students: 300, addOns: [], couponCode: 'welcome10' }));
    expect(q).toMatchObject({ subtotal: 25_000, discount: 2500, taxable: 22_500, gst: 4050, total: 26_550 });
    const bad = ok<QuoteDto>(await call('POST', '/billing/quote', t, { planKey: 'up_to_500', students: 300, addOns: [], couponCode: 'EARLYBIRD' }));
    expect(bad.couponError?.code).toBe('EXPIRED');
    expect(bad.total).toBe(29_500);
  });

  it('refuses a plan that is too small for the students', async () => {
    const res = await call('POST', '/billing/quote', await owner(), { planKey: 'up_to_500', students: 800, addOns: [] });
    expect(code(res)).toBe('SLAB_TOO_SMALL');
  });
});

describe('pay for a new school', () => {
  it('takes the payment, issues a tax invoice and waits for the school to go Live', async () => {
    const t = await owner();
    const s = await newSchool(t);
    const res = ok<PayResultDto>(await payCall(t, s.id, pay()));
    expect(res.invoice).toMatchObject({ kind: 'first', subtotal: 25_000, gst: 4500, total: 29_500, status: 'paid', schoolName: 'Demo Pre-school Thaltej', trustName: 'Demo Education Trust', trustGstin: '24ABCTE1234F1Z5' });
    expect(res.invoice.number).toMatch(/^CMP\/2026-27\/\d{4}$/);
    expect(res.billing).toMatchObject({ state: 'paid_waiting', startsOn: null, endsOn: null });
    expect(res.billing.goLiveBy).toBeTruthy();
    expect(res.billing.cancelUntil).toBeTruthy();
  });

  it('numbers invoices one after another', async () => {
    const t = await owner();
    const a = ok<PayResultDto>(await payCall(t, (await newSchool(t)).id, pay()));
    const b = ok<PayResultDto>(await payCall(t, (await newSchool(t, { code: 'dpu', name: 'Demo Pre-school Two' })).id, pay()));
    const seq = (n: string) => Number(n.split('/')[2]);
    expect(seq(b.invoice.number)).toBe(seq(a.invoice.number) + 1);
  });

  it('lets only an Owner pay', async () => {
    const s = await newSchool(await fullAccess());
    expect(code(await payCall(await fullAccess(), s.id, pay()))).toBe('OWNER_ONLY');
    expect(code(await payCall(await approver(), s.id, pay()))).toBe('READ_ONLY');
    expect(code(await payCall(await owner(), s.id, pay()))).toBe('OK');
  });

  it('keeps the school unpaid when the payment fails, and charges nothing', async () => {
    const t = await owner();
    const s = await newSchool(t);
    const res = await payCall(t, s.id, pay({ demoOutcome: 'failed' }));
    expect(code(res)).toBe('PAYMENT_FAILED');
    expect((await billingOf(t, s.id)).state).toBe('awaiting_payment');
    expect(getDb().invoices.some((i) => i.schoolId === s.id)).toBe(false);
    expect(code(await payCall(t, s.id, pay()))).toBe('OK');
  });

  it('refuses paying twice and paying a school that is still inside its paid year', async () => {
    const t = await owner();
    const s = await newSchool(t);
    ok(await payCall(t, s.id, pay()));
    expect(code(await payCall(t, s.id, pay()))).toBe('NOTHING_TO_PAY');
    expect(code(await payCall(t, 'sch_bop', pay({ planKey: 'up_to_1000', students: 538 })))).toBe('NOTHING_TO_PAY');
  });

  it('checks the plan against the students again when paying', async () => {
    const t = await owner();
    const s = await newSchool(t);
    expect(code(await payCall(t, s.id, pay({ students: 700 })))).toBe('SLAB_TOO_SMALL');
    expect(code(await payCall(t, s.id, pay({ planKey: 'up_to_1000', students: 700 })))).toBe('OK');
  });
});

describe('coupons on payment', () => {
  it('shows the discount on the invoice and counts the use', async () => {
    const t = await owner();
    const s = await newSchool(t);
    const res = ok<PayResultDto>(await payCall(t, s.id, pay({ couponCode: 'WELCOME10' })));
    expect(res.invoice).toMatchObject({ discount: 2500, total: 26_550, couponCode: 'WELCOME10' });
    expect(res.invoice.lines.find((l) => l.amount < 0)?.label).toBe('Coupon WELCOME10');
  });

  it('lets a Trust use a one-time coupon once', async () => {
    const t = await owner();
    ok(await payCall(t, (await newSchool(t)).id, pay({ couponCode: 'WELCOME10' })));
    const second = await newSchool(t, { code: 'dpu', name: 'Demo Pre-school Two' });
    const res = await payCall(t, second.id, pay({ couponCode: 'WELCOME10' }));
    expect(code(res)).toBe('COUPON_INVALID');
    expect(fields(res).couponCode).toBe('Your Trust has already used this code.');
  });

  it('refuses an expired code and an unknown code', async () => {
    const t = await owner();
    const s = await newSchool(t);
    expect(code(await payCall(t, s.id, pay({ couponCode: 'EARLYBIRD' })))).toBe('COUPON_INVALID');
    expect(fields(await payCall(t, s.id, pay({ couponCode: 'NOPE' }))).couponCode).toBe('This code is not valid.');
  });

  it('adds free days to the paid year', async () => {
    const t = await owner();
    const s = await newSchool(t);
    const res = ok<PayResultDto>(await payCall(t, s.id, pay({ couponCode: 'EXTRA60' })));
    expect(res.invoice.discount).toBe(0);
    expect(getDb().subscriptions.find((x) => x.schoolId === s.id)?.bonusDays).toBe(60);
  });
});

describe('the year starts when the school goes Live', () => {
  async function readyToGoLive(t: string) {
    const s = await newSchool(t, { udise: '24010100555' });
    const db = getDb();
    const rec = db.schools.find((x) => x.id === s.id);
    if (rec) rec.demoReady = true;
    ok(await call('POST', `/schools/${s.id}/principal`, t, { mode: 'existing', staffId: 'BOP-0012', name: '', mobile: '', effectiveDate: new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10) }));
    return s;
  }

  it('will not go Live before it is paid', async () => {
    const t = await owner();
    const s = await readyToGoLive(t);
    const res = await call('POST', `/schools/${s.id}/go-live`, t);
    expect(code(res)).toBe('NOT_READY');
    expect('error' in res && res.error.data.message).toBe('An Owner must pay for this school from Subscription and billing');
  });

  it('starts the 12 months on the Live day, not on the payment day', async () => {
    const t = await owner();
    const s = await readyToGoLive(t);
    ok(await payCall(t, s.id, pay()));
    // Paid 40 days ago: the year must not have started yet.
    const sub = getDb().subscriptions.find((x) => x.schoolId === s.id);
    if (sub) sub.paidAt = Date.now() - 40 * DAY;
    expect((await billingOf(t, s.id)).startsOn).toBeNull();
    const live = ok<SchoolDto>(await call('POST', `/schools/${s.id}/go-live`, t));
    expect(live.billing.state).toBe('active');
    const starts = new Date(live.billing.startsOn ?? '').getTime();
    expect(Math.abs(starts - Date.now())).toBeLessThan(60_000);
    const ends = new Date(live.billing.endsOn ?? '');
    expect(ends.getUTCFullYear() - new Date(starts).getUTCFullYear()).toBe(1);
  });

  it('starts the year by itself after the go-Live window, with no refund', async () => {
    const t = await owner();
    const s = await newSchool(t);
    ok(await payCall(t, s.id, pay()));
    const sub = getDb().subscriptions.find((x) => x.schoolId === s.id);
    if (sub) sub.paidAt = Date.now() - 95 * DAY;
    const b = await billingOf(t, s.id);
    expect(b.state).toBe('active');
    expect(new Date(b.startsOn ?? '').getTime()).toBeCloseTo((sub?.paidAt ?? 0) + 90 * DAY, -3);
    expect(code(await call('POST', `/billing/schools/${s.id}/cancel`, t))).toBe('NOT_CANCELLABLE');
  });
});

describe('cancel with a full refund', () => {
  it('refunds inside the window, issues a credit note and archives the school', async () => {
    const t = await owner();
    const s = await newSchool(t);
    const paid = ok<PayResultDto>(await payCall(t, s.id, pay()));
    const after = ok<SchoolBillingDto>(await call('POST', `/billing/schools/${s.id}/cancel`, t));
    expect(after).toMatchObject({ state: 'archived', paidAt: null });
    const overview = ok<BillingOverviewDto>(await call('GET', '/billing', t));
    const invoice = overview.invoices.find((i) => i.id === paid.invoice.id);
    expect(invoice).toMatchObject({ status: 'refunded' });
    expect(invoice?.creditNote).toMatch(/^CN\/2026-27\/\d{4}$/);
    // Restoring is free; the school waits for payment again.
    ok(await call('POST', `/schools/${s.id}/restore`, t));
    expect((await billingOf(t, s.id)).state).toBe('awaiting_payment');
  });

  it('refuses after the window', async () => {
    const t = await owner();
    const s = await newSchool(t);
    ok(await payCall(t, s.id, pay()));
    const sub = getDb().subscriptions.find((x) => x.schoolId === s.id);
    if (sub) sub.paidAt = Date.now() - 15 * DAY;
    expect(code(await call('POST', `/billing/schools/${s.id}/cancel`, t))).toBe('REFUND_WINDOW_OVER');
  });

  it('refuses for a school that is already Live and for non-owners', async () => {
    expect(code(await call('POST', '/billing/schools/sch_bop/cancel', await owner()))).toBe('NOT_CANCELLABLE');
    expect(code(await call('POST', '/billing/schools/sch_dst/cancel', await fullAccess()))).toBe('OWNER_ONLY');
  });
});

describe('renewal', () => {
  it('opens in the last 30 days and adds a year to the end date', async () => {
    const t = await owner();
    const before = await billingOf(t, 'sch_sat');
    expect(before).toMatchObject({ state: 'expiring', pay: { kind: 'renewal', label: 'Renew now' } });
    const res = ok<PayResultDto>(await payCall(t, 'sch_sat', pay({ planKey: 'up_to_500', students: 312 })));
    expect(res.invoice.kind).toBe('renewal');
    expect(res.billing.state).toBe('active');
    const gain = new Date(res.billing.endsOn ?? '').getTime() - new Date(before.endsOn ?? '').getTime();
    expect(gain).toBeGreaterThan(364 * DAY);
    expect(gain).toBeLessThan(367 * DAY);
  });

  it('refuses a coupon meant for the first payment only', async () => {
    const res = await payCall(await owner(), 'sch_sat', pay({ couponCode: 'WELCOME10', planKey: 'up_to_500', students: 312 }));
    expect(fields(res).couponCode).toBe('This code works on the first payment of a school only.');
    expect(code(await payCall(await owner(), 'sch_sat', pay({ couponCode: 'SAVE2000', planKey: 'up_to_500', students: 312 })))).toBe('OK');
  });

  it('can move to a bigger slab at renewal and shows when a school is over its slab', async () => {
    const t = await owner();
    const sat = getDb().schools.find((x) => x.id === 'sch_sat');
    if (sat) sat.counts = { ...sat.counts, students: 520 };
    expect((await billingOf(t, 'sch_sat')).slab).toEqual({ maxStudents: 500, studentsNow: 520, over: 'tolerated' });
    if (sat) sat.counts = { ...sat.counts, students: 600 };
    expect((await billingOf(t, 'sch_sat')).slab.over).toBe('upgrade');
    const res = ok<PayResultDto>(await payCall(t, 'sch_sat', pay({ planKey: 'up_to_1000', students: 600 })));
    expect(res.invoice.subtotal).toBe(45_000);
    expect(res.billing.planKey).toBe('up_to_1000');
  });

  it('gives 7 read-only days after the year, then blocks the school but not the Trust', async () => {
    const t = await owner();
    const sub = getDb().subscriptions.find((x) => x.schoolId === 'sch_sat');
    if (sub) sub.startsAt = Date.now() - (365 + 3) * DAY;
    expect((await billingOf(t, 'sch_sat')).state).toBe('grace');
    const sat = ok<SchoolDto>(await call('GET', '/schools/sch_sat', t));
    expect(code(await call('PATCH', '/schools/sch_sat', t, { ...sat, phone: '07940000001' }))).toBe('PAYMENT_NEEDED');
    expect(sat.can).toMatchObject({ edit: 'none', pay: true });

    if (sub) sub.startsAt = Date.now() - (365 + 9) * DAY;
    expect((await billingOf(t, 'sch_sat')).state).toBe('blocked');
  });

  it('starts a fresh year when the renewal comes after the grace days', async () => {
    const t = await owner();
    const sub = getDb().subscriptions.find((x) => x.schoolId === 'sch_sat');
    if (sub) sub.startsAt = Date.now() - 500 * DAY;
    const res = ok<PayResultDto>(await payCall(t, 'sch_sat', pay({ planKey: 'up_to_500', students: 312 })));
    expect(Math.abs(new Date(res.billing.startsOn ?? '').getTime() - Date.now())).toBeLessThan(60_000);
    expect(res.billing.state).toBe('active');
  });
});

describe('free trial and blocked schools', () => {
  it('lets an Owner pay a school whose trial ended and clears the block', async () => {
    const t = await exampleOwner();
    const before = await billingOf(t, 'sch_egs');
    expect(before).toMatchObject({ state: 'blocked', trial: true, pay: { kind: 'first', label: 'Pay now' } });
    const res = ok<PayResultDto>(await payCall(t, 'sch_egs', pay({ planKey: 'up_to_1000', students: 600 })));
    expect(res.billing.state).toBe('active');
    const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile: '9825080005' } }));
    const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
    expect(auth.session.workspaces[0]?.billingBlock).toBeUndefined();
  });

  it('keeps the trial and starts the paid year when it ends, when paid early', async () => {
    const db = getDb();
    const org = db.orgs.find((o) => o.id === 'org_demo');
    if (org) org.trialAvailable = true;
    const t = await owner();
    const s = await newSchool(t, { udise: '24010100555', billing: { ...NEW_SCHOOL.billing, startTrial: true } });
    const rec = db.schools.find((x) => x.id === s.id);
    if (rec) rec.demoReady = true;
    ok(await call('POST', `/schools/${s.id}/principal`, t, { mode: 'existing', staffId: 'BOP-0012', name: '', mobile: '', effectiveDate: new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10) }));
    const live = ok<SchoolDto>(await call('POST', `/schools/${s.id}/go-live`, t));
    expect(live.billing).toMatchObject({ state: 'trial', daysLeft: 14 });
    const paid = ok<PayResultDto>(await payCall(t, s.id, pay()));
    expect(paid.billing.state).toBe('trial');
    expect(new Date(paid.billing.startsOn ?? '').getTime()).toBe(new Date(live.billing.trialEndsOn ?? '').getTime());
  });
});

describe('Enterprise', () => {
  it('takes a request, then lets the Owner pay once the platform has set the price', async () => {
    const t = await owner();
    const req = { schoolName: 'Demo Mega Campus', students: 2400, contactName: 'Harish Patel', mobile: '9825020001', note: 'Three campuses on one plan' };
    expect(code(await call('POST', '/billing/enterprise-requests', t, req))).toBe('OK');
    expect(getDb().enterpriseRequests).toHaveLength(1);

    const s = await newSchool(t, { billing: { planKey: 'enterprise', students: 2400, addOns: [], startTrial: false } });
    const order = pay({ planKey: 'enterprise', students: 2400 });
    expect(code(await payCall(t, s.id, order))).toBe('NOTHING_TO_PAY');
    const sub = getDb().subscriptions.find((x) => x.schoolId === s.id);
    if (sub) sub.quotedPrice = 90_000;
    expect((await billingOf(t, s.id)).pay?.kind).toBe('first');
    expect(ok<PayResultDto>(await payCall(t, s.id, order)).invoice).toMatchObject({ subtotal: 90_000, gst: 16_200, total: 106_200 });
  });
});

describe('the Billing page', () => {
  it('lists the schools, what needs paying and the invoices', async () => {
    const o = ok<BillingOverviewDto>(await call('GET', '/billing', await owner()));
    expect(o.schools.map((s) => [s.schoolCode, s.state])).toEqual([
      ['BOP', 'active'],
      ['SAT', 'expiring'],
      ['DST', 'paid_waiting'],
    ]);
    expect(o).toMatchObject({ needAttention: 1, canPay: true, trialAvailable: false, trialDays: 14 });
    expect(o.invoices).toHaveLength(3);
    expect(o.invoices[0]?.total).toBeGreaterThan(0);
  });

  it('shows a limited trustee only the schools they may see, without pay rights', async () => {
    const o = ok<BillingOverviewDto>(await call('GET', '/billing', await viewOnly()));
    expect(o.schools.map((s) => s.schoolCode)).toEqual(['BOP']);
    expect(o.canPay).toBe(false);
    expect(o.invoices.every((i) => i.schoolId === 'sch_bop')).toBe(true);
  });

  it('is for Trust workspaces only', async () => {
    const principal = await signIn('9825030001', (w) => w.roleKey === 'principal');
    expect(code(await call('GET', '/billing', principal))).toBe('NOT_TRUSTEE');
  });
});
