import type { ComponentType } from 'react';

import PlaceholderScreen from '@/screens/common/PlaceholderScreen';
import DiaryScreen from '@/screens/diary/DiaryScreen';
import FeesScreen from '@/screens/fees/FeesScreen';
import HomeScreen from '@/screens/home/HomeScreen';
import MessagesScreen from '@/screens/messages/MessagesScreen';
import MoreScreen from '@/screens/more/MoreScreen';
import type { TabName } from '@/navigation/types';

/** Screens that are built; every other tab shows PlaceholderScreen. */
const TAB_SCREENS: Partial<Record<TabName, ComponentType>> = {
  Home: HomeScreen,
  Fees: FeesScreen,
  Diary: DiaryScreen,
  Messages: MessagesScreen,
  More: MoreScreen,
};

export const screenForTab = (name: TabName): ComponentType => TAB_SCREENS[name] ?? PlaceholderScreen;
