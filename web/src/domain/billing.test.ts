import { describe, expect, it } from 'vitest';
import type { CatalogDto, CouponDto } from '@/api/dto/billing';
import {
  addMonths,
  billingState,
  couponProblem,
  DAY_MS,
  financialYear,
  goLiveDeadline,
  pickSlab,
  quote,
  refundDeadline,
  restoreNeedsPayment,
  slabFit,
  yearEnd,
  yearStart,
  type SubscriptionFacts,
} from './billing';

const catalog: CatalogDto = {
  settings: {
    gstPercent: 18,
    trialDays: 14,
    termMonths: 12,
    goLiveDays: 90,
    goLiveReminderDays: [60, 80],
    goLiveExtensionDays: 30,
    refundWindowDays: 14,
    renewalReminderDays: [30, 7, 1],
    graceDays: 7,
    slabTolerancePercent: 10,
    maxArchivedMonths: 12,
  },
  plans: [
    { key: 's500', name: 'Up to 500 students', maxStudents: 500, price: 25_000, perks: [] },
    { key: 's1000', name: 'Up to 1,000 students', maxStudents: 1000, price: 45_000, perks: [{ key: 'msg', label: 'Message credits', quantity: 2000 }] },
    { key: 'ent', name: 'Enterprise', maxStudents: null, price: null, perks: [] },
  ],
  addOns: [
    { key: 'packs', name: 'Message credits pack', description: '', price: 3500, unit: 'per_pack', oneTime: false, unitLabel: 'per pack', scope: 'school' },
    { key: 'bus', name: 'Live bus tracking', description: '', price: 400, unit: 'per_bus_month', oneTime: false, unitLabel: 'per bus per month', scope: 'school' },
    { key: 'white', name: 'White-label app', description: '', price: 30_000, unit: 'per_year', oneTime: false, unitLabel: 'per year', scope: 'trust' },
  ],
};

const NOW = Date.UTC(2026, 9, 17, 6, 0, 0); // 17 Oct 2026, 11:30 IST
const coupon = (c: Partial<CouponDto>): CouponDto => ({
  code: 'TEST',
  description: 'Test coupon',
  type: 'percent',
  value: 10,
  validFrom: '2026-01-01',
  validUntil: '2026-12-31',
  maxUses: null,
  maxUsesPerTrust: 1,
  appliesTo: { kind: 'any' },
  renewals: false,
  active: true,
  ...c,
});
const none = { total: 0, byTrust: 0 };
const price = (order: Partial<Parameters<typeof quote>[0]['order']> & { planKey: string }, coupons: CouponDto[] = [], extra: Partial<Parameters<typeof quote>[0]> = {}) =>
  quote({ catalog, coupons, order: { students: 300, addOns: [], ...order }, quotedPrice: null, first: true, now: NOW, usesOf: () => none, ...extra });

describe('slabs', () => {
  it('picks the smallest slab that holds the students', () => {
    expect(pickSlab(catalog.plans, 1)?.key).toBe('s500');
    expect(pickSlab(catalog.plans, 500)?.key).toBe('s500');
  });

  it('puts 501 students in the 1,000 slab', () => {
    expect(pickSlab(catalog.plans, 501)?.key).toBe('s1000');
    expect(pickSlab(catalog.plans, 1000)?.key).toBe('s1000');
  });

  it('sends more than 1,000 students to Enterprise', () => {
    expect(pickSlab(catalog.plans, 1001)?.key).toBe('ent');
  });

  it('does not depend on the order the plans are listed in', () => {
    expect(pickSlab([...catalog.plans].reverse(), 700)?.key).toBe('s1000');
  });

  it('allows up to 10 percent over, then asks for an upgrade', () => {
    expect(slabFit(500, 500, 10)).toBe('none');
    expect(slabFit(500, 550, 10)).toBe('tolerated');
    expect(slabFit(500, 551, 10)).toBe('upgrade');
    expect(slabFit(null, 5000, 10)).toBe('none');
  });
});

describe('quote', () => {
  it('prices a slab with GST on top', () => {
    const q = price({ planKey: 's500' });
    expect(q.subtotal).toBe(25_000);
    expect(q.gst).toBe(4500);
    expect(q.total).toBe(29_500);
  });

  it('lists plan perks as free lines', () => {
    const q = price({ planKey: 's1000' });
    expect(q.perks).toEqual([{ key: 'msg', label: 'Message credits', quantity: 2000 }]);
    expect(q.lines.find((l) => l.kind === 'perk')).toMatchObject({ amount: 0, label: 'Message credits: 2,000 included' });
    expect(q.total).toBe(53_100);
  });

  it('charges a per bus add-on for the whole term', () => {
    const q = price({ planKey: 's500', addOns: [{ key: 'bus', quantity: 5 }] });
    expect(q.lines.find((l) => l.key === 'bus')?.amount).toBe(24_000);
    expect(q.subtotal).toBe(49_000);
  });

  it('ignores add-ons bought per Trust and unknown add-ons', () => {
    const q = price({ planKey: 's500', addOns: [{ key: 'white', quantity: 1 }, { key: 'nope', quantity: 1 }] });
    expect(q.subtotal).toBe(25_000);
  });

  it('needs a quote for Enterprise until a price is agreed', () => {
    expect(price({ planKey: 'ent', students: 2500 }).needsQuote).toBe(true);
    const quoted = price({ planKey: 'ent', students: 2500 }, [], { quotedPrice: 90_000 });
    expect(quoted.needsQuote).toBe(false);
    expect(quoted.total).toBe(106_200);
  });
});

describe('coupons', () => {
  it('takes a percent off before GST and shows it as its own line', () => {
    const q = price({ planKey: 's500', couponCode: 'test' }, [coupon({ value: 20 })]);
    expect(q.discount).toBe(5000);
    expect(q.taxable).toBe(20_000);
    expect(q.gst).toBe(3600);
    expect(q.lines.find((l) => l.kind === 'discount')).toMatchObject({ amount: -5000, label: 'Coupon TEST' });
    expect(q.coupon?.code).toBe('TEST');
  });

  it('takes a flat amount off but never below zero', () => {
    expect(price({ planKey: 's500', couponCode: 'TEST' }, [coupon({ type: 'flat', value: 3000 })]).discount).toBe(3000);
    expect(price({ planKey: 's500', couponCode: 'TEST' }, [coupon({ type: 'flat', value: 99_999 })]).total).toBe(0);
  });

  it('adds free days instead of a discount', () => {
    const q = price({ planKey: 's500', couponCode: 'TEST' }, [coupon({ type: 'free_days', value: 60 })]);
    expect(q.extraDays).toBe(60);
    expect(q.discount).toBe(0);
    expect(q.total).toBe(29_500);
  });

  it('discounts only the add-on a coupon is for', () => {
    const q = price({ planKey: 's500', addOns: [{ key: 'packs', quantity: 2 }], couponCode: 'TEST' }, [coupon({ appliesTo: { kind: 'add_on', keys: ['packs'] }, value: 50 })]);
    expect(q.discount).toBe(3500);
  });

  it('gives the reason when a coupon cannot be used', () => {
    const order = { planKey: 's500', addOns: [] };
    const ctx = { now: NOW, first: true, uses: none };
    expect(couponProblem(undefined, order, ctx)?.code).toBe('NOT_FOUND');
    expect(couponProblem(coupon({ active: false }), order, ctx)?.code).toBe('INACTIVE');
    expect(couponProblem(coupon({ validFrom: '2026-12-01' }), order, ctx)?.code).toBe('NOT_STARTED');
    expect(couponProblem(coupon({ validUntil: '2026-10-16' }), order, ctx)?.code).toBe('EXPIRED');
    expect(couponProblem(coupon({ maxUses: 5 }), order, { ...ctx, uses: { total: 5, byTrust: 0 } })?.code).toBe('USED_UP');
    expect(couponProblem(coupon({}), order, { ...ctx, uses: { total: 1, byTrust: 1 } })?.code).toBe('USED_BY_TRUST');
    expect(couponProblem(coupon({}), order, { ...ctx, first: false })?.code).toBe('FIRST_PAYMENT_ONLY');
    expect(couponProblem(coupon({ appliesTo: { kind: 'plan', keys: ['s1000'] } }), order, ctx)?.code).toBe('NOT_APPLICABLE');
    expect(couponProblem(coupon({}), order, ctx)).toBeNull();
  });

  it('works on renewals when the coupon allows it', () => {
    expect(couponProblem(coupon({ renewals: true }), { planKey: 's500', addOns: [] }, { now: NOW, first: false, uses: none })).toBeNull();
  });

  it('keeps the price and reports the problem for a bad code', () => {
    const q = price({ planKey: 's500', couponCode: 'NOPE' }, [coupon({})]);
    expect(q.couponError?.code).toBe('NOT_FOUND');
    expect(q.discount).toBe(0);
    expect(q.total).toBe(29_500);
  });

  it('counts the last valid day as valid', () => {
    expect(couponProblem(coupon({ validUntil: '2026-10-17' }), { planKey: 's500', addOns: [] }, { now: NOW, first: true, uses: none })).toBeNull();
  });
});

describe('subscription state', () => {
  const s = catalog.settings;
  const base: SubscriptionFacts = {
    status: 'paid',
    trial: false,
    paidAt: NOW - 10 * DAY_MS,
    startsAt: null,
    termsPaid: 1,
    bonusDays: 0,
    trialEndsAt: null,
    goLiveExtraDays: 0,
    schoolStatus: 'setting_up',
  };
  const state = (f: Partial<SubscriptionFacts>, at = NOW) => billingState({ ...base, ...f }, s, at);

  it('waits for payment, and for a quote', () => {
    expect(state({ status: 'awaiting_payment', paidAt: null })).toBe('awaiting_payment');
    expect(state({ status: 'awaiting_quote', paidAt: null })).toBe('awaiting_quote');
  });

  it('is paid and waiting until the school goes Live', () => {
    expect(state({})).toBe('paid_waiting');
    expect(yearStart(base, s, NOW)).toBeNull();
  });

  it('starts the year by itself after the go-Live window, without a refund', () => {
    const deadline = goLiveDeadline(base, s) ?? 0;
    expect(deadline - base.paidAt!).toBe(90 * DAY_MS);
    expect(state({}, deadline - 1)).toBe('paid_waiting');
    expect(yearStart(base, s, deadline + DAY_MS)).toBe(deadline);
    expect(state({}, deadline + DAY_MS)).toBe('active');
  });

  it('lets support extend the window once', () => {
    const extended = { ...base, goLiveExtraDays: 30 };
    expect(goLiveDeadline(extended, s)! - base.paidAt!).toBe(120 * DAY_MS);
  });

  it('is active for a year from Live, expiring in the last 30 days', () => {
    const live: Partial<SubscriptionFacts> = { schoolStatus: 'live', startsAt: NOW - 100 * DAY_MS };
    expect(state(live)).toBe('active');
    const end = yearEnd({ ...base, ...live }, s, NOW)!;
    expect(end).toBe(addMonths(NOW - 100 * DAY_MS, 12));
    expect(state(live, end - 31 * DAY_MS)).toBe('active');
    expect(state(live, end - 29 * DAY_MS)).toBe('expiring');
  });

  it('gives 7 read-only days after the year, then blocks', () => {
    const live: Partial<SubscriptionFacts> = { schoolStatus: 'live', startsAt: NOW - 400 * DAY_MS };
    const end = yearEnd({ ...base, ...live }, s, NOW)!;
    expect(state(live, end + 3 * DAY_MS)).toBe('grace');
    expect(state(live, end + 8 * DAY_MS)).toBe('blocked');
  });

  it('adds coupon days and extra paid years to the end', () => {
    const f: SubscriptionFacts = { ...base, schoolStatus: 'live', startsAt: NOW, bonusDays: 60, termsPaid: 2 };
    expect(yearEnd(f, s, NOW)).toBe(addMonths(NOW, 24) + 60 * DAY_MS);
  });

  it('runs the free trial from Live, then grace, then blocked', () => {
    const t = { status: 'awaiting_payment' as const, trial: true, paidAt: null };
    expect(state({ ...t, schoolStatus: 'setting_up' })).toBe('trial');
    const live = { ...t, schoolStatus: 'live' as const, trialEndsAt: NOW + 5 * DAY_MS };
    expect(state(live)).toBe('trial');
    expect(state(live, NOW + 8 * DAY_MS)).toBe('grace');
    expect(state(live, NOW + 13 * DAY_MS)).toBe('blocked');
  });

  it('keeps showing the trial when it was paid early', () => {
    const f: Partial<SubscriptionFacts> = { trial: true, schoolStatus: 'live', paidAt: NOW, trialEndsAt: NOW + 5 * DAY_MS, startsAt: NOW + 5 * DAY_MS };
    expect(state(f)).toBe('trial');
    expect(state(f, NOW + 6 * DAY_MS)).toBe('active');
  });

  it('shows archived whatever else is true', () => {
    expect(state({ schoolStatus: 'archived' })).toBe('archived');
  });

  it('needs a new payment to restore only after the paid period', () => {
    const live: SubscriptionFacts = { ...base, schoolStatus: 'archived', startsAt: NOW - 100 * DAY_MS };
    expect(restoreNeedsPayment(live, s, NOW)).toBe(false);
    expect(restoreNeedsPayment({ ...live, startsAt: NOW - 400 * DAY_MS }, s, NOW)).toBe(true);
    expect(restoreNeedsPayment({ ...live, status: 'awaiting_payment' }, s, NOW)).toBe(false);
  });

  it('allows a full refund only before Live and inside the window', () => {
    expect(refundDeadline(base, s, NOW)).toBe(base.paidAt! + 14 * DAY_MS);
    expect(refundDeadline({ ...base, schoolStatus: 'live' }, s, NOW)).toBeNull();
    expect(refundDeadline({ ...base, status: 'awaiting_payment', paidAt: null }, s, NOW)).toBeNull();
  });
});

describe('dates', () => {
  it('moves a month end to the end of a shorter month', () => {
    expect(new Date(addMonths(Date.UTC(2026, 0, 31), 1)).toISOString().slice(0, 10)).toBe('2026-02-28');
    expect(new Date(addMonths(Date.UTC(2026, 9, 17), 12)).toISOString().slice(0, 10)).toBe('2027-10-17');
  });

  it('names the Indian financial year', () => {
    expect(financialYear(Date.UTC(2026, 9, 17))).toBe('2026-27');
    expect(financialYear(Date.UTC(2027, 1, 10))).toBe('2026-27');
    expect(financialYear(Date.UTC(2027, 3, 2))).toBe('2027-28');
  });
});
