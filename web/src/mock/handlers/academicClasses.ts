import type {
  AddableClassDto,
  ClassDto,
  ClassesCreateInput,
  ClassesDto,
  ClassInput,
  DefaultsInput,
  DivisionDto,
  DivisionInput,
  ElectiveGroupDto,
  ElectiveInput,
  RoomOptionDto,
  StreamDto,
  StreamsDto,
} from '@/api/dto/academic';
import { DEFAULT_CAPACITY, DEFAULT_PRE_PRIMARY_CAPACITY, YEAR_CLOSED_TEXT } from '@/domain/academic';
import { hasStreams, streamLabel, streamsOf } from '@/domain/boardPack';
import { CLASS_LABELS, isPrePrimary } from '@/domain/school';
import { id } from '@/lib/ids';
import { classSchema, classesCreateSchema, defaultsSchema, divisionSchema, electiveSchema } from '@/lib/validationAcademic';
import { addClass, addStarterSubjects, copyClasses, loadSubjectPack, profileClasses, removeClass, removeDivision, syncSchoolYear } from '../academicService';
import type { ClassRecord, DivisionRecord, MockDb, SchoolRecord } from '../db';
import { badRequest, forbidden, notFound } from '../http';
import { route } from '../server';
import { logEvent } from '../services';
import { validate } from './auth';
import { accessFor, findYear, inScope, isEditableYear, requireChange, requireOpenYear, schoolLock, viewReason, yearRef, NO_EDIT, type Acc } from './academicYears';
import { caller, fieldError, findSchool, type Caller } from './schools';

/**
 * Flow 6, part 2: classes, divisions, class defaults, streams and elective groups of one academic year.
 * Contract: docs/flows/6-academic-year-classes-subjects/0-requirements.md section 14.
 */

/* ---------- names and lookups ---------- */

/** "Class 3", or "Class 3 (GSEB)" when two boards share the number in this year. */
export function className(db: MockDb, cls: ClassRecord): string {
  const twin = db.classes.some((x) => x.yearId === cls.yearId && x.key === cls.key && x.id !== cls.id);
  return `${CLASS_LABELS[cls.key]}${twin ? ` (${cls.board})` : ''}`;
}

/** "9-A", "Nursery-B". */
export const divisionLabel = (cls: ClassRecord, name: string): string => `${/^\d+$/.test(cls.key) ? cls.key : CLASS_LABELS[cls.key]}-${name}`;

export function findClass(c: Caller, s: SchoolRecord, classId: string | undefined): ClassRecord {
  const cls = c.db.classes.find((x) => x.id === classId && x.schoolId === s.id);
  if (!cls) throw notFound('This class was not found.');
  return cls;
}

export function findDivision(c: Caller, s: SchoolRecord, divisionId: string | undefined): { division: DivisionRecord; cls: ClassRecord } {
  const division = c.db.divisions.find((x) => x.id === divisionId && x.schoolId === s.id);
  const cls = division && c.db.classes.find((x) => x.id === division.classId);
  if (!division || !cls) throw notFound('This division was not found.');
  return { division, cls };
}

/** May this person change this class now: the school is open, the year is not closed, the class is in their scope. */
export function requireClassEdit(c: Caller, s: SchoolRecord, cls: ClassRecord, structureOnly = false): void {
  const a = accessFor(c, s);
  requireChange(c, s, a.structure !== 'view');
  if (structureOnly && a.structure !== 'all') throw forbidden('NOT_ALLOWED', NO_EDIT);
  if (!inScope(a, cls.key)) throw forbidden('OUT_OF_SCOPE', 'This class is outside the classes you look after.');
  const year = c.db.academicYears.find((y) => y.id === cls.yearId);
  if (year) requireOpenYear(year);
}

function roomOptions(c: Caller, s: SchoolRecord, yearId: string): RoomOptionDto[] {
  return c.db.rooms
    .filter((r) => r.schoolId === s.id && r.canBeHome && r.status === 'in_use')
    .map((r) => {
      const user = c.db.divisions.find((d) => d.yearId === yearId && d.roomId === r.id);
      const cls = user && c.db.classes.find((x) => x.id === user.classId);
      return { id: r.id, name: r.name, capacity: r.capacity, usedBy: user && cls ? divisionLabel(cls, user.name) : null };
    })
    .sort((p, q) => p.name.localeCompare(q.name, 'en', { numeric: true }));
}

/** Checks a home room: exists, can be a home, in use, not another division's in this year. */
function checkRoom(c: Caller, s: SchoolRecord, yearId: string, roomId: string | undefined, selfId?: string): string | undefined {
  if (!roomId) return undefined;
  const room = c.db.rooms.find((r) => r.id === roomId && r.schoolId === s.id);
  if (!room || !room.canBeHome || room.status !== 'in_use') throw fieldError('roomId', 'Choose a classroom that is in use');
  const other = c.db.divisions.find((d) => d.yearId === yearId && d.roomId === room.id && d.id !== selfId);
  if (other) {
    const cls = c.db.classes.find((x) => x.id === other.classId);
    throw fieldError('roomId', `Already the home room of ${cls ? divisionLabel(cls, other.name) : 'another division'}`, 'ROOM_TAKEN');
  }
  return room.id;
}

function divisionDto(c: Caller, cls: ClassRecord, d: DivisionRecord): DivisionDto {
  const room = d.roomId ? c.db.rooms.find((r) => r.id === d.roomId) : undefined;
  const teacher = d.classTeacherId ? c.db.staff.find((x) => x.id === d.classTeacherId) : undefined;
  return {
    id: d.id,
    name: d.name,
    label: divisionLabel(cls, d.name),
    capacity: d.capacity,
    enrolled: d.enrolled,
    roomId: d.roomId ?? null,
    roomName: room?.name ?? '',
    stream: d.stream ?? null,
    streamLabel: d.stream ? streamLabel(cls.board, d.stream) : '',
    classTeacher: teacher ? (c.db.people.find((p) => p.id === teacher.personId)?.name ?? null) : null,
    hasOverride: c.db.divisionOverrides.some((o) => o.divisionId === d.id),
  };
}

const sortDivisions = (list: DivisionRecord[]): DivisionRecord[] => [...list].sort((p, q) => p.name.localeCompare(q.name, 'en', { numeric: true }) || (p.stream ?? '').localeCompare(q.stream ?? ''));

/* ---------- classes of a year ---------- */

function classesDto(c: Caller, s: SchoolRecord, a: Acc, yearId: string): ClassesDto {
  const year = findYear(c, s, yearId);
  const open = !schoolLock(c, s) && isEditableYear(year);
  const mine = c.db.classes.filter((x) => x.yearId === year.id);
  const order = new Map(profileClasses(s.ranges).map((e, i) => [`${e.key}|${e.board}`, i]));
  mine.sort((p, q) => (order.get(`${p.key}|${p.board}`) ?? 99) - (order.get(`${q.key}|${q.board}`) ?? 99));
  const classes: ClassDto[] = mine.map((cls) => {
    const divs = sortDivisions(c.db.divisions.filter((d) => d.classId === cls.id));
    return {
      id: cls.id,
      key: cls.key,
      name: className(c.db, cls),
      board: cls.board,
      medium: cls.medium,
      activity: isPrePrimary(cls.key),
      hasStreams: hasStreams(cls.key),
      divisions: divs.map((d) => divisionDto(c, cls, d)),
      capacity: divs.reduce((n, d) => n + d.capacity, 0),
      enrolled: divs.reduce((n, d) => n + d.enrolled, 0),
      teachersSet: divs.filter((d) => d.classTeacherId).length,
      canEdit: open && inScope(a, cls.key),
    };
  });
  const have = new Set(mine.map((x) => `${x.key}|${x.board}`));
  const addable: AddableClassDto[] = profileClasses(s.ranges)
    .filter((e) => !have.has(`${e.key}|${e.board}`))
    .map((e) => ({ key: e.key, board: e.board, medium: e.medium, label: `${CLASS_LABELS[e.key]}${e.board === 'NONE' ? '' : ` (${e.board})`}` }));
  const sources = c.db.academicYears.filter((y) => y.schoolId === s.id && y.id !== year.id && c.db.classes.some((x) => x.yearId === y.id));
  const divisions = classes.reduce((n, x) => n + x.divisions.length, 0);
  return {
    schoolId: s.id,
    schoolName: s.name,
    year: yearRef(year),
    summary: { classes: classes.length, divisions, capacity: classes.reduce((n, x) => n + x.capacity, 0) },
    defaults: { capacity: s.divisionDefaults?.capacity ?? DEFAULT_CAPACITY, prePrimary: s.divisionDefaults?.prePrimary ?? DEFAULT_PRE_PRIMARY_CAPACITY },
    classes,
    addable,
    copySources: sources.sort((p, q) => q.start.localeCompare(p.start)).map((y) => ({ id: y.id, name: y.name })),
    rooms: roomOptions(c, s, year.id),
    can: { structure: open && a.structure === 'all', divisions: open && a.structure !== 'view' },
    readOnlyReason: schoolLock(c, s)?.message ?? (!isEditableYear(year) ? YEAR_CLOSED_TEXT(year.name) : viewReason(c, s, a.structure !== 'view')),
  };
}

route('GET', '/schools/:id/years/:yid/classes', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  return classesDto(c, s, accessFor(c, s), ctx.params.yid ?? '');
});

/** The year of a structure change: the school is open, the year is not closed, the role may change the whole structure. */
function structureYear(c: Caller, s: SchoolRecord, yearId: string | undefined) {
  const a = accessFor(c, s);
  requireChange(c, s, a.structure === 'all');
  const year = findYear(c, s, yearId);
  requireOpenYear(year);
  return { a, year };
}

route('POST', '/schools/:id/years/:yid/classes', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { a, year } = structureYear(c, s, ctx.params.yid);
  const data = validate(classSchema, ctx.body) as ClassInput;
  const entry = profileClasses(s.ranges).find((e) => e.key === data.key && e.board === data.board);
  if (!entry) throw fieldError('key', 'The school profile does not teach this class. Change it in School profile first.', 'NOT_IN_PROFILE');
  if (c.db.classes.some((x) => x.yearId === year.id && x.key === data.key && x.board === data.board)) throw fieldError('key', 'This class already exists', 'CLASS_EXISTS');
  addClass(c.db, s, year, entry, loadSubjectPack(c.db, s, [entry]));
  s.loaded.subjects = Math.max(s.loaded.subjects, c.db.classSubjects.filter((x) => x.yearId === year.id).length);
  syncSchoolYear(c.db, s);
  logEvent('class_added', `${CLASS_LABELS[data.key]} (${data.board}) in ${year.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return classesDto(c, s, a, year.id);
});

route('POST', '/schools/:id/years/:yid/classes/create', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { a, year } = structureYear(c, s, ctx.params.yid);
  const data = validate(classesCreateSchema, ctx.body) as ClassesCreateInput;
  if (data.source === 'profile') {
    if (s.ranges.length === 0) throw badRequest('NO_PROFILE', 'The school profile has no class range. Add one in School profile first.');
    const have = new Set(c.db.classes.filter((x) => x.yearId === year.id).map((x) => `${x.key}|${x.board}`));
    const entries = profileClasses(s.ranges).filter((e) => !have.has(`${e.key}|${e.board}`));
    const subjects = loadSubjectPack(c.db, s, entries);
    for (const e of entries) addClass(c.db, s, year, e, subjects);
  } else {
    if (c.db.classes.some((x) => x.yearId === year.id)) throw badRequest('YEAR_HAS_CLASSES', `${year.name} already has classes. Copy works only into an empty year.`);
    const from = c.db.academicYears.find((y) => y.id === data.fromYearId && y.schoolId === s.id);
    if (!from || !c.db.classes.some((x) => x.yearId === from.id)) throw fieldError('fromYearId', 'Choose a year that has classes');
    copyClasses(c.db, from, year);
  }
  s.loaded.subjects = Math.max(s.loaded.subjects, c.db.classSubjects.filter((x) => x.yearId === year.id).length);
  syncSchoolYear(c.db, s);
  logEvent('classes_created', `${data.source === 'profile' ? 'From the school profile' : 'Copied'} into ${year.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return classesDto(c, s, a, year.id);
});

route('DELETE', '/schools/:id/classes/:cid', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const cls = findClass(c, s, ctx.params.cid);
  requireClassEdit(c, s, cls, true);
  const students = c.db.divisions.filter((d) => d.classId === cls.id).reduce((n, d) => n + d.enrolled, 0);
  if (students > 0) throw badRequest('CLASS_HAS_STUDENTS', `${className(c.db, cls)} has ${students} students placed. Move them first.`);
  const name = className(c.db, cls);
  removeClass(c.db, cls.id);
  syncSchoolYear(c.db, s);
  logEvent('class_removed', `${name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return classesDto(c, s, accessFor(c, s), cls.yearId);
});

route('PUT', '/schools/:id/division-defaults', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c, s);
  requireChange(c, s, a.structure === 'all');
  const data = validate(defaultsSchema, ctx.body) as DefaultsInput;
  s.divisionDefaults = { capacity: data.capacity, prePrimary: data.prePrimary };
  logEvent('division_defaults', `${data.capacity} and ${data.prePrimary} at ${s.name}, by ${c.person.name}`, c.person.id);
  return { capacity: data.capacity, prePrimary: data.prePrimary };
});

/* ---------- divisions ---------- */

function checkDivision(c: Caller, cls: ClassRecord, data: DivisionInput, self?: DivisionRecord): void {
  const name = data.name.trim();
  if (c.db.divisions.some((d) => d.classId === cls.id && d.id !== self?.id && d.name.toLowerCase() === name.toLowerCase())) {
    throw fieldError('name', `${divisionLabel(cls, name)} already exists`, 'DIVISION_EXISTS');
  }
}

route('POST', '/schools/:id/classes/:cid/divisions', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const cls = findClass(c, s, ctx.params.cid);
  requireClassEdit(c, s, cls);
  const data = validate(divisionSchema, ctx.body) as DivisionInput;
  checkDivision(c, cls, data);
  let stream: string | undefined;
  if (hasStreams(cls.key)) {
    if (!data.stream || !streamsOf(cls.board).some((x) => x.key === data.stream)) throw fieldError('stream', 'Choose the stream');
    stream = data.stream;
  }
  const roomId = checkRoom(c, s, cls.yearId, data.roomId);
  const rec: DivisionRecord = { id: id('div'), schoolId: s.id, yearId: cls.yearId, classId: cls.id, name: data.name.trim(), capacity: data.capacity, enrolled: 0 };
  if (stream) rec.stream = stream;
  if (roomId) rec.roomId = roomId;
  c.db.divisions.push(rec);
  if (stream && !c.db.classSubjects.some((x) => x.classId === cls.id && x.stream === stream)) {
    addStarterSubjects(c.db, loadSubjectPack(c.db, s, [cls]), cls, stream);
  }
  syncSchoolYear(c.db, s);
  logEvent('division_added', `${divisionLabel(cls, rec.name)} at ${s.name}, by ${c.person.name}`, c.person.id);
  return classesDto(c, s, accessFor(c, s), cls.yearId);
});

route('PATCH', '/schools/:id/divisions/:did', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { division, cls } = findDivision(c, s, ctx.params.did);
  requireClassEdit(c, s, cls);
  const data = validate(divisionSchema, ctx.body) as DivisionInput;
  checkDivision(c, cls, data, division);
  if (data.capacity < division.enrolled && !data.confirmed) {
    throw badRequest('CONFIRM_CAPACITY', `${divisionLabel(cls, division.name)} already has ${division.enrolled} students. A capacity of ${data.capacity} is below that. Continue?`);
  }
  const roomId = checkRoom(c, s, cls.yearId, data.roomId, division.id);
  division.name = data.name.trim();
  division.capacity = data.capacity;
  if (roomId) division.roomId = roomId;
  else delete division.roomId;
  logEvent('division_changed', `${divisionLabel(cls, division.name)} at ${s.name}, by ${c.person.name}`, c.person.id);
  return classesDto(c, s, accessFor(c, s), cls.yearId);
});

route('DELETE', '/schools/:id/divisions/:did', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { division, cls } = findDivision(c, s, ctx.params.did);
  requireClassEdit(c, s, cls);
  const label = divisionLabel(cls, division.name);
  if (division.enrolled > 0) throw badRequest('DIVISION_HAS_STUDENTS', `${label} has ${division.enrolled} students placed. Move them first.`);
  const siblings = c.db.divisions.filter((d) => d.classId === cls.id && d.id !== division.id);
  if (siblings.length === 0) throw badRequest('LAST_DIVISION', `${label} is the only division of ${className(c.db, cls)}. Delete the class instead.`);
  removeDivision(c.db, division.id);
  if (division.stream && !siblings.some((d) => d.stream === division.stream)) {
    c.db.classSubjects = c.db.classSubjects.filter((x) => !(x.classId === cls.id && x.stream === division.stream));
    c.db.electiveGroups = c.db.electiveGroups.filter((g) => !(g.classId === cls.id && g.stream === division.stream));
  }
  syncSchoolYear(c.db, s);
  logEvent('division_removed', `${label} at ${s.name}, by ${c.person.name}`, c.person.id);
  return classesDto(c, s, accessFor(c, s), cls.yearId);
});

/* ---------- streams and elective groups ---------- */

function streamsDto(c: Caller, s: SchoolRecord, cls: ClassRecord): StreamsDto {
  const a = accessFor(c, s);
  const year = findYear(c, s, cls.yearId);
  const divs = sortDivisions(c.db.divisions.filter((d) => d.classId === cls.id));
  const keys = hasStreams(cls.key) ? streamsOf(cls.board).map((x) => x.key).filter((k) => divs.some((d) => d.stream === k)) : [''];
  const subjectOf = (sid: string) => c.db.subjects.find((x) => x.id === sid);
  const streams: StreamDto[] = keys.map((key) => ({
    key,
    label: key ? streamLabel(cls.board, key) : className(c.db, cls),
    divisions: divs.filter((d) => (d.stream ?? '') === key).map((d) => ({ id: d.id, label: divisionLabel(cls, d.name), capacity: d.capacity, enrolled: d.enrolled })),
    subjects: c.db.classSubjects
      .filter((x) => x.classId === cls.id && x.stream === key)
      .flatMap((x) => {
        const sub = subjectOf(x.subjectId);
        return sub ? [{ subjectId: sub.id, name: sub.name, code: sub.code, periods: x.periods }] : [];
      }),
  }));
  const groups: ElectiveGroupDto[] = c.db.electiveGroups
    .filter((g) => g.classId === cls.id)
    .map((g) => ({
      id: g.id,
      name: g.name,
      stream: g.stream,
      streamLabel: g.stream ? streamLabel(cls.board, g.stream) : '',
      chooseN: g.chooseN,
      periods: g.periods,
      subjects: g.subjectIds.flatMap((sid) => {
        const sub = subjectOf(sid);
        return sub ? [{ id: sub.id, name: sub.name, code: sub.code }] : [];
      }),
    }));
  const edit = !schoolLock(c, s) && isEditableYear(year) && a.structure !== 'view' && inScope(a, cls.key);
  return {
    schoolId: s.id,
    schoolName: s.name,
    year: yearRef(year),
    class: { id: cls.id, key: cls.key, name: className(c.db, cls), board: cls.board, hasStreams: hasStreams(cls.key) },
    streams,
    groups,
    subjects: c.db.subjects.filter((x) => x.schoolId === s.id && x.active).map((x) => ({ id: x.id, name: x.name, code: x.code })),
    can: { edit },
    readOnlyReason: schoolLock(c, s)?.message ?? (!isEditableYear(year) ? YEAR_CLOSED_TEXT(year.name) : viewReason(c, s, edit)),
  };
}

route('GET', '/schools/:id/classes/:cid/streams', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  return streamsDto(c, s, findClass(c, s, ctx.params.cid));
});

/** Checks an elective group against its class: the stream, the subjects, one group per subject, not also compulsory. */
function checkElective(c: Caller, s: SchoolRecord, cls: ClassRecord, data: ElectiveInput, self?: string): void {
  const streamKeys = hasStreams(cls.key) ? streamsOf(cls.board).map((x) => x.key) : [''];
  if (!streamKeys.includes(data.stream) || (hasStreams(cls.key) && !c.db.divisions.some((d) => d.classId === cls.id && d.stream === data.stream))) {
    throw fieldError('stream', 'Choose a stream this class has');
  }
  const same = c.db.electiveGroups.filter((g) => g.classId === cls.id && g.stream === data.stream && g.id !== self);
  if (same.some((g) => g.name.toLowerCase() === data.name.trim().toLowerCase())) throw fieldError('name', 'A group with this name exists', 'GROUP_EXISTS');
  for (const sid of data.subjectIds) {
    const sub = c.db.subjects.find((x) => x.id === sid && x.schoolId === s.id && x.active);
    if (!sub) throw fieldError('subjectIds', 'Choose subjects that are active in this school');
    if (c.db.classSubjects.some((x) => x.classId === cls.id && x.stream === data.stream && x.subjectId === sid)) {
      throw fieldError('subjectIds', `${sub.name} is already a compulsory subject of this class`, 'SUBJECT_COMPULSORY');
    }
    if (same.some((g) => g.subjectIds.includes(sid))) throw fieldError('subjectIds', `${sub.name} is already in another group`, 'SUBJECT_IN_GROUP');
  }
}

route('POST', '/schools/:id/classes/:cid/electives', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const cls = findClass(c, s, ctx.params.cid);
  requireClassEdit(c, s, cls);
  const data = validate(electiveSchema, ctx.body) as ElectiveInput;
  checkElective(c, s, cls, data);
  c.db.electiveGroups.push({ id: id('elg'), yearId: cls.yearId, classId: cls.id, stream: data.stream, name: data.name.trim(), chooseN: data.chooseN, subjectIds: [...new Set(data.subjectIds)], periods: data.periods });
  logEvent('elective_added', `${data.name.trim()} in ${className(c.db, cls)} at ${s.name}, by ${c.person.name}`, c.person.id);
  return streamsDto(c, s, cls);
});

function findGroup(c: Caller, s: SchoolRecord, gid: string | undefined) {
  const g = c.db.electiveGroups.find((x) => x.id === gid);
  const cls = g && c.db.classes.find((x) => x.id === g.classId && x.schoolId === s.id);
  if (!g || !cls) throw notFound('This group was not found.');
  return { g, cls };
}

route('PATCH', '/schools/:id/electives/:gid', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { g, cls } = findGroup(c, s, ctx.params.gid);
  requireClassEdit(c, s, cls);
  const data = validate(electiveSchema, ctx.body) as ElectiveInput;
  checkElective(c, s, cls, data, g.id);
  g.name = data.name.trim();
  g.stream = data.stream;
  g.chooseN = data.chooseN;
  g.subjectIds = [...new Set(data.subjectIds)];
  g.periods = data.periods;
  logEvent('elective_changed', `${g.name} in ${className(c.db, cls)} at ${s.name}, by ${c.person.name}`, c.person.id);
  return streamsDto(c, s, cls);
});

route('DELETE', '/schools/:id/electives/:gid', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { g, cls } = findGroup(c, s, ctx.params.gid);
  requireClassEdit(c, s, cls);
  c.db.electiveGroups.splice(c.db.electiveGroups.indexOf(g), 1);
  logEvent('elective_removed', `${g.name} in ${className(c.db, cls)} at ${s.name}, by ${c.person.name}`, c.person.id);
  return streamsDto(c, s, cls);
});
