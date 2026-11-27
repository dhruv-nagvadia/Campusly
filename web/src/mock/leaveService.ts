import {
  ADJUST_REASON_MAX,
  ADJUST_REASON_MIN,
  buildChain,
  carryForward,
  countLeave,
  daysFrom,
  daysText,
  DEFAULT_LEAVE_SETTINGS,
  dateText,
  documentNeeded,
  eligibility,
  joinerCredit,
  leaveNo,
  maternityPlan,
  MATERNITY,
  monthlyCredits,
  monthsInYear,
  NO_APPROVER_TEXT,
  shortText,
  spansClash,
  splitSuggestion,
  starterPolicy,
  STARTER_TYPES,
  type CountOptions,
  type DayCount,
  type HalfDay,
  type LeaveCalendar,
  type LeaveTypeFacts,
  type Split,
  type StaffCategory,
} from '@/domain/leave';
import { addDaysIso, eachDate, isIsoDate, weekDayName } from '@/domain/academic';
import { stepsFor, type ChainStep } from '@/domain/approvals';
import { id } from '@/lib/ids';
import type {
  AcademicYearRecord,
  LeaveApplicationRecord,
  LeaveLedgerRecord,
  LeavePartRecord,
  LeavePolicyRecord,
  LeaveSettingsRecord,
  LeaveTypeRecord,
  MockDb,
  PersonRecord,
  SchoolRecord,
  StaffRecord,
} from './db';
import { HttpError, badRequest } from './http';
import { logEvent, sendMessage } from './services';
import { isPrincipalOfSchool, matrixOf, raiseRequest, registerAction, withdraw } from './approvalService';
import { inForceVersion } from './timetableService';
import { designationOf } from './staffService';

/**
 * Flow 13a staff leave on the mock server: types, policy, balances (a ledger), the check and the application, the approval chain,
 * cancel, recall and shorten. Rules are in src/domain/leave.ts; the approval engine is src/mock/approvalService.ts.
 * Brief: docs/flows/13-attendance-leave-proxy/0-requirements-staff-leave-proxy.md.
 */

const BASE_CODES = new Set(STARTER_TYPES.map((t) => t.code));
export const activeNow = (a: { startsOn: string; endsOn?: string }, today: string): boolean => a.startsOn <= today && (!a.endsOn || a.endsOn >= today);

/* ---------- defaults, types, policy, settings ---------- */

/** A school gets the eight starter types, the starter policy and the default settings the first time they are needed. */
export function ensureLeaveDefaults(db: MockDb, s: SchoolRecord, today: string): void {
  if (!db.leaveTypes.some((t) => t.schoolId === s.id)) {
    for (const t of STARTER_TYPES) db.leaveTypes.push({ ...t, id: id('lvt'), orgId: s.orgId, schoolId: s.id });
  }
  if (!db.leavePolicies.some((p) => p.schoolId === s.id)) {
    const from = academicStart(db, s.id, today);
    for (const p of starterPolicy(from)) db.leavePolicies.push({ ...p, employment: [...p.employment], id: id('lvp'), schoolId: s.id });
  }
  if (!db.leaveSettings.some((x) => x.schoolId === s.id)) {
    db.leaveSettings.push({ ...DEFAULT_LEAVE_SETTINGS, schoolId: s.id, saved: false, updatedBy: null, updatedAt: null });
  }
}

function academicStart(db: MockDb, schoolId: string, today: string): string {
  return leaveYearOn(db, schoolId, today)?.start ?? `${today.slice(0, 4)}-04-01`;
}

export const typesOf = (db: MockDb, schoolId: string): LeaveTypeRecord[] => db.leaveTypes.filter((t) => t.schoolId === schoolId).sort((a, b) => a.sort - b.sort || a.code.localeCompare(b.code));
export const typeOf = (db: MockDb, schoolId: string, code: string): LeaveTypeRecord | undefined => db.leaveTypes.find((t) => t.schoolId === schoolId && t.code === code);
export const policyOf = (db: MockDb, schoolId: string, code: string, category: StaffCategory): LeavePolicyRecord | undefined =>
  db.leavePolicies.find((p) => p.schoolId === schoolId && p.typeCode === code && p.category === category);
export const settingsOf = (db: MockDb, schoolId: string): LeaveSettingsRecord => {
  const x = db.leaveSettings.find((r) => r.schoolId === schoolId);
  if (!x) throw new Error('leave settings missing: call ensureLeaveDefaults first');
  return x;
};
export const isSystemCode = (code: string): boolean => BASE_CODES.has(code);

/* ---------- people ---------- */

export const staffByCode = (db: MockDb, schoolId: string, code: string): StaffRecord | undefined => db.staff.find((st) => st.id === code && st.schoolId === schoolId);
export const staffOfPerson = (db: MockDb, schoolId: string, personId: string): StaffRecord | undefined =>
  db.staff.find((st) => st.personId === personId && st.schoolId === schoolId && st.status !== 'left') ?? db.staff.find((st) => st.personId === personId && st.schoolId === schoolId);
export const personOf = (db: MockDb, personId: string): PersonRecord | undefined => db.people.find((p) => p.id === personId);
export const staffName = (db: MockDb, st: StaffRecord): string => personOf(db, st.personId)?.name ?? st.id;

export function categoryOf(db: MockDb, st: StaffRecord): StaffCategory {
  const profile = db.leaveProfiles.find((p) => p.staffId === st.id);
  if (profile?.category) return profile.category;
  return designationOf(db, st)?.teaching ? 'Teaching' : 'Non-teaching';
}

/** Principals of the school today (people). */
export const principalsOf = (db: MockDb, schoolId: string, today: string): string[] => [
  ...new Set(db.assignments.filter((a) => a.roleKey === 'principal' && a.schoolId === schoolId && activeNow(a, today)).map((a) => a.personId)),
];

/**
 * The people who decide the first step of a person's leave (R26): the override, the holders of the designation the person reports to
 * inside the department, the head of the department, the Principal.
 */
export function reportingHeadOf(db: MockDb, st: StaffRecord, today: string): string[] {
  const profile = db.leaveProfiles.find((p) => p.staffId === st.id);
  const live = (x: StaffRecord): boolean => x.status !== 'left' && x.id !== st.id;
  if (profile?.approverPersonId) {
    const o = db.staff.find((x) => x.personId === profile.approverPersonId && x.schoolId === st.schoolId && live(x));
    if (o) return [o.personId];
  }
  const boss = designationOf(db, st)?.reportsToId;
  if (boss) {
    const holders = db.staff.filter((x) => x.schoolId === st.schoolId && x.designationId === boss && live(x) && x.departmentId === st.departmentId);
    if (holders.length > 0) return [...new Set(holders.map((x) => x.personId))];
    const anywhere = db.staff.filter((x) => x.schoolId === st.schoolId && x.designationId === boss && live(x));
    if (anywhere.length > 0) return [...new Set(anywhere.map((x) => x.personId))];
  }
  const dept = db.departments.find((d) => d.id === st.departmentId);
  const head = dept?.headStaffId ? db.staff.find((x) => x.id === dept.headStaffId && live(x)) : undefined;
  if (head) return [head.personId];
  return principalsOf(db, st.schoolId, today);
}

/** People on approved leave on a date: person id to name. */
export function awayOn(db: MockDb, schoolId: string, date: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const a of db.leaveApplications) {
    if (a.schoolId !== schoolId || a.status !== 'Approved' || a.from > date || (a.endedOn ?? a.to) < date) continue;
    const p = personOf(db, a.staffPersonId);
    if (p) out.set(p.id, p.name);
  }
  return out;
}

const trusteeAvailable = (db: MockDb, orgId: string, makerPersonId: string): boolean =>
  db.assignments.some((a) => a.kind === 'trust' && a.orgId === orgId && (a.level === 'Owner' || a.level === 'Approver') && a.personId !== makerPersonId);

/* ---------- years and calendar ---------- */

/** The academic year a date falls in (the Current one when several), or undefined. */
export function leaveYearOn(db: MockDb, schoolId: string, date: string): AcademicYearRecord | undefined {
  const all = db.academicYears.filter((y) => y.schoolId === schoolId && y.start <= date && date <= y.end);
  return all.find((y) => y.status === 'current') ?? all[0];
}

export const currentLeaveYear = (db: MockDb, schoolId: string, today: string): AcademicYearRecord | undefined =>
  leaveYearOn(db, schoolId, today) ?? db.academicYears.find((y) => y.schoolId === schoolId && y.status === 'current');

export function calendarOf(db: MockDb, y: AcademicYearRecord): LeaveCalendar {
  const holidays = new Map<string, string>();
  for (const h of db.holidays) if (h.yearId === y.id) holidays.set(h.date, h.name);
  return { workDays: y.workingDays, saturdayRule: y.saturdayRule, holidays };
}

/* ---------- the ledger and balances ---------- */

export interface BalanceRow {
  typeCode: string;
  /** Credit, opening and carried days plus adjustments: what the person could use in the year so far. */
  allowed: number;
  used: number;
  lapsed: number;
  /** Everything in the ledger added up. */
  balance: number;
  /** Days held by Pending applications. */
  pending: number;
  available: number;
}

export function addLedger(db: MockDb, e: Omit<LeaveLedgerRecord, 'id'>): LeaveLedgerRecord {
  const row: LeaveLedgerRecord = { id: id('lvl'), ...e };
  db.leaveLedger.push(row);
  return row;
}

export const pendingDays = (db: MockDb, staffId: string, typeCode: string, yearId: string): number =>
  db.leaveApplications
    .filter((a) => a.staffId === staffId && a.yearId === yearId && a.status === 'Pending')
    .reduce((n, a) => n + a.parts.filter((p) => p.typeCode === typeCode).reduce((m, p) => m + p.days, 0), 0);

export function balanceRow(db: MockDb, staffId: string, typeCode: string, yearId: string): BalanceRow {
  let allowed = 0;
  let used = 0;
  let lapsed = 0;
  let balance = 0;
  for (const e of db.leaveLedger) {
    if (e.staffId !== staffId || e.typeCode !== typeCode || e.yearId !== yearId) continue;
    balance += e.days;
    if (e.kind === 'Used' || e.kind === 'Restored') used -= e.days;
    else if (e.kind === 'Lapse' || e.kind === 'Encashed') lapsed -= e.days;
    else allowed += e.days;
  }
  const pending = pendingDays(db, staffId, typeCode, yearId);
  return { typeCode, allowed, used, lapsed, balance, pending, available: balance - pending };
}

/** Months since the year started, counted from 0 (the first month is 0), at most the months in the year. */
const monthNo = (y: AcademicYearRecord, today: string): number => {
  const now = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1;
  const start = Number(y.start.slice(0, 4)) * 12 + Number(y.start.slice(5, 7)) - 1;
  return Math.max(0, Math.min(monthsInYear(y.start, y.end) - 1, now - start));
};

/**
 * Credits the person's leave for a year from the policy: yearly all at once (pro-rata for a joiner), monthly up to this month; and the
 * carry forward from the year before. Every entry has a key, so running it again adds nothing (R3, R4, R5, R9).
 */
export function ensureCredits(db: MockDb, st: StaffRecord, y: AcademicYearRecord, today: string, now: number): void {
  const category = categoryOf(db, st);
  const has = (key: string): boolean => db.leaveLedger.some((e) => e.key === key);
  const prev = db.academicYears.find((p) => p.schoolId === y.schoolId && p.end < y.start && addDaysIso(p.end, 1) === y.start);
  for (const t of typesOf(db, y.schoolId)) {
    if (!t.usesBalance) continue;
    const pol = policyOf(db, y.schoolId, t.code, category);
    if (!pol) continue;
    const start = st.joiningDate > y.start ? st.joiningDate : y.start;
    if (st.joiningDate > y.end) continue;
    if (pol.credit === 'Yearly') {
      const key = `credit:${st.id}:${t.code}:${y.id}`;
      const days = joinerCredit(pol.days, st.joiningDate, y.start, y.end, pol.proRata);
      if (!has(key) && days > 0) addLedger(db, { schoolId: y.schoolId, staffId: st.id, typeCode: t.code, yearId: y.id, kind: 'Credit', days, ref: `Yearly credit ${y.name}`, by: 'Campusly', at: now, key });
    } else {
      const total = monthsInYear(y.start, y.end);
      const parts = monthlyCredits(pol.days, total);
      const upto = monthNo(y, today);
      const first = Math.max(0, Number(start.slice(0, 4)) * 12 + Number(start.slice(5, 7)) - 1 - (Number(y.start.slice(0, 4)) * 12 + Number(y.start.slice(5, 7)) - 1));
      for (let m = first; m <= upto; m++) {
        const key = `credit:${st.id}:${t.code}:${y.id}:${m}`;
        const days = parts[m] ?? 0;
        if (!has(key) && days > 0) addLedger(db, { schoolId: y.schoolId, staffId: st.id, typeCode: t.code, yearId: y.id, kind: 'Credit', days, ref: `Monthly credit ${m + 1}`, by: 'Campusly', at: now, key });
      }
    }
    if (prev) carryInto(db, st, t.code, prev, y, now);
  }
}

/** The balance of the year before becomes carried days, lapsed days and encashed days in the new year (once per person and type). */
function carryInto(db: MockDb, st: StaffRecord, code: string, prev: AcademicYearRecord, y: AcademicYearRecord, now: number): void {
  const key = `carry:${st.id}:${code}:${y.id}`;
  if (db.leaveLedger.some((e) => e.key === key)) return;
  if (!db.leaveLedger.some((e) => e.staffId === st.id && e.typeCode === code && e.yearId === prev.id)) return;
  const pol = policyOf(db, y.schoolId, code, categoryOf(db, st));
  const bal = balanceRow(db, st.id, code, prev.id).balance;
  const r = carryForward(bal, pol?.carryLimit ?? 0, pol?.encashment ?? 'Not allowed', pol?.encashDays ?? 0);
  const base = { schoolId: y.schoolId, staffId: st.id, typeCode: code, by: 'Campusly', at: now };
  if (r.carried > 0) addLedger(db, { ...base, yearId: y.id, kind: 'Carry forward', days: r.carried, ref: `From ${prev.name}`, key });
  else addLedger(db, { ...base, yearId: y.id, kind: 'Carry forward', days: 0, ref: `From ${prev.name}`, key });
  if (r.lapsed > 0) addLedger(db, { ...base, yearId: prev.id, kind: 'Lapse', days: -r.lapsed, ref: `Lapsed into ${y.name}` });
  if (r.encashed > 0) addLedger(db, { ...base, yearId: prev.id, kind: 'Encashed', days: -r.encashed, ref: `Encashed at the end of ${prev.name}` });
  if (r.carried > 0) addLedger(db, { ...base, yearId: prev.id, kind: 'Lapse', days: -r.carried, ref: `Carried to ${y.name}` });
}

/* ---------- checking and applying ---------- */

export type LeaveCode =
  | 'DATES_INVALID'
  | 'PAST_DATE'
  | 'ALL_HOLIDAYS'
  | 'OVERLAP'
  | 'BALANCE_SHORT'
  | 'NOT_ELIGIBLE'
  | 'DOCUMENT_REQUIRED'
  | 'NOTICE_SHORT'
  | 'TOO_LONG'
  | 'AFTER_LAST_DAY'
  | 'YEAR_CLOSED'
  | 'YEAR_SPAN'
  | 'NO_APPROVER'
  | 'VALIDATION_ERROR';

export interface LeaveProblem {
  code: LeaveCode;
  message: string;
  field?: string;
}

export interface LeaveInput {
  typeCode: string;
  from: string;
  to: string;
  half: HalfDay;
  reason: string;
  contact?: string | undefined;
  expectedDelivery?: string | undefined;
  livingChildren?: number | undefined;
  attachments: { name: string; size: number }[];
  /** Sick leave: add the certificate within 3 days of returning. */
  docLater?: boolean | undefined;
  /** The balance part and the rest without pay, as suggested after BALANCE_SHORT. */
  split?: Split | undefined;
}

export interface Evaluation {
  type: LeaveTypeRecord | undefined;
  year: AcademicYearRecord | undefined;
  parts: LeavePartRecord[];
  perDate: DayCount[];
  days: number;
  problems: LeaveProblem[];
  balance: BalanceRow | null;
  splitHint: Split | null;
  /** The chain this request would take, or null when it cannot be built. */
  steps: ChainStep[] | null;
  /** The last date when it was changed by the maternity rule. */
  to: string;
}

export interface ApplyContext {
  school: SchoolRecord;
  staff: StaffRecord;
  today: string;
  now: number;
}

const PAST = 'Leave cannot start in the past';

function countOpts(settings: LeaveSettingsRecord, type: LeaveTypeFacts, half: HalfDay): CountOptions {
  return { sandwich: settings.sandwich || type.sandwich, saturdayHalf: settings.saturdayHalf, half };
}

/** Splits the counted dates between the type and leave without pay, in date order. */
function splitParts(perDate: DayCount[], type: string, half: HalfDay, split: Split): LeavePartRecord[] {
  const out: LeavePartRecord[] = [];
  let done = 0;
  let cur: LeavePartRecord | null = null;
  for (const d of perDate) {
    const code = done < split.balanceDays ? type : 'LWP';
    if (d.value === 0 && cur) {
      cur.to = d.date;
      continue;
    }
    if (!cur || cur.typeCode !== code) {
      cur = { typeCode: code, from: d.date, to: d.date, half, days: 0 };
      out.push(cur);
    }
    cur.to = d.date;
    cur.days += d.value;
    done += d.value;
  }
  return out.filter((p) => p.days > 0);
}

export function evaluateLeave(db: MockDb, cx: ApplyContext, input: LeaveInput, makerPersonId: string): Evaluation {
  ensureLeaveDefaults(db, cx.school, cx.today);
  const problems: LeaveProblem[] = [];
  const bad = (code: LeaveCode, message: string, field?: string): void => {
    problems.push({ code, message, ...(field ? { field } : {}) });
  };
  const st = cx.staff;
  const type = typeOf(db, cx.school.id, input.typeCode);
  const settings = settingsOf(db, cx.school.id);
  const empty: Evaluation = { type, year: undefined, parts: [], perDate: [], days: 0, problems, balance: null, splitHint: null, steps: null, to: input.to };
  if (!type || type.status === 'Off') {
    bad('VALIDATION_ERROR', 'Choose a leave type', 'typeCode');
    return empty;
  }
  const category = categoryOf(db, st);
  const policy = policyOf(db, cx.school.id, type.code, category);
  const elig = eligibility(type, policy, { employmentType: st.employmentType, joiningDate: st.joiningDate, ...(st.gender ? { gender: st.gender } : {}), status: st.status, ...(st.lastWorkingDay ? { lastWorkingDay: st.lastWorkingDay } : {}) }, cx.today);
  if (!elig.ok) bad('NOT_ELIGIBLE', elig.reason ?? 'You cannot use this leave type.', 'typeCode');

  if (!isIsoDate(input.from) || !isIsoDate(input.to) || input.to < input.from) {
    bad('DATES_INVALID', 'Check the dates', 'from');
    return empty;
  }
  let to = input.to;
  const maternity = type.kind === 'Maternity';
  let days = 0;
  let perDate: DayCount[] = [];
  const year = leaveYearOn(db, cx.school.id, input.from);
  if (!year) {
    bad('DATES_INVALID', 'These dates are outside the academic years of the school.', 'from');
    return { ...empty, to };
  }
  if (year.status === 'closed' && !year.reopen) bad('YEAR_CLOSED', `${year.name} is closed. It is read-only.`, 'from');

  if (maternity) {
    if (!input.expectedDelivery || !isIsoDate(input.expectedDelivery)) bad('VALIDATION_ERROR', 'Enter the expected delivery date', 'expectedDelivery');
    else {
      const plan = maternityPlan(input.livingChildren ?? 0, input.expectedDelivery);
      days = plan.days;
      to = addDaysIso(input.from, plan.days - 1);
      if (input.from < plan.latestFrom) bad('DATES_INVALID', `Maternity leave can start at most ${plan.days === MATERNITY.firstTwo ? 8 : 6} weeks before the delivery. Start on ${dateText(plan.latestFrom)} or later.`, 'from');
      const worked = daysFrom(st.joiningDate, input.expectedDelivery);
      if (worked < MATERNITY.minDaysWorked) bad('NOT_ELIGIBLE', `Maternity leave needs ${MATERNITY.minDaysWorked} days of work before the expected delivery date.`, 'typeCode');
    }
    perDate = eachDate(input.from, to).map((d) => ({ date: d, value: 1, note: null }));
  } else {
    if (year.end < to) bad('YEAR_SPAN', 'Leave cannot go across two academic years. Apply separately for each year.', 'to');
    const half = input.half !== 'none' && input.from === input.to && type.halfDay ? input.half : 'none';
    if (input.half !== 'none' && half === 'none') bad('DATES_INVALID', 'A half day needs a single date and a leave type that allows it.', 'half');
    const cal = calendarOf(db, year);
    const counted = countLeave(input.from, to, cal, countOpts(settings, type, half));
    days = counted.days;
    perDate = counted.perDate;
    if (days === 0) bad('ALL_HOLIDAYS', 'Those dates are holidays.', 'from');
  }

  // past, today and notice (R15, R17)
  if (input.from < cx.today) {
    const back = type.backdateDays;
    const ok = back > 0 && cx.today <= addDaysIso(to, back) && !maternity;
    if (!ok) bad('PAST_DATE', PAST, 'from');
  } else if (input.from === cx.today && !settings.applyToday) {
    bad('PAST_DATE', 'Leave for today cannot be applied now.', 'from');
  } else if (type.noticeDays > 0 && daysFrom(cx.today, input.from) < type.noticeDays) {
    bad('NOTICE_SHORT', `Apply at least ${type.noticeDays} days before.`, 'from');
  }
  if (type.maxAtOnce !== null && days > type.maxAtOnce) bad('TOO_LONG', `No more than ${type.maxAtOnce} days at a time for this leave.`, 'to');

  // the notice period and the joining date (R23)
  if (input.from < st.joiningDate) bad('DATES_INVALID', 'Leave cannot start before the joining date.', 'from');
  if (st.status === 'notice' && st.lastWorkingDay && to > st.lastWorkingDay) bad('AFTER_LAST_DAY', `Leave cannot go beyond the last working day, ${dateText(st.lastWorkingDay)}.`, 'to');

  // overlap (R13)
  const clash = db.leaveApplications.find(
    (a) =>
      a.staffId === st.id &&
      (a.status === 'Pending' || a.status === 'Approved') &&
      a.parts.some((p) => spansClash({ from: p.from, to: p.to, half: p.half }, { from: input.from, to, half: input.half })) &&
      spansClash({ from: a.from, to: a.endedOn ?? a.to, half: a.parts[0]?.half ?? 'none' }, { from: input.from, to, half: input.half }),
  );
  if (clash) bad('OVERLAP', 'You already have leave on these dates.', 'from');

  // balance and the split (R14)
  let balance: BalanceRow | null = null;
  let splitHint: Split | null = null;
  let parts: LeavePartRecord[] = [{ typeCode: type.code, from: input.from, to, half: input.half === 'none' || input.from !== to ? 'none' : input.half, days }];
  if (type.usesBalance && !type.statutory) {
    ensureCredits(db, st, year, cx.today, cx.now);
    balance = balanceRow(db, st.id, type.code, year.id);
    splitHint = splitSuggestion(days, balance.available);
    if (splitHint && input.split && input.split.balanceDays + input.split.withoutPayDays === days && input.split.balanceDays <= Math.max(0, balance.available)) {
      parts = input.split.balanceDays > 0 ? splitParts(perDate, type.code, parts[0]?.half ?? 'none', input.split) : [{ typeCode: 'LWP', from: input.from, to, half: parts[0]?.half ?? 'none', days }];
      splitHint = null;
    } else if (splitHint) {
      bad('BALANCE_SHORT', shortText(type.code, Math.max(0, balance.available)), 'typeCode');
    }
  }

  // the document (R16)
  const docDays = parts.filter((p) => p.typeCode === type.code).reduce((n, p) => n + p.days, 0);
  if (documentNeeded(type, docDays) && input.attachments.length === 0) {
    const later = type.kind === 'Sick' && input.docLater;
    if (!later) bad('DOCUMENT_REQUIRED', type.kind === 'Paternity' ? 'Add the birth proof' : type.kind === 'Sick' ? 'Add the medical certificate' : 'Add the document', 'attachments');
  }

  // who decides (R25 to R30)
  const makerIsPrincipal = isPrincipalOfSchool(db, makerPersonId, cx.school.id, cx.today) && st.personId === makerPersonId;
  const row = matrixOf(db, cx.school.orgId).rows.find((r) => r.action === 'leave');
  let kinds = stepsFor(row, Math.ceil(days));
  if (type.statutory) kinds = kinds.filter((k) => k !== 'trustee');
  const chain = buildChain({
    kinds,
    reportingHeadIds: reportingHeadOf(db, st, cx.today),
    principalIds: principalsOf(db, cx.school.id, cx.today),
    makerId: makerPersonId,
    makerIsPrincipal,
    trusteeAvailable: trusteeAvailable(db, cx.school.orgId, st.personId),
    away: awayOn(db, cx.school.id, input.from),
  });
  let steps: ChainStep[] | null = null;
  if (chain.ok) steps = chain.steps;
  else bad('NO_APPROVER', NO_APPROVER_TEXT);

  return { type, year, parts, perDate, days, problems, balance, splitHint, steps, to };
}

/** The first problem as an HttpError, so the form shows it on its field. */
export function throwFirst(problems: LeaveProblem[]): void {
  const p = problems[0];
  if (!p) return;
  throw new HttpError(p.code === 'NOT_ELIGIBLE' || p.code === 'YEAR_CLOSED' ? 403 : 400, p.code, p.message, p.field ? { fields: { [p.field]: p.message } } : {});
}

/** Names of staff of the same department who are away on any of the dates (names only). */
export function alsoOff(db: MockDb, st: StaffRecord, from: string, to: string): string[] {
  const names = new Set<string>();
  for (const a of db.leaveApplications) {
    if (a.schoolId !== st.schoolId || a.staffId === st.id || a.status !== 'Approved' || a.from > to || (a.endedOn ?? a.to) < from) continue;
    const other = db.staff.find((x) => x.id === a.staffId);
    if (other?.departmentId === st.departmentId) names.add(staffName(db, other));
  }
  return [...names];
}

/** Periods the teacher has on the working dates of the range, from the published timetable (a number only; the proxy part builds on it). */
export function periodsToCover(db: MockDb, st: StaffRecord, perDate: DayCount[]): number | null {
  if (!designationOf(db, st)?.teaching) return null;
  const divisions = db.divisions.filter((d) => d.schoolId === st.schoolId);
  let found = false;
  let n = 0;
  for (const d of perDate) {
    if (d.value === 0) continue;
    const day = weekDayName(d.date);
    if (day === 'Sun') continue;
    for (const dv of divisions) {
      const v = inForceVersion(db, dv.id, d.date);
      if (!v) continue;
      found = true;
      n += db.timetableEntries.filter((e) => e.versionId === v.id && e.staffId === st.id && e.day === day && (e.week === 'both' || e.week === 'A')).length * (d.value === 0.5 ? 0.5 : 1);
    }
  }
  return found ? Math.round(n) : null;
}

/* ---------- raising the application ---------- */

const tellPerson = (db: MockDb, personId: string | undefined, text: string): void => {
  const p = personId ? personOf(db, personId) : undefined;
  if (p?.mobile) sendMessage('sms', p.mobile, text);
};

export const partsText = (a: LeaveApplicationRecord): string => a.parts.map((p) => p.typeCode).filter((c, i, all) => all.indexOf(c) === i).join(' + ');
export const spanText = (from: string, to: string): string => (from === to ? dateText(from) : `${dateText(from)} to ${dateText(to)}`);

export function createApplication(
  db: MockDb,
  cx: ApplyContext,
  input: LeaveInput,
  ev: Evaluation,
  actor: PersonRecord,
  onBehalfReason: string | undefined,
): LeaveApplicationRecord {
  if (!ev.steps || !ev.year) throw badRequest('VALIDATION_ERROR', 'Check the dates');
  const st = cx.staff;
  const year = ev.year;
  const seq = db.leaveApplications.filter((a) => a.schoolId === cx.school.id && a.yearId === year.id).reduce((m, a) => Math.max(m, a.seq), 0) + 1;
  const no = leaveNo(year.start, seq);
  const app: LeaveApplicationRecord = {
    id: id('lva'),
    orgId: cx.school.orgId,
    schoolId: cx.school.id,
    yearId: year.id,
    seq,
    no,
    staffId: st.id,
    staffPersonId: st.personId,
    parts: ev.parts,
    from: input.from,
    to: ev.to,
    days: ev.days,
    reason: input.reason.trim(),
    ...(input.contact ? { contact: input.contact } : {}),
    ...(input.expectedDelivery ? { expectedDelivery: input.expectedDelivery } : {}),
    ...(input.livingChildren !== undefined ? { livingChildren: input.livingChildren } : {}),
    attachments: input.attachments,
    ...(ev.type?.kind === 'Sick' && input.docLater && input.attachments.length === 0 ? { docDueBy: addDaysIso(ev.to, 3) } : {}),
    status: 'Pending',
    requestId: '',
    appliedLate: input.from === cx.today,
    ...(actor.id !== st.personId && onBehalfReason ? { onBehalf: { byPersonId: actor.id, byName: actor.name, reason: onBehalfReason } } : {}),
    createdBy: actor.id,
    createdAt: cx.now,
  };
  const name = staffName(db, st);
  const req = raiseRequest(
    db,
    {
      orgId: cx.school.orgId,
      action: 'leave',
      schoolId: cx.school.id,
      recordKind: 'leave',
      recordId: app.id,
      amount: 0,
      title: `${name}: ${partsText(app)} ${spanText(app.from, app.to)} (${daysText(app.days)})`,
      detail: app.reason,
      attachments: input.attachments,
      maker: actor,
      steps: ev.steps,
      payload: { leaveNo: no, staffId: st.id, days: app.days },
    },
    cx.now,
    cx.today,
  );
  app.requestId = req.id;
  db.leaveApplications.push(app);
  logEvent('leave_applied', `${no} ${name} ${spanText(app.from, app.to)}`, actor.id);
  return app;
}

/* ---------- the approval hooks (apply once, rejected, withdrawn) ---------- */

function usedEntries(db: MockDb, a: LeaveApplicationRecord): LeaveLedgerRecord[] {
  return db.leaveLedger.filter((e) => e.staffId === a.staffId && e.ref === a.no && e.kind === 'Used');
}

/** Puts the days back in the ledger for a leave that is cancelled, recalled or shortened (never deleting the Used lines). */
function restore(db: MockDb, a: LeaveApplicationRecord, days: number, typeCode: string, reason: string, by: string, now: number): void {
  if (days <= 0) return;
  addLedger(db, { schoolId: a.schoolId, staffId: a.staffId, typeCode, yearId: a.yearId, kind: 'Restored', days, ref: a.no, reason, by, at: now });
}

export function restoreAll(db: MockDb, a: LeaveApplicationRecord, reason: string, by: string, now: number): void {
  // each Used line is put back once, less what a shortening already restored
  for (const e of usedEntries(db, a)) {
    const back = db.leaveLedger.filter((x) => x.ref === a.no && x.kind === 'Restored' && x.staffId === a.staffId && x.typeCode === e.typeCode).reduce((n, x) => n + x.days, 0);
    restore(db, a, -e.days - back, e.typeCode, reason, by, now);
  }
}

registerAction('leave', {
  apply(db, req, now, actor) {
    const a = db.leaveApplications.find((x) => x.id === req.recordId);
    if (!a) throw new HttpError(409, 'NOT_FOUND', 'This leave application no longer exists.');
    if (a.status !== 'Pending') throw new HttpError(409, 'ALREADY_DECIDED', 'This leave is not waiting for a decision any more.');
    // the balance may have changed since it was applied for (brief section 9): check again
    for (const p of a.parts) {
      const t = typeOf(db, a.schoolId, p.typeCode);
      if (!t?.usesBalance || t.statutory) continue;
      const row = balanceRow(db, a.staffId, p.typeCode, a.yearId);
      if (row.balance < p.days) throw new HttpError(409, 'BALANCE_CHANGED', `Only ${row.balance} ${p.typeCode} left now. Reject this request or ask for information.`);
    }
    for (const p of a.parts) {
      const t = typeOf(db, a.schoolId, p.typeCode);
      if (!t?.usesBalance || t.statutory) continue;
      addLedger(db, { schoolId: a.schoolId, staffId: a.staffId, typeCode: p.typeCode, yearId: a.yearId, kind: 'Used', days: -p.days, ref: a.no, by: actor.name, at: now });
    }
    a.status = 'Approved';
    a.decidedAt = now;
    tellPerson(db, a.staffPersonId, `Your ${partsText(a)} for ${spanText(a.from, a.to)} is approved.`);
    logEvent('leave_approved', `${a.no} ${spanText(a.from, a.to)}`, actor.id);
  },
  closed(db, req, kind, now, actor) {
    const a = db.leaveApplications.find((x) => x.id === req.recordId);
    if (!a || a.status !== 'Pending') return;
    a.status = kind === 'Rejected' ? 'Rejected' : 'Cancelled';
    a.decidedAt = now;
    if (kind === 'Withdrawn') a.cancel = { byName: actor.name, at: now, reason: 'Withdrawn before a decision', recall: false };
    const note = [...req.history].reverse().find((h) => h.kind === 'Rejected')?.note;
    if (kind === 'Rejected') tellPerson(db, a.staffPersonId, `Your ${partsText(a)} for ${spanText(a.from, a.to)} is rejected${note ? `: ${note}` : '.'}`);
  },
});

registerAction('leave_shorten', {
  apply(db, req, now, actor) {
    const a = db.leaveApplications.find((x) => x.id === req.recordId);
    const lastDay = typeof req.payload?.lastDay === 'string' ? req.payload.lastDay : '';
    if (!a || a.status !== 'Approved' || !lastDay) throw new HttpError(409, 'NOT_FOUND', 'This leave can no longer be shortened.');
    shortenApplication(db, a, lastDay, actor.name, now);
  },
});

registerAction('balance_adjustment', {
  apply(db, req, now, actor) {
    const p = req.payload ?? {};
    const rows = Array.isArray(p.rows) ? (p.rows as { staffId: string; typeCode: string; days: number; kind: 'Opening' | 'Adjustment' }[]) : [];
    const yearId = typeof p.yearId === 'string' ? p.yearId : '';
    const reason = typeof p.reason === 'string' ? p.reason : '';
    for (const r of rows) {
      const st = db.staff.find((x) => x.id === r.staffId);
      if (!st) continue;
      addLedger(db, { schoolId: req.schoolId, staffId: r.staffId, typeCode: r.typeCode, yearId, kind: r.kind, days: r.days, ref: `REQ-${String(req.seq).padStart(4, '0')}`, ...(reason ? { reason } : {}), by: actor.name, at: now });
      tellPerson(db, st.personId, `HR adjusted your ${r.typeCode} by ${r.days > 0 ? '+' : ''}${r.days} ${Math.abs(r.days) === 1 ? 'day' : 'days'}${reason ? `: ${reason}` : '.'}`);
    }
    logEvent('leave_balance_adjusted', `REQ-${String(req.seq).padStart(4, '0')} ${rows.length} line(s)`, actor.id);
  },
});

/** Days of an application's parts that fall after `lastDay` are released. */
export function shortenApplication(db: MockDb, a: LeaveApplicationRecord, lastDay: string, by: string, now: number): void {
  const year = db.academicYears.find((y) => y.id === a.yearId);
  if (!year) return;
  const cal = calendarOf(db, year);
  const settings = settingsOf(db, a.schoolId);
  for (const p of a.parts) {
    if (p.to <= lastDay) continue;
    const t = typeOf(db, a.schoolId, p.typeCode);
    const keepTo = lastDay < p.from ? null : lastDay;
    const kept = keepTo ? countLeave(p.from, keepTo, cal, countOpts(settings, t ?? (STARTER_TYPES[0] as LeaveTypeFacts), p.half)).days : 0;
    const released = Math.max(0, p.days - kept);
    if (t?.usesBalance && !t.statutory) restore(db, a, released, p.typeCode, `Back at work after ${dateText(lastDay)}`, by, now);
    p.days = kept;
    p.to = keepTo ?? p.to;
  }
  a.endedOn = lastDay;
  a.days = a.parts.reduce((n, p) => n + p.days, 0);
}

/** Cancels an approved leave that has not started, or recalls it (the Principal): the days go back and the marks are removed. */
export function cancelApproved(db: MockDb, a: LeaveApplicationRecord, by: PersonRecord, reason: string, recall: boolean, now: number): void {
  restoreAll(db, a, recall ? `Recalled: ${reason}` : 'Cancelled before it started', by.name, now);
  a.status = 'Cancelled';
  a.cancel = { byName: by.name, at: now, reason, recall };
  tellPerson(db, a.staffPersonId, recall ? `Your leave for ${spanText(a.from, a.to)} was recalled: ${reason}` : `Your leave for ${spanText(a.from, a.to)} is cancelled.`);
  logEvent(recall ? 'leave_recalled' : 'leave_cancelled', `${a.no} ${spanText(a.from, a.to)}`, by.id);
}

/** The maker (or the staff member the leave is for) withdraws a leave that is waiting. */
export function withdrawPending(db: MockDb, a: LeaveApplicationRecord, actor: PersonRecord, now: number): void {
  const req = db.approvalRequests.find((r) => r.id === a.requestId);
  const maker = req ? personOf(db, req.makerId) : undefined;
  if (!req || !maker) throw new HttpError(409, 'NOT_FOUND', 'This leave has no request.');
  if (actor.id !== maker.id && actor.id !== a.staffPersonId) throw new HttpError(403, 'NOT_ALLOWED', 'Only the person who applied can cancel this leave.');
  withdraw(db, req, maker, 'Withdrawn by the applicant.', now);
  a.cancel = { byName: actor.name, at: now, reason: 'Withdrawn before a decision', recall: false };
}

export const ADJUST_REASON_TEXT = { min: ADJUST_REASON_MIN, max: ADJUST_REASON_MAX };
