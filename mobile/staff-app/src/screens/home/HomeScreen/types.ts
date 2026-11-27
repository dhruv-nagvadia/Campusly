import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';

import type { MainTabParamList } from '@/navigation/types';

export type HomeNavigation = BottomTabNavigationProp<MainTabParamList, 'Home'>;

export interface TimetableRow {
  id: string;
  start: string;
  end: string;
  subject: string;
  detail: string;
  /** "Now" for the period running, "Next" for the one after it. */
  marker: 'Now' | 'Next' | null;
}
