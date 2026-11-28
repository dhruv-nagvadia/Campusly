import type { NavigatorScreenParams } from '@react-navigation/native';

import type { SessionUser } from '@/redux/api/auth/types';
import type { IconName } from '@/utils/types';

/** Every tab any role can have. Parent: Home, Fees, Diary, Messages, More. Student: Home, Exams, Notices, Homework, More. */
export type MainTabParamList = {
  Home: undefined;
  Fees: undefined;
  Diary: undefined;
  Messages: undefined;
  Exams: undefined;
  Notices: undefined;
  Homework: undefined;
  More: undefined;
};

export type RootStackParamList = {
  Login: undefined;
  Otp: { mobile: string; maskedMobile: string; demoCode: string };
  ProfilePicker: { profiles: SessionUser[] };
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
  BusTracking: undefined;
  Results: undefined;
  ResultDetail: { id: string };
  Attendance: undefined;
  Calendar: undefined;
  Pickup: { id: string };
  Notifications: undefined;
  ChildProfile: undefined;
  Receipt: { id: string };
  PaymentSuccess: { receiptId: string };
  HomeworkDetail: { id: string };
  CircularDetail: { id: string };
  ChatThread: { id: string };
  Settings: undefined;
};

export type AuthStackParamList = Pick<RootStackParamList, 'Login' | 'Otp' | 'ProfilePicker'>;

export type TabName = keyof MainTabParamList;
export type DetailRoute = Exclude<keyof RootStackParamList, 'Login' | 'Otp' | 'ProfilePicker' | 'Main'>;

export interface TabItem {
  name: TabName;
  label: string;
  icon: IconName;
  activeIcon: IconName;
}
