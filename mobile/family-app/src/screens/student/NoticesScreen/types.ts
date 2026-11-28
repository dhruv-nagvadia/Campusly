import type { IconName, ToneName } from '@/utils/types';

export interface NoticeListRow {
  id: string;
  title: string;
  preview: string;
  when: string;
  unread: boolean;
  icon: IconName;
  tone: ToneName;
}
