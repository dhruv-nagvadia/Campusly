import type { LinkingOptions } from '@react-navigation/native';

import type { RootStackParamList } from '@/navigation/types';

/** Deep links, for example campusly-staff://collect?studentId=stu_aarav (also for notifications later). */
export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ['campusly-staff://'],
  config: {
    screens: {
      Login: 'login',
      Main: {
        screens: {
          Home: 'home',
          Attendance: 'attendance',
          Approvals: 'approvals',
          CollectFees: 'collect',
          More: 'more',
        },
      },
    },
  },
};
