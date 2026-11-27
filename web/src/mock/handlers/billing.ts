import type {
  BillingOverviewDto,
  InvoiceDto,
  OrderDto,
  PayResultDto,
  SchoolBillingDto,
} from '@/api/dto/billing';
import { capabilitiesFor, VIEW_ONLY_BANNER } from '@/domain/access';
import { DAY_MS, financialYear, refundDeadline, yearEnd, yearStart } from '@/domain/billing';
import { id } from '@/lib/ids';
import { enterpriseRequestSchema, payRequestSchema, quoteRequestSchema } from '@/lib/validation';
import { getDb, type InvoiceRecord, type MockDb, type OrgRecord, type PersonRecord, type SchoolRecord } from '../db';
import { badRequest, forbidden, HttpError, notFound } from '../http';
import { requireSession, route, type RequestCtx } from '../server';
import { logEvent, sendMessage } from '../services';
import { catalogOf, factsOf, priceOrder, schoolBilling, stateOf, subscriptionOf } from '../billingService';
import { validate } from './auth';

/**
 * Billing: per school, paid in advance, the paid year starts when the school goes Live. Catalogue,
 * quote, pay, refund and the Billing page. Rules: docs/reference/billing-model.md; REST contract:
 * docs/flows/4-school-setup/0-requirements.md section 14.
 * The data export an owner may ask for while a school is blocked also lives here.
 */

interface BillingCaller {
  ctx: RequestCtx;
  db: MockDb;
  person: PersonRecord;
  org: OrgRecord;
  owner: boolean;
  readOnly: boolean;
  branchAccess: 'all' | string[];
}

function billingCaller(ctx: RequestCtx): BillingCaller {
  const { session, person } = requireSession(ctx);
  const db = getDb();
  const assignment = db.assignments.find((a) => a.id === session.activeWorkspaceId);
  const org = assignment?.orgId ? db.orgs.find((o) => o.id === assignment.orgId) : undefined;
  if (!assignment || !org || assignment.kind !== 'trust') throw forbidden('NOT_TRUSTEE', 'Open a Trust workspace to do this.');
  const caps = capabilitiesFor(assignment.level);
  return { ctx, db, person, org, owner: caps.ownerActions, readOnly: caps.readOnly, branchAccess: assignment.branchAccess ?? 'all' };
}

function requireOwner(c: BillingCaller): void {
  if (c.owner) return;
  throw c.readOnly ? forbidden('READ_ONLY', VIEW_ONLY_BANNER) : forbidden('OWNER_ONLY', 'Only an Owner can pay.');
}

function schoolOf(c: BillingCaller, schoolId: string | undefined): SchoolRecord {
  const s = c.db.schools.find((x) => x.id === schoolId && x.orgId === c.org.id);
  if (!s || (c.branchAccess !== 'all' && !c.branchAccess.includes(s.id))) throw notFound('This school was not found.');
  return s;
}

const visibleSchools = (c: BillingCaller): SchoolRecord[] =>
  c.db.schools.filter((s) => s.orgId === c.org.id && (c.branchAccess === 'all' || c.branchAccess.includes(s.id)));

const fieldError = (field: string, message: string, code = 'VALIDATION_ERROR') => badRequest(code, message, { [field]: message });

/** Plan and add-ons must exist, and the students must fit the slab (Enterprise only above the largest slab). */
export function checkOrder(db: MockDb, order: OrderDto): void {
  const plan = db.catalog.plans.find((p) => p.key === order.planKey);
  if (!plan) throw fieldError('planKey', 'Choose one of the plans.', 'PLAN_UNKNOWN');
  const sized = db.catalog.plans.filter((p) => p.maxStudents !== null);
  const largest = Math.max(0, ...sized.map((p) => p.maxStudents ?? 0));
  if (plan.maxStudents !== null && order.students > plan.maxStudents) {
    throw fieldError('students', `${plan.name} covers up to ${plan.maxStudents.toLocaleString('en-IN')} students. Choose a bigger plan.`, 'SLAB_TOO_SMALL');
  }
  if (plan.maxStudents === null && order.students <= largest) {
    throw fieldError('planKey', `Enterprise is for more than ${largest.toLocaleString('en-IN')} students. Choose a plan by student count.`, 'ENTERPRISE_NOT_NEEDED');
  }
  for (const a of order.addOns) {
    const addOn = db.catalog.addOns.find((x) => x.key === a.key && x.scope === 'school');
    if (!addOn) throw fieldError('addOns', 'One of the add-ons is not available.', 'ADD_ON_UNKNOWN');
  }
}

const iso = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString());

function invoiceDto(db: MockDb, inv: InvoiceRecord): InvoiceDto {
  const org = db.orgs.find((o) => o.id === inv.orgId);
  const school = db.schools.find((s) => s.id === inv.schoolId);
  return {
    id: inv.id,
    number: inv.number,
    kind: inv.kind,
    issuedAt: new Date(inv.issuedAt).toISOString(),
    schoolId: inv.schoolId,
    schoolName: school?.name ?? '',
    trustName: org?.name ?? '',
    trustGstin: org?.profile?.gstin ?? '',
    lines: inv.lines,
    subtotal: inv.subtotal,
    discount: inv.discount,
    gstPercent: inv.gstPercent,
    gst: inv.gst,
    total: inv.total,
    couponCode: inv.couponCode,
    status: inv.status,
    creditNote: inv.creditNote,
    refundedAt: iso(inv.refundedAt),
    method: inv.method,
  };
}

/** Next number in a series that restarts every financial year, e.g. CMP/2026-27/0007. */
function nextNumber(db: MockDb, prefix: 'CMP' | 'CN', at: number): string {
  const fy = financialYear(at);
  const head = `${prefix}/${fy}/`;
  const used = db.invoices.filter((i) => (prefix === 'CMP' ? i.number : (i.creditNote ?? '')).startsWith(head)).length;
  return `${head}${String(used + 1).padStart(4, '0')}`;
}

/* ---------- catalogue, quote, overview ---------- */

route('GET', '/billing/catalog', (ctx) => {
  requireSession(ctx);
  return catalogOf(getDb());
});

route('POST', '/billing/quote', (ctx) => {
  const c = billingCaller(ctx);
  const body = validate(quoteRequestSchema, ctx.body);
  checkOrder(c.db, body);
  const school = body.schoolId ? schoolOf(c, body.schoolId) : undefined;
  const sub = school ? subscriptionOf(c.db, school) : undefined;
  return priceOrder(c.db, c.org, body, { first: !sub || sub.status !== 'paid', quotedPrice: sub?.quotedPrice ?? null, now: ctx.now });
});

route('GET', '/billing', (ctx) => {
  const c = billingCaller(ctx);
  const schools = visibleSchools(c)
    .map((s) => schoolBilling(c.db, s, ctx.now))
    .sort((a, b) => a.schoolName.localeCompare(b.schoolName));
  const ids = new Set(schools.map((s) => s.schoolId));
  const invoices = c.db.invoices
    .filter((i) => i.orgId === c.org.id && ids.has(i.schoolId))
    .sort((a, b) => b.issuedAt - a.issuedAt)
    .map((i) => invoiceDto(c.db, i));
  const dto: BillingOverviewDto = {
    trustName: c.org.name,
    schools,
    invoices,
    trialAvailable: c.org.trialAvailable === true,
    trialDays: c.db.catalog.settings.trialDays,
    canPay: c.owner,
    needAttention: schools.filter((s) => s.pay !== null || s.state === 'grace' || s.state === 'blocked').length,
  };
  return dto;
});

route('GET', '/billing/schools/:id', (ctx) => {
  const c = billingCaller(ctx);
  return schoolBilling(c.db, schoolOf(c, ctx.params.id), ctx.now);
});

/* ---------- pay ---------- */

route('POST', '/billing/schools/:id/pay', (ctx) => {
  const c = billingCaller(ctx);
  requireOwner(c);
  const { db, org, person } = c;
  const school = schoolOf(c, ctx.params.id);
  const sub = subscriptionOf(db, school);
  const body = validate(payRequestSchema, ctx.body);
  const facts = factsOf(sub, school);
  const { settings } = db.catalog;
  const state = stateOf(db, school, ctx.now);
  const current = schoolBilling(db, school, ctx.now);

  if (!current.pay) {
    throw badRequest('NOTHING_TO_PAY', state === 'active' || state === 'paid_waiting' ? 'This school is paid up. Renewal opens before the year ends.' : 'There is nothing to pay for this school.');
  }
  const kind = current.pay.kind;
  if (sub.status === 'awaiting_quote' && sub.quotedPrice === null) throw badRequest('QUOTE_PENDING', 'We have not set the Enterprise price for this school yet.');

  checkOrder(db, body);
  const quoted = priceOrder(db, org, body, { first: kind === 'first', quotedPrice: sub.quotedPrice, now: ctx.now });
  if (quoted.needsQuote) throw badRequest('QUOTE_PENDING', 'We have not set the Enterprise price for this school yet.');
  if (body.couponCode && quoted.couponError) throw badRequest('COUPON_INVALID', quoted.couponError.message, { couponCode: quoted.couponError.message });

  if (body.demoOutcome === 'failed') {
    logEvent('payment_failed', `${school.name}: ${quoted.total}`, person.id);
    throw new HttpError(402, 'PAYMENT_FAILED', 'The payment did not go through. Nothing was charged. Try again or use another method.');
  }

  // Apply the payment to the subscription.
  const ended = yearEnd(facts, settings, ctx.now);
  const lapsed = ended !== null && ctx.now > ended + settings.graceDays * DAY_MS;
  sub.planKey = body.planKey;
  sub.students = body.students;
  sub.addOns = body.addOns;
  sub.couponCode = quoted.coupon?.code;
  if (kind === 'first') {
    sub.status = 'paid';
    sub.paidAt = ctx.now;
    sub.termsPaid = 1;
    sub.bonusDays = quoted.extraDays;
    if (school.status === 'live') {
      // A school on its free trial keeps the trial; the paid year starts when the trial ends.
      sub.startsAt = sub.trialEndsAt !== null && sub.trialEndsAt > ctx.now ? sub.trialEndsAt : ctx.now;
    }
  } else if (kind === 'renewal' && !lapsed) {
    sub.termsPaid += 1;
    sub.bonusDays += quoted.extraDays;
  } else {
    // Restore, or a renewal after the grace days: a fresh year from today.
    sub.status = 'paid';
    sub.paidAt = ctx.now;
    sub.startsAt = ctx.now;
    sub.termsPaid = 1;
    sub.bonusDays = quoted.extraDays;
  }
  if (kind === 'restore') {
    school.status = school.archivedFrom ?? 'setting_up';
    school.archivedFrom = undefined;
    school.archivedAt = undefined;
  }

  const invoice: InvoiceRecord = {
    id: id('inv'),
    number: nextNumber(db, 'CMP', ctx.now),
    orgId: org.id,
    schoolId: school.id,
    kind,
    issuedAt: ctx.now,
    lines: quoted.lines.map((l) => ({ label: l.label, amount: l.amount })),
    subtotal: quoted.subtotal,
    discount: quoted.discount,
    gstPercent: quoted.gstPercent,
    gst: quoted.gst,
    total: quoted.total,
    couponCode: quoted.coupon?.code ?? null,
    method: body.method,
    status: 'paid',
    creditNote: null,
    refundedAt: null,
  };
  db.invoices.push(invoice);
  logEvent('payment_received', `${school.name}: invoice ${invoice.number}, ${quoted.total}`, person.id);
  if (person.email) sendMessage('email', person.email, `Payment received for ${school.name}. Tax invoice ${invoice.number} is on the Billing page.`);

  const result: PayResultDto = { invoice: invoiceDto(db, invoice), billing: schoolBilling(db, school, ctx.now) };
  return result;
});

/* ---------- cancel with a full refund ---------- */

route('POST', '/billing/schools/:id/cancel', (ctx) => {
  const c = billingCaller(ctx);
  requireOwner(c);
  const { db, person } = c;
  const school = schoolOf(c, ctx.params.id);
  const sub = subscriptionOf(db, school);
  const { settings } = db.catalog;
  const facts = factsOf(sub, school);
  const until = refundDeadline(facts, settings, ctx.now);
  if (until === null) {
    throw badRequest(
      'NOT_CANCELLABLE',
      school.status === 'live' || yearStart(facts, settings, ctx.now) !== null
        ? 'The paid year has started, so this purchase cannot be refunded.'
        : 'There is no payment to cancel for this school.',
    );
  }
  if (ctx.now > until) throw badRequest('REFUND_WINDOW_OVER', `The ${settings.refundWindowDays} days for a full refund have passed.`);

  const invoice = db.invoices.find((i) => i.schoolId === school.id && i.status === 'paid' && i.kind !== 'renewal');
  if (invoice) {
    invoice.status = 'refunded';
    invoice.refundedAt = ctx.now;
    invoice.creditNote = nextNumber(db, 'CN', ctx.now);
  }
  sub.status = 'awaiting_payment';
  sub.paidAt = null;
  sub.startsAt = null;
  sub.termsPaid = 1;
  sub.bonusDays = 0;
  sub.couponCode = undefined;
  school.archivedFrom = 'setting_up';
  school.status = 'archived';
  school.archivedAt = ctx.now;
  logEvent('purchase_cancelled', `${school.name}: refund of ${invoice?.total ?? 0}`, person.id);
  if (person.email) sendMessage('email', person.email, `Your purchase for ${school.name} is cancelled. Credit note ${invoice?.creditNote ?? ''} is on the Billing page. The refund reaches you in 5 to 7 working days.`);
  return schoolBilling(db, school, ctx.now) satisfies SchoolBillingDto;
});

/* ---------- Enterprise requests ---------- */

route('POST', '/billing/enterprise-requests', (ctx) => {
  const c = billingCaller(ctx);
  if (!c.owner && c.readOnly) throw forbidden('READ_ONLY', VIEW_ONLY_BANNER);
  const body = validate(enterpriseRequestSchema, ctx.body);
  c.db.enterpriseRequests.push({ id: id('ent'), orgId: c.org.id, ...body, requestedAt: ctx.now });
  logEvent('enterprise_requested', `${body.schoolName}, ${body.students} students`, c.person.id);
  return { requestedAt: new Date(ctx.now).toISOString() };
});

/* ---------- data export while a school is blocked ---------- */

route('POST', '/billing/data-export', (ctx) => {
  const { session, person } = requireSession(ctx);
  const db = getDb();
  const assignment = db.assignments.find((a) => a.id === session.activeWorkspaceId);
  if (!assignment || assignment.roleKey !== 'trustee' || assignment.level !== 'Owner') {
    throw forbidden('OWNER_ONLY', 'Only the owner can request a data export.');
  }
  logEvent('data_export_requested', assignment.orgId ?? '', person.id);
  if (person.email) {
    sendMessage('email', person.email, 'We received your data export request. We will email a download link within 2 working days.');
  }
  return { requestedAt: new Date(ctx.now).toISOString() };
});
