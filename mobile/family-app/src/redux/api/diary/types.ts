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
  /** Steps or notes the teacher added, shown on the detail screen. */
  instructions: string[];
}

export interface NoteEntry {
  kind: 'note';
  id: string;
  title: string;
  text: string;
  postedAt: string;
  teacherName: string;
  read: boolean;
  /** Chat thread the reply goes to. */
  threadId: string;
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

export interface ReplyNoteBody {
  noteId: string;
  text: string;
}
