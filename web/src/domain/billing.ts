import type {
  AddOnDto,
  BillingSettingsDto,
  BillingState,
  CatalogDto,
  CouponDto,
  CouponErrorDto,
  OrderDto,
  PlanDto,
  QuoteDto,
  QuoteLineDto,
} from '@/api/dto/billing';

/**
 * Billing rules in one place: which slab a school falls in, what an order costs with a coupon and GST,
 * and which state a school's subscription is in. Pure functions; every number they need is passed in
 * from the catalogue (a setting of the platform console). Reasons: docs/reference/billing-model.md.
 */

export const DAY_MS = 86_400_000;
const IST_MS = 5.5 * 3_600_000;

/** Today in India as yyyy-mm-dd. */
export const istDay = (ms: number): string => new Date(ms + IST_MS).toISOString().slice(0, 10);

/** Same clock time, `months` later (the 31st becomes the last day of a shorter month). */
export function addMonths(ms: number, months: number): number {
  const d = new Date(ms);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.getTime();
}

/** Indian financial year of a time, "2026-27". Invoice numbers restart each year. */
export function financialYear(ms: number): string {
  const d = new Date(ms + IST_MS);
  const year = d.getUTCFullYear();
  const start = d.getUTCMonth() >= 3 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/* ---------- slabs ---------- */

/** The cheapest slab that holds `students`; Enterprise (no upper limit) when none does. */
export function pickSlab(plans: PlanDto[], students: number): PlanDto | undefined {
  const sized = plans.filter((p) => p.maxStudents !== null).sort((a, b) => (a.maxStudents ?? 0) - (b.maxStudents ?? 0));
  return sized.find((p) => (p.maxStudents ?? 0) >= students) ?? plans.find((p) => p.maxStudents === null);
}

export type SlabFit = 'none' | 'tolerated' | 'upgrade';

/** How the real student count sits against the slab bought: inside, slightly over (allowed), or over (upgrade at renewal). */
export function slabFit(maxStudents: number | null, studentsNow: number, tolerancePercent: number): SlabFit {
  if (maxStudents === null || studentsNow <= maxStudents) return 'none';
  return studentsNow <= maxStudents * (1 + tolerancePercent / 100) ? 'tolerated' : 'upgrade';
}

/* ---------- price ---------- */

/** Yearly amount of an add-on. Per bus per month is charged for a whole term. */
export function addOnAmount(addOn: AddOnDto, quantity: number, termMonths: number): number {
  return addOn.unit === 'per_bus_month' ? addOn.price * quantity * termMonths : addOn.price * quantity;
}

export interface CouponUse {
  /** Payments that used the code, across all Trusts. */
  total: number;
  /** Payments of this Trust that used it. */
  byTrust: number;
}

const couponError = (code: CouponErrorDto['code'], message: string): CouponErrorDto => ({ code, message });

/** Why a coupon cannot be used for this order, or null when it can. First failing rule wins. */
export function couponProblem(
  coupon: CouponDto | undefined,
  order: Pick<OrderDto, 'planKey' | 'addOns'>,
  ctx: { now: number; first: boolean; uses: CouponUse },
): CouponErrorDto | null {
  if (!coupon) return couponError('NOT_FOUND', 'This code is not valid.');
  if (!coupon.active) return couponError('INACTIVE', 'This code is not active.');
  const day = istDay(ctx.now);
  if (day < coupon.validFrom) return couponError('NOT_STARTED', `This code starts on ${coupon.validFrom}.`);
  if (day > coupon.validUntil) return couponError('EXPIRED', 'This code has expired.');
  if (coupon.maxUses !== null && ctx.uses.total >= coupon.maxUses) return couponError('USED_UP', 'This code has been used the most times it allows.');
  if (ctx.uses.byTrust >= coupon.maxUsesPerTrust) return couponError('USED_BY_TRUST', 'Your Trust has already used this code.');
  if (!ctx.first && !coupon.renewals) return couponError('FIRST_PAYMENT_ONLY', 'This code works on the first payment of a school only.');
  const a = coupon.appliesTo;
  if (a.kind === 'plan' && !a.keys.includes(order.planKey)) return couponError('NOT_APPLICABLE', 'This code does not apply to the chosen plan.');
  if (a.kind === 'add_on' && !order.addOns.some((x) => a.keys.includes(x.key))) return couponError('NOT_APPLICABLE', 'This code applies to an add-on you have not chosen.');
  return null;
}

export interface QuoteInput {
  catalog: CatalogDto;
  coupons: CouponDto[];
  order: OrderDto;
  /** Price agreed for an Enterprise school; null until the platform sets it. */
  quotedPrice: number | null;
  /** First payment of this school (not a renewal). */
  first: boolean;
  now: number;
  usesOf: (code: string) => CouponUse;
}

/** Price of an order: plan, add-ons, perks (free), coupon, then GST on what is left. Throws for an unknown plan. */
export function quote(input: QuoteInput): QuoteDto {
  const { catalog, order } = input;
  const { settings } = catalog;
  const plan = catalog.plans.find((p) => p.key === order.planKey);
  if (!plan) throw new Error(`Unknown plan ${order.planKey}`);

  const lines: QuoteLineDto[] = [];
  const price = plan.price ?? input.quotedPrice;
  const needsQuote = price === null;
  if (price !== null) lines.push({ key: `plan_${plan.key}`, label: `${plan.name} plan, one school, one year`, amount: price, kind: 'plan' });

  const addOnLines: QuoteLineDto[] = [];
  for (const { key, quantity } of order.addOns) {
    const addOn = catalog.addOns.find((a) => a.key === key && a.scope === 'school');
    if (!addOn || quantity < 1) continue;
    const label = addOn.unit === 'per_bus_month' ? `${addOn.name}, ${quantity} ${quantity === 1 ? 'bus' : 'buses'}` : quantity > 1 ? `${addOn.name} x ${quantity}` : addOn.name;
    addOnLines.push({ key: addOn.key, label, amount: addOnAmount(addOn, quantity, settings.termMonths), kind: 'add_on' });
  }
  lines.push(...addOnLines);

  const subtotal = lines.reduce((sum, l) => sum + l.amount, 0);

  let discount = 0;
  let extraDays = 0;
  let coupon: QuoteDto['coupon'] = null;
  let problem: CouponErrorDto | null = null;
  const code = order.couponCode?.trim().toUpperCase();
  if (code && !needsQuote) {
    const found = input.coupons.find((c) => c.code.toUpperCase() === code);
    problem = couponProblem(found, order, { now: input.now, first: input.first, uses: input.usesOf(code) });
    if (!problem && found) {
      coupon = { code: found.code, description: found.description };
      const a = found.appliesTo;
      const base =
        a.kind === 'plan' ? (price ?? 0) : a.kind === 'add_on' ? addOnLines.filter((l) => a.keys.includes(l.key)).reduce((s, l) => s + l.amount, 0) : subtotal;
      if (found.type === 'percent') discount = Math.round((base * Math.min(found.value, 100)) / 100);
      else if (found.type === 'flat') discount = Math.min(found.value, base);
      else extraDays = found.value;
      discount = Math.min(discount, subtotal);
      if (discount > 0) lines.push({ key: `coupon_${found.code}`, label: `Coupon ${found.code}`, amount: -discount, kind: 'discount' });
    }
  }

  const perks = plan.perks;
  for (const perk of perks) lines.push({ key: `perk_${perk.key}`, label: `${perk.label}: ${perk.quantity.toLocaleString('en-IN')} included`, amount: 0, kind: 'perk' });

  const taxable = subtotal - discount;
  const gst = Math.round((taxable * settings.gstPercent) / 100);
  return {
    planKey: plan.key,
    planName: plan.name,
    needsQuote,
    lines,
    subtotal,
    discount,
    taxable,
    gstPercent: settings.gstPercent,
    gst,
    total: taxable + gst,
    perks,
    extraDays,
    coupon,
    couponError: problem,
  };
}

/* ---------- subscription of one school ---------- */

/** What the rules need to know about one school's subscription. The mock database record extends it. */
export interface SubscriptionFacts {
  status: 'awaiting_payment' | 'awaiting_quote' | 'paid';
  /** The Trust's free trial was chosen for this school. */
  trial: boolean;
  paidAt: number | null;
  /** Start of the paid year: set when a paid school goes Live. */
  startsAt: number | null;
  /** Paid years in a row, from `startsAt`. */
  termsPaid: number;
  /** Days added by coupons. */
  bonusDays: number;
  /** End of the free trial: set when the trial school goes Live. */
  trialEndsAt: number | null;
  /** Days support added to the go-Live window. */
  goLiveExtraDays: number;
  schoolStatus: 'setting_up' | 'live' | 'archived' | 'suspended';
}

/** The latest day to go Live before the year starts by itself. */
export function goLiveDeadline(f: SubscriptionFacts, s: BillingSettingsDto): number | null {
  return f.paidAt === null ? null : f.paidAt + (s.goLiveDays + f.goLiveExtraDays) * DAY_MS;
}

/** When the paid year starts: at Live, or at the go-Live deadline when the school never went Live. Null while still waiting. */
export function yearStart(f: SubscriptionFacts, s: BillingSettingsDto, now: number): number | null {
  if (f.status !== 'paid') return null;
  if (f.startsAt !== null) return f.startsAt;
  const deadline = goLiveDeadline(f, s);
  return deadline !== null && now >= deadline ? deadline : null;
}

export function yearEnd(f: SubscriptionFacts, s: BillingSettingsDto, now: number): number | null {
  const start = yearStart(f, s, now);
  return start === null ? null : addMonths(start, s.termMonths * Math.max(1, f.termsPaid)) + f.bonusDays * DAY_MS;
}

/** Billing state of a school at `now`. */
export function billingState(f: SubscriptionFacts, s: BillingSettingsDto, now: number): BillingState {
  if (f.schoolStatus === 'archived') return 'archived';
  const grace = s.graceDays * DAY_MS;
  if (f.status === 'awaiting_quote') return 'awaiting_quote';
  if (f.status === 'awaiting_payment') {
    if (!f.trial) return 'awaiting_payment';
    if (f.trialEndsAt === null || now <= f.trialEndsAt) return 'trial';
    return now <= f.trialEndsAt + grace ? 'grace' : 'blocked';
  }
  const start = yearStart(f, s, now);
  // A trial school that paid early keeps its trial until the paid year starts.
  if (f.trial && f.trialEndsAt !== null && start !== null && now < start) return 'trial';
  if (start === null || now < start) return 'paid_waiting';
  const end = yearEnd(f, s, now) ?? start;
  if (now <= end) {
    const reminder = Math.max(0, ...s.renewalReminderDays) * DAY_MS;
    return end - now <= reminder ? 'expiring' : 'active';
  }
  return now <= end + grace ? 'grace' : 'blocked';
}

/** Grace and Blocked stop changes; Blocked also stops sign-in to the school (data is kept). */
export const stateIsReadOnly = (state: BillingState): boolean => state === 'grace' || state === 'blocked';

/** The paid period of an archived school has run out, so restoring it needs a new payment. */
export function restoreNeedsPayment(f: SubscriptionFacts, s: BillingSettingsDto, now: number): boolean {
  if (f.status !== 'paid') return false;
  const end = yearEnd(f, s, now);
  return end !== null && now > end;
}

/** Last moment a full refund can be asked for: only while the school is not Live and the year has not started. */
export function refundDeadline(f: SubscriptionFacts, s: BillingSettingsDto, now: number): number | null {
  if (f.status !== 'paid' || f.paidAt === null || f.schoolStatus === 'live' || yearStart(f, s, now) !== null) return null;
  return f.paidAt + s.refundWindowDays * DAY_MS;
}

/** Whole days from `now` to `at`, rounded up; negative once passed. */
export const daysUntil = (at: number, now: number): number => Math.ceil((at - now) / DAY_MS);
