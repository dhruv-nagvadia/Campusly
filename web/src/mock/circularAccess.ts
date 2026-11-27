import type { AudienceType, CommunicationRulesDto, SenderRoleKey } from '@/api/dto/communication';
import { ROLE_LABELS, type RoleKey } from '@/domain/roles';
import { classIndex, scopeCovers, scopeLabel, type ClassKey, type LeaderScope } from '@/domain/school';
import type { AssignmentRecord, CircularRecord, DivisionRecord, MockDb, PersonRecord, SchoolRecord } from './db';
import { staffOfPerson } from './leaveService';
import { divisionLabelOf } from './studentRules';

/**
 * Who may do what with circulars (Flow 14a-1, R1, R2, R14, R21, R22, R43): one function, `circularAccess`, like the other flows, and the
 * predicates that read it. Hidden or disabled with a reason, never silent.
 */

export interface CirCaller {
  kind: 'trust' | 'school';
  assignment: AssignmentRecord;
  person: PersonRecord;
  db: MockDb;
  today: string;
}

export interface CirAccess {
  kind: 'trust' | 'school';
  role: string;
  personId: string;
  personName: string;
  staffId: string | null;
  /** Leader scope of a Vice Principal, Coordinator or Section Head. */
  scope: LeaderScope | null;
  /** Divisions the teacher is class teacher or co-class teacher of, today. */
  ownDivisions: Map<string, 'class' | 'co'>;
  /** Divisions the teacher is class teacher of or teaches a subject in, today. */
  teachDivisions: Set<string>;
}

const live = (r: { from: string; to?: string }, today: string): boolean => r.from <= today && (!r.to || r.to > today);

export function circularAccess(c: CirCaller, s: SchoolRecord): CirAccess {
  const base: CirAccess = { kind: c.kind, role: '', personId: c.person.id, personName: c.person.name, staffId: null, scope: null, ownDivisions: new Map(), teachDivisions: new Set() };
  if (c.kind === 'trust') return base;
  const role = c.assignment.roleKey;
  const out: CirAccess = { ...base, role };
  if (role === 'vice_principal' || role === 'coordinator' || role === 'section_head') {
    const lead = c.db.leaders.find((l) => l.schoolId === s.id && l.personId === c.person.id && l.role === role && l.since <= c.today && (!l.until || l.until > c.today));
    return { ...out, scope: lead ? lead.scope : role === 'vice_principal' ? { kind: 'whole' } : null };
  }
  if (role === 'teacher') {
    const staff = staffOfPerson(c.db, s.id, c.person.id);
    const year = c.db.academicYears.find((y) => y.schoolId === s.id && y.status === 'current');
    const own = new Map<string, 'class' | 'co'>();
    const teach = new Set<string>();
    if (staff && year) {
      for (const r of c.db.classTeachers) {
        if (r.yearId !== year.id || r.staffId !== staff.id || !live(r, c.today)) continue;
        own.set(r.divisionId, r.role === 'class' ? 'class' : own.get(r.divisionId) === 'class' ? 'class' : 'co');
        teach.add(r.divisionId);
      }
      for (const a of c.db.subjectAllocations) if (a.yearId === year.id && a.staffId === staff.id && live(a, c.today)) teach.add(a.divisionId);
    }
    return { ...out, staffId: staff?.id ?? null, ownDivisions: own, teachDivisions: teach };
  }
  return { ...out, staffId: staffOfPerson(c.db, s.id, c.person.id)?.id ?? null };
}

/* ---------- roles ---------- */

export const isOffice = (a: CirAccess): boolean => a.kind === 'school' && (a.role === 'principal' || a.role === 'vice_principal' || a.role === 'administrative_officer');
export const isLeaderInScope = (a: CirAccess): boolean => a.kind === 'school' && (a.role === 'coordinator' || a.role === 'section_head') && !!a.scope;
export const isTeacher = (a: CirAccess): boolean => a.kind === 'school' && a.role === 'teacher';
/** The role as the rules know it: a Section Head is taken like a Coordinator in the scope (Q2). */
export function senderKey(a: CirAccess): SenderRoleKey | null {
  if (a.kind !== 'school') return null;
  if (a.role === 'principal' || a.role === 'vice_principal' || a.role === 'administrative_officer') return a.role;
  if (a.role === 'coordinator' || a.role === 'section_head') return 'coordinator';
  return null;
}
export const seesMobiles = (a: CirAccess): boolean => a.kind === 'school' && (a.role === 'principal' || a.role === 'administrative_officer');
export const canRunDue = seesMobiles;
export const canSeeUndelivered = (a: CirAccess): boolean => isOffice(a);
export const canSeeCredits = (a: CirAccess): boolean => a.kind === 'trust' || isOffice(a);
export const canSeeRules = canSeeCredits;
export const canSaveRules = (a: CirAccess): boolean => a.kind === 'school' && a.role === 'principal';
/** Opens the Circulars list: the senders, teachers (own circulars) and trustees. */
export const canOpenList = (a: CirAccess): boolean => a.kind === 'trust' || isOffice(a) || isLeaderInScope(a) || (isTeacher(a) && a.teachDivisions.size > 0) || (a.kind === 'school' && (a.role === 'coordinator' || a.role === 'section_head' || a.role === 'teacher'));

export const NO_LIST = 'Your role cannot open circulars.';
export const TRUSTEE_READ = 'Trustees can read circulars but not send them.';
export const NOT_A_SENDER = 'Your role cannot send circulars.';
export const NO_DIVISION = 'You are not a class teacher or a teacher of a division yet.';

/* ---------- audiences ---------- */

export const classKeyOfDivision = (db: MockDb, d: DivisionRecord): ClassKey | undefined => db.classes.find((c) => c.id === d.classId)?.key;

/** The classes (keys) an audience touches, for the scope check. */
export function classKeysOf(db: MockDb, type: AudienceType, ids: readonly string[]): ClassKey[] {
  if (type === 'class') return ids.map((i) => db.classes.find((c) => c.id === i)?.key).filter((k): k is ClassKey => !!k);
  if (type === 'division') return ids.map((i) => db.divisions.find((d) => d.id === i)).map((d) => (d ? classKeyOfDivision(db, d) : undefined)).filter((k): k is ClassKey => !!k);
  return [];
}

/** Why the person may not send to this audience, or null (R1). */
export function audienceReason(db: MockDb, a: CirAccess, rules: CommunicationRulesDto, type: AudienceType, ids: readonly string[]): string | null {
  if (a.kind === 'trust') return TRUSTEE_READ;
  if (type === 'route') return 'This audience is not available yet.';
  const key = senderKey(a);
  if (type === 'school') return key && rules.wholeSchoolRoles.includes(key) ? null : 'Your role cannot send to all parents.';
  if (type === 'staff') return isOffice(a) ? null : 'Only the Principal, Vice Principal and Administrative Officer can send to staff.';
  if (isOffice(a)) return null;
  if (isLeaderInScope(a)) {
    const scope = a.scope as LeaderScope;
    return classKeysOf(db, type, ids).every((k) => scopeCovers(scope, k)) ? null : `Your scope is ${scopeLabel(scope)}. You can send to classes inside it only.`;
  }
  if (isTeacher(a)) {
    if (type !== 'division') return 'A teacher can write to the parents of own division only.';
    return ids.every((i) => a.teachDivisions.has(i)) ? null : 'You can write to the parents of your own divisions only.';
  }
  return NOT_A_SENDER;
}

/** Why the person cannot open "New circular" at all, or null. */
export function composeReason(a: CirAccess): string | null {
  if (a.kind === 'trust') return TRUSTEE_READ;
  if (isOffice(a) || isLeaderInScope(a)) return null;
  if (isTeacher(a)) return a.teachDivisions.size > 0 ? null : NO_DIVISION;
  return NOT_A_SENDER;
}

export const canMarkEmergency = (a: CirAccess, rules: CommunicationRulesDto): boolean => {
  const key = senderKey(a);
  return !!key && key !== 'coordinator' && rules.emergencyRoles.includes(key);
};

/** A teacher's circular waits for approval when the rule is on; the office and leaders in scope send at once (R24, R26). */
export const needsApproval = (a: CirAccess, rules: CommunicationRulesDto): boolean => isTeacher(a) && rules.teacherApproval;

/* ---------- who sees which circular (R43) ---------- */

export function canSeeCircular(db: MockDb, a: CirAccess, c: CircularRecord): boolean {
  if (a.kind === 'trust') return true;
  if (isOffice(a)) return true;
  if (c.senderPersonId === a.personId) return true;
  if (isLeaderInScope(a) && c.audience.type !== 'staff' && c.audience.type !== 'school') {
    const scope = a.scope as LeaderScope;
    return classKeysOf(db, c.audience.type, c.audience.ids).every((k) => scopeCovers(scope, k));
  }
  return false;
}

/** Withdraw: the sender, and the Principal, Vice Principal and Administrative Officer. */
export const canWithdrawCircular = (a: CirAccess, c: CircularRecord): boolean => c.status === 'sent' && a.kind === 'school' && (isOffice(a) || c.senderPersonId === a.personId);

/** Remind: the office, and a leader for what they may see; the writing teacher asks the office. */
export const canRemindRole = (a: CirAccess, c: CircularRecord, db: MockDb): boolean => !isTeacher(a) && a.kind === 'school' && (isOffice(a) || canSeeCircular(db, a, c));

/* ---------- approvers (R22) ---------- */

export interface Approvers {
  /** Named deciders; empty means the Principal decides by role (step kind principal). */
  personIds: string[];
  names: string[];
  text: string;
}

const activeOn = (a: { startsOn: string; endsOn?: string }, today: string): boolean => a.startsOn <= today && (!a.endsOn || a.endsOn >= today);

/**
 * The people who approve a teacher's circular for these divisions: the Coordinators (and Section Heads) whose leader scope covers the class,
 * the Principal, or both, by the rule; the Principal when no Coordinator is in scope. The writer is never on the list (maker never approves).
 */
export function approversFor(db: MockDb, school: SchoolRecord, rule: CommunicationRulesDto['approver'], divisionIds: readonly string[], writerPersonId: string, today: string): Approvers {
  const keys = classKeysOf(db, 'division', divisionIds);
  const person = (id: string): PersonRecord | undefined => db.people.find((p) => p.id === id);
  const leaders = db.leaders.filter((l) => l.schoolId === school.id && (l.role === 'coordinator' || l.role === 'section_head') && l.since <= today && (!l.until || l.until > today) && l.personId !== writerPersonId && keys.some((k) => scopeCovers(l.scope, k)));
  const coordinators = [...new Set(leaders.map((l) => l.personId))];
  const principals = [...new Set(db.assignments.filter((a) => a.roleKey === 'principal' && a.schoolId === school.id && activeOn(a, today) && a.personId !== writerPersonId).map((a) => a.personId))];
  let ids: string[];
  if (rule === 'principal') ids = principals;
  else if (rule === 'either') ids = [...coordinators, ...principals];
  else ids = coordinators.length > 0 ? coordinators : principals;
  const names = ids.map((i) => person(i)?.name ?? '').filter(Boolean);
  const byRole = rule === 'principal' || (rule === 'coordinator' && coordinators.length === 0);
  return { personIds: byRole ? [] : ids, names, text: byRole ? 'the Principal' : names.join(' or ') };
}

export const roleLabel = (role: string): string => ROLE_LABELS[role as RoleKey] ?? role;

/** "Class teacher, 7-B", "Teacher, 7-B", "Principal". */
export function senderRoleText(db: MockDb, a: CirAccess, type: AudienceType, ids: readonly string[]): string {
  if (!isTeacher(a)) return roleLabel(a.role);
  const first = type === 'division' ? ids[0] : undefined;
  const label = first ? divisionLabelOf(db, first) : null;
  const cls = first && a.ownDivisions.get(first) === 'class';
  return `${cls ? 'Class teacher' : 'Teacher'}${label ? `, ${label}` : ''}`;
}

export const classOrder = (db: MockDb, classId: string): number => {
  const k = db.classes.find((c) => c.id === classId)?.key;
  return k ? classIndex(k) : 99;
};
