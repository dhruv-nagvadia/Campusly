import type { IconName, ToneName } from '@/utils/types';

export interface NoticeRow {
  id: string;
  title: string;
  preview: string;
  meta: string;
  unread: boolean;
  important: boolean;
  icon: IconName;
  tone: ToneName;
}
