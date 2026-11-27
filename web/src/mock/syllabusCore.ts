import type { YearStatusKey } from '@/api/dto/syllabus';
import type { TeachCalendar } from '@/domain/syllabus';
import { weekdaysOf } from '@/domain/academic';
import { streamLabel } from '@/domain/boardPack';
import { classIndex, scopeCovers, type ClassKey } from '@/domain/school';
import { plainWeekOf } from '@/domain/timetable';
import type { AcademicYearRecord, ChapterPlanRecord, ClassRecord, DivisionRecord, MockDb, PlanLockRecord, StaffRecord, SubjectAllocationRecord, SyllabusChapterRecord, SyllabusRecord, SyllabusUnitRecord } from './db';
import { staffName, staffOfPerson } from './leaveService';
import { classText, divisionLabel, entriesOf, publishedOf, rulesOf as timetableRulesOf, ttDayOf } from './timetableService';

/**
 * Data lookups of Flow 14c-1 (no access rules here): the working year, the class subjects a syllabus can exist for, the divisions that take a
 * subject, who is allotted today, the calendar of teaching dates and the periods that exist. Rules of who may do what are in syllabusAccess.ts.
 */

export const DAY = 86_400_000;

/* ---------- years ---------- */

/** The year the syllabus screens work in: the Current year, else the next Upcoming one, else the latest Closed one. */
export function workYear(db: MockDb, schoolId: string): AcademicYearRecord | undefined {
  const own = db.academicYears.filter((y) => y.schoolId === schoolId);
  return (
    own.find((y) => y.status === 'current') ??
    own.filter((y) => y.status === 'upcoming').sort((a, b) => a.start.localeCompare(b.start))[0] ??
    own.filter((y) => y.status === 'closed').sort((a, b) => b.start.localeCompare(a.start))[0]
  );
}

export const yearKeyOf = (y: Pick<AcademicYearRecord, 'status'>): YearStatusKey => y.status;
export const yearEditable = (y: Pick<AcademicYearRecord, 'status' | 'reopen'>): boolean => y.status !== 'closed' || !!y.reopen;
export const YEAR_CLOSED_LINE = 'This year is closed.';
export const yearReasonOf = (y: Pick<AcademicYearRecord, 'status' | 'reopen'>): string | null => (yearEditable(y) ? null : YEAR_CLOSED_LINE);

export const yearOfId = (db: MockDb, id: string): AcademicYearRecord | undefined => db.academicYears.find((y) => y.id === id);

/* ---------- calendar ---------- */

export function teachCalendar(db: MockDb, year: AcademicYearRecord): TeachCalendar {
  const holidays = new Map<string, string>();
  for (const h of db.holidays) if (h.yearId === year.id) holidays.set(h.date, h.name);
  const noTeaching = new Map<string, string>();
  for (const e of db.schoolEvents) if (e.yearId === year.id && e.noTeaching) noTeaching.set(e.date, e.name);
  return { workingDays: year.workingDays, saturdayRule: year.saturdayRule, holidays, noTeaching, exams: new Map() };
}

/* ---------- classes, class subjects, divisions ---------- */

export const classOfId = (db: MockDb, schoolId: string, classId: string | undefined): ClassRecord | undefined => db.classes.find((c) => c.id === classId && c.schoolId === schoolId);
export const classLabelOf = (cls: Pick<ClassRecord, 'key'>): string => classText(cls);

export interface ClassSlot {
  stream: string;
  subjectId: string;
  /** Periods per week of the class in this subject. */
  periods: number;
}

/** Every subject a syllabus can exist for in a class: its class subjects (per stream) and the subjects of its elective groups. */
export function classSlots(db: MockDb, cls: ClassRecord): ClassSlot[] {
  const out: ClassSlot[] = [];
  const seen = new Set<string>();
  for (const cs of db.classSubjects.filter((x) => x.classId === cls.id)) {
    const k = `${cs.stream}|${cs.subjectId}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ stream: cs.stream, subjectId: cs.subjectId, periods: cs.periods });
  }
  for (const g of db.electiveGroups.filter((x) => x.classId === cls.id)) {
    for (const subjectId of g.subjectIds) {
      const k = `${g.stream}|${subjectId}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ stream: g.stream, subjectId, periods: g.periods });
    }
  }
  return out;
}

export const slotOfClass = (db: MockDb, cls: ClassRecord, subjectId: string, stream: string): ClassSlot | undefined => classSlots(db, cls).find((s) => s.subjectId === subjectId && s.stream === stream);

export const streamLabelOf = (cls: Pick<ClassRecord, 'board'>, stream: string): string | null => (stream ? streamLabel(cls.board, stream) || stream : null);

export function divisionsOfSlot(db: MockDb, cls: ClassRecord, stream: string): DivisionRecord[] {
  return db.divisions.filter((d) => d.classId === cls.id && (d.stream ?? '') === stream).sort((a, b) => a.name.localeCompare(b.name));
}

export const divisionLabelOfRec = (db: MockDb, d: DivisionRecord): string => {
  const cls = db.classes.find((c) => c.id === d.classId);
  return cls ? divisionLabel(cls, d.name) : d.name;
};

/** Periods per week of one subject in one division: its own override, else the class's. */
export function periodsPerWeek(db: MockDb, d: DivisionRecord, subjectId: string): number {
  const own = db.divisionOverrides.find((o) => o.divisionId === d.id && o.subjectId === subjectId);
  if (own) return own.periods;
  const cls = db.classes.find((c) => c.id === d.classId);
  const slot = cls ? slotOfClass(db, cls, subjectId, d.stream ?? '') : undefined;
  return slot?.periods ?? 0;
}

/* ---------- who teaches ---------- */

const PART_ORDER: Record<string, number> = { whole: 0, theory: 1, practical: 2 };
const isOn = (r: { from: string; to?: string }, date: string): boolean => r.from <= date && (!r.to || r.to >= date);

/** Allocation rows of a division-subject in force on a date (whole subject first, then theory and practical). */
export function allocationsOn(db: MockDb, divisionId: string, subjectId: string, date: string): SubjectAllocationRecord[] {
  return db.subjectAllocations.filter((r) => r.divisionId === divisionId && r.subjectId === subjectId && isOn(r, date)).sort((a, b) => (PART_ORDER[a.part] ?? 0) - (PART_ORDER[b.part] ?? 0));
}

export function allottedStaff(db: MockDb, divisionId: string, subjectId: string, date: string): StaffRecord[] {
  const out: StaffRecord[] = [];
  for (const r of allocationsOn(db, divisionId, subjectId, date)) {
    const s = db.staff.find((x) => x.id === r.staffId);
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

export interface TeacherRef {
  id: string;
  personId: string;
  name: string;
}

export function teacherOf(db: MockDb, divisionId: string, subjectId: string, date: string): TeacherRef | null {
  const s = allottedStaff(db, divisionId, subjectId, date)[0];
  return s ? { id: s.id, personId: s.personId, name: staffName(db, s) } : null;
}

/** The person is allotted to the division-subject on the date (any part, Q20). */
export function personAllotted(db: MockDb, schoolId: string, personId: string, divisionId: string, subjectId: string, date: string): boolean {
  const staff = staffOfPerson(db, schoolId, personId);
  return !!staff && allocationsOn(db, divisionId, subjectId, date).some((r) => r.staffId === staff.id);
}

/** The division-subjects (division, subject) a person is allotted to on a date, in a year. */
export function allotmentsOfPerson(db: MockDb, schoolId: string, personId: string, yearId: string, date: string): { division: DivisionRecord; subjectId: string }[] {
  const staff = staffOfPerson(db, schoolId, personId);
  if (!staff) return [];
  const seen = new Set<string>();
  const out: { division: DivisionRecord; subjectId: string }[] = [];
  for (const r of db.subjectAllocations) {
    if (r.yearId !== yearId || r.staffId !== staff.id || !isOn(r, date)) continue;
    const key = `${r.divisionId}|${r.subjectId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const division = db.divisions.find((d) => d.id === r.divisionId);
    if (division) out.push({ division, subjectId: r.subjectId });
  }
  return out.sort((a, b) => classIndex(db.classes.find((c) => c.id === a.division.classId)?.key ?? '1') - classIndex(db.classes.find((c) => c.id === b.division.classId)?.key ?? '1') || a.division.name.localeCompare(b.division.name));
}

/** Distinct people allotted to any division of the slot today: they are told about a publish or a change. */
export function teacherPeopleOfSlot(db: MockDb, cls: ClassRecord, stream: string, subjectId: string, date: string): string[] {
  const out: string[] = [];
  for (const d of divisionsOfSlot(db, cls, stream)) for (const s of allottedStaff(db, d.id, subjectId, date)) if (!out.includes(s.personId)) out.push(s.personId);
  return out;
}

/** Coordinators and Section Heads whose scope covers the class, and the Vice Principals, today (people). */
export function leadersCovering(db: MockDb, schoolId: string, key: ClassKey, today: string): string[] {
  const out: string[] = [];
  for (const l of db.leaders) {
    if (l.schoolId !== schoolId || l.since > today || (l.until && l.until <= today)) continue;
    const covers = l.role === 'vice_principal' || ((l.role === 'coordinator' || l.role === 'section_head') && scopeCovers(l.scope, key));
    if (covers && !out.includes(l.personId)) out.push(l.personId);
  }
  return out;
}

/* ---------- syllabi ---------- */

export const syllabusById = (db: MockDb, schoolId: string, id: string | undefined): SyllabusRecord | undefined => db.syllabi.find((s) => s.id === id && s.schoolId === schoolId);

export const syllabusOfSlot = (db: MockDb, yearId: string, classId: string, stream: string, subjectId: string): SyllabusRecord | undefined =>
  db.syllabi.find((s) => s.yearId === yearId && s.classId === classId && s.stream === stream && s.subjectId === subjectId);

export const activeChapters = (s: SyllabusRecord): { unit: SyllabusUnitRecord; chapter: SyllabusChapterRecord }[] =>
  s.units.flatMap((unit) => unit.chapters.filter((c) => c.status === 'active').map((chapter) => ({ unit, chapter })));

/** Running chapter number across the whole syllabus, Dropped chapters counted (a number never changes when a chapter is dropped). */
export function chapterNumbers(s: SyllabusRecord): Map<string, number> {
  const out = new Map<string, number>();
  let n = 0;
  for (const u of s.units) for (const c of u.chapters) out.set(c.id, (n += 1));
  return out;
}

/* ---------- a division's chapter order (R15) ---------- */

/**
 * The chapters of a division in its own order: the class order unless the division saved an order of its own; a chapter added later (no row)
 * is placed after the chapter that precedes it in the class order.
 */
export function orderedChapters(chapters: readonly SyllabusChapterRecord[], rows: readonly ChapterPlanRecord[]): SyllabusChapterRecord[] {
  const own = rows.some((r) => r.own);
  if (!own) return [...chapters];
  const rowOf = new Map(rows.map((r) => [r.chapterId, r]));
  const classPos = new Map(chapters.map((c, i) => [c.id, i]));
  const result = chapters
    .filter((c) => rowOf.has(c.id))
    .sort((a, b) => (rowOf.get(a.id)?.order ?? 0) - (rowOf.get(b.id)?.order ?? 0) || (classPos.get(a.id) ?? 0) - (classPos.get(b.id) ?? 0));
  for (const [i, c] of chapters.entries()) {
    if (rowOf.has(c.id)) continue;
    const prev = chapters.slice(0, i).reverse().find((p) => result.includes(p));
    result.splice(prev ? result.indexOf(prev) + 1 : 0, 0, c);
  }
  return result;
}

export const rowsOf = (db: MockDb, syllabusId: string, divisionId: string, subjectId: string): ChapterPlanRecord[] =>
  db.chapterPlans.filter((r) => r.syllabusId === syllabusId && r.divisionId === divisionId && r.subjectId === subjectId);

/* ---------- locks ---------- */

export const locksOfSlot = (db: MockDb, yearId: string, classId: string, stream: string, subjectId: string): PlanLockRecord[] =>
  db.planLocks.filter((l) => l.yearId === yearId && l.classId === classId && l.stream === stream && l.subjectId === subjectId);

/** A lock covers a chapter when it is a whole-year lock or its term is the term of the chapter's unit. */
export const lockCovers = (locks: readonly PlanLockRecord[], unit: Pick<SyllabusUnitRecord, 'termId'>): boolean => locks.some((l) => l.termId === null || l.termId === unit.termId);

/* ---------- periods that exist (R12) ---------- */

/**
 * Periods the division has in the subject on the given teaching dates. With a published timetable the real cells are counted by weekday
 * (Week A and B respected); without one the periods per week are shared evenly over the school's teaching weekdays.
 */
export function availablePeriods(db: MockDb, schoolId: string, year: AcademicYearRecord, d: DivisionRecord, subjectId: string, dates: readonly string[]): number {
  const ppw = periodsPerWeek(db, d, subjectId);
  if (ppw <= 0 || dates.length === 0) return 0;
  const version = publishedOf(db, d.id).pop();
  const cells = version ? entriesOf(db, version.id).filter((e) => e.subjectId === subjectId) : [];
  if (cells.length > 0) {
    const rules = timetableRulesOf(db, schoolId).rules;
    const cls = db.classes.find((c) => c.id === d.classId);
    const group = cls && Number(cls.key) > 5 ? 'upper' : 'primary';
    let n = 0;
    for (const date of dates) {
      const day = ttDayOf(date);
      if (!day) continue;
      const week = rules.alternate[group] && rules.weekAStart ? plainWeekOf(date, rules.weekAStart) : null;
      n += cells.filter((e) => e.day === day && (e.week === 'both' || week === null || e.week === week)).length;
    }
    return n;
  }
  const weekdays = weekdaysOf(year.workingDays).length + (year.saturdayRule === 'all_off' ? 0 : 1);
  return Math.round((ppw * dates.length) / Math.max(1, weekdays));
}
