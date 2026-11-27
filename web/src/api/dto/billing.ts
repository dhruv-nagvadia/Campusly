import type { SchoolStatus } from '@/domain/school';

/**
 * Billing: per school, paid in advance, year starts when the school goes Live.
 * Rules and reasons: docs/reference/billing-model.md. Every price, limit and coupon below is a
 * setting of the platform console; no screen or rule writes one into code.
 */

export interface PerkDto {
  key: string;
  /** "Message credits" */
  label: string;
  quantity: number;
}

/** A student slab. `maxStudents` and `price` are null for Enterprise (priced by a quote). */
export interface PlanDto {
  key: string;
  name: string;
  maxStudents: number | null;
  /** Rupees per school per year, without GST. */
  price: number | null;
  /** Bundled with the plan at no charge, granted when the year starts. */
  perks: PerkDto[];
}

export type AddOnUnit = 'per_pack' | 'per_bus_month' | 'per_year' | 'one_time';

export interface AddOnDto {
  key: string;
  name: string;
  description: string;
  /** Rupees, without GST. */
  price: number;
  unit: AddOnUnit;
  /** Charged once, not every year. */
  oneTime: boolean;
  /** Text next to the price, e.g. "per bus per month". */
  unitLabel: string;
  /** Bought for one school, or once for the whole Trust. */
  scope: 'school' | 'trust';
}

export type CouponType = 'percent' | 'flat' | 'free_days';

export interface CouponDto {
  code: string;
  description: string;
  type: CouponType;
  /** Percent (1 to 100), rupees, or days. */
  value: number;
  /** yyyy-mm-dd, India time. */
  validFrom: string;
  validUntil: string;
  /** Uses in total across all Trusts; null for unlimited. */
  maxUses: number | null;
  /** Uses by one Trust. */
  maxUsesPerTrust: number;
  /** Which part of the order the coupon applies to. */
  appliesTo: { kind: 'any' } | { kind: 'plan'; keys: string[] } | { kind: 'add_on'; keys: string[] };
  /** Also valid on renewals, not only the first payment of a school. */
  renewals: boolean;
  active: boolean;
}

/** Numbers the rules read. Edited in the platform console later. */
export interface BillingSettingsDto {
  gstPercent: number;
  trialDays: number;
  /** Months in one paid year. */
  termMonths: number;
  /** Days after payment within which the school must go Live; then the year starts by itself. */
  goLiveDays: number;
  goLiveReminderDays: number[];
  /** Days support may add once. */
  goLiveExtensionDays: number;
  /** Days after payment in which an unlaunched school can be cancelled for a full refund. */
  refundWindowDays: number;
  /** Days before the end of the paid year when reminders go out. */
  renewalReminderDays: number[];
  /** Read-only days after the paid period (or trial) ends, before the school is blocked. */
  graceDays: number;
  /** A school may exceed its slab by this percent without being asked to upgrade. */
  slabTolerancePercent: number;
  /** Months an archived school is kept before its data is exported and removed. */
  maxArchivedMonths: number;
}

/** What the customer's screens may read. Coupons stay on the server (a code is a secret). */
export interface CatalogDto {
  settings: BillingSettingsDto;
  plans: PlanDto[];
  addOns: AddOnDto[];
}

/** What a school's purchase is made of. */
export interface OrderDto {
  planKey: string;
  /** Expected students; decides the slab. */
  students: number;
  addOns: { key: string; quantity: number }[];
  couponCode?: string;
}

export interface QuoteLineDto {
  key: string;
  label: string;
  /** Rupees. Negative for a discount, zero for a perk. */
  amount: number;
  kind: 'plan' | 'add_on' | 'perk' | 'discount';
}

export interface CouponErrorDto {
  code: 'NOT_FOUND' | 'INACTIVE' | 'NOT_STARTED' | 'EXPIRED' | 'USED_UP' | 'USED_BY_TRUST' | 'NOT_APPLICABLE' | 'FIRST_PAYMENT_ONLY';
  message: string;
}

export interface QuoteDto {
  planKey: string;
  planName: string;
  /** Enterprise with no quote yet: no price can be shown. */
  needsQuote: boolean;
  lines: QuoteLineDto[];
  /** Plan and add-ons before any discount. */
  subtotal: number;
  discount: number;
  /** After discount, before GST. */
  taxable: number;
  gstPercent: number;
  gst: number;
  total: number;
  perks: PerkDto[];
  /** Days added to the paid year by a coupon. */
  extraDays: number;
  coupon: { code: string; description: string } | null;
  couponError: CouponErrorDto | null;
}

export type BillingState =
  | 'awaiting_payment'
  | 'awaiting_quote'
  | 'trial'
  | 'paid_waiting'
  | 'active'
  | 'expiring'
  | 'grace'
  | 'blocked'
  | 'archived';

/** The billing state of one school, as the Billing page, the school list and the school profile show it. */
export interface SchoolBillingDto {
  schoolId: string;
  schoolName: string;
  schoolCode: string;
  schoolStatus: SchoolStatus;
  state: BillingState;
  planKey: string | null;
  planName: string | null;
  /** Students the plan was bought for. */
  students: number;
  addOns: { key: string; name: string; quantity: number }[];
  /** ISO times; null when not applicable yet. */
  paidAt: string | null;
  startsOn: string | null;
  endsOn: string | null;
  trialEndsOn: string | null;
  /** Latest day to go Live before the year starts by itself. */
  goLiveBy: string | null;
  graceEndsOn: string | null;
  /** Days to the end of the trial or the paid year; negative after it. */
  daysLeft: number | null;
  /** Last day a full refund can still be asked for. */
  cancelUntil: string | null;
  /** True when the trial was chosen for this school and not paid yet. */
  trial: boolean;
  slab: { maxStudents: number | null; studentsNow: number; over: 'none' | 'tolerated' | 'upgrade' };
  /** What the Pay button does: first payment, renewal, or restore of an archived school after its period. */
  pay: { kind: 'first' | 'renewal' | 'restore'; label: string } | null;
  /** Archived and past the paid period: restoring needs a payment. */
  restoreNeedsPayment: boolean;
  /** ISO time when an archived school's data is exported and removed. */
  removeOn: string | null;
}

export interface InvoiceLineDto {
  label: string;
  amount: number;
}

export interface InvoiceDto {
  id: string;
  number: string;
  kind: 'first' | 'renewal' | 'restore';
  issuedAt: string;
  schoolId: string;
  schoolName: string;
  trustName: string;
  trustGstin: string;
  lines: InvoiceLineDto[];
  subtotal: number;
  discount: number;
  gstPercent: number;
  gst: number;
  total: number;
  couponCode: string | null;
  status: 'paid' | 'refunded';
  /** Credit note number once refunded. */
  creditNote: string | null;
  refundedAt: string | null;
  method: PaymentMethod;
}

export type PaymentMethod = 'upi' | 'card' | 'netbanking';

export interface BillingOverviewDto {
  trustName: string;
  schools: SchoolBillingDto[];
  invoices: InvoiceDto[];
  /** True when the first school of this Trust may still start the free trial. */
  trialAvailable: boolean;
  trialDays: number;
  /** Who is asking may pay (an Owner). Others see the page without pay buttons. */
  canPay: boolean;
  /** Schools that need a payment now (awaiting payment, expiring, grace or blocked). */
  needAttention: number;
}

export interface QuoteRequest extends OrderDto {
  schoolId?: string;
}

export interface PayRequest extends OrderDto {
  method: PaymentMethod;
  /** Demo gateway only: ask the simulated gateway to fail. The real gateway ignores it. */
  demoOutcome?: 'success' | 'failed';
}

export interface PayResultDto {
  invoice: InvoiceDto;
  billing: SchoolBillingDto;
}

export interface EnterpriseRequest {
  schoolName: string;
  students: number;
  contactName: string;
  mobile: string;
  note: string;
}

/** Sent with Create school: the plan the school is bought on. Payment is a separate call. */
export interface SchoolPlanChoice extends OrderDto {
  /** Use the free trial (one per Trust) instead of paying first. */
  startTrial: boolean;
}
