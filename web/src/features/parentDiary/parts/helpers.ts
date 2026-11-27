import type { DueState, HomeworkAttachmentKind, SubmissionFileDto } from '@/api/dto/diary';
import { dayMonth } from '@/domain/diary';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "Tuesday, 14 Oct" from yyyy-mm-dd (read as a calendar date, never shifted by the time zone). */
export function dayHeading(iso: string): string {
  const weekday = WEEKDAYS[new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))).getUTCDay()] ?? '';
  return `${weekday}, ${dayMonth(iso)}`;
}

/** The due line of a card: "Due 14 Oct", "Due today", "Was due 14 Oct"; nothing for classwork. */
export function dueText(state: DueState, due: string | null): string | null {
  if (!due || state === 'none') return null;
  if (state === 'today') return 'Due today';
  return state === 'past' ? `Was due ${dayMonth(due)}` : `Due ${dayMonth(due)}`;
}

/** "2 homework due" (the word homework has no plural), "Nothing due" at 0. */
export const dueCountText = (n: number): string => (n > 0 ? `${n} homework due` : 'Nothing due');

/** "1 new note", "2 new notes", "No new notes" at 0. */
export const newNotesText = (n: number): string => (n > 0 ? `${n} new ${n === 1 ? 'note' : 'notes'}` : 'No new notes');

export const ATTACHMENT_WORDS: Record<HomeworkAttachmentKind, string> = { photo: 'Photo', pdf: 'PDF', voice: 'Voice note', link: 'Link' };

export const fileCountText = (n: number): string => `${n} ${n === 1 ? 'file' : 'files'}`;

const extensionOf = (name: string): string => (name.includes('.') ? (name.split('.').pop() ?? '').toLowerCase() : '');

/** The kind sent for a picked file: a PDF by its ending, anything else as a photo (the check names a wrong type). */
export function pickedKind(name: string): SubmissionFileDto['kind'] {
  return extensionOf(name) === 'pdf' ? 'pdf' : 'photo';
}

/** What a picked file is called in the drawer; a type the school does not accept is just "File". */
export function pickedWord(name: string, kind: SubmissionFileDto['kind']): string {
  const ext = extensionOf(name);
  if (kind === 'pdf') return 'PDF';
  return ext === 'jpg' || ext === 'jpeg' || ext === 'png' ? 'Photo' : 'File';
}

/** Only http and https addresses become links. */
export const safeLink = (url: string | undefined): string | null => (url && /^https?:\/\//i.test(url) ? url : null);
