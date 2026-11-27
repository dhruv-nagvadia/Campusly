import type { PaperCheck } from '@/domain/examSchedule';
import { checkPapers } from '@/domain/examSchedule';
import { dayKindOf } from '@/domain/academic';
import { classIndex, type ClassKey } from '@/domain/school';
import { fullName } from '@/domain/students';
import { id } from '@/lib/ids';
import { teachersOf } from './attendanceService';
import type { AcademicYearRecord, ClassRecord, EnrolmentRecord, ExamDateSheetRecord, ExamPaperRecord, ExamRecord, MockDb, StudentRecord } from './db';
import { settingsOf } from './examCore';
import { divisionLabelOf } from './studentRules';

/**
 * Shared lookups of the date sheet, hall tickets and the family Exams tab (Flow 15a-2): the publication row of a class, the papers of a class, the
 * non-teaching test of a date, the checks of a class, the families and students of a class, and the people of a class. No access rules here.
 */

export const DAY_MS = 86_400_000;

export const sheetOf = (db: MockDb, examId: string, classId: string): ExamDateSheetRecord | undefined => db.examDateSheets.find((s) => s.examId === examId && s.classId === classId);

export function ensureSheet(db: MockDb, e: ExamRecord, classId: string, now: number): ExamDateSheetRecord {
  let s = sheetOf(db, e.id, classId);
  if (!s) {
    s = { id: id('exs'), schoolId: e.schoolId, examId: e.id, classId, status: 'draft', version: 0, allowTwo: false, updatedAt: now };
    db.examDateSheets.push(s);
  }
  return s;
}

export const classById = (db: MockDb, classId: string): ClassRecord | undefined => db.classes.find((c) => c.id === classId);
export const subjectNameOf = (db: MockDb, subjectId: string): string => db.subjects.find((s) => s.id === subjectId)?.name ?? subjectId;
export const yearOfExam = (db: MockDb, e: ExamRecord): AcademicYearRecord | undefined => db.academicYears.find((y) => y.id === e.yearId);

/** The papers of one class in the order of the exam's own list (class subject order). */
export const papersOfClass = (e: ExamRecord, classId: string): ExamPaperRecord[] => e.papers.filter((p) => p.classId === classId && p.kind === 'marks');
export const datedOfClass = (e: ExamRecord, classId: string): ExamPaperRecord[] => papersOfClass(e, classId).filter((p) => !!p.date);

export function firstLast(e: ExamRecord, classId?: string): { first: string; last: string } | null {
  const dates = e.papers.filter((p) => (!classId || p.classId === classId) && p.date).map((p) => p.date as string).sort();
  const first = dates[0];
  const last = dates[dates.length - 1];
  return first && last ? { first, last } : null;
}

/** Sort key of a paper: date, then start, then its place in the list. */
export const byDate = (a: ExamPaperRecord, b: ExamPaperRecord): number => (a.date ?? '9999').localeCompare(b.date ?? '9999') || (a.start ?? '').localeCompare(b.start ?? '');

/* ---------- non-teaching days (R17) ---------- */

/** Why the school does not work on a date: "Holiday: Diwali", "Weekly off", "No teaching: Sports Day"; null for a working day. */
export function dayOffFor(db: MockDb, y: AcademicYearRecord): (date: string) => string | null {
  const holidays = new Map(db.holidays.filter((h) => h.yearId === y.id).map((h) => [h.date, h.name]));
  const events = new Map(db.schoolEvents.filter((v) => v.yearId === y.id && v.noTeaching).map((v) => [v.date, v.name]));
  return (date) => {
    const k = dayKindOf(date, y.workingDays, y.saturdayRule);
    if (k.kind !== 'working') return k.label === 'Weekly off' ? 'Weekly off' : `Day off: ${k.label}`;
    const h = holidays.get(date);
    if (h) return `Holiday: ${h}`;
    const ev = events.get(date);
    if (ev) return `No teaching: ${ev}`;
    return null;
  };
}

/* ---------- teachers of a paper ---------- */

/** The staff allotted to the subject in the divisions of the class today (any part). */
export function allottedStaff(db: MockDb, e: ExamRecord, p: ExamPaperRecord, today: string): string[] {
  const y = yearOfExam(db, e);
  const divisions = new Set(db.divisions.filter((d) => d.classId === p.classId && (p.stream === '' || !d.stream || d.stream === p.stream)).map((d) => d.id));
  const out: string[] = [];
  for (const a of db.subjectAllocations) {
    if (a.yearId !== e.yearId || a.subjectId !== p.subjectId || !divisions.has(a.divisionId)) continue;
    const live = y?.status === 'current' ? a.from <= today && (!a.to || a.to > today) : !a.to;
    if (live && !out.includes(a.staffId)) out.push(a.staffId);
  }
  return out;
}

export function teacherTextOf(db: MockDb, staffIds: readonly string[]): string {
  const names = staffIds.map((sid) => db.staff.find((s) => s.id === sid)).map((st) => (st ? db.people.find((p) => p.id === st.personId)?.name : undefined)).filter((n): n is string => !!n);
  if (names.length === 0) return 'No teacher allotted';
  return names.length <= 2 ? names.join(', ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}

/** Divisions of a class whose class teacher or co-class teacher is this staff member today. */
export function ownDivisionIds(db: MockDb, classId: string, staffId: string, today: string): string[] {
  return db.divisions
    .filter((d) => d.classId === classId)
    .filter((d) => {
      const t = teachersOf(db, d, today);
      return t.cls?.id === staffId || t.co.some((c) => c.id === staffId);
    })
    .map((d) => d.id);
}

/* ---------- checks of a class ---------- */

export function classChecks(db: MockDb, e: ExamRecord, papers: readonly ExamPaperRecord[], today: string, allowTwo: boolean): Record<string, PaperCheck[]> {
  const y = yearOfExam(db, e);
  if (!y) return {};
  return checkPapers(
    papers.map((p) => ({ id: p.id, subject: subjectNameOf(db, p.subjectId), date: p.date ?? null, start: p.start ?? null, end: p.end ?? null, noTeacher: allottedStaff(db, e, p, today).length === 0 })),
    { dayOff: dayOffFor(db, y), yearStart: y.start, yearEnd: y.end, exam: { from: e.from, to: e.to }, allowTwo },
  );
}

/* ---------- people ---------- */

export const studentsSeeFrom = (db: MockDb, schoolId: string): ClassKey => settingsOf(db, schoolId).studentFromClass;
export const studentsSee = (db: MockDb, schoolId: string, classKey: ClassKey): boolean => classIndex(classKey) >= classIndex(studentsSeeFrom(db, schoolId));

/** Active or detained students of a class in the year, with their enrolment, in roll then name order. */
export function enrolledIn(db: MockDb, e: ExamRecord, classId: string): { st: StudentRecord; en: EnrolmentRecord }[] {
  const out: { st: StudentRecord; en: EnrolmentRecord }[] = [];
  const students = new Map(db.students.filter((s) => s.schoolId === e.schoolId).map((s) => [s.id, s]));
  for (const en of db.enrolments) {
    if (en.schoolId !== e.schoolId || en.yearId !== e.yearId || en.classId !== classId || (en.status !== 'active' && en.status !== 'detained')) continue;
    const st = students.get(en.studentId);
    if (st) out.push({ st, en });
  }
  return out.sort((a, b) => (a.en.roll ?? 9999) - (b.en.roll ?? 9999) || fullName(a.st).localeCompare(fullName(b.st)));
}

export const divisionName = (db: MockDb, divisionId: string | undefined | null): string => (divisionId ? divisionLabelOf(db, divisionId) ?? '' : '');

