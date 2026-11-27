import type { LessonPlanReviewState, LessonPlanStatus, NoClassReason } from '@/api/dto/lessonPlans';
import type { LessonPlanWeekState, SyllabusSettingsDto } from '@/api/dto/syllabus';
import { addDaysIso, daysBetween } from './academic';
import { csvLine, plural, shortDay, WEEKDAY_NAMES } from './syllabus';
import { mondayOf } from './timetable';

/**
 * Flow 14c-3 rules, pure functions only (brief 3.6, R24 to R29, R32 and section 20): the week windows, what is writable, the due rules, the week
 * state of a teacher, the limits and the line checks, the compliance maths, the default weeks, the texts staff receive and the two CSV files.
 * The server (src/mock/lessonPlan*.ts) and the tests share these.
 */

export const LESSON_PLAN_LIMITS = { textMax: 500, remarkMin: 10, remarkMax: 500 } as const;
export const REQUEST_ID_MAX = 100;
/** Weeks listed before this week in the switchers (this week and next week come on top). */
export const EARLIER_WEEKS = 10;
/** Other weeks with plans waiting that the review page lists. */
export const OTHER_WEEKS_MAX = 8;
/** The compliance file covers at most this many weeks. */
export const COMPLIANCE_MAX_WEEKS = 26;

export const NO_CLASS_REASONS: readonly NoClassReason[] = ['exam', 'revision_test', 'activity_week', 'other'];
export const isNoClassReason = (v: unknown): v is NoClassReason => typeof v === 'string' && (NO_CLASS_REASONS as readonly string[]).includes(v);
export const NO_CLASS_TEXT: Record<NoClassReason, string> = { exam: 'Exam', revision_test: 'Revision test', activity_week: 'Activity week', other: 'Other' };

/** The states a reviewer's list holds, in the order of the tabs. */
export const REVIEW_ORDER: readonly LessonPlanReviewState[] = ['submitted', 'approved', 'returned', 'not_submitted', 'on_leave', 'waiting'];
export const isReviewState = (v: unknown): v is LessonPlanReviewState => typeof v === 'string' && (REVIEW_ORDER as readonly string[]).includes(v);

/* ---------- sentences the screens show (one place so the tests and the service agree) ---------- */

export const LP_TEXTS = {
  noneAsked: 'Your school does not ask for lesson plans.',
  leadersExempt: 'Lesson plans are not asked from the Principal, the Vice Principal and the office.',
  noAllotment: 'You have no subject allotted yet.',
  noPeriods: 'You have no periods this week.',
  onLeave: 'You are on approved leave this week. No lesson plan is needed.',
  noSchool: 'No school this week.',
  trusteeWrite: 'Trustees do not write lesson plans.',
  trusteeDecide: 'Trustees can read lesson plans but not decide them.',
  ownPlan: 'You cannot approve your own plan.',
  approvedReadOnly: 'This plan is approved. Ask your coordinator to reopen it.',
  yearClosed: 'This year is closed.',
  yearNotCurrent: 'Lesson plans start when the year starts.',
  outsideYear: 'That week is outside the academic year.',
  notOpen: (week: string, opens: string): string => `You can write the plan for the week of ${shortDay(week)} from ${shortDay(opens)}.`,
  weekOver: (week: string): string => `The week of ${shortDay(week)} is over. A plan can no longer be sent for it.`,
  copyNone: 'Last week has no lesson plan to copy.',
  copyReadOnly: 'This plan is read only.',
  chooseTopic: 'Write the topic.',
  chooseMethod: 'Write the teaching method.',
  chooseChapter: 'Choose the chapter.',
  chooseReason: 'Choose a reason.',
  tooLong: (max: number): string => `Use up to ${max} characters.`,
  remarkLength: (min: number, max: number): string => `Write ${min} to ${max} characters`,
  onLeaveNote: (from: string, to: string): string => (from === to ? `On leave on ${shortDay(from)}` : `On leave from ${shortDay(from)} to ${shortDay(to)}`),
  weekHeading: (week: string): string => `Week of ${shortDay(week)} ${week.slice(0, 4)}`,
  weekRange: (week: string): string => `${shortDay(week)} to ${shortDay(addDaysIso(week, 6))}`,
  copiedFrom: (week: string): string => `Copied from the week of ${shortDay(week)}.`,
  alreadyDecided: (status: 'approved' | 'returned', by: string): string => `Already ${status} by ${by}.`,
  // messages to people
  submittedTo: (teacher: string, week: string): string => `${teacher} sent the lesson plan for the week of ${shortDay(week)}.`,
  approvedTo: (week: string): string => `Your lesson plan for the week of ${shortDay(week)} is approved.`,
  returnedTo: (remark: string): string => `Your lesson plan is returned. Remark: ${remark}`,
  reopenedTo: (week: string, remark: string): string => `Your lesson plan for the week of ${shortDay(week)} was reopened. Remark: ${remark}`,
  reminder: (week: string, dayName: string): string => `Your lesson plan for the week of ${shortDay(week)} is due on ${dayName}.`,
  notSubmittedTeacher: 'Lesson plan for this week is not submitted.',
  notSubmittedLeader: (n: number, week: string): string => `${n === 1 ? '1 teacher has' : `${n} teachers have`} not sent the lesson plan for the week of ${shortDay(week)}.`,
  // answers
  draftSaved: 'Draft saved.',
  sent: 'Lesson plan sent to the coordinator.',
  changesSaved: (v: number): string => `Changes saved. The coordinator will see version ${v}.`,
  sentAgain: (v: number): string => `Plan sent again. Version ${v}.`,
  approvedAnswer: 'Lesson plan approved.',
  returnedAnswer: (name: string): string => `Lesson plan returned to ${name}.`,
  reopenedAnswer: (name: string): string => `Lesson plan reopened. It is back with ${name}.`,
  approveAll: (n: number, changed: number): string => `${plural(n, 'lesson plan', 'lesson plans')} approved.${changed > 0 ? ` ${plural(changed, 'plan', 'plans')} changed and ${changed === 1 ? 'was' : 'were'} left for you to read.` : ''}`,
};

/* ---------- weeks ---------- */

/** A week is the Monday date; any date is moved to its Monday. */
export const weekMonday = (date: string): string => mondayOf(date);
export const weekEndOf = (week: string): string => addDaysIso(week, 6);
export const addWeeks = (week: string, n: number): string => addDaysIso(week, 7 * n);

/** The week overlaps the academic year. */
export const weekInYear = (week: string, year: { start: string; end: string }): boolean => weekEndOf(week) >= year.start && week <= year.end;

export type WeekKind = 'earlier' | 'this' | 'next' | 'later';
export function weekKindOf(week: string, today: string): WeekKind {
  const diff = daysBetween(mondayOf(today), week);
  return diff < 0 ? 'earlier' : diff === 0 ? 'this' : diff === 7 ? 'next' : 'later';
}

/* ---------- due, reminders, windows (R26, R27, Q21, section 20 rule 2 and 8) ---------- */

export const IST_MS = 19_800_000;
/** The epoch millisecond of a school date and `HH:MM` in school time (IST). */
export const momentOf = (date: string, time: string): number => Date.parse(`${date}T${time}:00+05:30`);
/** The school calendar day of a moment. */
export const dayOfMoment = (at: number): string => new Date(at + IST_MS).toISOString().slice(0, 10);
export const timeOfMoment = (at: number): string => new Date(at + IST_MS).toISOString().slice(11, 16);

/** The due day of the plan of a week: `dueDay` (1 Monday to 7 Sunday) of the week before it. */
export const dueDateOf = (week: string, s: Pick<SyllabusSettingsDto, 'dueDay'>): string => addDaysIso(week, s.dueDay - 8);
export const dueAtOf = (week: string, s: Pick<SyllabusSettingsDto, 'dueDay' | 'dueTime'>): number => momentOf(dueDateOf(week, s), s.dueTime);
/** The day the plan can first be started: the day after the previous plan's due day. */
export const opensOnOf = (week: string, s: Pick<SyllabusSettingsDto, 'dueDay'>): string => addDaysIso(dueDateOf(week, s), -6);

/** The nearest `firstReminderDay` before the due day. */
export function firstReminderDateOf(week: string, s: Pick<SyllabusSettingsDto, 'dueDay' | 'firstReminderDay'>): string {
  const back = (s.dueDay - s.firstReminderDay + 7) % 7 || 7;
  return addDaysIso(dueDateOf(week, s), -back);
}
export const firstReminderAtOf = (week: string, s: Pick<SyllabusSettingsDto, 'dueDay' | 'firstReminderDay' | 'firstReminderTime'>): number => momentOf(firstReminderDateOf(week, s), s.firstReminderTime);
export const secondReminderAtOf = (week: string, s: Pick<SyllabusSettingsDto, 'dueDay' | 'secondReminderTime'>): number => momentOf(dueDateOf(week, s), s.secondReminderTime);

export const dueText = (s: Pick<SyllabusSettingsDto, 'dueDay' | 'dueTime'>, passed: boolean): string => `${passed ? 'Was due' : 'Due'} ${WEEKDAY_NAMES[s.dueDay] ?? ''} ${s.dueTime}`;

export type WriteWindow = 'not_open' | 'open' | 'closed';
/** Can a plan of the week be written on `today`: from `opensOn` to the last teaching date of the week. A week with no teaching dates is closed. */
export function writeWindow(opensOn: string, endsOn: string | null, today: string): WriteWindow {
  if (endsOn === null) return 'closed';
  if (today < opensOn) return 'not_open';
  return today > endsOn ? 'closed' : 'open';
}

/** The moment the plan week stops being open for notices: the end of its last teaching date. */
export const weekEndsAt = (endsOn: string): number => momentOf(endsOn, '23:59') + 59_999;

export interface PlanItemsDue {
  reminder1: boolean;
  reminder2: boolean;
  notice: boolean;
}

/**
 * What the release of a plan week may send at `now` (section 20 rule 8): a reminder only while its moment has come and the due time has not; the
 * not-submitted notice from the due time to the end of the plan's week. A week with no teaching dates sends nothing.
 */
export function planItemsDue(week: string, s: SyllabusSettingsDto, endsOn: string | null, now: number): PlanItemsDue {
  if (endsOn === null) return { reminder1: false, reminder2: false, notice: false };
  const due = dueAtOf(week, s);
  return {
    reminder1: now >= firstReminderAtOf(week, s) && now < due,
    reminder2: now >= secondReminderAtOf(week, s) && now < due,
    notice: now >= due && now < weekEndsAt(endsOn),
  };
}

/**
 * The plan week "most recently due": the week of the latest due time that is not after `now`; the first week of the year while no due time has
 * passed (section 20 rule 9). `year` limits the choice.
 */
export function mostRecentlyDueWeek(now: number, today: string, s: Pick<SyllabusSettingsDto, 'dueDay' | 'dueTime'>, year: { start: string; end: string }): string {
  const first = mondayOf(year.start);
  const last = mondayOf(year.end);
  let w = addWeeks(mondayOf(today), 2);
  if (w > last) w = last;
  for (let i = 0; i < 60 && w >= first; i++, w = addWeeks(w, -1)) if (dueAtOf(w, s) <= now) return w;
  return first;
}

/* ---------- the week state of one teacher (3.6, R25, R27) ---------- */

export interface StateInput {
  /** The school's setting is None. */
  none: boolean;
  /** The week has no teaching dates. */
  noTeaching: boolean;
  /** The person is not asked by role (Principal, Vice Principal, Administrative Officer). */
  exempt: boolean;
  /** The person has at least one block (division-subject with a period) that week. */
  hasBlocks: boolean;
  /** Approved leave covers every teaching date of the week. */
  onLeave: boolean;
  plan: { status: LessonPlanStatus } | null;
  /** The due time has passed. */
  duePassed: boolean;
}

export function weekStateOf(i: StateInput): LessonPlanWeekState {
  if (i.none) return 'not_required';
  if (i.plan && i.plan.status !== 'draft') return i.plan.status;
  if (i.noTeaching) return 'no_school';
  if (i.exempt || !i.hasBlocks) return 'not_required';
  if (i.onLeave) return 'on_leave';
  if (i.duePassed) return 'not_submitted';
  return i.plan ? 'draft' : 'waiting';
}

/** The states of the people who must send a plan (R22: On leave, Not required and No school are left out). */
export const isRequiredState = (s: LessonPlanWeekState): boolean => s !== 'on_leave' && s !== 'not_required' && s !== 'no_school';

/** The state as a review row (not required and no school people are not listed). */
export const reviewStateOf = (s: LessonPlanWeekState): LessonPlanReviewState | null => (s === 'not_required' || s === 'no_school' ? null : s === 'draft' ? 'waiting' : s);

export interface TallyInput {
  state: LessonPlanReviewState;
  late: boolean;
}

export interface Tally {
  required: number;
  sent: number;
  submitted: number;
  approved: number;
  returned: number;
  notSubmitted: number;
  onLeave: number;
  waiting: number;
  late: number;
}

/** Tiles of a week (R22, section 20 rule 10): `sent` is Submitted plus Approved; Returned and Not submitted are not sent. */
export function tallyOf(rows: readonly TallyInput[]): Tally {
  const n = (s: LessonPlanReviewState): number => rows.filter((r) => r.state === s).length;
  const onLeave = n('on_leave');
  return {
    required: rows.length - onLeave,
    sent: n('submitted') + n('approved'),
    submitted: n('submitted'),
    approved: n('approved'),
    returned: n('returned'),
    notSubmitted: n('not_submitted'),
    onLeave,
    waiting: n('waiting'),
    late: rows.filter((r) => r.late && (r.state === 'submitted' || r.state === 'approved' || r.state === 'returned')).length,
  };
}

export const countsOf = (rows: readonly TallyInput[]): Record<LessonPlanReviewState, number> => {
  const out: Record<LessonPlanReviewState, number> = { submitted: 0, approved: 0, returned: 0, not_submitted: 0, on_leave: 0, waiting: 0 };
  for (const r of rows) out[r.state] += 1;
  return out;
};

export const reviewRank = (s: LessonPlanReviewState): number => REVIEW_ORDER.indexOf(s);

/** "7-A Mathematics, 7-B Mathematics and 2 more" */
export function subjectsText(labels: readonly string[]): string {
  if (labels.length <= 2) return labels.join(', ');
  return `${labels.slice(0, 2).join(', ')} and ${labels.length - 2} more`;
}

/* ---------- numbers ---------- */

export const lessonPlanNumber = (yearStart: string, seq: number): string => `LP/${yearStart.slice(2, 4)}/${String(seq).padStart(4, '0')}`;

/* ---------- text and line checks (R26) ---------- */

export const cleanText = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
export const tooLong = (v: string): boolean => v.length > LESSON_PLAN_LIMITS.textMax;

export interface LineCheckInput {
  topic: string;
  method: string;
  activity: string;
  homework: string;
  noClass: boolean;
  noClassReason: unknown;
  chapterId: string | null;
}

/**
 * Field problems of one block (`path` is `lines.N`). A Draft checks only lengths; a Submit also needs topic and method (unless "No class this
 * week"), a chapter when `chapterRequired`, and a reason on a "No class this week" block.
 */
export function lineProblems(line: LineCheckInput, path: string, submit: boolean, chapterRequired: boolean): Record<string, string> {
  const f: Record<string, string> = {};
  const long = LP_TEXTS.tooLong(LESSON_PLAN_LIMITS.textMax);
  if (tooLong(line.topic)) f[`${path}.topic`] = long;
  if (tooLong(line.method)) f[`${path}.method`] = long;
  if (tooLong(line.activity)) f[`${path}.activity`] = long;
  if (tooLong(line.homework)) f[`${path}.homework`] = long;
  if (!submit) return f;
  if (line.noClass) {
    if (!isNoClassReason(line.noClassReason)) f[`${path}.noClassReason`] = LP_TEXTS.chooseReason;
    return f;
  }
  if (line.topic === '') f[`${path}.topic`] = LP_TEXTS.chooseTopic;
  if (line.method === '') f[`${path}.method`] = LP_TEXTS.chooseMethod;
  if (chapterRequired && !line.chapterId) f[`${path}.chapterId`] = LP_TEXTS.chooseChapter;
  return f;
}

/** The remark of Return and Reopen: 10 to 500 characters (blank is its own error); an Approve remark is optional. */
export function remarkProblem(decision: 'approve' | 'return' | 'reopen', remark: string): 'REMARK_REQUIRED' | 'VALIDATION_ERROR' | null {
  if (decision === 'approve') return remark.length > LESSON_PLAN_LIMITS.remarkMax ? 'VALIDATION_ERROR' : null;
  if (remark === '') return 'REMARK_REQUIRED';
  return remark.length < LESSON_PLAN_LIMITS.remarkMin || remark.length > LESSON_PLAN_LIMITS.remarkMax ? 'VALIDATION_ERROR' : null;
}

/* ---------- the plan beside the syllabus (c12) ---------- */

export type PlanMatch = 'now' | 'later' | 'earlier' | 'done' | 'none';

export interface MatchInput {
  noClass: boolean;
  published: boolean;
  /** The chosen chapter: running number, position in the division's order, done, and whether it is still in the syllabus. */
  planned: { number: number; position: number; done: boolean } | null;
  /** The chapter now being taught: running number and position; null in Revision or when there is no teacher. */
  now: { number: number; position: number } | null;
}

export function matchOf(i: MatchInput): { match: PlanMatch; text: string } {
  if (i.noClass) return { match: 'none', text: 'No class this week.' };
  if (!i.published) return { match: 'none', text: 'The syllabus is not published.' };
  if (!i.planned) return { match: 'none', text: 'No chapter chosen.' };
  const c = `Chapter ${i.planned.number}`;
  if (i.planned.done) return { match: 'done', text: `${c} is already done.` };
  if (!i.now) return { match: 'later', text: `${c} is planned and no chapter is being taught now.` };
  if (i.planned.position === i.now.position) return { match: 'now', text: `${c} is the chapter now being taught.` };
  if (i.planned.position > i.now.position) return { match: 'later', text: `${c} comes after the chapter now being taught (Chapter ${i.now.number}).` };
  return { match: 'earlier', text: `${c} comes before the chapter now being taught (Chapter ${i.now.number}).` };
}

/* ---------- files ---------- */

export const PLAN_CSV_HEADERS = ['Week', 'Teacher', 'Status', 'Version', 'Late', 'Reviewed by', 'Remark', 'Class', 'Division', 'Subject', 'Chapter', 'Topic', 'Teaching method', 'Activity or aid', 'Homework planned', 'No class this week'];

export interface PlanCsvLine {
  classLabel: string;
  divisionLabel: string;
  subjectName: string;
  chapter: string;
  topic: string;
  method: string;
  activity: string;
  homework: string;
  noClass: string;
}

export interface PlanCsvHead {
  week: string;
  teacher: string;
  status: string;
  version: string;
  late: boolean;
  reviewedBy: string;
  remark: string;
}

export function planCsv(head: PlanCsvHead, lines: readonly PlanCsvLine[]): string {
  const rows = [csvLine(PLAN_CSV_HEADERS)];
  for (const l of lines) {
    rows.push(csvLine([head.week, head.teacher, head.status, head.version, head.late ? 'Yes' : '', head.reviewedBy, head.remark, l.classLabel, l.divisionLabel, l.subjectName, l.chapter, l.topic, l.method, l.activity, l.homework, l.noClass]));
  }
  return rows.join('\n');
}

export const COMPLIANCE_HEADERS = ['Week', 'Teacher', 'Subjects', 'State', 'Late', 'Submitted at', 'Version', 'Reviewed by', 'Reviewed at'];

export interface ComplianceCsvRow {
  week: string;
  teacher: string;
  subjects: string;
  state: string;
  late: boolean;
  submittedAt: string;
  version: string;
  reviewedBy: string;
  reviewedAt: string;
}

export const complianceCsv = (rows: readonly ComplianceCsvRow[]): string =>
  [csvLine(COMPLIANCE_HEADERS), ...rows.map((r) => csvLine([r.week, r.teacher, r.subjects, r.state, r.late ? 'Yes' : '', r.submittedAt, r.version, r.reviewedBy, r.reviewedAt]))].join('\n');

/** "2026-10-26 17:30" in school time for a file. */
export const stampOf = (at: number | null): string => (at === null ? '' : `${dayOfMoment(at)} ${timeOfMoment(at)}`);

/** The names of the review states for a file and a sentence. */
export const REVIEW_STATE_NAME: Record<LessonPlanReviewState, string> = {
  submitted: 'Submitted',
  approved: 'Approved',
  returned: 'Returned',
  not_submitted: 'Not submitted',
  on_leave: 'On leave',
  waiting: 'Not due yet',
};

/** A file name part: letters, digits and dashes. */
export const nameSafe = (v: string): string => v.trim().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
