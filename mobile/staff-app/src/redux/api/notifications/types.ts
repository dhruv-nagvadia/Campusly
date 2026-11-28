import type { IconName, ToneName } from '@/utils/types';

/** Where a notification opens. */
export type NotificationTarget =
  | 'Approvals'
  | 'ParentChat'
  | 'Homework'
  | 'Notices'
  | 'Trip'
  | 'Collection'
  | 'Receipts'
  | 'Leave'
  | 'Attendance'
  | 'StudentAttendance';

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  at: string;
  read: boolean;
  icon: IconName;
  tone: ToneName;
  target: NotificationTarget | null;
}
