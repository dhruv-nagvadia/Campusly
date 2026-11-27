import type {
  ImportCommitRequestDto,
  ImportRequestDto,
  PlanLockInputDto,
  PlanRequestDecisionInputDto,
  PlanRequestInputDto,
  PlanSaveInputDto,
  SpreadInputDto,
  StartSyllabusInputDto,
  SyllabusChangesInputDto,
  SyllabusSettingsInputDto,
  SyllabusStructureInputDto,
} from '@/api/dto/syllabus';
import { checkSettings, settingsConfirmText } from '@/domain/syllabus';
import type { SchoolRecord } from '../db';
import { badRequest, forbidden } from '../http';
import { route, type RequestCtx } from '../server';
import { logEvent } from '../services';
import { syllabusAccess, isPrincipal, isTrustee, ONLY_THE_PRINCIPAL, type SylX } from '../syllabusAccess';
import { workYear, yearEditable, YEAR_CLOSED_LINE } from '../syllabusCore';
import { decideRequest, listRequests, myPlans, planDto, planContext, raiseRequest, savePlan, setLock, settingsOf, spreadPlan, withdrawRequest } from '../syllabusPlanService';
import { applyChanges, contextOf, deleteDraft, importCommit, importPreview, publish, saveStructure, startSyllabus, statusError } from '../syllabusService';
import { copySourcesView, detailView, importTemplateView, plannerView, settingsView, slotView, templatesView, templateView } from '../syllabusViews';
import { schoolLock } from './academicYears';
import { caller, findSchool, type Caller } from './schools';

/**
 * Flow 14c-1 routes: syllabus settings, planner, syllabus editor, start / copy / board template / import, publish and reasoned changes,
 * planned dates with Spread evenly, plan locks and date-change requests. Contract: src/api/endpoints/syllabus.ts. Rules: syllabusService.ts
 * and syllabusPlanService.ts, reads: syllabusViews.ts.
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

/* ---------- settings ---------- */

route('GET', '/schools/:id/syllabus/settings', (ctx) => settingsView(open(ctx).x));

route('PUT', '/schools/:id/syllabus/settings', (ctx) => {
  const o = open(ctx);
  if (isTrustee(o.x.acc) || !isPrincipal(o.x.acc)) throw forbidden('NOT_ALLOWED', ONLY_THE_PRINCIPAL);
  guard(o);
  const year = workYear(o.x.db, o.s.id);
  if (!year) throw statusError(404, 'NO_YEAR', 'There is no academic year yet. Set one up first.');
  if (!yearEditable(year)) throw statusError(409, 'YEAR_CLOSED', YEAR_CLOSED_LINE);
  const { confirm, ...next } = body<SyllabusSettingsInputDto>(ctx);
  const fields = checkSettings(next, year);
  if (Object.keys(fields).length > 0) throw badRequest('VALIDATION_ERROR', Object.keys(fields).length > 1 ? 'Check the highlighted fields.' : (Object.values(fields)[0] ?? 'Check the highlighted fields.'), fields);
  if (next.planFrequency === 'chapter') throw statusError(400, 'FREQUENCY_NOT_AVAILABLE', 'Per chapter is not available yet.');
  const before = settingsOf(o.x.db, o.s.id, year).settings;
  const ask = settingsConfirmText(before, next);
  if (ask && !confirm) throw statusError(409, 'CONFIRM_REQUIRED', ask);
  const rec = o.x.db.syllabusSettings.find((r) => r.schoolId === o.s.id);
  const settings = { ...next, sections: next.lessonPlansFor === 'sections' ? [...new Set(next.sections)] : [] };
  if (rec) {
    rec.settings = settings;
    rec.updatedBy = o.x.person.name;
    rec.updatedAt = ctx.now;
  } else o.x.db.syllabusSettings.push({ schoolId: o.s.id, settings, updatedBy: o.x.person.name, updatedAt: ctx.now });
  logEvent('syllabus_settings_saved', `Syllabus settings saved by ${o.x.person.name}`, o.x.person.id);
  return settingsView(open(ctx).x);
});

/* ---------- planner, slot ---------- */

route('GET', '/schools/:id/syllabus/planner', (ctx) => plannerView(open(ctx).x, { classId: ctx.query.classId || undefined, groupId: ctx.query.groupId || undefined }));

route('GET', '/schools/:id/syllabus/slot', (ctx) => slotView(open(ctx).x, { classId: ctx.query.classId, subjectId: ctx.query.subjectId, stream: ctx.query.stream }));

/* ---------- the syllabus ---------- */

route('POST', '/schools/:id/syllabus/syllabi', (ctx) => {
  const o = open(ctx);
  guard(o);
  return startSyllabus(o.x, body<StartSyllabusInputDto>(ctx));
});

route('GET', '/schools/:id/syllabus/syllabi/:sid', (ctx) => detailView(open(ctx).x, ctx.params.sid));

route('PUT', '/schools/:id/syllabus/syllabi/:sid/structure', (ctx) => {
  const o = open(ctx);
  guard(o);
  return saveStructure(o.x, contextOf(o.x, ctx.params.sid), body<SyllabusStructureInputDto>(ctx));
});

route('DELETE', '/schools/:id/syllabus/syllabi/:sid', (ctx) => {
  const o = open(ctx);
  guard(o);
  return deleteDraft(o.x, contextOf(o.x, ctx.params.sid));
});

route('POST', '/schools/:id/syllabus/syllabi/:sid/publish', (ctx) => {
  const o = open(ctx);
  guard(o);
  return publish(o.x, contextOf(o.x, ctx.params.sid));
});

route('POST', '/schools/:id/syllabus/syllabi/:sid/changes', (ctx) => {
  const o = open(ctx);
  guard(o);
  return applyChanges(o.x, contextOf(o.x, ctx.params.sid), body<SyllabusChangesInputDto>(ctx));
});

/* ---------- copy, templates, import ---------- */

route('GET', '/schools/:id/syllabus/copy-sources', (ctx) => copySourcesView(open(ctx).x, { classId: ctx.query.classId, subjectId: ctx.query.subjectId, stream: ctx.query.stream }));

route('GET', '/schools/:id/syllabus/templates', (ctx) => templatesView(open(ctx).x, { classId: ctx.query.classId, subjectId: ctx.query.subjectId }));

route('GET', '/schools/:id/syllabus/templates/:tid', (ctx) => templateView(open(ctx).x, ctx.params.tid));

route('GET', '/schools/:id/syllabus/import/template', (ctx) => importTemplateView(open(ctx).x));

route('POST', '/schools/:id/syllabus/import/preview', (ctx) => {
  const o = open(ctx);
  guard(o);
  return importPreview(o.x, body<ImportRequestDto>(ctx));
});

route('POST', '/schools/:id/syllabus/import/commit', (ctx) => {
  const o = open(ctx);
  guard(o);
  return importCommit(o.x, body<ImportCommitRequestDto>(ctx));
});

/* ---------- planned dates ---------- */

route('GET', '/schools/:id/syllabus/my-plans', (ctx) => myPlans(open(ctx).x));

route('GET', '/schools/:id/syllabus/divisions/:did/subjects/:sid/plan', (ctx) => {
  const x = open(ctx).x;
  return planDto(x, planContext(x, ctx.params.did, ctx.params.sid));
});

route('PUT', '/schools/:id/syllabus/divisions/:did/subjects/:sid/plan', (ctx) => {
  const o = open(ctx);
  guard(o);
  return savePlan(o.x, ctx.params.did, ctx.params.sid, body<PlanSaveInputDto>(ctx));
});

route('POST', '/schools/:id/syllabus/divisions/:did/subjects/:sid/plan/spread', (ctx) => {
  const o = open(ctx);
  guard(o);
  return spreadPlan(o.x, ctx.params.did, ctx.params.sid, body<SpreadInputDto>(ctx));
});

route('PUT', '/schools/:id/syllabus/locks', (ctx) => {
  const o = open(ctx);
  guard(o);
  return setLock(o.x, body<PlanLockInputDto>(ctx));
});

/* ---------- date-change requests ---------- */

route('GET', '/schools/:id/syllabus/plan-requests', (ctx) => listRequests(open(ctx).x, { status: ctx.query.status || undefined, divisionId: ctx.query.divisionId || undefined, subjectId: ctx.query.subjectId || undefined }));

route('POST', '/schools/:id/syllabus/plan-requests', (ctx) => {
  const o = open(ctx);
  guard(o);
  return raiseRequest(o.x, body<PlanRequestInputDto>(ctx));
});

route('POST', '/schools/:id/syllabus/plan-requests/:rid/withdraw', (ctx) => {
  const o = open(ctx);
  guard(o);
  return withdrawRequest(o.x, ctx.params.rid);
});

route('POST', '/schools/:id/syllabus/plan-requests/:rid/decision', (ctx) => {
  const o = open(ctx);
  guard(o);
  return decideRequest(o.x, ctx.params.rid, body<PlanRequestDecisionInputDto>(ctx));
});
