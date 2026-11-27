import type {
  ApproveAllInputDto,
  LessonPlanComplianceExportInputDto,
  LessonPlanDecisionInputDto,
  LessonPlanSaveInputDto,
} from '@/api/dto/lessonPlans';
import type { ExportInputDto } from '@/api/dto/syllabusProgress';
import type { SchoolRecord } from '../db';
import { forbidden } from '../http';
import { approveAll, decide, exportCompliance, exportPlan, mineView, releasePlanAlerts, saveMine } from '../lessonPlanService';
import { detailView, reviewView } from '../lessonPlanViews';
import { route, type RequestCtx } from '../server';
import { syllabusAccess, type SylX } from '../syllabusAccess';
import { schoolLock } from './academicYears';
import { caller, findSchool, type Caller } from './schools';

/**
 * Flow 14c-3 routes: my lesson plan, save and send, the review list, the plan detail, decisions, "Approve all" and the two exports. Contract:
 * src/api/endpoints/lessonPlans.ts. Rules: lessonPlanService.ts (changes), lessonPlanViews.ts (lists and detail). The fixed paths are registered
 * before `/:pid`, so `mine`, `approve-all` and `compliance/export` never read as a plan id.
 */

interface Open {
  c: Caller;
  s: SchoolRecord;
  x: SylX;
}

function open(ctx: RequestCtx): Open {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const acc = syllabusAccess({ kind: c.kind, assignment: c.assignment, person: c.person, db: c.db, today: c.today }, s);
  const lock = schoolLock(c, s);
  return { c, s, x: { db: c.db, school: s, person: c.person, acc, now: ctx.now, today: c.today, lock: lock?.message ?? null } };
}

/** A change: the school must not be archived, suspended or unpaid. */
function guard(o: Open): void {
  const lock = schoolLock(o.c, o.s);
  if (lock) throw forbidden(lock.code, lock.message);
}

const body = <T>(ctx: RequestCtx): T => (ctx.body ?? {}) as T;
const base = '/schools/:id/syllabus/lesson-plans';

/* ---------- fixed paths first ---------- */

route('GET', `${base}/mine`, (ctx) => mineView(open(ctx).x, { week: ctx.query.week || undefined, copyFrom: ctx.query.copyFrom || undefined }));

route('PUT', `${base}/mine`, (ctx) => {
  const o = open(ctx);
  guard(o);
  return saveMine(o.x, body<LessonPlanSaveInputDto>(ctx));
});

route('POST', `${base}/approve-all`, (ctx) => {
  const o = open(ctx);
  guard(o);
  return approveAll(o.x, body<ApproveAllInputDto>(ctx));
});

route('POST', `${base}/compliance/export`, (ctx) => exportCompliance(open(ctx).x, body<LessonPlanComplianceExportInputDto>(ctx)));

/* ---------- review ---------- */

route('GET', base, (ctx) => {
  const x = open(ctx).x;
  releasePlanAlerts(x);
  return reviewView(x, { week: ctx.query.week || undefined, state: ctx.query.state || undefined, classId: ctx.query.classId || undefined, teacherId: ctx.query.teacherId || undefined });
});

route('GET', `${base}/:pid`, (ctx) => detailView(open(ctx).x, ctx.params.pid));

route('POST', `${base}/:pid/decision`, (ctx) => {
  const o = open(ctx);
  guard(o);
  return decide(o.x, ctx.params.pid, body<LessonPlanDecisionInputDto>(ctx));
});

route('POST', `${base}/:pid/export`, (ctx) => exportPlan(open(ctx).x, ctx.params.pid, body<ExportInputDto>(ctx)));
