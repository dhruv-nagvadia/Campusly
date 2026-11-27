import { scopeCovers, type ClassKey, type LeaderScope } from '@/domain/school';
import { circularAccess, roleLabel, type CirCaller } from './circularAccess';
import { staffOfPerson } from './leaveService';
import type { MockDb, SchoolRecord, StaffRecord } from './db';

/**
 * Who may do what with chat (Flow 14a-4, CH3, CH15, CH18, CHD13, CHD22): a teacher writes in own threads; the Principal, Vice Principal,
 * Coordinator and Section Head oversee (the last two inside their scope); the Principal alone reads the whole access log and downloads a thread.
 * Trustees, the Administrative Officer, accountants and every other role have no chat. A parent or student on a staff route, and staff on a parent
 * route, are refused by the handler before these predicates run.
 */

export type LeaderRole = 'principal' | 'vice_principal' | 'coordinator' | 'section_head';

export interface LeaderAccess {
  role: LeaderRole;
  roleText: string;
  personId: string;
  personName: string;
  /** The leader's own staff record: a leader who teaches in a thread cannot review it (CH18). */
  staffId: string | null;
  /** Null: the whole school (the Principal, and a Vice Principal without a saved scope). */
  scope: LeaderScope | null;
}

/** The teacher of a school workspace: the person and the staff record. Null for any other role. */
export function teacherAccess(c: CirCaller, school: SchoolRecord): { staff: StaffRecord } | null {
  if (c.kind !== 'school' || c.assignment.roleKey !== 'teacher') return null;
  const a = circularAccess(c, school);
  const staff = a.staffId ? c.db.staff.find((s) => s.id === a.staffId) : undefined;
  return staff && staff.status !== 'left' ? { staff } : null;
}

const LEADER_ROLES: readonly string[] = ['principal', 'vice_principal', 'coordinator', 'section_head'];

/** The oversight roles. A Coordinator or Section Head without a leader record has no scope and so no oversight. */
export function leaderAccess(c: CirCaller, school: SchoolRecord): LeaderAccess | null {
  if (c.kind !== 'school' || !LEADER_ROLES.includes(c.assignment.roleKey)) return null;
  const a = circularAccess(c, school);
  const role = c.assignment.roleKey as LeaderRole;
  if ((role === 'coordinator' || role === 'section_head') && !a.scope) return null;
  const scope = role === 'principal' ? null : a.scope;
  return { role, roleText: roleLabel(role), personId: c.person.id, personName: c.person.name, staffId: a.staffId ?? staffOfPerson(c.db, school.id, c.person.id)?.id ?? null, scope };
}

export const coversClass = (a: LeaderAccess, key: ClassKey | undefined): boolean => (a.scope === null ? true : !!key && scopeCovers(a.scope, key));
export const isPrincipal = (a: LeaderAccess): boolean => a.role === 'principal';
export const canReopen = (a: LeaderAccess): boolean => a.role === 'principal' || a.role === 'vice_principal';
export const canReadLog = isPrincipal;
export const canDownload = isPrincipal;
export const canSeeSettings = (a: LeaderAccess): boolean => a.role === 'principal' || a.role === 'vice_principal';

export const classKeyOfStudent = (db: MockDb, studentId: string, yearId: string): ClassKey | undefined => {
  const en = db.enrolments.find((e) => e.studentId === studentId && e.yearId === yearId);
  return en ? db.classes.find((c) => c.id === en.classId)?.key : undefined;
};
