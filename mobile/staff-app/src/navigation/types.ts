import type { NavigatorScreenParams } from '@react-navigation/native';

import type { IconName } from '@/utils/types';

export type AuthStackParamList = {
  Login: undefined;
  Otp: { mobile: string; maskedMobile: string; demoCode: string };
};

/** Every tab any staff role can have. Each role shows Home, three of the middle tabs, and More. */
export type MainTabParamList = {
  Home: undefined;
  Approvals: undefined;
  StudentAttendance: undefined;
  Collection: undefined;
  Attendance: undefined;
  Homework: undefined;
  ParentChat: undefined;
  CollectFees: { studentId?: string } | undefined;
  Receipts: undefined;
  MyAttendance: undefined;
  Leave: undefined;
  Notices: undefined;
  More: undefined;
};

export type RootStackParamList = AuthStackParamList & {
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
};

export type TabName = keyof MainTabParamList;

export interface TabItem {
  name: TabName;
  label: string;
  icon: IconName;
  activeIcon: IconName;
}
