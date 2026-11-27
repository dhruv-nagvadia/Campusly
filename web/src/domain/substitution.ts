import { addDaysIso } from './academic';
import { mondayOf } from './timetable';

/**
 * Flow 13e (proxy and substitution): pure rules. Needs, candidates and the board are worked out on the mock server
 * (src/mock/substitutionService.ts) from these rules. Brief: docs/flows/13-attendance-leave-proxy/0-requirements-staff-leave-proxy.md
 * (3n, 3o, R47 to R60).
 */

export const STARTER_NOTE = 'Starter values. Confirm with your school.';

/** The slot label of a whole-day need (pre-primary has no period timetable). */
export const DAY_SLOT = 'DAY';
export const REG_SLOT = 'REG';

export const AWAY_SOURCES = ['Approved leave', 'Pending leave', 'Marked absent', 'Not punched', 'On duty'] as const;
export type AwaySource = (typeof AWAY_SOURCES)[number];

export const COVER_TYPES = ['Teacher', 'Merge', 'Library', 'PE or games', 'Supervised study'] as const;
export type CoverType = (typeof COVER_TYPES)[number];
export const FALLBACK_TYPES = ['Merge', 'Library', 'PE or games', 'Supervised study'] as const satisfies readonly CoverType[];
export type FallbackType = (typeof FALLBACK_TYPES)[number];

export const SUB_STATUSES = ['Assigned', 'Needs attention', 'Removed'] as const;
export type SubStatus = (typeof SUB_STATUSES)[number];

export const CANNOT_TAKE_REASONS = ['Lab practical', 'Exam correction duty', 'Meeting', 'Unwell', 'Other'] as const;
export type CannotTakeReason = (typeof CANNOT_TAKE_REASONS)[number];
export const CANNOT_TAKE_OTHER_MAX = 100;

export const ON_DUTY_KINDS = ['Exam duty', 'Training', 'Field trip', 'Meeting', 'Other'] as const;
export type OnDutyKind = (typeof ON_DUTY_KINDS)[number];
export const ON_DUTY_REASON_MIN = 5;
export const ON_DUTY_REASON_MAX = 200;

export const OVERRIDE_REASON_MIN = 10;
export const OVERRIDE_REASON_MAX = 200;
export const REMOVE_REASON_MIN = 5;
export const REMOVE_REASON_MAX = 200;
export const EXEMPT_REASON_MIN = 5;
export const EXEMPT_REASON_MAX = 100;

/** The board shows today and the next 14 days. */
export const BOARD_DAYS_AHEAD = 14;
/** At most this many candidates are listed for a period. */
export const CANDIDATE_LIMIT = 6;
/** A warning appears when the substitute would teach this many periods in a row. */
export const IN_ROW_WARN = 4;

/* ---------- rules (3o) ---------- */

export const DAY_LIMIT_MIN = 1;
export const DAY_LIMIT_MAX = 8;
export const WEEK_LIMIT_MIN = 1;
export const WEEK_LIMIT_MAX = 40;
export const ALERT_MIN_MIN = 1;
export const ALERT_MIN_MAX = 60;
export const MERGE_LIMIT_MIN = 10;
export const MERGE_LIMIT_MAX = 200;
export const RATE_MAX = 5000;
export const FREE_MAX = 40;
export const LONG_LEAVE_MIN = 2;
export const LONG_LEAVE_MAX = 60;

export const ALLOWANCE_MODES = ['none', 'per_proxy'] as const;
export type AllowanceMode = (typeof ALLOWANCE_MODES)[number];
export const ALLOWANCE_MODE_LABELS: Record<AllowanceMode, string> = { none: 'No allowance', per_proxy: 'Per proxy period' };

export const CONFIRMERS = ['coordinator', 'vice_principal', 'principal'] as const;
export type Confirmer = (typeof CONFIRMERS)[number];

export interface ProxyRules {
  maxPerDay: number;
  maxPerWeek: number;
  /** The Administrative Officer may run the chart too (R49). */
  administrativeOfficerRuns: boolean;
  /** A pending leave application creates needs, tagged "Pending leave" (D7). */
  pendingCreatesNeeds: boolean;
  /** Minutes before a period starts that the board warns about it being open (R57). */
  alertMinutes: number;
  /** Time of the evening-before notice (HH:mm). */
  eveningNotice: string;
  /** The largest merged class the school accepts, in students (Q17). */
  mergeLimit: number;
  allowanceMode: AllowanceMode;
  /** Whole rupees. */
  rate: number;
  freePerMonth: number;
  /** A leave over this many school days tags allocation seats (R57). */
  longLeaveDays: number;
  /** Designations that are never asked to take a proxy (names). */
  exemptDesignations: string[];
}

export const DEFAULT_EXEMPT_DESIGNATIONS: readonly string[] = ['Principal', 'Vice Principal', 'Administrative Officer', 'Counsellor', 'Wellness'];

export const DEFAULT_PROXY_RULES: ProxyRules = {
  maxPerDay: 2,
  maxPerWeek: 4,
  administrativeOfficerRuns: true,
  pendingCreatesNeeds: true,
  alertMinutes: 10,
  eveningNotice: '18:00',
  mergeLimit: 80,
  allowanceMode: 'none',
  rate: 0,
  freePerMonth: 0,
  longLeaveDays: 10,
  exemptDesignations: [...DEFAULT_EXEMPT_DESIGNATIONS],
};

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const rangeError = (min: number, max: number): string => `Enter a number from ${min} to ${max}`;

export function rulesProblems(r: ProxyRules): Record<string, string> {
  const out: Record<string, string> = {};
  if (!isInt(r.maxPerDay) || r.maxPerDay < DAY_LIMIT_MIN || r.maxPerDay > DAY_LIMIT_MAX) out.maxPerDay = rangeError(DAY_LIMIT_MIN, DAY_LIMIT_MAX);
  if (!isInt(r.maxPerWeek) || r.maxPerWeek < WEEK_LIMIT_MIN || r.maxPerWeek > WEEK_LIMIT_MAX) out.maxPerWeek = rangeError(WEEK_LIMIT_MIN, WEEK_LIMIT_MAX);
  if (!out.maxPerDay && !out.maxPerWeek && r.maxPerWeek < r.maxPerDay) out.maxPerWeek = 'The weekly limit cannot be less than the daily limit';
  if (!isInt(r.alertMinutes) || r.alertMinutes < ALERT_MIN_MIN || r.alertMinutes > ALERT_MIN_MAX) out.alertMinutes = rangeError(ALERT_MIN_MIN, ALERT_MIN_MAX);
  if (!TIME_RE.test(r.eveningNotice)) out.eveningNotice = 'Enter a time like 18:00';
  if (!isInt(r.mergeLimit) || r.mergeLimit < MERGE_LIMIT_MIN || r.mergeLimit > MERGE_LIMIT_MAX) out.mergeLimit = rangeError(MERGE_LIMIT_MIN, MERGE_LIMIT_MAX);
  if (!ALLOWANCE_MODES.includes(r.allowanceMode)) out.allowanceMode = 'Pick an allowance option';
  if (!isInt(r.rate) || r.rate < 0 || r.rate > RATE_MAX) out.rate = rangeError(0, RATE_MAX);
  else if (r.allowanceMode === 'per_proxy' && r.rate < 1) out.rate = rangeError(1, RATE_MAX);
  if (!isInt(r.freePerMonth) || r.freePerMonth < 0 || r.freePerMonth > FREE_MAX) out.freePerMonth = rangeError(0, FREE_MAX);
  if (!isInt(r.longLeaveDays) || r.longLeaveDays < LONG_LEAVE_MIN || r.longLeaveDays > LONG_LEAVE_MAX) out.longLeaveDays = rangeError(LONG_LEAVE_MIN, LONG_LEAVE_MAX);
  return out;
}

/* ---------- keys and dates ---------- */

export const needKeyOf = (date: string, divisionId: string, slot: string): string => `${date}|${divisionId}|${slot}`;
export function parseNeedKey(key: string): { date: string; divisionId: string; slot: string } | null {
  const [date, divisionId, slot, ...rest] = key.split('|');
  if (!date || !divisionId || !slot || rest.length > 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return { date, divisionId, slot };
}

/** Monday to Saturday of the week a date falls in (the weekly limit counts these days). */
export const weekDatesOf = (date: string): string[] => {
  const mon = mondayOf(date);
  return [0, 1, 2, 3, 4, 5].map((i) => addDaysIso(mon, i));
};

/** The last day of a week, used to name the week ("30 Mar to 4 Apr"). */
export const weekRange = (date: string): { from: string; to: string } => {
  const w = weekDatesOf(date);
  return { from: w[0] ?? date, to: w[5] ?? date };
};

/* ---------- periods ---------- */

/** First half of the day: periods that start before the middle of the teaching day; second half: the rest. */
export function periodInHalf(start: number, dayStart: number, dayEnd: number, half: 'first' | 'second'): boolean {
  const mid = (dayStart + dayEnd) / 2;
  return half === 'first' ? start < mid : start >= mid;
}

export const slotLabelText = (slot: string): string => (slot === DAY_SLOT ? 'Whole day' : slot === REG_SLOT ? 'Registration' : slot);

/* ---------- limits and ranking (R50, R51) ---------- */

export interface LimitFacts {
  /** Proxy periods the person already has on the day and in the week (Mon to Sat). */
  proxiesToday: number;
  proxiesWeek: number;
  /** Own timetable periods on the day. */
  periodsToday: number;
  /** Periods a teacher may teach in a day, proxies included (timetable rule). */
  maxPeriodsPerDay: number;
}

export type LimitBreach = 'day' | 'week';

export function limitBreaches(f: LimitFacts, rules: Pick<ProxyRules, 'maxPerDay' | 'maxPerWeek'>): LimitBreach[] {
  const out: LimitBreach[] = [];
  if (f.proxiesToday + 1 > rules.maxPerDay) out.push('day');
  if (f.proxiesWeek + 1 > rules.maxPerWeek) out.push('week');
  return out;
}

export const exceedsPeriodsPerDay = (f: LimitFacts): boolean => f.periodsToday + f.proxiesToday + 1 > f.maxPeriodsPerDay;

export const breachText = (b: LimitBreach, rules: Pick<ProxyRules, 'maxPerDay' | 'maxPerWeek'>): string =>
  b === 'day' ? `Already at the daily limit of ${rules.maxPerDay}` : `Already at the weekly limit of ${rules.maxPerWeek}`;

export interface RankFacts {
  staffId: string;
  code: string;
  sameSubject: boolean;
  /** 2 = class teacher of the division, 1 = teaches it, 0 = does not. */
  knowsClass: 0 | 1 | 2;
  periodsToday: number;
  proxiesWeek: number;
  proxiesMonth: number;
  /** Breaches that need an override reason; such people are listed last. */
  breaches: LimitBreach[];
}

export function compareRank(a: RankFacts, b: RankFacts): number {
  const over = (x: RankFacts): number => (x.breaches.length > 0 ? 1 : 0);
  return (
    over(a) - over(b) ||
    Number(b.sameSubject) - Number(a.sameSubject) ||
    b.knowsClass - a.knowsClass ||
    a.periodsToday - b.periodsToday ||
    a.proxiesWeek - b.proxiesWeek ||
    a.proxiesMonth - b.proxiesMonth ||
    a.code.localeCompare(b.code)
  );
}

export function rankCandidates<T extends RankFacts>(list: readonly T[]): T[] {
  return [...list].sort(compareRank);
}

/** One line telling why a person is suggested (R51). */
export function reasonText(f: RankFacts, subjectName: string | null): string {
  const bits: string[] = [];
  if (f.sameSubject && subjectName) bits.push(`Teaches ${subjectName}`);
  if (f.knowsClass === 2) bits.push('Class teacher of this class');
  else if (f.knowsClass === 1) bits.push('Teaches this class');
  bits.push(f.periodsToday === 0 ? 'Free all day' : `${f.periodsToday} ${f.periodsToday === 1 ? 'period' : 'periods'} today`);
  bits.push(`${f.proxiesWeek} ${f.proxiesWeek === 1 ? 'proxy' : 'proxies'} this week`);
  return bits.join(' · ');
}

/** Longest run of back-to-back teaching periods when `slotIndex` is added to the person's own indexes. */
export function longestRun(indexes: readonly number[], add: number): number {
  const set = new Set([...indexes, add]);
  let run = 1;
  for (let i = add - 1; set.has(i); i--) run++;
  for (let i = add + 1; set.has(i); i++) run++;
  return run;
}

/* ---------- fallback cover (R56) ---------- */

export const FALLBACK_LABELS: Record<FallbackType, string> = {
  Merge: 'Merge with another division',
  Library: 'Library period',
  'PE or games': 'PE or games',
  'Supervised study': 'Supervised study',
};

export const FALLBACK_HINTS: Record<FallbackType, string> = {
  Merge: 'The class joins another division of the same class that has its own teacher at this time.',
  Library: 'The class goes to the library with a librarian or supervisor.',
  'PE or games': 'The class goes to the ground with the PE teacher or a supervisor.',
  'Supervised study': 'The class stays in its own room and studies under a supervisor.',
};

/* ---------- allowance (R60) ---------- */

/** The allowance in paise for a month: periods above the free count, times the rate. */
export function allowancePaise(periods: number, rules: Pick<ProxyRules, 'allowanceMode' | 'rate' | 'freePerMonth'>): number {
  if (rules.allowanceMode !== 'per_proxy') return 0;
  return Math.max(0, periods - rules.freePerMonth) * rules.rate * 100;
}

export const ALLOWANCE_STATUSES = ['Draft', 'Pending', 'Approved', 'Rejected'] as const;
export type AllowanceStatus = (typeof ALLOWANCE_STATUSES)[number];

/* ---------- text ---------- */

export const periodsText = (n: number): string => `${n} ${n === 1 ? 'period' : 'periods'}`;
export const proxiesText = (n: number): string => `${n} ${n === 1 ? 'proxy' : 'proxies'}`;
