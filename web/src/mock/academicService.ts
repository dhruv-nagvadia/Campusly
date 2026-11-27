import { DEFAULT_CAPACITY, DEFAULT_PRE_PRIMARY_CAPACITY, nextDivisionName } from '@/domain/academic';
import { hasStreams, packCodes, starterElectives, starterPack, streamsOf, SUBJECT_CATALOG } from '@/domain/boardPack';
import { classIndex, CLASS_KEYS, isPrePrimary, type Board, type ClassKey, type ClassRange } from '@/domain/school';
import { id } from '@/lib/ids';
import type { AcademicYearRecord, ClassRecord, ClassSubjectRecord, DivisionRecord, MockDb, SchoolRecord, SubjectRecord } from './db';

/**
 * Flow 6 rules that touch several tables: loading a board pack, creating classes from a school profile,
 * copying a year's structure, and keeping the headline numbers of a school in line. Used by the seed
 * and by the handlers, so a school built in the demo and one built by hand are made the same way.
 */

export type AcademicStore = Pick<MockDb, 'classes' | 'divisions' | 'subjects' | 'classSubjects' | 'electiveGroups' | 'divisionOverrides' | 'rooms'>;

const BOARD_ORDER: Board[] = ['CBSE', 'GSEB', 'ICSE', 'NONE'];

/** One class of a school's profile: every class of every range. */
export function profileClasses(ranges: readonly ClassRange[]): { key: ClassKey; board: Board; medium: ClassRange['medium'] }[] {
  const out: { key: ClassKey; board: Board; medium: ClassRange['medium'] }[] = [];
  for (const r of ranges) {
    for (let i = classIndex(r.from); i <= classIndex(r.to); i++) {
      const key = CLASS_KEYS[i];
      if (key) out.push({ key, board: r.board, medium: r.medium });
    }
  }
  return sortEntries(out);
}

export function sortEntries<T extends { key: ClassKey; board: Board }>(list: T[]): T[] {
  return [...list].sort((a, b) => classIndex(a.key) - classIndex(b.key) || BOARD_ORDER.indexOf(a.board) - BOARD_ORDER.indexOf(b.board));
}

export const capacityFor = (school: SchoolRecord, key: ClassKey): number =>
  isPrePrimary(key) ? (school.divisionDefaults?.prePrimary ?? DEFAULT_PRE_PRIMARY_CAPACITY) : (school.divisionDefaults?.capacity ?? DEFAULT_CAPACITY);

/* ---------- subjects ---------- */

/** Loads the subjects of the board packs a school's classes use. Existing subjects are kept. Returns code to subject. */
export function loadSubjectPack(store: Pick<AcademicStore, 'subjects'>, school: SchoolRecord, entries: readonly { key: ClassKey; board: Board }[]): Map<string, SubjectRecord> {
  const bySchool = new Map(store.subjects.filter((s) => s.schoolId === school.id).map((s) => [s.code, s]));
  const hasCbse = school.ranges.some((r) => r.board === 'CBSE');
  for (const code of packCodes(entries)) {
    if (bySchool.has(code)) continue;
    const def = SUBJECT_CATALOG[code];
    if (!def) continue;
    const rec: SubjectRecord = { id: id('sub'), schoolId: school.id, name: def.name, code, boardCode: hasCbse ? def.boardCode : '', type: def.type, active: true };
    store.subjects.push(rec);
    bySchool.set(code, rec);
  }
  return bySchool;
}

/** The subject rows of a class with the stream's starter periods. A class of a board without codes gets none. */
export function addStarterSubjects(store: AcademicStore, subjects: Map<string, SubjectRecord>, cls: ClassRecord, stream: string): void {
  for (const row of starterPack(cls.board, cls.key, stream || undefined)) {
    const subject = subjects.get(row.code);
    if (!subject) continue;
    const rec: ClassSubjectRecord = { id: id('cs'), yearId: cls.yearId, classId: cls.id, stream, subjectId: subject.id, periods: row.periods };
    if (row.boardCode) rec.boardCode = row.boardCode;
    else if (cls.board !== 'CBSE' && subject.boardCode) rec.boardCode = '';
    store.classSubjects.push(rec);
  }
}

/* ---------- classes ---------- */

/** A class with its first division(s): one division, or one per stream for Classes 11 and 12. */
export function addClass(
  store: AcademicStore,
  school: SchoolRecord,
  year: Pick<AcademicYearRecord, 'id'>,
  entry: { key: ClassKey; board: Board; medium: ClassRecord['medium'] },
  subjects: Map<string, SubjectRecord>,
): ClassRecord {
  const cls: ClassRecord = { id: id('cls'), schoolId: school.id, yearId: year.id, key: entry.key, board: entry.board, medium: entry.medium };
  store.classes.push(cls);
  const capacity = capacityFor(school, entry.key);
  if (hasStreams(entry.key)) {
    const names: string[] = [];
    for (const s of streamsOf(entry.board)) {
      const name = nextDivisionName(names);
      names.push(name);
      store.divisions.push({ id: id('div'), schoolId: school.id, yearId: year.id, classId: cls.id, name, capacity, enrolled: 0, stream: s.key });
      addStarterSubjects(store, subjects, cls, s.key);
    }
    for (const e of starterElectives(entry.board, entry.key)) {
      const ids = e.codes.map((c) => subjects.get(c)?.id).filter((x): x is string => !!x);
      if (ids.length >= 2) store.electiveGroups.push({ id: id('elg'), yearId: year.id, classId: cls.id, stream: e.stream, name: e.name, chooseN: 1, subjectIds: ids, periods: e.periods });
    }
  } else {
    store.divisions.push({ id: id('div'), schoolId: school.id, yearId: year.id, classId: cls.id, name: 'A', capacity, enrolled: 0 });
    addStarterSubjects(store, subjects, cls, '');
  }
  return cls;
}

/** Creates every class of the school profile in a year, each with one division (one per stream in 11 and 12). */
export function createClassesFromProfile(store: AcademicStore, school: SchoolRecord, year: Pick<AcademicYearRecord, 'id'>): ClassRecord[] {
  const entries = profileClasses(school.ranges);
  const subjects = loadSubjectPack(store, school, entries);
  return entries.map((e) => addClass(store, school, year, e, subjects));
}

/** Copies the structure of one year into another: not class teachers, students or timetables (brief section 6). */
export function copyClasses(store: AcademicStore, from: Pick<AcademicYearRecord, 'id'>, to: Pick<AcademicYearRecord, 'id'>): ClassRecord[] {
  const classMap = new Map<string, string>();
  const divMap = new Map<string, string>();
  const created: ClassRecord[] = [];
  const roomsInUse = new Set(store.rooms.filter((r) => r.status === 'in_use').map((r) => r.id));
  for (const c of store.classes.filter((x) => x.yearId === from.id)) {
    const copy: ClassRecord = { ...c, id: id('cls'), yearId: to.id };
    classMap.set(c.id, copy.id);
    created.push(copy);
  }
  store.classes.push(...created);
  for (const d of store.divisions.filter((x) => x.yearId === from.id)) {
    const classId = classMap.get(d.classId);
    if (!classId) continue;
    const copy: DivisionRecord = { id: id('div'), schoolId: d.schoolId, yearId: to.id, classId, name: d.name, capacity: d.capacity, enrolled: 0 };
    if (d.stream) copy.stream = d.stream;
    if (d.roomId && roomsInUse.has(d.roomId)) copy.roomId = d.roomId;
    divMap.set(d.id, copy.id);
    store.divisions.push(copy);
  }
  for (const cs of store.classSubjects.filter((x) => x.yearId === from.id)) {
    const classId = classMap.get(cs.classId);
    if (classId) store.classSubjects.push({ ...cs, id: id('cs'), yearId: to.id, classId });
  }
  for (const g of store.electiveGroups.filter((x) => x.yearId === from.id)) {
    const classId = classMap.get(g.classId);
    if (classId) store.electiveGroups.push({ ...g, id: id('elg'), yearId: to.id, classId, subjectIds: [...g.subjectIds] });
  }
  for (const o of store.divisionOverrides.filter((x) => x.yearId === from.id)) {
    const divisionId = divMap.get(o.divisionId);
    if (divisionId) store.divisionOverrides.push({ ...o, id: id('ovr'), yearId: to.id, divisionId });
  }
  return created;
}

/** Removes a class with everything that hangs on it. Division overrides and elective groups go with it. */
export function removeClass(store: AcademicStore, classId: string): void {
  const divisionIds = new Set(store.divisions.filter((d) => d.classId === classId).map((d) => d.id));
  const keep = <T>(list: T[], test: (x: T) => boolean) => {
    const rest = list.filter(test);
    list.length = 0;
    list.push(...rest);
  };
  keep(store.classes, (c) => c.id !== classId);
  keep(store.divisions, (d) => d.classId !== classId);
  keep(store.classSubjects, (cs) => cs.classId !== classId);
  keep(store.electiveGroups, (g) => g.classId !== classId);
  keep(store.divisionOverrides, (o) => !divisionIds.has(o.divisionId));
}

export function removeDivision(store: AcademicStore, divisionId: string): void {
  const dv = store.divisions.findIndex((d) => d.id === divisionId);
  if (dv >= 0) store.divisions.splice(dv, 1);
  const rest = store.divisionOverrides.filter((o) => o.divisionId !== divisionId);
  store.divisionOverrides.length = 0;
  store.divisionOverrides.push(...rest);
}

/* ---------- the school's headline numbers ---------- */

export const currentYearOf = (db: Pick<MockDb, 'academicYears'>, schoolId: string): AcademicYearRecord | undefined =>
  db.academicYears.find((y) => y.schoolId === schoolId && y.status === 'current');

/** Keeps `academicYear` and the division count of the school record in line with its years (read by billing, lists and the console). */
export function syncSchoolYear(db: Pick<MockDb, 'academicYears' | 'divisions' | 'classSubjects' | 'classes'>, school: SchoolRecord): void {
  const current = currentYearOf(db, school.id);
  school.academicYear = current?.name ?? null;
  school.counts.divisions = current ? db.divisions.filter((d) => d.yearId === current.id).length : 0;
}

/** Class-subject pairs of the school's first year with classes, the number "loaded" shows on the profile. */
export const subjectPairs = (db: Pick<MockDb, 'classSubjects' | 'classes'>, schoolId: string, yearId: string): number =>
  db.classSubjects.filter((cs) => cs.yearId === yearId && db.classes.some((c) => c.id === cs.classId && c.schoolId === schoolId)).length;
