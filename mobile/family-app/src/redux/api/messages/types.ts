import type { ToneName } from '@/utils/types';

export type CircularCategory = 'event' | 'notice' | 'holiday' | 'fees';

export interface CircularTag {
  label: string;
  tone: ToneName;
}

export interface Circular {
  id: string;
  title: string;
  preview: string;
  sentAt: string;
  category: CircularCategory;
  read: boolean;
  tag: CircularTag | null;
}

export interface ChatThread {
  id: string;
  teacherName: string;
  initials: string;
  roleLabel: string;
  lastMessage: string;
  lastAt: string;
  unread: number;
  replyWindow: string;
}

export interface MessagesSummary {
  circulars: Circular[];
  threads: ChatThread[];
  unreadCirculars: number;
}

export interface MarkCircularReadBody {
  id: string;
}
