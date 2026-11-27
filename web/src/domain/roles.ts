/**
 * Roles and workspace kinds. Shared by the UI and the mock server; a real backend must return
 * the same keys. Source: docs/reference/roles-and-approvals.md
 */

export const ROLE_KEYS = [
  'platform_admin',
  'support',
  'finance',
  'trustee',
  'principal',
  'vice_principal',
  'section_head',
  'coordinator',
  'administrative_officer',
  'counsellor',
  'receptionist',
  'accountant',
  'cashier',
  'hr_executive',
  'teacher',
  'department_staff',
  'staff',
  'driver',
  'parent',
  'student',
] as const;

export type RoleKey = (typeof ROLE_KEYS)[number];

export const ROLE_LABELS: Record<RoleKey, string> = {
  platform_admin: 'Platform admin',
  support: 'Support',
  finance: 'Finance',
  trustee: 'Trustee',
  principal: 'Principal',
  vice_principal: 'Vice Principal',
  section_head: 'Section Head',
  coordinator: 'Coordinator',
  administrative_officer: 'Administrative Officer',
  counsellor: 'Admission Counsellor',
  receptionist: 'Receptionist',
  accountant: 'Accountant',
  cashier: 'Cashier',
  hr_executive: 'HR Executive',
  teacher: 'Teacher',
  department_staff: 'Department staff',
  staff: 'Staff',
  driver: 'Driver',
  parent: 'Parent',
  student: 'Student',
};

/** Where a workspace lives: the SaaS console, the Trust (organization), one school, or a family app. */
export type WorkspaceKind = 'platform' | 'trust' | 'school' | 'parent' | 'student';

export const TRUSTEE_LEVELS = ['Owner', 'Full access', 'Approver', 'View only'] as const;
export type TrusteeLevel = (typeof TRUSTEE_LEVELS)[number];

/** Which surface a role normally uses. Phone-first roles still work in a browser during the build. */
export type Surface = 'console' | 'web' | 'app';

export const ROLE_SURFACE: Record<RoleKey, Surface> = {
  platform_admin: 'console',
  support: 'console',
  finance: 'console',
  trustee: 'web',
  principal: 'web',
  vice_principal: 'web',
  section_head: 'web',
  coordinator: 'web',
  administrative_officer: 'web',
  counsellor: 'web',
  receptionist: 'web',
  accountant: 'web',
  cashier: 'web',
  hr_executive: 'web',
  teacher: 'web',
  department_staff: 'web',
  staff: 'app',
  driver: 'app',
  parent: 'app',
  student: 'app',
};
