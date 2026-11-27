import type { RoleKey } from '@/domain/roles';

/** Campusly Family: the three middle tabs of each role, by menu label (the first that exist are used). */
export const FAMILY_TABS: Partial<Record<RoleKey, string[]>> = {
  parent: ['Fees', 'Diary', 'Messages'],
  student: ['Exams', 'Notices', 'Homework'],
};
