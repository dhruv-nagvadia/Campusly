/**
 * Flow 13b student attendance rules: statuses, the three edit windows, the percentage and its rounding, states and the margin.
 * Pure functions shared by the screens and the mock server.
 * Brief: docs/flows/13-attendance-leave-proxy/0-requirements-student-attendance.md sections 3 and 4 (R1 to R21).
 */
import { isPrePrimary, type ClassKey } from './school';

/* ---------- statuses ---------- */

/** Present has no row: a register stores only the exceptions (decision D1). */
export const ENTRY_STATUSES = ['A', 'L', 'H', 'LV'] as const;
export type EntryStatus = (typeof ENTRY_STATUSES)[number];
export type DayStatus = 'P' | EntryStatus;
export const STATUS_LABELS: Record<DayStatus, string> = { P: 'Present', A: 'Absent', L: 'Late', H: 'Half day', LV: 'Leave' };
/** Statuses a person may choose in a register. Leave is only ever set from an approved student leave (a later part). */
export const MARKABLE: readonly DayStatus[] = ['P', 'A', 'L', 'H'];

/** One tap moves Present, Absent, Late, Half day, Present. A child pre-filled as Leave goes Leave, Present, Absent, Late, Half day (R9). */
export function nextStatus(s: DayStatus): DayStatus {
  switch (s) {
    case 'LV':
      return 'P';
    case 'P':
      return 'A';
    case 'A':
      return 'L';
    case 'L':
      return 'H';
    default:
      return 'P';
  }
}

export const REMARK_MAX = 100;
export const REASON_MIN = 5;
export const REASON_MAX = 200;
export const MAX_CORRECTION_LINES = 10;
export const FREEZE_REASON_MIN = 5;
export const FREEZE_REASON_MAX = 200;

export const CORRECTION_KINDS = ['change', 'missed_day', 'leave_conversion'] as const;
export type CorrectionKind = (typeof CORRECTION_KINDS)[number];
export const CORRECTION_KIND_LABELS: Record<CorrectionKind, string> = { change: 'Change', missed_day: 'Missed day', leave_conversion: 'Leave conversion' };

export const MARKER_KINDS = ['class', 'co_class', 'covering', 'office', 'subject'] as const;
export type MarkerKind = (typeof MARKER_KINDS)[number];
export const MARKER_LABELS: Record<MarkerKind, string> = { class: 'Class teacher', co_class: 'Co-class teacher', covering: 'Covering teacher', office: 'Office', subject: 'Subject teacher' };

export const HISTORY_KINDS = ['first', 'edit', 'late_edit', 'correction', 'leave'] as const;
export type HistoryKind = (typeof HISTORY_KINDS)[number];
export const HISTORY_LABELS: Record<HistoryKind, string> = { first: 'First', edit: 'Edit', late_edit: 'Late edit', correction: 'Correction', leave: 'Leave' };

/* ---------- rules ---------- */

export const ATTENDANCE_GROUPS = ['pre_primary', 'primary', 'upper'] as const;
export type AttendanceGroup = (typeof ATTENDANCE_GROUPS)[number];
export const ATTENDANCE_GROUP_LABELS: Record<AttendanceGroup, string> = { pre_primary: 'Pre-primary', primary: 'Primary', upper: 'Middle and Secondary' };
export const ATTENDANCE_GROUP_HINTS: Record<AttendanceGroup, string> = { pre_primary: 'Nursery to Sr KG', primary: 'Classes 1 to 5', upper: 'Classes 6 to 12' };

const PRIMARY_KEYS: readonly ClassKey[] = ['1', '2', '3', '4', '5'];
export const attendanceGroupOf = (key: ClassKey): AttendanceGroup => (isPrePrimary(key) ? 'pre_primary' : PRIMARY_KEYS.includes(key) ? 'primary' : 'upper');

export const ALERT_TARGETS = ['all', 'primary'] as const;
export type AlertTarget = (typeof ALERT_TARGETS)[number];

export interface AttendanceRules {
  /** HH:MM */
  cutoff: string;
  /** Changes after the day need the Principal's approval. */
  approval: boolean;
  /** Direct edit days when the approval switch is off. */
  directDays: number;
  minPercent: number;
  warnPercent: number;
  /** The state (OK, Watch, Below) is shown only after this many marked days. */
  minDays: number;
  /** HH:MM: Absent alerts are due from this time (13c). */
  alertTime: string;
  alertTo: AlertTarget;
  /** Follow-up after this many absent working days in a row, the second level and the review level. */
  followDays: number;
  followLevel2: number;
  followLevel3: number;
  /** Working days within which the parent must be called. */
  followCallDays: number;
  /** Approved leave days count as absent days for the follow-up. */
  followCountsLeave: boolean;
  /** Approved leave counts as present in the percentage. */
  leaveCountsPresent: boolean;
  /** A leave of more than this many working days needs the Principal after the class teacher. */
  longLeaveDays: number;
  /** A parent may explain an absence up to this many days afterwards (0 turns it off). */
  explainDays: number;
  /** A parent may apply for leave that starts today. */
  leaveToday: boolean;
  /** Warn when a child is Late this many times in a month (0 turns it off). Stored only: no message in 13c. */
  lateWarn: number;
  /** Groups whose attendance is taken period by period by the subject teachers (13f). Empty = daily by the class teacher. Pre-primary is never allowed. */
  periodGroups: AttendanceGroup[];
}

export const DEFAULT_RULES: AttendanceRules = {
  cutoff: '10:30',
  approval: true,
  directDays: 3,
  minPercent: 75,
  warnPercent: 80,
  minDays: 20,
  alertTime: '10:45',
  alertTo: 'all',
  followDays: 3,
  followLevel2: 7,
  followLevel3: 30,
  followCallDays: 2,
  followCountsLeave: false,
  leaveCountsPresent: false,
  longLeaveDays: 5,
  explainDays: 7,
  leaveToday: true,
  lateWarn: 5,
  periodGroups: [],
};

/** Rules saved before a field existed read as the default for it. */
export const withDefaultRules = (r: Partial<AttendanceRules> | undefined): AttendanceRules => ({ ...DEFAULT_RULES, ...(r ?? {}) });

export const RULE_LIMITS = {
  directDays: { min: 1, max: 30 },
  minPercent: { min: 1, max: 100 },
  minDays: { min: 5, max: 60 },
  followDays: { min: 2, max: 30 },
  followLevel2: { max: 60 },
  followLevel3: { max: 120 },
  followCallDays: { min: 1, max: 10 },
  longLeaveDays: { min: 1, max: 30 },
  explainDays: { min: 0, max: 30 },
  lateWarn: { min: 0, max: 31 },
} as const;

export const RULE_ERRORS = {
  cutoffFormat: 'Enter the time as HH:MM',
  cutoffRange: 'The cut-off must be between the school start and end time.',
  directDays: 'Enter whole days from 1 to 30',
  minPercent: 'Enter a whole number from 1 to 100',
  warnPercent: 'Warn level must be the minimum or more, up to 100.',
  minDays: 'Enter whole days from 5 to 60',
  alertFormat: 'Enter the time as HH:MM',
  alertRange: 'The alert time must be between the school start and end time.',
  followDays: 'Enter whole days from 2 to 30',
  followLevel2: 'Must be more than the first level, up to 60.',
  followLevel3: 'Must be more than the second level, up to 120.',
  followCallDays: 'Enter whole days from 1 to 10',
  longLeaveDays: 'Enter whole days from 1 to 30',
  explainDays: 'Enter whole days from 0 to 30',
  lateWarn: 'Enter a number from 0 to 31',
  periodGroups: 'Pre-primary attendance is always daily. Choose Primary or Middle and Secondary.',
} as const;

/** Groups that may switch to period-wise attendance. */
export const PERIOD_GROUPS: readonly AttendanceGroup[] = ['primary', 'upper'];

export const ALERT_BEFORE_CUTOFF_TEXT = 'Alerts may go out before teachers finish.';

export const timeOk = (v: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const minutesOf = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const timeBefore = (a: string, b: string): boolean => minutesOf(a) < minutesOf(b);
const wholeIn = (v: unknown, min: number, max: number): boolean => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** Field errors for a rule set (school timings come from Flow 4). */
export function rulesProblems(r: AttendanceRules, start: string, end: string): Record<string, string> {
  const e: Record<string, string> = {};
  if (!timeOk(r.cutoff)) e.cutoff = RULE_ERRORS.cutoffFormat;
  else if (!timeBefore(start, r.cutoff) || !timeBefore(r.cutoff, end)) e.cutoff = RULE_ERRORS.cutoffRange;
  if (!wholeIn(r.directDays, RULE_LIMITS.directDays.min, RULE_LIMITS.directDays.max)) e.directDays = RULE_ERRORS.directDays;
  if (!wholeIn(r.minPercent, RULE_LIMITS.minPercent.min, RULE_LIMITS.minPercent.max)) e.minPercent = RULE_ERRORS.minPercent;
  if (!wholeIn(r.warnPercent, r.minPercent, 100)) e.warnPercent = RULE_ERRORS.warnPercent;
  if (!wholeIn(r.minDays, RULE_LIMITS.minDays.min, RULE_LIMITS.minDays.max)) e.minDays = RULE_ERRORS.minDays;
  if (!timeOk(r.alertTime)) e.alertTime = RULE_ERRORS.alertFormat;
  else if (!timeBefore(start, r.alertTime) || !timeBefore(r.alertTime, end)) e.alertTime = RULE_ERRORS.alertRange;
  if (!wholeIn(r.followDays, RULE_LIMITS.followDays.min, RULE_LIMITS.followDays.max)) e.followDays = RULE_ERRORS.followDays;
  if (!wholeIn(r.followLevel2, r.followDays + 1, RULE_LIMITS.followLevel2.max)) e.followLevel2 = RULE_ERRORS.followLevel2;
  if (!wholeIn(r.followLevel3, r.followLevel2 + 1, RULE_LIMITS.followLevel3.max)) e.followLevel3 = RULE_ERRORS.followLevel3;
  if (!wholeIn(r.followCallDays, RULE_LIMITS.followCallDays.min, RULE_LIMITS.followCallDays.max)) e.followCallDays = RULE_ERRORS.followCallDays;
  if (!wholeIn(r.longLeaveDays, RULE_LIMITS.longLeaveDays.min, RULE_LIMITS.longLeaveDays.max)) e.longLeaveDays = RULE_ERRORS.longLeaveDays;
  if (!wholeIn(r.explainDays, RULE_LIMITS.explainDays.min, RULE_LIMITS.explainDays.max)) e.explainDays = RULE_ERRORS.explainDays;
  if (!wholeIn(r.lateWarn, RULE_LIMITS.lateWarn.min, RULE_LIMITS.lateWarn.max)) e.lateWarn = RULE_ERRORS.lateWarn;
  if (!Array.isArray(r.periodGroups) || r.periodGroups.some((g) => !PERIOD_GROUPS.includes(g)) || new Set(r.periodGroups).size !== r.periodGroups.length) e.periodGroups = RULE_ERRORS.periodGroups;
  return e;
}

/** An alert time before the cut-off needs a confirmation: the teachers may not have finished. */
export const alertBeforeCutoff = (r: Pick<AttendanceRules, 'alertTime'>, cutoff: string): boolean => timeOk(r.alertTime) && timeOk(cutoff) && timeBefore(r.alertTime, cutoff);

/** The sentence under the form: what the rules mean in plain words. */
export function rulesPreview(r: AttendanceRules, group: string): string {
  const edits = r.approval ? 'From the next day the Principal approves changes.' : `For ${r.directDays} ${r.directDays === 1 ? 'day' : 'days'} after the date a marker can still change it directly.`;
  return `The register of ${group} closes for free edits at ${r.cutoff}. A change after that is saved with a note. ${edits} Parents of absent children are alerted at ${r.alertTime}. A child below ${r.minPercent} percent is Below, up to ${r.warnPercent} percent is Watch.`;
}

/* ---------- windows (R10, R11) ---------- */

export const WINDOWS = ['free', 'same_day', 'direct', 'locked', 'frozen'] as const;
export type RegisterWindow = (typeof WINDOWS)[number];

export interface WindowInput {
  date: string;
  today: string;
  /** Local time now, HH:MM. */
  nowTime: string;
  cutoff: string;
  approval: boolean;
  directDays: number;
  /** The latest freeze date that covers this division, if any. */
  frozenUntil: string | null;
  daysBack: number;
}

/**
 * Free until the cut-off, Same day to 23:59, then Locked. With the approval switch off a locked register is Direct for the set number of days.
 * A frozen date refuses everything.
 */
export function windowOf(i: WindowInput): RegisterWindow {
  if (i.frozenUntil && i.date <= i.frozenUntil) return 'frozen';
  if (i.date === i.today) return timeBefore(i.nowTime, i.cutoff) ? 'free' : 'same_day';
  if (!i.approval && i.daysBack <= i.directDays) return 'direct';
  return 'locked';
}

/** The line under the title of a register. */
export function windowText(w: RegisterWindow, p: { cutoff: string; markedAt?: string; markedBy?: string; frozenText?: string }): string {
  switch (w) {
    case 'free':
      return p.markedAt ? `Marked at ${p.markedAt}${p.markedBy ? ` by ${p.markedBy}` : ''}. You can change it until ${p.cutoff}.` : `Not marked. Cut-off is ${p.cutoff}.`;
    case 'same_day':
      return 'The cut-off has passed. Changes now are logged.';
    case 'direct':
      return 'This register is from an earlier day. Changes are logged.';
    case 'frozen':
      return p.frozenText ?? 'Attendance for this date is locked by the Principal.';
    default:
      return 'This register is locked. Request a correction to change it.';
  }
}

/* ---------- counts and messages ---------- */

export interface Counts {
  total: number;
  present: number;
  absent: number;
  late: number;
  half: number;
  leave: number;
}

/** Present = total - absent - leave. Late and Half day count as present in the counters (R2). */
export function countsOf(total: number, entries: readonly { status: EntryStatus }[]): Counts {
  let absent = 0;
  let late = 0;
  let half = 0;
  let leave = 0;
  for (const e of entries) {
    if (e.status === 'A') absent++;
    else if (e.status === 'L') late++;
    else if (e.status === 'H') half++;
    else leave++;
  }
  return { total, present: total - absent - leave, absent, late, half, leave };
}

export const submitLabel = (c: Counts): string => `Submit · ${c.present} present, ${c.absent} absent`;

/** The line after saving (R8). */
export function savedMessage(label: string, c: Counts): string {
  return c.absent === 0 ? 'Full attendance!' : `${label}: ${c.present} present, ${c.absent} absent.`;
}

/* ---------- percentage (R18 to R21) ---------- */

export interface Tally {
  /** Working days with a submitted register for the child. */
  marked: number;
  absent: number;
  leave: number;
  half: number;
  late: number;
}

export const EMPTY_TALLY: Tally = { marked: 0, absent: 0, leave: 0, half: 0, late: 0 };

export function addTally(a: Tally, b: Tally): Tally {
  return { marked: a.marked + b.marked, absent: a.absent + b.absent, leave: a.leave + b.leave, half: a.half + b.half, late: a.late + b.late };
}

/** Days lost for the margin and the percentage: absent, leave (unless it counts as present) and half of each half day. */
export const lostDays = (t: Tally, leaveCountsPresent: boolean): number => t.absent + (leaveCountsPresent ? 0 : t.leave) + t.half / 2;

/** Present equivalent = marked days minus absent minus leave minus half of the half days. Late counts as present. */
export const presentEquivalent = (t: Tally, leaveCountsPresent = false): number => t.marked - lostDays(t, leaveCountsPresent);

/** The exact fraction (0 to 100), or null when no day is marked: never 0 percent. */
export const exactPercent = (t: Tally, leaveCountsPresent = false): number | null => (t.marked <= 0 ? null : (presentEquivalent(t, leaveCountsPresent) / t.marked) * 100);

/** Shown to one decimal, cut down and never rounded up (R19): 74.96 shows 74.9. */
export function percentText(p: number | null): string {
  if (p === null) return '–';
  const cut = Math.floor(p * 10 + 1e-9) / 10;
  return `${cut.toFixed(1)}%`;
}

export const ATT_STATES = ['ok', 'watch', 'below'] as const;
export type AttState = (typeof ATT_STATES)[number];
export const ATT_STATE_LABELS: Record<AttState, string> = { ok: 'OK', watch: 'Watch', below: 'Below' };

/** OK at or above the warn level, Watch from the minimum up to it, Below under the minimum; nothing before the minimum number of marked days (R20). */
export function stateOf(p: number | null, marked: number, rules: Pick<AttendanceRules, 'minPercent' | 'warnPercent' | 'minDays'>): AttState | null {
  if (p === null || marked < rules.minDays) return null;
  if (p < rules.minPercent) return 'below';
  return p < rules.warnPercent ? 'watch' : 'ok';
}

/** Days that can still be missed = floor(school days x (1 - minimum / 100)) - days already lost, never below 0 (R20). */
export const daysCanMiss = (schoolDays: number, minPercent: number, lost: number): number => Math.max(0, Math.floor((schoolDays * (100 - minPercent)) / 100 + 1e-9) - Math.ceil(lost - 1e-9));

export const missText = (n: number, minPercent: number): string => (n <= 0 ? 'No more days can be missed.' : `${n} more ${n === 1 ? 'day' : 'days'} can be missed to stay at ${minPercent} percent.`);

/* ---------- ids and dates ---------- */

export const registerIdOf = (divisionId: string, date: string): string => `reg_${divisionId}_${date}`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dateLabel = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ''} ${iso.slice(0, 4)}`;
export const dayMonthLabel = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ''}`;
export const monthLabel = (ym: string): string => `${MONTHS_FULL[Number(ym.slice(5, 7)) - 1] ?? ''} ${ym.slice(0, 4)}`;
export const monthOf = (iso: string): string => iso.slice(0, 7);
export const timeLabel = (hhmm: string): string => hhmm;

export const CORRECTION_NO_LINES = 'Add at least one student.';
export const SAME_STATUS_TEXT = 'This is already the status.';
export const NO_MARK_TEXT = (label: string): string => `Only the class teacher of ${label} marks attendance.`;
export const NO_ACCESS_TEXT = 'Your role cannot open attendance.';
export const HOLIDAY_TEXT = (why: string): string => `No school today: ${why}.`;
