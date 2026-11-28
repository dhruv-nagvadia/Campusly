import type { ComponentType } from 'react';

import ApprovalsScreen from '@/screens/approvals/ApprovalsScreen';
import AttendanceScreen from '@/screens/attendance/AttendanceScreen';
import StudentAttendanceScreen from '@/screens/attendance/StudentAttendanceScreen';
import ParentChatScreen from '@/screens/chat/ParentChatScreen';
import CollectFeesScreen from '@/screens/fees/CollectFeesScreen';
import CollectionScreen from '@/screens/fees/CollectionScreen';
import ReceiptsScreen from '@/screens/fees/ReceiptsScreen';
import HomeScreen from '@/screens/home/HomeScreen';
import HomeworkScreen from '@/screens/homework/HomeworkScreen';
import LeaveScreen from '@/screens/me/LeaveScreen';
import PunchScreen from '@/screens/me/PunchScreen';
import MoreScreen from '@/screens/more/MoreScreen';
import NoticesScreen from '@/screens/notices/NoticesScreen';
import TripScreen from '@/screens/trip/TripScreen';
import type { TabName } from '@/navigation/types';

/** Every tab has a built screen. */
const TAB_SCREENS: Record<TabName, ComponentType> = {
  Home: HomeScreen,
  Approvals: ApprovalsScreen,
  StudentAttendance: StudentAttendanceScreen,
  Collection: CollectionScreen,
  Attendance: AttendanceScreen,
  Homework: HomeworkScreen,
  ParentChat: ParentChatScreen,
  CollectFees: CollectFeesScreen,
  Receipts: ReceiptsScreen,
  Trip: TripScreen,
  MyAttendance: PunchScreen,
  Leave: LeaveScreen,
  Notices: NoticesScreen,
  More: MoreScreen,
};

export const screenForTab = (name: TabName): ComponentType => TAB_SCREENS[name];
