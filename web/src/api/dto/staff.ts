import type { AccessRole, AppAccess, EmploymentType, Gender, StaffDocumentStatus, StaffDocumentType, StaffStatus } from '@/domain/staff';

/**
 * Flow 5: departments, designations and the staff directory. Contract:
 * docs/flows/5-departments-and-staff/0-requirements.md (section 14).
 */

/* ---------- departments and designations ---------- */

export interface DepartmentDto {
  id: string;
  name: string;
  /** From the template of 14 (can be renamed or switched off, never deleted). */
  template: boolean;
  /** 'trust': managed by the Trust and shown read-only to a school. */
  scope: 'school' | 'trust';
  /** Trust departments only: every school, or the schools named. */
  schools?: 'all' | string[];
  on: boolean;
  /** Why this department cannot be switched on or off (Hostel of a day school, staff in it), or null. */
  switchBlocked: string | null;
  head: { staffId: string; name: string } | null;
  staffCount: number;
  designationCount: number;
  /** Set when this caller may not change this department (read-only role, or a Trust department). */
  locked: string | null;
  canDelete: boolean;
}

export interface DesignationDto {
  id: string;
  name: string;
  departmentId: string;
  level: number;
  reportsToId: string | null;
  reportsToName: string | null;
  role: AccessRole;
  appLogin: boolean;
  teaching: boolean;
  police: boolean;
  template: boolean;
  staffCount: number;
  /** Reports to a more junior level (warning only). */
  juniorWarning: boolean;
  locked: string | null;
  canDelete: boolean;
}

export interface StructureCan {
  /** Add, rename, switch, delete departments and designations of this school. */
  edit: boolean;
  /** Add and change Trust departments (Owner, Full access). */
  editTrust: boolean;
  /** Give the Principal and Leadership access roles (Principal, trustees). */
  restrictedRoles: boolean;
  head: boolean;
}

export interface StructureDto {
  schoolId: string;
  schoolName: string;
  campus: 'day' | 'day_boarding' | 'residential';
  departments: DepartmentDto[];
  designations: DesignationDto[];
  can: StructureCan;
  /** "Your role can only view ..." or the view-only banner; null when the caller can edit. */
  readOnlyReason: string | null;
  /** Schools of the Trust, for the scope of a Trust department. Only for a trustee who edits Trust departments. */
  trustSchools: { id: string; name: string }[];
}

export interface DepartmentInput {
  name: string;
  scope: 'school' | 'trust';
  schools?: 'all' | string[];
  /** Switch on or off. Left out when the form does not ask. */
  on?: boolean;
}

export interface DesignationInput {
  name: string;
  departmentId: string;
  level: number;
  reportsToId: string | null;
  role: AccessRole;
  teaching: boolean;
  police: boolean;
  /** Give the new default role to the people who hold the designation now. */
  applyToHolders?: boolean;
}

export interface HeadOptionDto {
  staffId: string;
  name: string;
  code: string;
  designation: string;
}

export interface HeadInput {
  staffId: string | null;
}

/* ---------- staff ---------- */

export interface StaffListItemDto {
  id: string;
  name: string;
  designation: string;
  department: string;
  secondDepartment: string | null;
  mobile: string;
  sharedNumber: boolean;
  employmentType: EmploymentType;
  joiningDate: string;
  access: AppAccess;
  status: StaffStatus;
  teaching: boolean;
  /** Police verification is required for the designation and no document is on file. */
  policeMissing: boolean;
}

export interface StaffListQuery {
  q?: string;
  department?: string;
  designation?: string;
  type?: EmploymentType | '';
  /** 'active' (Active and On notice), 'notice', 'left' or 'all'. Left staff are hidden by default. */
  status?: 'current' | 'active' | 'notice' | 'left' | 'all';
  access?: AppAccess | '';
  page?: number;
  pageSize?: number;
}

export interface StaffListDto {
  schoolId: string;
  schoolName: string;
  items: StaffListItemDto[];
  /** Rows that match the filters. */
  total: number;
  page: number;
  pageSize: number;
  counts: { active: number; onNotice: number; left: number; teaching: number; pendingInvites: number };
  departments: { id: string; name: string }[];
  designations: { id: string; name: string; departmentId: string }[];
  can: { add: boolean; import: boolean };
  readOnlyReason: string | null;
}

export interface StaffProfileCan {
  edit: boolean;
  status: boolean;
  reinstate: boolean;
  resendInvite: boolean;
  /** A person added with a shared number can be given login with their own number. */
  giveLogin: boolean;
  blockAccess: boolean;
  unblockAccess: boolean;
  documents: boolean;
  uploadDocuments: boolean;
  identity: boolean;
  /** The person looking at their own record. */
  askCorrection: boolean;
}

export interface StaffDto {
  id: string;
  schoolId: string;
  schoolName: string;
  personId: string;
  name: string;
  mobile: string;
  sharedNumber: boolean;
  email: string;
  gender: Gender | null;
  dob: string | null;
  address: string;
  photoName: string;
  departmentId: string;
  department: string;
  secondDepartmentId: string | null;
  secondDepartment: string | null;
  designationId: string;
  designation: string;
  level: number;
  /** The reports-to designation of this designation: the manager comes from it, not from the person. */
  manager: { designation: string; holders: string[] } | null;
  employmentType: EmploymentType;
  joiningDate: string;
  qualifications: string;
  weeklyPeriodLimit: number | null;
  /** Subjects a teacher can teach (flow 6). Teaching designations only. */
  subjects: { id: string; name: string; code: string }[];
  teaching: boolean;
  police: boolean;
  status: StaffStatus;
  lastWorkingDay: string | null;
  leftOn: string | null;
  leftReason: string;
  reinstateUntil: string | null;
  access: AppAccess;
  /** The access role in force: the designation's default unless it was changed for this person. */
  role: AccessRole;
  roleChanged: boolean;
  /** Leadership roles held here (flow 4), for example "Section Head". */
  leadership: string[];
  /** The person works in other schools of the Trust too. */
  otherSchools: string[];
  /** Set while app access is blocked. */
  block: { on: string; by: string; reason: string } | null;
  identity: { hasPan: boolean; hasAadhaar: boolean; panMasked: string; aadhaarMasked: string; consent: boolean };
  policeMissing: boolean;
  can: StaffProfileCan;
  readOnlyReason: string | null;
}

export interface StaffOptionsDto {
  departments: { id: string; name: string; scope: 'school' | 'trust' }[];
  designations: { id: string; name: string; departmentId: string; role: AccessRole; appLogin: boolean; teaching: boolean; police: boolean; restricted: boolean }[];
  nextCode: string;
  prefix: string;
  /** Active subjects of the school, to pick the ones a teacher can teach. */
  subjects: { id: string; name: string; code: string }[];
  /** Roles that may be picked for one person. */
  roles: AccessRole[];
}

export interface StaffInput {
  name: string;
  mobile: string;
  sharedNumber: boolean;
  email?: string;
  gender?: Gender | '';
  dob?: string;
  address?: string;
  photoName?: string;
  departmentId: string;
  secondDepartmentId?: string;
  designationId: string;
  employmentType: EmploymentType;
  joiningDate: string;
  employeeCode?: string;
  qualifications?: string;
  weeklyPeriodLimit?: number | null;
  /** Subjects a teacher can teach. Ignored for designations that do not teach. */
  subjectIds?: string[];
  pan?: string;
  aadhaarLast4?: string;
  consent: boolean;
  /** Send an invite now, or no app access. */
  appAccess: 'invite' | 'none';
  /** Role for this person when it differs from the designation's default. */
  role?: AccessRole;
  /** The mobile belongs to a person who works in another school of the Trust: add that person here. */
  useExistingPerson?: boolean;
}

export interface MobileCheckDto {
  state: 'free' | 'here' | 'elsewhere';
  name?: string;
  schoolName?: string;
}

export interface IdentityDto {
  pan: string;
  aadhaarLast4: string;
}

export type StatusAction = 'notice' | 'cancel_notice' | 'left' | 'reinstate';

export interface StatusInput {
  action: StatusAction;
  lastWorkingDay?: string;
  leftOn?: string;
  reason?: string;
}

export interface GiveLoginInput {
  mobile: string;
  email?: string;
}

export interface AccessChangeInput {
  action: 'block' | 'unblock';
  reason?: string;
}

export interface LeaveImpactDto {
  /** The person can sign in here now. */
  appAccess: boolean;
  headOf: string[];
  leadership: string[];
  /** The current Principal cannot be marked Left until a trustee replaces them. */
  isPrincipal: boolean;
  /** Earliest leaving date: the joining date. */
  joiningDate: string;
}

/* ---------- documents ---------- */

export interface StaffDocumentDto {
  id: string;
  type: StaffDocumentType;
  typeLabel: string;
  fileName: string;
  size: number;
  issuedOn: string | null;
  validUntil: string | null;
  remarks: string;
  status: StaffDocumentStatus;
  uploadedBy: string;
  uploadedAt: number;
}

export interface StaffDocumentsDto {
  items: StaffDocumentDto[];
  /** Police verification is required for the designation and none is on file. */
  missing: { type: StaffDocumentType; designation: string } | null;
  can: { upload: boolean; remove: boolean };
}

export interface StaffDocumentInput {
  type: StaffDocumentType;
  fileName: string;
  size: number;
  issuedOn?: string;
  validUntil?: string;
  remarks?: string;
}

export interface CorrectionInput {
  message: string;
}

/* ---------- import ---------- */

export interface ImportRowDto {
  row: number;
  name: string;
  mobile: string;
  email: string;
  designation: string;
  employmentType: string;
  joiningDate: string;
  gender: string;
  dob: string;
}

export interface ImportRequest {
  fileName: string;
  rows: ImportRowDto[];
}

export interface ImportCheckRowDto {
  row: number;
  name: string;
  mobile: string;
  designation: string;
  ok: boolean;
  message: string;
}

export interface ImportCheckDto {
  total: number;
  ok: number;
  errors: number;
  rows: ImportCheckRowDto[];
}

export interface ImportResultDto {
  imported: number;
  skipped: number;
  invitesSent: number;
}
