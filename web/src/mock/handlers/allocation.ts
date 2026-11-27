import type {
  AllocationDto,
  AllocDivisionDto,
  AllocHistoryDto,
  AllocSubjectDto,
  AllocTeacherDto,
  ClassTeacherInput,
  FillAllocationDto,
  SeatDto,
  SplitInput,
  SubjectNeedDto,
  SubjectsOfTeacherInput,
  SubjectTeacherInput,
  TeacherLoadDto,
  TeacherRefDto,
  TeachersNeededDto,
  TeachersOfSubjectInput,
} from '@/api/dto/timetable';
import { VIEW_ONLY_BANNER } from '@/domain/access';
import { scopeCovers, type ClassKey, type LeaderScope } from '@/domain/school';
import { CHANGE_REASON_MIN } from '@/domain/timetable';
import { classTeacherSchema, fillAllocationSchema, splitSchema, subjectsOfTeacherSchema, subjectTeacherSchema, teachersOfSubjectSchema } from '@/lib/validationTimetable';
import { formatDate } from '@/lib/format';
import type { AcademicYearRecord, AllocPart, MockDb, SchoolRecord, StaffRecord } from '../db';
import { badRequest, HttpError } from '../http';
import { route } from '../server';
import { longLeaveUntil } from '../substitutionCore';
import { istDate } from './schools';
import { logEvent } from '../services';
import {
  allocationAt,
  asOfDate,
  classText,
  divisionsOf,
  keepsNoHistory,
  limitOf,
  loadOf,
  partsOf,
  personName,
  fillAllocation,
  refreshDraftTeachers,
  requirementsOf,
  rulesOf,
  setClassTeacher,
  setSubjectTeacher,
  splitSubject,
  subjectKey,
  teachersOf,
  type AllocState,
  type DivInfo,
  type RowChange,
} from '../timetableService';
import { findDivision } from './academicClasses';
import { findYear, isEditableYear, NO_EDIT, requireChange, requireOpenYear, schoolLock, yearRef } from './academicYears';
import { validate } from './auth';
import { caller, fieldError, findSchool, type Caller } from './schools';

/**
 * Flow 7, part 1: teacher allocation. Who is the class teacher of each division and who teaches each subject (or each
 * part of it) in each division, with history. Contract: docs/flows/7-allocation-bell-timetable/0-requirements.md section 14.
 * The helpers at the top are shared with the bell schedule and timetable handlers.
 */

/* ---------- who may do what ---------- */

export interface TtAcc {
  /** Principal and Trustee: every class. */
  all: boolean;
  /** A leader changes only the classes of the scope. */
  scope: LeaderScope | null;
  /** Bell schedules and rules: Principal, Trustee and leaders of the whole school. */
  bell: boolean;
  /** Back-date a change to before today. */
  backdate: boolean;
}

const VIEW: TtAcc = { all: false, scope: null, bell: false, backdate: false };

export function ttAccess(c: Caller, s: SchoolRecord): TtAcc {
  if (c.kind === 'trust') return c.caps.editSetup ? { all: true, scope: null, bell: true, backdate: true } : VIEW;
  const key = c.assignment.roleKey;
  if (key === 'principal') return { all: true, scope: null, bell: true, backdate: true };
  if (key === 'vice_principal' || key === 'section_head' || key === 'coordinator') {
    const lead = c.db.leaders.find((l) => l.schoolId === s.id && l.personId === c.person.id && l.role === key && l.since <= c.today && (!l.until || l.until > c.today));
    return lead ? { all: false, scope: lead.scope, bell: lead.scope.kind === 'whole', backdate: false } : VIEW;
  }
  return VIEW;
}

export const canClass = (a: TtAcc, key: ClassKey): boolean => a.all || (!!a.scope && scopeCovers(a.scope, key));
export const canAnyClass = (a: TtAcc): boolean => a.all || !!a.scope;

/** The line shown when this person cannot change what is on the screen, or null. */
export function ttReason(c: Caller, s: SchoolRecord, year: AcademicYearRecord, canChange: boolean): string | null {
  const lock = schoolLock(c, s);
  if (lock) return lock.message;
  if (!isEditableYear(year)) return `${year.name} is closed. Ask the Principal or the Trust to reopen it.`;
  if (canChange) return null;
  return c.kind === 'trust' ? VIEW_ONLY_BANNER : NO_EDIT;
}

/* ---------- lookups ---------- */

export function teacherRef(db: MockDb, staffId: string | null | undefined): TeacherRefDto | null {
  const s = staffId ? db.staff.find((x) => x.id === staffId) : undefined;
  return s ? { id: s.id, name: personName(db, s) } : null;
}

export function findTeacher(c: Caller, s: SchoolRecord, staffId: string | null | undefined, field = 'staffId'): StaffRecord {
  const t = c.db.staff.find((x) => x.id === staffId && x.schoolId === s.id);
  if (!t || !c.db.designations.find((d) => d.id === t.designationId)?.teaching) throw fieldError(field, 'Choose a teacher of this school');
  if (t.status !== 'active') throw fieldError(field, `${personName(c.db, t)} is ${t.status === 'notice' ? 'on notice' : 'no longer at the school'}. Choose another teacher.`, 'TEACHER_UNAVAILABLE');
  return t;
}

export const isRunning = (y: AcademicYearRecord, today: string): boolean => !keepsNoHistory(y, today, y.start);

/** How a change starts: simply saved in an Upcoming year, from a date in a running one. */
export function changeFor(c: Caller, a: TtAcc, y: AcademicYearRecord, input: { effective?: string; reason?: string }): RowChange {
  let effective = c.today;
  if (isRunning(y, c.today)) {
    effective = input.effective ?? c.today;
    if (effective < y.start || effective > y.end) throw fieldError('effective', `Must be inside ${y.name}`);
    if (effective < c.today && !a.backdate) throw fieldError('effective', 'Only the Principal or a Trustee can back-date a change', 'BACKDATE_NOT_ALLOWED');
  }
  const row: RowChange = { year: y, effective, by: c.person.name, now: c.ctx.now, today: c.today };
  if (input.reason?.trim()) row.reason = input.reason.trim();
  return row;
}

/** Throws when a replacement of a running year has no reason. */
function requireReason(replacing: boolean, running: boolean, reason: string | undefined): void {
  if (replacing && running && (reason ?? '').trim().length < CHANGE_REASON_MIN) throw fieldError('reason', `Say why, in at least ${CHANGE_REASON_MIN} characters`);
}

function context(c: Caller, ctxParams: Record<string, string | undefined>): { s: SchoolRecord; y: AcademicYearRecord; a: TtAcc } {
  const s = findSchool(c, ctxParams.id);
  return { s, y: findYear(c, s, ctxParams.yid), a: ttAccess(c, s) };
}

/** Throws unless this person may change this division in this open year. */
export function requireDivisionChange(c: Caller, s: SchoolRecord, y: AcademicYearRecord, a: TtAcc, info: DivInfo): void {
  requireChange(c, s, canClass(a, info.cls.key));
  requireOpenYear(y);
}

/* ---------- DTOs ---------- */

function seedOf(db: MockDb, rows: { staffId: string; from: string }[], year: AcademicYearRecord): { staff: TeacherRefDto | null; status: StaffRecord['status'] | null; since: string | null } {
  const row = rows[0];
  if (!row) return { staff: null, status: null, since: null };
  return { staff: teacherRef(db, row.staffId), status: db.staff.find((x) => x.id === row.staffId)?.status ?? null, since: row.from > year.start ? row.from : null };
}

function seat(db: MockDb, y: AcademicYearRecord, part: AllocPart, periods: number, now: { staffId: string; from: string }[], next: { staffId: string; from: string }[]): SeatDto {
  const cur = seedOf(db, now, y);
  const nx = next.slice().sort((p, q) => p.from.localeCompare(q.from))[0];
  const leaveUntil = cur.staff ? longLeaveUntil(db, y.schoolId, cur.staff.id, istDate(Date.now())) : null;
  return { part, periods, staff: cur.staff, staffStatus: cur.status, since: cur.since, leaveUntil, next: nx ? { staff: teacherRef(db, nx.staffId), from: nx.from } : null };
}

function subjectDto(db: MockDb, y: AcademicYearRecord, state: AllocState, info: DivInfo, req: ReturnType<typeof requirementsOf>[number]): AllocSubjectDto {
  const subject = db.subjects.find((x) => x.id === req.subjectId);
  const key = subjectKey(info.division.id, req.subjectId);
  const now = state.subject.get(key) ?? [];
  const later = state.future.get(key) ?? [];
  const parts = partsOf(state, info.division.id, req.subjectId);
  const seats = parts.map((p) =>
    seat(
      db,
      y,
      p.part,
      p.periods,
      now.filter((r) => r.part === p.part),
      later.filter((r) => r.part === p.part),
    ),
  );
  const group = req.electiveGroupId ? db.electiveGroups.find((g) => g.id === req.electiveGroupId) : undefined;
  return {
    subjectId: req.subjectId,
    name: subject?.name ?? req.subjectId,
    code: subject?.code ?? '',
    periods: req.periods,
    electiveGroup: group?.name ?? null,
    seats,
    split: parts.some((p) => p.part !== 'whole'),
    canSplit: req.periods >= 2 && !req.electiveGroupId,
  };
}

function divisionDto(c: Caller, y: AcademicYearRecord, state: AllocState, a: TtAcc, info: DivInfo, open: boolean): AllocDivisionDto {
  const db = c.db;
  const ct = state.classTeacher.get(info.division.id) ?? {};
  const later = state.futureClassTeacher.get(info.division.id) ?? [];
  const seatOf = (role: 'class' | 'co'): SeatDto => {
    const row = ct[role];
    return seat(db, y, 'whole', 0, row ? [row] : [], later.filter((r) => r.role === role));
  };
  const subjects = requirementsOf(db, info.division).map((r) => subjectDto(db, y, state, info, r));
  const missing = subjects.reduce((n, sub) => n + sub.seats.filter((x) => !x.staff).length, 0);
  return {
    id: info.division.id,
    label: info.label,
    classKey: info.cls.key,
    className: classText(info.cls),
    stream: info.streamName,
    pre: info.pre,
    classTeacher: seatOf('class'),
    coTeacher: seatOf('co'),
    subjects,
    missing,
    editable: open && canClass(a, info.cls.key),
  };
}

/**
 * The teachers the requirement needs. A teacher can teach several subjects, so a teacher's spare room is shared: the
 * subjects with the fewest marked teachers are served first and each teacher's room is used once. What nobody marked
 * can take is turned into teachers at the school's usual weekly limit.
 */
function needsDto(c: Caller, s: SchoolRecord, divisions: AllocDivisionDto[], teachers: AllocTeacherDto[]): TeachersNeededDto {
  const db = c.db;
  const usualLimit = rulesOf(db, s.id).rules.maxPerWeek;
  const byId = new Map<string, { periods: number; given: number }>();
  for (const d of divisions) {
    for (const sub of d.subjects) {
      const row = byId.get(sub.subjectId) ?? { periods: 0, given: 0 };
      for (const seat of sub.seats) {
        const p = seat.part === 'whole' ? sub.periods : seat.periods;
        row.periods += p;
        if (seat.staff) row.given += p;
      }
      byId.set(sub.subjectId, row);
    }
  }
  const free = new Map(teachers.map((t) => [t.id, Math.max(0, t.limit - t.load)]));
  const marked = (subjectId: string) => teachers.filter((t) => t.subjectIds.includes(subjectId));
  const order = [...byId.keys()].sort((p, q) => marked(p).length - marked(q).length || (byId.get(q)?.periods ?? 0) - (byId.get(p)?.periods ?? 0));
  const rows = new Map<string, SubjectNeedDto>();
  for (const subjectId of order) {
    const sum = byId.get(subjectId) ?? { periods: 0, given: 0 };
    const subject = db.subjects.find((x) => x.id === subjectId);
    const mine = marked(subjectId).sort((p, q) => (free.get(q.id) ?? 0) - (free.get(p.id) ?? 0));
    const open = sum.periods - sum.given;
    let need = open;
    for (const t of mine) {
      const take = Math.min(free.get(t.id) ?? 0, need);
      free.set(t.id, (free.get(t.id) ?? 0) - take);
      need -= take;
    }
    const couldTeach = need > 0 ? teachers.filter((t) => !t.subjectIds.includes(subjectId) && (free.get(t.id) ?? 0) > 0).sort((p, q) => (free.get(q.id) ?? 0) - (free.get(p.id) ?? 0)).slice(0, 5).map((t) => ({ id: t.id, name: t.name, free: free.get(t.id) ?? 0 })) : [];
    rows.set(subjectId, { subjectId, name: subject?.name ?? subjectId, code: subject?.code ?? '', periods: sum.periods, given: sum.given, open, marked: mine.length, covered: open - need, short: need, hire: Math.ceil(need / usualLimit), couldTeach });
  }
  const list = [...rows.values()].sort((p, q) => p.name.localeCompare(q.name));
  const periods = list.reduce((n, r) => n + r.periods, 0);
  const capacity = teachers.reduce((n, t) => n + t.limit, 0);
  const needed = Math.ceil(periods / usualLimit);
  const more = Math.max(0, Math.ceil((periods - capacity) / usualLimit));
  return { rows: list, periods, open: list.reduce((n, r) => n + r.open, 0), teachers: teachers.length, capacity, usualLimit, needed, more };
}

export function allocationDto(c: Caller, s: SchoolRecord, y: AcademicYearRecord, a: TtAcc): AllocationDto {
  const db = c.db;
  const date = asOfDate(y, c.today);
  const state = allocationAt(db, y.id, date);
  const open = !schoolLock(c, s) && isEditableYear(y);
  const infos = divisionsOf(db, y.id);
  const divisions = infos.map((i) => divisionDto(c, y, state, a, i, open));
  const required = divisions.reduce((n, d) => n + d.subjects.reduce((m, sub) => m + sub.seats.length, 0), 0);
  const labelOf = new Map(infos.map((i) => [i.division.id, i.label]));
  const teachers: AllocTeacherDto[] = teachersOf(db, s.id)
    .map((t) => {
      const dsg = db.designations.find((d) => d.id === t.designationId);
      const taught = new Set<string>();
      for (const [key, rows] of state.subject) if (rows.some((r) => r.staffId === t.id)) taught.add(key.split('|')[0] ?? '');
      const classTeacherOf = [...state.classTeacher.entries()].filter(([, v]) => v.class?.staffId === t.id).map(([id]) => labelOf.get(id) ?? '');
      return {
        id: t.id,
        name: personName(db, t),
        designation: dsg?.name ?? '',
        limit: limitOf(db, t),
        load: loadOf(state, t.id),
        subjectIds: [...(t.subjectIds ?? [])],
        classTeacherOf,
        divisions: taught.size,
      };
    })
    .sort((p, q) => p.name.localeCompare(q.name));
  const canChange = open && canAnyClass(a);
  return {
    schoolId: s.id,
    schoolName: s.name,
    year: yearRef(y),
    asOf: date,
    changeStarts: isRunning(y, c.today) ? c.today : null,
    divisions,
    teachers,
    needs: needsDto(c, s, divisions, teachers),
    required,
    missing: divisions.reduce((n, d) => n + d.missing, 0),
    can: { change: canChange, backdate: canChange && a.backdate && isRunning(y, c.today), mark: a.all && !schoolLock(c, s) },
    readOnlyReason: ttReason(c, s, y, canAnyClass(a)),
  };
}

/* ---------- reads ---------- */

route('GET', '/schools/:id/years/:yid/allocation', (ctx) => {
  const c = caller(ctx);
  const { s, y, a } = context(c, ctx.params);
  return allocationDto(c, s, y, a);
});

route('GET', '/schools/:id/years/:yid/allocation/history', (ctx) => {
  const c = caller(ctx);
  const { y } = context(c, ctx.params);
  const divisionId = ctx.query.divisionId;
  const infos = new Map(divisionsOf(c.db, y.id).map((i) => [i.division.id, i]));
  const rows: AllocHistoryDto['rows'] = [];
  const subjectName = (id: string) => c.db.subjects.find((x) => x.id === id)?.name ?? id;
  for (const r of c.db.subjectAllocations) {
    if (r.yearId !== y.id || (divisionId && r.divisionId !== divisionId)) continue;
    const staff = teacherRef(c.db, r.staffId);
    const info = infos.get(r.divisionId);
    if (!staff || !info) continue;
    const what = r.part === 'whole' ? subjectName(r.subjectId) : `${r.part === 'theory' ? 'Theory' : 'Practical'} of ${subjectName(r.subjectId)}`;
    rows.push({ id: r.id, kind: 'subject', division: info.label, what, staff, from: r.from, to: r.to ?? null, by: r.by, reason: r.reason ?? null, at: r.at });
  }
  for (const r of c.db.classTeachers) {
    if (r.yearId !== y.id || (divisionId && r.divisionId !== divisionId)) continue;
    const staff = teacherRef(c.db, r.staffId);
    const info = infos.get(r.divisionId);
    if (!staff || !info) continue;
    rows.push({ id: r.id, kind: 'class_teacher', division: info.label, what: r.role === 'class' ? 'Class teacher' : 'Co-class teacher', staff, from: r.from, to: r.to ?? null, by: r.by, reason: r.reason ?? null, at: r.at });
  }
  rows.sort((p, q) => q.from.localeCompare(p.from) || q.at - p.at);
  const dto: AllocHistoryDto = { rows };
  return dto;
});

route('GET', '/schools/:id/years/:yid/allocation/teachers/:tid', (ctx) => {
  const c = caller(ctx);
  const { s, y } = context(c, ctx.params);
  const staff = c.db.staff.find((x) => x.id === ctx.params.tid && x.schoolId === s.id);
  if (!staff) throw new HttpError(404, 'NOT_FOUND', 'This teacher was not found.');
  const state = allocationAt(c.db, y.id, asOfDate(y, c.today));
  const infos = new Map(divisionsOf(c.db, y.id).map((i) => [i.division.id, i]));
  const rows: TeacherLoadDto['rows'] = [];
  for (const [key, list] of state.subject) {
    for (const r of list) {
      if (r.staffId !== staff.id) continue;
      const info = infos.get(r.divisionId);
      if (!info) continue;
      const name = c.db.subjects.find((x) => x.id === r.subjectId)?.name ?? r.subjectId;
      rows.push({
        divisionId: r.divisionId,
        division: info.label,
        what: r.part === 'whole' ? name : `${r.part === 'theory' ? 'Theory' : 'Practical'} of ${name}`,
        periods: r.part === 'whole' ? (state.periods.get(key) ?? 0) : r.periods,
      });
    }
  }
  rows.sort((p, q) => p.division.localeCompare(q.division, undefined, { numeric: true }));
  const classTeacherOf = [...state.classTeacher.entries()].filter(([, v]) => v.class?.staffId === staff.id || v.co?.staffId === staff.id).map(([id]) => infos.get(id)?.label ?? '');
  const dto: TeacherLoadDto = { staff: { id: staff.id, name: personName(c.db, staff) }, limit: limitOf(c.db, staff), load: loadOf(state, staff.id), rows, classTeacherOf };
  return dto;
});

/* ---------- changes ---------- */

/** The current rows of one part of a subject in a division, for the replacement check. */
const currentRows = (db: MockDb, yearId: string, divisionId: string, subjectId: string, date: string, part?: AllocPart) =>
  db.subjectAllocations.filter((r) => r.yearId === yearId && r.divisionId === divisionId && r.subjectId === subjectId && (!part || r.part === part) && r.from <= date && (!r.to || r.to >= date));

function checkLimit(c: Caller, y: AcademicYearRecord, teacher: StaffRecord, adding: number, replacing: number): void {
  const state = allocationAt(c.db, y.id, asOfDate(y, c.today));
  const load = loadOf(state, teacher.id) - replacing;
  const limit = limitOf(c.db, teacher);
  if (load + adding > limit) {
    throw badRequest('TEACHER_LIMIT', `${personName(c.db, teacher)} already has ${load} periods a week and the limit is ${limit}. Choose another teacher or raise the limit in Timetable rules.`, {
      staffId: `Over the weekly limit of ${limit} periods`,
    });
  }
}

route('PUT', '/schools/:id/years/:yid/allocation/divisions/:did/subjects/:sid', (ctx) => {
  const c = caller(ctx);
  const { s, y, a } = context(c, ctx.params);
  const { division } = findDivision(c, s, ctx.params.did);
  const info = divisionsOf(c.db, y.id).find((i) => i.division.id === division.id);
  if (!info || division.yearId !== y.id) throw new HttpError(404, 'NOT_FOUND', 'This division was not found in this year.');
  requireDivisionChange(c, s, y, a, info);
  const data = validate(subjectTeacherSchema, ctx.body) as SubjectTeacherInput;
  const req = requirementsOf(c.db, division).find((r) => r.subjectId === ctx.params.sid);
  if (!req) throw new HttpError(404, 'NOT_FOUND', 'This class does not teach this subject.');
  const state = allocationAt(c.db, y.id, asOfDate(y, c.today));
  const parts = partsOf(state, division.id, req.subjectId);
  const target = parts.find((p) => p.part === data.part);
  if (!target) throw fieldError('part', parts.length > 1 ? 'This subject is split into theory and practical' : 'This subject is not split');
  const change = changeFor(c, a, y, data);
  const date = asOfDate(y, c.today);
  const running = isRunning(y, c.today);
  const old = currentRows(c.db, y.id, division.id, req.subjectId, date, data.part)[0];
  const teacher = data.staffId ? findTeacher(c, s, data.staffId) : null;
  if (teacher && old?.staffId === teacher.id && !running) return allocationDto(c, s, y, a);
  requireReason(!!old && old.staffId !== data.staffId, running, data.reason);
  if (teacher) checkLimit(c, y, teacher, target.periods, old?.staffId === teacher.id ? target.periods : 0);
  setSubjectTeacher(c.db, change, y.id, division.id, req.subjectId, data.part, data.staffId, data.part === 'whole' ? 0 : target.periods);
  refreshDraftTeachers(c.db, y, division.id, change.effective, c.today);
  const name = c.db.subjects.find((x) => x.id === req.subjectId)?.name ?? '';
  logEvent('allocation_changed', `${name} of ${info.label} at ${s.name}: ${teacher ? personName(c.db, teacher) : 'no teacher'}${running ? ` from ${formatDate(change.effective)}` : ''}, by ${c.person.name}`, c.person.id);
  return allocationDto(c, s, y, a);
});

route('PUT', '/schools/:id/years/:yid/allocation/divisions/:did/subjects/:sid/split', (ctx) => {
  const c = caller(ctx);
  const { s, y, a } = context(c, ctx.params);
  const { division } = findDivision(c, s, ctx.params.did);
  const info = divisionsOf(c.db, y.id).find((i) => i.division.id === division.id);
  if (!info) throw new HttpError(404, 'NOT_FOUND', 'This division was not found in this year.');
  requireDivisionChange(c, s, y, a, info);
  const data = validate(splitSchema, ctx.body) as SplitInput;
  const req = requirementsOf(c.db, division).find((r) => r.subjectId === ctx.params.sid);
  if (!req) throw new HttpError(404, 'NOT_FOUND', 'This class does not teach this subject.');
  if (req.electiveGroupId) throw badRequest('SPLIT_NOT_ALLOWED', 'An elective subject cannot be split into theory and practical.');
  if (data.parts) {
    const theory = data.parts.find((p) => p.part === 'theory');
    const practical = data.parts.find((p) => p.part === 'practical');
    if (!theory || !practical || data.parts.length !== 2) throw fieldError('parts', 'Give both theory and practical a teacher and periods');
    if (theory.periods + practical.periods !== req.periods) throw fieldError('parts', `Theory and practical must add up to ${req.periods} periods a week`, 'SPLIT_TOTAL');
    for (const p of data.parts) findTeacher(c, s, p.staffId, 'parts');
  }
  const date = asOfDate(y, c.today);
  const running = isRunning(y, c.today);
  const change = changeFor(c, a, y, data);
  requireReason(currentRows(c.db, y.id, division.id, req.subjectId, date).length > 0, running, data.reason);
  splitSubject(c.db, change, y.id, division.id, req.subjectId, data.parts);
  refreshDraftTeachers(c.db, y, division.id, change.effective, c.today);
  const name = c.db.subjects.find((x) => x.id === req.subjectId)?.name ?? '';
  logEvent('allocation_changed', `${name} of ${info.label} at ${s.name} ${data.parts ? 'split into theory and practical' : 'returned to one teacher'}, by ${c.person.name}`, c.person.id);
  return allocationDto(c, s, y, a);
});

route('PUT', '/schools/:id/years/:yid/allocation/divisions/:did/class-teacher', (ctx) => {
  const c = caller(ctx);
  const { s, y, a } = context(c, ctx.params);
  const { division } = findDivision(c, s, ctx.params.did);
  const info = divisionsOf(c.db, y.id).find((i) => i.division.id === division.id);
  if (!info) throw new HttpError(404, 'NOT_FOUND', 'This division was not found in this year.');
  requireDivisionChange(c, s, y, a, info);
  const data = validate(classTeacherSchema, ctx.body) as ClassTeacherInput;
  const date = asOfDate(y, c.today);
  const state = allocationAt(c.db, y.id, date);
  const teacher = data.staffId ? findTeacher(c, s, data.staffId) : null;
  if (teacher) {
    const mine = state.classTeacher.get(division.id) ?? {};
    const other = data.role === 'class' ? mine.co : mine.class;
    if (other?.staffId === teacher.id) throw fieldError('staffId', `${personName(c.db, teacher)} is already the ${data.role === 'class' ? 'co-class' : 'class'} teacher of ${info.label}`, 'SAME_PERSON');
    if (data.role === 'class') {
      for (const [divId, v] of state.classTeacher) {
        if (divId !== division.id && v.class?.staffId === teacher.id && !data.confirm) {
          const label = divisionsOf(c.db, y.id).find((i) => i.division.id === divId)?.label ?? 'another division';
          throw new HttpError(409, 'CONFIRM_CLASS_TEACHER', `${personName(c.db, teacher)} is already the class teacher of ${label}. Confirm to make them class teacher of ${info.label} as well.`, { details: { division: label } });
        }
      }
    }
  }
  const change = changeFor(c, a, y, data);
  const running = isRunning(y, c.today);
  const old = (state.classTeacher.get(division.id) ?? {})[data.role];
  requireReason(!!old && old.staffId !== data.staffId, running, data.reason);
  setClassTeacher(c.db, change, y.id, division.id, data.role, data.staffId);
  logEvent('class_teacher_changed', `${data.role === 'class' ? 'Class teacher' : 'Co-class teacher'} of ${info.label} at ${s.name}: ${teacher ? personName(c.db, teacher) : 'none'}, by ${c.person.name}`, c.person.id);
  return allocationDto(c, s, y, a);
});

/* ---------- who can teach what ---------- */

/** The subjects of a school that a teacher can be marked for: school subjects that are in use or active. */
function ownSubjects(db: MockDb, schoolId: string, ids: string[], field: string): string[] {
  const own = new Set(db.subjects.filter((x) => x.schoolId === schoolId && x.active).map((x) => x.id));
  const unique = [...new Set(ids)];
  if (unique.some((x) => !own.has(x))) throw fieldError(field, 'Choose subjects of this school');
  return unique;
}

/** Marking who can teach what belongs to the Principal and the Trust, because it changes the teacher's staff profile. */
function requireMarking(c: Caller, s: SchoolRecord): void {
  requireChange(c, s, ttAccess(c, s).all);
}

route('PUT', '/schools/:id/allocation/teachers/:tid/subjects', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  requireMarking(c, s);
  const data = validate(subjectsOfTeacherSchema, ctx.body) as SubjectsOfTeacherInput;
  const teacher = c.db.staff.find((x) => x.id === ctx.params.tid && x.schoolId === s.id);
  if (!teacher || !teachersOf(c.db, s.id).some((x) => x.id === teacher.id)) throw new HttpError(404, 'NOT_FOUND', 'This teacher was not found.');
  const ids = ownSubjects(c.db, s.id, data.subjectIds, 'subjectIds');
  if (ids.length === 0) delete teacher.subjectIds;
  else teacher.subjectIds = ids;
  logEvent('teacher_subjects_changed', `Subjects of ${personName(c.db, teacher)} at ${s.name} set to ${ids.length}, by ${c.person.name}`, c.person.id);
  return { subjectIds: ids };
});

route('PUT', '/schools/:id/allocation/subjects/:sid/teachers', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  requireMarking(c, s);
  const data = validate(teachersOfSubjectSchema, ctx.body) as TeachersOfSubjectInput;
  const subject = c.db.subjects.find((x) => x.id === ctx.params.sid && x.schoolId === s.id && x.active);
  if (!subject) throw new HttpError(404, 'NOT_FOUND', 'This subject was not found.');
  const teachers = teachersOf(c.db, s.id);
  const chosen = new Set(data.staffIds);
  if ([...chosen].some((id) => !teachers.some((t) => t.id === id))) throw fieldError('staffIds', 'Choose teachers of this school');
  for (const t of teachers) {
    const has = (t.subjectIds ?? []).includes(subject.id);
    if (chosen.has(t.id) && !has) t.subjectIds = [...(t.subjectIds ?? []), subject.id];
    if (!chosen.has(t.id) && has) {
      const rest = (t.subjectIds ?? []).filter((x) => x !== subject.id);
      if (rest.length === 0) delete t.subjectIds;
      else t.subjectIds = rest;
    }
  }
  logEvent('subject_teachers_changed', `${chosen.size} teachers marked for ${subject.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return { staffIds: [...chosen] };
});

/** Gives every empty seat of the chosen divisions to the teacher who can teach it and has the most room left. */
route('POST', '/schools/:id/years/:yid/allocation/fill', (ctx) => {
  const c = caller(ctx);
  const { s, y, a } = context(c, ctx.params);
  requireChange(c, s, canAnyClass(a));
  requireOpenYear(y);
  const data = validate(fillAllocationSchema, ctx.body) as { divisionIds: string[] };
  const infos = divisionsOf(c.db, y.id).filter((i) => data.divisionIds.includes(i.division.id));
  if (infos.length === 0) throw fieldError('divisionIds', 'Choose at least one class');
  const change = changeFor(c, a, y, {});
  const date = asOfDate(y, c.today);
  const mine = infos.filter((i) => canClass(a, i.cls.key));
  const out = fillAllocation(c.db, change, s, y, mine, date);
  for (const info of mine) refreshDraftTeachers(c.db, y, info.division.id, change.effective, c.today);
  const assigned = out.assigned;
  logEvent('allocation_filled', `${assigned} subjects given teachers at ${s.name}, by ${c.person.name}`, c.person.id);
  const dto: FillAllocationDto = out;
  return dto;
});
