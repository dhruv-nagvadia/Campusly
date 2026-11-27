import type { NoteCategory } from '@/api/dto/diary';
import type { NoteAckSource, NoteLanguage, NoteSeenState, NoteStatus } from '@/api/dto/diaryNotes';
import { checkReason, readPercent } from './communication';

/**
 * Flow 14b-II rules of notes to the guardians of one child: categories, limits, statuses, the "seen" state, school days without an
 * acknowledgement, templates and the behaviour points. Pure functions shared by the screens and the mock server.
 * Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14b-diary.md (sections 3.4 to 3.8, 4 NT1 to NT8, PV1 to PV10, BL1; 20).
 */

/* ---------- limits ---------- */

export const NOTE_TEXT_MIN = 8;
export const NOTE_TEXT_MAX = 1000;
export const REPLY_MIN = 1;
export const REPLY_MAX = 1000;
export const REMARK_MIN = 5;
export const REMARK_MAX = 300;
export const TEMPLATE_MIN = 8;
export const TEMPLATE_MAX = 300;
/** "Do not send notes": reason 5 to 200 characters, letter reference up to 60. */
export const BLOCK_REASON_MIN = 5;
export const BLOCK_REASON_MAX = 200;
export const LETTER_REF_MAX = 60;
/** Replies one guardian may add to one note in a day (Q28). */
export const REPLIES_PER_DAY = 20;
/** Lists send this many notes a page; the preview in a list is cut at 120 characters. */
export const NOTE_PAGE_SIZE = 20;
export const PARENT_NOTE_PAGE_SIZE = 30;
export const PREVIEW_MAX = 120;
/** A reason (return, withdraw) is 5 to 300 characters, the same limits as every other Flow 14 reason. */
export { checkReason };

/* ---------- categories ---------- */

export const NOTE_CATEGORIES: readonly NoteCategory[] = ['appreciation', 'academic', 'behaviour', 'health', 'general'];
export const CATEGORY_LABELS: Record<NoteCategory, string> = { appreciation: 'Appreciation', academic: 'Academic', behaviour: 'Behaviour', health: 'Health', general: 'General' };
export const isCategory = (v: unknown): v is NoteCategory => (NOTE_CATEGORIES as readonly unknown[]).includes(v);
export const NOTE_LANGUAGES: readonly NoteLanguage[] = ['en', 'gu', 'hi'];
export const isLanguage = (v: unknown): v is NoteLanguage => (NOTE_LANGUAGES as readonly unknown[]).includes(v);

/** Behaviour notes carry a standing line (Q36). */
export const BEHAVIOUR_BANNER = 'For safety or protection concerns, speak to the Principal.';
export const categoryBanner = (c: NoteCategory): string | null => (c === 'behaviour' ? BEHAVIOUR_BANNER : null);

/** Whether a category needs a check before the parent sees the note: Appreciation and General never (NT4). */
export const needsApproval = (category: NoteCategory, approvalCategories: readonly NoteCategory[]): boolean => category !== 'appreciation' && category !== 'general' && approvalCategories.includes(category);

/* ---------- text, language and {n} ---------- */

/** The script of a text: Gujarati, Devanagari (Hindi) or English (FR-30-07). */
export function scriptOf(text: string): NoteLanguage {
  let gu = 0;
  let hi = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    if (c >= 0x0a80 && c <= 0x0aff) gu += 1;
    else if (c >= 0x0900 && c <= 0x097f) hi += 1;
  }
  if (gu === 0 && hi === 0) return 'en';
  return gu >= hi ? 'gu' : 'hi';
}

export const firstNameOf = (name: string): string => name.trim().split(/\s+/)[0] ?? '';

/** `{n}` becomes the child's first name when the note is created; the stored text is the final text (NT3). */
export const fillName = (text: string, firstName: string): string => text.replace(/\{n\}/gi, firstName);

export const NOTE_MSG = {
  write: 'Write the note',
  short: `Write at least ${NOTE_TEXT_MIN} characters.`,
  long: `Use at most ${NOTE_TEXT_MAX.toLocaleString('en-IN')} characters.`,
  students: 'Select at least one student',
  category: 'Choose a category',
  division: 'Choose a division',
  language: 'Choose English, Gujarati or Hindi',
  reply: 'Write a reply',
  replyLong: `Use at most ${REPLY_MAX.toLocaleString('en-IN')} characters.`,
  voice: (sec: number): string => `A voice note can be up to ${sec} seconds.`,
} as const;

/** Text and voice of a note, as typed. Text is required unless a voice note is attached; a text that is typed must be 8 to 1,000 characters. */
export function checkNoteText(text: string | undefined, voice: { durationSec: number } | undefined, maxVoiceSec: number): Record<string, string> {
  const out: Record<string, string> = {};
  const t = (text ?? '').trim();
  if (voice) {
    if (!Number.isFinite(voice.durationSec) || voice.durationSec < 1 || voice.durationSec > maxVoiceSec) out.voice = NOTE_MSG.voice(maxVoiceSec);
  }
  if (!t) {
    if (!voice) out.text = NOTE_MSG.write;
  } else if (t.length < NOTE_TEXT_MIN) out.text = NOTE_MSG.short;
  else if (t.length > NOTE_TEXT_MAX) out.text = NOTE_MSG.long;
  return out;
}

export function checkReply(text: string | undefined): string | null {
  const t = (text ?? '').trim();
  if (t.length < REPLY_MIN) return NOTE_MSG.reply;
  if (t.length > REPLY_MAX) return NOTE_MSG.replyLong;
  return null;
}

/** "Informed by phone" remark: 5 to 300 characters. */
export function checkPhoneRemark(remark: string | undefined): string | null {
  const r = (remark ?? '').trim();
  if (!r) return 'Write what the parent said';
  if (r.length < REMARK_MIN) return `Write at least ${REMARK_MIN} characters.`;
  if (r.length > REMARK_MAX) return `Use at most ${REMARK_MAX} characters.`;
  return null;
}

/** Template text: 8 to 300 characters (A12). */
export function checkTemplateText(text: string | undefined): string | null {
  const t = (text ?? '').trim();
  if (!t) return 'Write the template';
  if (t.length < TEMPLATE_MIN) return `Write at least ${TEMPLATE_MIN} characters.`;
  if (t.length > TEMPLATE_MAX) return `Use at most ${TEMPLATE_MAX} characters.`;
  return null;
}

/** "Do not send notes": a reason of 5 to 200 characters when switching on, and an optional letter reference. */
export function checkBlock(blocked: unknown, reason: string | undefined, letterRef: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof blocked !== 'boolean') return { blocked: 'Choose On or Off.' };
  if (blocked) {
    const r = (reason ?? '').trim();
    if (!r) out.reason = 'Write the reason';
    else if (r.length < BLOCK_REASON_MIN) out.reason = `Write at least ${BLOCK_REASON_MIN} characters.`;
    else if (r.length > BLOCK_REASON_MAX) out.reason = `Use at most ${BLOCK_REASON_MAX} characters.`;
    if ((letterRef ?? '').trim().length > LETTER_REF_MAX) out.letterRef = `Use at most ${LETTER_REF_MAX} characters.`;
  }
  return out;
}

export const previewOf = (text: string): string => (text.length > PREVIEW_MAX ? `${text.slice(0, PREVIEW_MAX - 1).trimEnd()}…` : text);

/** "98250 XXXXX": the class teacher sees the first five digits only (Q12). Never the full number. */
export const maskedMobile = (mobile: string): string => (mobile.length >= 5 ? `${mobile.slice(0, 5)} XXXXX` : 'XXXXX');

/* ---------- statuses ---------- */

export const EDITABLE_STATUSES: readonly NoteStatus[] = ['awaiting', 'returned'];
export const isEditable = (status: NoteStatus): boolean => EDITABLE_STATUSES.includes(status);
/** A parent sees a note only when it was Sent (and later maybe Withdrawn after it reached them): never Awaiting or Returned (PV2). */
export const PARENT_STATUSES: readonly NoteStatus[] = ['sent', 'withdrawn'];

/* ---------- seen, acknowledged, not seen ---------- */

export interface SeenFacts {
  status: NoteStatus;
  /** Sources of the acknowledgements in the note. */
  sources: readonly NoteAckSource[];
  /** Recipients that were built when the note was Sent. */
  recipients: number;
  /** Recipients whose delivery failed. */
  failed: number;
}

/** No recipient could be built, or every recipient failed (PV4). Only meaningful for a Sent note. */
export const isUndelivered = (recipients: number, failed: number): boolean => recipients === 0 || failed >= recipients;

/** What a Sent note shows: seen (button or reply), informed by phone, could not deliver, not seen. Null on a note that is not Sent (precedence in the DTO). */
export function seenStateOf(f: SeenFacts): NoteSeenState | null {
  if (f.status !== 'sent') return null;
  if (f.sources.some((s) => s === 'button' || s === 'reply')) return 'seen';
  if (f.sources.includes('phone')) return 'phone';
  if (isUndelivered(f.recipients, f.failed)) return 'undelivered';
  return 'not_seen';
}

/** School days after the day a note was sent up to and including today, counted in the list of school days of the year. */
export function schoolDaysAfter(sentDay: string, today: string, schoolDays: readonly string[]): number {
  let n = 0;
  for (const d of schoolDays) if (d > sentDay && d <= today) n += 1;
  return n;
}

/** On the class teacher's "Not seen" list: no acknowledgement for the rule's school days (PV7). */
export const isNotSeenLong = (state: NoteSeenState | null, daysSince: number | null, notSeenDays: number): boolean => state === 'not_seen' && daysSince !== null && daysSince >= notSeenDays;

/** Whole percent of Sent notes acknowledged by a button or a reply; the phone does not count (Q13). Null with nothing to measure. */
export const acknowledgedPercent = (acked: number, total: number): number | null => readPercent(acked, total);

/** Replies a guardian may still add to one note today. */
export const repliesLeft = (usedToday: number): number => Math.max(REPLIES_PER_DAY - usedToday, 0);

/* ---------- behaviour points (BL1, derived, never stored) ---------- */

/** Sent Appreciation +1, Sent Behaviour -1, every other category and every other status 0. */
export function behaviourPointOf(category: NoteCategory, status: NoteStatus): number {
  if (status !== 'sent') return 0;
  if (category === 'appreciation') return 1;
  if (category === 'behaviour') return -1;
  return 0;
}

export const behaviourPoints = (notes: readonly { category: NoteCategory; status: NoteStatus }[]): number => notes.reduce((sum, n) => sum + behaviourPointOf(n.category, n.status), 0);

/* ---------- messages to the guardians (section 7): the note text and the category never appear ---------- */

export const NOTE_TEXTS = {
  /** WhatsApp or SMS about a Sent note. */
  newNote: (firstName: string): string => `You have a new note about ${firstName} in the school app. Please open the app to read it.`,
  /** The one reminder of a note not seen. */
  reminder: (firstName: string): string => `Reminder: you have a note about ${firstName} in the school app. Please open the app to read it.`,
  approver: (categoryLabel: string): string => `${categoryLabel} note to parents is waiting for your check.`,
  approved: 'Your note is sent to the parent.',
  returned: (reason: string): string => `Your note is returned: ${reason}.`,
  repliedWriter: (guardian: string, student: string): string => `${guardian} replied to your note about ${student}.`,
  readWriter: (guardian: string, student: string): string => `${guardian} has read your note about ${student}.`,
  undelivered: (student: string): string => `The note about ${student} could not be delivered. Please contact the family.`,
  /** To the guardians of a Sent note that the school withdrew (NT7); `day` is "12 Oct". */
  withdrawn: (day: string): string => `A note sent on ${day} was withdrawn by the school.`,
  /** The teacher answered a parent's reply: no reply text. */
  repliedParent: (firstName: string): string => `The teacher replied to your message about ${firstName} in the school app. Please open the app to read it.`,
  /** To the writer when the school withdrew a Sent note, or when a note is withdrawn by someone else. */
  withdrawnWriter: (student: string, by: string): string => `Your note about ${student} was withdrawn by ${by}.`,
} as const;

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
/** "12 Oct" from yyyy-mm-dd. */
export const shortDayOf = (day: string): string => `${Number(day.slice(8, 10))} ${SHORT_MONTHS[Number(day.slice(5, 7)) - 1] ?? ''}`;

export const APPROVAL_BANNER = (approver: string): string => `Behaviour notes go to ${approver} for a check before the parent sees them.`;

/** "the coordinator", "the Vice Principal", "the Principal", "a Trustee": who checks a note, in words. */
export type ApproverKind = 'leader' | 'vice_principal' | 'principal' | 'trustee';
export const APPROVER_WORDS: Record<ApproverKind, string> = { leader: 'the coordinator', vice_principal: 'the Vice Principal', principal: 'the Principal', trustee: 'a Trustee' };

export const sentMessage = (n: number): string => `Sent to the parents of ${n} ${n === 1 ? 'student' : 'students'}`;
export const checkMessage = (approver: ApproverKind): string => `Sent to ${APPROVER_WORDS[approver]} for a check`;
