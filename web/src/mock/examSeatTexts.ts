import { seatTextOf } from '@/domain/examSeating';
import type { ExamPaperRecord, ExamRecord, ExamSeatingPlanRecord, MockDb } from './db';

/**
 * The seat text of a student, read from the Final plans of an exam (Flow 15a-3, SE9, SD6, SD19). Low level on purpose: the hall ticket, the family Exams
 * tab and the evening reminder of 15a-2 import this file, and it imports nothing of theirs. Families see a room and a seat only from a Final plan.
 */

/** Does the student take this paper? An elective paper counts only the students who chose it (SE2, R8); any other paper every student of the class. */
export function takesPaper(db: MockDb, e: ExamRecord, studentId: string, p: ExamPaperRecord): boolean {
  const groups = db.electiveGroups.filter((g) => g.yearId === e.yearId && g.classId === p.classId && g.stream === p.stream && g.subjectIds.includes(p.subjectId));
  if (groups.length === 0) return true;
  return db.subjectChoices.some((c) => c.studentId === studentId && c.yearId === e.yearId && groups.some((g) => g.id === c.groupId) && c.subjectIds.includes(p.subjectId));
}

export const livePlansOf = (db: MockDb, examId: string): ExamSeatingPlanRecord[] => db.examSeatingPlans.filter((p) => p.examId === examId && !p.droppedAt);

/** The room and seat of a student in a plan, or undefined. */
export function seatInPlan(plan: ExamSeatingPlanRecord, studentId: string): { roomId: string; roomName: string; seatNo: number | null } | undefined {
  for (const r of plan.rooms) {
    const hit = r.seats.find(([id]) => id === studentId);
    if (hit) return { roomId: r.roomId, roomName: r.name, seatNo: hit[1] };
  }
  return undefined;
}

/** The papers of the plan the student sits (an elective paper only for those who chose it). */
export function planPapersOf(db: MockDb, e: ExamRecord, plan: ExamSeatingPlanRecord, studentId: string, classId: string): ExamPaperRecord[] {
  return e.papers.filter((p) => plan.paperIds.includes(p.id) && p.classId === classId && takesPaper(db, e, studentId, p));
}

/** The seat text of every paper the student sits in the Final plans of the exam, by paper id; undefined when no Final plan seats the student. */
export function finalSeatsOf(db: MockDb, e: ExamRecord, studentId: string): Record<string, string> | undefined {
  const en = db.enrolments.find((v) => v.studentId === studentId && v.yearId === e.yearId && (v.status === 'active' || v.status === 'detained'));
  if (!en) return undefined;
  const out: Record<string, string> = {};
  for (const plan of livePlansOf(db, e.id)) {
    if (plan.status !== 'final') continue;
    const seat = seatInPlan(plan, studentId);
    if (!seat) continue;
    for (const p of planPapersOf(db, e, plan, studentId, en.classId)) out[p.id] = seatTextOf(seat.roomName, seat.seatNo);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
