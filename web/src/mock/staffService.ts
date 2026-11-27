import { DEPARTMENT_TEMPLATE, DESIGNATION_TEMPLATE, nextEmployeeCode, PRINCIPAL_DESIGNATION, type AccessRole, type AppAccess } from '@/domain/staff';
import type { CampusType } from '@/domain/school';
import type { DepartmentRecord, DesignationRecord, MockDb, PersonRecord, SchoolRecord, StaffRecord } from './db';

/**
 * Helpers of flow 5 shared by the seed, the school handlers (flow 4 loads the structure when a school
 * is created and makes the Principal a staff member) and the staff handlers.
 */

const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

/** The 14 departments and 67 designations a new school starts with. Hostel is switched off for a day school. */
export function buildStructure(orgId: string, schoolId: string, campus: CampusType): { departments: DepartmentRecord[]; designations: DesignationRecord[] } {
  const departments: DepartmentRecord[] = DEPARTMENT_TEMPLATE.map((d) => ({
    id: `dep_${schoolId}_${d.key}`,
    orgId,
    schoolId,
    name: d.name,
    templateKey: d.key,
    on: d.key !== 'hostel' || campus !== 'day',
    headStaffId: null,
  }));
  const designations: DesignationRecord[] = DESIGNATION_TEMPLATE.map((t) => ({
    id: `dsg_${schoolId}_${slug(t.name)}`,
    orgId,
    schoolId,
    departmentId: `dep_${schoolId}_${t.department}`,
    name: t.name,
    templateKey: slug(t.name),
    level: t.level,
    reportsToId: t.reportsTo ? `dsg_${schoolId}_${slug(t.reportsTo)}` : null,
    role: t.role,
    teaching: t.teaching,
    police: t.police,
  }));
  return { departments, designations };
}

/** Departments the school sees: its own, and the Trust departments that apply to it. */
export function departmentsOf(db: MockDb, s: SchoolRecord): DepartmentRecord[] {
  return db.departments.filter((d) => d.orgId === s.orgId && (d.schoolId === s.id || (d.schoolId === null && (d.appliesTo === 'all' || (d.appliesTo ?? []).includes(s.id)))));
}

export function designationsOf(db: MockDb, s: SchoolRecord): DesignationRecord[] {
  const visible = new Set(departmentsOf(db, s).map((d) => d.id));
  return db.designations.filter((d) => d.orgId === s.orgId && visible.has(d.departmentId) && (d.schoolId === s.id || d.schoolId === null));
}

export const staffOf = (db: MockDb, schoolId: string): StaffRecord[] => db.staff.filter((st) => st.schoolId === schoolId);

/** People who count as staff now: Active and On notice. */
export const currentStaffOf = (db: MockDb, schoolId: string): StaffRecord[] => staffOf(db, schoolId).filter((st) => st.status !== 'left');

export const designationOf = (db: MockDb, st: StaffRecord): DesignationRecord | undefined => db.designations.find((d) => d.id === st.designationId);
export const departmentOfId = (db: MockDb, id: string): DepartmentRecord | undefined => db.departments.find((d) => d.id === id);

export function effectiveRole(db: MockDb, st: StaffRecord): AccessRole {
  return st.roleOverride ?? designationOf(db, st)?.role ?? 'none';
}

export function appAccessOf(db: MockDb, st: StaffRecord): AppAccess {
  if (st.status === 'left') return 'ended';
  if (st.accessBlock) return 'blocked';
  if (effectiveRole(db, st) === 'none') return 'no_login';
  if (!st.assignmentId) return 'none';
  const person = db.people.find((p) => p.id === st.personId);
  return person?.status === 'invited' ? 'invited' : 'active';
}

/** The next free employee code of the school: prefix of the school, number after the highest used in the Trust. */
export function nextCodeFor(db: MockDb, s: SchoolRecord): string {
  return nextEmployeeCode(
    s.employeePrefix,
    db.staff.filter((st) => st.orgId === s.orgId).map((st) => st.id),
  );
}

/**
 * Flow 4 names a Principal: the person becomes a staff member of the school (designation Principal)
 * when they are not one yet, and heads Academic while nobody does. Returns the staff record.
 */
export function ensurePrincipalStaff(db: MockDb, s: SchoolRecord, person: PersonRecord, today: string, now: number): StaffRecord {
  const found = db.staff.find((st) => st.schoolId === s.id && st.personId === person.id && st.status !== 'left');
  const designation = db.designations.find((d) => d.schoolId === s.id && d.name === PRINCIPAL_DESIGNATION);
  const academic = db.departments.find((d) => d.schoolId === s.id && d.templateKey === 'academic');
  let staff = found;
  if (!staff && designation && academic) {
    staff = {
      id: nextCodeFor(db, s),
      personId: person.id,
      orgId: s.orgId,
      schoolId: s.id,
      designationId: designation.id,
      departmentId: academic.id,
      employmentType: 'permanent',
      joiningDate: today,
      sharedNumber: false,
      identityConsent: false,
      status: 'active',
      createdAt: now,
    };
    db.staff.push(staff);
  }
  if (staff && academic && !academic.headStaffId) academic.headStaffId = staff.id;
  return staff as StaffRecord;
}

/** Today's staff count of a school: Active and On notice. */
export const staffCountOf = (db: MockDb, schoolId: string): number => currentStaffOf(db, schoolId).length;
