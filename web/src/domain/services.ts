/**
 * Flow 11b rules: optional services, options, enrolments, whole-month billing.
 * Pure functions used by the screens and by the mock server (docs/rules/2-api-and-mock.md).
 * Brief: docs/flows/11-fee-structure-concessions-approvals/0-requirements.md sections 3 and 4; screens 22 to 24.
 *
 * Months are written "2026-10" (year and month). Money is in paise.
 */

import { HEAD_NAME_RE, MAX_PAISE } from './fees';

/* ---------- limits and copy ---------- */

export const SERVICE_NAME_MIN = 2;
export const SERVICE_NAME_MAX = 60;
export const SERVICE_DESCRIPTION_MAX = 200;
export const OPTION_LABEL_MAX = 40;
export const OPTIONS_MAX = 8;
export const SERVICE_STOP_REASON_MIN = 10;

export const SERVICE_NAME_ERROR = "Use letters, numbers, spaces and . & ' ( ) / - only";
export const NAME_TAKEN = 'A service with this name exists';
export const FEES_FIXED = 'Fees are fixed for the year once billing starts.';
export const ONLY_PRINCIPAL_SWITCHES = 'Only the Principal switches a service on or off.';
export const DEPT_ONLY = 'Only the department head or the office can do this.';
export const YEAR_CLOSED_SERVICE = 'This academic year is closed.';
export const HEAD_LOCKED = 'A child is enrolled. These cannot be changed.';
export const OPTION_IN_USE = 'Children are enrolled on this option.';
export const NO_SERVICES = 'No services yet';

export const SERVICE_BILLINGS = ['monthly', 'one-time'] as const;
export type ServiceBilling = (typeof SERVICE_BILLINGS)[number];

/** A service bills the way its fee head does: "Monthly (service)" per month used, "One-time" once. */
export const billingOfHead = (headBilling: string): ServiceBilling => (headBilling === 'One-time' ? 'one-time' : 'monthly');

export const ENROLMENT_STATUSES = ['Requested', 'Active', 'Stopped', 'Rejected'] as const;
export type EnrolmentStatus = (typeof ENROLMENT_STATUSES)[number];

/* ---------- months ---------- */

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
export const monthOk = (m: string): boolean => MONTH_RE.test(m);
export const monthOf = (date: string): string => date.slice(0, 7);

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const total = y * 12 + (m - 1) + n;
  const year = Math.floor(total / 12);
  return `${year}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** Every month from `from` to `to`, both included. Empty when `to` is before `from`. */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let m = from; m <= to; m = addMonths(m, 1)) out.push(m);
  return out;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Oct 2026" */
export const monthLabel = (month: string): string => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return `${MONTH_NAMES[m - 1]} ${y}`;
};

/** The months of an academic year, from the month it starts to the month it ends. */
export const yearMonths = (start: string, end: string): string[] => monthsBetween(monthOf(start), monthOf(end));

/**
 * Splits the months of the year into the months each instalment covers: 12 months in 4 instalments are 3 months each.
 * Months that do not divide evenly go to the last instalments (never leaves a month unbilled).
 */
export function instalmentMonths(months: readonly string[], count: number): string[][] {
  const n = Math.max(1, Math.min(count, months.length || 1));
  const base = Math.floor(months.length / n);
  const extra = months.length % n;
  const out: string[][] = [];
  let at = 0;
  for (let i = 0; i < n; i++) {
    const size = base + (i >= n - extra ? 1 : 0);
    out.push(months.slice(at, at + size));
    at += size;
  }
  return out;
}

/* ---------- billing ---------- */

export interface ServiceCharge {
  /** 1-based instalment. */
  instalment: number;
  months: number;
  /** Paise. */
  amount: number;
  due: string;
}

export interface ChargeInput {
  billing: ServiceBilling;
  /** Paise per month, or once. */
  fee: number;
  /** First and last month billed. */
  from: string;
  to: string;
  /** Months of each instalment (see `instalmentMonths`). */
  groups: readonly (readonly string[])[];
  /** Due date of each instalment. */
  dues: readonly string[];
}

const later = (a: string, b: string): string => (a > b ? a : b);

/**
 * The items a service enrolment creates, one per instalment (BR-18-02: whole months only). A monthly service bills the months of
 * each instalment inside [from, to]; a one-time service bills once, in the instalment that holds the from month. A due date is
 * never earlier than the 10th of the from month, so no fine can apply to a date before the child joined.
 */
export function serviceCharges(input: ChargeInput): ServiceCharge[] {
  const out: ServiceCharge[] = [];
  const floorDue = `${input.from}-10`;
  input.groups.forEach((months, i) => {
    const due = later(input.dues[i] ?? floorDue, floorDue);
    if (input.billing === 'one-time') {
      if (months.includes(input.from)) out.push({ instalment: i + 1, months: 1, amount: input.fee, due });
      return;
    }
    const used = months.filter((m) => m >= input.from && m <= input.to).length;
    if (used > 0) out.push({ instalment: i + 1, months: used, amount: used * input.fee, due });
  });
  return out;
}

/** Total of the charges, for the preview line. */
export const chargeTotal = (charges: readonly ServiceCharge[]): number => charges.reduce((s, c) => s + c.amount, 0);

/* ---------- forms ---------- */

export interface OptionFacts {
  label: string;
  /** Paise. */
  fee: number;
}

/** Problems of a service as typed, keyed by form field (`options.0.label`). */
export function serviceProblems(v: { name: string; description?: string; options: readonly OptionFacts[] }): Record<string, string> {
  const out: Record<string, string> = {};
  const name = v.name.trim();
  if (!name) out.name = 'Required';
  else if (name.length < SERVICE_NAME_MIN) out.name = `Use at least ${SERVICE_NAME_MIN} characters`;
  else if (name.length > SERVICE_NAME_MAX) out.name = `Use ${SERVICE_NAME_MAX} characters or fewer`;
  else if (!HEAD_NAME_RE.test(name)) out.name = SERVICE_NAME_ERROR;
  if ((v.description ?? '').trim().length > SERVICE_DESCRIPTION_MAX) out.description = `Use ${SERVICE_DESCRIPTION_MAX} characters or fewer`;
  if (v.options.length < 1) out.options = 'Add at least one option';
  else if (v.options.length > OPTIONS_MAX) out.options = `Use ${OPTIONS_MAX} options or fewer`;
  const seen = new Set<string>();
  v.options.forEach((o, i) => {
    const label = o.label.trim();
    if (!label) out[`options.${i}.label`] = 'Required';
    else if (label.length > OPTION_LABEL_MAX) out[`options.${i}.label`] = `Use ${OPTION_LABEL_MAX} characters or fewer`;
    else if (seen.has(label.toLowerCase())) out[`options.${i}.label`] = 'This label is used twice';
    seen.add(label.toLowerCase());
    if (!Number.isInteger(o.fee) || o.fee < 100 || o.fee > MAX_PAISE || o.fee % 100 !== 0) out[`options.${i}.fee`] = 'Enter a whole number of rupees, up to 99,99,999';
  });
  return out;
}

/** Problem with the month an enrolment, change or stop starts or ends in, or null. `first` is the earliest month allowed. */
export function monthProblem(month: string, first: string, last: string): string | null {
  if (!monthOk(month)) return 'Pick a month';
  if (month < first) return `Pick ${monthLabel(first)} or a later month`;
  if (month > last) return `Pick ${monthLabel(last)} or an earlier month`;
  return null;
}
