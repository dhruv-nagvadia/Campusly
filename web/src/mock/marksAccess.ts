import type { CirCaller } from './circularAccess';
import type { SchoolRecord } from './db';
import { examAccess, inScope, type ExamAccess, type ExamKind } from './examAccess';

/**
 * Who may do what with marks entry (Flow 15b-1, section 19.2). The exam cell is the one of 15a (`examAccess`): the Principal and the Vice Principal for
 * every class, a Coordinator or Section Head and a named member inside their groups. A teacher reaches the sheets of the divisions taught (the owner is
 * worked out per sheet); the class teacher of a division reads it. The Administrative Officer (not a named member) and a Trustee read progress only,
 * and the Administrative Officer never sees averages or flags. Everybody else has no access: `marksAccess` returns null.
 */

export interface MarksAccess {
  exam: ExamAccess;
  kind: ExamKind;
  personId: string;
  personName: string;
  staffId: string | null;
  /** Exam cell: the Principal, the Vice Principal, a leader inside the scope and a named member (they may open, enter on behalf and send back). */
  cell: boolean;
  /** The Principal and the Vice Principal see every class. */
  all: boolean;
  /** Averages, highest and the Check flag are shown (everyone but office staff). */
  seeAverages: boolean;
  /** Divisions the person is class teacher or co-class teacher of today. */
  ownDivisions: Map<string, 'class' | 'co'>;
}

const CELL_KINDS: readonly ExamKind[] = ['principal', 'vice_principal', 'leader', 'member'];

export function marksAccess(c: CirCaller, school: SchoolRecord): MarksAccess | null {
  const exam = examAccess(c, school);
  if (!exam) return null;
  const own = new Map<string, 'class' | 'co'>();
  if (exam.staffId) {
    for (const r of c.db.classTeachers) {
      if (r.staffId !== exam.staffId || r.from > c.today || (r.to && r.to <= c.today)) continue;
      own.set(r.divisionId, r.role === 'class' || own.get(r.divisionId) === 'class' ? 'class' : 'co');
    }
  }
  return {
    exam,
    kind: exam.kind,
    personId: exam.personId,
    personName: exam.personName,
    staffId: exam.staffId,
    cell: CELL_KINDS.includes(exam.kind),
    all: exam.kind === 'principal' || exam.kind === 'vice_principal',
    seeAverages: exam.kind !== 'office',
    ownDivisions: own,
  };
}

/** The exam cell covers the exam group (the Principal and Vice Principal always do). */
export const cellCovers = (a: MarksAccess, groupId: string): boolean => a.cell && inScope(a.exam, groupId);

/** Reads the progress board: the exam cell, the Administrative Officer and a Trustee. A teacher uses "My marks entry". */
export const readsProgress = (a: MarksAccess): boolean => a.cell || a.kind === 'office' || a.kind === 'trustee';

/** Staff members who may have sheets of their own or a division: everyone but a Trustee. */
export const hasStaffRecord = (a: MarksAccess): boolean => a.staffId !== null;
