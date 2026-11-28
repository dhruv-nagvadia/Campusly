export type NotificationKind = 'fees' | 'homework' | 'circular' | 'bus' | 'result' | 'pickup' | 'attendance' | 'chat';

/** Screen a notification opens, with its id when it has one. */
export interface NotificationLink {
  screen: 'Fees' | 'HomeworkDetail' | 'CircularDetail' | 'BusTracking' | 'ResultDetail' | 'Pickup' | 'Attendance' | 'ChatThread';
  id?: string;
}

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  at: string;
  read: boolean;
  link: NotificationLink | null;
}
