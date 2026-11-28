import type { DemoAccount } from '@/mock/types';

/** Demo cast only (web/docs/reference/demo-cast.md). Never a real school or person. */
export const DEMO_OTP = '123456';
export const SCHOOL = 'Demo School Bopal';

/** One mobile, two profiles: Nirav Sharma (parent) and his son Aarav (student), as in the demo cast. */
export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    mobile: '9825070001',
    profiles: [
      { id: 'usr_nirav', name: 'Nirav Sharma', initials: 'NS', role: 'parent', roleLabel: 'Parent', schoolName: SCHOOL, detail: 'Father of Aarav' },
      { id: 'usr_aarav', name: 'Aarav Sharma', initials: 'AS', role: 'student', roleLabel: 'Student', schoolName: SCHOOL, detail: 'Class 5-A · Roll 12' },
    ],
  },
];
