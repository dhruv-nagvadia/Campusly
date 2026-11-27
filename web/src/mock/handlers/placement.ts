import type {
  BalanceDivisionDto,
  BalancePreviewDto,
  DivisionCardDto,
  MyClassDto,
  MyDivisionDto,
  MyStudentDto,
  PlacementClassDetailDto,
  PlacementClassDto,
  PlacementDto,
  PlacementResultDto,
  RollApplyResultDto,
  UnplacedStudentDto,
} from '@/api/dto/placement';
import { YEAR_CLOSED_TEXT } from '@/domain/academic';
import { planBalance, type PlanStudent } from '@/domain/placement';
import { classIndex } from '@/domain/school';
import { formatDate } from '@/lib/format';
import { applyRollSchema, balanceSchema, bulkMoveSchema, moveStudentSchema, pinSchema, placeStudentsSchema, reportProblemSchema, unlockSchema } from '@/lib/validationPlacement';
import { BULK_REASON_MIN } from '@/domain/students';
import type { AcademicYearRecord, ClassRecord, EnrolmentRecord, MockDb, SchoolRecord, StudentRecord } from '../db';
import { badRequest, forbidden, notFound } from '../http';
import {
  classTeacherOf,
  fullError,
  isLocked,
  moveEnrolment,
  notifyRollReady,
  renumber,
  rollRecord,
  rollsApplied,
  rosterOf,
  ruleOf,
} from '../placementService';
import { route } from '../server';
import { logEvent } from '../services';
import { canPlaceClass, currentYearOf, maskMobile, placedIn, recount, requireStudentEdit, seatsLeft, studentAccess, studentName, studentReason, type StudentAcc } from '../studentService';
import { classText, divisionsOf, asOfDate, type DivInfo } from '../timetableService';
import { findDivision } from './academicClasses';
import { findYear, isEditableYear, requireOpenYear, schoolLock, yearRef } from './academicYears';
import { validate } from './auth';
import { caller, fieldError, findSchool, type Caller } from './schools';

/**
 * Flow 9 (B): divisions and roll numbers (place, move, balance, roll rule, lock), and My class.
 * Contract: docs/flows/9-student-records-import/0-requirements.md section 14B. Shared helpers: ../placementService.ts, ../studentService.ts.
 */

const NO_PAGE = 'Your role cannot open this page. Class teachers use My class.';
const OUT_OF_SCOPE = 'This class is outside the classes you look after.';

const isCounted = (e: EnrolmentRecord): boolean => e.status === 'active' || e.status === 'detained';

interface Scope {
  c: Caller;
  s: SchoolRecord;
  y: AcademicYearRecord;
  a: StudentAcc;
}

function scopeOf(ctxCaller: Caller, s: SchoolRecord, yearId: string | undefined): Scope {
  return { c: ctxCaller, s, y: findYear(ctxCaller, s, yearId), a: studentAccess(ctxCaller, s) };
}

function requireView(a: StudentAcc): void {
  if (!a.view) throw forbidden('NOT_ALLOWED', NO_PAGE);
}

function findClass({ c, s, y }: Scope, classId: string | undefined): ClassRecord {
  const cls = c.db.classes.find((x) => x.id === classId && x.schoolId === s.id && x.yearId === y.id);
  if (!cls) throw notFound('This class was not found.');
  return cls;
}

/** The person may change the placement of this class now: school open, role allows it, year not closed, class in scope. */
function requirePlace(sc: Scope, cls: ClassRecord): void {
  requireStudentEdit(sc.c, sc.s, sc.a.placeAll || !!sc.a.placeScope);
  requireOpenYear(sc.y);
  if (!canPlaceClass(sc.a, cls.key)) throw forbidden('OUT_OF_SCOPE', OUT_OF_SCOPE);
}

const canPlaceNow = (sc: Scope, cls: ClassRecord): boolean => !schoolLock(sc.c, sc.s) && isEditableYear(sc.y) && canPlaceClass(sc.a, cls.key);

function readOnlyLine(sc: Scope): string | null {
  const lock = schoolLock(sc.c, sc.s);
  if (lock) return lock.message;
  if (!isEditableYear(sc.y)) return YEAR_CLOSED_TEXT(sc.y.name);
  return studentReason(sc.c, sc.s, sc.a.placeAll || !!sc.a.placeScope);
}

/* ---------- building the screens ---------- */

const infosOfClass = (db: MockDb, yearId: string, classId: string): DivInfo[] => divisionsOf(db, yearId).filter((i) => i.cls.id === classId);

function cardOf(db: MockDb, info: DivInfo): DivisionCardDto {
  const d = info.division;
  const rec = db.divisionRolls.find((x) => x.divisionId === d.id);
  const roster = rosterOf(db, d.id);
  const applied = rollsApplied(roster);
  const count = (g: string) => roster.filter((r) => r.st.gender === g).length;
  const locked = rec?.locked ?? false;
  return {
    id: d.id,
    label: info.label,
    name: d.name,
    stream: info.streamName,
    capacity: d.capacity,
    strength: roster.length,
    boys: count('male'),
    girls: count('female'),
    other: count('other'),
    seatsLeft: d.capacity - roster.length,
    classTeacher: classTeacherOf(db, d),
    locked,
    lockedBy: rec?.lockedBy ?? null,
    lockedAt: rec?.lockedAt ?? null,
    unlockReason: rec?.unlockReason ?? null,
    confirmedBy: rec?.confirmedBy ?? null,
    confirmedAt: rec?.confirmedAt ?? null,
    problem: rec?.problem ?? null,
    rollsApplied: applied,
    lockReason: locked ? null : roster.length === 0 ? 'No student is placed in this division yet.' : applied ? null : 'Apply roll numbers before locking.',
    students: roster.map((r) => ({
      enrolmentId: r.en.id,
      studentId: r.st.id,
      name: studentName(r.st),
      admissionNo: r.st.admissionNo,
      gender: r.st.gender,
      roll: r.en.roll ?? null,
      status: r.en.status,
      pinned: !!r.en.pinned,
    })),
  };
}

function unplacedOf(db: MockDb, schoolId: string, yearId: string, classId: string): UnplacedStudentDto[] {
  const out: UnplacedStudentDto[] = [];
  for (const en of db.enrolments) {
    if (en.schoolId !== schoolId || en.yearId !== yearId || en.classId !== classId || en.divisionId || !isCounted(en)) continue;
    const st = db.students.find((x) => x.id === en.studentId);
    if (st) out.push({ enrolmentId: en.id, studentId: st.id, name: studentName(st), admissionNo: st.admissionNo, gender: st.gender, dob: st.dob });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

route('GET', '/schools/:id/years/:yearId/placement', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const sc = scopeOf(c, s, ctx.params.yearId);
  requireView(sc.a);
  const classes = c.db.classes
    .filter((x) => x.yearId === sc.y.id && x.schoolId === s.id)
    .sort((p, q) => classIndex(p.key) - classIndex(q.key) || p.board.localeCompare(q.board));
  const list: PlacementClassDto[] = classes.map((cls) => {
    const infos = infosOfClass(c.db, sc.y.id, cls.id);
    return {
      classId: cls.id,
      key: cls.key,
      name: classText(cls),
      board: cls.board,
      divisions: infos.length,
      students: infos.reduce((n, i) => n + placedIn(c.db, i.division.id).length, 0),
      unplaced: unplacedOf(c.db, s.id, sc.y.id, cls.id).length,
      unlocked: infos.filter((i) => !isLocked(c.db, i.division.id)).length,
      canPlace: canPlaceNow(sc, cls),
    };
  });
  const dto: PlacementDto = {
    schoolId: s.id,
    schoolName: s.name,
    year: yearRef(sc.y),
    rule: ruleOf(c.db, s.id),
    classes: list,
    unplaced: list.reduce((n, x) => n + x.unplaced, 0),
    unlockedDivisions: list.reduce((n, x) => n + (x.students > 0 ? x.unlocked : 0), 0),
    can: { place: list.some((x) => x.canPlace), setDefaultRule: sc.a.placeAll && !schoolLock(c, s) && isEditableYear(sc.y) },
    readOnlyReason: readOnlyLine(sc),
  };
  return dto;
});

function classDetail(sc: Scope, cls: ClassRecord): PlacementClassDetailDto {
  const { c, s, y, a } = sc;
  const infos = infosOfClass(c.db, y.id, cls.id);
  const divisions = infos.map((i) => cardOf(c.db, i));
  const unplaced = unplacedOf(c.db, s.id, y.id, cls.id);
  const edit = canPlaceNow(sc, cls);
  const name = classText(cls);
  const allLocked = divisions.length > 0 && divisions.every((d) => d.locked);
  const anyLocked = divisions.some((d) => d.locked);
  const students = divisions.reduce((n, d) => n + d.strength, 0);
  return {
    classId: cls.id,
    key: cls.key,
    name,
    rule: ruleOf(c.db, s.id),
    divisions,
    unplaced,
    can: { edit, setDefaultRule: a.placeAll && edit },
    reasons: {
      place: divisions.length === 0 ? 'Add divisions in Classes and divisions first.' : unplaced.length === 0 ? 'Everyone in this class is in a division.' : null,
      balance: divisions.length < 2 ? `${name} has only one division.` : anyLocked ? `Unlock every division in ${name} before balancing` : students === 0 ? 'No student is placed in this class yet.' : null,
      apply: allLocked ? 'All divisions are locked. Unlock one to renumber.' : students === 0 ? 'No student is placed in this class yet.' : null,
      bulk: divisions.length < 2 ? `${name} has only one division.` : null,
    },
    readOnlyReason: readOnlyLine(sc),
  };
}

route('GET', '/schools/:id/years/:yearId/placement/classes/:classId', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const sc = scopeOf(c, s, ctx.params.yearId);
  requireView(sc.a);
  return classDetail(sc, findClass(sc, ctx.params.classId));
});

/* ---------- placing and moving ---------- */

const changed = (message: string, count: number): PlacementResultDto => ({ message, count });

function enrolmentFor(sc: Scope, enrolmentId: string, cls?: ClassRecord): { en: EnrolmentRecord; st: StudentRecord; cls: ClassRecord } {
  const en = sc.c.db.enrolments.find((e) => e.id === enrolmentId && e.schoolId === sc.s.id && e.yearId === sc.y.id);
  const st = en && sc.c.db.students.find((x) => x.id === en.studentId);
  const klass = en && sc.c.db.classes.find((x) => x.id === en.classId);
  if (!en || !st || !klass) throw notFound('This student was not found.');
  if (cls && klass.id !== cls.id) throw badRequest('OTHER_CLASS', `A student can move only to a division of ${classText(klass)}.`);
  return { en, st, cls: klass };
}

route('POST', '/schools/:id/years/:yearId/placement/place', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const sc = scopeOf(c, s, ctx.params.yearId);
  const body = validate(placeStudentsSchema, ctx.body);
  const cls = findClass(sc, body.classId);
  requirePlace(sc, cls);
  const infos = infosOfClass(c.db, sc.y.id, cls.id);
  if (infos.length === 0) throw badRequest('NO_DIVISIONS', 'Add divisions in Classes and divisions first.');
  const waiting = unplacedOf(c.db, s.id, sc.y.id, cls.id);
  if (waiting.length === 0) throw badRequest('NOTHING_TO_PLACE', 'Everyone in this class is in a division.');
  // everyone already placed stays (pinned for this run); the new students go to the least-full divisions
  const placed: PlanStudent[] = infos.flatMap((i) => rosterOf(c.db, i.division.id).map((r) => ({ id: r.en.id, gender: r.st.gender, divisionId: i.division.id, pinned: true })));
  const fresh: PlanStudent[] = waiting.map((w) => ({ id: w.enrolmentId, gender: w.gender, divisionId: null }));
  const plan = planBalance(
    infos.map((i) => ({ id: i.division.id, capacity: i.division.capacity })),
    [...placed, ...fresh],
  );
  const day = asOfDate(sc.y, c.today);
  for (const m of plan.moves) {
    const en = c.db.enrolments.find((e) => e.id === m.id);
    if (en) moveEnrolment(c.db, en, m.to, day);
  }
  recount(c.db, s.id);
  const n = plan.moves.length;
  logEvent('students_placed', `${n} students of ${classText(cls)} placed at ${s.name} by ${c.person.name}`, c.person.id);
  if (n === 0) throw badRequest('DIVISION_FULL', `Every division of ${classText(cls)} is full. Raise a capacity in Classes and divisions.`);
  const left = plan.leftOut.length;
  return changed(`${n} ${n === 1 ? 'student' : 'students'} placed in the least-full divisions${left > 0 ? `. ${left} could not be placed because every division is full.` : ''}`, n);
});

route('POST', '/schools/:id/years/:yearId/placement/move', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const sc = scopeOf(c, s, ctx.params.yearId);
  const body = validate(moveStudentSchema, ctx.body);
  const { en, st, cls } = enrolmentFor(sc, body.enrolmentId);
  requirePlace(sc, cls);
  if (!isCounted(en)) throw badRequest('NOT_ACTIVE', `${studentName(st)} is not an active student, so cannot be moved.`);
  const { division: to } = findDivision(c, s, body.divisionId);
  if (to.yearId !== sc.y.id || to.classId !== en.classId) throw badRequest('OTHER_CLASS', `A student can move only to a division of ${classText(cls)}.`);
  if (en.divisionId === to.id) throw badRequest('SAME_DIVISION', `${studentName(st)} is already in this division.`);
  const label = infosOfClass(c.db, sc.y.id, cls.id).find((i) => i.division.id === to.id)?.label ?? to.name;
  if (seatsLeft(c.db, to) <= 0) throw fullError(label, to.capacity);
  const hasHistory = !!en.divisionId;
  const reason = (body.reason ?? '').trim();
  if (hasHistory && reason.length < BULK_REASON_MIN) throw fieldError('reason', `Say why, in at least ${BULK_REASON_MIN} characters`, 'REASON_REQUIRED');
  const from = en.divisionId;
  moveEnrolment(c.db, en, to.id, asOfDate(sc.y, c.today), { ...(body.pin !== undefined ? { pin: body.pin } : {}), ...(hasHistory ? { reason } : {}) });
  recount(c.db, s.id);
  logEvent('student_moved', `${studentName(st)} to ${label}${reason ? `: ${reason}` : ''} at ${s.name} by ${c.person.name}`, c.person.id);
  return changed(from ? `${studentName(st)} moved to ${label}` : `${studentName(st)} placed in ${label}`, 1);
});

route('POST', '/schools/:id/years/:yearId/placement/bulk-move', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const sc = scopeOf(c, s, ctx.params.yearId);
  const body = validate(bulkMoveSchema, ctx.body);
  const { division: from, cls } = findDivision(c, s, body.fromDivisionId);
  if (from.yearId !== sc.y.id) throw notFound('This division was not found.');
  requirePlace(sc, cls);
  const { division: to } = findDivision(c, s, body.divisionId);
  if (to.yearId !== sc.y.id || to.classId !== from.classId) throw badRequest('OTHER_CLASS', `Students can move only to a division of ${classText(cls)}.`);
  if (to.id === from.id) throw fieldError('divisionId', 'Choose a different division', 'SAME_DIVISION');
  if (body.effective < sc.y.start || body.effective > sc.y.end) throw fieldError('effective', `The date must be inside ${sc.y.name} (${formatDate(sc.y.start)} to ${formatDate(sc.y.end)})`, 'DATE_OUTSIDE_YEAR');
  if (body.effective > c.today) throw fieldError('effective', 'The date cannot be later than today', 'DATE_IN_FUTURE');
  const rows = body.enrolmentIds.map((id) => {
    const en = c.db.enrolments.find((e) => e.id === id && e.divisionId === from.id && isCounted(e));
    const st = en && c.db.students.find((x) => x.id === en.studentId);
    if (!en || !st) throw badRequest('NOT_IN_DIVISION', 'One of the students is no longer in this division. Reload and choose again.');
    return { en, st };
  });
  const infos = infosOfClass(c.db, sc.y.id, cls.id);
  const toLabel = infos.find((i) => i.division.id === to.id)?.label ?? to.name;
  const seats = seatsLeft(c.db, to);
  if (seats <= 0) throw fullError(toLabel, to.capacity);
  if (rows.length > seats) throw badRequest('DIVISION_FULL', `${toLabel} has only ${seats} ${seats === 1 ? 'seat' : 'seats'} left (capacity ${to.capacity}). Choose fewer students.`);
  for (const { en, st } of rows) {
    const last = en.divisions[en.divisions.length - 1];
    if (last && body.effective < last.from) throw fieldError('effective', `${studentName(st)} joined their division on ${formatDate(last.from)}. Choose a later date.`, 'DATE_BEFORE_JOIN');
  }
  for (const { en } of rows) moveEnrolment(c.db, en, to.id, body.effective, { reason: body.reason.trim() });
  recount(c.db, s.id);
  const fromLabel = infos.find((i) => i.division.id === from.id)?.label ?? from.name;
  logEvent('students_bulk_moved', `${rows.length} students from ${fromLabel} to ${toLabel} from ${body.effective}: ${body.reason.trim()} at ${s.name} by ${c.person.name}`, c.person.id);
  return changed(`${rows.length} ${rows.length === 1 ? 'student' : 'students'} moved from ${fromLabel} to ${toLabel} from ${formatDate(body.effective)}`, rows.length);
});

route('POST', '/schools/:id/years/:yearId/placement/pin', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const sc = scopeOf(c, s, ctx.params.yearId);
  const body = validate(pinSchema, ctx.body);
  const { en, st, cls } = enrolmentFor(sc, body.enrolmentId);
  requirePlace(sc, cls);
  if (!en.divisionId) throw badRequest('NOT_PLACED', `${studentName(st)} is not in a division yet.`);
  if (body.pinned) en.pinned = true;
  else delete en.pinned;
  return changed(body.pinned ? `${studentName(st)} stays in this division when students are balanced` : `${studentName(st)} can be moved when students are balanced`, 1);
});

/* ---------- balance ---------- */

function balanceFor(sc: Scope, classId: string | undefined) {
  const { c, y } = sc;
  const cls = findClass(sc, classId);
  requirePlace(sc, cls);
  const infos = infosOfClass(c.db, y.id, cls.id);
  const name = classText(cls);
  if (infos.length < 2) throw badRequest('ONE_DIVISION', `${name} has only one division.`);
  // BR-13-04: all divisions of the class must be unlocked
  if (infos.some((i) => isLocked(c.db, i.division.id))) throw badRequest('UNLOCK_FIRST', `Unlock every division in ${name} before balancing`);
  const students: PlanStudent[] = [];
  const byEnrolment = new Map<string, { en: EnrolmentRecord; st: StudentRecord }>();
  for (const i of infos) {
    for (const r of rosterOf(c.db, i.division.id)) {
      students.push({ id: r.en.id, gender: r.st.gender, divisionId: i.division.id, pinned: !!r.en.pinned });
      byEnrolment.set(r.en.id, r);
    }
  }
  if (students.length === 0) throw badRequest('NOTHING_TO_BALANCE', 'No student is placed in this class yet.');
  const plan = planBalance(
    infos.map((i) => ({ id: i.division.id, capacity: i.division.capacity })),
    students,
  );
  return { cls, name, infos, plan, byEnrolment, pinned: students.filter((x) => x.pinned).length };
}

route('POST', '/schools/:id/years/:yearId/placement/balance/preview', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const sc = scopeOf(c, s, ctx.params.yearId);
  const body = validate(balanceSchema, ctx.body);
  const { cls, name, infos, plan, byEnrolment, pinned } = balanceFor(sc, body.classId);
  const label = (id: string | null) => infos.find((i) => i.division.id === id)?.label ?? '';
  const divisions: BalanceDivisionDto[] = infos.map((i) => ({ id: i.division.id, label: i.label, capacity: i.division.capacity, before: plan.before[i.division.id]!, after: plan.after[i.division.id]! }));
  const dto: BalancePreviewDto = {
    classId: cls.id,
    className: name,
    basis: 'gender',
    divisions,
    moves: plan.moves.map((m) => ({ enrolmentId: m.id, name: studentName(byEnrolment.get(m.id)!.st), from: label(m.from), to: label(m.to) })),
    pinned,
    note:
      plan.moves.length === 0
        ? 'The divisions are already balanced.'
        : 'Balanced by the number of students and the share of boys and girls. There are no results of a last year to balance by yet. Students pinned to a division stay where they are.',
  };
  return dto;
});

route('POST', '/schools/:id/years/:yearId/placement/balance', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const sc = scopeOf(c, s, ctx.params.yearId);
  const body = validate(balanceSchema, ctx.body);
  const { name, plan, infos, byEnrolment } = balanceFor(sc, body.classId);
  if (plan.moves.length === 0) throw badRequest('ALREADY_BALANCED', 'The divisions are already balanced.');
  const day = asOfDate(sc.y, c.today);
  for (const m of plan.moves) {
    const r = byEnrolment.get(m.id);
    if (r) moveEnrolment(c.db, r.en, m.to, day, { reason: 'Divisions balanced' });
  }
  // students who moved have no roll number until the rule is applied again; the lists must be checked again
  for (const i of infos) {
    const rec = rollRecord(c.db, i.division.id);
    delete rec.confirmedBy;
    delete rec.confirmedAt;
  }
  recount(c.db, sc.s.id);
  logEvent('divisions_balanced', `${plan.moves.length} students of ${name} moved at ${sc.s.name} by ${c.person.name}`, c.person.id);
  return changed(`${plan.moves.length} ${plan.moves.length === 1 ? 'student' : 'students'} moved. Apply the roll number rule to renumber the lists.`, plan.moves.length);
});

/* ---------- roll numbers and locks ---------- */

route('POST', '/schools/:id/years/:yearId/placement/roll', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const sc = scopeOf(c, s, ctx.params.yearId);
  const body = validate(applyRollSchema, ctx.body);
  const cls = findClass(sc, body.classId);
  requirePlace(sc, cls);
  const infos = infosOfClass(c.db, sc.y.id, cls.id);
  const open = infos.filter((i) => !isLocked(c.db, i.division.id));
  if (infos.length > 0 && open.length === 0) throw badRequest('ALL_LOCKED', 'All divisions are locked. Unlock one to renumber.');
  const withStudents = open.filter((i) => placedIn(c.db, i.division.id).length > 0);
  if (withStudents.length === 0) throw badRequest('NOTHING_TO_NUMBER', 'No student is placed in this class yet.');
  if (body.makeDefault && !sc.a.placeAll) throw forbidden('NOT_ALLOWED', 'Only the Principal or the Administrative Officer can change the rule of the school.');
  const rule = body.rule ?? ruleOf(c.db, s.id);
  let students = 0;
  for (const i of withStudents) {
    students += renumber(c.db, i.division, rule);
    notifyRollReady(c.db, i.division, i.label);
  }
  if (body.makeDefault) {
    const rec = c.db.rollSettings.find((r) => r.schoolId === s.id);
    if (rec) rec.rule = rule;
    else c.db.rollSettings.push({ schoolId: s.id, rule });
  }
  const skipped = infos.length - open.length;
  logEvent('roll_numbers_applied', `${classText(cls)}: ${withStudents.length} divisions, rule ${rule}, at ${s.name} by ${c.person.name}`, c.person.id);
  const dto: RollApplyResultDto = {
    message: `Roll numbers given to ${students} ${students === 1 ? 'student' : 'students'} in ${withStudents.length} ${withStudents.length === 1 ? 'division' : 'divisions'}${skipped > 0 ? `. ${skipped} locked ${skipped === 1 ? 'division was left as it is' : 'divisions were left as they are'}` : ''}`,
    count: students,
    divisions: withStudents.length,
    skippedLocked: skipped,
  };
  return dto;
});

function divisionInYear(sc: Scope, divisionId: string | undefined) {
  const found = findDivision(sc.c, sc.s, divisionId);
  if (found.division.yearId !== sc.y.id) throw notFound('This division was not found.');
  return { ...found, label: infosOfClass(sc.c.db, sc.y.id, found.cls.id).find((i) => i.division.id === found.division.id)?.label ?? found.division.name };
}

route('POST', '/schools/:id/years/:yearId/placement/divisions/:divisionId/lock', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const sc = scopeOf(c, s, ctx.params.yearId);
  const { division, cls, label } = divisionInYear(sc, ctx.params.divisionId);
  requirePlace(sc, cls);
  const rec = rollRecord(c.db, division.id);
  if (rec.locked) throw badRequest('ALREADY_LOCKED', `${label} is already locked.`);
  const roster = rosterOf(c.db, division.id);
  if (roster.length === 0) throw badRequest('ROLLS_MISSING', 'No student is placed in this division yet.');
  if (!rollsApplied(roster)) throw badRequest('ROLLS_MISSING', 'Apply roll numbers before locking.');
  rec.locked = true;
  rec.lockedBy = c.person.name;
  rec.lockedAt = ctx.now;
  delete rec.unlockReason;
  logEvent('division_locked', `${label} roll numbers locked at ${s.name} by ${c.person.name}`, c.person.id);
  return changed(`Roll numbers of ${label} are locked`, roster.length);
});

route('POST', '/schools/:id/years/:yearId/placement/divisions/:divisionId/unlock', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const sc = scopeOf(c, s, ctx.params.yearId);
  const { division, cls, label } = divisionInYear(sc, ctx.params.divisionId);
  requirePlace(sc, cls);
  const body = validate(unlockSchema, ctx.body);
  const rec = rollRecord(c.db, division.id);
  if (!rec.locked) throw badRequest('NOT_LOCKED', `${label} is not locked.`);
  rec.locked = false;
  rec.unlockReason = body.reason;
  delete rec.lockedBy;
  delete rec.lockedAt;
  delete rec.confirmedBy;
  delete rec.confirmedAt;
  logEvent('division_unlocked', `${label} unlocked at ${s.name} by ${c.person.name}: ${body.reason}`, c.person.id);
  return changed(`${label} is unlocked. Its roll numbers can change again.`, 1);
});

/* ---------- My class (screen 13) ---------- */

function myStudent(db: MockDb, st: StudentRecord, roll: number | undefined, status: MyStudentDto['status']): MyStudentDto {
  const guardians = db.guardians.filter((g) => g.familyId === st.familyId).map((g) => ({ name: g.name, relation: g.relation, mobile: maskMobile(g.mobile) }));
  const alerts = [st.medicalAlert, st.cwsn ? `Special needs: ${st.cwsn}` : undefined].filter(Boolean);
  return { studentId: st.id, roll: roll ?? null, name: studentName(st), dob: st.dob, guardians, alert: alerts.length > 0 ? alerts.join('. ') : null, status };
}

route('GET', '/schools/:id/my-class', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = studentAccess(c, s);
  const y = currentYearOf(c.db, s.id);
  const infos = y ? divisionsOf(c.db, y.id).filter((i) => a.ownDivisionIds.includes(i.division.id)) : [];
  const divisions: MyDivisionDto[] = infos.map((i) => {
    const card = cardOf(c.db, i);
    const roster = rosterOf(c.db, i.division.id);
    const confirmReason = !card.rollsApplied ? 'Roll numbers are not applied yet.' : (schoolLock(c, s)?.message ?? null);
    return {
      id: i.division.id,
      label: i.label,
      strength: card.strength,
      locked: card.locked,
      rollsApplied: card.rollsApplied,
      confirmedBy: card.confirmedBy,
      confirmedAt: card.confirmedAt,
      problem: card.problem,
      canConfirm: confirmReason === null,
      confirmReason,
      students: roster.map((r) => myStudent(c.db, r.st, r.en.roll, r.en.status)),
    };
  });
  const dto: MyClassDto = { schoolId: s.id, schoolName: s.name, yearName: y?.name ?? null, isClassTeacher: divisions.length > 0, divisions };
  return dto;
});

/** The class teacher of this division, in the Current year, with the school open. */
function ownDivision(c: Caller, s: SchoolRecord, divisionId: string | undefined) {
  const a = studentAccess(c, s);
  const y = currentYearOf(c.db, s.id);
  const { division, cls } = findDivision(c, s, divisionId);
  if (!y || division.yearId !== y.id) throw notFound('This division was not found.');
  if (!a.ownDivisionIds.includes(division.id)) throw forbidden('NOT_CLASS_TEACHER', 'Only the class teacher of this division can do this.');
  const lock = schoolLock(c, s);
  if (lock) throw forbidden(lock.code, lock.message);
  const label = divisionsOf(c.db, y.id).find((i) => i.division.id === division.id)?.label ?? `${classText(cls)}-${division.name}`;
  return { division, label, rec: rollRecord(c.db, division.id) };
}

route('POST', '/schools/:id/my-class/divisions/:divisionId/confirm', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { division, label, rec } = ownDivision(c, s, ctx.params.divisionId);
  const roster = rosterOf(c.db, division.id);
  if (!rollsApplied(roster)) throw badRequest('ROLLS_MISSING', 'Roll numbers are not applied yet. Ask the Coordinator or the office.');
  rec.confirmedBy = c.person.name;
  rec.confirmedAt = ctx.now;
  delete rec.problem;
  logEvent('roll_list_confirmed', `${label} roll list confirmed at ${s.name} by ${c.person.name}`, c.person.id);
  return changed(`Confirmed by ${c.person.name}`, roster.length);
});

route('POST', '/schools/:id/my-class/divisions/:divisionId/report', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { label, rec } = ownDivision(c, s, ctx.params.divisionId);
  const body = validate(reportProblemSchema, ctx.body);
  rec.problem = { note: body.note, by: c.person.name, at: ctx.now };
  delete rec.confirmedBy;
  delete rec.confirmedAt;
  // the note goes to the Coordinator; the division is not locked by this
  logEvent('roll_list_problem', `${label} at ${s.name}, reported by ${c.person.name}: ${body.note}`, c.person.id);
  return changed('Your note was sent to the Coordinator.', 1);
});
