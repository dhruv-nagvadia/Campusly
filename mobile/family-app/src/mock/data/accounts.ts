import type { DemoAccount } from '@/mock/types';

/** Demo cast only (web/docs/reference/demo-cast.md). Never a real school or person. */
export const DEMO_OTP = '123456';

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    mobile: '9825070001',
    user: {
      id: 'usr_nirav',
      name: 'Nirav Sharma',
      initials: 'NS',
      role: 'parent',
      roleLabel: 'Parent',
      schoolName: 'Demo School Bopal',
    },
  },
];
