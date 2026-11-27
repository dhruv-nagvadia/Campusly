import type { ExamRecord, MockDb, SchoolRecord } from './db';
import type { ExamX } from './examCore';
import { reconcileDuties } from './examDutyCore';
import { examFor, reconcilePlans } from './examSeatingCore';

/**
 * The reconcile seam of Flow 15a-3 (SE11, DU9): every stored plan and duty of an exam is matched to the sittings the date sheets give now. It runs at every
 * read of a15, a16, a17 and the Home card, before every write of this part, after every date sheet write (`commitClass`) and in the exam jobs.
 */

export function reconcileExam(db: MockDb, school: SchoolRecord, e: ExamRecord, now: number, today: string): void {
  reconcilePlans(db, e, now);
  reconcileDuties(db, school, e, now, today);
}

/** The exams of the Current year (the jobs and the Home card). */
export function reconcileSchool(db: MockDb, school: SchoolRecord, now: number, today: string): void {
  const y = db.academicYears.find((v) => v.schoolId === school.id && v.status === 'current');
  if (!y) return;
  for (const e of db.exams) if (e.schoolId === school.id && e.yearId === y.id) reconcileExam(db, school, e, now, today);
}

/** The exam of a request, after the access check, matched to the date sheets. */
export function openExam(x: ExamX, examId: string | undefined, forDuties = false): ExamRecord {
  const e = examFor(x, examId, forDuties);
  reconcileExam(x.db, x.school, e, x.now, x.today);
  return e;
}
