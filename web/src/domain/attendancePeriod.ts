/**
 * Flow 13f period-wise attendance and the opening totals: statuses of a period, the subject percentage, ids, texts and the checks of
 * one opening-import row. Pure functions shared by the screens and the mock server.
 * Brief: docs/flows/13-attendance-leave-proxy/0-requirements-student-attendance.md (R14, R18 and R19, 3.11, screens 17 to 19, Q2, Q3, Q27).
 */
import { attendanceGroupOf, exactPercent, percentText, type AttendanceRules } from './attendance';
import type { ClassKey } from './school';

/* ---------- statuses ---------- */

/** Present has no row. A period has no half day: a child is in the room or not (Absent, Late) or on approved leave. */
export const PERIOD_STATUSES = ['A', 'L', 'LV'] as const;
export type PeriodStatus = (typeof PERIOD_STATUSES)[number];
export type PeriodDayStatus = 'P' | PeriodStatus;
export const PERIOD_STATUS_LABELS: Record<PeriodDayStatus, string> = { P: 'Present', A: 'Absent', L: 'Late', LV: 'Leave' };
/** What a teacher may choose. Leave comes only from an approved student leave. */
export const PERIOD_MARKABLE: readonly PeriodDayStatus[] = ['P', 'A', 'L'];

/** One tap moves Present, Absent, Late, Present. A child pre-filled as Leave goes Leave, Present, Absent, Late. */
export function nextPeriodStatus(s: PeriodDayStatus): PeriodDayStatus {
  switch (s) {
    case 'LV':
      return 'P';
    case 'P':
      return 'A';
    case 'A':
      return 'L';
    default:
      return 'P';
  }
}

export const periodRegisterIdOf = (divisionId: string, date: string, slot: string): string => `preg_${divisionId}_${date}_${slot}`;

/** A division takes attendance period by period when the rules switched its group on. Pre-primary is never period-wise. */
export const periodWiseFor = (rules: Pick<AttendanceRules, 'periodGroups'>, key: ClassKey): boolean => {
  const g = attendanceGroupOf(key);
  return g !== 'pre_primary' && rules.periodGroups.includes(g);
};

/* ---------- subject-wise percentage ---------- */

export interface SubjectTally {
  /** Periods of the subject that a register covers for the child. */
  marked: number;
  absent: number;
  leave: number;
  late: number;
}

export const EMPTY_SUBJECT_TALLY: SubjectTally = { marked: 0, absent: 0, leave: 0, late: 0 };

export const addSubjectTally = (a: SubjectTally, b: SubjectTally): SubjectTally => ({ marked: a.marked + b.marked, absent: a.absent + b.absent, leave: a.leave + b.leave, late: a.late + b.late });

/** Same rule as the daily percentage: absent (and leave unless it counts as present) are lost, late counts as present, cut down to one decimal, a dash when nothing is marked. */
export const subjectPercent = (t: SubjectTally, leaveCountsPresent: boolean): number | null => exactPercent({ ...t, half: 0 }, leaveCountsPresent);
export const subjectPercentText = (t: SubjectTally, leaveCountsPresent: boolean): string => percentText(subjectPercent(t, leaveCountsPresent));

/* ---------- texts ---------- */

export const PERIOD_WISE_TEXT = (label: string): string => `${label} takes attendance period by period. Open My periods and mark your period.`;
export const PERIOD_NOT_YOURS_TEXT = (label: string, slot: string): string => `Only the teacher of ${label} ${slot}, the teacher covering it, or the office marks this period.`;
export const PERIOD_NO_CLASS_TEXT = (label: string, slot: string): string => `${label} has no period ${slot} on this date.`;
export const PERIOD_OFF_TEXT = (label: string): string => `${label} takes attendance daily. Period registers are off for it.`;
export const PERIOD_PAST_TEXT = 'A period register can be changed on the same day only. Ask the class teacher or the Principal to correct the day.';

/* ---------- the opening totals (Q27) ---------- */

export interface OpeningRowInput {
  admissionNo: string;
  asOf: string;
  marked: number;
  absent: number;
  leave: number;
  half: number;
  late: number;
}

export const OPENING_LIMITS = { marked: { min: 0, max: 366 } } as const;

export const OPENING_ERRORS = {
  admissionNo: 'Enter the admission number',
  unknownStudent: 'No student with this admission number in the school',
  notInYear: 'This student is not in a class this year',
  asOfFormat: 'Enter the date as YYYY-MM-DD',
  asOfRange: 'The date must be inside the academic year and not in the future',
  whole: 'Enter a whole number from 0 up',
  marked: 'Enter whole days from 0 to 366',
  tooMany: 'Absent, leave and half days together cannot be more than the marked days',
  late: 'Late days cannot be more than the days the child was present',
  twice: 'This student is listed twice',
  registers: 'A register of this year already exists on or before this date. Opening totals are for days before the first register.',
} as const;

const isoOk = (v: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const wholeFrom = (v: unknown, min: number, max: number): boolean => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** Field errors of one opening row (the date is checked against the year and today by the caller's range). */
export function openingRowProblems(r: OpeningRowInput, year: { start: string; end: string }, today: string): Record<string, string> {
  const e: Record<string, string> = {};
  if (!r.admissionNo.trim()) e.admissionNo = OPENING_ERRORS.admissionNo;
  if (!isoOk(r.asOf)) e.asOf = OPENING_ERRORS.asOfFormat;
  else if (r.asOf < year.start || r.asOf > year.end || r.asOf > today) e.asOf = OPENING_ERRORS.asOfRange;
  if (!wholeFrom(r.marked, OPENING_LIMITS.marked.min, OPENING_LIMITS.marked.max)) e.marked = OPENING_ERRORS.marked;
  for (const k of ['absent', 'leave', 'half', 'late'] as const) if (!wholeFrom(r[k], 0, OPENING_LIMITS.marked.max)) e[k] = OPENING_ERRORS.whole;
  if (!e.marked && !e.absent && !e.leave && !e.half && r.absent + r.leave + r.half > r.marked) e.absent = OPENING_ERRORS.tooMany;
  if (!e.marked && !e.absent && !e.leave && !e.half && !e.late && r.late > r.marked - r.absent - r.leave) e.late = OPENING_ERRORS.late;
  return e;
}

export const OPENING_COLUMNS = ['Admission No', 'As of', 'Marked days', 'Absent', 'Leave', 'Half day', 'Late'] as const;
