import type { CorrectTickInputDto, ExportInputDto, ReportExportInputDto, TickInputDto, UndoTickInputDto } from '@/api/dto/syllabusProgress';
import type { SchoolRecord } from '../db';
import { forbidden } from '../http';
import { route, type RequestCtx } from '../server';
import { syllabusAccess, type SylX } from '../syllabusAccess';
import { alertsView, boardView, checkView, exportReport, homeView, reportView, runCheckNow, trustView, type BoardQuery } from '../syllabusProgressBoard';
import { correctTick, detailView, exportDetail, exportSyllabus, mineView, tick, undoTick } from '../syllabusProgressService';
import { schoolLock } from './academicYears';
import { caller, findSchool, type Caller } from './schools';

/**
 * Flow 14c-2 routes: "My syllabus", ticks, progress by class and subject, the division-subject detail, the coverage report, exports, lag
 * alerts and the daily check, Home cards and the Trust overview. Contract: src/api/endpoints/syllabusProgress.ts. Rules:
 * syllabusProgressService.ts (teacher side) and syllabusProgressBoard.ts (leaders, check, Home, Trust).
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
const base = '/schools/:id/syllabus';
const div = `${base}/divisions/:did/subjects/:sid`;

const filtersOf = (ctx: RequestCtx): BoardQuery => ({
  classId: ctx.query.classId || undefined,
  divisionId: ctx.query.divisionId || undefined,
  subjectId: ctx.query.subjectId || undefined,
  teacherId: ctx.query.teacherId || undefined,
  status: ctx.query.status || undefined,
  asOf: ctx.query.asOf || undefined,
});

/* ---------- teacher side ---------- */

route('GET', `${base}/mine`, (ctx) => mineView(open(ctx).x));

route('GET', `${div}/progress`, (ctx) => detailView(open(ctx).x, ctx.params.did, ctx.params.sid, ctx.query.asOf || undefined));

route('POST', `${div}/ticks`, (ctx) => {
  const o = open(ctx);
  guard(o);
  return tick(o.x, ctx.params.did, ctx.params.sid, body<TickInputDto>(ctx));
});

route('POST', `${div}/ticks/undo`, (ctx) => {
  const o = open(ctx);
  guard(o);
  return undoTick(o.x, ctx.params.did, ctx.params.sid, body<UndoTickInputDto>(ctx));
});

route('POST', `${div}/ticks/correct`, (ctx) => {
  const o = open(ctx);
  guard(o);
  return correctTick(o.x, ctx.params.did, ctx.params.sid, body<CorrectTickInputDto>(ctx));
});

route('POST', `${div}/progress/export`, (ctx) => exportDetail(open(ctx).x, ctx.params.did, ctx.params.sid, body<ExportInputDto>(ctx)));

route('POST', `${base}/syllabi/:sid/export`, (ctx) => exportSyllabus(open(ctx).x, ctx.params.sid, body<ExportInputDto>(ctx)));

/* ---------- leaders: board, report, alerts, check ---------- */

route('GET', `${base}/progress`, (ctx) => boardView(open(ctx).x, filtersOf(ctx)));

route('GET', `${base}/report`, (ctx) => reportView(open(ctx).x, filtersOf(ctx)));

route('POST', `${base}/report/export`, (ctx) => exportReport(open(ctx).x, body<ReportExportInputDto>(ctx)));

route('GET', `${base}/alerts`, (ctx) => alertsView(open(ctx).x, { from: ctx.query.from, to: ctx.query.to, kind: ctx.query.kind || undefined, classId: ctx.query.classId || undefined }));

route('GET', `${base}/check`, (ctx) => checkView(open(ctx).x));

route('POST', `${base}/check/run`, (ctx) => {
  const o = open(ctx);
  guard(o);
  return runCheckNow(o.x);
});

/* ---------- Home and Trust ---------- */

route('GET', `${base}/home`, (ctx) => homeView(open(ctx).x));

route('GET', '/trust/syllabus', (ctx) => {
  const c = caller(ctx);
  if (c.kind !== 'trust') throw forbidden('NOT_ALLOWED', 'The syllabus overview is on the Trust workspace.');
  const access = c.assignment.branchAccess ?? 'all';
  const schools = c.db.schools.filter((s) => s.orgId === c.org.id && (access === 'all' || access.includes(s.id)));
  return trustView(c.db, schools, c.today, ctx.now);
});
