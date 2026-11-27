import type { Attachment } from '@/redux/api/diary/types';
import type { IconName, ToneName } from '@/utils/types';

export type DiaryTab = 'homework' | 'notes';

export interface HomeworkView {
  kind: 'homework';
  id: string;
  subject: string;
  subjectTone: ToneName;
  subjectIcon: IconName;
  title: string;
  details: string;
  dueLabel: string;
  dueTone: ToneName;
  footer: string;
  attachment: Attachment | null;
  done: boolean;
}

export interface NoteView {
  kind: 'note';
  id: string;
  title: string;
  text: string;
  footer: string;
}

export type DiaryItemView = HomeworkView | NoteView;

export interface DiarySection {
  key: string;
  heading: string;
  items: DiaryItemView[];
}
