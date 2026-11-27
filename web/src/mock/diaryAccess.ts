import { postablePairs, type Pair } from '@/domain/diary';
import { scopeCovers, type ClassKey, type LeaderScope } from '@/domain/school';
import { circularAccess, type CirAccess, type CirCaller } from './circularAccess';
import type { DivisionRecord, HomeworkRecord, MockDb, SchoolRecord } from './db';

/**
 * Who may do what with homework and classwork (Flow 14b-I, HW1, HW9, HW10, HW13, HW15, HW17): one function, `diaryAccess`, like the other
 * flows, and the predicates that read it. Hidden or disabled with a reason, never silent. A homework the caller may not see answers 404.
 */

export type DiaryCaller = CirCaller;

export interface DiaryAccess extends CirAccess {
  /** The division and subject pairs the person holds today: an allocation, or a period they cover today (BR-30-09). */
  pairs: Pair[];
}

/** The teacher + division + subject pairs of a staff member on a date; the same helper the Syllabus flow (14c) reads. */
export function pairsOf(db: MockDb, school: SchoolRecord, staffId: string | null, date: string): Pair[] {
  if (!staffId) return [];
  const year = db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  if (!year) return [];
  return postablePairs(
    {
      allocations: db.subjectAllocations.filter((a) => a.yearId === year.id && a.staffId === staffId),
      covers: db.substitutions.filter((s) => s.schoolId === school.id && s.date === date && s.substituteId === staffId),
    },
    staffId,
    date,
  );
}

export function diaryAccess(c: DiaryCaller, s: SchoolRecord): DiaryAccess {
  const base = circularAccess(c, s);
  return { ...base, pairs: base.role === 'teacher' ? pairsOf(c.db, s, base.staffId, c.today) : [] };
}

/* ---------- roles ---------- */

export const isOffice = (a: DiaryAccess): boolean => a.kind === 'school' && (a.role === 'principal' || a.role === 'vice_principal' || a.role === 'administrative_officer');
export const isLeader = (a: DiaryAccess): boolean => a.kind === 'school' && (a.role === 'coordinator' || a.role === 'section_head') && !!a.scope;
export const isTeacher = (a: DiaryAccess): boolean => a.kind === 'school' && a.role === 'teacher' && !!a.staffId;
export const isTrustee = (a: DiaryAccess): boolean => a.kind === 'trust';
/** The Vice Principal is a leader with the whole school as scope. */
export const scopeOf = (a: DiaryAccess): LeaderScope | null => (a.kind === 'school' && a.role === 'vice_principal' ? (a.scope ?? { kind: 'whole' }) : a.scope);

/** The role has a Diary homework page at all (the list, the detail, the Home cards). The Trustee reads the overview only. */
export const canOpenHomework = (a: DiaryAccess): boolean => isOffice(a) || isLeader(a) || isTeacher(a);
/** The overview of the Coordinator, the Section Head, the Vice Principal, the Principal, the Administrative Officer and Trustees. */
export const canOpenOverview = (a: DiaryAccess): boolean => isTrustee(a) || isOffice(a) || isLeader(a);
export const canExportRegister = (a: DiaryAccess): boolean => a.kind === 'school' && (a.role === 'principal' || a.role === 'vice_principal' || isLeader(a));
/** The Principal and the Administrative Officer save the rules. */
export const canSaveRules = (a: DiaryAccess): boolean => a.kind === 'school' && (a.role === 'principal' || a.role === 'administrative_officer');
export const canReadRules = (a: DiaryAccess): boolean => canOpenHomework(a) || isTrustee(a);

export const NO_HOMEWORK_PAGE = 'Your role cannot open homework.';
export const TRUSTEE_OVERVIEW_ONLY = 'Trustees can see the homework overview only.';
export const NOT_A_TEACHER = 'Only a subject teacher can post homework.';
export const NO_PAIRS = 'You are not allocated to a division yet.';
export const RULES_READ_ONLY = 'Only the Principal or the Administrative Officer can change these rules.';

/* ---------- classes and divisions ---------- */

export const classKeyOf = (db: MockDb, d: DivisionRecord): ClassKey | undefined => db.classes.find((c) => c.id === d.classId)?.key;

/** The caller may see the homework of this division at all (HW17): the office everywhere, a leader in scope, a teacher of the division. */
export function canSeeDivision(db: MockDb, a: DiaryAccess, d: DivisionRecord): boolean {
  if (isOffice(a)) return true;
  if (isLeader(a)) {
    const key = classKeyOf(db, d);
    return !!key && scopeCovers(a.scope as LeaderScope, key);
  }
  if (isTeacher(a)) return a.ownDivisions.has(d.id) || a.pairs.some((p) => p.divisionId === d.id);
  return false;
}

/* ---------- one homework ---------- */

const isAuthor = (a: DiaryAccess, hw: HomeworkRecord): boolean => hw.postedByPersonId === a.personId;
const holdsPair = (a: DiaryAccess, hw: HomeworkRecord): boolean => a.pairs.some((p) => p.divisionId === hw.divisionId && p.subjectId === hw.subjectId);

/** Who sees a homework: the author, a teacher of the same division and subject, the class teacher and co-class teacher of the division, a leader in scope, the office. */
export function canSeeHomework(db: MockDb, a: DiaryAccess, hw: HomeworkRecord): boolean {
  const d = db.divisions.find((x) => x.id === hw.divisionId);
  if (!d || a.kind !== 'school') return false;
  if (isOffice(a)) return true;
  if (isLeader(a)) return canSeeDivision(db, a, d);
  if (isTeacher(a)) return isAuthor(a, hw) || holdsPair(a, hw) || a.ownDivisions.has(hw.divisionId);
  return false;
}

/** Review: the author, a teacher allocated to the same division and subject, a covering teacher of the date. The class teacher and leaders read only (HW13). */
export const canReview = (a: DiaryAccess, hw: HomeworkRecord): boolean => isTeacher(a) && (isAuthor(a, hw) || holdsPair(a, hw));
/** Edit: the author only (Q21). */
export const canEditHomework = (a: DiaryAccess, hw: HomeworkRecord): boolean => isTeacher(a) && isAuthor(a, hw);
/** Withdraw: the author, and the Principal on request (logged). */
export const canWithdrawHomework = (a: DiaryAccess, hw: HomeworkRecord): boolean => (isTeacher(a) && isAuthor(a, hw)) || (a.kind === 'school' && a.role === 'principal');
export const isOwn = isAuthor;
