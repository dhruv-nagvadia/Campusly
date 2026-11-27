export interface Attachment {
  name: string;
  sizeLabel: string;
}

export interface HomeworkEntry {
  kind: 'homework';
  id: string;
  subject: string;
  title: string;
  details: string;
  postedAt: string;
  dueDate: string;
  teacherName: string;
  attachment: Attachment | null;
  done: boolean;
}

export interface NoteEntry {
  kind: 'note';
  id: string;
  title: string;
  text: string;
  postedAt: string;
  teacherName: string;
  read: boolean;
}

export type DiaryEntry = HomeworkEntry | NoteEntry;

export interface DiaryFeed {
  /** Newest first. */
  entries: DiaryEntry[];
  unreadNotes: number;
}

export interface MarkHomeworkBody {
  id: string;
  done: boolean;
}
