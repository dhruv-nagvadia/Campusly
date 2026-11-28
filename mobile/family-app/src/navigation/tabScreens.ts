import type { ComponentType } from 'react';

import type { FamilyRole } from '@/redux/api/auth/types';
import DiaryScreen from '@/screens/diary/DiaryScreen';
import FeesScreen from '@/screens/fees/FeesScreen';
import HomeScreen from '@/screens/home/HomeScreen';
import MessagesScreen from '@/screens/messages/MessagesScreen';
import MoreScreen from '@/screens/more/MoreScreen';
import ExamsScreen from '@/screens/student/ExamsScreen';
import NoticesScreen from '@/screens/student/NoticesScreen';
import StudentHomeScreen from '@/screens/student/StudentHomeScreen';
import StudentHomeworkScreen from '@/screens/student/StudentHomeworkScreen';
import type { TabName } from '@/navigation/types';

const SCREENS: Record<FamilyRole, Partial<Record<TabName, ComponentType>>> = {
  parent: { Home: HomeScreen, Fees: FeesScreen, Diary: DiaryScreen, Messages: MessagesScreen, More: MoreScreen },
  student: { Home: StudentHomeScreen, Exams: ExamsScreen, Notices: NoticesScreen, Homework: StudentHomeworkScreen, More: MoreScreen },
};

export const screenForTab = (role: FamilyRole, name: TabName): ComponentType => SCREENS[role][name] ?? MoreScreen;
