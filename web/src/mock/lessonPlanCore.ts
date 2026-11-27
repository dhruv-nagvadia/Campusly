import type {
  LessonPlanChapterChoiceDto,
  LessonPlanDueDto,
  LessonPlanFormLineDto,
  LessonPlanHeaderDto,
  LessonPlanHistoryRowDto,
  LessonPlanLineDto,
  LessonPlanLimitsDto,
} from '@/api/dto/lessonPlans';
import type { LessonPlanGlanceDto, LessonPlanWeekState, PlanChapterStatus, SyllabusSettingsDto } from '@/api/dto/syllabus';
import { classIndex, type ClassKey } from '@/domain/school';
import { sectionOf, teachingDatesBetween, type TeachCalendar } from '@/domain/syllabus';
import {
  addWeeks,
  dueAtOf,
  dueDateOf,
  dueText,
  LESSON_PLAN_LIMITS,
  LP_TEXTS,
  opensOnOf,
  weekEndOf,
  weekInYear,
  weekMonday,
  weekStateOf,
  writeWindow,
  type WriteWindow,
} from '@/domain/lessonPlan';
import type {
  AcademicYearRecord,
  ClassRecord,
  DivisionRecord,
  LessonPlanLineRecord,
  LessonPlanRecord,
  LessonPlanVersionRecord,
  MockDb,
  PersonRecord,
  StaffRecord,
  SyllabusRecord,
} from './db';
import { isExemptPerson } from './lessonPlanAccess';
import { staffName } from './leaveService';
import { type SylX } from './syllabusAccess';
import { availablePeriods, chapterNumbers, classLabelOf, divisionLabelOfRec, slotOfClass, streamLabelOf, syllabusOfSlot, teachCalendar, yearEditable } from './syllabusCore';
import { settingsOf } from './syllabusPlanService';
import { divisionChapters, type DivChapter } from './syllabusProgressCore';
import { subjectNameOf } from './syllabusService';

/**
 * Data lookups and the derived state of Flow 14c-3 lesson plans (no access gates, no messages): the working year and settings, the week
 * context (teaching dates, due time, window), the blocks a teacher has in a week, leave cover, the week state, the chapters of a block and the
 * line and header shapes. Access and reviewers are in lessonPlanAccess.ts, the rules in lessonPlanService.ts, lists and detail in lessonPlanViews.ts.
 */

export const LIMITS: LessonPlanLimitsDto = { ...LESSON_PLAN_LIMITS };

/* ---------- the environment of one request ---------- */

export interface WeekCtx {
  week: string;
  /** Teaching dates of the week inside the year. */
  dates: string[];
  /** The last teaching date; null when the week has none. */
  endsOn: string | null;
  opensOn: string;
  dueDate: string;
  dueAt: number;
  window: WriteWindow;
  passed: boolean;
}

export interface Block {
  key: string;
  division: DivisionRecord;
  cls: ClassRecord;
  subjectId: string;
  stream: string;
  /** Periods in the published timetable that week. */
  periods: number;
}

export interface BlockSet {
  blocks: Block[];
  /** The person has an allocation in force on a teaching date of the week (even a block with no period). */
  hasAllotment: boolean;
  exempt: boolean;
}

/** What the week and plan rules need of a request: the database, the school and the clock (a Trust read builds it without a person). */
export type PlanBase = Pick<SylX, 'db' | 'school' | 'today' | 'now'>;

export interface PlanEnv {
  x: PlanBase;
  year: AcademicYearRecord;
  settings: SyllabusSettingsDto;
  cal: TeachCalendar;
  weeks: Map<string, WeekCtx>;
  blocks: Map<string, BlockSet>;
}

export function planEnv(x: PlanBase, year: AcademicYearRecord): PlanEnv {
  return { x, year, settings: settingsOf(x.db, x.school.id, year).settings, cal: teachCalendar(x.db, year), weeks: new Map(), blocks: new Map() };
}

export function weekCtx(env: PlanEnv, week: string): WeekCtx {
  const hit = env.weeks.get(week);
  if (hit) return hit;
  const from = week < env.year.start ? env.year.start : week;
  const end = weekEndOf(week);
  const to = end > env.year.end ? env.year.end : end;
  const dates = teachingDatesBetween(env.cal, from, to);
  const endsOn = dates.length > 0 ? (dates[dates.length - 1] as string) : null;
  const opensOn = opensOnOf(week, env.settings);
  const dueAt = dueAtOf(week, env.settings);
  const ctx: WeekCtx = { week, dates, endsOn, opensOn, dueDate: dueDateOf(week, env.settings), dueAt, window: writeWindow(opensOn, endsOn, env.x.today), passed: env.x.now >= dueAt };
  env.weeks.set(week, ctx);
  return ctx;
}

export function dueDto(env: PlanEnv, w: WeekCtx): LessonPlanDueDto {
  return { date: w.dueDate, time: env.settings.dueTime, text: dueText(env.settings, w.passed), passed: w.passed, opensOn: w.opensOn, endsOn: w.endsOn };
}

/* ---------- people and plans ---------- */

export const staffOfSchool = (db: MockDb, schoolId: string): StaffRecord[] => db.staff.filter((s) => s.schoolId === schoolId);

export const planOf = (db: MockDb, schoolId: string, staffId: string, week: string): LessonPlanRecord | undefined =>
  db.lessonPlans.find((p) => p.schoolId === schoolId && p.staffId === staffId && p.week === week);

export const versionsOf = (db: MockDb, planId: string): LessonPlanVersionRecord[] => db.lessonPlanVersions.filter((v) => v.planId === planId);

const inForce = (r: { from: string; to?: string }, d: string): boolean => r.from <= d && (!r.to || r.to >= d);

const classOrder = (c: ClassRecord): number => classIndex(c.key);

/** The blocks of a teacher in a week: division-subjects allotted on a teaching date with at least one period (R25), the section setting applied. */
export function blocksOf(env: PlanEnv, staff: StaffRecord, week: string): BlockSet {
  const cacheKey = `${staff.id}|${week}`;
  const hit = env.blocks.get(cacheKey);
  if (hit) return hit;
  const { db, school, today } = env.x;
  const w = weekCtx(env, week);
  const exempt = isExemptPerson(db, school, staff.personId, today);
  const left = staff.status === 'left' && (staff.lastWorkingDay ?? '') < week;
  const groups = new Map<string, { division: DivisionRecord; cls: ClassRecord; subjectId: string; stream: string; dates: Set<string> }>();
  let hasAllotment = false;
  if (!left) {
    for (const r of db.subjectAllocations) {
      if (r.yearId !== env.year.id || r.staffId !== staff.id) continue;
      const dates = w.dates.filter((d) => inForce(r, d));
      if (dates.length === 0) continue;
      hasAllotment = true;
      const division = db.divisions.find((d) => d.id === r.divisionId);
      const cls = division ? db.classes.find((c) => c.id === division.classId) : undefined;
      const stream = division?.stream ?? '';
      if (!division || !cls || !slotOfClass(db, cls, r.subjectId, stream)) continue;
      const key = `${division.id}:${r.subjectId}`;
      const g = groups.get(key) ?? { division, cls, subjectId: r.subjectId, stream, dates: new Set<string>() };
      for (const d of dates) g.dates.add(d);
      groups.set(key, g);
    }
  }
  const blocks: Block[] = [];
  for (const [key, g] of groups) {
    if (env.settings.lessonPlansFor === 'sections' && !env.settings.sections.includes(sectionOf(g.cls.key))) continue;
    const periods = availablePeriods(db, school.id, env.year, g.division, g.subjectId, [...g.dates].sort());
    if (periods > 0) blocks.push({ key, division: g.division, cls: g.cls, subjectId: g.subjectId, stream: g.stream, periods });
  }
  blocks.sort((a, b) => classOrder(a.cls) - classOrder(b.cls) || a.division.name.localeCompare(b.division.name) || subjectNameOf(db, a.subjectId).localeCompare(subjectNameOf(db, b.subjectId)));
  const out: BlockSet = { blocks, hasAllotment, exempt };
  env.blocks.set(cacheKey, out);
  return out;
}

/** Approved leave on every teaching date of the week (BR-31-07, R25): a half day does not count, a pending leave does not count. */
export function leaveCover(db: MockDb, staffId: string, dates: readonly string[]): { on: boolean; from: string; to: string } {
  if (dates.length === 0) return { on: false, from: '', to: '' };
  const apps = db.leaveApplications.filter((a) => a.staffId === staffId && a.status === 'Approved');
  const covered = (d: string): boolean => apps.some((a) => a.from <= d && (a.endedOn ?? a.to) >= d && a.parts.some((p) => p.from <= d && p.to >= d && p.half === 'none'));
  const on = dates.every(covered);
  return { on, from: dates[0] as string, to: dates[dates.length - 1] as string };
}

export interface StaffWeek {
  staff: StaffRecord;
  person: PersonRecord;
  week: string;
  ctx: WeekCtx;
  state: LessonPlanWeekState;
  late: boolean;
  plan: LessonPlanRecord | undefined;
  blocks: Block[];
  /** Why there is nothing to write (not asked, on leave, no school), else null. */
  reason: string | null;
  note: string | null;
  /** Classes the plan or the blocks cover (decides who reviews). */
  keys: ClassKey[];
}

export const classKeysOfLines = (db: MockDb, lines: readonly { divisionId: string }[]): ClassKey[] => {
  const out = new Set<ClassKey>();
  for (const l of lines) {
    const d = db.divisions.find((v) => v.id === l.divisionId);
    const c = d ? db.classes.find((v) => v.id === d.classId) : undefined;
    if (c) out.add(c.key);
  }
  return [...out];
};

/** The week state of one staff member (R25 to R27, section 20 rule 2). */
export function staffWeek(env: PlanEnv, staff: StaffRecord, week: string): StaffWeek {
  const { db, school } = env.x;
  const ctx = weekCtx(env, week);
  const plan = planOf(db, school.id, staff.id, week);
  const set = blocksOf(env, staff, week);
  const cover = leaveCover(db, staff.id, ctx.dates);
  const state = weekStateOf({
    none: env.settings.lessonPlansFor === 'none',
    noTeaching: ctx.dates.length === 0,
    exempt: set.exempt,
    hasBlocks: set.blocks.length > 0,
    onLeave: cover.on,
    plan: plan ? { status: plan.status } : null,
    duePassed: ctx.passed,
  });
  let reason: string | null = null;
  let note: string | null = null;
  if (state === 'not_required') reason = env.settings.lessonPlansFor === 'none' ? LP_TEXTS.noneAsked : set.exempt ? LP_TEXTS.leadersExempt : set.hasAllotment ? LP_TEXTS.noPeriods : LP_TEXTS.noAllotment;
  else if (state === 'no_school') reason = LP_TEXTS.noSchool;
  else if (state === 'on_leave') {
    reason = LP_TEXTS.onLeave;
    note = LP_TEXTS.onLeaveNote(cover.from, cover.to);
  }
  const keys = plan && plan.status !== 'draft' ? classKeysOfLines(db, plan.lines) : [...new Set(set.blocks.map((b) => b.cls.key))];
  const person = db.people.find((p) => p.id === staff.personId) as PersonRecord;
  return { staff, person, week, ctx, state, late: plan?.late ?? false, plan, blocks: set.blocks, reason, note, keys };
}

/* ---------- the syllabus of a block ---------- */

export interface SylInfo {
  syl: SyllabusRecord | undefined;
  published: boolean;
  list: DivChapter[];
  /** The chapter now being taught: first not done, not dropped, not excluded. */
  now: DivChapter | null;
}

export function sylInfoOf(env: PlanEnv, division: DivisionRecord, cls: ClassRecord, subjectId: string): SylInfo {
  const { db, today } = env.x;
  const syl = syllabusOfSlot(db, env.year.id, cls.id, division.stream ?? '', subjectId);
  const published = syl?.status === 'published';
  const list = published && syl ? divisionChapters(db, syl, division.id, subjectId, today) : [];
  const now = list.find((c) => !c.excluded && !c.state.done) ?? null;
  return { syl, published, list, now };
}

/** The first active topic with no live tick, or the chapter's own name when it has no topics (or all are ticked). */
export function nextTopicOf(c: DivChapter): string {
  const topics = c.chapter.topics.filter((t) => t.status === 'active');
  if (topics.length === 0) return c.chapter.name;
  const live = c.ticks.filter((t) => !t.undone);
  if (live.some((t) => t.topicId === null)) return c.chapter.name;
  return topics.find((t) => !live.some((r) => r.topicId === t.id))?.name ?? c.chapter.name;
}

const statusOfChapter = (c: DivChapter): PlanChapterStatus => (c.state.done ? 'done' : c.state.started ? 'in_progress' : c.plannedStart !== null && c.plannedEnd !== null ? 'planned' : 'no_date');

/** Active chapters in the division's order, "Not for this division" left out; empty when the syllabus is not published. */
export function chapterChoices(info: SylInfo): LessonPlanChapterChoiceDto[] {
  return info.list
    .filter((c) => !c.excluded)
    .map((c) => ({
      chapterId: c.chapter.id,
      number: c.number,
      unitName: c.unit.name,
      name: c.chapter.name,
      status: statusOfChapter(c),
      plannedStart: c.plannedStart,
      plannedEnd: c.plannedEnd,
      isNow: info.now?.chapter.id === c.chapter.id,
      nextTopic: nextTopicOf(c),
    }));
}

/** The chapter and topic a new block starts with (US-31-04): the chapter now being taught, in Revision the last active chapter. */
export function prefillOf(info: SylInfo): { chapterId: string | null; topic: string } {
  const open = info.list.filter((c) => !c.excluded);
  const pick = info.now ?? open[open.length - 1];
  return pick ? { chapterId: pick.chapter.id, topic: nextTopicOf(pick) } : { chapterId: null, topic: '' };
}

export const lineKey = (divisionId: string, subjectId: string): string => `${divisionId}:${subjectId}`;

/** A new block with the chapter and topic suggested from the syllabus. */
export function prefilledRecord(env: PlanEnv, b: Block): LessonPlanLineRecord {
  const p = prefillOf(sylInfoOf(env, b.division, b.cls, b.subjectId));
  return { key: b.key, divisionId: b.division.id, subjectId: b.subjectId, chapterId: p.chapterId, topic: p.topic, method: '', activity: '', homework: '', noClass: false, noClassReason: null };
}

/* ---------- line and header shapes ---------- */

interface ChapterRef {
  chapterId: string;
  number: number;
  name: string;
  unitName: string;
}

function chapterRefOf(syl: SyllabusRecord | undefined, chapterId: string | null): ChapterRef | null {
  if (!syl || !chapterId) return null;
  const numbers = chapterNumbers(syl);
  for (const u of syl.units) {
    const c = u.chapters.find((v) => v.id === chapterId);
    if (c) return { chapterId, number: numbers.get(c.id) ?? 0, name: c.name, unitName: u.name };
  }
  return null;
}

/** The saved line as the screens show it (labels, periods of that week, the chapter even when it was dropped since). */
export function lineDto(env: PlanEnv, w: WeekCtx, rec: LessonPlanLineRecord): LessonPlanLineDto {
  const { db, school } = env.x;
  const division = db.divisions.find((d) => d.id === rec.divisionId);
  const cls = division ? db.classes.find((c) => c.id === division.classId) : undefined;
  const stream = division?.stream ?? '';
  const syl = cls ? syllabusOfSlot(db, env.year.id, cls.id, stream, rec.subjectId) : undefined;
  const ch = chapterRefOf(syl, rec.chapterId);
  return {
    key: rec.key,
    divisionId: rec.divisionId,
    divisionLabel: division ? divisionLabelOfRec(db, division) : rec.divisionId,
    classLabel: cls ? classLabelOf(cls) : '',
    subjectId: rec.subjectId,
    subjectName: subjectNameOf(db, rec.subjectId),
    stream,
    streamLabel: cls ? streamLabelOf(cls, stream) : null,
    periods: division ? availablePeriods(db, school.id, env.year, division, rec.subjectId, w.dates) : 0,
    chapterId: rec.chapterId,
    chapterNumber: ch?.number ?? null,
    chapterName: ch?.name ?? null,
    unitName: ch?.unitName ?? null,
    topic: rec.topic,
    method: rec.method,
    activity: rec.activity,
    homework: rec.homework,
    noClass: rec.noClass,
    noClassReason: rec.noClassReason,
  };
}

/** A block of the form: the line plus the chapters to pick from. */
export function formLineDto(env: PlanEnv, w: WeekCtx, rec: LessonPlanLineRecord, prefilled: boolean, editable: boolean): LessonPlanFormLineDto {
  const { db } = env.x;
  const division = db.divisions.find((d) => d.id === rec.divisionId);
  const cls = division ? db.classes.find((c) => c.id === division.classId) : undefined;
  const info = division && cls ? sylInfoOf(env, division, cls, rec.subjectId) : null;
  const chapters = editable && info ? chapterChoices(info) : [];
  return {
    ...lineDto(env, w, rec),
    prefilled,
    syllabusState: info?.published ? 'published' : 'not_published',
    chapterRequired: !!info?.published && chapterChoices(info).length > 0 && !rec.noClass,
    chapters,
  };
}

export function headerDto(p: LessonPlanRecord): LessonPlanHeaderDto {
  return {
    id: p.id,
    number: p.number,
    status: p.status,
    version: p.version,
    late: p.late,
    submittedAt: p.submittedAt,
    firstSubmittedAt: p.firstSubmittedAt,
    reviewedBy: p.reviewedBy,
    reviewerRole: p.reviewerRole,
    reviewedAt: p.reviewedAt,
    reviewedVersion: p.reviewedVersion,
    remark: p.remark,
    updatedAt: p.updatedAt,
  };
}

/** Within one moment and version a decision comes after the send, a reopen after an approval. */
const ACTION_RANK = (action: string): number => (action === 'submitted' ? 0 : action === 'edited' ? 1 : action === 'reopened' ? 3 : 2);

export function historyDto(env: PlanEnv, w: WeekCtx, rows: readonly LessonPlanVersionRecord[]): LessonPlanHistoryRowDto[] {
  return [...rows]
    .sort((a, b) => b.at - a.at || (b.version ?? 0) - (a.version ?? 0) || ACTION_RANK(b.action) - ACTION_RANK(a.action) || (a.id < b.id ? 1 : -1))
    .map((r) => ({ id: r.id, version: r.version, action: r.action, by: r.by, byRole: r.byRole, at: r.at, remark: r.remark, lines: r.lines.map((l) => lineDto(env, w, l)) }));
}

/* ---------- the glance (c7 banner, Home card) ---------- */

export function glanceOf(sw: StaffWeek, env: PlanEnv): LessonPlanGlanceDto {
  return { week: sw.week, weekLabel: LP_TEXTS.weekHeading(sw.week), state: sw.state, late: sw.late, dueDate: sw.ctx.dueDate, dueText: dueText(env.settings, sw.ctx.passed) };
}

export const personNameOf = (db: MockDb, staff: StaffRecord): string => staffName(db, staff);

/* ---------- the year, the default week ---------- */

/** Lesson plans change only in a Current year or a Reopened one (R32). */
export const planYearOpen = (y: Pick<AcademicYearRecord, 'status' | 'reopen'>): boolean => y.status !== 'upcoming' && yearEditable(y);

/** Why plans cannot change in this year, or null. */
export function yearBlockReason(y: Pick<AcademicYearRecord, 'status' | 'reopen'>): string | null {
  if (y.status === 'upcoming') return LP_TEXTS.yearNotCurrent;
  return yearEditable(y) ? null : LP_TEXTS.yearClosed;
}

/** The states in which a teacher still has a plan to write or to send again. */
export const WRITABLE_STATES: readonly LessonPlanWeekState[] = ['waiting', 'draft', 'returned', 'not_submitted'];

/** The week "Lesson plan" opens on: the first writable week (this week, then next), else the next open week, else this week (section 20 rule 9). */
export function defaultWeek(env: PlanEnv, staff: StaffRecord): string {
  const { today } = env.x;
  const thisWeek = weekMonday(today);
  const next = addWeeks(thisWeek, 1);
  const cand = [thisWeek, next].filter((w) => weekInYear(w, env.year));
  for (const w of cand) {
    if (weekCtx(env, w).window === 'open' && WRITABLE_STATES.includes(staffWeek(env, staff, w).state)) return w;
  }
  if (cand.includes(next) && weekCtx(env, next).window === 'open') return next;
  return cand.includes(thisWeek) ? thisWeek : (cand[0] ?? weekMonday(env.year.start));
}
