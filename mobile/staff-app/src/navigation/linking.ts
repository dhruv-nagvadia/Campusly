import type { LinkingOptions } from '@react-navigation/native';

import type { RootStackParamList } from '@/navigation/types';

/** Deep links, for example campusly-staff://collect?studentId=stu_aarav or campusly-staff://receipt/rc_412. */
export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ['campusly-staff://'],
  config: {
    screens: {
      Login: 'login',
      Main: {
        screens: {
          Home: 'home',
          Attendance: 'attendance',
          Approvals: 'approvals',
          StudentAttendance: 'school-attendance',
          Collection: 'collection',
          CollectFees: 'collect',
          Receipts: 'receipts',
          Homework: 'homework',
          ParentChat: 'chat',
          Trip: 'trip',
          MyAttendance: 'my-attendance',
          Leave: 'leave',
          More: 'more',
        },
      },
      Notifications: 'notifications',
      AllNotices: 'notices',
      NoticeDetail: 'notice/:id',
      ChatThread: 'chat/:id',
      HomeworkDetail: 'homework/:id',
      Timetable: 'timetable',
      Punch: 'punch',
      Leaves: 'leaves',
      ApprovalDetail: 'approval/:id',
      ClassAbsentees: 'class/:id',
      ReceiptDetail: 'receipt/:id',
      Settings: 'settings',
      TripRoute: 'route',
    },
  },
};
