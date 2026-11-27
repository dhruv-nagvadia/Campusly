import { VIEW_ONLY_BANNER } from '@/domain/access';
import type { MockDb, SchoolRecord } from './db';
import { forbidden } from './http';
import { schoolLock } from './handlers/academicYears';
import type { Caller } from './handlers/schools';

/** What the caller may do in the fee screens (brief section 1). Every fee handler asks this once and the screens only read the answers. */
export interface FeeAcc {
  /** Opens the fee screens (approved structures at least). */
  view: boolean;
  /** Also sees drafts and structures waiting for a decision. */
  viewDraft: boolean;
  /** Accountant: heads, structures, opening dues, grants. */
  setup: boolean;
  /** Trustee Owner: receiving accounts, approval rules, full account numbers. */
  owner: boolean;
  /** Trustee Owner or Approver: changes a concession rule. */
  rules: boolean;
  /** Trustee Owner or Approver: decides trustee-level requests. */
  trusteeApprover: boolean;
  principal: boolean;
  /** Administrative Officer and Accountant set the fee category. */
  category: boolean;
  /** Sees the Fees tab of a student. */
  plan: boolean;
  /** Raises requests (the Accountant). */
  maker: boolean;
  /** Sees the approvals inbox at all. */
  inbox: boolean;
  /** Flow 13: the inbox shows only leave requests the person raised or may decide (Coordinator, Section Head and other approvers). */
  leaveOnly: boolean;
  /** Opens the Services screen for every service (a department head sees their own department's only: see `serviceScope`). */
  services: boolean;
  /** Enrols, changes and stops any service (Accountant, Administrative Officer). */
  serviceDo: boolean;
  /** Flow 12: opens the collection screens (dashboard, receipts, cheques, day close) to read. */
  collectView: boolean;
  /** Flow 12: takes money at the counter, closes the day, requests a receipt cancel (Cashier, Accountant). */
  collect: boolean;
  readOnlyReason: string | null;
}

export const NO_FEE_SETUP = 'Needs fee setup permission.';
const NONE: FeeAcc = {
  view: false,
  viewDraft: false,
  setup: false,
  owner: false,
  rules: false,
  trusteeApprover: false,
  principal: false,
  category: false,
  plan: false,
  maker: false,
  inbox: false,
  leaveOnly: false,
  services: false,
  serviceDo: false,
  collectView: false,
  collect: false,
  readOnlyReason: NO_FEE_SETUP,
};

export function feeAccess(c: Caller): FeeAcc {
  if (c.kind === 'trust') {
    const level = c.assignment.level;
    const owner = level === 'Owner';
    const approver = owner || level === 'Approver';
    return { ...NONE, view: true, viewDraft: true, plan: true, owner, rules: approver, trusteeApprover: approver, inbox: level !== 'View only', services: true, collectView: true, readOnlyReason: VIEW_ONLY_BANNER };
  }
  switch (c.assignment.roleKey) {
    case 'accountant':
      return { ...NONE, view: true, viewDraft: true, setup: true, category: true, plan: true, maker: true, inbox: true, services: true, serviceDo: true, collectView: true, collect: true, readOnlyReason: null };
    case 'principal':
      return { ...NONE, view: true, viewDraft: true, principal: true, plan: true, inbox: true, services: true, collectView: true };
    case 'vice_principal':
      return { ...NONE, inbox: true, readOnlyReason: NO_FEE_SETUP };
    case 'administrative_officer':
      return { ...NONE, view: true, category: true, plan: true, maker: true, inbox: true, services: true, serviceDo: true, collectView: true };
    case 'cashier':
      return { ...NONE, view: true, plan: true, inbox: true, services: true, collectView: true, collect: true };
    case 'counsellor':
    case 'receptionist':
      return { ...NONE, maker: true, inbox: true };
    case 'coordinator':
    case 'section_head':
      return { ...NONE, inbox: true, leaveOnly: true };
    default:
      return NONE;
  }
}

/** Departments of a school the caller heads (a department head sees and acts on their own department's services). */
export function headedDepartments(c: Caller, s: SchoolRecord): Set<string> {
  if (c.kind !== 'school') return new Set();
  const mine = new Set(c.db.staff.filter((st) => st.personId === c.person.id && st.schoolId === s.id).map((st) => st.id));
  return new Set(c.db.departments.filter((d) => d.schoolId === s.id && d.headStaffId !== null && mine.has(d.headStaffId)).map((d) => d.id));
}

/** Throws unless the caller may do this and the school is open. */
export function requireFee(c: Caller, s: SchoolRecord, allowed: boolean, message?: string): void {
  const lock = schoolLock(c, s);
  if (lock) throw forbidden(lock.code, lock.message);
  if (!allowed) throw forbidden(c.kind === 'trust' ? 'READ_ONLY' : 'NOT_ALLOWED', message ?? (c.kind === 'trust' ? VIEW_ONLY_BANNER : NO_FEE_SETUP));
}

export const requireOwner = (c: Caller): void => {
  if (!feeAccess(c).owner) throw forbidden('OWNER_ONLY', 'Only an Owner can do this.');
};

/** Schools the caller works in (their own, or the Trust's within branch access). */
export function schoolsOf(c: Caller): SchoolRecord[] {
  const all = c.db.schools.filter((s) => s.orgId === c.org.id && s.status !== 'archived');
  if (c.kind === 'school') return all.filter((s) => s.id === c.assignment.schoolId);
  const access = c.assignment.branchAccess ?? 'all';
  return access === 'all' ? all : all.filter((s) => access.includes(s.id));
}

export const schoolName = (db: MockDb, schoolId: string): string => db.schools.find((s) => s.id === schoolId)?.name ?? '';
