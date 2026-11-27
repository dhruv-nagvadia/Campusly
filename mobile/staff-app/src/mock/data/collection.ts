import type { CollectStudent, StudentDue } from '@/redux/api/collection/types';

/** Aarav's family matches the Family app (Nirav Sharma). The other families are generated demo names. */
export const COLLECT_STUDENTS: CollectStudent[] = [
  { id: 'stu_aarav', name: 'Aarav Sharma', initials: 'AS', classLabel: 'Class 5-A', roll: 12, admissionNo: 'BOP/26/0412', parentName: 'Nirav Sharma', parentMobile: '9825070001' },
  { id: 'stu_diya', name: 'Diya Shah', initials: 'DS', classLabel: 'Class 5-A', roll: 3, admissionNo: 'BOP/26/0388', parentName: 'Komal Shah', parentMobile: '9825071003' },
  { id: 'stu_kabir', name: 'Kabir Joshi', initials: 'KJ', classLabel: 'Class 5-A', roll: 4, admissionNo: 'BOP/25/0291', parentName: 'Vikram Joshi', parentMobile: '9825071004' },
  { id: 'stu_aanya', name: 'Aanya Patel', initials: 'AP', classLabel: 'Class 5-A', roll: 1, admissionNo: 'BOP/24/0175', parentName: 'Hetal Patel', parentMobile: '9825071001' },
];

export const buildDues = (): Record<string, StudentDue[]> => ({
  stu_aarav: [
    { id: 'due_aarav_t2', title: 'Term 2 tuition', dueDate: '2026-12-10T00:00:00', amount: 18400, status: 'due' },
    { id: 'due_aarav_tr4', title: 'Transport · Jan-Mar', dueDate: '2027-01-10T00:00:00', amount: 6500, status: 'upcoming' },
  ],
  stu_diya: [
    { id: 'due_diya_t2', title: 'Term 2 tuition', dueDate: '2026-12-10T00:00:00', amount: 18400, status: 'due' },
  ],
  stu_kabir: [
    { id: 'due_kabir_t1', title: 'Term 1 tuition (balance)', dueDate: '2026-06-10T00:00:00', amount: 4200, status: 'overdue' },
    { id: 'due_kabir_t2', title: 'Term 2 tuition', dueDate: '2026-12-10T00:00:00', amount: 18400, status: 'due' },
  ],
  stu_aanya: [],
});

export const OPENING_CASH_IN_HAND = 38200;
export const NEXT_RECEIPT_SERIAL = 413;
