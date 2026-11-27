import type { ExamProblemDto } from '@/api/dto/exams';
import { IST_MS } from '@/domain/communication';
import { ticketChangedMessage } from '@/domain/examSchedule';
import {
  groupSittings,
  mixLimitOf,
  roomMixCount,
  SEATING_ERRORS,
  SEATING_TEXTS,
  sittingIsOver,
  type SeatingErrorCode,
  type SittingGroup,
  type SittingPaperFact,
} from '@/domain/examSeating';
import { type RoomType, ROOM_TYPE_LABELS } from '@/domain/academic';
import { classIndex } from '@/domain/school';
import { fullName } from '@/domain/students';
import { id } from '@/lib/ids';
import { yearEditable } from './calendarCore';
import type { ClassRecord, EnrolmentRecord, ExamPaperRecord, ExamRecord, ExamSeatingPlanRecord, HallTicketRecord, MockDb, RoomRecord, SchoolRecord, StudentRecord } from './db';
import { inScope } from './examAccess';
import { classLabel, classesOfYear, fail, groupOfClass, type ExamX } from './examCore';
import { notifyClasses } from './examNotify';
import { enrolledIn, ownDivisionIds, sheetOf, yearOfExam } from './examSheetCore';
import { finalSeatsOf, livePlansOf, takesPaper } from './examSeatTexts';
import { makeTicket } from './examTicketService';
import { logEvent } from './services';

/**
 * Shared pieces of seating (Flow 15a-3): sittings derived from the date sheets, who sits, rooms and the room that is busy, access and the write gate,
 * the error helper, idempotency, hall ticket seat sync and the reconcile of plans (SE11). Nothing here writes a plan: examSeatingService.ts does.
 */

/* ---------- errors ---------- */

export const seatFail = (code: SeatingErrorCode, message?: string, details?: Record<string, unknown>, fields?: Record<string, string>) =>
  fail(SEATING_ERRORS[code].status, code, message ?? SEATING_ERRORS[code].message, fields, details);

export const invalidField = (field: string, message: string) => seatFail('VALIDATION_ERROR', message, undefined, { [field]: message });

/* ---------- the clock ---------- */

export const clockOf = (now: number): { date: string; time: string } => {
  const s = new Date(now + IST_MS).toISOString();
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
};

/* ---------- sittings (SE1) ---------- */

export interface Sitting extends SittingGroup {
  papers: ExamPaperRecord[];
  over: boolean;
}

export const datedPaperFacts = (e: ExamRecord): SittingPaperFact[] =>
  e.papers.filter((p) => p.kind === 'marks' && p.date && p.start && p.end).map((p) => ({ paperId: p.id, classId: p.classId, date: p.date as string, start: p.start as string, end: p.end as string }));

export function sittingsOf(e: ExamRecord, now: number): Sitting[] {
  const clock = clockOf(now);
  return groupSittings(datedPaperFacts(e)).map((g) => ({ ...g, papers: e.papers.filter((p) => g.paperIds.includes(p.id)), over: sittingIsOver(g.date, g.end, clock) }));
}

export const sittingOf = (e: ExamRecord, now: number, key: string | undefined): Sitting | undefined => sittingsOf(e, now).find((s) => s.key === key);

export function sittingOrThrow(e: ExamRecord, now: number, key: string | undefined): Sitting {
  const s = sittingOf(e, now, key);
  if (!s) throw seatFail('SITTING_NOT_FOUND');
  return s;
}

/* ---------- who sits (SE2) ---------- */

export interface SittingPerson {
  id: string;
  name: string;
  admissionNo: string;
  roll: number | null;
  classId: string;
  divisionId: string;
  divisionName: string;
  classRank: number;
  familyId: string;
  enrolmentId: string;
}

export interface SittingPeople {
  people: SittingPerson[];
  /** Students of the sitting's classes who take a paper but have no division, by class id. */
  noDivision: Map<string, number>;
  byId: Map<string, SittingPerson>;
}

export function peopleOf(db: MockDb, e: ExamRecord, s: Sitting): SittingPeople {
  const people: SittingPerson[] = [];
  const noDivision = new Map<string, number>();
  for (const classId of s.classIds) {
    const cls = db.classes.find((c) => c.id === classId);
    const papers = s.papers.filter((p) => p.classId === classId);
    for (const { st, en } of enrolledIn(db, e, classId)) {
      if (!papers.some((p) => takesPaper(db, e, st.id, p))) continue;
      const div = en.divisionId ? db.divisions.find((d) => d.id === en.divisionId) : undefined;
      if (!div) {
        noDivision.set(classId, (noDivision.get(classId) ?? 0) + 1);
        continue;
      }
      people.push({ id: st.id, name: fullName(st), admissionNo: st.admissionNo, roll: en.roll ?? null, classId, divisionId: div.id, divisionName: div.name, classRank: cls ? classIndex(cls.key) : 0, familyId: st.familyId, enrolmentId: en.id });
    }
  }
  return { people, noDivision, byId: new Map(people.map((p) => [p.id, p])) };
}

export const classLabelOf = (db: MockDb, e: ExamRecord, classId: string): string => {
  const c = db.classes.find((v) => v.id === classId);
  return c ? classLabel(c, classesOfYear(db, e.schoolId, e.yearId)) : classId;
};

export const divisionLabel = (db: MockDb, divisionId: string): string => {
  const d = db.divisions.find((v) => v.id === divisionId);
  const c = d && db.classes.find((v) => v.id === d.classId);
  return d && c ? `${c.key}-${d.name}` : '';
};

/* ---------- rooms (SE3, SE4) ---------- */

export const usableRoom = (r: RoomRecord): boolean => r.status === 'in_use' && r.capacity >= 1 && r.type !== 'ground';
export const roomTypeText = (t: RoomType): string => ROOM_TYPE_LABELS[t];
export const roomOf = (db: MockDb, schoolId: string, roomId: string): RoomRecord | undefined => db.rooms.find((r) => r.id === roomId && r.schoolId === schoolId);

export const homeDivisionsOf = (db: MockDb, e: ExamRecord, roomId: string): string[] => db.divisions.filter((d) => d.yearId === e.yearId && d.roomId === roomId).map((d) => d.id);

/** A live plan of another sitting or exam holds the room at an overlapping time on the date: the name of that exam, else null. */
export function busyOf(db: MockDb, schoolId: string, roomId: string, date: string, start: string, end: string, except: { examId: string; key: string }): string | null {
  for (const p of db.examSeatingPlans) {
    if (p.schoolId !== schoolId || p.droppedAt || p.date !== date || (p.examId === except.examId && p.sittingKey === except.key)) continue;
    if (!(p.start < end && start < p.end)) continue;
    if (!p.rooms.some((r) => r.roomId === roomId && r.seats.length > 0)) continue;
    return db.exams.find((v) => v.id === p.examId)?.name ?? 'another exam';
  }
  return null;
}

/** The default order of rooms (SE4): the own rooms of the divisions of the sitting's classes in class and division order, then the other classrooms, largest first. */
export function defaultRooms(db: MockDb, e: ExamRecord, s: Sitting): RoomRecord[] {
  const out: RoomRecord[] = [];
  const seen = new Set<string>();
  const divisions = db.divisions
    .filter((d) => d.yearId === e.yearId && s.classIds.includes(d.classId))
    .sort((a, b) => classIndex(db.classes.find((c) => c.id === a.classId)?.key ?? 'nursery') - classIndex(db.classes.find((c) => c.id === b.classId)?.key ?? 'nursery') || a.name.localeCompare(b.name));
  for (const d of divisions) {
    const r = d.roomId ? roomOf(db, e.schoolId, d.roomId) : undefined;
    if (r && usableRoom(r) && !seen.has(r.id)) {
      seen.add(r.id);
      out.push(r);
    }
  }
  const rest = db.rooms.filter((r) => r.schoolId === e.schoolId && r.type === 'classroom' && usableRoom(r) && !seen.has(r.id)).sort((a, b) => b.capacity - a.capacity || a.name.localeCompare(b.name));
  return [...out, ...rest].filter((r) => !busyOf(db, e.schoolId, r.id, s.date, s.start, s.end, { examId: e.id, key: s.key }));
}

/* ---------- plans ---------- */

export const livePlan = (db: MockDb, examId: string, key: string): ExamSeatingPlanRecord | undefined => db.examSeatingPlans.find((p) => p.examId === examId && p.sittingKey === key && !p.droppedAt);

export const planSeatMap = (plan: ExamSeatingPlanRecord): Map<string, { roomId: string; seatNo: number | null }> => {
  const m = new Map<string, { roomId: string; seatNo: number | null }>();
  for (const r of plan.rooms) for (const [sid, seatNo] of r.seats) m.set(sid, { roomId: r.roomId, seatNo });
  return m;
};

export interface PlanFacts {
  seated: number;
  /** Students of the sitting with no seat. */
  unseated: SittingPerson[];
  /** Seats of students who left. */
  left: number;
  /** Why the plan no longer matches the sitting (SE11): a class that joined or left the sitting. */
  stale: string[];
}

export function planFacts(db: MockDb, e: ExamRecord, s: Sitting, plan: ExamSeatingPlanRecord, ppl: SittingPeople): PlanFacts {
  const seats = planSeatMap(plan);
  const unseated = ppl.people.filter((p) => !seats.has(p.id));
  const seated = ppl.people.length - unseated.length;
  const left = [...seats.keys()].filter((sid) => !ppl.byId.has(sid)).length;
  const stale: string[] = [];
  for (const classId of s.classIds) {
    if (plan.classIds.includes(classId)) continue;
    const n = ppl.people.filter((p) => p.classId === classId).length;
    if (n > 0) stale.push(SEATING_TEXTS.staleRoster(classLabelOf(db, e, classId), n));
  }
  for (const classId of plan.classIds) if (!s.classIds.includes(classId)) stale.push(`${classLabelOf(db, e, classId)} is no longer in this sitting.`);
  return { seated, unseated, left, stale };
}

/** The status of a room of a plan now: closed after the plan was made, or deleted. */
export function roomStatusOf(db: MockDb, schoolId: string, roomId: string): 'ok' | 'closed' | 'missing' {
  const r = roomOf(db, schoolId, roomId);
  if (!r) return 'missing';
  return r.status === 'in_use' ? 'ok' : 'closed';
}

export const mixBroken = (plan: Pick<ExamSeatingPlanRecord, 'mixMode'>, members: readonly { classId: string; divisionId: string }[]): boolean => roomMixCount(plan.mixMode, members) > mixLimitOf(plan.mixMode);

/* ---------- idempotency (SE14) ---------- */

export const seenRequest = (plan: ExamSeatingPlanRecord | undefined, rid: unknown): boolean => typeof rid === 'string' && !!plan?.requestIds?.includes(rid);

export function markRequest(plan: ExamSeatingPlanRecord, rid: unknown): void {
  if (typeof rid !== 'string' || !rid) return;
  plan.requestIds = [...(plan.requestIds ?? []), rid].slice(-10);
}

export function addLog(plan: ExamSeatingPlanRecord, at: number, by: string, kind: ExamSeatingPlanRecord['log'][number]['kind'], text: string): void {
  plan.log.push({ id: id('esl'), at, by, kind, text });
  if (plan.log.length > 30) plan.log.splice(0, plan.log.length - 30);
}

/* ---------- access (SE13) ---------- */

export interface SeatAccess {
  scope: 'all' | 'own_division';
  /** Divisions the caller is class teacher or co-class teacher of in the exam's classes (class teacher view). */
  own: Set<string>;
}

/** Divisions of the exam's classes whose class teacher or co-class teacher is the caller today. */
export function ownDivisionsOfExam(x: ExamX, e: ExamRecord): Set<string> {
  const out = new Set<string>();
  if (!x.acc.staffId) return out;
  for (const classId of e.classIds) for (const d of ownDivisionIds(x.db, classId, x.acc.staffId, x.today)) out.add(d);
  return out;
}

const deniedSeating = () => seatFail('NOT_ALLOWED', SEATING_TEXTS.denied);

/** a15 readers: everybody but the Trustee (403) and a teacher who is not a class teacher of the exam. */
export function seatingScopeOf(x: ExamX, e: ExamRecord | null): SeatAccess {
  if (x.acc.kind === 'trustee') throw seatFail('NOT_ALLOWED', SEATING_TEXTS.trusteeNone);
  if (x.acc.kind !== 'teacher') return { scope: 'all', own: new Set() };
  const own = new Set<string>();
  if (e) for (const d of ownDivisionsOfExam(x, e)) own.add(d);
  else for (const ex of x.db.exams) if (ex.schoolId === x.school.id) for (const d of ownDivisionsOfExam(x, ex)) own.add(d);
  if (own.size === 0) throw deniedSeating();
  return { scope: 'own_division', own };
}

/** a16 readers: the exam cell, leaders, members and the Administrative Officer. A teacher or a Trustee gets 403. */
export function needDutyReader(x: ExamX): void {
  if (x.acc.kind === 'trustee') throw seatFail('NOT_ALLOWED', SEATING_TEXTS.trusteeNone);
  if (x.acc.kind === 'teacher') throw deniedSeating();
}

export function examFor(x: ExamX, examId: string | undefined, forDuties = false): ExamRecord {
  const e = x.db.exams.find((v) => v.id === examId && v.schoolId === x.school.id);
  if (!e) throw seatFail('NOT_FOUND', 'This exam was not found.');
  if (forDuties) needDutyReader(x);
  else if (seatingScopeOf(x, e).scope === 'own_division' && ownDivisionsOfExam(x, e).size === 0) throw seatFail('NOT_FOUND', 'This exam was not found.');
  return e;
}

export interface WriteBlock {
  status: number;
  code: string;
  message: string;
}

/** Why the caller cannot change this sitting (or the exam when `s` is null), or null. The text is the reason line of a disabled button. */
export function writeBlockOf(x: ExamX, e: ExamRecord, s: Pick<Sitting, 'classIds' | 'over'> | null): WriteBlock | null {
  if (x.acc.kind === 'trustee') return { status: 403, code: 'READ_ONLY', message: SEATING_TEXTS.trusteeNone };
  if (x.lock) return { status: 403, code: x.lock.code, message: x.lock.message };
  if (!x.acc.write || x.acc.kind === 'teacher') return { status: 403, code: 'READ_ONLY', message: SEATING_TEXTS.roleRead };
  const y = yearOfExam(x.db, e);
  if (y && !yearEditable(y)) return { status: 409, code: 'YEAR_CLOSED', message: SEATING_TEXTS.yearClosed(y.name) };
  const classes = s ? s.classIds : e.classIds;
  for (const cid of classes) {
    const c = x.db.classes.find((v) => v.id === cid);
    const g = c ? groupOfClass(x.db, x.school.id, c) : undefined;
    if (!inScope(x.acc, g?.id ?? e.groupId)) return { status: 403, code: 'OUT_OF_SCOPE', message: SEATING_ERRORS.OUT_OF_SCOPE.message };
  }
  if (s?.over) return { status: 409, code: 'SITTING_OVER', message: SEATING_TEXTS.sittingOver };
  return null;
}

export function needWrite(x: ExamX, e: ExamRecord, s: Pick<Sitting, 'classIds' | 'over'> | null): void {
  const b = writeBlockOf(x, e, s);
  if (b) throw fail(b.status, b.code, b.message);
}

export const audit = (x: ExamX, type: string, detail: string): void => logEvent(type, detail, x.person.id);

/* ---------- warnings of a sitting ---------- */

export function sittingWarnings(db: MockDb, e: ExamRecord, s: Sitting, ppl: SittingPeople): ExamProblemDto[] {
  const out: ExamProblemDto[] = [];
  for (const classId of s.classIds) {
    if (sheetOf(db, e.id, classId)?.status !== 'sent') out.push({ code: 'sheet_draft', message: SEATING_TEXTS.draftSheet(classLabelOf(db, e, classId)), ref: classId });
    const n = ppl.noDivision.get(classId) ?? 0;
    if (n > 0) out.push({ code: 'no_division', message: `${n} ${n === 1 ? 'student has' : 'students have'} no division.`, ref: classId });
  }
  return out;
}

/* ---------- hall ticket seats (SE9, SE10) ---------- */

const sameSeats = (a: Record<string, string> | undefined, b: Record<string, string> | undefined): boolean => JSON.stringify(Object.entries(a ?? {}).sort()) === JSON.stringify(Object.entries(b ?? {}).sort());

export const currentTicketOf = (db: MockDb, examId: string, studentId: string): HallTicketRecord | undefined => db.hallTickets.find((t) => t.examId === examId && t.studentId === studentId && t.status === 'current');

/** Students of the list that have a current ticket whose seat text would change with the Final plans as they stand now. */
export function ticketsToChange(db: MockDb, e: ExamRecord, studentIds: readonly string[]): HallTicketRecord[] {
  const out: HallTicketRecord[] = [];
  for (const sid of studentIds) {
    const t = currentTicketOf(db, e.id, sid);
    if (t && !sameSeats(t.seats, finalSeatsOf(db, e, sid))) out.push(t);
  }
  return out;
}

/**
 * Makes every changed hall ticket a new version carrying the Final seat texts, and tells each family once (app only). A student with no ticket is skipped:
 * tickets made later read the Final plans. Returns the tickets replaced and the families told.
 */
export function applySeatTexts(db: MockDb, school: SchoolRecord, e: ExamRecord, studentIds: readonly string[], now: number, by: string): { tickets: number; families: number } {
  const changed = ticketsToChange(db, e, studentIds);
  const byClass = new Map<string, Set<string>>();
  let tickets = 0;
  for (const t of changed) {
    const st: StudentRecord | undefined = db.students.find((v) => v.id === t.studentId);
    const en: EnrolmentRecord | undefined = db.enrolments.find((v) => v.id === t.enrolmentId);
    if (!st || !en) continue;
    t.status = 'replaced';
    makeTicket(db, e, st, en, t.version + 1, now, by, finalSeatsOf(db, e, st.id));
    tickets += 1;
    const set = byClass.get(t.classId) ?? new Set<string>();
    set.add(st.familyId);
    byClass.set(t.classId, set);
  }
  let families = 0;
  for (const [classId, set] of byClass) {
    const n = notifyClasses(db, school, e, [classId], { kind: 'ticket_changed', text: ticketChangedMessage(e.name), version: db.hallTickets.reduce((m, t) => (t.examId === e.id && t.classId === classId ? Math.max(m, t.version) : m), 0), appOnly: true, familyIds: [...set] }, now);
    families += n.families;
  }
  return { tickets, families };
}

/* ---------- reconcile the plans (SE11) ---------- */

/** Matches every stored plan of the exam to the current sittings: same key follows the times, a vanished key drops the plan and its seat texts. */
export function reconcilePlans(db: MockDb, e: ExamRecord, now: number): void {
  const sittings = new Map(sittingsOf(e, now).map((s) => [s.key, s]));
  for (const plan of db.examSeatingPlans) {
    if (plan.examId !== e.id || plan.droppedAt) continue;
    const s = sittings.get(plan.sittingKey);
    if (!s) {
      plan.droppedAt = now;
      for (const t of db.hallTickets) {
        if (t.examId !== e.id || !t.seats) continue;
        for (const pid of plan.paperIds) delete t.seats[pid];
        if (Object.keys(t.seats).length === 0) delete t.seats;
      }
      logEvent('seating_plan_dropped', `${e.name} ${plan.sittingKey}: the sitting no longer exists`);
      continue;
    }
    plan.date = s.date;
    plan.start = s.start;
    plan.end = s.end;
    const sameClasses = plan.classIds.length === s.classIds.length && plan.classIds.every((c) => s.classIds.includes(c));
    if (sameClasses) plan.paperIds = [...s.paperIds];
  }
}

export const liveFinalPlans = (db: MockDb, examId: string): ExamSeatingPlanRecord[] => livePlansOf(db, examId).filter((p) => p.status === 'final');

export const classOfId = (db: MockDb, classId: string): ClassRecord | undefined => db.classes.find((c) => c.id === classId);
