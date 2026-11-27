import type { DiaryRulesDto } from '@/api/dto/diary';
import type { NoteWriterRole } from '@/api/dto/diaryNotes';
import { scopeCovers, type LeaderScope } from '@/domain/school';
import { teachersOf } from './attendanceService';
import type { DivisionRecord, MockDb, NoteRecord } from './db';
import { classKeyOf, isLeader, isOffice, isTeacher, isTrustee, type DiaryAccess } from './diaryAccess';

/**
 * Who may do what with notes to parents (Flow 14b-II, NT1, NT5, NT7, PV9, BL2, Q32, Q34, Q35): the predicates read the `DiaryAccess` of
 * 14b-I (`diaryAccess`), so there is one place that knows who is a class teacher, a leader or the office. Hidden or disabled with a reason,
 * never silent. A note the caller may not see answers 404.
 */

export const TRUSTEE_NO_NOTES = 'Trustees cannot read notes to parents.';
export const NO_NOTES_PAGE = 'Your role cannot open notes to parents.';
export const NOT_YOUR_DIVISION = 'You can write notes for the students of your own divisions only.';
export const CLASS_TEACHERS_ONLY = 'Only the class teacher and the co-class teacher can write notes in this school.';
export const NOT_A_WRITER = 'Only a teacher can write notes to parents.';
export const NO_DIVISION = 'You are not allocated to a division yet.';
export const HIDDEN_TEXT = 'Notes are visible to the class teacher, coordinators and the office.';
export const CLOSED = 'This year is closed.';
export const SELF_DECIDE = 'You wrote this note. Someone else must approve it.';
export const WITHDRAWN_BY_SCHOOL = 'This note was withdrawn by the school.';

/* ---------- roles ---------- */

export const isPrincipal = (a: DiaryAccess): boolean => a.kind === 'school' && a.role === 'principal';
export const isVice = (a: DiaryAccess): boolean => a.kind === 'school' && a.role === 'vice_principal';
export const isOfficer = (a: DiaryAccess): boolean => a.kind === 'school' && a.role === 'administrative_officer';
/** The roles that have a notes page at all: teachers, leaders and the office. */
export const canOpenNotes = (a: DiaryAccess): boolean => (isTeacher(a) || isLeader(a) || isOffice(a)) && !isTrustee(a);
/** The roles that may be named approvers of a note and so open the Check list. */
export const canOpenCheck = (a: DiaryAccess): boolean => isPrincipal(a) || isVice(a) || isLeader(a);
export const canExportNotes = (a: DiaryAccess): boolean => isPrincipal(a) || isLeader(a);
export const canEditTemplates = (a: DiaryAccess): boolean => a.kind === 'school' && (a.role === 'principal' || a.role === 'coordinator');
export const canBlockNotes = (a: DiaryAccess): boolean => isPrincipal(a) || isOfficer(a);
export const TEMPLATES_READ_ONLY = 'Only the Coordinator or the Principal can change templates.';

/* ---------- writing (NT1) ---------- */

/** The caller's part in a division: the class teacher, the co-class teacher, or a teacher of any subject there. A covering teacher has none (Q20). */
export function writerRole(a: DiaryAccess, divisionId: string): NoteWriterRole | null {
  if (!isTeacher(a)) return null;
  const own = a.ownDivisions.get(divisionId);
  if (own === 'class') return 'class_teacher';
  if (own === 'co') return 'co_class_teacher';
  return a.teachDivisions.has(divisionId) ? 'subject_teacher' : null;
}

/** The rule "Class teachers only" lets the class teacher and the co-class teacher write; "All subject teachers" lets every teacher of the division. */
export function canWriteIn(a: DiaryAccess, rules: Pick<DiaryRulesDto, 'noteWriters'>, divisionId: string): boolean {
  const role = writerRole(a, divisionId);
  if (!role) return false;
  return rules.noteWriters === 'all_subject_teachers' || role !== 'subject_teacher';
}

export const writableDivisionIds = (a: DiaryAccess, rules: Pick<DiaryRulesDto, 'noteWriters'>): string[] => [...a.teachDivisions].filter((id) => canWriteIn(a, rules, id));

/* ---------- reading (PV9) ---------- */

function leaderCovers(db: MockDb, a: DiaryAccess, d: DivisionRecord | undefined): boolean {
  if (!d || !isLeader(a)) return false;
  const key = classKeyOf(db, d);
  return !!key && scopeCovers(a.scope as LeaderScope, key);
}

/** The caller reads every note of this division: its class teacher or co-class teacher, a leader in scope, the Principal, the Vice Principal, the Administrative Officer. */
export function readsDivision(db: MockDb, a: DiaryAccess, d: DivisionRecord | undefined): boolean {
  if (!d || isTrustee(a)) return false;
  if (isOffice(a)) return true;
  if (isLeader(a)) return leaderCovers(db, a, d);
  if (isTeacher(a)) return a.ownDivisions.has(d.id);
  return false;
}

/** Who sees a note: its writer, and whoever reads the division it was written in or the child's division now (Q40). */
export function canSeeNote(db: MockDb, a: DiaryAccess, n: NoteRecord, currentDivision: DivisionRecord | undefined): boolean {
  if (isTrustee(a) || a.kind !== 'school') return false;
  if (n.writerPersonId === a.personId) return true;
  return readsDivision(db, a, db.divisions.find((d) => d.id === n.divisionId)) || readsDivision(db, a, currentDivision);
}

/** The class teacher or co-class teacher of the division, or the leader in scope when it has no class teacher: the people who phone the family. */
export function canPhone(db: MockDb, a: DiaryAccess, d: DivisionRecord | undefined, today: string): boolean {
  if (!d || a.kind !== 'school') return false;
  if (isTeacher(a)) return a.ownDivisions.has(d.id);
  if (isLeader(a) && leaderCovers(db, a, d)) {
    const t = teachersOf(db, d, today);
    return !t.cls && t.co.length === 0;
  }
  return false;
}

/** The writer, the Principal, or a leader in scope withdraws a Sent note (NT7). A note that is not Sent is withdrawn by its writer only. */
export function canWithdrawNote(db: MockDb, a: DiaryAccess, n: NoteRecord): boolean {
  if (a.kind !== 'school') return false;
  if (n.writerPersonId === a.personId) return n.status === 'sent' || n.status === 'awaiting' || n.status === 'returned';
  if (n.status !== 'sent') return false;
  return isPrincipal(a) || leaderCovers(db, a, db.divisions.find((d) => d.id === n.divisionId));
}

/** The student's page Notes tab: the class teacher, leaders in scope, the Vice Principal, the Principal, the Administrative Officer (Q35). */
export function seesStudentNotes(db: MockDb, a: DiaryAccess, d: DivisionRecord | undefined): boolean {
  return readsDivision(db, a, d);
}

/** The behaviour points of a student: staff who are not the office clerk (BL2). The Administrative Officer does not see them. */
export function seesPoints(db: MockDb, a: DiaryAccess, d: DivisionRecord | undefined): boolean {
  if (isOfficer(a)) return false;
  return readsDivision(db, a, d);
}

/** Divisions a person may pick on the class lists: own (class teacher), a leader's scope, or all for the Principal and the Vice Principal. */
export function pickableDivision(db: MockDb, a: DiaryAccess, d: DivisionRecord): boolean {
  if (isTrustee(a) || isOfficer(a)) return false;
  if (isPrincipal(a) || isVice(a)) return true;
  if (isLeader(a)) return leaderCovers(db, a, d);
  if (isTeacher(a)) return a.ownDivisions.has(d.id);
  return false;
}
