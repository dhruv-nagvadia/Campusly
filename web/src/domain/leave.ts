/**
 * Flow 13a staff leave rules: leave types and policy, counting days, joiner pro-rata, carry forward, eligibility, maternity days,
 * the balance check with its split, and the approval chain. Pure functions shared by the screens and the mock server.
 * Brief: docs/flows/13-attendance-leave-proxy/0-requirements-staff-leave-proxy.md sections 3 and 4B, 4C.
 *
 * Days are in steps of 0.5. Dates are yyyy-mm-dd.
 */

import { addDaysIso, dayKindOf, daysBetween, eachDate, type SaturdayRule } from './academic';
import type { ChainStep, StepKind } from './approvals';
import type { EmploymentType } from './staff';
import type { WeekDay } from './school';

/* ---------- types ---------- */

export const LEAVE_KINDS = ['Casual', 'Sick', 'Earned', 'Maternity', 'Paternity', 'Compensatory off', 'On duty', 'Without pay', 'Other'] as const;
export type LeaveKind = (typeof LEAVE_KINDS)[number];
export const GENDER_RESTRICTIONS = ['any', 'female', 'male'] as const;
export type GenderRestriction = (typeof GENDER_RESTRICTIONS)[number];
export const LEAVE_TYPE_STATUSES = ['Active', 'Off'] as const;
export type LeaveTypeStatus = (typeof LEAVE_TYPE_STATUSES)[number];

export const MAX_LEAVE_TYPES = 12;
export const STARTER_NOTE = 'Starter values. Confirm with your school.';

export interface LeaveTypeFacts {
  code: string;
  name: string;
  kind: LeaveKind;
  paid: boolean;
  usesBalance: boolean;
  halfDay: boolean;
  /** Longest at a time in whole days, or null. */
  maxAtOnce: number | null;
  /** Days of notice before the first day. */
  noticeDays: number;
  /** Past dates are accepted up to this many days after the last day (sick leave: 3). */
  backdateDays: number;
  /** A document is needed when the days go above this number; null never. */
  documentAfter: number | null;
  sandwich: boolean;
  gender: GenderRestriction;
  statutory: boolean;
  status: LeaveTypeStatus;
  sort: number;
  /** One of the eight starter types: kind, paid and statutory are fixed and it cannot be removed. */
  system: boolean;
}

export const STARTER_TYPES: readonly LeaveTypeFacts[] = [
  { code: 'CL', name: 'Casual leave', kind: 'Casual', paid: true, usesBalance: true, halfDay: true, maxAtOnce: null, noticeDays: 0, backdateDays: 0, documentAfter: null, sandwich: false, gender: 'any', statutory: false, status: 'Active', sort: 1, system: true },
  { code: 'SL', name: 'Sick leave', kind: 'Sick', paid: true, usesBalance: true, halfDay: true, maxAtOnce: null, noticeDays: 0, backdateDays: 3, documentAfter: 2, sandwich: false, gender: 'any', statutory: false, status: 'Active', sort: 2, system: true },
  { code: 'EL', name: 'Earned leave', kind: 'Earned', paid: true, usesBalance: true, halfDay: false, maxAtOnce: null, noticeDays: 7, backdateDays: 0, documentAfter: null, sandwich: false, gender: 'any', statutory: false, status: 'Active', sort: 3, system: true },
  { code: 'ML', name: 'Maternity leave', kind: 'Maternity', paid: true, usesBalance: false, halfDay: false, maxAtOnce: null, noticeDays: 0, backdateDays: 0, documentAfter: null, sandwich: false, gender: 'female', statutory: true, status: 'Active', sort: 4, system: true },
  { code: 'PL', name: 'Paternity leave', kind: 'Paternity', paid: true, usesBalance: true, halfDay: false, maxAtOnce: null, noticeDays: 0, backdateDays: 0, documentAfter: 0, sandwich: false, gender: 'male', statutory: false, status: 'Active', sort: 5, system: true },
  { code: 'COMP', name: 'Compensatory off', kind: 'Compensatory off', paid: true, usesBalance: true, halfDay: true, maxAtOnce: null, noticeDays: 0, backdateDays: 0, documentAfter: null, sandwich: false, gender: 'any', statutory: false, status: 'Active', sort: 6, system: true },
  { code: 'OD', name: 'On duty', kind: 'On duty', paid: true, usesBalance: false, halfDay: true, maxAtOnce: null, noticeDays: 0, backdateDays: 0, documentAfter: null, sandwich: false, gender: 'any', statutory: false, status: 'Active', sort: 7, system: true },
  { code: 'LWP', name: 'Leave without pay', kind: 'Without pay', paid: false, usesBalance: false, halfDay: true, maxAtOnce: null, noticeDays: 0, backdateDays: 0, documentAfter: null, sandwich: false, gender: 'any', statutory: false, status: 'Active', sort: 8, system: true },
];

export const TYPE_CODE_RE = /^[A-Z0-9]{2,5}$/;
export const TYPE_NAME_MIN = 2;
export const TYPE_NAME_MAX = 40;

/* ---------- policy ---------- */

export const STAFF_CATEGORIES = ['Teaching', 'Non-teaching'] as const;
export type StaffCategory = (typeof STAFF_CATEGORIES)[number];

export const CREDIT_MODES = ['Yearly', 'Monthly'] as const;
export type CreditMode = (typeof CREDIT_MODES)[number];
export const ENCASHMENT_MODES = ['Not allowed', 'At exit only', 'At year end'] as const;
export type EncashmentMode = (typeof ENCASHMENT_MODES)[number];

export interface PolicyRow {
  typeCode: string;
  category: StaffCategory;
  /** Days per year, steps of 0.5. */
  days: number;
  credit: CreditMode;
  proRata: boolean;
  employment: EmploymentType[];
  waitDays: number;
  carryLimit: number;
  encashment: EncashmentMode;
  /** At year end: up to this many days. */
  encashDays: number;
  effectiveFrom: string;
}

const REGULAR: EmploymentType[] = ['permanent', 'probation', 'contract'];

export function starterPolicy(effectiveFrom: string): PolicyRow[] {
  const row = (typeCode: string, category: StaffCategory, days: number, extra: Partial<PolicyRow> = {}): PolicyRow => ({
    typeCode,
    category,
    days,
    credit: 'Yearly',
    proRata: true,
    employment: [...REGULAR],
    waitDays: 0,
    carryLimit: 0,
    encashment: 'Not allowed',
    encashDays: 0,
    effectiveFrom,
    ...extra,
  });
  const out: PolicyRow[] = [];
  for (const cat of STAFF_CATEGORIES) {
    out.push(row('CL', cat, 12));
    out.push(row('SL', cat, 10));
    out.push(row('EL', cat, cat === 'Teaching' ? 0 : 15, { waitDays: 240, carryLimit: 30 }));
    out.push(row('ML', cat, 0, { proRata: false, employment: ['permanent', 'probation', 'contract'] }));
    out.push(row('PL', cat, 5, { proRata: false }));
    out.push(row('COMP', cat, 0, { proRata: false }));
  }
  return out;
}

export interface LeaveSettingsFacts {
  /** Saturday counts as 0.5 when the school's Saturday rule is half day (default 1 day). */
  saturdayHalf: boolean;
  sandwich: boolean;
  /** Apply for today (after the day has started) is allowed. */
  applyToday: boolean;
  /** Sick leave can be applied up to this many days after returning. */
  sickAfterReturn: number;
  reminderHours: number;
}
export const DEFAULT_LEAVE_SETTINGS: LeaveSettingsFacts = { saturdayHalf: false, sandwich: false, applyToday: true, sickAfterReturn: 3, reminderHours: 24 };
export const REMINDER_HOURS_MIN = 1;
export const REMINDER_HOURS_MAX = 72;

export const QUOTA_MAX = 365;
export const isHalfStep = (n: number): boolean => Number.isFinite(n) && Math.round(n * 2) === n * 2;

/* ---------- counting days ---------- */

export const HALF_DAYS = ['none', 'first', 'second'] as const;
export type HalfDay = (typeof HALF_DAYS)[number];

export interface LeaveCalendar {
  workDays: readonly WeekDay[];
  saturdayRule: SaturdayRule;
  /** Holiday date to its name. */
  holidays: ReadonlyMap<string, string>;
  /** Holidays that non-teaching staff are expected to work. */
  staffWorking?: ReadonlySet<string>;
}

export interface DayCount {
  date: string;
  /** 0, 0.5 or 1. */
  value: number;
  /** Why a date is not charged ("Sunday", "Diwali") or the sandwich note. */
  note: string | null;
}

export interface CountOptions {
  sandwich: boolean;
  saturdayHalf: boolean;
  half: HalfDay;
}

/** Whether the date is a working date for staff, and its value (R10). */
function valueOf(date: string, cal: LeaveCalendar, saturdayHalf: boolean): DayCount {
  const holiday = cal.holidays.get(date);
  if (holiday && !cal.staffWorking?.has(date)) return { date, value: 0, note: holiday };
  const kind = dayKindOf(date, [...cal.workDays], cal.saturdayRule);
  if (kind.kind === 'weekly_off') return { date, value: 0, note: kind.label };
  return { date, value: kind.half && saturdayHalf ? 0.5 : 1, note: null };
}

/**
 * The days a leave from `from` to `to` charges: working dates only (weekly offs and holidays are not charged), a half day counts 0.5
 * (R12), and with the sandwich rule the offs between the first and last working leave day are charged too (R11).
 */
export function countLeave(from: string, to: string, cal: LeaveCalendar, opts: CountOptions): { days: number; perDate: DayCount[] } {
  const dates = eachDate(from, to);
  const per = dates.map((d) => valueOf(d, cal, opts.saturdayHalf));
  if (opts.sandwich) {
    const first = per.findIndex((p) => p.value > 0);
    let last = -1;
    per.forEach((p, i) => {
      if (p.value > 0) last = i;
    });
    for (let i = first + 1; i < last; i++) {
      const p = per[i];
      if (p && p.value === 0) per[i] = { date: p.date, value: 1, note: `${p.note ?? 'Off'} (counted: sandwich rule)` };
    }
  }
  if (opts.half !== 'none' && dates.length === 1) {
    const only = per[0];
    if (only && only.value > 0) per[0] = { ...only, value: 0.5 };
  }
  return { days: per.reduce((n, p) => n + p.value, 0), perDate: per };
}

/** "3 days", "1 day", "0.5 day", "2.5 days". */
export const daysText = (n: number): string => `${n} ${n <= 1 ? 'day' : 'days'}`;

/* ---------- joiner, credit, carry forward ---------- */

const monthIndex = (iso: string): number => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
const roundHalf = (n: number): number => Math.round(n * 2) / 2;

/** Months of the year from `start` to `end`, both months included. */
export const monthsInYear = (start: string, end: string): number => monthIndex(end) - monthIndex(start) + 1;

/**
 * The first credit of a person who joins during the year (R9): quota x remaining months / months in the year, rounded to 0.5; the
 * remaining months run from the joining month to the year end, minus 1 when the person joined after the 15th. Before the year start the
 * whole quota.
 */
export function joinerCredit(quota: number, joiningDate: string, yearStart: string, yearEnd: string, proRata: boolean): number {
  if (!proRata || joiningDate <= yearStart) return quota;
  const total = monthsInYear(yearStart, yearEnd);
  let left = monthIndex(yearEnd) - monthIndex(joiningDate) + 1;
  if (Number(joiningDate.slice(8, 10)) > 15) left -= 1;
  if (left <= 0) return 0;
  return Math.min(quota, roundHalf((quota * left) / total));
}

/** Monthly credits that add up to the quota: each month 1/N rounded to 0.5, the last month takes the rest (R4). */
export function monthlyCredits(quota: number, months: number): number[] {
  if (months <= 0) return [];
  const each = roundHalf(quota / months);
  const out = Array.from({ length: months }, () => each);
  out[months - 1] = quota - each * (months - 1);
  return out;
}

export interface CarryResult {
  carried: number;
  lapsed: number;
  encashed: number;
}

/** The balance at the year end becomes carried days, lapsed days and (when the policy allows) encashed days (R5). */
export function carryForward(balance: number, limit: number, encashment: EncashmentMode, encashDays: number): CarryResult {
  if (balance <= 0) return { carried: 0, lapsed: 0, encashed: 0 };
  const carried = Math.min(balance, limit);
  const rest = balance - carried;
  const encashed = encashment === 'At year end' ? Math.min(rest, encashDays) : 0;
  return { carried, lapsed: rest - encashed, encashed };
}

/* ---------- eligibility ---------- */

export interface StaffFacts {
  employmentType: EmploymentType;
  joiningDate: string;
  gender?: 'female' | 'male' | 'other' | undefined;
  status: 'active' | 'notice' | 'left';
  lastWorkingDay?: string | undefined;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dateText = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ''} ${iso.slice(0, 4)}`;

export interface Eligibility {
  ok: boolean;
  reason?: string;
}

/** R7, R8, R23: may this person use this leave type on this date? Part-time and visiting staff only get types without a policy row. */
export function eligibility(type: LeaveTypeFacts, policy: PolicyRow | undefined, staff: StaffFacts, today: string): Eligibility {
  if (staff.status === 'left') return { ok: false, reason: 'You have left this school.' };
  if (type.gender === 'female' && staff.gender === 'male') return { ok: false, reason: `${type.name} is for women staff.` };
  if (type.gender === 'male' && staff.gender === 'female') return { ok: false, reason: `${type.name} is for men staff.` };
  if (!policy) return { ok: true };
  if (!policy.employment.includes(staff.employmentType)) return { ok: false, reason: `${type.name} is not given to this employment type.` };
  if (policy.waitDays > 0) {
    const from = addDaysIso(staff.joiningDate, policy.waitDays);
    if (today < from) return { ok: false, reason: `${type.name} starts ${policy.waitDays} days after joining. Eligible from ${dateText(from)}.` };
  }
  return { ok: true };
}

/* ---------- maternity ---------- */

export const MATERNITY = { firstTwo: 182, more: 84, beforeFirstTwo: 56, beforeMore: 42, minDaysWorked: 80 } as const;

/** R22: 26 weeks for the first two living children (at most 8 before the delivery), else 12 weeks (at most 6 before). */
export function maternityPlan(livingChildren: number, expectedDelivery: string): { days: number; latestFrom: string } {
  const first = livingChildren < 2;
  return { days: first ? MATERNITY.firstTwo : MATERNITY.more, latestFrom: addDaysIso(expectedDelivery, -(first ? MATERNITY.beforeFirstTwo : MATERNITY.beforeMore)) };
}

/* ---------- balance check ---------- */

export interface Split {
  balanceDays: number;
  withoutPayDays: number;
}

/** R14: when the days are more than what is available, how to split into the type and leave without pay. */
export function splitSuggestion(days: number, available: number): Split | null {
  if (days <= available) return null;
  const left = Math.max(0, Math.floor(available * 2) / 2);
  return { balanceDays: left, withoutPayDays: days - left };
}

export const shortText = (code: string, available: number): string => `Only ${available} ${code} left. Choose leave without pay for the rest.`;

/* ---------- numbering and ledger ---------- */

/** LV/26/0042: the leave year's start (two digits) and a running number of four digits per school and year. */
export const leaveNo = (yearStart: string, n: number): string => `LV/${yearStart.slice(2, 4)}/${String(n).padStart(4, '0')}`;

export const LEAVE_STATUSES = ['Pending', 'Approved', 'Rejected', 'Cancelled'] as const;
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];

export const LEDGER_KINDS = ['Opening', 'Credit', 'Used', 'Restored', 'Adjustment', 'Carry forward', 'Lapse', 'Encashed'] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];

export const ADJUST_MIN = -60;
export const ADJUST_MAX = 60;
export const OPENING_MAX = 365;
export const REASON_MIN = 5;
export const REASON_MAX = 300;
export const ADJUST_REASON_MIN = 10;
export const ADJUST_REASON_MAX = 200;
export const IMPORT_MAX_ROWS = 2000;

/** Whether a document is needed for this many days (R16). */
export const documentNeeded = (type: LeaveTypeFacts, days: number): boolean => type.documentAfter !== null && days > type.documentAfter;

/* ---------- approval chain (R26 to R30) ---------- */

export interface ChainInput {
  /** The steps the matrix gives for this many days. */
  kinds: readonly StepKind[];
  /** Active holders of the reporting head (override, designation holders in the department, department head, Principal), maker excluded. */
  reportingHeadIds: readonly string[];
  /** People who are Principal of the school (the maker excluded). */
  principalIds: readonly string[];
  makerId: string;
  makerIsPrincipal: boolean;
  /** Whether the Trust has an Owner or Approver who is not the maker. */
  trusteeAvailable: boolean;
  /** People on approved leave on the request date, with their names for the skip note. */
  away: ReadonlyMap<string, string>;
}

export type ChainResult = { ok: true; steps: ChainStep[] } | { ok: false; error: 'NO_APPROVER' };

export const NO_APPROVER_TEXT = 'No Trustee can approve this. Ask the Owner to add an Approver.';

/**
 * Turns the matrix steps into a chain for one request. A Principal's own leave goes to a Trustee in one step (R28); a reporting head
 * who is the Principal merges into the Principal step; a step whose people are all away is Skipped with a note (R30); the last step is
 * never skipped.
 */
export function buildChain(i: ChainInput): ChainResult {
  if (i.makerIsPrincipal) {
    return i.trusteeAvailable ? { ok: true, steps: [{ kind: 'trustee', personIds: [], state: 'Waiting' }] } : { ok: false, error: 'NO_APPROVER' };
  }
  const principals = i.principalIds.filter((p) => p !== i.makerId);
  const heads = i.reportingHeadIds.filter((p) => p !== i.makerId);
  const steps: ChainStep[] = [];
  for (const kind of i.kinds) {
    if (kind === 'reporting_head') {
      // a head who is the Principal (or nobody) leaves only the Principal step
      if (heads.length === 0 || (heads.length === principals.length && heads.every((h) => principals.includes(h)))) continue;
      steps.push({ kind, personIds: [...heads], state: 'Waiting' });
    } else if (kind === 'principal') {
      steps.push({ kind, personIds: [], state: 'Waiting' });
    } else if (kind === 'trustee') {
      if (i.trusteeAvailable) steps.push({ kind, personIds: [], state: 'Waiting' });
    }
  }
  if (steps.length === 0) steps.push({ kind: 'principal', personIds: [], state: 'Waiting' });
  steps.forEach((st, n) => {
    if (n === steps.length - 1 || st.kind !== 'reporting_head' || st.personIds.length === 0) return;
    if (st.personIds.every((p) => i.away.has(p))) {
      const names = st.personIds.map((p) => i.away.get(p) ?? '').filter(Boolean);
      st.state = 'Skipped';
      st.note = `${names.join(' and ')} ${names.length > 1 ? 'are' : 'is'} on leave`;
    }
  });
  return { ok: true, steps };
}

/** "Goes to Anjali Mehta, then Kiran Desai" for a chain; Principal and Trustee steps use `names` for the people holding the role. */
export function chainText(steps: readonly ChainStep[], names: (step: ChainStep) => string): string {
  const live = steps.filter((s) => s.state !== 'Skipped').map(names).filter(Boolean);
  return live.length === 0 ? '' : `Goes to ${live.join(', then ')}`;
}

/* ---------- overlap and dates ---------- */

export interface Span {
  from: string;
  to: string;
  half: HalfDay;
}

/**
 * R13: two spans clash when a date is in both, unless both are half days on the same single date and are the first and second half.
 */
export function spansClash(a: Span, b: Span): boolean {
  if (a.to < b.from || b.to < a.from) return false;
  const sameDay = a.from === a.to && b.from === b.to && a.from === b.from;
  if (sameDay && a.half !== 'none' && b.half !== 'none' && a.half !== b.half) return false;
  return true;
}

/** Whole days from today to a date (negative when in the past). */
export const daysFrom = (today: string, date: string): number => daysBetween(today, date);
