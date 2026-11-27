import type { WeekDay } from './school';

/**
 * Flow 6 rules for academic years and the school calendar. Pure functions: the screens and the mock
 * server use the same ones. Dates are plain "yyyy-mm-dd" text (India dates, no time zone).
 * Brief: docs/flows/6-academic-year-classes-subjects/0-requirements.md
 */

/* ---------- dates ---------- */

const DAY_MS = 86_400_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const isIsoDate = (v: string): boolean => {
  if (!DATE_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

const toMs = (iso: string): number => new Date(`${iso}T00:00:00Z`).getTime();
const toIso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export const addDaysIso = (iso: string, days: number): string => toIso(toMs(iso) + days * DAY_MS);

/** Whole days from `a` to `b` (b - a). */
export const daysBetween = (a: string, b: string): number => Math.round((toMs(b) - toMs(a)) / DAY_MS);

/** Every date from `from` to `to`, both included. */
export function eachDate(from: string, to: string): string[] {
  const out: string[] = [];
  const n = daysBetween(from, to);
  for (let i = 0; i <= n; i++) out.push(addDaysIso(from, i));
  return out;
}

/** 0 = Sunday ... 6 = Saturday. */
export const weekdayOf = (iso: string): number => new Date(`${iso}T00:00:00Z`).getUTCDay();

const WEEKDAY_NAMES: Record<number, WeekDay> = { 0: 'Sun', 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat' };
export const weekDayName = (iso: string): WeekDay => WEEKDAY_NAMES[weekdayOf(iso)] ?? 'Sun';

/** The first day of the month after `iso`'s month is not needed; this gives "2026-10-01" for any day of October 2026. */
export const monthStart = (iso: string): string => `${iso.slice(0, 7)}-01`;

export function addMonthsIso(iso: string, months: number): string {
  const d = new Date(`${monthStart(iso)}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return toIso(d.getTime());
}

/* ---------- the year ---------- */

export const YEAR_STATUSES = ['upcoming', 'current', 'closed'] as const;
export type YearStatus = (typeof YEAR_STATUSES)[number];
export const YEAR_STATUS_LABELS: Record<YearStatus, string> = { upcoming: 'Upcoming', current: 'Current', closed: 'Closed' };

/** "2026-27": the start year, a dash and the last two digits of the next year. */
export function yearName(start: string): string {
  const y = Number(start.slice(0, 4));
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}

export const MIN_YEAR_DAYS = 30;
export const MAX_YEAR_MONTHS = 24;
/** A year of 10 to 13 months is normal; anything else must be confirmed. */
export const NORMAL_YEAR_MONTHS = { min: 10, max: 13 } as const;

export const yearMonths = (start: string, end: string): number => (daysBetween(start, end) + 1) / 30.4375;

export const yearLengthIsNormal = (start: string, end: string): boolean => {
  const m = yearMonths(start, end);
  return m >= NORMAL_YEAR_MONTHS.min && m <= NORMAL_YEAR_MONTHS.max;
};

export const yearLengthTooLong = (start: string, end: string): boolean => yearMonths(start, end) > MAX_YEAR_MONTHS;

export function yearLengthText(start: string, end: string): string {
  const months = Math.round(yearMonths(start, end) * 10) / 10;
  return `${months} months`;
}

/**
 * Dates suggested for a new year: the day after the last year ends, one year long. Without any year,
 * the next start month (April or June) that is not in the past.
 */
export function suggestedYear(lastEnd: string | null, startMonth: number, today: string): { start: string; end: string } {
  let start: string;
  if (lastEnd) {
    start = addDaysIso(lastEnd, 1);
  } else {
    const year = Number(today.slice(0, 4));
    const thisYear = `${year}-${String(startMonth).padStart(2, '0')}-01`;
    start = thisYear <= today ? thisYear : `${year - 1}-${String(startMonth).padStart(2, '0')}-01`;
  }
  const end = addDaysIso(addMonthsIso(start, 12), -1);
  return { start, end };
}

/* ---------- terms ---------- */

export interface TermInput {
  name: string;
  start: string;
  end: string;
}

export const MAX_TERMS = 6;
export const TERM_NAME_MAX = 30;

/** Two terms that split the year in the middle. */
export function defaultTerms(start: string, end: string): TermInput[] {
  const total = daysBetween(start, end);
  if (total < 1) return [{ name: 'Term 1', start, end }];
  const mid = addDaysIso(start, Math.floor(total / 2));
  return [
    { name: 'Term 1', start, end: mid },
    { name: 'Term 2', start: addDaysIso(mid, 1), end },
  ];
}

export const TERM_ERRORS = {
  name: 'Enter the term name',
  nameLong: `Use ${TERM_NAME_MAX} characters or fewer`,
  nameDuplicate: 'Two terms cannot have the same name',
  date: 'Enter a valid date',
  endBeforeStart: 'Must be after the start date',
  outside: 'Must be inside the year',
  none: 'Add at least one term',
  tooMany: `Use ${MAX_TERMS} terms or fewer`,
} as const;

/** Problems per field, keyed "terms.0.start" ... "terms.1.name", or "terms" for the list. Empty when fine. */
export function termProblems(yearStart: string, yearEnd: string, terms: readonly TermInput[]): Record<string, string> {
  const out: Record<string, string> = {};
  if (terms.length === 0) {
    out.terms = TERM_ERRORS.none;
    return out;
  }
  if (terms.length > MAX_TERMS) out.terms = TERM_ERRORS.tooMany;
  const seen = new Set<string>();
  terms.forEach((t, i) => {
    const key = `terms.${i}`;
    const name = t.name.trim();
    if (!name) out[`${key}.name`] = TERM_ERRORS.name;
    else if (name.length > TERM_NAME_MAX) out[`${key}.name`] = TERM_ERRORS.nameLong;
    else if (seen.has(name.toLowerCase())) out[`${key}.name`] = TERM_ERRORS.nameDuplicate;
    seen.add(name.toLowerCase());
    if (!isIsoDate(t.start)) out[`${key}.start`] = TERM_ERRORS.date;
    if (!isIsoDate(t.end)) out[`${key}.end`] = TERM_ERRORS.date;
    if (isIsoDate(t.start) && isIsoDate(t.end)) {
      if (t.end < t.start) out[`${key}.end`] = TERM_ERRORS.endBeforeStart;
      if (isIsoDate(yearStart) && t.start < yearStart) out[`${key}.start`] = TERM_ERRORS.outside;
      if (isIsoDate(yearEnd) && t.end > yearEnd) out[`${key}.end`] = TERM_ERRORS.outside;
    }
  });
  // Order and overlap: sorted by start, each term must start after the one before ends.
  const order = terms.map((t, i) => ({ t, i })).filter(({ t }) => isIsoDate(t.start) && isIsoDate(t.end));
  order.sort((a, b) => a.t.start.localeCompare(b.t.start));
  for (let k = 1; k < order.length; k++) {
    const prev = order[k - 1];
    const cur = order[k];
    if (prev && cur && cur.t.start <= prev.t.end) {
      out[`terms.${cur.i}.start`] ??= `${cur.t.name.trim() || 'This term'} must start after ${prev.t.name.trim() || 'the term before'} ends`;
    }
  }
  return out;
}

/* ---------- working days ---------- */

export const SATURDAY_RULES = ['all_half_day', 'second_fourth_off', 'all_working', 'all_off'] as const;
export type SaturdayRule = (typeof SATURDAY_RULES)[number];
export const SATURDAY_RULE_LABELS: Record<SaturdayRule, string> = {
  all_half_day: 'All Saturdays working, half day',
  second_fourth_off: '2nd and 4th Saturday off',
  all_working: 'All Saturdays working',
  all_off: 'All Saturdays off',
};

/** Days a school can pick: Monday to Friday. Saturday follows the Saturday rule and Sunday is always off. */
export const PICKABLE_WORK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const satisfies readonly WeekDay[];
export const WORK_DAYS_ERROR = 'Pick at least one working day';

/** A school that works on Saturday starts with "All Saturdays working, half day" (user, 2026-10-17), otherwise "All Saturdays off". */
export const defaultSaturdayRule = (schoolDays: readonly WeekDay[]): SaturdayRule => (schoolDays.includes('Sat') ? 'all_half_day' : 'all_off');

/** Monday to Friday part of a school's working days. */
export const weekdaysOf = (days: readonly WeekDay[]): WeekDay[] => PICKABLE_WORK_DAYS.filter((d) => days.includes(d));

/** "1st Saturday" ... "5th Saturday": which Saturday of its month a date is. */
export const saturdayNumber = (iso: string): number => Math.ceil(Number(iso.slice(8, 10)) / 7);

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th'];

export type DayKind =
  | { kind: 'working'; half?: boolean }
  | { kind: 'weekly_off'; label: string };

/** Whether a date is a normal working day for this calendar, ignoring holidays. */
export function dayKindOf(date: string, workDays: readonly WeekDay[], rule: SaturdayRule): DayKind {
  const w = weekdayOf(date);
  if (w === 0) return { kind: 'weekly_off', label: 'Weekly off' };
  if (w === 6) {
    if (rule === 'all_off') return { kind: 'weekly_off', label: 'Weekly off' };
    if (rule === 'second_fourth_off') {
      const n = saturdayNumber(date);
      if (n === 2 || n === 4) return { kind: 'weekly_off', label: `${ORDINALS[n - 1]} Saturday` };
    }
    return rule === 'all_half_day' ? { kind: 'working', half: true } : { kind: 'working' };
  }
  return workDays.includes(WEEKDAY_NAMES[w] ?? 'Sun') ? { kind: 'working' } : { kind: 'weekly_off', label: 'Weekly off' };
}

export const isWorkingDate = (date: string, workDays: readonly WeekDay[], rule: SaturdayRule): boolean => dayKindOf(date, workDays, rule).kind === 'working';

/** Days from start to end that are working days and not a holiday. */
export function countSchoolDays(start: string, end: string, workDays: readonly WeekDay[], rule: SaturdayRule, holidays: Iterable<string>): number {
  if (!isIsoDate(start) || !isIsoDate(end) || end < start) return 0;
  const off = new Set(holidays);
  let n = 0;
  for (const d of eachDate(start, end)) if (isWorkingDate(d, workDays, rule) && !off.has(d)) n++;
  return n;
}

/* ---------- holidays and events ---------- */

export const HOLIDAY_TYPES = ['national', 'state', 'school'] as const;
export type HolidayType = (typeof HOLIDAY_TYPES)[number];
export const HOLIDAY_TYPE_LABELS: Record<HolidayType, string> = { national: 'National', state: 'State', school: 'School' };
export const HOLIDAY_SOURCES = ['template', 'manual'] as const;
export type HolidaySource = (typeof HOLIDAY_SOURCES)[number];
export const HOLIDAY_SOURCE_LABELS: Record<HolidaySource, string> = { template: 'Gujarat list', manual: 'Added by the school' };

export const HOLIDAY_NAME_MAX = 60;
export const EVENT_NAME_MAX = 60;
export const EVENT_NOTE_MAX = 200;
/** A holiday range can cover at most a year. */
export const MAX_HOLIDAY_RANGE_DAYS = 366;

/** Working dates in a range, the days a range holiday creates one holiday for (brief 3b). */
export const workingDatesIn = (from: string, to: string, workDays: readonly WeekDay[], rule: SaturdayRule): string[] => eachDate(from, to).filter((d) => isWorkingDate(d, workDays, rule));

/* ---------- messages ---------- */

export const YEAR_CLOSED_TEXT = (name: string) => `${name} is closed. It is read-only.`;
export const YEAR_LENGTH_CONFIRM = (start: string, end: string) => `This year is ${yearLengthText(start, end)} long. A year is normally 10 to 13 months. Continue anyway?`;
export const REOPEN_REASON_MIN = 10;
export const REOPEN_REASON_MAX = 200;

/* ---------- classes, divisions, rooms ---------- */

export const DIVISION_NAME_MAX = 20;
export const CAPACITY_MIN = 1;
export const CAPACITY_MAX = 80;
export const DEFAULT_CAPACITY = 40;
export const DEFAULT_PRE_PRIMARY_CAPACITY = 25;
export const CAPACITY_ERROR = `Between ${CAPACITY_MIN} and ${CAPACITY_MAX}`;

/** "A", "B", ... "Z", "AA": the next free division letter after the ones in use (names compare without case). */
export function nextDivisionName(used: readonly string[]): string {
  const taken = new Set(used.map((n) => n.trim().toLowerCase()));
  for (let i = 0; i < 26 * 27; i++) {
    const name = i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(64 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
  return '';
}

export const ROOM_TYPES = ['classroom', 'lab', 'computer_lab', 'library', 'hall', 'ground', 'other'] as const;
export type RoomType = (typeof ROOM_TYPES)[number];
export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  classroom: 'Classroom',
  lab: 'Lab',
  computer_lab: 'Computer lab',
  library: 'Library',
  hall: 'Hall',
  ground: 'Ground',
  other: 'Other',
};
/** A lab is not offered as a home room unless the school ticks it. */
export const defaultCanBeHome = (type: RoomType): boolean => type === 'classroom';
export const ROOM_STATUSES = ['in_use', 'not_in_use'] as const;
export type RoomStatus = (typeof ROOM_STATUSES)[number];
export const ROOM_STATUS_LABELS: Record<RoomStatus, string> = { in_use: 'In use', not_in_use: 'Not in use' };
export const ROOM_NAME_MAX = 40;
export const ROOM_FLOOR_MAX = 40;
export const ROOM_CAPACITY_MAX = 2000;
export const ROOM_CAPACITY_ERROR = `Between 1 and ${ROOM_CAPACITY_MAX.toLocaleString('en-IN')}`;
export const ELECTIVE_NAME_MAX = 40;
