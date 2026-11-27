import type {
  ExamFamilyDto,
  DateSheetExportInputDto,
  DateSheetPostponeInputDto,
  DateSheetSaveInputDto,
  DateSheetSendInputDto,
  DateSheetSuggestInputDto,
  HallTicketGenerateInputDto,
  HallTicketLogInputDto,
  PaperSyllabusInputDto,
} from '@/api/dto/examSheet';
import { dayOf, denied, ensureGroups, schoolLock, type ExamX } from '../examCore';
import { examAccess } from '../examAccess';
import { examHomeDto, familyExamsDto, familyTicket, familyTicketLog, runExamJobs } from '../examFamilyService';
import { acceptSyllabus, postponeDay, saveDateSheet, savePaperSyllabus, sendDateSheet, sendPreview, suggestDates, suggestSyllabus } from '../examSheetService';
import { dateSheetDto, exportSheet, paperSyllabusDto } from '../examSheetViews';
import { checkToken, exportMissing, generateTickets, logTicketStaff, lookupTickets, ticketForStaff, ticketsDto } from '../examTicketService';
import { getDb, type MockDb, type SchoolRecord, type StudentRecord } from '../db';
import { forbidden, notFound } from '../http';
import { childrenOfParent } from '../onlineService';
import { requireSession, route, type RequestCtx } from '../server';
import { caller, findSchool } from './schools';
import { parentAuth, studentAuth } from './results';
import { familyList, type FamilyAuth } from '../resultFamily';

/**
 * Flow 15a-2 routes: the date sheet, hall tickets, the family Exams tab, Home and the jobs. Imported BEFORE `./exams` (see `handlers/index.ts`) so the
 * fixed paths `GET /exams/home`, `POST /exams/jobs/run` and `GET /exams/tickets/:ticketId` win over `GET /exams/:eid`. Contract:
 * src/api/endpoints/examSheet.ts.
 */

const body = <T>(ctx: RequestCtx): T => (ctx.body ?? {}) as T;
const q = (ctx: RequestCtx, k: string): string | undefined => ctx.query[k] || undefined;

function open(ctx: RequestCtx): ExamX {
  const { session } = requireSession(ctx);
  const a = getDb().assignments.find((v) => v.id === session.activeWorkspaceId);
  if (!a || (a.kind !== 'school' && a.kind !== 'trust')) throw denied();
  const c = caller(ctx);
  const school = findSchool(c, ctx.params.id);
  ensureGroups(c.db, school);
  const acc = examAccess({ kind: c.kind, assignment: c.assignment, person: c.person, db: c.db, today: c.today }, school);
  if (!acc) throw denied();
  return { db: c.db, school, person: c.person, acc, now: ctx.now, today: c.today, lock: schoolLock(c.db, school, ctx.now) };
}

const E = '/schools/:id/exams';

/* ---------- fixed paths first ---------- */

route('GET', `${E}/home`, (ctx) => examHomeDto(open(ctx)));
route('POST', `${E}/jobs/run`, (ctx) => runExamJobs(open(ctx)));
route('GET', `${E}/tickets/:tid`, (ctx) => ticketForStaff(open(ctx), ctx.params.tid));
route('POST', `${E}/tickets/:tid/log`, (ctx) => logTicketStaff(open(ctx), ctx.params.tid, body<HallTicketLogInputDto>(ctx)));

/* ---------- a7: the date sheet ---------- */

route('GET', `${E}/:eid/datesheet`, (ctx) => dateSheetDto(open(ctx), ctx.params.eid, q(ctx, 'classId')));
route('POST', `${E}/:eid/datesheet/suggest`, (ctx) => suggestDates(open(ctx), ctx.params.eid, body<DateSheetSuggestInputDto>(ctx)));
route('POST', `${E}/:eid/datesheet/postpone`, (ctx) => postponeDay(open(ctx), ctx.params.eid, body<DateSheetPostponeInputDto>(ctx)));
route('POST', `${E}/:eid/datesheet/export`, (ctx) => {
  const x = open(ctx);
  const input = body<DateSheetExportInputDto>(ctx);
  return input.kind === 'missing' ? exportMissing(x, ctx.params.eid) : exportSheet(x, ctx.params.eid, input);
});
route('PUT', `${E}/:eid/datesheet/:cid`, (ctx) => saveDateSheet(open(ctx), ctx.params.eid, ctx.params.cid, body<DateSheetSaveInputDto>(ctx)));
route('GET', `${E}/:eid/datesheet/:cid/send-preview`, (ctx) => sendPreview(open(ctx), ctx.params.eid, ctx.params.cid));
route('POST', `${E}/:eid/datesheet/:cid/send`, (ctx) => sendDateSheet(open(ctx), ctx.params.eid, ctx.params.cid, body<DateSheetSendInputDto>(ctx)));

/* ---------- a9: syllabus of a paper ---------- */

route('GET', `${E}/:eid/papers/:pid/syllabus`, (ctx) => paperSyllabusDto(open(ctx), ctx.params.eid, ctx.params.pid));
route('PUT', `${E}/:eid/papers/:pid/syllabus`, (ctx) => savePaperSyllabus(open(ctx), ctx.params.eid, ctx.params.pid, body<PaperSyllabusInputDto>(ctx)));
route('POST', `${E}/:eid/papers/:pid/suggest-syllabus`, (ctx) => suggestSyllabus(open(ctx), ctx.params.eid, ctx.params.pid, body<PaperSyllabusInputDto>(ctx)));
route('POST', `${E}/:eid/papers/:pid/accept-syllabus`, (ctx) => acceptSyllabus(open(ctx), ctx.params.eid, ctx.params.pid));

/* ---------- a10: hall tickets ---------- */

route('GET', `${E}/:eid/tickets`, (ctx) => ticketsDto(open(ctx), ctx.params.eid, q(ctx, 'classId')));
route('POST', `${E}/:eid/tickets/generate`, (ctx) => generateTickets(open(ctx), ctx.params.eid, body<HallTicketGenerateInputDto>(ctx)));
route('GET', `${E}/:eid/tickets/lookup`, (ctx) => lookupTickets(open(ctx), ctx.params.eid, q(ctx, 'q')));

/* ---------- the family: parent and student ---------- */

interface FamilyOpen {
  db: MockDb;
  school: SchoolRecord;
  kids: StudentRecord[];
  by: string;
  now: number;
  today: string;
}

function parentOpen(ctx: RequestCtx): FamilyOpen {
  const { session, person } = requireSession(ctx);
  const db = getDb();
  const a = db.assignments.find((v) => v.id === session.activeWorkspaceId);
  if (!a || a.kind !== 'parent' || !a.schoolId) throw forbidden('NOT_PARENT', 'Open a Parent workspace to do this.');
  const school = db.schools.find((s) => s.id === a.schoolId && s.orgId === a.orgId);
  if (!school) throw notFound('This school was not found.');
  return { db, school, kids: childrenOfParent(db, school, person.mobile, a.studentId), by: person.name, now: ctx.now, today: dayOf(ctx.now) };
}

function studentOpen(ctx: RequestCtx): FamilyOpen {
  const { session, person } = requireSession(ctx);
  const db = getDb();
  const a = db.assignments.find((x) => x.id === session.activeWorkspaceId);
  if (!a || a.kind !== 'student' || !a.schoolId || !a.studentId) throw forbidden('NOT_STUDENT', 'Open a Student workspace to do this.');
  const school = db.schools.find((s) => s.id === a.schoolId);
  const student = db.students.find((s) => s.id === a.studentId && s.schoolId === a.schoolId);
  if (!school || !student) throw notFound('This student was not found.');
  return { db, school, kids: [student], by: person.name, now: ctx.now, today: dayOf(ctx.now) };
}

/** Flow 15c-1: the Exams tab says how many results are new or shared for the shown child (a plain sentence, never a mark). */
function withResultsLine(dto: ExamFamilyDto, auth: () => FamilyAuth): ExamFamilyDto {
  if (dto.state !== 'ok' && dto.state !== 'not_shared' && dto.state !== 'no_exam') return dto;
  const list = familyList(auth(), dto.childId ?? undefined);
  if (list.state !== 'ok') return dto;
  const n = list.newCount;
  const text = n > 0 ? `You have ${n} new ${n === 1 ? 'result' : 'results'}.` : `${list.items.length} ${list.items.length === 1 ? 'result is' : 'results are'} shared.`;
  return { ...dto, resultsText: text, resultsNew: n };
}

const kindOf = (b: HallTicketLogInputDto | undefined): 'preview' | 'print' | 'download' => (b?.kind === 'print' || b?.kind === 'download' ? b.kind : 'preview');

route('GET', '/parent/exams', (ctx) => {
  const p = parentOpen(ctx);
  return withResultsLine(familyExamsDto(p, p.kids, q(ctx, 'childId'), 'parent', q(ctx, 'peek') === '1'), () => parentAuth(ctx));
});
route('GET', '/parent/exams/tickets/:tid', (ctx) => {
  const p = parentOpen(ctx);
  return familyTicket(p, p.kids, ctx.params.tid);
});
route('POST', '/parent/exams/tickets/:tid/log', (ctx) => {
  const p = parentOpen(ctx);
  return familyTicketLog(p, p.kids, ctx.params.tid, 'parent', p.by, kindOf(body<HallTicketLogInputDto>(ctx)));
});

route('GET', '/student/exams', (ctx) => {
  const s = studentOpen(ctx);
  return withResultsLine(familyExamsDto(s, s.kids, undefined, 'student'), () => studentAuth(ctx));
});
route('GET', '/student/exams/tickets/:tid', (ctx) => {
  const s = studentOpen(ctx);
  return familyTicket(s, s.kids, ctx.params.tid);
});
route('POST', '/student/exams/tickets/:tid/log', (ctx) => {
  const s = studentOpen(ctx);
  return familyTicketLog(s, s.kids, ctx.params.tid, 'student', s.by, kindOf(body<HallTicketLogInputDto>(ctx)));
});

/* ---------- the public check (R34) ---------- */

route('GET', '/public/hall-ticket/:token', (ctx) => checkToken(getDb(), ctx.params.token ?? ''));
