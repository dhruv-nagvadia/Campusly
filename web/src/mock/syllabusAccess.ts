import { classIndex, scopeCovers, scopeLabel, type ClassKey, type LeaderScope } from '@/domain/school';
import { NO_TEACHER, OUTSIDE_SCOPE, TRUSTEE_READ } from '@/domain/syllabus';
import type { AssignmentRecord, ClassRecord, MockDb, PersonRecord, SchoolRecord } from './db';
import { staffOfPerson } from './leaveService';

/**
 * Who may do what in the syllabus (Flow 14c-1, R4, R10, R14, brief section 1): one function, `syllabusAccess`, and the predicates that read
 * it. The Principal and the Vice Principal cover the whole school; a Coordinator or Section Head covers the scope of the leader record; a
 * teacher acts on the division-subjects allotted to them (checked per request); the Administrative Officer has no access (decision 11).
 */

export interface SylCaller {
  kind: 'trust' | 'school';
  assignment: AssignmentRecord;
  person: PersonRecord;
  db: MockDb;
  today: string;
}

/** What every service function of the flow receives: the database, the school, the caller, the clock. */
export interface SylX {
  db: MockDb;
  school: SchoolRecord;
  person: PersonRecord;
  acc: SylAccess;
  now: number;
  today: string;
  /** The message of the school lock (archived, suspended, payment stopped) when the school cannot be changed, else null. */
  lock?: string | null;
}

export interface SylAccess {
  kind: 'trust' | 'school';
  role: string;
  personId: string;
  personName: string;
  staffId: string | null;
  /** Whole school for the Principal and the Vice Principal; the leader scope of a Coordinator or Section Head; null for the rest. */
  scope: LeaderScope | null;
}

const WHOLE: LeaderScope = { kind: 'whole' };

export function syllabusAccess(c: SylCaller, s: SchoolRecord): SylAccess {
  const staff = c.kind === 'school' ? staffOfPerson(c.db, s.id, c.person.id) : undefined;
  const out: SylAccess = { kind: c.kind, role: c.kind === 'trust' ? '' : c.assignment.roleKey, personId: c.person.id, personName: c.person.name, staffId: staff?.id ?? null, scope: null };
  if (c.kind === 'trust') return out;
  const role = c.assignment.roleKey;
  if (role === 'principal') return { ...out, scope: WHOLE };
  if (role === 'vice_principal' || role === 'coordinator' || role === 'section_head') {
    const lead = c.db.leaders.find((l) => l.schoolId === s.id && l.personId === c.person.id && l.role === role && l.since <= c.today && (!l.until || l.until > c.today));
    return { ...out, scope: lead ? lead.scope : role === 'vice_principal' ? WHOLE : null };
  }
  return out;
}

/* ---------- roles ---------- */

export const isPrincipal = (a: SylAccess): boolean => a.kind === 'school' && a.role === 'principal';
export const isTrustee = (a: SylAccess): boolean => a.kind === 'trust';
/** A person who builds and decides: the Principal, the Vice Principal, a Coordinator or Section Head with a scope. */
export const isBuilderRole = (a: SylAccess): boolean => a.kind === 'school' && a.scope !== null && ['principal', 'vice_principal', 'coordinator', 'section_head'].includes(a.role);
/** Who may open the planner and the settings: the builders and the Trustees (read). */
export const canOpenPlanner = (a: SylAccess): boolean => isBuilderRole(a) || isTrustee(a);

export const canBuildClass = (a: SylAccess, key: ClassKey): boolean => isBuilderRole(a) && !!a.scope && scopeCovers(a.scope, key);

/** True when the class is inside the scope (a Trustee has no scope: every class is readable). */
export const inScope = (a: SylAccess, key: ClassKey): boolean => isTrustee(a) || canBuildClass(a, key);

export const scopeLineOf = (a: SylAccess): string | null => (isBuilderRole(a) && (a.role === 'coordinator' || a.role === 'section_head') && a.scope ? `Your scope: ${scopeLabel(a.scope)}` : null);

/** Why a builder cannot change this class, or null. */
export function classReason(a: SylAccess, cls: Pick<ClassRecord, 'key'>): string | null {
  if (isTrustee(a)) return TRUSTEE_READ;
  return canBuildClass(a, cls.key) ? null : OUTSIDE_SCOPE;
}

export const classOrder = (db: MockDb, classId: string): number => {
  const k = db.classes.find((c) => c.id === classId)?.key;
  return k ? classIndex(k) : 99;
};

export const NOT_A_BUILDER = 'Your role cannot open the syllabus planner.';
export const ONLY_THE_PRINCIPAL = 'Only the Principal changes these settings.';
export const NO_TEACHER_LINE = NO_TEACHER;
export const onlyTheTeacher = (division: string, subject: string): string => `Only the teacher of ${division} ${subject} sets these dates.`;
