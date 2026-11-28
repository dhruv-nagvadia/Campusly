import { db } from '@/mock/db';
import { MockHttpError } from '@/mock/mockError';
import { queueAutoReply, addMessage } from '@/mock/routes/messages';
import { requireProfile } from '@/mock/session';
import type { MockHandler } from '@/mock/types';
import type { DiaryFeed, HomeworkEntry, MarkHomeworkBody, NoteEntry, ReplyNoteBody } from '@/redux/api/diary/types';

export const homework = () => db.diary.filter((entry): entry is HomeworkEntry => entry.kind === 'homework');
export const notes = () => db.diary.filter((entry): entry is NoteEntry => entry.kind === 'note');

export const diaryRoutes: Record<string, MockHandler> = {
  'GET /diary': (): DiaryFeed => {
    requireProfile();
    const entries = [...db.diary].sort((a, b) => b.postedAt.localeCompare(a.postedAt));
    return { entries, unreadNotes: notes().filter((note) => !note.read).length };
  },
  'GET /diary/homework': (_body, params): HomeworkEntry => {
    requireProfile();
    const item = homework().find((entry) => entry.id === params.id);
    if (!item) throw new MockHttpError(404, 'This homework was removed by the teacher.');
    return item;
  },
  'POST /diary/homework/done': (body) => {
    requireProfile();
    const { id, done } = body as MarkHomeworkBody;
    const item = homework().find((entry) => entry.id === id);
    if (!item) throw new MockHttpError(404, 'This homework was removed by the teacher.');
    item.done = done;
    return { ok: true };
  },
  'POST /diary/notes/read': () => {
    requireProfile();
    notes().forEach((note) => {
      note.read = true;
    });
    return { ok: true };
  },
  'POST /diary/notes/reply': (body) => {
    requireProfile('parent');
    const { noteId, text } = body as ReplyNoteBody;
    const note = notes().find((entry) => entry.id === noteId);
    if (!note) throw new MockHttpError(404, 'This note was removed.');
    if (text.trim().length < 2) throw new MockHttpError(422, 'Write a reply first.');
    addMessage(note.threadId, 'me', text.trim());
    queueAutoReply(note.threadId);
    return { ok: true };
  },
};
