import type { LinkingOptions } from '@react-navigation/native';

import type { RootStackParamList } from '@/navigation/types';

/** Deep links, for example campusly-family://fees (also used to open a tab from a notification later). */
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
          More: 'more',
        },
      },
    },
  },
};
