import type { ProgressStage, ProgressStatusKey, SyllabusAlertKind } from '@/api/dto/syllabusProgress';
import { csvLine, plural, SYLLABUS_LIMITS } from './syllabus';

/**
 * Flow 14c-2 rules, pure functions only (brief R17 to R23, R30, R36 and section 19): the figures of a division-subject (R20, R21), the
 * derived state of a chapter from its ticks, the tick date rules (R19), the alert repeat rule (R30), the texts staff receive and the CSV
 * of the exports. The server (src/mock/syllabusProgress*.ts) and the tests share these.
 */

export const IST_OFFSET_MS = 19_800_000;
/** The school's calendar day of a moment (yyyy-mm-dd, IST). */
export const dayOfMs = (at: number): string => new Date(at + IST_OFFSET_MS).toISOString().slice(0, 10);

export const PROGRESS_REASON_MIN = SYLLABUS_LIMITS.reasonMin;
export const PROGRESS_REASON_MAX = SYLLABUS_LIMITS.reasonMax;
export const REQUEST_ID_MAX = 100;

export const NOT_THE_TEACHER = (division: string, subject: string): string => `Only the teacher of ${division} ${subject} ticks progress.`;
export const TICKS_START_LINE = 'Ticks start when the year starts.';
export const CHAPTER_DROPPED_LINE = 'This chapter was removed from the syllabus. Your tick was not saved.';

/** The messages staff receive (brief section 7), one place so the tests and the service agree. */
export const PROGRESS_TEXTS = {
  teacherLag: (division: string, subject: string, lag: number) => `${division} ${subject} is behind by ${lag} chapters against the plan.`,
  principalLag: (division: string, subject: string, lag: number) => `${division} ${subject} is behind by ${lag} chapters.`,
  summary: (n: number) => (n === 1 ? '1 class-subject is behind by 2 or more chapters.' : `${n} class-subjects are behind by 2 or more chapters.`),
  undone: (teacher: string, chapter: string, division: string, subject: string, reason: string) => `${teacher} undid ${chapter} of ${division} ${subject}: ${reason}.`,
};

/* ---------- figures (R20, R21) ---------- */

export interface FigureChapter {
  id: string;
  plannedStart: string | null;
  plannedEnd: string | null;
  done: boolean;
}

export interface Figures {
  chaptersDone: number;
  chaptersActive: number;
  percent: number;
  plannedByToday: number;
  plannedPercent: number;
  datedChapters: number;
  lag: number;
  status: ProgressStatusKey;
  statusLabel: string;
  stage: ProgressStage;
}

/** Whole percent, cut down, so 100 is shown only when every chapter is done. */
export const percentOf = (part: number, whole: number): number => (whole <= 0 ? 0 : Math.floor((part * 100) / whole));

export function statusOf(lag: number, dated: number): { status: ProgressStatusKey; label: string } {
  if (dated === 0) return { status: 'no_plan', label: 'No plan' };
  if (lag >= 2) return { status: 'behind', label: `Behind by ${lag}` };
  if (lag === 1) return { status: 'one_behind', label: '1 behind' };
  if (lag === 0) return { status: 'on_track', label: 'On track' };
  return { status: 'ahead', label: 'Ahead' };
}

/**
 * `chapters` are the active, not excluded chapters of the division (R20). Planned by today counts planned ends on or before `asOf`
 * whether or not the chapter is done; lag is planned by today minus chapters done and may be negative.
 */
export function figuresOf(chapters: readonly FigureChapter[], asOf: string): Figures {
  const active = chapters.length;
  const done = chapters.filter((c) => c.done).length;
  const planned = chapters.filter((c) => c.plannedEnd !== null && c.plannedEnd <= asOf).length;
  const dated = chapters.filter((c) => c.plannedStart !== null && c.plannedEnd !== null).length;
  const lag = planned - done;
  const s = statusOf(lag, dated);
  return {
    chaptersDone: done,
    chaptersActive: active,
    percent: percentOf(done, active),
    plannedByToday: planned,
    plannedPercent: percentOf(planned, active),
    datedChapters: dated,
    lag,
    status: s.status,
    statusLabel: s.label,
    stage: active === 0 ? 'no_chapters' : done === active ? 'revision' : 'teaching',
  };
}

/** Sums of rows that have a plan (R22): never an average of percents. */
export function tilesOf(rows: readonly Pick<Figures, 'chaptersDone' | 'chaptersActive' | 'plannedByToday' | 'status' | 'lag'>[]): {
  covered: { done: number; active: number; percent: number };
  planned: { planned: number; active: number; percent: number };
  behind: number;
  plansMissing: number;
} {
  const planned = rows.filter((r) => r.status !== 'no_plan');
  const done = planned.reduce((n, r) => n + r.chaptersDone, 0);
  const active = planned.reduce((n, r) => n + r.chaptersActive, 0);
  const by = planned.reduce((n, r) => n + r.plannedByToday, 0);
  return {
    covered: { done, active, percent: percentOf(done, active) },
    planned: { planned: by, active, percent: percentOf(by, active) },
    behind: rows.filter((r) => r.status === 'behind').length,
    plansMissing: rows.filter((r) => r.status === 'no_plan').length,
  };
}

/** "3 behind" or "on track" (R21: rows that are only "1 behind" do not count, Q35). */
export const chipLabel = (behind: number): string => (behind > 0 ? `${behind} behind` : 'on track');

/* ---------- ticks of one chapter ---------- */

/** The part of a tick record the rules read. */
export interface TickLike {
  topicId: string | null;
  completedOn: string;
  undone: boolean;
  /** When it was recorded (epoch ms). */
  at: number;
}

export interface ChapterTickState {
  done: boolean;
  /** Some topic or the chapter itself is ticked and the chapter is not done. */
  started: boolean;
  /** Latest completed-on date of the live ticks, when done. */
  completedOn: string | null;
}

/**
 * A chapter is done when every active topic has a live tick (a live tick with no topic covers the whole chapter); a chapter with no active
 * topic is done by one tick with no topic. With `asOf` only ticks completed on or before that date count (the board's "as of" view).
 */
export function chapterState(activeTopicIds: readonly string[], ticks: readonly TickLike[], asOf: string): ChapterTickState {
  const live = ticks.filter((t) => !t.undone && t.completedOn <= asOf);
  if (live.length === 0) return { done: false, started: false, completedOn: null };
  const whole = live.some((t) => t.topicId === null);
  const covered = whole || (activeTopicIds.length > 0 && activeTopicIds.every((id) => live.some((t) => t.topicId === id)));
  const relevant = live.filter((t) => t.topicId === null || activeTopicIds.includes(t.topicId));
  if (relevant.length === 0) return { done: false, started: false, completedOn: null };
  if (!covered) return { done: false, started: true, completedOn: null };
  return { done: true, started: false, completedOn: relevant.reduce((m, t) => (t.completedOn > m ? t.completedOn : m), '') };
}

/* ---------- dates and undo (R19) ---------- */

export type TickDateProblem = 'FUTURE_DATE' | 'BEFORE_YEAR_START' | 'DATE_TOO_OLD';

export const tickDateMessage = (p: TickDateProblem, backDays: number): string =>
  p === 'FUTURE_DATE'
    ? 'The date cannot be in the future.'
    : p === 'BEFORE_YEAR_START'
      ? 'The date cannot be before the year starts.'
      : `A tick can be dated back up to ${plural(backDays, 'day', 'days')}. Ask the office for an older date.`;

/** `backDays` is null for the office (no dating-back limit). */
export function tickDateProblem(date: string, today: string, yearStart: string, backDays: number | null): TickDateProblem | null {
  if (date > today) return 'FUTURE_DATE';
  if (date < yearStart) return 'BEFORE_YEAR_START';
  if (backDays !== null) {
    const limit = new Date(Date.parse(`${today}T00:00:00Z`) - backDays * 86_400_000).toISOString().slice(0, 10);
    if (date < limit) return 'DATE_TOO_OLD';
  }
  return null;
}

/** Undo needs a reason when any tick to undo was recorded on an earlier day than today (the recorded day, not the completed-on date). */
export const undoNeedsReason = (recordedAt: readonly number[], today: string): boolean => recordedAt.some((at) => dayOfMs(at) < today);

export const reasonProblem = (v: unknown): boolean => {
  const t = typeof v === 'string' ? v.trim() : '';
  return t.length < PROGRESS_REASON_MIN || t.length > PROGRESS_REASON_MAX;
};

/* ---------- alerts (R30, Q29) ---------- */

export interface LastAlert {
  lag: number;
  /** The check day it was sent for. */
  date: string;
}

/**
 * A lag alert goes out when the lag reaches the level, unless the same division-subject was alerted inside the repeat period and the lag
 * has not grown past the last alerted lag. A day that already has an alert is never alerted twice.
 */
export function lagAlertDue(lag: number, level: number, last: LastAlert | null, repeatDays: number, date: string): boolean {
  if (lag < level) return false;
  if (!last) return true;
  if (last.date === date) return false;
  const age = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${last.date}T00:00:00Z`)) / 86_400_000);
  if (age >= repeatDays) return true;
  return lag > last.lag;
}

export const ALERT_ROLE_LABELS: Record<string, string> = {
  teacher: 'Teacher',
  principal: 'Principal',
  vice_principal: 'Vice Principal',
  coordinator: 'Coordinator',
  section_head: 'Section Head',
};

export const ALERT_KINDS: readonly SyllabusAlertKind[] = ['teacher_lag', 'principal_lag', 'daily_summary', 'plan_reminder_1', 'plan_reminder_2', 'plan_not_submitted'];

/** The daily check runs once per teaching day, after `dailyCheckTime` (HH:MM, IST). */
export function checkIsDue(now: number, checkTime: string, hasRunToday: boolean, workingDay: boolean): boolean {
  if (hasRunToday || !workingDay) return false;
  const t = new Date(now + IST_OFFSET_MS).toISOString().slice(11, 16);
  return t >= checkTime;
}

/* ---------- exports ---------- */

export interface CoverageCsvRow {
  classLabel: string;
  divisionLabel: string;
  subjectName: string;
  teacher: string;
  done: number;
  active: number;
  percent: number;
  plannedByToday: number;
  plannedPercent: number;
  lag: number;
  statusLabel: string;
  current: string;
}

export const COVERAGE_HEADERS = ['Class', 'Division', 'Subject', 'Teacher', 'Chapters done', 'Chapters total', 'Percent covered', 'Planned by date', 'Planned percent', 'Lag', 'Status', 'Current chapter'];

export function coverageCsv(rows: readonly CoverageCsvRow[], totals: readonly { label: string; done: number; active: number; percent: number; planned: number; plannedPercent: number; behind: number }[]): string {
  const lines = [csvLine(COVERAGE_HEADERS)];
  for (const r of rows) {
    lines.push(csvLine([r.classLabel, r.divisionLabel, r.subjectName, r.teacher, String(r.done), String(r.active), `${r.percent}%`, String(r.plannedByToday), `${r.plannedPercent}%`, String(r.lag), r.statusLabel, r.current]));
  }
  for (const t of totals) lines.push(csvLine([t.label, 'Total', '', '', String(t.done), String(t.active), `${t.percent}%`, String(t.planned), `${t.plannedPercent}%`, '', t.behind > 0 ? `${t.behind} behind` : 'on track', '']));
  return lines.join('\n');
}

/** "7-B" and "Mathematics" for a file name: letters, digits and dashes only. */
export const fileSafe = (v: string): string => v.replace(/[^A-Za-z0-9]+/g, '');
