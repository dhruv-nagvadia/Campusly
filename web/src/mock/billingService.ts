import type { CatalogDto, CouponDto, OrderDto, QuoteDto, SchoolBillingDto } from '@/api/dto/billing';
import {
  addMonths,
  billingState,
  DAY_MS,
  daysUntil,
  goLiveDeadline,
  pickSlab,
  quote,
  refundDeadline,
  restoreNeedsPayment,
  slabFit,
  yearEnd,
  yearStart,
  type SubscriptionFacts,
} from '@/domain/billing';
import { id } from '@/lib/ids';
import type { MockDb, OrgRecord, SchoolRecord, SubscriptionRecord } from './db';

/**
 * Billing helpers shared by the billing, schools, trust and session handlers of the simulated backend.
 * They read the catalogue from the database; no price or limit is written here.
 */

const iso = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString());

export const catalogOf = (db: MockDb): CatalogDto => ({ settings: db.catalog.settings, plans: db.catalog.plans, addOns: db.catalog.addOns });

/** The subscription of a school. A school that has none (created by an old build) gets an unpaid one. */
export function subscriptionOf(db: MockDb, school: SchoolRecord): SubscriptionRecord {
  let sub = db.subscriptions.find((s) => s.schoolId === school.id);
  if (!sub) {
    const plan = pickSlab(db.catalog.plans, school.counts.students || 1);
    sub = {
      id: id('sub'),
      orgId: school.orgId,
      schoolId: school.id,
      planKey: plan?.key ?? db.catalog.plans[0]?.key ?? '',
      students: school.counts.students || 1,
      addOns: [],
      quotedPrice: null,
      status: 'awaiting_payment',
      trial: false,
      paidAt: null,
      startsAt: null,
      termsPaid: 1,
      bonusDays: 0,
      trialEndsAt: null,
      goLiveExtraDays: 0,
    };
    db.subscriptions.push(sub);
  }
  return sub;
}

export const factsOf = (sub: SubscriptionRecord, school: SchoolRecord): SubscriptionFacts => ({ ...sub, schoolStatus: school.status });

export function stateOf(db: MockDb, school: SchoolRecord, now: number) {
  return billingState(factsOf(subscriptionOf(db, school), school), db.catalog.settings, now);
}

/** When the school became blocked (end of the paid year or trial plus the grace days), or undefined when it is not blocked. */
export function blockedSince(db: MockDb, school: SchoolRecord, now: number): number | undefined {
  const sub = subscriptionOf(db, school);
  const facts = factsOf(sub, school);
  const { settings } = db.catalog;
  if (billingState(facts, settings, now) !== 'blocked') return undefined;
  const ended = sub.status === 'paid' ? yearEnd(facts, settings, now) : sub.trialEndsAt;
  return (ended ?? now) + settings.graceDays * DAY_MS;
}

/** Uses of a coupon code, counted from paid invoices. */
export function couponUsesOf(db: MockDb, orgId: string): (code: string) => { total: number; byTrust: number } {
  return (code) => {
    const used = db.invoices.filter((i) => i.status === 'paid' && i.couponCode?.toUpperCase() === code.toUpperCase());
    return { total: used.length, byTrust: used.filter((i) => i.orgId === orgId).length };
  };
}

export function priceOrder(db: MockDb, org: OrgRecord, order: OrderDto, opts: { first: boolean; quotedPrice: number | null; now: number }): QuoteDto {
  return quote({
    catalog: catalogOf(db),
    coupons: db.catalog.coupons as CouponDto[],
    order,
    quotedPrice: opts.quotedPrice,
    first: opts.first,
    now: opts.now,
    usesOf: couponUsesOf(db, org.id),
  });
}

/** The billing state of one school as the screens show it. */
export function schoolBilling(db: MockDb, school: SchoolRecord, now: number): SchoolBillingDto {
  const sub = subscriptionOf(db, school);
  const facts = factsOf(sub, school);
  const { settings } = db.catalog;
  const state = billingState(facts, settings, now);
  const plan = db.catalog.plans.find((p) => p.key === sub.planKey);
  const start = yearStart(facts, settings, now);
  const end = yearEnd(facts, settings, now);
  const grace = settings.graceDays * DAY_MS;
  const needsPayment = restoreNeedsPayment(facts, settings, now);

  let pay: SchoolBillingDto['pay'] = null;
  if (state === 'archived') {
    if (needsPayment) pay = { kind: 'restore', label: 'Pay and restore' };
  } else if (sub.status === 'awaiting_payment' || (sub.status === 'awaiting_quote' && sub.quotedPrice !== null)) {
    pay = { kind: 'first', label: 'Pay now' };
  } else if (sub.status === 'paid' && (state === 'expiring' || state === 'grace' || state === 'blocked')) {
    pay = { kind: 'renewal', label: 'Renew now' };
  }

  const ended = sub.status === 'paid' ? end : sub.trialEndsAt;
  const onTrial = sub.trialEndsAt !== null && (state === 'trial' || sub.status === 'awaiting_payment');
  const daysLeft = onTrial ? daysUntil(sub.trialEndsAt ?? now, now) : end !== null ? daysUntil(end, now) : null;
  const refundBy = refundDeadline(facts, settings, now);
  const deadline = goLiveDeadline(facts, settings);

  return {
    schoolId: school.id,
    schoolName: school.name,
    schoolCode: school.code,
    schoolStatus: school.status,
    state,
    planKey: sub.planKey,
    planName: plan?.name ?? null,
    students: sub.students,
    addOns: sub.addOns.map((a) => ({ key: a.key, name: db.catalog.addOns.find((x) => x.key === a.key)?.name ?? a.key, quantity: a.quantity })),
    paidAt: iso(sub.paidAt),
    startsOn: iso(start),
    endsOn: iso(end),
    trialEndsOn: iso(sub.trialEndsAt),
    goLiveBy: state === 'paid_waiting' ? iso(deadline) : null,
    graceEndsOn: state === 'grace' && ended !== null ? iso(ended + grace) : null,
    daysLeft,
    cancelUntil: iso(refundBy),
    trial: sub.trial,
    slab: { maxStudents: plan?.maxStudents ?? null, studentsNow: school.counts.students, over: slabFit(plan?.maxStudents ?? null, school.counts.students, settings.slabTolerancePercent) },
    pay,
    restoreNeedsPayment: needsPayment,
    removeOn: state === 'archived' ? iso(addMonths(school.archivedAt ?? now, settings.maxArchivedMonths)) : null,
  };
}
