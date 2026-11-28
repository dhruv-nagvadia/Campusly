import type { NavigatorScreenParams } from '@react-navigation/native';

import type { IconName } from '@/utils/types';

export type AuthStackParamList = {
  Login: undefined;
  Otp: { mobile: string; maskedMobile: string; demoCode: string };
};

/** Every tab any staff role can have. Each role shows Home, three middle tabs, and More (driver: Trip, Attendance, Leave, Notices). */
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
  Trip: undefined;
  MyAttendance: undefined;
  Leave: undefined;
  Notices: undefined;
  More: undefined;
};

export type RootStackParamList = AuthStackParamList & {
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
  Notifications: undefined;
  AllNotices: undefined;
  NoticeDetail: { id: string };
  ChatThread: { id: string };
  HomeworkDetail: { id: string };
  GiveHomework: undefined;
  Timetable: undefined;
  Punch: undefined;
  Leaves: undefined;
  ApplyLeave: undefined;
  ApprovalDetail: { id: string };
  ClassAbsentees: { id: string };
  AllReceipts: undefined;
  ReceiptDetail: { id: string };
  CollectSuccess: { receiptId: string };
  TripRoute: undefined;
  Settings: undefined;
};

export type TabName = keyof MainTabParamList;

export interface TabItem {
  name: TabName;
  label: string;
  icon: IconName;
  activeIcon: IconName;
}
