import { LEADER_ROLE_LABELS, scopeCovers, type ClassKey } from '@/domain/school';
import { circularAccess, type CirCaller } from './circularAccess';
import type { ExamGroupRecord, MockDb, SchoolRecord, StaffRecord } from './db';
import { staffOfPerson } from './leaveService';

/**
 * Who may do what with exams (Flow 15a-1, EX1 to EX3, EXD2): the Principal and the Vice Principal change everything; a Coordinator or Section Head
 * changes the groups whose classes are all inside the leader scope; a staff person named in the exam settings changes the groups chosen there; the
 * Administrative Officer and a Trustee read; a teacher reads the exams of the classes taught. The exam cell is a setting, not a role (EXD2).
 * Everybody else (accountant, cashier, counsellor, parent, student ...) has no access: `examAccess` returns null.
 */

export type ExamKind = 'principal' | 'vice_principal' | 'leader' | 'member' | 'office' | 'teacher' | 'trustee';

export interface ExamAccess {
  kind: ExamKind;
  personId: string;
  personName: string;
  /** The caller's own staff record in this school, or null (a Trustee). */
  staffId: string | null;
  /** `all`, or the ids of the exam groups the person may change. */
  scope: 'all' | string[];
  /** May change something (at least one group). */
  write: boolean;
  /** Sees the tabs Grading scales, Term formula and Exam settings and the group list. */
  viewSetup: boolean;
  /** The Principal: settings, groups, scales, Ready and Reopen. */
  principal: boolean;
  /** A teacher: the classes taught, as `board|key`. Null for every other kind. */
  taught: Set<string> | null;
  /** "Vice Principal", "Exam cell member" and so on, for messages. */
  roleText: string;
}

export const classTag = (board: string, key: ClassKey): string => `${board}|${key}`;

/** The groups all of whose classes lie inside a leader scope. */
function groupsCoveredBy(groups: readonly ExamGroupRecord[], scope: Parameters<typeof scopeCovers>[0]): string[] {
  return groups.filter((g) => g.classKeys.length > 0 && g.classKeys.every((k) => scopeCovers(scope, k))).map((g) => g.id);
}

/** The groups a named member may change, or `all`. */
function memberScope(db: MockDb, school: SchoolRecord, staff: StaffRecord | undefined): 'all' | string[] | null {
  if (!staff || staff.status === 'left') return null;
  const rec = db.examSettings.find((r) => r.schoolId === school.id);
  const m = rec?.members.find((v) => v.staffId === staff.id);
  if (!m) return null;
  if (m.scope.kind === 'whole') return 'all';
  const ids = new Set(db.examGroups.filter((g) => g.schoolId === school.id).map((g) => g.id));
  return m.scope.groupIds.filter((id) => ids.has(id));
}

const wider = (a: 'all' | string[] | null, b: 'all' | string[] | null): 'all' | string[] | null => {
  if (a === 'all' || b === 'all') return 'all';
  if (a === null) return b;
  if (b === null) return a;
  return [...new Set([...a, ...b])];
};

export function examAccess(c: CirCaller, school: SchoolRecord): ExamAccess | null {
  const base = { personId: c.person.id, personName: c.person.name };
  if (c.kind === 'trust') return { ...base, kind: 'trustee', staffId: null, scope: [], write: false, viewSetup: false, principal: false, taught: null, roleText: 'Trustee' };
  const a = circularAccess(c, school);
  const staff = a.staffId ? c.db.staff.find((s) => s.id === a.staffId) : staffOfPerson(c.db, school.id, c.person.id);
  const staffId = staff?.id ?? null;
  const role = c.assignment.roleKey;
  const member = memberScope(c.db, school, staff);
  const mk = (kind: ExamKind, scope: 'all' | string[], roleText: string, extra: Partial<ExamAccess> = {}): ExamAccess => ({
    ...base,
    kind,
    staffId,
    scope,
    write: scope === 'all' || scope.length > 0,
    viewSetup: kind === 'principal' || kind === 'vice_principal' || kind === 'leader' || kind === 'member',
    principal: kind === 'principal',
    taught: null,
    roleText,
    ...extra,
  });
  if (role === 'principal') return mk('principal', 'all', LEADER_ROLE_LABELS.principal);
  if (role === 'vice_principal') return mk('vice_principal', 'all', LEADER_ROLE_LABELS.vice_principal);
  if (role === 'coordinator' || role === 'section_head') {
    const groups = c.db.examGroups.filter((g) => g.schoolId === school.id);
    const own = a.scope ? groupsCoveredBy(groups, a.scope) : null;
    return mk('leader', wider(own, member) ?? [], LEADER_ROLE_LABELS[role]);
  }
  if (member !== null) return mk('member', member, 'Exam cell member');
  if (role === 'administrative_officer') return mk('office', [], 'Administrative Officer');
  if (role === 'teacher') {
    const taught = new Set<string>();
    for (const d of a.teachDivisions) {
      const div = c.db.divisions.find((v) => v.id === d);
      const cls = div && c.db.classes.find((v) => v.id === div.classId);
      if (cls) taught.add(classTag(cls.board, cls.key));
    }
    return mk('teacher', [], 'Teacher', { taught });
  }
  return null;
}

export const inScope = (a: ExamAccess, groupId: string): boolean => a.scope === 'all' || a.scope.includes(groupId);
/** Every kind but a teacher reads every exam of the school (EX2). */
export const readsAll = (a: ExamAccess): boolean => a.kind !== 'teacher';
/** Download the exam list (a1): everyone who reads the whole list. */
export const canExport = readsAll;
