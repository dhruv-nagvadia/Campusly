import type {
  RecheckReassignInputDto,
  RecheckReplyInputDto,
  ResultAcknowledgeInputDto,
  ResultInformedInputDto,
  ResultPublishInputDto,
  ResultRecheckInputDto,
  ResultRemarksSaveInputDto,
  ResultRemindInputDto,
  ResultScheduleInputDto,
  ResultSendInputDto,
  ResultSettingsInputDto,
  ResultWithdrawInputDto,
  ResultsExportInputDto,
  ResultsLimitInputDto,
} from '@/api/dto/results';
import { getDb, type MockDb, type SchoolRecord } from '../db';
import { denied as examDenied } from '../examCore';
import { forbidden, notFound } from '../http';
import { marksAccess } from '../marksAccess';
import { dayOf, marksLock, type MarksX } from '../marksCore';
import { childrenOfParent } from '../onlineService';
import { requireSession, route, type RequestCtx } from '../server';
import { previewDto, resultsBoardDto } from '../resultBoard';
import { exportResults, homeDto, markInformed, remarksDto, remindPublication, saveRemarks, saveSettings, setResultsLimit, settingsDto, trackerDto } from '../resultDesk';
import { acknowledgeResult, familyList, familyView, recheckRequest, type FamilyAuth } from '../resultFamily';
import { cancelSchedule, correctionsDto, publishResults, runResultJobs, schedulePublication, sendResults, tickResultJobs, withdrawPublication } from '../resultPublish';
import { reassignRecheck, rechecksDto, replyRecheck } from '../resultRecheck';
import { resDenied } from '../resultCore';
import { caller, findSchool } from './schools';

/**
 * Flow 15c-1 routes: results to parents, the re-check desk, the tracker and the guardian result limit. Staff paths are under `/schools/:id/results`. Imported BEFORE
 * `./examSheet` and `./exams` (see `handlers/index.ts`) so the fixed paths win over every `:param` path. A role with no marks rights answers 403 `NOT_ALLOWED`.
 * The first read after the time of a Scheduled publication releases it (RSD9). Contract: src/api/endpoints/results.ts.
 */

const body = <T>(ctx: RequestCtx): T => (ctx.body ?? {}) as T;
const q = (ctx: RequestCtx, k: string): string | undefined => ctx.query[k] || undefined;
const p = (ctx: RequestCtx, k: string): string => ctx.params[k] ?? '';

function open(ctx: RequestCtx): MarksX {
  const { session } = requireSession(ctx);
  const a = getDb().assignments.find((v) => v.id === session.activeWorkspaceId);
  if (!a || (a.kind !== 'school' && a.kind !== 'trust')) throw examDenied();
  const c = caller(ctx);
  const school = findSchool(c, ctx.params.id);
  const acc = marksAccess({ kind: c.kind, assignment: c.assignment, person: c.person, db: c.db, today: c.today }, school);
  if (!acc) throw resDenied();
  return { db: c.db, school, person: c.person, acc, now: ctx.now, today: c.today, lock: marksLock(c.db, school, ctx.now) };
}

/** A read that first releases what is due. */
function openReleasing(ctx: RequestCtx): MarksX {
  const x = open(ctx);
  tickResultJobs(x.db, x.school, x.now, x.today);
  return x;
}

const R = '/schools/:id/results';

/* ---------- fixed paths first ---------- */

route('GET', `${R}/settings`, (ctx) => settingsDto(open(ctx)));
route('PUT', `${R}/settings`, (ctx) => saveSettings(open(ctx), body<ResultSettingsInputDto>(ctx)));
route('GET', `${R}/home`, (ctx) => homeDto(openReleasing(ctx)));
route('POST', `${R}/jobs/run`, (ctx) => runResultJobs(open(ctx)));
route('GET', `${R}/preview`, (ctx) => previewDto(open(ctx), { examId: q(ctx, 'examId'), classId: q(ctx, 'classId'), divisionId: q(ctx, 'divisionId'), studentId: q(ctx, 'studentId') }));
route('POST', `${R}/send`, (ctx) => sendResults(open(ctx), body<ResultSendInputDto>(ctx)));
route('POST', `${R}/publish`, (ctx) => publishResults(open(ctx), body<ResultPublishInputDto>(ctx)));
route('GET', `${R}/remarks`, (ctx) => remarksDto(open(ctx), { examId: q(ctx, 'examId'), divisionId: q(ctx, 'divisionId'), subjectId: q(ctx, 'subjectId') }));
route('PUT', `${R}/remarks`, (ctx) => saveRemarks(open(ctx), body<ResultRemarksSaveInputDto>(ctx)));
route('GET', `${R}/tracker`, (ctx) => trackerDto(open(ctx), { examId: q(ctx, 'examId'), divisionId: q(ctx, 'divisionId') }));
route('GET', `${R}/rechecks`, (ctx) => {
  const page = Number(ctx.query.page);
  return rechecksDto(openReleasing(ctx), { examId: q(ctx, 'examId'), status: q(ctx, 'status'), page: ctx.query.page && Number.isFinite(page) ? page : undefined });
});
route('POST', `${R}/rechecks/:rid/reply`, (ctx) => replyRecheck(open(ctx), p(ctx, 'rid'), body<RecheckReplyInputDto>(ctx)));
route('POST', `${R}/rechecks/:rid/reassign`, (ctx) => reassignRecheck(open(ctx), p(ctx, 'rid'), body<RecheckReassignInputDto>(ctx)));
route('POST', `${R}/export`, (ctx) => exportResults(open(ctx), body<ResultsExportInputDto>(ctx)));

route('PUT', `${R}/publications/:pid/schedule`, (ctx) => schedulePublication(open(ctx), p(ctx, 'pid'), body<ResultScheduleInputDto>(ctx)));
route('DELETE', `${R}/publications/:pid/schedule`, (ctx) => cancelSchedule(open(ctx), p(ctx, 'pid'), body<{ clientRequestId?: unknown }>(ctx)));
route('POST', `${R}/publications/:pid/withdraw`, (ctx) => withdrawPublication(open(ctx), p(ctx, 'pid'), body<ResultWithdrawInputDto>(ctx)));
route('GET', `${R}/publications/:pid/corrections`, (ctx) => correctionsDto(open(ctx), p(ctx, 'pid')));
route('POST', `${R}/publications/:pid/remind`, (ctx) => remindPublication(open(ctx), p(ctx, 'pid'), body<ResultRemindInputDto>(ctx)));
route('POST', `${R}/publications/:pid/informed`, (ctx) => markInformed(open(ctx), p(ctx, 'pid'), body<ResultInformedInputDto>(ctx)));

/** The board last: `GET /schools/:id/results` is the only path left. */
route('GET', R, (ctx) => resultsBoardDto(openReleasing(ctx), q(ctx, 'examId')));

/* ---------- c11: the guardian result limit (the Family tab of a student) ---------- */

route('PUT', '/schools/:id/students/:sid/guardians/:gid/results-limit', (ctx) => {
  const x = open(ctx);
  const st = x.db.students.find((s) => s.id === ctx.params.sid && s.schoolId === x.school.id);
  if (!st) throw notFound('This student was not found.');
  const g = x.db.guardians.find((v) => v.id === ctx.params.gid && v.familyId === st.familyId);
  if (!g) throw notFound('This parent was not found.');
  return setResultsLimit(x, st, g, body<ResultsLimitInputDto>(ctx));
});

/* ---------- the family: parent and student ---------- */

export function parentAuth(ctx: RequestCtx): FamilyAuth {
  const { session, person } = requireSession(ctx);
  const db: MockDb = getDb();
  const a = db.assignments.find((v) => v.id === session.activeWorkspaceId);
  if (!a || a.kind !== 'parent' || !a.schoolId) throw forbidden('NOT_PARENT', 'Open a Parent workspace to do this.');
  const school: SchoolRecord | undefined = db.schools.find((s) => s.id === a.schoolId && s.orgId === a.orgId);
  if (!school) throw notFound('This school was not found.');
  return { c: { db, school, now: ctx.now, today: dayOf(ctx.now) }, kids: childrenOfParent(db, school, person.mobile, a.studentId), mode: 'parent', mobile: person.mobile, personId: person.id, by: person.name };
}

export function studentAuth(ctx: RequestCtx): FamilyAuth {
  const { session, person } = requireSession(ctx);
  const db: MockDb = getDb();
  const a = db.assignments.find((v) => v.id === session.activeWorkspaceId);
  if (!a || a.kind !== 'student' || !a.schoolId || !a.studentId) throw forbidden('NOT_STUDENT', 'Open a Student workspace to do this.');
  const school = db.schools.find((s) => s.id === a.schoolId);
  const student = db.students.find((s) => s.id === a.studentId && s.schoolId === a.schoolId);
  if (!school || !student) throw notFound('This student was not found.');
  return { c: { db, school, now: ctx.now, today: dayOf(ctx.now) }, kids: [student], mode: 'student', mobile: person.mobile, personId: person.id, by: person.name };
}

route('GET', '/parent/exams/results', (ctx) => familyList(parentAuth(ctx), q(ctx, 'childId')));
route('GET', '/parent/exams/results/:pid', (ctx) => familyView(parentAuth(ctx), p(ctx, 'pid'), q(ctx, 'childId')));
route('POST', '/parent/exams/results/:pid/acknowledge', (ctx) => acknowledgeResult(parentAuth(ctx), p(ctx, 'pid'), body<ResultAcknowledgeInputDto>(ctx)));
route('POST', '/parent/exams/results/:pid/recheck', (ctx) => recheckRequest(parentAuth(ctx), p(ctx, 'pid'), body<ResultRecheckInputDto>(ctx)));

route('GET', '/student/exams/results', (ctx) => familyList(studentAuth(ctx), undefined));
route('GET', '/student/exams/results/:pid', (ctx) => familyView(studentAuth(ctx), p(ctx, 'pid'), undefined));
