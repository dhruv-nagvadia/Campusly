import { LP_TEXTS } from '@/domain/lessonPlan';
import { scopeCovers, type ClassKey } from '@/domain/school';
import { ALERT_ROLE_LABELS } from '@/domain/syllabusProgress';
import type { LeaderRecord, MockDb, SchoolRecord } from './db';
import { isBuilderRole, isTrustee, type SylAccess } from './syllabusAccess';

/**
 * Who reviews, who reads and who decides lesson plans (Flow 14c-3, R28, R35, D3, D4, section 20 rule 5). The approvals engine is not used: the
 * rule "a person never decides their own plan" lives in `reviewersOf`, like `approversFor` of the circulars.
 */

const activeOn = (a: { startsOn: string; endsOn?: string }, today: string): boolean => a.startsOn <= today && (!a.endsOn || a.endsOn >= today);

export const activeLeaders = (db: MockDb, schoolId: string, today: string): LeaderRecord[] => db.leaders.filter((l) => l.schoolId === schoolId && l.since <= today && (!l.until || l.until > today));

const peopleWithRole = (db: MockDb, school: SchoolRecord, role: string, today: string): string[] => [
  ...new Set(db.assignments.filter((a) => a.roleKey === role && a.schoolId === school.id && activeOn(a, today)).map((a) => a.personId)),
];

export const principalsOf = (db: MockDb, school: SchoolRecord, today: string): string[] => peopleWithRole(db, school, 'principal', today);

export function vicePrincipalsOf(db: MockDb, school: SchoolRecord, today: string): string[] {
  const fromLeaders = activeLeaders(db, school.id, today).filter((l) => l.role === 'vice_principal').map((l) => l.personId);
  return [...new Set([...fromLeaders, ...peopleWithRole(db, school, 'vice_principal', today)])];
}

/** Coordinators and Section Heads (leader records in force) whose scope covers at least one of the classes. */
export function leadersInScope(db: MockDb, school: SchoolRecord, keys: readonly ClassKey[], today: string): string[] {
  return [...new Set(activeLeaders(db, school.id, today).filter((l) => (l.role === 'coordinator' || l.role === 'section_head') && keys.some((k) => scopeCovers(l.scope, k))).map((l) => l.personId))];
}

/** Persons who are not asked for a lesson plan whatever the setting: Principal, Vice Principal, Administrative Officer (Q2, Q12, Q33). */
export function isExemptPerson(db: MockDb, school: SchoolRecord, personId: string, today: string): boolean {
  return (
    principalsOf(db, school, today).includes(personId) ||
    vicePrincipalsOf(db, school, today).includes(personId) ||
    peopleWithRole(db, school, 'administrative_officer', today).includes(personId)
  );
}

/**
 * The people who may decide the plan of an author whose blocks cover these classes (R28): the Coordinators and Section Heads whose scope covers a
 * class, the Vice Principal and the Principal, the author removed. A Coordinator's or Section Head's own plan goes to the Vice Principal and the
 * Principal; a Vice Principal's to the Principal; the Principal's own plan has no reviewer in the school (Q12).
 */
export function reviewersOf(db: MockDb, school: SchoolRecord, authorPersonId: string, keys: readonly ClassKey[], today: string): string[] {
  const principals = principalsOf(db, school, today);
  const vice = vicePrincipalsOf(db, school, today);
  let ids: string[];
  if (principals.includes(authorPersonId)) ids = [];
  else if (vice.includes(authorPersonId)) ids = principals;
  else if (activeLeaders(db, school.id, today).some((l) => l.personId === authorPersonId && (l.role === 'coordinator' || l.role === 'section_head'))) ids = [...vice, ...principals];
  else ids = [...leadersInScope(db, school, keys, today), ...vice, ...principals];
  return [...new Set(ids)].filter((i) => i !== authorPersonId);
}

/* ---------- the caller ---------- */

/** Principal, Vice Principal, Coordinator or Section Head with a scope: the people who open the review list. */
export const canOpenReview = (a: SylAccess): boolean => isBuilderRole(a);
export const isWholeSchoolReviewer = (a: SylAccess): boolean => a.kind === 'school' && (a.role === 'principal' || a.role === 'vice_principal');

export const roleTextOf = (a: SylAccess): string => ALERT_ROLE_LABELS[a.role] ?? 'Staff';

/** The caller may read a plan of this author: the author, the Principal and the Vice Principal, a Trustee, a reviewer of its classes. */
export function canReadPlan(db: MockDb, school: SchoolRecord, a: SylAccess, authorPersonId: string, keys: readonly ClassKey[], today: string): boolean {
  if (isTrustee(a)) return true;
  if (a.personId === authorPersonId) return true;
  if (isWholeSchoolReviewer(a)) return true;
  return canOpenReview(a) && reviewersOf(db, school, authorPersonId, keys, today).includes(a.personId);
}

/** The caller is a reviewer of this plan (may approve and return), never the author. */
export function isReviewerOf(db: MockDb, school: SchoolRecord, a: SylAccess, authorPersonId: string, keys: readonly ClassKey[], today: string): boolean {
  if (isTrustee(a) || a.personId === authorPersonId || !canOpenReview(a)) return false;
  return reviewersOf(db, school, authorPersonId, keys, today).includes(a.personId);
}

export const TRUSTEE_DECIDE = LP_TEXTS.trusteeDecide;
export const NOT_A_REVIEWER = 'Your role cannot review lesson plans.';
