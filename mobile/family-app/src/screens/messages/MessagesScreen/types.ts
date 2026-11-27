import type { CircularTag } from '@/redux/api/messages/types';
import type { IconName } from '@/utils/types';

export type MessagesTab = 'circulars' | 'chat';

export interface CircularRow {
  id: string;
  title: string;
  preview: string;
  date: string;
  unread: boolean;
  icon: IconName;
  tag: CircularTag | null;
}

export type { ThreadListItem as ThreadRow } from '@/components/ThreadList/types';
