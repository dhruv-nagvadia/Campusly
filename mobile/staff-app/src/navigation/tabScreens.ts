import type { ComponentType } from 'react';

import ApprovalsScreen from '@/screens/approvals/ApprovalsScreen';
import AttendanceScreen from '@/screens/attendance/AttendanceScreen';
import CollectFeesScreen from '@/screens/fees/CollectFeesScreen';
import PlaceholderScreen from '@/screens/common/PlaceholderScreen';
import HomeScreen from '@/screens/home/HomeScreen';
import MoreScreen from '@/screens/more/MoreScreen';
import type { TabName } from '@/navigation/types';

/** Screens that are built; every other tab shows PlaceholderScreen. */
const TAB_SCREENS: Partial<Record<TabName, ComponentType>> = {
  Home: HomeScreen,
  Attendance: AttendanceScreen,
  Approvals: ApprovalsScreen,
  CollectFees: CollectFeesScreen,
  More: MoreScreen,
};

export const screenForTab = (name: TabName): ComponentType => TAB_SCREENS[name] ?? PlaceholderScreen;
