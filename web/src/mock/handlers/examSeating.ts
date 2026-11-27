import type {
  DutyAddInputDto,
  DutyAssignInputDto,
  DutyExportInputDto,
  DutyGenerateInputDto,
  DutyPublishInputDto,
  DutyRemoveInputDto,
  SeatingExportInputDto,
  SeatingFinalInputDto,
  SeatingGenerateInputDto,
  SeatingMoveInputDto,
  SeatingPrintLogInputDto,
  SeatingReplaceRoomInputDto,
} from '@/api/dto/examSeating';
import { dayOf, denied, ensureGroups, schoolLock, type ExamX } from '../examCore';
import { examAccess } from '../examAccess';
import { addDuty, assignDuty, generateDuties, publishDuties, removeDuty } from '../examDutyService';
import { cellDutyCard, dutyCandidates, dutyRoster, exportDuties, myDuties, teacherDutyCard, type DutyViewer } from '../examDutyViews';
import { finalizeSeating, generateSeating, moveSeats, replaceSeatingRoom } from '../examSeatingService';
import { exportSeating, logSeatingPrint, seatingBoard, seatingChoices, seatingPlanDto, seatingPrint, seatingRoomChoices } from '../examSeatingViews';
import { getDb } from '../db';
import { staffOfPerson } from '../leaveService';
import { requireSession, route, type RequestCtx } from '../server';
import { caller, findSchool } from './schools';

/**
 * Flow 15a-3 routes: seating plans, invigilation duties, my exam duties, print. Imported BEFORE `./examSheet` and `./exams` (see `handlers/index.ts`) so
 * the fixed paths `GET /exams/seating-choices`, `GET /exams/duties/mine` and `GET /exams/duties/card` win over `GET /exams/:eid`, and inside one exam
 * `seating/print`, `seating/export` and `seating/print-log` win over `seating/:key`, and `duties/candidates`, `generate`, `publish` and `export` win over
 * `duties/:did`. Contract: src/api/endpoints/examSeating.ts, section 22 of the 15a brief.
 */

const body = <T>(ctx: RequestCtx): T => (ctx.body ?? {}) as T;
const q = (ctx: RequestCtx, k: string): string | undefined => ctx.query[k] || undefined;

/** The exam context of the exam cell, leaders, the Administrative Officer, teachers and Trustees (the access kind decides what each may do). */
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

/** Any person with a staff record in the school (a teacher, a plain Staff member, a leader): a17 and the teacher card. A Trustee has none. */
function viewer(ctx: RequestCtx): DutyViewer {
  const { session } = requireSession(ctx);
  const a = getDb().assignments.find((v) => v.id === session.activeWorkspaceId);
  if (!a || a.kind !== 'school') throw denied();
  const c = caller(ctx);
  const school = findSchool(c, ctx.params.id);
  const st = staffOfPerson(c.db, school.id, c.person.id);
  if (!st || st.status === 'left') throw denied();
  return { db: c.db, school, personId: c.person.id, personName: c.person.name, staffId: st.id, now: ctx.now, today: c.today };
}

const E = '/schools/:id/exams';

/* ---------- fixed paths first ---------- */

route('GET', `${E}/seating-choices`, (ctx) => seatingChoices(open(ctx), q(ctx, 'yearId')));
route('GET', `${E}/duties/mine`, (ctx) => myDuties(viewer(ctx), q(ctx, 'yearId')));
route('GET', `${E}/duties/card`, (ctx) => {
  let x: ExamX | null = null;
  try {
    x = open(ctx);
  } catch {
    x = null;
  }
  if (x && x.acc.kind !== 'teacher' && x.acc.kind !== 'trustee') return cellDutyCard(x);
  return teacherDutyCard(viewer(ctx));
});

/* ---------- a15 and a18: seating ---------- */

route('GET', `${E}/:eid/seating`, (ctx) => seatingBoard(open(ctx), ctx.params.eid));
route('GET', `${E}/:eid/seating/print`, (ctx) => seatingPrint(open(ctx), ctx.params.eid, { kind: q(ctx, 'kind'), sitting: q(ctx, 'sitting'), date: q(ctx, 'date'), room: q(ctx, 'room') }));
route('POST', `${E}/:eid/seating/export`, (ctx) => exportSeating(open(ctx), ctx.params.eid, body<SeatingExportInputDto>(ctx)));
route('POST', `${E}/:eid/seating/print-log`, (ctx) => logSeatingPrint(open(ctx), ctx.params.eid, body<SeatingPrintLogInputDto>(ctx)));
route('GET', `${E}/:eid/seating/:key`, (ctx) => seatingPlanDto(open(ctx), ctx.params.eid, ctx.params.key));
route('GET', `${E}/:eid/seating/:key/rooms`, (ctx) => seatingRoomChoices(open(ctx), ctx.params.eid, ctx.params.key));
route('POST', `${E}/:eid/seating/:key/generate`, (ctx) => generateSeating(open(ctx), ctx.params.eid, ctx.params.key, body<SeatingGenerateInputDto>(ctx)));
route('PUT', `${E}/:eid/seating/:key/seats`, (ctx) => moveSeats(open(ctx), ctx.params.eid, ctx.params.key, body<SeatingMoveInputDto>(ctx)));
route('POST', `${E}/:eid/seating/:key/replace-room`, (ctx) => replaceSeatingRoom(open(ctx), ctx.params.eid, ctx.params.key, body<SeatingReplaceRoomInputDto>(ctx)));
route('POST', `${E}/:eid/seating/:key/final`, (ctx) => finalizeSeating(open(ctx), ctx.params.eid, ctx.params.key, body<SeatingFinalInputDto>(ctx)));

/* ---------- a16: duties ---------- */

route('GET', `${E}/:eid/duties`, (ctx) => dutyRoster(open(ctx), ctx.params.eid, q(ctx, 'date')));
route('GET', `${E}/:eid/duties/candidates`, (ctx) => dutyCandidates(open(ctx), ctx.params.eid, { sitting: q(ctx, 'sitting'), room: q(ctx, 'room'), role: q(ctx, 'role'), duty: q(ctx, 'duty') }));
route('POST', `${E}/:eid/duties/generate`, (ctx) => generateDuties(open(ctx), ctx.params.eid, body<DutyGenerateInputDto>(ctx)));
route('POST', `${E}/:eid/duties/publish`, (ctx) => publishDuties(open(ctx), ctx.params.eid, body<DutyPublishInputDto>(ctx)));
route('POST', `${E}/:eid/duties/export`, (ctx) => exportDuties(open(ctx), ctx.params.eid, body<DutyExportInputDto>(ctx)));
route('PUT', `${E}/:eid/duties/:did`, (ctx) => assignDuty(open(ctx), ctx.params.eid, ctx.params.did, body<DutyAssignInputDto>(ctx)));
route('DELETE', `${E}/:eid/duties/:did`, (ctx) => removeDuty(open(ctx), ctx.params.eid, ctx.params.did, body<DutyRemoveInputDto>(ctx)));
route('POST', `${E}/:eid/duties`, (ctx) => addDuty(open(ctx), ctx.params.eid, body<DutyAddInputDto>(ctx)));

void dayOf;
