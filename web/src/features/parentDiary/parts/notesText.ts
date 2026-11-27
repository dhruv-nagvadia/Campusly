import type { NoteVoiceDto, ParentNoteRowDto } from '@/api/dto/diaryNotes';
import { formatDate } from '@/lib/format';

/** Sentences and small rules of the parent's Notes screens (b16, b17). */

export const NOTES_EMPTY_TITLE = 'No notes yet.';
export const NOTE_NOT_FOUND = 'This note was not found.';
export const VOICE_NOTE = 'Voice notes play in the real app.';
export const ACK_HELPER = 'Tell the teacher you have read it. This cannot be undone.';
export const OPEN_TO_READ = 'Open the note to read all of it.';

/** The list cuts a long note here; the note page shows all of it. */
export const LIST_TEXT_MAX = 300;

/** "Voice note · Note.m4a · 0:45" (the demo keeps the name and the length, never the sound). */
export function voiceLine(v: NoteVoiceDto): string {
  const sec = Math.max(0, Math.round(v.durationSec));
  return `Voice note · ${v.name} · ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/** The text of a note for the list: whole when short, cut at a word with an ellipsis when long. */
export function listText(text: string): { text: string; cut: boolean } {
  if (text.length <= LIST_TEXT_MAX) return { text, cut: false };
  const head = text.slice(0, LIST_TEXT_MAX);
  const space = head.lastIndexOf(' ');
  return { text: `${(space > LIST_TEXT_MAX / 2 ? head.slice(0, space) : head).trimEnd()}…`, cut: true };
}

/** "Seen by Nirav Sharma, 14 Oct 2026", "You acknowledged this note.", or "" when nobody has. */
export function seenText(n: Pick<ParentNoteRowDto, 'acknowledged' | 'acknowledgedBy' | 'acknowledgedAt' | 'youAcknowledged'>): string {
  if (n.youAcknowledged) return 'You acknowledged this note.';
  if (!n.acknowledged) return '';
  return `Seen by ${n.acknowledgedBy ?? 'a parent'}${n.acknowledgedAt ? `, ${formatDate(n.acknowledgedAt)}` : ''}`;
}

export const repliesText = (n: number): string => `${n} ${n === 1 ? 'reply' : 'replies'}`;

/** A new note is a Sent one that nobody in the family has acknowledged (A5). */
export const isNewNote = (n: Pick<ParentNoteRowDto, 'status' | 'acknowledged'>): boolean => n.status === 'sent' && !n.acknowledged;

export const REPLY_EMPTY = 'Write a reply';
export const replyTooLong = (max: number): string => `Use at most ${max.toLocaleString('en-IN')} characters.`;

/** The reply text rule on the device before the server answers; null when fine. */
export function checkReply(text: string, max: number): string | null {
  const t = text.trim();
  if (t.length === 0) return REPLY_EMPTY;
  return t.length > max ? replyTooLong(max) : null;
}
