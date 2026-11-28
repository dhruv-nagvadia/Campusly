import type { LinkingOptions } from '@react-navigation/native';

import type { RootStackParamList } from '@/navigation/types';

/** Deep links, for example campusly-family://bus or campusly-family://results/res_half. Notifications use the same routes. */
export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ['campusly-family://'],
  config: {
    screens: {
      Login: 'login',
      Main: {
        screens: {
          Home: 'home',
          Fees: 'fees',
          Diary: 'diary',
          Messages: 'messages',
          Exams: 'exams',
          Notices: 'notices',
          Homework: 'homework',
          More: 'more',
        },
      },
      BusTracking: 'bus',
      Results: 'results',
      ResultDetail: 'results/:id',
      Attendance: 'attendance',
      Calendar: 'calendar',
      Pickup: 'pickup/:id',
      Notifications: 'notifications',
      ChildProfile: 'child',
      Receipt: 'receipt/:id',
      HomeworkDetail: 'homework/:id',
      CircularDetail: 'circular/:id',
      ChatThread: 'chat/:id',
      Settings: 'settings',
    },
  },
};
