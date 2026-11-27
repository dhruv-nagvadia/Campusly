import type {
  ApproveAllInputDto,
  ApproveAllResultDto,
  LessonPlanComplianceExportInputDto,
  LessonPlanCopyDto,
  LessonPlanDecisionInputDto,
  LessonPlanDecisionResultDto,
  LessonPlanFormLineDto,
  LessonPlanSaveInputDto,
  LessonPlanSaveResultDto,
  MyLessonPlanDto,
  MyWeekChoiceDto,
} from '@/api/dto/lessonPlans';
import type { LessonPlanGlanceDto } from '@/api/dto/syllabus';
import type { CheckLessonPlansDto, ExportInputDto, ExportResultDto, HomeLessonPlansDto } from '@/api/dto/syllabusProgress';
import {
  addWeeks,
  cleanText,
  COMPLIANCE_MAX_WEEKS,
  complianceCsv,
  firstReminderAtOf,
  dueAtOf,
  isNoClassReason,
  lessonPlanNumber,
  lineProblems,
  LP_TEXTS,
  mostRecentlyDueWeek,
  nameSafe,
  NO_CLASS_TEXT,
  planCsv,
  planItemsDue,
  REQUEST_ID_MAX,
  remarkProblem,
  REVIEW_STATE_NAME,
  secondReminderAtOf,
  stampOf,
  weekInYear,
  weekMonday,
} from '@/domain/lessonPlan';
import { OUTSIDE_SCOPE, plural, shortDay, WEEKDAY_NAMES } from '@/domain/syllabus';
import { id } from '@/lib/ids';
import { tellStaff } from './attendanceNotify';
import type { LessonPlanLineRecord, LessonPlanRecord, LessonPlanVersionRecord, MockDb, StaffRecord, SyllabusAlertRecord } from './db';
import { badRequest, forbidden, HttpError } from './http';
import { canOpenReview, isReviewerOf, reviewersOf, roleTextOf } from './lessonPlanAccess';
import {
  chapterChoices,
  classKeysOfLines,
  defaultWeek,
  dueDto,
  formLineDto,
  glanceOf,
  headerDto,
  historyDto,
  lineDto,
  lineKey,
  planEnv,
  planOf,
  planYearOpen,
  prefilledRecord,
  staffOfSchool,
  staffWeek,
  sylInfoOf,
  versionsOf,
  weekCtx,
  WRITABLE_STATES,
  yearBlockReason,
  LIMITS,
  type Block,
  type PlanEnv,
} from './lessonPlanCore';
import {
  canSeeRow,
  detailOf,
  planAccessOf,
  reviewGate,
  sentLinesOf,
  toReviewCount,
  tilesDto,
  weekChoice,
  weekOf,
  weekRows,
  weeksOf,
} from './lessonPlanViews';
import { logEvent } from './services';
import { isTrustee, type SylX } from './syllabusAccess';
import { workYear, yearEditable } from './syllabusCore';
import { statusError, tellPeople } from './syllabusService';

/**
 * Flow 14c-3 server rules of the weekly lesson plan (R24 to R29, R32, R34, section 20): the teacher's page (c11), saving and sending a plan,
 * the reviewers' decisions and "Approve all", the exports, and the release of plan reminders and not-submitted notices without a clock. Lists
 * and the plan detail are in lessonPlanViews.ts, week and state lookups in lessonPlanCore.ts, who reviews in lessonPlanAccess.ts.
 */

const KEEP_REQUEST_IDS = 20;
const NOT_A_STAFF = 'Your account has no staff record, so it has no lesson plan.';
const WEEK_OVER_LINE = 'The week is over.';

/* ---------- shared checks ---------- */

function requestIdOf(v: unknown): string {
  if (typeof v !== 'string' || v.trim() === '' || v.length > REQUEST_ID_MAX) throw badRequest('VALIDATION_ERROR', 'The request needs an id.', { clientRequestId: 'Send a request id' });
  return v.trim();
}

function yearOrFail(x: SylX) {
  const year = workYear(x.db, x.school.id);
  if (!year) throw statusError(404, 'NO_YEAR', 'There is no academic year yet. Set one up first.');
  return year;
}

/** A change is allowed in a Current or Reopened year only. */
function yearGate(year: { status: string; reopen?: unknown }): void {
  if (year.status === 'upcoming') throw statusError(409, 'YEAR_NOT_CURRENT', LP_TEXTS.yearNotCurrent);
  if (!yearEditable(year as Parameters<typeof yearEditable>[0])) throw statusError(409, 'YEAR_CLOSED', LP_TEXTS.yearClosed);
}

function mineStaff(x: SylX, write: boolean): StaffRecord {
  if (isTrustee(x.acc)) throw forbidden(write ? 'READ_ONLY' : 'NOT_ALLOWED', LP_TEXTS.trusteeWrite);
  const staff = x.acc.staffId ? x.db.staff.find((s) => s.id === x.acc.staffId && s.schoolId === x.school.id) : undefined;
  if (!staff) throw forbidden('NOT_ALLOWED', NOT_A_STAFF);
  return staff;
}

const withFields = (status: number, code: string, message: string, fields: Record<string, string>): HttpError => new HttpError(status, code, message, { fields });

/* ---------- c11: my lesson plan ---------- */

const previousPlan = (env: PlanEnv, staff: StaffRecord, week: string): LessonPlanRecord | undefined => {
  for (let i = 1, w = addWeeks(week, -1); i <= 10 && weekInYear(w, env.year); i += 1, w = addWeeks(w, -1)) {
    const p = planOf(env.x.db, env.x.school.id, staff.id, w);
    if (p && p.lines.length > 0) return p;
  }
  return undefined;
};

export interface MineQuery {
  week?: string | undefined;
  copyFrom?: string | undefined;
}

function mineOf(x: SylX, env: PlanEnv, staff: StaffRecord, week: string, copyFromRaw?: string): MyLessonPlanDto {
  const { db } = x;
  const ctx = weekCtx(env, week);
  const yearReason = yearBlockReason(env.year);
  const upcoming = env.year.status === 'upcoming';
  const sw = staffWeek(env, staff, week);
  const state = upcoming ? 'not_required' : sw.state;
  const plan = sw.plan;
  const asked = !upcoming && state !== 'not_required' && state !== 'no_school' && state !== 'on_leave';
  const notOpen = ctx.window === 'not_open';
  const canEdit =
    asked && !x.lock && !yearReason && ctx.window === 'open' && state !== 'approved' && (plan ? true : sw.blocks.length > 0) && (state === 'submitted' || WRITABLE_STATES.includes(state));

  const found = previousPlan(env, staff, week);
  const copy: LessonPlanCopyDto = { available: canEdit && !!found, fromWeek: canEdit && found ? found.week : null, fromLabel: canEdit && found ? LP_TEXTS.weekRange(found.week) : null, reason: canEdit ? (found ? null : LP_TEXTS.copyNone) : LP_TEXTS.copyReadOnly };

  let copiedFrom: string | null = null;
  let copySource: LessonPlanRecord | undefined;
  if (copyFromRaw !== undefined && copyFromRaw !== '') {
    const from = weekOf(copyFromRaw, env.year, 'copyFrom');
    if (from === week) throw badRequest('VALIDATION_ERROR', 'Choose another week to copy from.', { copyFrom: 'Choose another week to copy from' });
    if (canEdit) {
      copySource = planOf(db, x.school.id, staff.id, from);
      if (!copySource || copySource.lines.length === 0) throw badRequest('VALIDATION_ERROR', LP_TEXTS.copyNone, { copyFrom: LP_TEXTS.copyNone });
      copiedFrom = from;
    }
  }

  let lines: LessonPlanFormLineDto[] = [];
  if (asked && !notOpen) {
    const prefill = (b: Block): { rec: LessonPlanLineRecord; prefilled: boolean } => {
      const base = prefilledRecord(env, b);
      const src = copySource?.lines.find((l) => l.key === b.key);
      return { rec: src ? { ...base, method: src.method, activity: src.activity, homework: src.homework } : base, prefilled: true };
    };
    if (copySource) lines = sw.blocks.map((b) => {
      const p = prefill(b);
      return formLineDto(env, ctx, p.rec, p.prefilled, canEdit);
    });
    else if (plan) {
      if (canEdit) {
        const saved = new Map(plan.lines.map((l) => [l.key, l]));
        lines = sw.blocks.map((b) => {
          const own = saved.get(b.key);
          return own ? formLineDto(env, ctx, own, false, true) : formLineDto(env, ctx, prefilledRecord(env, b), true, true);
        });
      } else lines = plan.lines.map((l) => formLineDto(env, ctx, l, false, false));
    } else lines = sw.blocks.map((b) => formLineDto(env, ctx, prefilledRecord(env, b), true, canEdit));
  }

  let reason: string | null = null;
  if (upcoming) reason = LP_TEXTS.yearNotCurrent;
  else if (state === 'not_required' || state === 'no_school' || state === 'on_leave') reason = sw.reason;
  else if (notOpen) reason = LP_TEXTS.notOpen(week, ctx.opensOn);
  let readOnlyReason: string | null = null;
  if (!canEdit && lines.length > 0) {
    readOnlyReason = x.lock ?? yearReason ?? (state === 'approved' ? LP_TEXTS.approvedReadOnly : ctx.window === 'closed' ? WEEK_OVER_LINE : null);
  }

  const list = weeksOf(env, week);
  const idx = list.indexOf(week);
  const weeks: MyWeekChoiceDto[] = list.map((w) => ({ ...weekChoice(env, w), state: upcoming || weekCtx(env, w).window === 'not_open' ? null : staffWeek(env, staff, w).state }));
  const showHistory = !!plan && plan.status !== 'draft';
  return {
    yearId: env.year.id,
    yearLabel: env.year.name,
    yearStatus: env.year.status,
    today: x.today,
    week,
    weekLabel: LP_TEXTS.weekHeading(week),
    weekKind: weekChoice(env, week).kind,
    weeks,
    prevWeek: list[idx + 1] ?? null,
    nextWeek: idx > 0 ? (list[idx - 1] ?? null) : null,
    state,
    late: sw.late,
    due: dueDto(env, ctx),
    plan: plan ? headerDto(plan) : null,
    lines,
    history: showHistory && plan ? historyDto(env, ctx, versionsOf(db, plan.id)) : [],
    copy,
    copiedFrom,
    limits: LIMITS,
    can: { edit: canEdit, saveDraft: canEdit && state !== 'submitted', submit: canEdit, copyLast: copy.available },
    reason,
    readOnlyReason,
  };
}

export function mineView(x: SylX, q: MineQuery): MyLessonPlanDto {
  const staff = mineStaff(x, false);
  const year = yearOrFail(x);
  releasePlanAlerts(x);
  const env = planEnv(x, year);
  const week = q.week !== undefined && q.week !== '' ? weekOf(q.week, year, 'week') : defaultWeek(env, staff);
  return mineOf(x, env, staff, week, q.copyFrom);
}

/* ---------- saving and sending ---------- */

function addVersion(x: SylX, plan: LessonPlanRecord, v: Pick<LessonPlanVersionRecord, 'version' | 'action' | 'remark' | 'lines'> & { requestId?: string }): void {
  x.db.lessonPlanVersions.push({
    id: id('lpv'),
    planId: plan.id,
    schoolId: x.school.id,
    version: v.version,
    action: v.action,
    byPersonId: x.person.id,
    by: x.person.name,
    byRole: roleTextOf(x.acc),
    at: x.now,
    remark: v.remark,
    lines: v.lines,
    ...(v.requestId ? { requestId: v.requestId } : {}),
  });
}

const sortByBlocks = (lines: LessonPlanLineRecord[], blocks: readonly Block[]): LessonPlanLineRecord[] => {
  const order = new Map(blocks.map((b, i) => [b.key, i]));
  return [...lines].sort((a, b) => (order.get(a.key) ?? 0) - (order.get(b.key) ?? 0));
};

function replayMessage(db: MockDb, plan: LessonPlanRecord, requestId: string): string {
  const row = db.lessonPlanVersions.find((v) => v.planId === plan.id && v.requestId === requestId);
  if (!row) return LP_TEXTS.draftSaved;
  const v = row.version ?? 1;
  return row.action === 'edited' ? LP_TEXTS.changesSaved(v) : v === 1 ? LP_TEXTS.sent : LP_TEXTS.sentAgain(v);
}

export function saveMine(x: SylX, input: LessonPlanSaveInputDto): LessonPlanSaveResultDto {
  const staff = mineStaff(x, true);
  const year = yearOrFail(x);
  const requestId = requestIdOf(input?.clientRequestId);
  const week = weekOf(input?.week, year, 'week');
  if (typeof input?.submit !== 'boolean') throw badRequest('VALIDATION_ERROR', 'Choose Save draft or Submit.', { submit: 'Choose Save draft or Submit' });
  if (!Array.isArray(input.lines) || input.lines.length === 0) throw badRequest('VALIDATION_ERROR', 'Send every block of the form.', { lines: 'Send every block of the form' });
  const submit = input.submit;
  const env = planEnv(x, year);
  const existing = planOf(x.db, x.school.id, staff.id, week);
  if (existing && existing.requestIds.includes(requestId)) {
    return { message: replayMessage(x.db, existing, requestId), duplicate: true, plan: mineOf(x, env, staff, week) };
  }
  yearGate(year);
  const sw = staffWeek(env, staff, week);
  if (sw.state === 'not_required') throw statusError(409, 'NOT_REQUIRED', sw.reason ?? LP_TEXTS.noneAsked);
  if (sw.state === 'no_school') throw statusError(409, 'NO_TEACHING_WEEK', LP_TEXTS.noSchool);
  if (sw.state === 'on_leave') throw statusError(409, 'ON_LEAVE', LP_TEXTS.onLeave);
  if (sw.ctx.window === 'not_open') throw statusError(409, 'WEEK_NOT_OPEN', LP_TEXTS.notOpen(week, sw.ctx.opensOn));
  if (sw.ctx.window === 'closed') throw statusError(409, 'WEEK_CLOSED', LP_TEXTS.weekOver(week));
  if (sw.state === 'approved') throw statusError(409, 'PLAN_APPROVED', LP_TEXTS.approvedReadOnly);
  if (!submit && sw.state === 'submitted') throw statusError(409, 'WRONG_STATE', 'This plan is already sent. Use Save changes.');

  const blocks = new Map(sw.blocks.map((b) => [b.key, b]));
  const clean: LessonPlanLineRecord[] = [];
  const seen = new Set<string>();
  const fields: Record<string, string> = {};
  input.lines.forEach((raw, i) => {
    const path = `lines.${i}`;
    const divisionId = typeof raw?.divisionId === 'string' ? raw.divisionId : '';
    const subjectId = typeof raw?.subjectId === 'string' ? raw.subjectId : '';
    const key = lineKey(divisionId, subjectId);
    const block = blocks.get(key);
    if (!block || seen.has(key)) throw withFields(403, 'NOT_ALLOTTED', 'This is not one of your divisions and subjects this week.', { [`${path}.divisionId`]: 'Not allotted this week' });
    seen.add(key);
    const noClass = raw.noClass === true;
    const info = sylInfoOf(env, block.division, block.cls, block.subjectId);
    const choices = chapterChoices(info);
    const chapterId = typeof raw.chapterId === 'string' && raw.chapterId !== '' ? raw.chapterId : null;
    let chapter: string | null = null;
    if (!noClass && chapterId && info.published) {
      if (!choices.some((c) => c.chapterId === chapterId)) throw withFields(404, 'CHAPTER_NOT_FOUND', 'This chapter is not in the syllabus.', { [`${path}.chapterId`]: 'Choose a chapter from the list' });
      chapter = chapterId;
    }
    const rec: LessonPlanLineRecord = {
      key,
      divisionId,
      subjectId,
      chapterId: chapter,
      topic: cleanText(raw.topic),
      method: cleanText(raw.method),
      activity: cleanText(raw.activity),
      homework: cleanText(raw.homework),
      noClass,
      noClassReason: noClass && isNoClassReason(raw.noClassReason) ? raw.noClassReason : null,
    };
    Object.assign(fields, lineProblems({ topic: rec.topic, method: rec.method, activity: rec.activity, homework: rec.homework, noClass, noClassReason: raw.noClassReason, chapterId: chapter }, path, submit, info.published && choices.length > 0));
    clean.push(rec);
  });
  if (submit && sw.blocks.some((b) => !seen.has(b.key))) throw withFields(409, 'LINES_INCOMPLETE', 'Add every subject of the week before you send the plan.', { lines: 'Add every subject of the week' });
  const bad = Object.keys(fields);
  if (bad.length > 0) throw badRequest('VALIDATION_ERROR', bad.length > 1 ? 'Check the highlighted fields.' : (fields[bad[0] as string] as string), fields);

  const lines = sortByBlocks(clean, sw.blocks);
  const { db, school, person } = x;
  const rec = existing ?? createPlan(x, year.id, year.start, staff, week);
  const before = rec.status;
  let message: string = LP_TEXTS.draftSaved;
  if (!submit) {
    rec.lines = lines;
  } else {
    rec.lines = lines;
    if (before === 'submitted') {
      rec.version = (rec.version ?? 0) + 1;
      rec.submittedAt = x.now;
      addVersion(x, rec, { version: rec.version, action: 'edited', remark: null, lines, requestId });
      message = LP_TEXTS.changesSaved(rec.version);
      logEvent('lesson_plan_edit', `${rec.number} ${week} version ${rec.version} by ${person.name}`, person.id);
    } else {
      const first = rec.firstSubmittedAt === null;
      rec.version = (rec.version ?? 0) + 1;
      rec.status = 'submitted';
      rec.submittedAt = x.now;
      if (first) {
        rec.firstSubmittedAt = x.now;
        rec.late = x.now >= sw.ctx.dueAt;
      }
      rec.reviewedByPersonId = null;
      rec.reviewedBy = null;
      rec.reviewerRole = null;
      rec.reviewedAt = null;
      rec.reviewedVersion = null;
      rec.remark = null;
      addVersion(x, rec, { version: rec.version, action: 'submitted', remark: null, lines, requestId });
      message = rec.version === 1 ? LP_TEXTS.sent : LP_TEXTS.sentAgain(rec.version);
      tellPeople(db, reviewersOf(db, school, person.id, classKeysOfLines(db, lines), x.today), LP_TEXTS.submittedTo(person.name, week));
      logEvent('lesson_plan_submit', `${rec.number} ${week} version ${rec.version} by ${person.name}${rec.late ? ' (late)' : ''}`, person.id);
    }
  }
  rec.updatedAt = x.now;
  rec.requestIds = [...rec.requestIds, requestId].slice(-KEEP_REQUEST_IDS);
  return { message, duplicate: false, plan: mineOf(x, env, staff, week) };
}

function createPlan(x: SylX, yearId: string, yearStart: string, staff: StaffRecord, week: string): LessonPlanRecord {
  const seq = x.db.lessonPlans.filter((p) => p.schoolId === x.school.id && p.yearId === yearId).reduce((m, p) => Math.max(m, p.seq), 0) + 1;
  const rec: LessonPlanRecord = {
    id: id('lp'),
    schoolId: x.school.id,
    yearId,
    seq,
    number: lessonPlanNumber(yearStart, seq),
    staffId: staff.id,
    personId: staff.personId,
    week,
    status: 'draft',
    version: null,
    late: false,
    submittedAt: null,
    firstSubmittedAt: null,
    reviewedByPersonId: null,
    reviewedBy: null,
    reviewerRole: null,
    reviewedAt: null,
    reviewedVersion: null,
    remark: null,
    lines: [],
    createdAt: x.now,
    updatedAt: x.now,
    requestIds: [],
  };
  x.db.lessonPlans.push(rec);
  return rec;
}

/* ---------- decisions ---------- */

type Decision = 'approve' | 'return' | 'reopen';

function applyDecision(x: SylX, plan: LessonPlanRecord, decision: Decision, remark: string, requestId: string): void {
  const now = x.now;
  const version = plan.version;
  plan.status = decision === 'approve' ? 'approved' : 'returned';
  plan.reviewedByPersonId = x.person.id;
  plan.reviewedBy = x.person.name;
  plan.reviewerRole = roleTextOf(x.acc);
  plan.reviewedAt = now;
  plan.reviewedVersion = version;
  plan.remark = remark === '' ? null : remark;
  plan.updatedAt = now;
  addVersion(x, plan, { version, action: decision === 'approve' ? 'approved' : decision === 'return' ? 'returned' : 'reopened', remark: plan.remark, lines: [], requestId });
  const text = decision === 'approve' ? LP_TEXTS.approvedTo(plan.week) : decision === 'return' ? LP_TEXTS.returnedTo(remark) : LP_TEXTS.reopenedTo(plan.week, remark);
  tellPeople(x.db, [plan.personId], text);
  logEvent(`lesson_plan_${decision}`, `${plan.number} ${plan.week} version ${version ?? ''} by ${x.person.name}${remark ? `: ${remark}` : ''}`, x.person.id);
}

const nameOfPlan = (db: MockDb, plan: LessonPlanRecord): string => db.people.find((p) => p.id === plan.personId)?.name ?? '';

export function decide(x: SylX, pid: string | undefined, input: LessonPlanDecisionInputDto): LessonPlanDecisionResultDto {
  if (isTrustee(x.acc)) throw forbidden('READ_ONLY', LP_TEXTS.trusteeDecide);
  const a = planAccessOf(x, pid);
  if (a.own) throw forbidden('SELF_APPROVAL', LP_TEXTS.ownPlan);
  if (!a.reviewer) throw forbidden('OUT_OF_SCOPE', OUTSIDE_SCOPE);
  const { plan } = a;
  const decision = input?.decision;
  if (decision !== 'approve' && decision !== 'return' && decision !== 'reopen') throw badRequest('VALIDATION_ERROR', 'Choose approve, return or reopen.', { decision: 'Choose approve, return or reopen' });
  const requestId = requestIdOf(input.clientRequestId);
  const replay = x.db.lessonPlanVersions.some((v) => v.planId === plan.id && v.requestId === requestId && v.byPersonId === x.person.id);
  const answerOf = (message: string, duplicate: boolean): LessonPlanDecisionResultDto => ({ message, duplicate, plan: detailOf(x, planAccessOf(x, plan.id)) });
  const doneText = (): string => {
    const name = nameOfPlan(x.db, plan);
    return decision === 'approve' ? LP_TEXTS.approvedAnswer : decision === 'return' ? LP_TEXTS.returnedAnswer(name) : LP_TEXTS.reopenedAnswer(name);
  };
  if (replay) return answerOf(doneText(), true);
  yearGate(a.env.year);
  if (!Number.isInteger(input.version) || (input.version as number) < 1) throw badRequest('VALIDATION_ERROR', 'Send the version you read.', { version: 'Send the version you read' });
  const remark = cleanText(input.remark);
  const problem = remarkProblem(decision, remark);
  if (problem === 'REMARK_REQUIRED') throw badRequest('REMARK_REQUIRED', LP_TEXTS.remarkLength(LIMITS.remarkMin, LIMITS.remarkMax), { remark: LP_TEXTS.remarkLength(LIMITS.remarkMin, LIMITS.remarkMax) });
  if (problem) throw badRequest('VALIDATION_ERROR', LP_TEXTS.remarkLength(LIMITS.remarkMin, LIMITS.remarkMax), { remark: LP_TEXTS.remarkLength(LIMITS.remarkMin, LIMITS.remarkMax) });
  if (decision === 'reopen') {
    if (plan.status !== 'approved') throw statusError(409, 'WRONG_STATE', 'Only an approved plan can be reopened.');
  } else if (plan.status === 'approved' || plan.status === 'returned') {
    throw statusError(409, 'ALREADY_DECIDED', LP_TEXTS.alreadyDecided(plan.status, plan.reviewedBy ?? 'the reviewer'), { status: plan.status, decidedBy: plan.reviewedBy });
  } else if (plan.status !== 'submitted') throw statusError(409, 'WRONG_STATE', 'Only a sent plan can be approved or returned.');
  if (input.version !== plan.version) throw statusError(409, 'PLAN_CHANGED', 'The teacher changed this plan. Read the new version first.', { currentVersion: plan.version });
  applyDecision(x, plan, decision, remark, requestId);
  return answerOf(doneText(), false);
}

export function approveAll(x: SylX, input: ApproveAllInputDto): ApproveAllResultDto {
  if (isTrustee(x.acc)) throw forbidden('READ_ONLY', LP_TEXTS.trusteeDecide);
  reviewGate(x.acc);
  const year = yearOrFail(x);
  yearGate(year);
  const week = weekOf(input?.week, year, 'week');
  const seen = input?.seen;
  const okSeen = Array.isArray(seen) && seen.every((s) => s && typeof s.planId === 'string' && Number.isInteger(s.version));
  if (!okSeen) throw badRequest('VALIDATION_ERROR', 'Send the plans you saw.', { seen: 'Send the plans you saw' });
  const requestId = requestIdOf(input.clientRequestId);
  const earlier = x.db.lessonPlanVersions.filter((v) => v.schoolId === x.school.id && v.requestId === requestId && v.byPersonId === x.person.id && v.action === 'approved');
  const zero = { skippedOwn: 0, skippedOutOfScope: 0, skippedChanged: 0, skippedDecided: 0 };
  if (earlier.length > 0) return { message: LP_TEXTS.approveAll(earlier.length, 0), week, approved: earlier.length, ...zero };
  const out = { approved: 0, ...zero };
  const done = new Set<string>();
  for (const s of seen) {
    if (done.has(s.planId)) continue;
    done.add(s.planId);
    const plan = x.db.lessonPlans.find((p) => p.id === s.planId && p.schoolId === x.school.id && p.week === week);
    if (!plan || plan.status === 'draft') {
      out.skippedOutOfScope += 1;
      continue;
    }
    if (plan.personId === x.person.id) {
      out.skippedOwn += 1;
      continue;
    }
    if (!isReviewerOf(x.db, x.school, x.acc, plan.personId, classKeysOfLines(x.db, sentLinesOf(x.db, plan)), x.today)) {
      out.skippedOutOfScope += 1;
      continue;
    }
    if (plan.status !== 'submitted') {
      out.skippedDecided += 1;
      continue;
    }
    if (plan.version !== s.version) {
      out.skippedChanged += 1;
      continue;
    }
    applyDecision(x, plan, 'approve', '', requestId);
    out.approved += 1;
  }
  if (out.approved === 0) throw statusError(409, 'NOTHING_TO_APPROVE', 'There is no lesson plan to approve.', { ...out });
  logEvent('lesson_plan_approve_all', `${out.approved} lesson plans of the week of ${week} by ${x.person.name}`, x.person.id);
  return { message: LP_TEXTS.approveAll(out.approved, out.skippedChanged), week, ...out };
}

/* ---------- exports ---------- */

const exportFormat = (input: { format?: unknown } | undefined): 'csv' | 'print' => {
  if (input?.format !== 'csv' && input?.format !== 'print') throw badRequest('VALIDATION_ERROR', 'Choose csv or print.', { format: 'Choose csv or print' });
  return input.format;
};

export function exportPlan(x: SylX, pid: string | undefined, input: ExportInputDto): ExportResultDto {
  const a = planAccessOf(x, pid);
  const format = exportFormat(input);
  const { plan, env } = a;
  const name = nameOfPlan(x.db, plan);
  logEvent('lesson_plan_export', `${plan.number} ${plan.week} ${format === 'csv' ? 'exported' : 'printed'} by ${x.person.name}`, x.person.id);
  const fileName = `lesson-plan-${nameSafe(name)}-${plan.week}.csv`;
  if (format === 'print') return { fileName, csv: null, message: 'Print sheet logged.' };
  const ctx = weekCtx(env, plan.week);
  const lines = sentLinesOf(x.db, plan).map((l) => {
    const d = lineDto(env, ctx, l);
    return {
      classLabel: d.classLabel,
      divisionLabel: d.divisionLabel,
      subjectName: d.subjectName,
      chapter: d.chapterNumber !== null ? `${d.chapterNumber} ${d.chapterName ?? ''}`.trim() : '',
      topic: d.topic,
      method: d.method,
      activity: d.activity,
      homework: d.homework,
      noClass: d.noClass ? NO_CLASS_TEXT[d.noClassReason ?? 'other'] : '',
    };
  });
  const csv = planCsv(
    {
      week: plan.week,
      teacher: name,
      status: plan.status === 'approved' ? 'Approved' : plan.status === 'returned' ? 'Returned' : 'Submitted',
      version: String(plan.version ?? ''),
      late: plan.late,
      reviewedBy: plan.reviewedBy ?? '',
      remark: plan.remark ?? '',
    },
    lines,
  );
  return { fileName, csv, message: `Lesson plan exported. ${plural(lines.length, 'block', 'blocks')}.` };
}

export function exportCompliance(x: SylX, input: LessonPlanComplianceExportInputDto): ExportResultDto {
  reviewGate(x.acc);
  const year = yearOrFail(x);
  if (input?.format !== 'csv') throw badRequest('VALIDATION_ERROR', 'Choose csv.', { format: 'Choose csv' });
  requestIdOf(input.clientRequestId);
  const from = weekOf(input.from, year, 'from');
  const to = weekOf(input.to, year, 'to');
  if (from > to) throw badRequest('VALIDATION_ERROR', 'The first week is after the last week.', { from: 'The first week is after the last week' });
  const n = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / (7 * 86_400_000)) + 1;
  if (n > COMPLIANCE_MAX_WEEKS) throw badRequest('VALIDATION_ERROR', `Choose at most ${COMPLIANCE_MAX_WEEKS} weeks.`, { to: `Choose at most ${COMPLIANCE_MAX_WEEKS} weeks` });
  if (input.classId && !x.db.classes.some((c) => c.id === input.classId && c.schoolId === x.school.id)) throw badRequest('VALIDATION_ERROR', 'Choose a class from the list.', { classId: 'Choose a class from the list' });
  const env = planEnv(x, year);
  const key = input.classId ? x.db.classes.find((c) => c.id === input.classId)?.key : undefined;
  const rows: Parameters<typeof complianceCsv>[0][number][] = [];
  for (let w = from; w <= to; w = addWeeks(w, 1)) {
    const list = weekRows(env, w)
      .filter((r) => canSeeRow(env, x.acc, r.sw) && (!input.teacherId || r.sw.staff.id === input.teacherId) && (!key || (r.sent ? classKeysOfLines(x.db, r.sent) : r.sw.keys).includes(key)))
      .sort((a, b) => a.sw.person.name.localeCompare(b.sw.person.name));
    for (const r of list) {
      const p = r.sw.plan && r.sw.plan.status !== 'draft' ? r.sw.plan : undefined;
      rows.push({
        week: w,
        teacher: r.sw.person.name,
        subjects: r.labels.join('; '),
        state: REVIEW_STATE_NAME[r.state],
        late: r.sw.late,
        submittedAt: stampOf(p?.submittedAt ?? null),
        version: p?.version === null || p?.version === undefined ? '' : String(p.version),
        reviewedBy: p?.reviewedBy ?? '',
        reviewedAt: stampOf(p?.reviewedAt ?? null),
      });
    }
  }
  logEvent('lesson_plan_export', `Compliance file ${from} to ${to}, ${rows.length} rows, by ${x.person.name}`, x.person.id);
  return { fileName: `lesson-plan-compliance-${from}-to-${to}.csv`, csv: complianceCsv(rows), message: `Compliance file exported. ${plural(rows.length, 'row', 'rows')}.` };
}

/* ---------- release of reminders and notices without a clock (R30, section 20 rule 8) ---------- */

export interface Released {
  reminders: number;
  notSubmitted: number;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const weekdayShort = (iso: string): string => WEEKDAY_SHORT[new Date(`${iso}T00:00:00Z`).getUTCDay()] ?? '';

type PlanKind = 'plan_reminder_1' | 'plan_reminder_2' | 'plan_not_submitted';

/**
 * Sends the reminders and the not-submitted notices whose time has come and were not sent yet; each goes once per kind, week and person (a
 * not-submitted summary to a reviewer is its own row). A reminder goes while its moment is past and the due time is not; the notice from the due
 * time to the end of the plan's week. `dry` only counts what a release would send; `onlyWeek` limits it to one plan week (the demo seed). The lag part of the daily check is separate (teaching days only).
 */
export function releasePlanAlerts(x: SylX, dry = false, onlyWeek?: string): Released {
  const out: Released = { reminders: 0, notSubmitted: 0 };
  if (x.lock) return out;
  const year = workYear(x.db, x.school.id);
  if (!year || !planYearOpen(year)) return out;
  const env = planEnv(x, year);
  if (env.settings.lessonPlansFor === 'none') return out;
  const { db, school } = x;
  const dayName = (): string => WEEKDAY_NAMES[env.settings.dueDay] ?? '';
  const queue = (kind: PlanKind, week: string, personId: string, message: string, summary: number | null, classKeys?: string[]): boolean => {
    const same = db.syllabusAlerts.some((r) => r.schoolId === school.id && r.kind === kind && r.week === week && r.personId === personId && (r.lag !== null) === (summary !== null));
    if (same) return false;
    if (dry) return true;
    const person = db.people.find((p) => p.id === personId);
    const rec: SyllabusAlertRecord = {
      id: id('sya'),
      schoolId: school.id,
      kind,
      date: x.today,
      divisionId: null,
      subjectId: null,
      personId,
      lag: summary,
      message,
      queuedAt: x.now,
      sentAt: person && person.mobile ? x.now : null,
      week,
      ...(classKeys ? { classKeys } : {}),
    };
    db.syllabusAlerts.push(rec);
    tellStaff(person, message);
    return true;
  };
  const thisWeek = weekMonday(x.today);
  for (let i = -1; i <= 2; i += 1) {
    const week = addWeeks(thisWeek, i);
    if (!weekInYear(week, year) || (onlyWeek !== undefined && week !== onlyWeek)) continue;
    const ctx = weekCtx(env, week);
    const items = planItemsDue(week, env.settings, ctx.endsOn, x.now);
    if (!items.reminder1 && !items.reminder2 && !items.notice) continue;
    const reminderKind: PlanKind | null = items.reminder2 ? 'plan_reminder_2' : items.reminder1 ? 'plan_reminder_1' : null;
    const lateTeachers: ReturnType<typeof staffWeek>[] = [];
    for (const staff of staffOfSchool(db, school.id)) {
      const sw = staffWeek(env, staff, week);
      if (reminderKind && (sw.state === 'waiting' || sw.state === 'draft')) {
        if (queue(reminderKind, week, sw.person.id, LP_TEXTS.reminder(week, dayName()), null, sw.keys)) out.reminders += 1;
      }
      if (items.notice && sw.state === 'not_submitted') lateTeachers.push(sw);
    }
    if (items.notice && lateTeachers.length > 0) {
      const perReviewer = new Map<string, number>();
      for (const sw of lateTeachers) {
        if (queue('plan_not_submitted', week, sw.person.id, LP_TEXTS.notSubmittedTeacher, null, sw.keys)) out.notSubmitted += 1;
        for (const r of reviewersOf(db, school, sw.person.id, sw.keys, x.today)) perReviewer.set(r, (perReviewer.get(r) ?? 0) + 1);
      }
      for (const [personId, n] of perReviewer) {
        if (queue('plan_not_submitted', week, personId, LP_TEXTS.notSubmittedLeader(n, week), n)) out.notSubmitted += 1;
      }
    }
  }
  if (!dry && out.reminders + out.notSubmitted > 0) {
    logEvent('syllabus_plan_reminders', `${plural(out.reminders, 'reminder', 'reminders')} and ${plural(out.notSubmitted, 'not-submitted notice', 'not-submitted notices')} for ${x.today}`);
  }
  return out;
}

/* ---------- what the check page, Home and c7 show ---------- */

/** The caller's own plan at a glance for the default week; null when the caller is not asked for lesson plans. */
export function myGlance(x: SylX): LessonPlanGlanceDto | null {
  if (isTrustee(x.acc) || !x.acc.staffId) return null;
  const year = workYear(x.db, x.school.id);
  if (!year || !planYearOpen(year)) return null;
  const staff = x.db.staff.find((s) => s.id === x.acc.staffId);
  if (!staff) return null;
  const env = planEnv(x, year);
  if (env.settings.lessonPlansFor === 'none') return null;
  const sw = staffWeek(env, staff, defaultWeek(env, staff));
  return sw.state === 'not_required' ? null : glanceOf(sw, env);
}

export function homePlans(x: SylX): HomeLessonPlansDto | null {
  if (isTrustee(x.acc)) return null;
  const year = workYear(x.db, x.school.id);
  if (!year || !planYearOpen(year)) return null;
  const env = planEnv(x, year);
  if (env.settings.lessonPlansFor === 'none') return null;
  const mine = myGlance(x);
  const reviewer = canOpenReview(x.acc);
  if (!mine && !reviewer) return null;
  return { toReview: reviewer ? toReviewCount(env, x.acc) : null, dueOn: mine && WRITABLE_STATES.includes(mine.state) ? mine.dueDate : null, mine };
}

const whenText = (label: string, at: number): string => {
  const day = new Date(at + 19_800_000).toISOString().slice(0, 10);
  const time = new Date(at + 19_800_000).toISOString().slice(11, 16);
  return `${label}: ${weekdayShort(day)} ${shortDay(day)}, ${time}`;
};

/** The lesson plan side of the check page; null when the school does not ask for plans or the year is not open for them. */
export function checkPlans(x: SylX): CheckLessonPlansDto | null {
  const year = workYear(x.db, x.school.id);
  if (!year || !planYearOpen(year)) return null;
  const env = planEnv(x, year);
  if (env.settings.lessonPlansFor === 'none') return null;
  const week = mostRecentlyDueWeek(x.now, x.today, env.settings, year);
  const rows = weekRows(env, week).filter((r) => canSeeRow(env, x.acc, r.sw));
  const t = tilesDto(rows);
  let next: CheckLessonPlansDto['next'] = null;
  const thisWeek = weekMonday(x.today);
  for (let i = -1; i <= 3; i += 1) {
    const w = addWeeks(thisWeek, i);
    if (!weekInYear(w, year) || weekCtx(env, w).endsOn === null) continue;
    const moments: { kind: PlanKind; at: number; label: string }[] = [
      { kind: 'plan_reminder_1', at: firstReminderAtOf(w, env.settings), label: 'First reminder' },
      { kind: 'plan_reminder_2', at: secondReminderAtOf(w, env.settings), label: 'Second reminder' },
      { kind: 'plan_not_submitted', at: dueAtOf(w, env.settings), label: 'Not-submitted notice' },
    ];
    for (const m of moments) if (m.at > x.now && (!next || m.at < next.at)) next = { kind: m.kind, at: m.at, text: whenText(m.label, m.at) };
  }
  const pending = releasePlanAlerts(x, true);
  return {
    week,
    weekLabel: LP_TEXTS.weekHeading(week),
    required: t.required,
    submitted: t.sent,
    notSubmitted: t.notSubmitted,
    next,
    dueNow: pending.reminders + pending.notSubmitted > 0,
  };
}

