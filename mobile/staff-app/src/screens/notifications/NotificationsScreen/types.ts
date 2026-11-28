import type { NotificationTarget } from '@/redux/api/notifications/types';
import type { IconName, ToneName } from '@/utils/types';

export interface NotificationRow {
  id: string;
  title: string;
  body: string;
  when: string;
  read: boolean;
  icon: IconName;
  tone: ToneName;
  link: NotificationTarget | null;
}

export interface NotificationGroup {
  key: string;
  label: string;
  rows: NotificationRow[];
}
