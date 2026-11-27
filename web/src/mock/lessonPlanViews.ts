import type {
  ApprovableDto,
  LessonPlanBesideDto,
  LessonPlanDetailDto,
  LessonPlanReviewDto,
  LessonPlanReviewLineDto,
  LessonPlanReviewState,
  LessonPlanRowDto,
  LessonPlanTilesDto,
  ReviewWeekChoiceDto,
  WaitingWeekDto,
} from '@/api/dto/lessonPlans';
import type { LessonPlanCountDto } from '@/api/dto/syllabus';
import type { ChoiceDto } from '@/api/dto/syllabusProgress';
import { isIsoDate } from '@/domain/academic';
import {
  addWeeks,
  countsOf,
  EARLIER_WEEKS,
  isReviewState,
  LP_TEXTS,
  matchOf,
  mostRecentlyDueWeek,
  OTHER_WEEKS_MAX,
  reviewRank,
  reviewStateOf,
  subjectsText,
  tallyOf,
  weekInYear,
  weekKindOf,
  weekMonday,
  type Tally,
} from '@/domain/lessonPlan';
import { classIndex } from '@/domain/school';
import { TRUSTEE_READ } from '@/domain/syllabus';
import { figuresOfChapters, nowDto } from './syllabusProgressCore';
import type { AcademicYearRecord, ClassRecord, LessonPlanLineRecord, LessonPlanRecord, MockDb } from './db';
import { badRequest, forbidden, notFound } from './http';
import { canOpenReview, canReadPlan, isReviewerOf, isWholeSchoolReviewer, reviewersOf } from './lessonPlanAccess';
import {
  classKeysOfLines,
  dueDto,
  headerDto,
  historyDto,
  LIMITS,
  lineDto,
  planEnv,
  planYearOpen,
  staffOfSchool,
  staffWeek,
  sylInfoOf,
  versionsOf,
  weekCtx,
  yearBlockReason,
  type PlanBase,
  type PlanEnv,
  type StaffWeek,
} from './lessonPlanCore';
import { isTrustee, scopeLineOf, type SylAccess, type SylX } from './syllabusAccess';
import { classLabelOf, divisionLabelOfRec, teacherOf, workYear } from './syllabusCore';
import { statusError, subjectNameOf } from './syllabusService';

/**
 * Lists and detail of Flow 14c-3 lesson plans: the rows of a week (who owes a plan and in which state), the review list (c12), the plan detail
 * with each line beside the syllabus progress, the numbers of the c8 tile, the Home card and the Trust cards. Rules that change data are in
 * lessonPlanService.ts.
 */

const NOT_A_REVIEWER_LINE = 'Your role cannot review lesson plans.';

/* ---------- the rows of a week ---------- */

export interface PlanRow {
  sw: StaffWeek;
  state: LessonPlanReviewState;
  /** The sent lines of a plan with a sent version, else null. */
  sent: LessonPlanLineRecord[] | null;
  labels: string[];
}

/** The lines the reviewer reads: the last sent version (never the teacher's working copy of a Returned plan). */
export function sentLinesOf(db: MockDb, plan: LessonPlanRecord): LessonPlanLineRecord[] {
  const rows = versionsOf(db, plan.id)
    .filter((v) => v.lines.length > 0)
    .sort((a, b) => b.at - a.at || (a.version ?? 0) - (b.version ?? 0));
  const latest = rows.reduce<(typeof rows)[number] | undefined>((m, r) => (!m || (r.version ?? 0) > (m.version ?? 0) || ((r.version ?? 0) === (m.version ?? 0) && r.at >= m.at) ? r : m), undefined);
  return latest ? latest.lines : plan.lines;
}

const hasSent = (p: LessonPlanRecord | undefined): p is LessonPlanRecord => !!p && p.status !== 'draft';

function labelOfLine(db: MockDb, l: Pick<LessonPlanLineRecord, 'divisionId' | 'subjectId'>): string {
  const d = db.divisions.find((v) => v.id === l.divisionId);
  return `${d ? divisionLabelOfRec(db, d) : l.divisionId} ${subjectNameOf(db, l.subjectId)}`;
}

/** Every teacher of the school who owes (or sent) a plan for the week, as a review row; Not required and No school people are left out. */
export function weekRows(env: PlanEnv, week: string): PlanRow[] {
  const { db, school } = env.x;
  const out: PlanRow[] = [];
  for (const staff of staffOfSchool(db, school.id)) {
    const sw = staffWeek(env, staff, week);
    const state = reviewStateOf(sw.state);
    if (state === null) continue;
    const sent = hasSent(sw.plan) ? sentLinesOf(db, sw.plan) : null;
    const labels = sent ? sent.map((l) => labelOfLine(db, l)) : sw.blocks.map((b) => `${divisionLabelOfRec(db, b.division)} ${subjectNameOf(db, b.subjectId)}`);
    out.push({ sw, state, sent, labels });
  }
  return out;
}

/** The caller sees the row: the own plan, every row for the Principal, the Vice Principal and a Trustee, the rows the caller reviews. */
export function canSeeRow(env: PlanEnv, acc: SylAccess, sw: StaffWeek): boolean {
  const { db, school, today } = env.x;
  if (isTrustee(acc)) return true;
  if (acc.personId === sw.person.id) return true;
  if (isWholeSchoolReviewer(acc)) return true;
  return canOpenReview(acc) && reviewersOf(db, school, sw.person.id, sw.keys, today).includes(acc.personId);
}

const rowKeys = (db: MockDb, r: PlanRow): ReturnType<typeof classKeysOfLines> => (r.sent ? classKeysOfLines(db, r.sent) : r.sw.keys);

/** Can this row's plan be decided by the caller (a Submitted plan, the caller a reviewer, not the author). */
function decidable(env: PlanEnv, acc: SylAccess, r: PlanRow): boolean {
  const p = r.sw.plan;
  return !!p && p.status === 'submitted' && isReviewerOf(env.x.db, env.x.school, acc, p.personId, rowKeys(env.x.db, r), env.x.today);
}

/** Tiles and the Trust and Home numbers of a set of rows. */
export const tilesDto = (rows: readonly PlanRow[]): LessonPlanTilesDto => tallyOf(rows.map((r) => ({ state: r.state, late: r.sw.late })));

export const planCount = (t: Tally, week: string, toReview: number): LessonPlanCountDto => ({ week, weekLabel: LP_TEXTS.weekHeading(week), submitted: t.sent, required: t.required, toReview });

/** Submitted plans the caller may decide, over every week of the year (the plan of the caller is not counted). */
export function toReviewCount(env: PlanEnv, acc: SylAccess): number {
  const { db, school, today } = env.x;
  if (isTrustee(acc) || !canOpenReview(acc)) return 0;
  return db.lessonPlans.filter((p) => p.schoolId === school.id && p.yearId === env.year.id && p.status === 'submitted' && isReviewerOf(db, school, acc, p.personId, classKeysOfLines(db, p.lines), today)).length;
}

/* ---------- the numbers of c8, Home, Trust and the check ---------- */

/** Null when the school does not ask for plans or the year is not open for them. */
export function planYearOf(db: MockDb, schoolId: string): AcademicYearRecord | null {
  const year = workYear(db, schoolId);
  return year && planYearOpen(year) ? year : null;
}

export function countFor(x: SylX, acc: SylAccess | null): LessonPlanCountDto | null {
  const year = planYearOf(x.db, x.school.id);
  if (!year) return null;
  const env = planEnv(x, year);
  if (env.settings.lessonPlansFor === 'none') return null;
  const week = mostRecentlyDueWeek(x.now, x.today, env.settings, year);
  const rows = weekRows(env, week).filter((r) => acc === null || canSeeRow(env, acc, r.sw));
  return planCount(tilesDto(rows), week, acc ? toReviewCount(env, acc) : 0);
}

/** The whole school, for a Trust card (nobody decides there). */
export function countOfSchool(base: PlanBase): LessonPlanCountDto | null {
  const year = planYearOf(base.db, base.school.id);
  if (!year) return null;
  const env = planEnv(base, year);
  if (env.settings.lessonPlansFor === 'none') return null;
  const week = mostRecentlyDueWeek(base.now, base.today, env.settings, year);
  return planCount(tilesDto(weekRows(env, week)), week, 0);
}

/* ---------- c12: the review list ---------- */

export interface ReviewQuery {
  week?: string | undefined;
  state?: string | undefined;
  classId?: string | undefined;
  teacherId?: string | undefined;
}

/** Review readers: the builders and the Trustees. */
export function reviewGate(acc: SylAccess): void {
  if (!isTrustee(acc) && !canOpenReview(acc)) throw forbidden('NOT_ALLOWED', NOT_A_REVIEWER_LINE);
}

export function weekOf(raw: string | undefined, year: AcademicYearRecord, field: string): string {
  if (typeof raw !== 'string' || !isIsoDate(raw)) throw badRequest('VALIDATION_ERROR', 'Choose a week.', { [field]: 'Choose a week' });
  const w = weekMonday(raw);
  if (!weekInYear(w, year)) throw badRequest('VALIDATION_ERROR', LP_TEXTS.outsideYear, { [field]: LP_TEXTS.outsideYear });
  return w;
}

function rowDto(env: PlanEnv, x: SylX, r: PlanRow, openToDecide: boolean): LessonPlanRowDto {
  const { db } = env.x;
  const p = hasSent(r.sw.plan) ? r.sw.plan : undefined;
  const own = r.sw.person.id === x.person.id;
  const lines = r.sent ?? [];
  const reviewer = !!p && isReviewerOf(db, x.school, x.acc, p.personId, rowKeys(db, r), x.today);
  const can = !!p && p.status === 'submitted' && reviewer && openToDecide;
  let reason: string | null = null;
  if (p && !can) {
    if (own) reason = LP_TEXTS.ownPlan;
    else if (isTrustee(x.acc)) reason = LP_TEXTS.trusteeDecide;
    else if (x.lock) reason = x.lock;
    else if (yearBlockReason(env.year)) reason = yearBlockReason(env.year);
    else if (p.status === 'approved' || p.status === 'returned') reason = LP_TEXTS.alreadyDecided(p.status, p.reviewedBy ?? 'the reviewer');
    else if (!reviewer) reason = NOT_A_REVIEWER_LINE;
  }
  return {
    key: `${r.sw.week}:${r.sw.staff.id}`,
    staffId: r.sw.staff.id,
    personId: r.sw.person.id,
    teacherName: r.sw.person.name,
    subjectsText: subjectsText(r.labels),
    lineCount: p ? lines.length : r.sw.blocks.length,
    state: r.state,
    late: r.sw.late,
    planId: p ? p.id : null,
    number: p ? p.number : null,
    version: p ? p.version : null,
    submittedAt: p ? p.submittedAt : null,
    reviewedBy: p ? p.reviewedBy : null,
    reviewedAt: p ? p.reviewedAt : null,
    remark: p && p.status === 'returned' ? p.remark : null,
    own,
    note: r.state === 'on_leave' ? r.sw.note : null,
    can: { open: !!p, approve: can, return: can },
    readOnlyReason: reason,
  };
}

const sortRows = (a: LessonPlanRowDto, b: LessonPlanRowDto): number => reviewRank(a.state) - reviewRank(b.state) || a.teacherName.localeCompare(b.teacherName);

/** Weeks the switcher lists: next week when open, this week and up to ten earlier weeks with teaching dates, newest first; the chosen week is always there. */
export function weeksOf(env: PlanEnv, chosen: string): string[] {
  const { today } = env.x;
  const thisWeek = weekMonday(today);
  const out = new Set<string>();
  const next = addWeeks(thisWeek, 1);
  if (weekInYear(next, env.year) && weekCtx(env, next).opensOn <= today && weekCtx(env, next).dates.length > 0) out.add(next);
  if (weekInYear(thisWeek, env.year)) out.add(thisWeek);
  let n = 0;
  for (let w = addWeeks(thisWeek, -1); n < EARLIER_WEEKS && weekInYear(w, env.year); w = addWeeks(w, -1)) {
    if (weekCtx(env, w).dates.length > 0) {
      out.add(w);
      n += 1;
    }
  }
  out.add(chosen);
  return [...out].sort((a, b) => (a < b ? 1 : -1));
}

export const weekChoice = (env: PlanEnv, week: string) => ({ week, label: LP_TEXTS.weekRange(week), kind: weekKindOf(week, env.x.today) });

const emptyReview = (x: SylX, year: AcademicYearRecord, env: PlanEnv, week: string, reason: string | null): LessonPlanReviewDto => ({
  yearId: year.id,
  yearLabel: year.name,
  yearStatus: year.status,
  today: x.today,
  week,
  weekLabel: LP_TEXTS.weekHeading(week),
  weekKind: weekKindOf(week, x.today),
  weeks: [],
  due: dueDto(env, weekCtx(env, week)),
  tiles: tilesDto([]),
  counts: countsOf([]),
  rows: [],
  approvable: { count: 0, seen: [] },
  otherWeeks: [],
  filters: { classes: [], teachers: [] },
  scopeLine: scopeLineOf(x.acc),
  requiredFor: env.settings.lessonPlansFor,
  mine: null,
  can: { approveAll: false, export: false },
  readOnlyReason: reason,
});

export function reviewView(x: SylX, q: ReviewQuery): LessonPlanReviewDto {
  reviewGate(x.acc);
  const year = workYear(x.db, x.school.id);
  if (!year) throw statusError(404, 'NO_YEAR', 'There is no academic year yet. Set one up first.');
  const env = planEnv(x, year);
  if (q.state !== undefined && q.state !== '' && !isReviewState(q.state)) throw badRequest('VALIDATION_ERROR', 'Choose a state from the list.', { state: 'Choose a state from the list' });
  const week = q.week !== undefined && q.week !== '' ? weekOf(q.week, year, 'week') : year.status === 'upcoming' ? weekMonday(year.start) : mostRecentlyDueWeek(x.now, x.today, env.settings, year);
  if (year.status === 'upcoming') return emptyReview(x, year, env, week, LP_TEXTS.yearNotCurrent);
  const all = weekRows(env, week).filter((r) => canSeeRow(env, x.acc, r.sw));
  const openToDecide = !isTrustee(x.acc) && !x.lock && planYearOpen(year);
  const classOk = (r: PlanRow): boolean => !q.classId || rowKeys(x.db, r).some((k) => x.db.classes.some((c) => c.id === q.classId && c.key === k));
  const teacherOk = (r: PlanRow): boolean => !q.teacherId || r.sw.staff.id === q.teacherId;
  const filtered = all.filter((r) => classOk(r) && teacherOk(r));
  const shown = filtered
    .filter((r) => !q.state || r.state === q.state)
    .map((r) => rowDto(env, x, r, openToDecide))
    .sort(sortRows);
  const approvable: ApprovableDto = { count: 0, seen: [] };
  if (openToDecide) {
    for (const r of filtered) {
      if (decidable(env, x.acc, r) && r.sw.plan && r.sw.plan.version !== null) approvable.seen.push({ planId: r.sw.plan.id, version: r.sw.plan.version });
    }
    approvable.count = approvable.seen.length;
  }
  const waitingIn = (w: string): number => x.db.lessonPlans.filter((p) => p.schoolId === x.school.id && p.week === w && p.status === 'submitted' && isReviewerOf(x.db, x.school, x.acc, p.personId, classKeysOfLines(x.db, p.lines), x.today)).length;
  const weeks: ReviewWeekChoiceDto[] = weeksOf(env, week).map((w) => ({ ...weekChoice(env, w), waiting: isTrustee(x.acc) ? 0 : waitingIn(w) }));
  const otherWeeks: WaitingWeekDto[] = [];
  if (!isTrustee(x.acc)) {
    const seen = new Set<string>();
    for (const p of [...x.db.lessonPlans].sort((a, b) => (a.week < b.week ? 1 : -1))) {
      if (p.schoolId !== x.school.id || p.yearId !== year.id || p.week === week || p.status !== 'submitted' || seen.has(p.week)) continue;
      seen.add(p.week);
      const n = waitingIn(p.week);
      if (n > 0) otherWeeks.push({ week: p.week, label: LP_TEXTS.weekRange(p.week), waiting: n });
      if (otherWeeks.length >= OTHER_WEEKS_MAX) break;
    }
  }
  const classes = new Map<string, ChoiceDto>();
  const teachers = new Map<string, ChoiceDto>();
  const classOf = new Map(x.db.classes.filter((c) => c.schoolId === x.school.id && c.yearId === year.id).map((c) => [c.key, c] as const));
  for (const r of all) {
    teachers.set(r.sw.staff.id, { id: r.sw.staff.id, label: r.sw.person.name });
    for (const k of rowKeys(x.db, r)) {
      const c = classOf.get(k);
      if (c) classes.set(c.id, { id: c.id, label: classLabelOf(c) });
    }
  }
  const classIdx = (id: string): number => classIndex(x.db.classes.find((c) => c.id === id)?.key ?? '1');
  const own = x.acc.staffId ? all.find((r) => r.sw.staff.id === x.acc.staffId) : undefined;
  let reason: string | null = null;
  if (isTrustee(x.acc)) reason = TRUSTEE_READ;
  else if (x.lock) reason = x.lock;
  else reason = yearBlockReason(year);
  return {
    yearId: year.id,
    yearLabel: year.name,
    yearStatus: year.status,
    today: x.today,
    week,
    weekLabel: LP_TEXTS.weekHeading(week),
    weekKind: weekKindOf(week, x.today),
    weeks,
    due: dueDto(env, weekCtx(env, week)),
    tiles: tilesDto(all),
    counts: countsOf(all.map((r) => ({ state: r.state, late: r.sw.late }))),
    rows: shown,
    approvable,
    otherWeeks,
    filters: { classes: [...classes.values()].sort((a, b) => classIdx(a.id) - classIdx(b.id)), teachers: [...teachers.values()].sort((a, b) => a.label.localeCompare(b.label)) },
    scopeLine: scopeLineOf(x.acc),
    requiredFor: env.settings.lessonPlansFor,
    mine: own && !isTrustee(x.acc) ? { state: own.sw.state, late: own.sw.late } : null,
    can: { approveAll: approvable.count > 0, export: true },
    readOnlyReason: reason,
  };
}

/* ---------- the plan detail ---------- */

export interface PlanAccess {
  plan: LessonPlanRecord;
  env: PlanEnv;
  keys: ReturnType<typeof classKeysOfLines>;
  own: boolean;
  reviewer: boolean;
}

/** The plan the caller may read: 404 for a Draft, another school and a plan outside the caller's reach. */
export function planAccessOf(x: SylX, pid: string | undefined): PlanAccess {
  const plan = x.db.lessonPlans.find((p) => p.id === pid && p.schoolId === x.school.id);
  if (!plan || plan.status === 'draft') throw notFound('This lesson plan was not found.');
  const year = x.db.academicYears.find((y) => y.id === plan.yearId) ?? workYear(x.db, x.school.id);
  if (!year) throw notFound('This lesson plan was not found.');
  const own = plan.personId === x.person.id;
  if (!own && !isTrustee(x.acc) && !canOpenReview(x.acc)) throw forbidden('NOT_ALLOWED', NOT_A_REVIEWER_LINE);
  const keys = classKeysOfLines(x.db, sentLinesOf(x.db, plan));
  if (!canReadPlan(x.db, x.school, x.acc, plan.personId, keys, x.today)) throw notFound('This lesson plan was not found.');
  return { plan, env: planEnv(x, year), keys, own, reviewer: isReviewerOf(x.db, x.school, x.acc, plan.personId, keys, x.today) };
}

function besideOf(env: PlanEnv, rec: LessonPlanLineRecord): LessonPlanBesideDto {
  const { db, today } = env.x;
  const division = db.divisions.find((d) => d.id === rec.divisionId);
  const cls: ClassRecord | undefined = division ? db.classes.find((c) => c.id === division.classId) : undefined;
  if (!division || !cls) return { match: 'none', matchText: 'The syllabus is not published.', planned: null, now: null, progress: null };
  const info = sylInfoOf(env, division, cls, rec.subjectId);
  const open = info.list.filter((c) => !c.excluded);
  const planned = rec.chapterId ? open.find((c) => c.chapter.id === rec.chapterId) : undefined;
  const nowIdx = info.now ? open.findIndex((c) => c.chapter.id === info.now?.chapter.id) : -1;
  const m = matchOf({
    noClass: rec.noClass,
    published: info.published,
    planned: planned ? { number: planned.number, position: open.indexOf(planned), done: planned.state.done } : null,
    now: info.now && nowIdx >= 0 ? { number: info.now.number, position: nowIdx } : null,
  });
  const teacher = teacherOf(db, division.id, rec.subjectId, today);
  const fig = info.published && teacher ? figuresOfChapters(info.list, today) : null;
  const dropped = !!rec.chapterId && !planned && info.published && !rec.noClass;
  return {
    match: m.match,
    matchText: dropped ? 'The chapter is no longer in the syllabus.' : m.text,
    planned: planned
      ? { chapterId: planned.chapter.id, number: planned.number, name: planned.chapter.name, status: planned.state.done ? 'done' : planned.state.started ? 'in_progress' : planned.plannedStart !== null && planned.plannedEnd !== null ? 'planned' : 'no_date', plannedStart: planned.plannedStart, plannedEnd: planned.plannedEnd }
      : null,
    now: fig ? nowDto(fig.now) : null,
    progress: fig ? { status: fig.figures.status, statusLabel: fig.figures.statusLabel, chaptersDone: fig.figures.chaptersDone, chaptersActive: fig.figures.chaptersActive, percent: fig.figures.percent, lag: fig.figures.lag } : null,
  };
}

export function detailOf(x: SylX, a: PlanAccess): LessonPlanDetailDto {
  const { plan, env } = a;
  const ctx = weekCtx(env, plan.week);
  const lines: LessonPlanReviewLineDto[] = sentLinesOf(x.db, plan).map((l) => ({ ...lineDto(env, ctx, l), beside: besideOf(env, l) }));
  const openToDecide = !isTrustee(x.acc) && !x.lock && planYearOpen(env.year);
  const canApprove = a.reviewer && plan.status === 'submitted' && openToDecide;
  const canReopen = a.reviewer && plan.status === 'approved' && openToDecide;
  let reason: string | null = null;
  if (!canApprove && !canReopen) {
    if (a.own) reason = LP_TEXTS.ownPlan;
    else if (isTrustee(x.acc)) reason = LP_TEXTS.trusteeDecide;
    else if (x.lock) reason = x.lock;
    else if (yearBlockReason(env.year)) reason = yearBlockReason(env.year);
    else if (plan.status === 'returned') reason = LP_TEXTS.alreadyDecided('returned', plan.reviewedBy ?? 'the reviewer');
    else if (!a.reviewer) reason = NOT_A_REVIEWER_LINE;
  } else if (!canApprove && plan.status === 'approved') {
    reason = LP_TEXTS.alreadyDecided('approved', plan.reviewedBy ?? 'the reviewer');
  }
  const staff = x.db.staff.find((s) => s.id === plan.staffId);
  const teacher = staff ? { id: staff.id, name: x.db.people.find((p) => p.id === staff.personId)?.name ?? '' } : { id: plan.staffId, name: '' };
  return {
    id: plan.id,
    number: plan.number,
    week: plan.week,
    weekLabel: LP_TEXTS.weekHeading(plan.week),
    teacher,
    teacherPersonId: plan.personId,
    state: plan.status as LessonPlanDetailDto['state'],
    plan: headerDto(plan),
    due: dueDto(env, ctx),
    lines,
    history: historyDto(env, ctx, versionsOf(x.db, plan.id)),
    own: a.own,
    limits: LIMITS,
    can: { approve: canApprove, return: canApprove, reopen: canReopen, export: true },
    readOnlyReason: reason,
  };
}

export const detailView = (x: SylX, pid: string | undefined): LessonPlanDetailDto => {
  const a = planAccessOf(x, pid);
  return detailOf(x, a);
};

