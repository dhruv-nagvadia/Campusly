import type { DiaryRulesDto, HomeworkEditInputDto, HomeworkInputDto, HomeworkType, MarkSeenInputDto, ReviewAllInputDto, ReviewInputDto, SubmitHomeworkInputDto, WithdrawInputDto } from '@/api/dto/diary';
import { checkDiaryRules } from '@/domain/diary';
import { dayOf } from '../circularService';
import { getDb, type HomeworkRecord, type MockDb, type SchoolRecord, type StudentRecord } from '../db';
import {
  canOpenHomework,
  canOpenOverview,
  canReadRules,
  canExportRegister,
  canSaveRules,
  canSeeHomework,
  diaryAccess,
  NO_HOMEWORK_PAGE,
  TRUSTEE_OVERVIEW_ONLY,
  isTrustee,
  type DiaryAccess,
} from '../diaryAccess';
import {
  audienceDate,
  diaryRulesRecordOf,
  editHomework,
  guardianOfParent,
  homeworkOf,
  markSeen,
  Memo,
  postHomework,
  recordVisit,
  reviewAll,
  reviewSubmission,
  submitHomework,
  visibleToChild,
  withdrawHomework,
  type DiaryX,
} from '../diaryHomeworkService';
import {
  detailDto,
  homeDto,
  listDto,
  optionsDto,
  overviewDto,
  parentDiaryDto,
  parentHomeworkDto,
  registerCsv,
  rulesResultDto,
  submissionDto,
  submissionsCsv,
  warningsDto,
} from '../diaryViews';
import { badRequest, forbidden, HttpError, notFound } from '../http';
import { childrenOfParent } from '../onlineService';
import { requireSession, route, type RequestCtx } from '../server';
import { logEvent } from '../services';
import { schoolLock } from './academicYears';
import { caller, findSchool, type Caller } from './schools';

/**
 * Flow 14b-I routes: Diary rules, homework and classwork (post, list, detail, edit, withdraw), submissions and review, the overview,
 * the Home cards, and the parent Diary. Contract: src/api/endpoints/diary.ts. Rules and records: diaryHomeworkService.ts, diaryViews.ts.
 * Fixed paths (`options`, `warnings`, `export`) are registered before `:hid`.
 */

export interface Open {
  c: Caller;
  s: SchoolRecord;
  acc: DiaryAccess;
  x: DiaryX;
}

export function open(ctx: RequestCtx): Open {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const acc = diaryAccess({ kind: c.kind, assignment: c.assignment, person: c.person, db: c.db, today: c.today }, s);
  return { c, s, acc, x: { db: c.db, school: s, person: c.person, acc, now: ctx.now, today: c.today } };
}

export function guard(o: Open): void {
  const lock = schoolLock(o.c, o.s);
  if (lock) throw forbidden(lock.code, lock.message);
}

/** The homework pages are for the office, leaders and subject teachers; Trustees read the overview only. */
function homeworkPage(o: Open): void {
  if (!canOpenHomework(o.acc)) throw forbidden(isTrustee(o.acc) ? 'READ_ONLY' : 'NOT_ALLOWED', isTrustee(o.acc) ? TRUSTEE_OVERVIEW_ONLY : NO_HOMEWORK_PAGE);
}

function homeworkFor(o: Open, id: string | undefined): HomeworkRecord {
  const hw = homeworkOf(o.c.db, o.s.id, id);
  if (!hw || !canSeeHomework(o.c.db, o.acc, hw)) throw notFound('This homework was not found.');
  return hw;
}

/* ---------- rules ---------- */

route('GET', '/schools/:id/diary/rules', (ctx) => {
  const o = open(ctx);
  if (!canReadRules(o.acc)) throw forbidden('NOT_ALLOWED', 'Your role cannot open the Diary rules.');
  return rulesResultDto(o.x, schoolLock(o.c, o.s)?.message ?? null);
});

route('PUT', '/schools/:id/diary/rules', (ctx) => {
  const o = open(ctx);
  if (!canSaveRules(o.acc)) throw forbidden('NOT_ALLOWED', 'Only the Principal or the Administrative Officer can change these rules.');
  guard(o);
  const body = (ctx.body ?? {}) as Partial<DiaryRulesDto>;
  const fields = checkDiaryRules(body);
  if (Object.keys(fields).length > 0) throw badRequest('VALIDATION_ERROR', Object.values(fields)[0] ?? 'Check the highlighted fields.', fields);
  const rec = diaryRulesRecordOf(o.c.db, o.s.id);
  rec.rules = {
    noteWriters: body.noteWriters as DiaryRulesDto['noteWriters'],
    approvalCategories: [...new Set(body.approvalCategories ?? [])],
    notSeenDays: body.notSeenDays as number,
    onlineFromClass: body.onlineFromClass ?? null,
    homeworkFromClass: body.homeworkFromClass as number,
    dailyLimit: body.dailyLimit ?? null,
    noHomeworkDays: body.noHomeworkDays as number,
    maxStudentsPerNote: body.maxStudentsPerNote as number,
    maxAttachments: body.maxAttachments as number,
    maxFileMb: body.maxFileMb as number,
    maxVoiceSec: body.maxVoiceSec as number,
    allowedTypes: [...new Set((body.allowedTypes ?? []).map((t) => String(t).toUpperCase()))],
    behaviourLogOn: !!body.behaviourLogOn,
  };
  rec.saved = true;
  rec.updatedBy = o.c.person.name;
  rec.updatedAt = ctx.now;
  logEvent('diary_rules_saved', `Diary rules saved by ${o.c.person.name}`, o.c.person.id);
  return rulesResultDto(o.x, null);
});

route('GET', '/schools/:id/diary/home', (ctx) => homeDto(open(ctx).x));

/* ---------- the post form ---------- */

route('GET', '/schools/:id/diary/homework/options', (ctx) => {
  const o = open(ctx);
  homeworkPage(o);
  return optionsDto(o.x, ctx.query.date || undefined);
});

route('GET', '/schools/:id/diary/homework/warnings', (ctx) => {
  const o = open(ctx);
  homeworkPage(o);
  const ids = (ctx.query.divisionIds ?? '').split(',').filter(Boolean);
  const type: HomeworkType = ctx.query.type === 'classwork' ? 'classwork' : 'homework';
  return warningsDto(o.x, ids, type, ctx.query.dueDate || undefined);
});

/* ---------- homework ---------- */

route('POST', '/schools/:id/diary/homework', (ctx) => {
  const o = open(ctx);
  homeworkPage(o);
  guard(o);
  return postHomework(o.x, (ctx.body ?? {}) as HomeworkInputDto);
});

route('GET', '/schools/:id/diary/homework', (ctx) => {
  const o = open(ctx);
  homeworkPage(o);
  return listDto(o.x, {
    scope: ctx.query.scope,
    divisionId: ctx.query.divisionId,
    subjectId: ctx.query.subjectId,
    type: ctx.query.type,
    status: ctx.query.status,
    from: ctx.query.from,
    to: ctx.query.to,
    page: ctx.query.page,
  });
});

route('GET', '/schools/:id/diary/homework/:hid', (ctx) => {
  const o = open(ctx);
  homeworkPage(o);
  return detailDto(o.x, homeworkFor(o, ctx.params.hid));
});

route('PUT', '/schools/:id/diary/homework/:hid', (ctx) => {
  const o = open(ctx);
  homeworkPage(o);
  guard(o);
  const { warnings: _warnings, ...result } = editHomework(o.x, homeworkFor(o, ctx.params.hid), (ctx.body ?? {}) as HomeworkEditInputDto);
  return result;
});

route('POST', '/schools/:id/diary/homework/:hid/withdraw', (ctx) => {
  const o = open(ctx);
  homeworkPage(o);
  guard(o);
  const body = (ctx.body ?? {}) as Partial<WithdrawInputDto>;
  return withdrawHomework(o.x, homeworkFor(o, ctx.params.hid), String(body.reason ?? ''));
});

route('GET', '/schools/:id/diary/homework/:hid/submissions/:studentId', (ctx) => {
  const o = open(ctx);
  homeworkPage(o);
  return submissionDto(o.x, homeworkFor(o, ctx.params.hid), ctx.params.studentId ?? '');
});

route('POST', '/schools/:id/diary/homework/:hid/submissions/export', (ctx) => {
  const o = open(ctx);
  homeworkPage(o);
  const hw = homeworkFor(o, ctx.params.hid);
  if (!hw.online) throw new HttpError(409, 'ONLINE_NOT_ALLOWED', 'This homework has no online submissions.');
  const out = submissionsCsv(o.x, hw);
  logEvent('homework_submissions_exported', `${hw.id} by ${o.c.person.name}`, o.c.person.id);
  return out;
});

route('POST', '/schools/:id/diary/homework/:hid/review', (ctx) => {
  const o = open(ctx);
  homeworkPage(o);
  guard(o);
  return reviewSubmission(o.x, homeworkFor(o, ctx.params.hid), (ctx.body ?? {}) as ReviewInputDto);
});

route('POST', '/schools/:id/diary/homework/:hid/review-all', (ctx) => {
  const o = open(ctx);
  homeworkPage(o);
  guard(o);
  return reviewAll(o.x, homeworkFor(o, ctx.params.hid), ((ctx.body ?? {}) as ReviewAllInputDto).remark);
});

/* ---------- overview ---------- */

route('GET', '/schools/:id/diary/overview/homework', (ctx) => {
  const o = open(ctx);
  if (!canOpenOverview(o.acc)) throw forbidden('NOT_ALLOWED', 'Your role cannot open the homework overview.');
  return overviewDto(o.x, { date: ctx.query.date, classId: ctx.query.classId, subjectId: ctx.query.subjectId, page: ctx.query.page });
});

route('POST', '/schools/:id/diary/export/homework', (ctx) => {
  const o = open(ctx);
  if (!canExportRegister(o.acc)) throw forbidden('NOT_ALLOWED', 'Only the Principal, the Vice Principal and leaders can download the homework register.');
  const body = (ctx.body ?? {}) as { date?: string; classId?: string; subjectId?: string };
  const out = registerCsv(o.x, body);
  logEvent('homework_register_exported', `by ${o.c.person.name}`, o.c.person.id);
  return out;
});

/* ---------- the parent ---------- */

export interface ParentCtx {
  db: MockDb;
  school: SchoolRecord;
  children: StudentRecord[];
  mobile: string;
  now: number;
  today: string;
}

export function parentOpen(ctx: RequestCtx): ParentCtx {
  const { session, person } = requireSession(ctx);
  const db = getDb();
  const a = db.assignments.find((x) => x.id === session.activeWorkspaceId);
  if (!a || a.kind !== 'parent' || !a.schoolId) throw forbidden('NOT_PARENT', 'Open a Parent workspace to do this.');
  const school = db.schools.find((s) => s.id === a.schoolId && s.orgId === a.orgId);
  if (!school) throw notFound('This school was not found.');
  return { db, school, children: childrenOfParent(db, school, person.mobile, a.studentId), mobile: person.mobile, now: ctx.now, today: dayOf(ctx.now) };
}

/** A child of another family answers 404, never 403. */
export function childOf(p: ParentCtx, studentId: string | undefined): StudentRecord {
  const st = p.children.find((c) => c.id === studentId);
  if (!st) throw notFound('This child was not found.');
  return st;
}

route('GET', '/parent/diary', (ctx) => {
  const p = parentOpen(ctx);
  return parentDiaryDto(p.db, p.school, p.children, p.today, p.mobile);
});

route('GET', '/parent/diary/homework', (ctx) => {
  const p = parentOpen(ctx);
  return parentHomeworkDto(p.db, p.school, childOf(p, ctx.query.studentId), p.today, { type: ctx.query.type, page: ctx.query.page });
});

/** Marks the listed items seen for the child and writes the diary visit (D3). Items the child cannot see are ignored. */
route('POST', '/parent/diary/homework/seen', (ctx) => {
  const p = parentOpen(ctx);
  const body = (ctx.body ?? {}) as Partial<MarkSeenInputDto>;
  const st = childOf(p, body.studentId);
  const g = guardianOfParent(p.db, st, p.mobile);
  if (!g) throw forbidden('NOT_ALLOWED', 'This mobile number is not a guardian of this child.');
  const memo = new Memo(p.db);
  let marked = 0;
  for (const id of new Set(body.homeworkIds ?? [])) {
    const hw = homeworkOf(p.db, p.school.id, id);
    if (!hw || hw.status !== 'posted' || !visibleToChild(memo, hw, st.id, audienceDate(p.db, hw, p.today))) continue;
    if (markSeen(hw, st.id, g.id, p.now)) marked += 1;
  }
  recordVisit(p.db, st.id, g.id, p.now);
  return { marked };
});

route('POST', '/parent/diary/homework/:hid/submission', (ctx) => {
  const p = parentOpen(ctx);
  const body = (ctx.body ?? {}) as Partial<SubmitHomeworkInputDto>;
  const st = childOf(p, body.studentId);
  const hw = homeworkOf(p.db, p.school.id, ctx.params.hid);
  if (!hw || !visibleToChild(new Memo(p.db), hw, st.id, audienceDate(p.db, hw, p.today))) throw notFound('This homework was not found.');
  const g = guardianOfParent(p.db, st, p.mobile);
  if (!g) throw forbidden('NOT_ALLOWED', 'This mobile number is not a guardian of this child.');
  return submitHomework(p.db, hw, st, g, body.files ?? [], String(body.clientRequestId ?? ''), p.now);
});
