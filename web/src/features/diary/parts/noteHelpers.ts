import type { NoteCategory } from '@/api/dto/diary';
import type { NoteHistoryKind, NoteLanguage, NoteListTab, NoteRowDto, NoteSeenState, NoteStatus } from '@/api/dto/diaryNotes';
import { formatDate } from '@/lib/format';

/** Flow 14b-II (staff pages b8 to b12): labels and the small rules the screens check on the device before the server answers. */

export const NOTE_CATEGORIES: readonly NoteCategory[] = ['appreciation', 'academic', 'behaviour', 'health', 'general'];
export const CATEGORY_LABEL: Record<NoteCategory, string> = { appreciation: 'Appreciation', academic: 'Academic', behaviour: 'Behaviour', health: 'Health', general: 'General' };
export const LANGUAGE_LABEL: Record<NoteLanguage, string> = { en: 'English', gu: 'Gujarati', hi: 'Hindi' };
export const STATUS_LABEL: Record<NoteStatus, string> = { awaiting: 'Waiting for check', sent: 'Sent', returned: 'Returned', withdrawn: 'Withdrawn' };
export const TAB_LABEL: Record<NoteListTab, string> = { sent: 'Sent', waiting: 'Waiting for check', returned: 'Returned', needs_reply: 'Needs reply' };
export const SEEN_LABEL: Record<NoteSeenState, string> = { seen: 'Seen', not_seen: 'Not seen', phone: 'Informed by phone', undelivered: 'Could not deliver' };

export const NOTE_TABS: readonly NoteListTab[] = ['sent', 'waiting', 'returned', 'needs_reply'];
export const isNoteTab = (v: string | null): v is NoteListTab => NOTE_TABS.some((t) => t === v);
export const isCategory = (v: string | null): v is NoteCategory => NOTE_CATEGORIES.some((c) => c === v);
export const isSeenState = (v: string | null): v is NoteSeenState => v === 'seen' || v === 'not_seen' || v === 'phone' || v === 'undelivered';

/** The script of the text: Gujarati letters give Gujarati, Devanagari gives Hindi, anything else English. */
export function detectLanguage(text: string): NoteLanguage {
  let gu = 0;
  let hi = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    if (c >= 0x0a80 && c <= 0x0aff) gu += 1;
    else if (c >= 0x0900 && c <= 0x097f) hi += 1;
  }
  return gu === 0 && hi === 0 ? 'en' : gu >= hi ? 'gu' : 'hi';
}

export const LANG_ATTR: Record<NoteLanguage, string> = { en: 'en', gu: 'gu', hi: 'hi' };

export const NOTE_TEXT_MIN = 8;
/** A reply in the thread is 1 to 1,000 characters; the "Informed by phone" remark 5 to 300. */
export const REPLY_MAX = 1000;
export const REMARK_MIN = 5;
export const REMARK_MAX = 300;

/** The words of a history line of a note. */
export const HISTORY_LABEL: Record<NoteHistoryKind, string> = {
  created: 'Written',
  edited: 'Edited',
  sent_for_approval: 'Sent for a check',
  approved: 'Approved',
  returned: 'Returned',
  sent: 'Sent to the parents',
  withdrawn: 'Withdrawn',
  phone: 'Informed by phone',
  undelivered: 'Could not deliver',
};

/** The text rules of NT3 (8 to 1,000 characters unless a voice note is attached); null when fine. */
export function checkNoteText(text: string, hasVoice: boolean, max: number): string | null {
  const t = text.trim();
  if (t.length > max) return `Use at most ${max} characters.`;
  if (t.length === 0) return hasVoice ? null : 'Write the note';
  if (t.length < NOTE_TEXT_MIN) return `Write at least ${NOTE_TEXT_MIN} characters, or leave it empty and attach a voice note.`;
  return null;
}

/** Voice note length: whole seconds from 1 up to the rule. */
export function checkVoiceSeconds(raw: string, max: number): string | null {
  const s = raw.trim();
  if (!/^\d+$/.test(s) || Number(s) < 1) return 'Enter the length of the voice note in whole seconds.';
  if (Number(s) > max) return `A voice note can be up to ${max} seconds.`;
  return null;
}

/** "Seen by Nirav Sharma, 14 Oct 2026", "Not seen · 3 school days", "Informed by phone", "Could not deliver" for a Sent note; "" otherwise. */
export function seenLine(row: Pick<NoteRowDto, 'status' | 'seen' | 'seenBy' | 'seenAt' | 'daysSinceSent'>): string {
  if (row.status !== 'sent' || !row.seen) return '';
  if (row.seen === 'seen') return `Seen by ${row.seenBy ?? 'a parent'}${row.seenAt ? `, ${formatDate(row.seenAt)}` : ''}`;
  if (row.seen === 'not_seen') return row.daysSinceSent && row.daysSinceSent > 0 ? `Not seen · ${row.daysSinceSent} school ${row.daysSinceSent === 1 ? 'day' : 'days'}` : 'Not seen';
  return SEEN_LABEL[row.seen];
}

export const schoolDays = (n: number): string => `${n} school ${n === 1 ? 'day' : 'days'}`;
export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Fresh pages of a list keep the filters in the address; a patch with '' removes a key. */
export function patchParams(prev: URLSearchParams, patch: Record<string, string>): URLSearchParams {
  const next = new URLSearchParams(prev);
  for (const [k, v] of Object.entries(patch)) {
    if (v) next.set(k, v);
    else next.delete(k);
  }
  return next;
}
