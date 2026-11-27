import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';

import type { MainTabParamList } from '@/navigation/types';

export type HomeNavigation = BottomTabNavigationProp<MainTabParamList, 'Home'>;

export interface UpcomingRow {
  id: string;
  title: string;
  monthTag: string;
  day: string;
  when: string;
}
