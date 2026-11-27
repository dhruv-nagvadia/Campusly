import type { RoleKey } from '@/domain/roles';

/** Campusly Staff: the three middle tabs of each role, by menu label (the first that exist are used, then the menu order). */
export const STAFF_TABS: Partial<Record<RoleKey, string[]>> = {
  principal: ['Approvals', 'Student attendance', 'Collection'],
  vice_principal: ['Approvals', 'Student attendance', 'Students'],
  section_head: ['Approvals', 'Student attendance', 'Students'],
  coordinator: ['Approvals', 'Student attendance', 'Students'],
  administrative_officer: ['Approvals', 'Students', 'Student attendance'],
  hr_executive: ['Approvals', 'Staff attendance', 'Leave requests'],
  teacher: ['Attendance', 'Homework', 'Chat with parents'],
  accountant: ['Collect fees', 'Collection', 'Receipts'],
  cashier: ['Collect fees', 'Collection', 'Receipts'],
  counsellor: ['Enquiries', 'Applications', 'My attendance'],
  receptionist: ['Enquiries', 'My attendance', 'Notices'],
  driver: ['My attendance', 'Leave', 'Notices'],
  department_staff: ['Services', 'My attendance', 'Leave'],
  staff: ['My attendance', 'Leave', 'Notices'],
};
