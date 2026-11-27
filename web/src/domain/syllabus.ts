import type {
  ImportRowErrorDto,
  OutcomeInputDto,
  PlanCapacityDto,
  PlanWarningDto,
  PublishProblemDto,
  SectionKey,
  SyllabusLimitsDto,
  SyllabusSettingsDto,
  SyllabusTotalsDto,
  UnitInputDto,
} from '@/api/dto/syllabus';
import { addDaysIso, dayKindOf, eachDate, isIsoDate, type SaturdayRule } from './academic';
import type { ClassKey, WeekDay } from './school';

/**
 * Flow 14c-1 rules, pure functions only (brief sections 3, 4 and 12): limits and validation of the syllabus tree with field paths, totals,
 * publish checks, the "Spread evenly" arithmetic, planned-date warnings, the capacity line, the Excel/CSV import reader and the syllabus
 * settings. The server (src/mock/syllabus*.ts) and the pages share these, so form and server cannot drift.
 */

/* ---------- limits and texts ---------- */

export const SYLLABUS_LIMITS: SyllabusLimitsDto = {
  units: 30,
  chapters: 150,
  topicsPerChapter: 30,
  outcomesPerChapter: 20,
  nameMax: 120,
  outcomeTextMax: 300,
  outcomeCodeMax: 20,
  periodsMax: 99,
  reasonMin: 10,
  reasonMax: 200,
  importRows: 2000,
  importMb: 5,
};

export const NOTE_MIN = 3;
export const NOTE_MAX = 200;
export const STARTER_NOTE = 'Starter list. Confirm with a school before launch.';
export const OUTSIDE_SCOPE = 'This class is outside your section.';
export const TRUSTEE_READ = 'Trustees can read the syllabus but not change it.';
export const NO_TEACHER = 'No teacher allotted.';

export const REASON_ERROR = `Write ${SYLLABUS_LIMITS.reasonMin} to ${SYLLABUS_LIMITS.reasonMax} characters`;
export const NOTE_ERROR = `Write ${NOTE_MIN} to ${NOTE_MAX} characters`;

export const cleanName = (v: unknown): string => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');
export const nameKey = (v: unknown): string => cleanName(v).toLowerCase();

export const reasonError = (v: unknown): string | null => {
  const t = typeof v === 'string' ? v.trim() : '';
  return t.length >= SYLLABUS_LIMITS.reasonMin && t.length <= SYLLABUS_LIMITS.reasonMax ? null : REASON_ERROR;
};

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "12 Nov". */
export const shortDay = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ''}`;

/** The messages staff receive (brief section 7), one place so tests and services agree. */
export const SYL_TEXTS = {
  published: (cls: string, subject: string) => `Syllabus for ${cls} ${subject} is published. Please set planned dates.`,
  changed: (cls: string, subject: string, reason: string) => `Syllabus for ${cls} ${subject} was changed: ${reason}.`,
  requestRaised: (teacher: string, chapter: string, division: string, subject: string) => `${teacher} asks to change the dates of ${chapter}, ${division} ${subject}.`,
  requestApproved: (chapter: string) => `Your date change for ${chapter} is approved.`,
  requestRejected: (chapter: string, note: string) => `Your date change for ${chapter} was not approved: ${note}.`,
  locked: (cls: string, subject: string, term: string) => `Planned dates of ${cls} ${subject} are locked for ${term}.`,
  unlocked: (cls: string, subject: string, term: string) => `Planned dates of ${cls} ${subject} are unlocked for ${term}.`,
};

/* ---------- class groups (the planner filter and the lesson plan scope) ---------- */

export const SECTION_LABELS: Record<SectionKey, string> = {
  pre_primary: 'Pre-primary',
  primary: 'Primary 1-5',
  middle_secondary: 'Middle and Secondary 6-10',
  senior_secondary: 'Senior Secondary 11-12',
};

export const sectionOf = (key: ClassKey): SectionKey => {
  if (key === 'nursery' || key === 'jr_kg' || key === 'sr_kg') return 'pre_primary';
  const n = Number(key);
  return n <= 5 ? 'primary' : n <= 10 ? 'middle_secondary' : 'senior_secondary';
};

/* ---------- structure validation (field paths) ---------- */

export interface StructureCheck {
  fields: Record<string, string>;
  /** The first limit that is broken ("A syllabus can have up to 30 units."), else null. */
  limit: string | null;
}

const NAME_ERRORS = { blank: 'Enter a name', long: `Up to ${SYLLABUS_LIMITS.nameMax} characters`, twice: 'This name is already used here' };

function checkName(raw: unknown, path: string, seen: Set<string>, fields: Record<string, string>): void {
  const name = cleanName(raw);
  if (name === '') fields[path] = NAME_ERRORS.blank;
  else if (name.length > SYLLABUS_LIMITS.nameMax) fields[path] = NAME_ERRORS.long;
  else if (seen.has(name.toLowerCase())) fields[path] = NAME_ERRORS.twice;
  else seen.add(name.toLowerCase());
}

export const isPeriods = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= SYLLABUS_LIMITS.periodsMax;
export const PERIODS_ERROR = `Whole number from 1 to ${SYLLABUS_LIMITS.periodsMax}`;

/** Outcome rules shared by the structure save, the change ops and the import. `topicRefs` are the topics of the same chapter. */
export function checkOutcomes(outcomes: readonly OutcomeInputDto[], path: string, topicRefs: { ids: ReadonlySet<string>; names: ReadonlySet<string> }, fields: Record<string, string>): void {
  const codes = new Set<string>();
  outcomes.forEach((o, i) => {
    const p = `${path}.${i}`;
    const text = typeof o.text === 'string' ? o.text.trim() : '';
    if (text === '') fields[`${p}.text`] = 'Enter the outcome';
    else if (text.length > SYLLABUS_LIMITS.outcomeTextMax) fields[`${p}.text`] = `Up to ${SYLLABUS_LIMITS.outcomeTextMax} characters`;
    const code = typeof o.code === 'string' ? o.code.trim() : '';
    if (code.length > SYLLABUS_LIMITS.outcomeCodeMax) fields[`${p}.code`] = `Up to ${SYLLABUS_LIMITS.outcomeCodeMax} characters`;
    else if (code !== '') {
      if (codes.has(code.toLowerCase())) fields[`${p}.code`] = 'This code is already used in this chapter';
      else codes.add(code.toLowerCase());
    }
    for (const t of o.topicIds ?? []) if (!topicRefs.ids.has(t)) fields[`${p}.topicIds`] = 'Choose topics of this chapter';
    for (const t of o.topicNames ?? []) if (!topicRefs.names.has(nameKey(t))) fields[`${p}.topicIds`] = 'Choose topics of this chapter';
  });
}

/** Blank codes become "LO-1", "LO-2" ... the first number not taken in the chapter. */
export function outcomeCodes(outcomes: readonly { code?: string | undefined }[]): string[] {
  const taken = new Set(outcomes.map((o) => (o.code ?? '').trim().toLowerCase()).filter(Boolean));
  let n = 0;
  return outcomes.map((o) => {
    const own = (o.code ?? '').trim();
    if (own) return own;
    do n += 1;
    while (taken.has(`lo-${n}`));
    taken.add(`lo-${n}`);
    return `LO-${n}`;
  });
}

/**
 * Checks a whole tree (units, chapters, topics, outcomes) the way a Draft save needs it: limits first, then names (required, 120, not
 * repeated in the same parent), periods (blank allowed in a Draft), outcomes, terms. Paths: `units.0.chapters.2.name`.
 */
export function checkStructure(units: readonly UnitInputDto[], termIds: ReadonlySet<string>): StructureCheck {
  const L = SYLLABUS_LIMITS;
  const fields: Record<string, string> = {};
  if (units.length > L.units) return { fields, limit: `A syllabus can have up to ${L.units} units.` };
  const chapterTotal = units.reduce((n, u) => n + (u.chapters?.length ?? 0), 0);
  if (chapterTotal > L.chapters) return { fields, limit: `A syllabus can have up to ${L.chapters} chapters.` };
  for (const u of units) {
    for (const c of u.chapters ?? []) {
      if ((c.topics?.length ?? 0) > L.topicsPerChapter) return { fields, limit: `A chapter can have up to ${L.topicsPerChapter} topics.` };
      if ((c.outcomes?.length ?? 0) > L.outcomesPerChapter) return { fields, limit: `A chapter can have up to ${L.outcomesPerChapter} learning outcomes.` };
    }
  }
  const unitNames = new Set<string>();
  units.forEach((u, ui) => {
    const up = `units.${ui}`;
    checkName(u.name, `${up}.name`, unitNames, fields);
    if (u.termId && !termIds.has(u.termId)) fields[`${up}.termId`] = "Choose one of this year's terms";
    const chapterNames = new Set<string>();
    (u.chapters ?? []).forEach((c, ci) => {
      const cp = `${up}.chapters.${ci}`;
      checkName(c.name, `${cp}.name`, chapterNames, fields);
      if (c.periods !== undefined && c.periods !== null && !isPeriods(c.periods)) fields[`${cp}.periods`] = PERIODS_ERROR;
      const topicNames = new Set<string>();
      const ids = new Set<string>();
      (c.topics ?? []).forEach((t, ti) => {
        checkName(t.name, `${cp}.topics.${ti}.name`, topicNames, fields);
        if (t.id) ids.add(t.id);
      });
      checkOutcomes(c.outcomes ?? [], `${cp}.outcomes`, { ids, names: topicNames }, fields);
    });
  });
  return { fields, limit: null };
}

/* ---------- totals and the publish check ---------- */

interface NodeStatusLike {
  status: 'active' | 'dropped';
}
interface ChapterLike extends NodeStatusLike {
  id: string;
  periods: number | null;
  topics: readonly NodeStatusLike[];
  outcomes: readonly unknown[];
}
interface UnitLike {
  chapters: readonly ChapterLike[];
}

export function totalsOf(units: readonly UnitLike[]): SyllabusTotalsDto {
  let chapters = 0;
  let topics = 0;
  let outcomes = 0;
  let periods = 0;
  for (const u of units) {
    for (const c of u.chapters) {
      if (c.status !== 'active') continue;
      chapters += 1;
      topics += c.topics.filter((t) => t.status === 'active').length;
      outcomes += c.outcomes.length;
      periods += c.periods ?? 0;
    }
  }
  return { units: units.length, chapters, topics, outcomes, periods };
}

/** The Publish checklist (R3): at least one chapter, every chapter with periods, no repeated names. Empty means it can be published. */
interface NamedUnit {
  name: string;
  chapters: readonly (ChapterLike & { name: string })[];
}

export function publishProblems(units: readonly NamedUnit[]): PublishProblemDto[] {
  const out: PublishProblemDto[] = [];
  const active = units.flatMap((u) => u.chapters.filter((c) => c.status === 'active'));
  if (active.length === 0) return [{ code: 'NO_CHAPTERS', message: 'Add at least one chapter before publishing.', chapterIds: [] }];
  const blank = active.filter((c) => c.periods === null);
  if (blank.length > 0) out.push({ code: 'CHAPTERS_WITHOUT_PERIODS', message: `${plural(blank.length, 'chapter has', 'chapters have')} no planned periods.`, chapterIds: blank.map((c) => c.id) });
  const dup: string[] = [];
  const unitNames = new Set<string>();
  for (const u of units) {
    if (unitNames.has(nameKey(u.name))) dup.push(u.name);
    unitNames.add(nameKey(u.name));
    const names = new Set<string>();
    for (const c of u.chapters.filter((x) => x.status === 'active')) {
      if (names.has(nameKey(c.name))) dup.push(c.name);
      names.add(nameKey(c.name));
    }
  }
  if (dup.length > 0) out.push({ code: 'DUPLICATE_NAME', message: `These names are repeated: ${[...new Set(dup)].join(', ')}.`, chapterIds: [] });
  return out;
}

/* ---------- the school calendar for planned dates (R11) ---------- */

export interface TeachCalendar {
  workingDays: readonly WeekDay[];
  saturdayRule: SaturdayRule;
  /** date -> name */
  holidays: ReadonlyMap<string, string>;
  /** Events flagged "No teaching on this day": date -> name. */
  noTeaching: ReadonlyMap<string, string>;
  /** Exam days of the class (Flow 15 or the 14a calendar): date -> name. Empty until they exist (Q15). */
  exams: ReadonlyMap<string, string>;
}

export interface NonTeaching {
  code: 'holiday' | 'no_teaching' | 'exam';
  /** "Diwali", "a weekly off", "Sports Day (no teaching)". */
  label: string;
}

/** Why a date cannot be a teaching date, or null for a teaching date. */
export function nonTeachingReason(cal: TeachCalendar, date: string): NonTeaching | null {
  const kind = dayKindOf(date, cal.workingDays, cal.saturdayRule);
  if (kind.kind !== 'working') return { code: 'holiday', label: kind.label === 'Weekly off' ? 'a weekly off' : `the ${kind.label} (off)` };
  const h = cal.holidays.get(date);
  if (h) return { code: 'holiday', label: h };
  const e = cal.noTeaching.get(date);
  if (e) return { code: 'no_teaching', label: `${e} (no teaching)` };
  const x = cal.exams.get(date);
  if (x) return { code: 'exam', label: `${x} (exam day)` };
  return null;
}

export const teachingDatesBetween = (cal: TeachCalendar, from: string, to: string): string[] => (from > to ? [] : eachDate(from, to).filter((d) => !nonTeachingReason(cal, d)));

/** The next teaching date after `date`, looking at most a year ahead. */
export function nextTeachingDate(cal: TeachCalendar, date: string): string | null {
  let d = addDaysIso(date, 1);
  for (let i = 0; i < 370; i++, d = addDaysIso(d, 1)) if (!nonTeachingReason(cal, d)) return d;
  return null;
}

/* ---------- Spread evenly (R12) ---------- */

export interface SpreadInChapter {
  id: string;
  periods: number | null;
}
export interface SpreadOut {
  id: string;
  start: string;
  end: string;
  days: number;
}

/**
 * Chapter i takes the teaching dates from the day after the previous chapter's last day to day round(N x cumulative periods / P): at least
 * one day each, the last chapter always ends on the last date and rounding never drifts. Null when there are fewer dates than chapters.
 */
export function spreadDates(chapters: readonly SpreadInChapter[], dates: readonly string[]): SpreadOut[] | null {
  const k = chapters.length;
  const n = dates.length;
  if (k === 0) return [];
  if (n < k) return null;
  const weight = (c: SpreadInChapter): number => Math.max(1, c.periods ?? 1);
  const total = chapters.reduce((s, c) => s + weight(c), 0);
  let cum = 0;
  let prev = 0;
  const out: SpreadOut[] = [];
  chapters.forEach((c, i) => {
    cum += weight(c);
    const upper = n - (k - 1 - i);
    const end = i === k - 1 ? n : Math.min(upper, Math.max(prev + 1, Math.round((n * cum) / total)));
    out.push({ id: c.id, start: dates[prev] ?? '', end: dates[end - 1] ?? '', days: end - prev });
    prev = end;
  });
  return out;
}

/* ---------- warnings of a plan (R13) ---------- */

export interface WarnChapter {
  chapterId: string;
  name: string;
  start: string | null;
  end: string | null;
  excluded: boolean;
}

/**
 * Warnings never block (R13): a date on a holiday, a no-teaching event or an exam day, two chapters overlapping, chapters ending after the
 * planned finish date, and dates that no longer follow the chapter order. `chapters` are in the division's order.
 */
export function planWarnings(chapters: readonly WarnChapter[], cal: TeachCalendar, finish: string): PlanWarningDto[] {
  const out: PlanWarningDto[] = [];
  const dated = chapters.filter((c) => !c.excluded && c.start && c.end);
  for (const c of dated) {
    for (const field of ['start', 'end'] as const) {
      const date = c[field] as string;
      const why = nonTeachingReason(cal, date);
      if (!why) continue;
      const next = nextTeachingDate(cal, date);
      out.push({
        key: `${why.code}:${c.chapterId}:${field}`,
        code: why.code,
        chapterId: c.chapterId,
        field,
        message: `${shortDay(date)} is ${why.label}.${next ? ` Move to ${shortDay(next)}?` : ''}`,
        suggestedDate: next,
      });
    }
  }
  const byStart = [...dated].sort((a, b) => (a.start as string).localeCompare(b.start as string) || (a.end as string).localeCompare(b.end as string));
  byStart.forEach((c, i) => {
    const earlier = byStart.slice(0, i).find((o) => (o.end as string) >= (c.start as string));
    if (earlier) out.push({ key: `overlap:${c.chapterId}`, code: 'overlap', chapterId: c.chapterId, field: null, message: `${c.name} overlaps ${earlier.name}.`, suggestedDate: null });
  });
  const late = dated.filter((c) => (c.end as string) > finish);
  if (late.length > 0) {
    out.push({ key: 'after_finish', code: 'after_finish', chapterId: null, field: null, message: `${plural(late.length, 'chapter ends', 'chapters end')} after ${shortDay(finish)}. Shorten ${late.length === 1 ? 'it' : 'them'} or confirm.`, suggestedDate: null });
  }
  if (dated.some((c, i) => i > 0 && (c.start as string) < ((dated[i - 1] as WarnChapter).start as string))) {
    out.push({ key: 'order_changed', code: 'order_changed', chapterId: null, field: null, message: 'The order changed. Please check the planned dates.', suggestedDate: null });
  }
  return out;
}

/* ---------- capacity (R12) ---------- */

export interface CapacityInput {
  from: string;
  to: string;
  plannedPeriods: number;
  periodsPerWeek: number;
  availablePeriods: number;
}

export function capacityOf(i: CapacityInput): PlanCapacityDto {
  const noPeriods = i.periodsPerWeek <= 0;
  const short = !noPeriods && i.plannedPeriods > i.availablePeriods;
  const message = noPeriods
    ? 'No periods in the timetable.'
    : short
      ? `${i.plannedPeriods} periods planned, ${i.availablePeriods} available before ${shortDay(i.to)}. Shorten some chapters or confirm.`
      : `${i.plannedPeriods} periods planned, ${i.availablePeriods} available before ${shortDay(i.to)}.`;
  return { from: i.from, to: i.to, plannedPeriods: i.plannedPeriods, availablePeriods: i.availablePeriods, periodsPerWeek: i.periodsPerWeek, noPeriods, message, short };
}

/* ---------- plan request numbers ---------- */

/** `PCR/26/0004`: per school and year. */
export const planRequestNumber = (yearStart: string, seq: number): string => `PCR/${yearStart.slice(2, 4)}/${String(seq).padStart(4, '0')}`;

/* ---------- settings (3.1, R31) ---------- */

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const SECTION_KEYS = Object.keys(SECTION_LABELS) as SectionKey[];
export const WEEKDAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** The standard values of a school that has not saved settings (brief 3.1). */
export const defaultSettings = (plannedFinish: string): SyllabusSettingsDto => ({
  lessonPlansFor: 'all',
  sections: [],
  planFrequency: 'weekly',
  dueDay: 6,
  dueTime: '18:00',
  firstReminderDay: 5,
  firstReminderTime: '16:00',
  secondReminderTime: '12:00',
  teacherLagLevel: 2,
  principalLagLevel: 4,
  alertRepeatDays: 7,
  dailyCheckTime: '16:00',
  plannedFinish,
  backDateDays: 7,
});

/** The last working day of February of the academic year (SRS default), kept inside the year. */
export function lastWorkingDayOfFebruary(year: { start: string; end: string }, cal: Pick<TeachCalendar, 'workingDays' | 'saturdayRule' | 'holidays'>): string {
  const febYear = Number(year.start.slice(5, 7)) > 2 ? Number(year.start.slice(0, 4)) + 1 : Number(year.start.slice(0, 4));
  const lastDay = new Date(Date.UTC(febYear, 2, 0)).getUTCDate();
  let d = `${febYear}-02-${String(lastDay).padStart(2, '0')}`;
  for (let i = 0; i < 31; i++, d = addDaysIso(d, -1)) {
    const kind = dayKindOf(d, cal.workingDays, cal.saturdayRule);
    if (kind.kind === 'working' && !cal.holidays.has(d)) break;
  }
  return d > year.end ? year.end : d < year.start ? year.start : d;
}

const isInt = (v: unknown, min: number, max: number): boolean => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

export function checkSettings(s: Partial<SyllabusSettingsDto>, year: { start: string; end: string }): Record<string, string> {
  const f: Record<string, string> = {};
  if (s.lessonPlansFor !== 'all' && s.lessonPlansFor !== 'sections' && s.lessonPlansFor !== 'none') f.lessonPlansFor = 'Choose who sends lesson plans';
  if (s.lessonPlansFor === 'sections') {
    const picked = s.sections ?? [];
    if (picked.length === 0 || !picked.every((k) => SECTION_KEYS.includes(k))) f.sections = 'Choose at least one section';
  }
  if (s.planFrequency !== 'weekly' && s.planFrequency !== 'chapter') f.planFrequency = 'Choose weekly or per chapter';
  if (!isInt(s.dueDay, 1, 7)) f.dueDay = 'Choose a day of the week';
  if (typeof s.dueTime !== 'string' || !TIME.test(s.dueTime)) f.dueTime = 'Enter a time like 18:00';
  if (!isInt(s.firstReminderDay, 1, 7)) f.firstReminderDay = 'Choose a day of the week';
  else if (s.firstReminderDay === s.dueDay) f.firstReminderDay = 'Choose a day before the due day';
  if (typeof s.firstReminderTime !== 'string' || !TIME.test(s.firstReminderTime)) f.firstReminderTime = 'Enter a time like 16:00';
  if (typeof s.secondReminderTime !== 'string' || !TIME.test(s.secondReminderTime)) f.secondReminderTime = 'Enter a time like 12:00';
  if (!isInt(s.teacherLagLevel, 1, 20)) f.teacherLagLevel = 'Whole number from 1 to 20';
  if (!isInt(s.principalLagLevel, 1, 30)) f.principalLagLevel = 'Whole number from 1 to 30';
  else if (typeof s.teacherLagLevel === 'number' && (s.principalLagLevel as number) <= s.teacherLagLevel) f.principalLagLevel = 'More than the teacher level';
  if (!isInt(s.alertRepeatDays, 1, 30)) f.alertRepeatDays = 'Whole number from 1 to 30';
  if (typeof s.dailyCheckTime !== 'string' || !TIME.test(s.dailyCheckTime)) f.dailyCheckTime = 'Enter a time like 16:00';
  if (typeof s.plannedFinish !== 'string' || !isIsoDate(s.plannedFinish)) f.plannedFinish = 'Choose a date';
  else if (s.plannedFinish < year.start || s.plannedFinish > year.end) f.plannedFinish = 'Choose a date inside the academic year';
  if (!isInt(s.backDateDays, 0, 30)) f.backDateDays = 'Whole number from 0 to 30';
  return f;
}

/** The sentence that asks for a confirmation when the change hides Lesson plan, else null (R31). */
export const settingsConfirmText = (before: SyllabusSettingsDto, after: SyllabusSettingsDto): string | null =>
  after.lessonPlansFor === 'none' && before.lessonPlansFor !== 'none' ? 'Teachers will no longer see Lesson plan and no reminders will be sent.' : null;

export function settingsPreview(s: SyllabusSettingsDto): string[] {
  const out: string[] = [];
  if (s.lessonPlansFor === 'none') out.push('Lesson plans are not required.');
  else {
    const who = s.lessonPlansFor === 'all' ? 'Teachers' : `Teachers of ${s.sections.map((k) => SECTION_LABELS[k]).join(', ')}`;
    out.push(`${who} send the plan by ${WEEKDAY_NAMES[s.dueDay]} ${s.dueTime}.`);
  }
  out.push(`A division-subject behind by ${plural(s.teacherLagLevel, 'chapter', 'chapters')} alerts the teacher; ${plural(s.principalLagLevel, 'chapter', 'chapters')} alerts the Principal. The same alert repeats after ${plural(s.alertRepeatDays, 'day', 'days')} only if the lag grew.`);
  out.push(`Planned dates are spread up to ${shortDay(s.plannedFinish)}. A tick may be dated back ${plural(s.backDateDays, 'day', 'days')}.`);
  return out;
}

/* ---------- Excel / CSV import (R8) ---------- */

export const IMPORT_HEADERS = ['Unit', 'Chapter', 'Topic', 'Outcome', 'Periods', 'Term', 'Outcome code'] as const;
type ImportColumn = (typeof IMPORT_HEADERS)[number];

const csvCell = (v: string): string => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const csvLine = (cells: readonly string[]): string => cells.map(csvCell).join(',');

/** The import template: instruction lines (start with #), the headings and three example rows. */
export function importTemplateCsv(): string {
  return [
    csvLine(['# Campusly syllabus import. One subject of one class per file. Delete these # lines or leave them: they are skipped.']),
    csvLine(['# Unit and Chapter are required. A blank Unit or Chapter cell means "same as the row above".']),
    csvLine(['# Give Periods (1 to 99) on the first row of each chapter. Topic and Outcome are optional; an outcome on a topic row is linked to that topic.']),
    csvLine(['# Term (optional) must match a term name of the academic year. Outcome code (optional) gets LO-1, LO-2 ... when blank. Up to 2,000 rows.']),
    csvLine([...IMPORT_HEADERS]),
    csvLine(['Unit 1 Numbers', 'Whole numbers', 'Counting', 'Counts up to 10 lakh', '8', '', 'LO-1']),
    csvLine(['', '', 'Place value', '', '', '', '']),
    csvLine(['', 'Fractions', 'Like fractions', 'Adds like fractions', '10', '', '']),
  ].join('\n');
}

export interface ImportRead {
  rowsRead: number;
  errors: ImportRowErrorDto[];
  errorRowNumbers: number[];
  tree: UnitInputDto[];
  /** Posted rows with a problem, with the problem text, for the error file. */
  problemRows: { row: number; cells: string[]; problem: string }[];
  headerRow: number;
}

export type ImportFail = { fail: 'HEADERS_MISSING' | 'FILE_UNREADABLE' | 'NO_ROWS' | 'TOO_MANY_ROWS'; message: string };

const norm = (v: unknown): string => (typeof v === 'string' ? v.trim().toLowerCase() : '');
const cell = (r: readonly unknown[], i: number): string => (i >= 0 && typeof r[i] === 'string' ? (r[i] as string).trim() : i >= 0 && typeof r[i] === 'number' ? String(r[i]) : '');

/** Finds the heading row among the first rows (a file may start with instruction lines) and the column of each heading. */
function locateHeader(all: readonly (readonly unknown[])[]): { index: number; col: Partial<Record<ImportColumn, number>> } | ImportFail {
  const known = IMPORT_HEADERS.map((h) => h.toLowerCase());
  let anyKnown = false;
  for (let i = 0; i < Math.min(all.length, 12); i++) {
    const row = all[i] ?? [];
    const cells = row.map(norm);
    const hits = cells.filter((c) => known.includes(c));
    if (hits.length > 0) anyKnown = true;
    if (cells.includes('unit') && cells.includes('chapter')) {
      const col: Partial<Record<ImportColumn, number>> = {};
      for (const h of IMPORT_HEADERS) {
        const at = cells.indexOf(h.toLowerCase());
        if (at >= 0) col[h] = at;
      }
      return { index: i, col };
    }
  }
  return anyKnown
    ? { fail: 'HEADERS_MISSING', message: 'The columns Unit and Chapter are needed. Use the template.' }
    : { fail: 'FILE_UNREADABLE', message: 'This file could not be read. Use the template.' };
}

/**
 * Reads the posted rows (R8, D6): blank Unit or Chapter cells repeat the row above; a row may carry a topic, an outcome or both; periods are
 * read from the chapter's first row; a unit or chapter that comes back later is an error; only valid rows build the tree.
 * Sheet row numbers count the first posted row (the headings) as row 1, instruction lines included.
 */
export function readImport(headers: readonly unknown[], rows: readonly (readonly unknown[])[], termNames: ReadonlyMap<string, string>): ImportRead | ImportFail {
  if (!Array.isArray(headers) || !Array.isArray(rows) || !rows.every((r) => Array.isArray(r))) return { fail: 'FILE_UNREADABLE', message: 'This file could not be read. Use the template.' };
  const all: (readonly unknown[])[] = [headers, ...rows];
  const found = locateHeader(all);
  if ('fail' in found) return found;
  const data = all.slice(found.index + 1);
  if (data.length > SYLLABUS_LIMITS.importRows) return { fail: 'TOO_MANY_ROWS', message: `Up to ${SYLLABUS_LIMITS.importRows.toLocaleString('en-IN')} rows can be imported at once.` };
  const c = found.col;
  const get = (r: readonly unknown[], h: ImportColumn): string => cell(r, c[h] ?? -1);
  const L = SYLLABUS_LIMITS;

  interface Row {
    n: number;
    raw: string[];
    unit: string;
    chapter: string;
    topic: string;
    outcome: string;
    code: string;
    periodsText: string;
    term: string;
    errors: ImportRowErrorDto[];
  }
  const parsed: Row[] = [];
  let unit = '';
  let chapter = '';
  data.forEach((r, i) => {
    const n = found.index + 2 + i;
    const raw = r.map((v) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : ''));
    if (raw.every((v) => v.trim() === '')) return;
    if ((raw[0] ?? '').trim().startsWith('#')) return;
    const u = cleanName(get(r, 'Unit'));
    const ch = cleanName(get(r, 'Chapter'));
    if (u !== '') {
      unit = u;
      chapter = ch;
    } else if (ch !== '') chapter = ch;
    parsed.push({ n, raw, unit, chapter, topic: cleanName(get(r, 'Topic')), outcome: get(r, 'Outcome'), code: get(r, 'Outcome code'), periodsText: get(r, 'Periods'), term: get(r, 'Term'), errors: [] });
  });
  if (parsed.length === 0) return { fail: 'NO_ROWS', message: 'The file has no rows to import.' };

  const err = (row: Row, field: string, message: string): void => {
    row.errors.push({ row: row.n, field, message });
  };
  // a unit or chapter that comes back after another one is an error (no silent merge, R8 d)
  const seenUnits = new Set<string>();
  const seenChapters = new Map<string, Set<string>>();
  let lastUnit = '';
  let lastChapter = '';
  let unitBad = false;
  let chapterBad = false;
  for (const row of parsed) {
    const uk = row.unit.toLowerCase();
    const ck = row.chapter.toLowerCase();
    if (uk !== lastUnit) {
      unitBad = uk !== '' && seenUnits.has(uk);
      if (uk !== '') seenUnits.add(uk);
      lastUnit = uk;
      lastChapter = '';
    }
    if (ck !== lastChapter || uk === '') {
      const set = seenChapters.get(uk) ?? new Set<string>();
      chapterBad = ck !== '' && set.has(ck);
      if (ck !== '') set.add(ck);
      seenChapters.set(uk, set);
      lastChapter = ck;
    }
    if (unitBad) err(row, 'Unit', `"${row.unit}" appears twice. Keep the rows of a unit together.`);
    else if (chapterBad) err(row, 'Chapter', `"${row.chapter}" appears twice in this unit. Keep the rows of a chapter together.`);
  }

  // per-row checks and the tree of the valid rows
  type TopicIn = { name: string };
  const tree: UnitInputDto[] = [];
  const termOf = new Map<string, string | null>();
  const periodsOf = new Map<string, number | null>();
  const topicsSeen = new Map<string, Set<string>>();
  const codesSeen = new Map<string, Set<string>>();
  for (const row of parsed) {
    if (row.unit === '') err(row, 'Unit', 'Enter a unit name');
    else if (row.unit.length > L.nameMax) err(row, 'Unit', `Up to ${L.nameMax} characters`);
    if (row.chapter === '') err(row, 'Chapter', 'Enter a chapter name');
    else if (row.chapter.length > L.nameMax) err(row, 'Chapter', `Up to ${L.nameMax} characters`);
    if (row.topic !== '' && row.chapter === '') err(row, 'Topic', 'Topic without a chapter');
    if (row.topic.length > L.nameMax) err(row, 'Topic', `Up to ${L.nameMax} characters`);
    if (row.outcome.length > L.outcomeTextMax) err(row, 'Outcome', `Up to ${L.outcomeTextMax} characters`);
    if (row.code.length > L.outcomeCodeMax) err(row, 'Outcome code', `Up to ${L.outcomeCodeMax} characters`);
    if (row.code !== '' && row.outcome === '') err(row, 'Outcome code', 'A code needs an outcome');
    const ckey = `${row.unit.toLowerCase()}|${row.chapter.toLowerCase()}`;
    if (row.periodsText !== '') {
      const num = Number(row.periodsText.replace(/,/g, ''));
      if (!isPeriods(num)) err(row, 'Periods', PERIODS_ERROR);
      else if (periodsOf.has(ckey) && periodsOf.get(ckey) !== null && periodsOf.get(ckey) !== num) err(row, 'Periods', 'Periods differ from the first row of this chapter');
      else if (!periodsOf.has(ckey) || periodsOf.get(ckey) === null) periodsOf.set(ckey, num);
    } else if (!periodsOf.has(ckey)) periodsOf.set(ckey, null);
    let termId: string | null = null;
    if (row.term !== '') {
      const t = termNames.get(row.term.toLowerCase());
      if (!t) err(row, 'Term', `"${row.term}" is not a term of this year`);
      else {
        termId = t;
        if (termOf.has(row.unit.toLowerCase()) && termOf.get(row.unit.toLowerCase()) !== null && termOf.get(row.unit.toLowerCase()) !== t) err(row, 'Term', 'A unit has one term');
      }
    }
    if (row.errors.length > 0) continue;
    let u = tree.find((x) => x.name.toLowerCase() === row.unit.toLowerCase());
    if (!u) {
      if (tree.length >= L.units) {
        err(row, 'Row', `A syllabus can have up to ${L.units} units.`);
        continue;
      }
      u = { name: row.unit, termId: termId, chapters: [] };
      tree.push(u);
      termOf.set(row.unit.toLowerCase(), termId);
    } else if (u.termId == null && termId) {
      u.termId = termId;
      termOf.set(row.unit.toLowerCase(), termId);
    }
    let ch = u.chapters.find((x) => x.name.toLowerCase() === row.chapter.toLowerCase());
    if (!ch) {
      const count = tree.reduce((s, x) => s + x.chapters.length, 0);
      if (count >= L.chapters) {
        err(row, 'Row', `A syllabus can have up to ${L.chapters} chapters.`);
        if (u.chapters.length === 0) {
          tree.splice(tree.indexOf(u), 1);
          termOf.delete(row.unit.toLowerCase());
        }
        continue;
      }
      ch = { name: row.chapter, periods: periodsOf.get(ckey) ?? null, topics: [] as TopicIn[], outcomes: [] };
      u.chapters.push(ch);
    }
    if (ch.periods == null) ch.periods = periodsOf.get(ckey) ?? null;
    const tkey = `${ckey}|t`;
    const seenTopics = topicsSeen.get(tkey) ?? new Set<string>();
    topicsSeen.set(tkey, seenTopics);
    if (row.topic !== '' && seenTopics.has(row.topic.toLowerCase())) {
      err(row, 'Topic', 'This topic is already in the chapter');
      continue;
    }
    if (row.topic !== '' && ch.topics.length >= L.topicsPerChapter) {
      err(row, 'Topic', `A chapter can have up to ${L.topicsPerChapter} topics.`);
      continue;
    }
    const okey = `${ckey}|o`;
    const seenCodes = codesSeen.get(okey) ?? new Set<string>();
    codesSeen.set(okey, seenCodes);
    if (row.outcome !== '' && row.code !== '' && seenCodes.has(row.code.toLowerCase())) {
      err(row, 'Outcome code', 'This code is already used in this chapter');
      continue;
    }
    if (row.outcome !== '' && ch.outcomes.length >= L.outcomesPerChapter) {
      err(row, 'Outcome', `A chapter can have up to ${L.outcomesPerChapter} learning outcomes.`);
      continue;
    }
    if (row.topic !== '') {
      seenTopics.add(row.topic.toLowerCase());
      ch.topics.push({ name: row.topic });
    }
    if (row.outcome !== '') {
      if (row.code !== '') seenCodes.add(row.code.toLowerCase());
      ch.outcomes.push({ text: row.outcome, ...(row.code !== '' ? { code: row.code } : {}), ...(row.topic !== '' ? { topicNames: [row.topic] } : {}) });
    }
  }
  const bad = parsed.filter((r) => r.errors.length > 0);
  return {
    rowsRead: parsed.length,
    errors: parsed.flatMap((r) => r.errors),
    errorRowNumbers: bad.map((r) => r.n),
    tree,
    problemRows: bad.map((r) => ({ row: r.n, cells: r.raw, problem: r.errors.map((e) => `${e.field}: ${e.message}`).join('; ') })),
    headerRow: found.index + 1,
  };
}

/** The uploaded error rows with a Problem column (US-31-02). */
export function importErrorCsv(headers: readonly string[], read: ImportRead): string {
  const heads = headers.length > 0 ? [...headers] : [...IMPORT_HEADERS];
  const lines = [csvLine([...heads, 'Problem'])];
  for (const r of read.problemRows) lines.push(csvLine([...heads.map((_, i) => r.cells[i] ?? ''), r.problem]));
  return lines.join('\n');
}

export const FILE_TYPE_ERROR = 'Upload an .xlsx or .csv file.';
export const hasImportExtension = (fileName: string): boolean => /\.(xlsx|csv)$/i.test(fileName.trim());
