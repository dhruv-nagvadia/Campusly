import type { DemoAccount } from '@/mock/types';

/** Demo cast only (web/docs/reference/demo-cast.md). Never a real school or person. */
export const DEMO_OTP = '123456';
export const SCHOOL = 'Demo School Bopal';

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { mobile: '9825030001', user: { id: 'usr_kiran', name: 'Kiran Desai', initials: 'KD', role: 'principal', roleLabel: 'Principal', schoolName: SCHOOL } },
  { mobile: '9825050001', user: { id: 'usr_isha', name: 'Isha Menon', initials: 'IM', role: 'teacher', roleLabel: 'Teacher', schoolName: SCHOOL } },
  { mobile: '9825040005', user: { id: 'usr_hiral', name: 'Hiral Modi', initials: 'HM', role: 'cashier', roleLabel: 'Cashier', schoolName: SCHOOL } },
  { mobile: '9825060002', user: { id: 'usr_suresh', name: 'Suresh Rana', initials: 'SR', role: 'driver', roleLabel: 'Driver', schoolName: SCHOOL } },
];
