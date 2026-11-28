import type { HomeworkCardData } from '@/utils/types';

export type DiaryTab = 'homework' | 'notes';

export interface NoteView {
  id: string;
  title: string;
  text: string;
  footer: string;
}

export type DiaryItemView = ({ kind: 'homework' } & HomeworkCardData) | ({ kind: 'note' } & NoteView);

export interface DiarySection {
  key: string;
  heading: string;
  items: DiaryItemView[];
}
