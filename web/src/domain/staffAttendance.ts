import { addDaysIso, daysBetween } from '@/domain/academic';

/**
 * Staff attendance (Flow 13d): the pure rules. Status of a day from punches, leave and marks (R40, R41), the late rule (R42),
 * geo-fence and punch checks (R37, R38), regularisation (R46), month lock (R45), the device CSV and the payroll month.
 * Brief: docs/flows/13-attendance-leave-proxy/0-requirements-staff-leave-proxy.md section 4D and 4E.
 */

/* ---------- times ---------- */

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const toMin = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const minText = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/* ---------- shifts and settings (3h) ---------- */

export const SHIFT_NAME_MIN = 2;
export const SHIFT_NAME_MAX = 40;
export const GRACE_MAX = 60;
export const LATE_RULE_EFFECTS = ['count', 'half_cl', 'half_lwp'] as const;
export type LateRuleEffect = (typeof LATE_RULE_EFFECTS)[number];
export const LATE_RULE_LABELS: Record<LateRuleEffect, string> = {
  count: 'Count only',
  half_cl: 'Half day of casual leave',
  half_lwp: 'Half day of salary',
};
export const LATE_RULE_COUNT_MAX = 31;
export const STARTER_NOTE = 'Starter values. Confirm with your school.';

export interface ShiftFacts {
  reportTime: string;
  endTime: string;
  graceMin: number;
  cutoffTime: string;
  halfIfFirstAfter: string;
  halfIfLastBefore: string;
}

export interface LateRuleFacts {
  count: number;
  effect: LateRuleEffect;
}

/** Starter shifts (3h): teaching staff and office staff. Office times for a half day are ours (the brief gives one pair for all). */
export const STARTER_SHIFTS: readonly { name: string; category: 'Teaching' | 'Non-teaching'; facts: ShiftFacts; late: LateRuleFacts }[] = [
  { name: 'Teaching staff', category: 'Teaching', facts: { reportTime: '07:30', endTime: '14:00', graceMin: 10, cutoffTime: '07:45', halfIfFirstAfter: '10:30', halfIfLastBefore: '11:30' }, late: { count: 3, effect: 'count' } },
  { name: 'Office staff', category: 'Non-teaching', facts: { reportTime: '09:30', endTime: '17:30', graceMin: 10, cutoffTime: '09:45', halfIfFirstAfter: '12:30', halfIfLastBefore: '14:30' }, late: { count: 3, effect: 'count' } },
];

export interface SettingsFacts {
  lat: number;
  lng: number;
  radiusM: number;
  appPunch: { Teaching: boolean; 'Non-teaching': boolean };
  punchOutRequired: boolean;
  regLimit: number;
  regWindowDays: number;
  summaryTime: string;
  closeCutoffDay: number;
}

export const RADIUS_MIN = 50;
export const RADIUS_MAX = 500;
export const REG_LIMIT_MAX = 10;
export const REG_WINDOW_MAX = 30;
export const CLOSE_DAY_MAX = 28;

export const DEFAULT_SETTINGS: SettingsFacts = {
  lat: 23.03,
  lng: 72.465,
  radiusM: 150,
  appPunch: { Teaching: true, 'Non-teaching': true },
  punchOutRequired: true,
  regLimit: 2,
  regWindowDays: 7,
  summaryTime: '07:50',
  closeCutoffDay: 5,
};

/** Problems of a shift as `field: message`; an empty object means it can be saved. */
export function shiftProblems(s: ShiftFacts & { name: string }): Record<string, string> {
  const out: Record<string, string> = {};
  const name = s.name.trim();
  if (name.length < SHIFT_NAME_MIN || name.length > SHIFT_NAME_MAX) out.name = `Use ${SHIFT_NAME_MIN} to ${SHIFT_NAME_MAX} characters.`;
  for (const k of ['reportTime', 'endTime', 'cutoffTime', 'halfIfFirstAfter', 'halfIfLastBefore'] as const) if (!TIME_RE.test(s[k])) out[k] = 'Use a time like 09:30.';
  if (!Number.isInteger(s.graceMin) || s.graceMin < 0 || s.graceMin > GRACE_MAX) out.graceMin = `Use 0 to ${GRACE_MAX} minutes.`;
  if (out.reportTime || out.endTime) return out;
  if (toMin(s.reportTime) >= toMin(s.endTime)) out.reportTime = 'Reporting time must be before the end time.';
  if (!out.cutoffTime && toMin(s.cutoffTime) <= toMin(s.reportTime)) out.cutoffTime = 'The absence cut-off must be after the reporting time.';
  if (!out.halfIfFirstAfter && toMin(s.halfIfFirstAfter) <= toMin(s.reportTime)) out.halfIfFirstAfter = 'Must be after the reporting time.';
  if (!out.halfIfLastBefore && toMin(s.halfIfLastBefore) >= toMin(s.endTime)) out.halfIfLastBefore = 'Must be before the end time.';
  return out;
}

export function settingsProblems(s: SettingsFacts): Record<string, string> {
  const out: Record<string, string> = {};
  if (!Number.isFinite(s.lat) || s.lat < -90 || s.lat > 90) out.lat = 'Latitude is between -90 and 90.';
  if (!Number.isFinite(s.lng) || s.lng < -180 || s.lng > 180) out.lng = 'Longitude is between -180 and 180.';
  if (!Number.isInteger(s.radiusM) || s.radiusM < RADIUS_MIN || s.radiusM > RADIUS_MAX) out.radiusM = `Use ${RADIUS_MIN} to ${RADIUS_MAX} metres.`;
  if (!Number.isInteger(s.regLimit) || s.regLimit < 0 || s.regLimit > REG_LIMIT_MAX) out.regLimit = `Use 0 to ${REG_LIMIT_MAX}.`;
  if (!Number.isInteger(s.regWindowDays) || s.regWindowDays < 1 || s.regWindowDays > REG_WINDOW_MAX) out.regWindowDays = `Use 1 to ${REG_WINDOW_MAX} days.`;
  if (!TIME_RE.test(s.summaryTime)) out.summaryTime = 'Use a time like 07:50.';
  if (!Number.isInteger(s.closeCutoffDay) || s.closeCutoffDay < 1 || s.closeCutoffDay > CLOSE_DAY_MAX) out.closeCutoffDay = `Use 1 to ${CLOSE_DAY_MAX}.`;
  return out;
}

export function lateRuleProblems(r: LateRuleFacts): Record<string, string> {
  const out: Record<string, string> = {};
  if (!Number.isInteger(r.count) || r.count < 1 || r.count > LATE_RULE_COUNT_MAX) out.lateCount = `Use 1 to ${LATE_RULE_COUNT_MAX}.`;
  if (!LATE_RULE_EFFECTS.includes(r.effect)) out.lateEffect = 'Choose what happens.';
  return out;
}

/* ---------- the status of a working day (R40, R41) ---------- */

export const DAY_STATUSES = ['Present', 'Late', 'Half day', 'Not punched', 'Absent', 'On leave', 'Leave pending', 'On duty', 'Not yet', 'No shift'] as const;
export type DayStatus = (typeof DAY_STATUSES)[number];

export const DAY_FLAGS = ['Out missing', 'Needs review', 'Worked on holiday', 'Punched on leave', 'Unmapped'] as const;
export type DayFlag = (typeof DAY_FLAGS)[number];

export interface DayLeave {
  /** An approved leave of a full day: the type code and whether it is On duty. */
  full: { code: string; onDuty: boolean } | null;
  /** An approved half day: the other half is at work. */
  half: { code: string } | null;
  /** A pending application covers the day. */
  pending: boolean;
}

export const NO_LEAVE: DayLeave = { full: null, half: null, pending: false };

export interface DayInput {
  shift: ShiftFacts | null;
  /** Minutes since midnight of the counted punches, in time order. */
  punches: readonly number[];
  /** What the calendar says about the date. */
  kind: 'working' | 'off';
  leave: DayLeave;
  /** HR marked the day Absent and has not undone it. */
  absentMark: boolean;
  isToday: boolean;
  isFuture: boolean;
  /** Minutes since midnight now (IST); only used for today. */
  nowMin: number;
  /** Whether punching out is part of the shift (setting). */
  punchOutRequired: boolean;
}

export interface DayResult {
  status: DayStatus | null;
  lateMin: number;
  earlyOutMin: number;
  hours: number;
  inMin: number | null;
  outMin: number | null;
  /** 0, 0.5 or 1 of the day covered by leave. */
  leaveFraction: number;
  flags: DayFlag[];
}

const EMPTY: DayResult = { status: null, lateMin: 0, earlyOutMin: 0, hours: 0, inMin: null, outMin: null, leaveFraction: 0, flags: [] };

/** The status of one staff day. Holidays and weekly offs have none (a punch on them only raises a flag). */
export function dayStatus(i: DayInput): DayResult {
  const inMin = i.punches[0] ?? null;
  const outMin = i.punches.length > 1 ? (i.punches[i.punches.length - 1] ?? null) : null;
  const hours = inMin !== null && outMin !== null ? Math.round(((outMin - inMin) / 60) * 100) / 100 : 0;
  const base: DayResult = { ...EMPTY, inMin, outMin, hours, flags: [] };
  if (i.kind === 'off') return i.punches.length > 0 ? { ...base, flags: ['Worked on holiday'] } : base;
  if (i.isFuture) return base;
  if (i.leave.full) {
    const flags: DayFlag[] = i.punches.length > 0 ? ['Punched on leave'] : [];
    return { ...base, status: i.leave.full.onDuty ? 'On duty' : 'On leave', leaveFraction: 1, flags };
  }
  const leaveFraction = i.leave.half ? 0.5 : 0;
  const sh = i.shift;
  if (!sh) return { ...base, status: 'No shift', leaveFraction };
  if (inMin === null) {
    if (i.absentMark) return { ...base, status: 'Absent', leaveFraction };
    if (i.leave.pending) return { ...base, status: 'Leave pending', leaveFraction };
    if (i.isToday && i.nowMin < toMin(sh.cutoffTime)) return { ...base, status: 'Not yet', leaveFraction };
    return { ...base, status: 'Not punched', leaveFraction };
  }
  const report = toMin(sh.reportTime);
  const flags: DayFlag[] = [];
  let status: DayStatus = 'Present';
  let lateMin = 0;
  if (inMin > report + sh.graceMin) {
    status = 'Late';
    lateMin = inMin - report;
  }
  const lateHalf = inMin > toMin(sh.halfIfFirstAfter);
  const earlyHalf = outMin !== null && outMin < toMin(sh.halfIfLastBefore);
  if ((lateHalf || earlyHalf) && !i.leave.half) status = 'Half day';
  if (i.leave.half && status === 'Late') status = 'Present';
  const endMin = toMin(sh.endTime);
  const earlyOutMin = outMin !== null && outMin < endMin ? endMin - outMin : 0;
  // a punch In with no Out stays Present: flagged once the day is over (R41)
  if (outMin === null && i.punchOutRequired && (!i.isToday || i.nowMin > endMin)) flags.push('Out missing');
  return { ...base, status, lateMin: status === 'Late' || status === 'Half day' ? lateMin : 0, earlyOutMin, leaveFraction, flags };
}

/* ---------- the late rule (R42) ---------- */

/** How many deductions are due for a count of (unwaived) late marks in a month. */
export function lateDeductionsDue(lateMarks: number, rule: LateRuleFacts): number {
  if (rule.effect === 'count' || rule.count < 1) return 0;
  return Math.floor(lateMarks / rule.count);
}

export const lateRuleText = (n: number, effect: LateRuleEffect, count: number): string =>
  effect === 'count' ? `${n} late ${n === 1 ? 'mark' : 'marks'}, counted only.` : `${count} late marks in a month: ${LATE_RULE_LABELS[effect].toLowerCase()} is deducted.`;

/* ---------- the phone and the punch (R37, R38) ---------- */

export const PHONE_LOCATIONS = ['inside', 'outside', 'off', 'fake'] as const;
export type PhoneLocation = (typeof PHONE_LOCATIONS)[number];
export const PHONE_LOCATION_LABELS: Record<PhoneLocation, string> = {
  inside: 'Inside the campus',
  outside: 'Outside the campus',
  off: 'Location off',
  fake: 'Fake location',
};

export const OUTSIDE_DISTANCE_M = 420;
export const CLOCK_SKEW_MIN = 5;
export const OFFLINE_OLD_DAYS = 7;
export const REPUNCH_CONFIRM_SEC = 60;

/** Metres between two coordinates (haversine). */
export function distanceM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (d: number): number => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return Math.round(6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export interface PhoneReading {
  location: PhoneLocation;
  /** Metres from the campus, as the phone worked it out; only read when the location is outside. */
  distanceM?: number;
}

export type PunchCheck = { ok: true; distanceM: number | null } | { ok: false; code: 'LOCATION_OFF' | 'LOCATION_OUTSIDE' | 'LOCATION_FAKE'; message: string; distanceM: number | null };

/** Whether a phone may punch: inside the geo-fence only; the distance is shown to the person. */
export function checkPhone(reading: PhoneReading, radiusM: number): PunchCheck {
  if (reading.location === 'off') return { ok: false, code: 'LOCATION_OFF', message: 'Turn on location to punch in.', distanceM: null };
  if (reading.location === 'fake') return { ok: false, code: 'LOCATION_FAKE', message: 'Your phone is using a fake location. HR has been told.', distanceM: null };
  if (reading.location === 'outside') {
    const d = reading.distanceM ?? OUTSIDE_DISTANCE_M;
    return { ok: false, code: 'LOCATION_OUTSIDE', message: `You are about ${d} m from the campus. Punch in works only inside the campus.`, distanceM: d };
  }
  return { ok: true, distanceM: Math.min(radiusM, 30) };
}

/** Flags of a punch that reaches the server late or from a phone with a wrong clock: it waits for HR (R38). */
export function punchFlags(skewMin: number, ageDays: number): string[] {
  const out: string[] = [];
  if (Math.abs(skewMin) > CLOCK_SKEW_MIN) out.push('Clock differs more than 5 minutes');
  if (ageDays > OFFLINE_OLD_DAYS) out.push('Older than 7 days');
  return out;
}

/* ---------- regularisation (R46) ---------- */

export const REG_REASON_MIN = 10;
export const REG_REASON_MAX = 300;
export const MANUAL_REASON_MIN = 5;
export const MANUAL_REASON_MAX = 200;
export const WAIVER_REASON_MIN = 10;
export const WAIVER_REASON_MAX = 200;
export const REOPEN_REASON_MIN = 10;
export const REOPEN_REASON_MAX = 200;

export interface RegInput {
  date: string;
  today: string;
  windowDays: number;
  usedThisMonth: number;
  limit: number;
  locked: boolean;
  inTime: string | null;
  outTime: string | null;
  /** The day is a working day for the person. */
  working: boolean;
}

export interface RegProblem {
  code: 'REG_FUTURE' | 'REG_WINDOW' | 'REG_LIMIT' | 'MONTH_LOCKED' | 'REG_NOT_WORKING' | 'REG_EMPTY' | 'REG_ORDER';
  field?: string;
  message: string;
}

/** The first problem of a missed-punch request, or null. */
export function regProblem(i: RegInput): RegProblem | null {
  if (!i.inTime && !i.outTime) return { code: 'REG_EMPTY', field: 'inTime', message: 'Give the In time, the Out time, or both.' };
  if (i.inTime && !TIME_RE.test(i.inTime)) return { code: 'REG_EMPTY', field: 'inTime', message: 'Use a time like 09:30.' };
  if (i.outTime && !TIME_RE.test(i.outTime)) return { code: 'REG_EMPTY', field: 'outTime', message: 'Use a time like 17:30.' };
  if (i.inTime && i.outTime && toMin(i.inTime) >= toMin(i.outTime)) return { code: 'REG_ORDER', field: 'outTime', message: 'The Out time must be after the In time.' };
  if (i.date > i.today) return { code: 'REG_FUTURE', field: 'date', message: 'Pick today or an earlier day.' };
  if (daysBetween(i.date, i.today) > i.windowDays) return { code: 'REG_WINDOW', field: 'date', message: `Missed punches can be sent within ${i.windowDays} days. Ask HR.` };
  if (i.locked) return { code: 'MONTH_LOCKED', field: 'date', message: 'This month is closed. Ask HR.' };
  if (!i.working) return { code: 'REG_NOT_WORKING', field: 'date', message: 'This day is a holiday or a weekly off.' };
  if (i.usedThisMonth >= i.limit) return { code: 'REG_LIMIT', message: i.limit === 0 ? 'Missed punches cannot be sent. Ask HR.' : i.limit === 2 ? 'You have used both regularisations for this month. Ask HR.' : `You have used all ${i.limit} regularisations for this month. Ask HR.` };
  return null;
}

/* ---------- months and the lock (R45) ---------- */

export const monthOf = (date: string): string => date.slice(0, 7);
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;
export const monthLabel = (month: string): string => `${MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? ''} ${month.slice(0, 4)}`;
export const monthFirst = (month: string): string => `${month}-01`;
export const nextMonth = (month: string): string => {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};
export const monthLast = (month: string): string => addDaysIso(monthFirst(nextMonth(month)), -1);
export const daysInMonth = (month: string): number => Number(monthLast(month).slice(8, 10));
export const prevMonth = (month: string): string => monthOf(addDaysIso(monthFirst(month), -1));

/** The date a month locks by itself: the cut-off day of the next month (R45). */
export const autoLockDate = (month: string, cutoffDay: number): string => `${nextMonth(month)}-${String(cutoffDay).padStart(2, '0')}`;

export const BLOCKER_KINDS = ['not_punched', 'out_missing', 'needs_review', 'leave_pending', 'regularisation_pending'] as const;
export type BlockerKind = (typeof BLOCKER_KINDS)[number];
export const BLOCKER_LABELS: Record<BlockerKind, string> = {
  not_punched: 'Not punched',
  out_missing: 'Out missing',
  needs_review: 'Punch waiting for review',
  leave_pending: 'Leave waiting for a decision',
  regularisation_pending: 'Missed punch waiting for a decision',
};

export const MONTH_LOCKED_TEXT = (month: string): string => `${monthLabel(month)} is closed. Ask HR to reopen it.`;

/* ---------- the payroll month (section 5) ---------- */

export interface PayrollFacts {
  monthDays: number;
  /** Days of approved leave Without pay. */
  lwpLeave: number;
  /** Working days marked Absent and not covered by approved leave. */
  absent: number;
  /** Late-rule deductions charged as salary (0.5 day each). */
  lateLwp: number;
}

export interface PayrollResult {
  lopDays: number;
  paidDays: number;
  text: string;
}

/** Loss of pay and paid days: September with 2 approved LWP and 1 Absent gives 3 LOP and "27/30". */
export function payrollOf(f: PayrollFacts): PayrollResult {
  const lop = Math.round((f.lwpLeave + f.absent + f.lateLwp) * 2) / 2;
  const paid = Math.max(0, f.monthDays - lop);
  return { lopDays: lop, paidDays: paid, text: `${paid}/${f.monthDays}` };
}

/* ---------- the device file (R39) ---------- */

export const IMPORT_MAX_ROWS = 5000;
export const SHIFT_WINDOW_WARN_PERCENT = 10;

export interface CsvRow {
  line: number;
  deviceUserId: string;
  /** yyyy-mm-dd */
  date: string;
  /** Minutes since midnight and the seconds part, for the exact time. */
  minutes: number;
  seconds: number;
  direction: 'in' | 'out' | 'unknown';
}
export interface CsvProblem {
  line: number;
  message: string;
}

const HEAD_RE = /device\s*user\s*id/i;
const STAMP_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/;

/** Reads the device export: Device user ID, Date time `dd/mm/yyyy HH:mm:ss`, Direction (optional). */
export function parseDeviceCsv(text: string): { rows: CsvRow[]; problems: CsvProblem[]; tooMany: boolean } {
  const lines = (text.startsWith('﻿') ? text.slice(1) : text).split(/\r?\n/);
  const rows: CsvRow[] = [];
  const problems: CsvProblem[] = [];
  let n = 0;
  lines.forEach((raw, idx) => {
    const line = idx + 1;
    if (raw.trim() === '') return;
    const cells = raw.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    if (idx === 0 && HEAD_RE.test(raw)) return;
    n += 1;
    if (n > IMPORT_MAX_ROWS) return;
    const [uid, stamp, dir] = cells;
    if (!uid || uid.length > 20) {
      problems.push({ line, message: 'Device user ID is missing or longer than 20 characters.' });
      return;
    }
    const m = STAMP_RE.exec(stamp ?? '');
    if (!m) {
      problems.push({ line, message: 'Date time must look like 14/10/2026 09:31:05.' });
      return;
    }
    const [, dd, mm, yyyy, hh, mi, ss] = m;
    const day = Number(dd);
    const mon = Number(mm);
    const hour = Number(hh);
    if (mon < 1 || mon > 12 || day < 1 || day > 31 || hour > 23 || Number(mi) > 59 || Number(ss ?? 0) > 59) {
      problems.push({ line, message: 'This date or time does not exist.' });
      return;
    }
    const date = `${yyyy}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const d = (dir ?? '').toLowerCase();
    const direction = d === 'in' || d === 'i' || d === 'check-in' ? 'in' : d === 'out' || d === 'o' || d === 'check-out' ? 'out' : 'unknown';
    rows.push({ line, deviceUserId: uid, date, minutes: hour * 60 + Number(mi), seconds: Number(ss ?? 0), direction });
  });
  return { rows, problems, tooMany: n > IMPORT_MAX_ROWS };
}

/** Whether a punch time falls outside the shift window by more than 6 hours either side (the dry-run warning). */
export const outsideShiftWindow = (minutes: number, shift: ShiftFacts): boolean => minutes < toMin(shift.reportTime) - 360 || minutes > toMin(shift.endTime) + 360;

/* ---------- exports ---------- */

export const REGISTER_CODES: Record<DayStatus, string> = {
  Present: 'P',
  Late: 'L',
  'Half day': 'H',
  'Not punched': 'NP',
  Absent: 'A',
  'On leave': 'LV',
  'Leave pending': 'LP',
  'On duty': 'OD',
  'Not yet': '',
  'No shift': '',
};

export const csvCell = (v: string | number): string => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
