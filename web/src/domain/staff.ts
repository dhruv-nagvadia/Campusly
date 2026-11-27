/**
 * Flow 5 rules: the department template, the designation catalogue, access roles, staff status,
 * documents and the import checks. Pure functions: no state, no network. The mock server and the
 * screens use the same code. Brief: docs/flows/5-departments-and-staff/0-requirements.md
 */

import type { RoleKey } from './roles';

/* ---------- access roles (what a designation gives by default) ---------- */

export const ACCESS_ROLES = [
  'principal',
  'leadership',
  'teacher',
  'staff',
  'office_admin',
  'office',
  'accounts',
  'cashier',
  'hr',
  'front_desk',
  'transport',
  'driver_app',
  'library',
  'it',
  'store',
  'security',
  'hostel',
  'health',
  'none',
] as const;
export type AccessRole = (typeof ACCESS_ROLES)[number];

export const ACCESS_ROLE_LABELS: Record<AccessRole, string> = {
  principal: 'Principal',
  leadership: 'Leadership',
  teacher: 'Teacher',
  staff: 'Staff',
  office_admin: 'Office admin',
  office: 'Office',
  accounts: 'Accounts',
  cashier: 'Cashier',
  hr: 'HR',
  front_desk: 'Front desk',
  transport: 'Transport',
  driver_app: 'Driver app',
  library: 'Library',
  it: 'IT',
  store: 'Store',
  security: 'Security',
  hostel: 'Hostel',
  health: 'Health',
  none: 'No login',
};

/** Roles only the Principal or a trustee may give (BR-06-05). Staff screens never give them to a person. */
export const RESTRICTED_ACCESS_ROLES: readonly AccessRole[] = ['principal', 'leadership'];

/** The workspace role a person gets when invited with this access role. Leadership is given in flow 4, so a leadership designation starts as plain staff. */
export function roleKeyFor(role: AccessRole, designationName: string): RoleKey | null {
  switch (role) {
    case 'none':
      return null;
    case 'principal':
    case 'leadership':
    case 'staff':
      return 'staff';
    case 'teacher':
      return 'teacher';
    case 'office_admin':
      return 'administrative_officer';
    case 'accounts':
      return 'accountant';
    case 'cashier':
      return 'cashier';
    case 'hr':
      return 'hr_executive';
    case 'front_desk':
      return designationName === 'Receptionist' ? 'receptionist' : 'counsellor';
    case 'driver_app':
      return 'driver';
    case 'office':
    case 'transport':
    case 'library':
    case 'it':
    case 'store':
    case 'security':
    case 'hostel':
    case 'health':
      return 'department_staff';
  }
}

/* ---------- departments and designations (the template) ---------- */

export interface DepartmentTemplate {
  key: string;
  name: string;
}

export const DEPARTMENT_TEMPLATE: readonly DepartmentTemplate[] = [
  { key: 'academic', name: 'Academic' },
  { key: 'administration', name: 'Administration and Office' },
  { key: 'accounts', name: 'Accounts' },
  { key: 'hr', name: 'HR' },
  { key: 'admissions', name: 'Admissions and Front Office' },
  { key: 'transport', name: 'Transport' },
  { key: 'library', name: 'Library' },
  { key: 'it', name: 'Computer Lab and IT' },
  { key: 'store', name: 'Store and Purchase' },
  { key: 'facilities', name: 'Facilities and Maintenance' },
  { key: 'security', name: 'Security' },
  { key: 'housekeeping', name: 'Housekeeping' },
  { key: 'hostel', name: 'Hostel' },
  { key: 'health', name: 'Health' },
];

export const DEPARTMENT_NAMES: readonly string[] = DEPARTMENT_TEMPLATE.map((d) => d.name);

export interface DesignationTemplate {
  name: string;
  department: string;
  level: number;
  /** Name of the designation it reports to, or null for the top of the school. */
  reportsTo: string | null;
  role: AccessRole;
  police: boolean;
  teaching: boolean;
}

type Row = [name: string, department: string, level: number, reportsTo: string | null, role: AccessRole, police: boolean, teaching?: boolean];

const ROWS: Row[] = [
  // Academic
  ['Principal', 'academic', 1, null, 'principal', true],
  ['Vice Principal', 'academic', 2, 'Principal', 'leadership', true],
  ['Section Head', 'academic', 3, 'Vice Principal', 'leadership', true],
  ['Coordinator', 'academic', 3, 'Vice Principal', 'leadership', true],
  ['Examination Coordinator', 'academic', 3, 'Vice Principal', 'leadership', true],
  ['PGT Teacher', 'academic', 4, 'Coordinator', 'teacher', true, true],
  ['TGT Teacher', 'academic', 4, 'Coordinator', 'teacher', true, true],
  ['PRT Teacher', 'academic', 4, 'Coordinator', 'teacher', true, true],
  ['Pre-primary Teacher', 'academic', 4, 'Coordinator', 'teacher', true, true],
  ['Physical Education Teacher', 'academic', 4, 'Coordinator', 'teacher', true, true],
  ['Art Teacher', 'academic', 4, 'Coordinator', 'teacher', true, true],
  ['Music Teacher', 'academic', 4, 'Coordinator', 'teacher', true, true],
  ['Dance Teacher', 'academic', 4, 'Coordinator', 'teacher', true, true],
  ['Yoga Teacher', 'academic', 4, 'Coordinator', 'teacher', true, true],
  ['Computer Teacher', 'academic', 4, 'Coordinator', 'teacher', true, true],
  ['Special Educator', 'academic', 4, 'Coordinator', 'teacher', true, true],
  ['Counsellor and Wellness Teacher', 'academic', 4, 'Vice Principal', 'staff', true],
  ['Substitute Teacher', 'academic', 4, 'Coordinator', 'teacher', true, true],
  ['Teaching Assistant', 'academic', 5, 'Coordinator', 'staff', true],
  ['Lab Assistant', 'academic', 5, 'Coordinator', 'staff', true],
  ['Class Attendant', 'academic', 5, 'Coordinator', 'none', false],
  // Administration and Office
  ['Administrative Officer', 'administration', 2, 'Principal', 'office_admin', false],
  ['Office Superintendent', 'administration', 3, 'Administrative Officer', 'office_admin', false],
  ['Personal Assistant to Principal', 'administration', 4, 'Principal', 'office_admin', false],
  ['Office Clerk', 'administration', 4, 'Office Superintendent', 'office', false],
  ['Data Entry Operator', 'administration', 4, 'Office Superintendent', 'office', false],
  ['Peon', 'administration', 5, 'Office Superintendent', 'none', false],
  // Accounts
  ['Accounts Manager', 'accounts', 3, 'Administrative Officer', 'accounts', false],
  ['Accountant', 'accounts', 4, 'Accounts Manager', 'accounts', false],
  ['Cashier', 'accounts', 4, 'Accountant', 'cashier', false],
  ['Accounts Clerk', 'accounts', 5, 'Accountant', 'accounts', false],
  // HR
  ['HR Manager', 'hr', 3, 'Administrative Officer', 'hr', false],
  ['HR Executive', 'hr', 4, 'HR Manager', 'hr', false],
  // Admissions and Front Office
  ['Admissions Head', 'admissions', 3, 'Administrative Officer', 'front_desk', false],
  ['Admission Counsellor', 'admissions', 4, 'Admissions Head', 'front_desk', false],
  ['Receptionist', 'admissions', 4, 'Admissions Head', 'front_desk', false],
  // Transport
  ['Transport Manager', 'transport', 3, 'Administrative Officer', 'transport', true],
  ['Transport Supervisor', 'transport', 4, 'Transport Manager', 'transport', true],
  ['Driver', 'transport', 5, 'Transport Manager', 'driver_app', true],
  ['Bus Attendant', 'transport', 5, 'Transport Manager', 'driver_app', true],
  // Library
  ['Librarian', 'library', 4, 'Vice Principal', 'library', true],
  ['Assistant Librarian', 'library', 5, 'Librarian', 'library', true],
  // Computer Lab and IT
  ['IT Manager', 'it', 3, 'Administrative Officer', 'it', false],
  ['System Administrator', 'it', 4, 'IT Manager', 'it', false],
  ['Computer Lab Assistant', 'it', 5, 'IT Manager', 'it', true],
  ['IT Support Executive', 'it', 5, 'IT Manager', 'it', false],
  // Store and Purchase
  ['Store Incharge', 'store', 4, 'Administrative Officer', 'store', false],
  ['Purchase Officer', 'store', 4, 'Administrative Officer', 'store', false],
  ['Store Assistant', 'store', 5, 'Store Incharge', 'store', false],
  // Facilities and Maintenance
  ['Facilities Manager', 'facilities', 3, 'Administrative Officer', 'staff', false],
  ['Electrician', 'facilities', 5, 'Facilities Manager', 'none', true],
  ['Plumber', 'facilities', 5, 'Facilities Manager', 'none', true],
  ['Gardener', 'facilities', 5, 'Facilities Manager', 'none', true],
  ['Maintenance Staff', 'facilities', 5, 'Facilities Manager', 'none', true],
  // Security
  ['Security Supervisor', 'security', 4, 'Administrative Officer', 'security', true],
  ['Security Guard', 'security', 5, 'Security Supervisor', 'security', true],
  // Housekeeping
  ['Housekeeping Supervisor', 'housekeeping', 4, 'Facilities Manager', 'staff', true],
  ['Housekeeping Staff', 'housekeeping', 5, 'Housekeeping Supervisor', 'none', true],
  ['Ayah', 'housekeeping', 5, 'Housekeeping Supervisor', 'none', true],
  // Hostel
  ['Hostel Warden', 'hostel', 3, 'Principal', 'hostel', true],
  ['Assistant Warden', 'hostel', 4, 'Hostel Warden', 'hostel', true],
  ['Matron', 'hostel', 4, 'Hostel Warden', 'hostel', true],
  ['Mess Incharge', 'hostel', 4, 'Hostel Warden', 'hostel', true],
  ['Cook', 'hostel', 5, 'Mess Incharge', 'none', true],
  ['Hostel Attendant', 'hostel', 5, 'Hostel Warden', 'none', true],
  // Health
  ['Medical Officer', 'health', 3, 'Principal', 'health', true],
  ['School Nurse', 'health', 4, 'Medical Officer', 'health', true],
];

/** 67 designations in 14 departments (the brief says 71 because it counted four "A or B" titles twice). */
export const DESIGNATION_TEMPLATE: readonly DesignationTemplate[] = ROWS.map(([name, department, level, reportsTo, role, police, teaching]) => ({
  name,
  department,
  level,
  reportsTo,
  role,
  police,
  teaching: teaching ?? false,
}));

/** Designations that can head any department: Principal, Vice Principal and Administrative Officer (brief screen 5). */
export const ANY_DEPARTMENT_HEAD_NAMES: readonly string[] = ['Principal', 'Vice Principal', 'Administrative Officer'];

export const PRINCIPAL_DESIGNATION = 'Principal';

export const LEVELS = [1, 2, 3, 4, 5, 6] as const;
export const DEFAULT_LEVEL = 4;

export const LEVEL_LABELS: Record<number, string> = {
  1: 'Level 1 (most senior)',
  2: 'Level 2',
  3: 'Level 3',
  4: 'Level 4',
  5: 'Level 5',
  6: 'Level 6',
};

/* ---------- reporting lines ---------- */

export interface LineNode {
  id: string;
  level: number;
  reportsToId: string | null;
}

/** True when pointing `id` at `reportsToId` would make a loop (BR-05-06). */
export function createsLoop(nodes: readonly LineNode[], id: string, reportsToId: string | null): boolean {
  let cursor: string | null = reportsToId;
  const seen = new Set<string>();
  while (cursor) {
    if (cursor === id) return true;
    if (seen.has(cursor)) return true;
    seen.add(cursor);
    cursor = nodes.find((n) => n.id === cursor)?.reportsToId ?? null;
  }
  return false;
}

/** Reporting to a more junior level (a higher number) only warns (Q9). */
export function reportsToJunior(level: number, boss: { level: number } | undefined): boolean {
  return !!boss && boss.level > level;
}

/* ---------- staff ---------- */

export const EMPLOYMENT_TYPES = ['permanent', 'probation', 'contract', 'part_time', 'visiting'] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
export const EMPLOYMENT_LABELS: Record<EmploymentType, string> = {
  permanent: 'Permanent',
  probation: 'Probation',
  contract: 'Contract',
  part_time: 'Part-time',
  visiting: 'Visiting',
};

export const GENDERS = ['female', 'male', 'other'] as const;
export type Gender = (typeof GENDERS)[number];
export const GENDER_LABELS: Record<Gender, string> = { female: 'Female', male: 'Male', other: 'Other' };

export const STAFF_STATUSES = ['active', 'notice', 'left'] as const;
export type StaffStatus = (typeof STAFF_STATUSES)[number];
export const STAFF_STATUS_LABELS: Record<StaffStatus, string> = { active: 'Active', notice: 'On notice', left: 'Left' };

/** How the person reaches the app. */
export type AppAccess = 'active' | 'invited' | 'none' | 'no_login' | 'blocked' | 'ended';
export const APP_ACCESS_LABELS: Record<AppAccess, string> = {
  active: 'Active',
  invited: 'Invite not accepted',
  none: 'No app access',
  no_login: 'No login',
  blocked: 'Blocked',
  ended: 'Ended',
};

/** A person marked Left can be reinstated for this many days (Q4). */
export const REINSTATE_DAYS = 7;
/** Joining date may be at most this many days ahead. */
export const JOINING_AHEAD_DAYS = 90;
/** Minimum age on the joining date. */
export const MIN_AGE = 18;
export const INVITE_RESENDS_PER_DAY = 3;
export const IMPORT_MAX_ROWS = 2000;
/** Police verification reminder (days before it ends). */
export const POLICE_REMINDER_DAYS = 30;

const DAY_MS = 86_400_000;

export const addDays = (date: string, days: number): string => new Date(new Date(`${date}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string): number => Math.round((new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / DAY_MS);

/** Whole years between a date of birth and a day. */
export function ageOn(dob: string, day: string): number {
  const [by = 0, bm = 0, bd = 0] = dob.split('-').map(Number);
  const [y = 0, m = 0, d = 0] = day.split('-').map(Number);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age -= 1;
  return age;
}

/** Last day a Left person can be reinstated. */
export const reinstateUntil = (leftOn: string): string => addDays(leftOn, REINSTATE_DAYS);
export const canReinstate = (leftOn: string | undefined, today: string): boolean => !!leftOn && today <= reinstateUntil(leftOn);

/** A person On notice becomes Left the morning after the last working day (brief section 7). */
export const noticeEnded = (lastWorkingDay: string | undefined, today: string): boolean => !!lastWorkingDay && today > lastWorkingDay;

export const PAN_STAFF_ERROR = 'PAN must be 5 letters, 4 digits, 1 letter';
export const AADHAAR_ERROR = 'Enter the last 4 digits';
export const panOk = (v: string): boolean => /^[A-Z]{5}\d{4}[A-Z]$/.test(v);
export const aadhaarOk = (v: string): boolean => /^\d{4}$/.test(v);
export const maskPan = (v: string): string => (v.length === 10 ? `${v.slice(0, 2)}XXXXX${v.slice(7)}` : v);
export const maskAadhaar = (v: string): string => (v ? `XXXX XXXX ${v}` : '');

/** Next employee code after the highest number used with this prefix. Codes are never reused (BR-06-04). */
export function nextEmployeeCode(prefix: string, used: readonly string[]): string {
  const start = `${prefix}-`;
  let max = 0;
  for (const code of used) {
    if (!code.startsWith(start)) continue;
    const n = Number(code.slice(start.length).replace(/^E/, ''));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}-${String(max + 1).padStart(4, '0')}`;
}

export const EMPLOYEE_CODE_RE = /^[A-Za-z0-9][A-Za-z0-9/_-]{1,19}$/;

/* ---------- documents ---------- */

export const DOCUMENT_TYPES = ['id_proof', 'qualification', 'police', 'other'] as const;
export type StaffDocumentType = (typeof DOCUMENT_TYPES)[number];
export const DOCUMENT_TYPE_LABELS: Record<StaffDocumentType, string> = {
  id_proof: 'ID proof',
  qualification: 'Qualification',
  police: 'Police verification',
  other: 'Other',
};
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_ACCEPT = '.pdf,.jpg,.jpeg,.png';
export const DOCUMENT_FILE_ERROR = 'PDF, JPG or PNG, up to 5 MB';

export type StaffDocumentStatus = 'ok' | 'expiring' | 'expired' | 'missing';
export const DOCUMENT_STATUS_LABELS: Record<StaffDocumentStatus, string> = { ok: 'OK', expiring: 'Expiring', expired: 'Expired', missing: 'Missing' };

export function fileOk(name: string, size: number | undefined): string | null {
  if (!/\.(pdf|jpe?g|png)$/i.test(name)) return DOCUMENT_FILE_ERROR;
  if (size !== undefined && size > MAX_DOCUMENT_BYTES) return DOCUMENT_FILE_ERROR;
  return null;
}

/** OK, Expiring (inside the reminder window) or Expired. A document without an end date is always OK. */
export function documentStatus(validUntil: string | undefined, today: string): StaffDocumentStatus {
  if (!validUntil) return 'ok';
  if (validUntil < today) return 'expired';
  return daysBetween(today, validUntil) <= POLICE_REMINDER_DAYS ? 'expiring' : 'ok';
}

/* ---------- import ---------- */

export const IMPORT_COLUMNS = ['Name', 'Mobile', 'Email', 'Designation', 'Employment type', 'Joining date', 'Gender', 'Date of birth'] as const;
export const IMPORT_TEMPLATE_CSV = `${IMPORT_COLUMNS.join(',')}\nAsha Rawal,9826011111,asha@demo-school.example,PRT Teacher,Permanent,2026-10-01,Female,1992-04-18\n`;

export interface ImportRowInput {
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

export const IMPORT_COLUMN_KEYS: Record<string, keyof Omit<ImportRowInput, 'row'>> = {
  name: 'name',
  mobile: 'mobile',
  email: 'email',
  designation: 'designation',
  'employment type': 'employmentType',
  'joining date': 'joiningDate',
  gender: 'gender',
  'date of birth': 'dob',
};

export function employmentFromText(text: string): EmploymentType | null {
  const t = text.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return (EMPLOYMENT_TYPES as readonly string[]).includes(t) ? (t as EmploymentType) : null;
}

export function genderFromText(text: string): Gender | null {
  const t = text.trim().toLowerCase();
  return (GENDERS as readonly string[]).includes(t) ? (t as Gender) : null;
}
