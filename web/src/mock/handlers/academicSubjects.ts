import type {
  OverrideDto,
  OverrideInput,
  OverrideRowDto,
  PeriodColumnDto,
  PeriodRowDto,
  PeriodSection,
  PeriodsDto,
  PeriodsInput,
  RoomDto,
  RoomInput,
  RoomsDto,
  SubjectDto,
  SubjectInput,
  SubjectsDto,
} from '@/api/dto/academic';
import { YEAR_CLOSED_TEXT } from '@/domain/academic';
import { hasStreams, streamLabel, streamsOf, SUBJECT_CODE_TAKEN } from '@/domain/boardPack';
import { classIndex, isPrePrimary, type ClassKey } from '@/domain/school';
import { id } from '@/lib/ids';
import { overrideSchema, periodsSchema, roomSchema, subjectSchema } from '@/lib/validationAcademic';
import type { ClassRecord, MockDb, SchoolRecord, SubjectRecord } from '../db';
import { badRequest, forbidden, notFound } from '../http';
import { route } from '../server';
import { logEvent } from '../services';
import { validate } from './auth';
import { accessFor, findYear, inScope, isEditableYear, requireChange, requireOpenYear, schoolLock, viewReason, yearRef } from './academicYears';
import { className, divisionLabel, findDivision } from './academicClasses';
import { caller, fieldError, findSchool, type Caller } from './schools';

/**
 * Flow 6, part 3: the subject list, periods per week by class, a division's own periods, and rooms.
 * Contract: docs/flows/6-academic-year-classes-subjects/0-requirements.md section 14.
 * Subjects and rooms belong to the school, so a closed year does not stop them.
 */

/* ---------- subjects ---------- */

function subjectInUse(db: MockDb, sub: SubjectRecord): boolean {
  return (
    db.classSubjects.some((x) => x.subjectId === sub.id) ||
    db.electiveGroups.some((g) => g.subjectIds.includes(sub.id)) ||
    db.divisionOverrides.some((o) => o.subjectId === sub.id) ||
    db.staff.some((st) => st.schoolId === sub.schoolId && st.subjectIds?.includes(sub.id))
  );
}

export const subjectDto = (db: MockDb, sub: SubjectRecord): SubjectDto => ({
  id: sub.id,
  name: sub.name,
  nameGu: sub.nameGu ?? '',
  code: sub.code,
  boardCode: sub.boardCode,
  type: sub.type,
  active: sub.active,
  inUse: subjectInUse(db, sub),
});

const TYPE_ORDER = ['language', 'scholastic', 'co_scholastic'];
const sortSubjects = (list: SubjectRecord[]): SubjectRecord[] =>
  [...list].sort((p, q) => TYPE_ORDER.indexOf(p.type) - TYPE_ORDER.indexOf(q.type) || p.name.localeCompare(q.name));

function subjectsDto(c: Caller, s: SchoolRecord): SubjectsDto {
  const a = accessFor(c, s);
  return {
    schoolId: s.id,
    schoolName: s.name,
    subjects: sortSubjects(c.db.subjects.filter((x) => x.schoolId === s.id)).map((x) => subjectDto(c.db, x)),
    can: { edit: !schoolLock(c, s) && a.subjects },
    readOnlyReason: viewReason(c, s, a.subjects),
  };
}

route('GET', '/schools/:id/subjects', (ctx) => {
  const c = caller(ctx);
  return subjectsDto(c, findSchool(c, ctx.params.id));
});

function checkSubject(c: Caller, s: SchoolRecord, data: SubjectInput, selfId?: string): void {
  const others = c.db.subjects.filter((x) => x.schoolId === s.id && x.id !== selfId);
  if (others.some((x) => x.code === data.code.toUpperCase())) throw fieldError('code', SUBJECT_CODE_TAKEN, 'CODE_TAKEN');
  if (others.some((x) => x.name.toLowerCase() === data.name.trim().toLowerCase())) throw fieldError('name', 'A subject with this name exists', 'NAME_TAKEN');
}

route('POST', '/schools/:id/subjects', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  requireChange(c, s, accessFor(c, s).subjects);
  const data = validate(subjectSchema, ctx.body) as SubjectInput;
  checkSubject(c, s, data);
  const rec: SubjectRecord = { id: id('sub'), schoolId: s.id, name: data.name.trim(), code: data.code, boardCode: data.boardCode?.trim() ?? '', type: data.type, active: data.active ?? true };
  if (data.nameGu?.trim()) rec.nameGu = data.nameGu.trim();
  c.db.subjects.push(rec);
  logEvent('subject_added', `${rec.name} (${rec.code}) at ${s.name}, by ${c.person.name}`, c.person.id);
  return subjectsDto(c, s);
});

function findSubject(c: Caller, s: SchoolRecord, sid: string | undefined): SubjectRecord {
  const sub = c.db.subjects.find((x) => x.id === sid && x.schoolId === s.id);
  if (!sub) throw notFound('This subject was not found.');
  return sub;
}

route('PATCH', '/schools/:id/subjects/:sid', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  requireChange(c, s, accessFor(c, s).subjects);
  const sub = findSubject(c, s, ctx.params.sid);
  const data = validate(subjectSchema, ctx.body) as SubjectInput;
  checkSubject(c, s, data, sub.id);
  if (data.code !== sub.code && subjectInUse(c.db, sub)) throw fieldError('code', 'The code cannot change once the subject is used in a class', 'CODE_IN_USE');
  sub.name = data.name.trim();
  if (data.nameGu?.trim()) sub.nameGu = data.nameGu.trim();
  else delete sub.nameGu;
  sub.code = data.code;
  sub.boardCode = data.boardCode?.trim() ?? '';
  sub.type = data.type;
  sub.active = data.active ?? sub.active;
  logEvent('subject_changed', `${sub.name} (${sub.code}) at ${s.name}, by ${c.person.name}`, c.person.id);
  return subjectsDto(c, s);
});

route('DELETE', '/schools/:id/subjects/:sid', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  requireChange(c, s, accessFor(c, s).subjects);
  const sub = findSubject(c, s, ctx.params.sid);
  if (subjectInUse(c.db, sub)) throw badRequest('SUBJECT_IN_USE', `${sub.name} is used in classes. Mark it inactive instead.`);
  c.db.subjects.splice(c.db.subjects.indexOf(sub), 1);
  logEvent('subject_removed', `${sub.name} (${sub.code}) at ${s.name}, by ${c.person.name}`, c.person.id);
  return subjectsDto(c, s);
});

/* ---------- periods by class ---------- */

const sectionOf = (key: ClassKey): PeriodSection => {
  if (isPrePrimary(key)) return 'pre_primary';
  const i = classIndex(key);
  return i <= classIndex('5') ? 'primary' : i <= classIndex('10') ? 'middle_secondary' : 'senior_secondary';
};

/** The columns of the matrix: one per class, or one per stream with divisions for Classes 11 and 12. */
function columnsOf(c: Caller, s: SchoolRecord, yearId: string, editableYear: boolean): { cls: ClassRecord; col: PeriodColumnDto }[] {
  const a = accessFor(c, s);
  const open = !schoolLock(c, s) && editableYear;
  const classes = c.db.classes
    .filter((x) => x.yearId === yearId)
    .sort((p, q) => classIndex(p.key) - classIndex(q.key) || p.board.localeCompare(q.board));
  const out: { cls: ClassRecord; col: PeriodColumnDto }[] = [];
  for (const cls of classes) {
    const divs = c.db.divisions.filter((d) => d.classId === cls.id);
    const keys = hasStreams(cls.key) ? streamsOf(cls.board).map((x) => x.key).filter((k) => divs.some((d) => d.stream === k)) : [''];
    for (const stream of keys) {
      const total =
        c.db.classSubjects.filter((x) => x.classId === cls.id && x.stream === stream).reduce((n, x) => n + x.periods, 0) +
        c.db.electiveGroups.filter((g) => g.classId === cls.id && g.stream === stream).reduce((n, g) => n + g.periods, 0);
      out.push({
        cls,
        col: {
          key: `${cls.id}|${stream}`,
          classId: cls.id,
          stream,
          label: stream ? `${className(c.db, cls)} · ${streamLabel(cls.board, stream)}` : className(c.db, cls),
          section: sectionOf(cls.key),
          board: cls.board,
          total,
          divisions: divs
            .filter((d) => (d.stream ?? '') === stream)
            .map((d) => ({ id: d.id, label: divisionLabel(cls, d.name), hasOverride: c.db.divisionOverrides.some((o) => o.divisionId === d.id) })),
          editable: open && a.structure !== 'view' && inScope(a, cls.key),
        },
      });
    }
  }
  return out;
}

function periodsDto(c: Caller, s: SchoolRecord, yearId: string): PeriodsDto {
  const a = accessFor(c, s);
  const year = findYear(c, s, yearId);
  const columns = columnsOf(c, s, year.id, isEditableYear(year));
  const used = new Set(c.db.classSubjects.filter((x) => x.yearId === year.id).map((x) => x.subjectId));
  const rows: PeriodRowDto[] = sortSubjects(c.db.subjects.filter((x) => x.schoolId === s.id && (x.active || used.has(x.id)))).map((sub) => ({
    subject: subjectDto(c.db, sub),
    cells: Object.fromEntries(
      columns.map(({ col }) => {
        const rec = c.db.classSubjects.find((x) => x.classId === col.classId && x.stream === col.stream && x.subjectId === sub.id);
        return [col.key, rec ? { periods: rec.periods, boardCode: rec.boardCode ?? null, effectiveCode: rec.boardCode ?? sub.boardCode } : null];
      }),
    ),
  }));
  const edit = !schoolLock(c, s) && isEditableYear(year) && a.structure !== 'view';
  return {
    schoolId: s.id,
    schoolName: s.name,
    year: yearRef(year),
    columns: columns.map((x) => x.col),
    rows,
    bellPeriods: null,
    can: { edit, subjects: !schoolLock(c, s) && a.subjects },
    readOnlyReason: schoolLock(c, s)?.message ?? (!isEditableYear(year) ? YEAR_CLOSED_TEXT(year.name) : viewReason(c, s, a.structure !== 'view')),
  };
}

route('GET', '/schools/:id/years/:yid/periods', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  return periodsDto(c, s, ctx.params.yid ?? '');
});

route('PUT', '/schools/:id/years/:yid/periods', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c, s);
  requireChange(c, s, a.structure !== 'view');
  const year = findYear(c, s, ctx.params.yid);
  requireOpenYear(year);
  const data = validate(periodsSchema, ctx.body) as PeriodsInput;
  const valid = new Set(columnsOf(c, s, year.id, true).map((x) => x.col.key));
  const touched = new Set<string>();
  // Check everything first so a bad cell saves nothing.
  for (const cell of data.cells) {
    const cls = c.db.classes.find((x) => x.id === cell.classId && x.yearId === year.id);
    if (!cls || !valid.has(`${cell.classId}|${cell.stream}`)) throw notFound('A class in this request was not found.');
    if (!inScope(a, cls.key)) throw forbidden('OUT_OF_SCOPE', `${className(c.db, cls)} is outside the classes you look after.`);
    const sub = c.db.subjects.find((x) => x.id === cell.subjectId && x.schoolId === s.id);
    if (!sub) throw notFound('A subject in this request was not found.');
    const existing = c.db.classSubjects.find((x) => x.classId === cell.classId && x.stream === cell.stream && x.subjectId === sub.id);
    if (cell.periods !== null && !existing) {
      if (!sub.active) throw fieldError('cells', `${sub.name} is inactive`, 'SUBJECT_INACTIVE');
      if (c.db.electiveGroups.some((g) => g.classId === cls.id && g.stream === cell.stream && g.subjectIds.includes(sub.id))) {
        throw fieldError('cells', `${sub.name} is in an elective group of this class`, 'SUBJECT_IN_GROUP');
      }
    }
    touched.add(cell.classId);
  }
  for (const cell of data.cells) {
    const existing = c.db.classSubjects.find((x) => x.classId === cell.classId && x.stream === cell.stream && x.subjectId === cell.subjectId);
    if (cell.periods === null) {
      if (existing) {
        c.db.classSubjects.splice(c.db.classSubjects.indexOf(existing), 1);
        const divisionIds = new Set(c.db.divisions.filter((d) => d.classId === cell.classId && (d.stream ?? '') === cell.stream).map((d) => d.id));
        c.db.divisionOverrides = c.db.divisionOverrides.filter((o) => !(o.subjectId === cell.subjectId && divisionIds.has(o.divisionId)));
      }
      continue;
    }
    const rec = existing ?? { id: id('cs'), yearId: year.id, classId: cell.classId, stream: cell.stream, subjectId: cell.subjectId, periods: cell.periods };
    rec.periods = cell.periods;
    if (cell.boardCode === null) delete rec.boardCode;
    else if (cell.boardCode !== undefined) rec.boardCode = cell.boardCode.trim();
    if (!existing) c.db.classSubjects.push(rec);
  }
  s.loaded.subjects = c.db.classSubjects.filter((x) => x.yearId === year.id).length;
  logEvent('periods_saved', `${data.cells.length} changes in ${touched.size} classes of ${year.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return periodsDto(c, s, year.id);
});

/* ---------- a division's own periods ---------- */

function overrideDto(c: Caller, s: SchoolRecord, divisionId: string | undefined): OverrideDto {
  const a = accessFor(c, s);
  const { division, cls } = findDivision(c, s, divisionId);
  const year = findYear(c, s, cls.yearId);
  const stream = division.stream ?? '';
  const overrides = c.db.divisionOverrides.filter((o) => o.divisionId === division.id);
  const rows: OverrideRowDto[] = c.db.classSubjects
    .filter((x) => x.classId === cls.id && x.stream === stream)
    .flatMap((x) => {
      const sub = c.db.subjects.find((y) => y.id === x.subjectId);
      if (!sub) return [];
      return [{ subjectId: sub.id, name: sub.name, code: x.boardCode ?? sub.boardCode ?? sub.code, classPeriods: x.periods, periods: overrides.find((o) => o.subjectId === sub.id)?.periods ?? null }];
    });
  const edit = !schoolLock(c, s) && isEditableYear(year) && a.structure !== 'view' && inScope(a, cls.key);
  return {
    division: { id: division.id, label: divisionLabel(cls, division.name), classId: cls.id },
    overridden: overrides.length > 0,
    rows,
    year: yearRef(year),
    can: { edit },
    readOnlyReason: schoolLock(c, s)?.message ?? (!isEditableYear(year) ? YEAR_CLOSED_TEXT(year.name) : viewReason(c, s, edit)),
  };
}

function overrideChange(c: Caller, s: SchoolRecord, divisionId: string | undefined) {
  const found = findDivision(c, s, divisionId);
  const a = accessFor(c, s);
  requireChange(c, s, a.structure !== 'view');
  if (!inScope(a, found.cls.key)) throw forbidden('OUT_OF_SCOPE', 'This class is outside the classes you look after.');
  const year = findYear(c, s, found.cls.yearId);
  requireOpenYear(year);
  return found;
}

route('GET', '/schools/:id/divisions/:did/override', (ctx) => {
  const c = caller(ctx);
  return overrideDto(c, findSchool(c, ctx.params.id), ctx.params.did);
});

route('PUT', '/schools/:id/divisions/:did/override', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { division, cls } = overrideChange(c, s, ctx.params.did);
  const data = validate(overrideSchema, ctx.body) as OverrideInput;
  const own = new Map(c.db.classSubjects.filter((x) => x.classId === cls.id && x.stream === (division.stream ?? '')).map((x) => [x.subjectId, x.periods]));
  for (const cell of data.cells) if (!own.has(cell.subjectId)) throw notFound('A subject in this request is not taught in this class.');
  c.db.divisionOverrides = c.db.divisionOverrides.filter((o) => o.divisionId !== division.id);
  for (const cell of data.cells) {
    if (cell.periods === null || cell.periods === own.get(cell.subjectId)) continue;
    c.db.divisionOverrides.push({ id: id('ovr'), yearId: cls.yearId, divisionId: division.id, subjectId: cell.subjectId, periods: cell.periods });
  }
  logEvent('override_saved', `${divisionLabel(cls, division.name)} at ${s.name}, by ${c.person.name}`, c.person.id);
  return overrideDto(c, s, division.id);
});

route('DELETE', '/schools/:id/divisions/:did/override', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { division, cls } = overrideChange(c, s, ctx.params.did);
  c.db.divisionOverrides = c.db.divisionOverrides.filter((o) => o.divisionId !== division.id);
  logEvent('override_removed', `${divisionLabel(cls, division.name)} at ${s.name}, by ${c.person.name}`, c.person.id);
  return overrideDto(c, s, division.id);
});

/* ---------- rooms ---------- */

/** Divisions of years that are not closed that have the room as their home. */
function roomUsers(c: Caller, roomId: string, openYearsOnly: boolean): string[] {
  return c.db.divisions
    .filter((d) => d.roomId === roomId)
    .filter((d) => !openYearsOnly || c.db.academicYears.find((y) => y.id === d.yearId)?.status !== 'closed')
    .flatMap((d) => {
      const cls = c.db.classes.find((x) => x.id === d.classId);
      return cls ? [divisionLabel(cls, d.name)] : [];
    });
}

function roomsDto(c: Caller, s: SchoolRecord): RoomsDto {
  const a = accessFor(c, s);
  const current = c.db.academicYears.find((y) => y.schoolId === s.id && y.status === 'current');
  const rooms: RoomDto[] = c.db.rooms
    .filter((r) => r.schoolId === s.id)
    .sort((p, q) => p.type.localeCompare(q.type) || p.name.localeCompare(q.name, 'en', { numeric: true }))
    .map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      floor: r.floor,
      capacity: r.capacity,
      canBeHome: r.canBeHome,
      status: r.status,
      usedBy: c.db.divisions
        .filter((d) => d.roomId === r.id && d.yearId === current?.id)
        .flatMap((d) => {
          const cls = c.db.classes.find((x) => x.id === d.classId);
          return cls ? [divisionLabel(cls, d.name)] : [];
        }),
      canDelete: !c.db.divisions.some((d) => d.roomId === r.id),
    }));
  return { schoolId: s.id, schoolName: s.name, rooms, can: { edit: !schoolLock(c, s) && a.rooms }, readOnlyReason: viewReason(c, s, a.rooms) };
}

route('GET', '/schools/:id/rooms', (ctx) => {
  const c = caller(ctx);
  return roomsDto(c, findSchool(c, ctx.params.id));
});

function checkRoomName(c: Caller, s: SchoolRecord, name: string, selfId?: string): void {
  if (c.db.rooms.some((r) => r.schoolId === s.id && r.id !== selfId && r.name.toLowerCase() === name.trim().toLowerCase())) {
    throw fieldError('name', 'A room with this name exists', 'ROOM_EXISTS');
  }
}

route('POST', '/schools/:id/rooms', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  requireChange(c, s, accessFor(c, s).rooms);
  const data = validate(roomSchema, ctx.body) as RoomInput;
  checkRoomName(c, s, data.name);
  c.db.rooms.push({ id: id('room'), schoolId: s.id, name: data.name.trim(), type: data.type, floor: data.floor?.trim() ?? '', capacity: data.capacity, canBeHome: data.canBeHome, status: data.status });
  logEvent('room_added', `${data.name.trim()} at ${s.name}, by ${c.person.name}`, c.person.id);
  return roomsDto(c, s);
});

function findRoom(c: Caller, s: SchoolRecord, rid: string | undefined) {
  const room = c.db.rooms.find((r) => r.id === rid && r.schoolId === s.id);
  if (!room) throw notFound('This room was not found.');
  return room;
}

route('PATCH', '/schools/:id/rooms/:rid', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  requireChange(c, s, accessFor(c, s).rooms);
  const room = findRoom(c, s, ctx.params.rid);
  const data = validate(roomSchema, ctx.body) as RoomInput;
  checkRoomName(c, s, data.name, room.id);
  const users = roomUsers(c, room.id, true);
  if (users.length > 0 && (!data.canBeHome || data.status !== 'in_use')) {
    throw fieldError(!data.canBeHome ? 'canBeHome' : 'status', `${room.name} is the home room of ${users.join(', ')}. Choose another room for them first.`, 'ROOM_IN_USE');
  }
  room.name = data.name.trim();
  room.type = data.type;
  room.floor = data.floor?.trim() ?? '';
  room.capacity = data.capacity;
  room.canBeHome = data.canBeHome;
  room.status = data.status;
  logEvent('room_changed', `${room.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return roomsDto(c, s);
});

route('DELETE', '/schools/:id/rooms/:rid', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  requireChange(c, s, accessFor(c, s).rooms);
  const room = findRoom(c, s, ctx.params.rid);
  if (c.db.divisions.some((d) => d.roomId === room.id)) throw badRequest('ROOM_IN_USE', `${room.name} has been the home of a division. Mark it as not in use instead.`);
  c.db.rooms.splice(c.db.rooms.indexOf(room), 1);
  logEvent('room_removed', `${room.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return roomsDto(c, s);
});
