import type { DemoAccountOption } from '@/dev/types';

/** Shown on the sign-in screen while the app runs on demo data (API_MODE 'mock'). Demo cast only. */
export const DEMO_ACCOUNTS: DemoAccountOption[] = [
  { mobile: '9825050001', name: 'Isha Menon', initials: 'IM', role: 'Teacher' },
  { mobile: '9825030001', name: 'Kiran Desai', initials: 'KD', role: 'Principal' },
  { mobile: '9825040005', name: 'Hiral Modi', initials: 'HM', role: 'Cashier' },
  { mobile: '9825060002', name: 'Suresh Rana', initials: 'SR', role: 'Driver' },
];
