import type { ToneName } from '@/utils/types';

export type CircularCategory = 'event' | 'notice' | 'holiday' | 'fees' | 'exam' | 'transport';

export interface CircularTag {
  label: string;
  tone: ToneName;
}

export interface CircularQuestion {
  prompt: string;
  options: string[];
  /** The family's answer; null until answered. */
  answer: string | null;
  answeredAt: string | null;
  deadline: string;
}

export interface Circular {
  id: string;
  title: string;
  preview: string;
  body: string;
  sender: string;
  sentAt: string;
  category: CircularCategory;
  read: boolean;
  tag: CircularTag | null;
  attachment: { name: string; sizeLabel: string } | null;
  question: CircularQuestion | null;
}

export interface ChatThreadSummary {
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
  threads: ChatThreadSummary[];
  unreadCirculars: number;
}

export interface MarkCircularReadBody {
  id: string;
}

export interface AnswerCircularBody {
  id: string;
  answer: string;
}
