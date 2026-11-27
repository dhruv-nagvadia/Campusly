/**
 * Flow 14a-4: parent-teacher chat. Constants, labels, limits and the fixed sentences that the screens and the mock server share. The pure rules
 * (who teaches whom, phone-number check, quiet-hours hold, daily count, waiting days, CSV) are added next to these by the backend of this part.
 * Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14a-circulars.md (3.5, 4 R31 and R33 to R38, 11 screens a18 to a20, 24 "as written").
 */

/** Which side of a thread wrote or reads: the parents of the family (every guardian shares the thread, CHD2) or the teacher. */
export type ChatSide = 'parent' | 'teacher';
/** `closed`: the school closed it (nothing can be sent). `read_only`: kept for reading, nothing can be sent (teacher left, allocation changed, the year closed). */
export type ChatThreadState = 'open' | 'closed' | 'read_only';
/** `held`: saved, waits for the end of the quiet hours and the other side does not see it yet. `delivered`: the other side can see it. `read`: the other side opened it. */
export type ChatMessageState = 'held' | 'delivered' | 'read';
/** How the teacher is tied to the child: from the Flow 7 class-teacher assignment, or a subject allocation or timetable row. */
export type ChatTeacherRole = 'class_teacher' | 'co_class_teacher' | 'subject_teacher';
/** Q6: `any_thread` = a leader may open any thread (each opening is recorded); `reported_only` = only a thread with a reported message. */
export type ChatOversightMode = 'any_thread' | 'reported_only';
/** The state filter of the oversight list (a20). `waiting`: the last delivered message is a parent's and no teacher reply for `CHAT_WAITING_DAYS` school days. */
export type ChatOversightFilter = 'all' | 'reported' | 'open' | 'closed' | 'read_only' | 'waiting';
/** The state filter of a participant's list (a18, a19). */
export type ChatListFilter = 'all' | 'unread';

export const CHAT_OVERSIGHT_MODES: readonly ChatOversightMode[] = ['any_thread', 'reported_only'];
export const CHAT_OVERSIGHT_FILTERS: readonly ChatOversightFilter[] = ['all', 'reported', 'open', 'closed', 'read_only', 'waiting'];
export const CHAT_OVERSIGHT_FILTER_LABELS: Record<ChatOversightFilter, string> = {
  all: 'All chats',
  reported: 'Reported',
  open: 'Open',
  closed: 'Closed by the school',
  read_only: 'Read only',
  waiting: 'Waiting for a reply',
};
export const CHAT_OVERSIGHT_MODE_LABELS: Record<ChatOversightMode, string> = {
  any_thread: 'Any chat, each opening recorded',
  reported_only: 'Only chats with a reported message',
};
export const CHAT_TEACHER_ROLE_LABELS: Record<ChatTeacherRole, string> = {
  class_teacher: 'Class teacher',
  co_class_teacher: 'Co-class teacher',
  subject_teacher: 'Subject teacher',
};
export const CHAT_STATE_LABELS: Record<ChatThreadState, string> = { open: 'Open', closed: 'Closed by the school', read_only: 'Read only' };

/* ---------- limits ---------- */

/** 1 to 1,000 characters, text only: no attachment, photo, voice or link preview (CHD5, Q17). */
export const CHAT_TEXT_MAX = 1000;
/** A report may have no reason; at most 200 characters. */
export const CHAT_REPORT_REASON_MAX = 200;
/** Closing and reopening a thread, and the note when a report is resolved. */
export const CHAT_CLOSE_REASON_MIN = 5;
export const CHAT_CLOSE_REASON_MAX = 300;
export const CHAT_RESOLVE_NOTE_MAX = 300;
/** Why a leader opens or exports a thread (free text; the report is the reason when the thread has an open report). */
export const CHAT_ACCESS_REASON_MIN = 5;
export const CHAT_ACCESS_REASON_MAX = 200;
/** At most this many messages one side may send into one thread in one school day (a flood guard, not a setting). */
export const CHAT_DAILY_LIMIT = 40;
/** A WhatsApp or SMS note goes to a guardian only when the message is still unread after this many minutes (R36). */
export const CHAT_FALLBACK_MINUTES = 30;
/** A thread is "waiting for a reply" after this many school days without a teacher reply (the oversight tile and filter). */
export const CHAT_WAITING_DAYS = 2;
/** Messages answered by one thread read; older ones load with `before`. */
export const CHAT_MESSAGES_PAGE = 50;
/** The list of threads and the oversight list are paged by this many rows. */
export const CHAT_LIST_PAGE = 20;
/** A reviewer's read of a thread answers at most this many messages (the newest); `truncated` says so. */
export const CHAT_REVIEW_MAX_MESSAGES = 300;
/** Characters of the last message shown in a participant's list row. */
export const CHAT_PREVIEW_CHARS = 80;
/** Students a teacher's "start a chat" picker answers at once. */
export const CHAT_CHOICES_MAX = 30;
/** Access-log rows per page. */
export const CHAT_LOG_PAGE = 30;

/* ---------- defaults of the new chat rules (fields of `CommunicationRulesDto`, brief 3.1) ---------- */

export const DEFAULT_CHAT_RULES = {
  /** The school switch: Off = no new thread and no new message; existing threads stay readable (CHD7). */
  chatOn: true,
  chatOversight: 'any_thread' as ChatOversightMode,
  /** The hours teachers usually reply, shown to parents as a line. Not enforced and not a holding rule (CHD9). */
  chatDeskFrom: '08:00',
  chatDeskTo: '16:00',
} as const;

/* ---------- fixed sentences (one place so the mock, the screens and the tests say the same) ---------- */

export const CHAT_TEXTS = {
  noNumbers: 'Phone numbers are never shared.',
  quietHeld: (hhmm: string): string => `Quiet hours: your message is delivered at ${hhmm}.`,
  closedBySchool: 'This chat is closed by the school.',
  readOnlyTeacherLeft: (teacher: string, child: string): string => `${teacher} no longer teaches ${child}. Start a chat with the new teacher.`,
  readOnlyYearClosed: 'This school year is closed. This chat is kept for reading.',
  chatOff: 'Chat is switched off by the school.',
  parentsCannotStart: 'The school lets only teachers start a chat. You can reply when a teacher writes to you.',
  reported: 'Reported. The Coordinator will look at this chat.',
  messageEmpty: 'Write a message',
  messageTooLong: `Use at most ${CHAT_TEXT_MAX} characters.`,
  phoneNumber: 'Phone numbers cannot be sent in chat. Ask the school office to arrange a call.',
  dailyLimit: "You have reached today's limit for this chat. You can write again tomorrow.",
  noticeFirst: 'Read and accept the chat notice before you write.',
  /** The SMS and WhatsApp note: fixed, no text, no child name (R36, CHD10). */
  notifyOutside: (name: string, roleLabel: string): string => `New message from ${name} (${roleLabel}). Open the app to read.`,
  /** The SMS copy of the outside note (no text, no child name). */
  notifyOutsideSms: (school: string): string => `${school}: you have a new chat message. Open the app to read.`,
  chatNotAllowed: 'You cannot see this page.',
  notYourStudent: 'You can only chat about children you teach.',
  teacherNotAllowed: 'The school lets you chat with the class teacher only.',
  subjectTeachersOff: 'Chat with subject teachers is switched off by the school.',
  noGuardianChat: 'No parent of this child can use chat. Ask the school office.',
  noChild: 'No child is linked to this mobile number. Ask the school office.',
  alreadyReported: 'You have already reported this message.',
  notReportable: 'You can report only a message from the other side.',
  notReported: 'This school lets leaders open a chat only after a message in it is reported.',
  ownThread: 'You are a teacher in this chat, so another leader must review it.',
  alreadyClosed: 'This chat is already closed.',
  notClosed: 'This chat is not closed.',
  noOpenReport: 'There is no open report on this message.',
  yearClosed: 'This school year is closed.',
  messageSent: 'Message sent.',
  chatClosed: 'Chat closed. Both sides are told.',
  chatReopened: 'Chat reopened.',
  chatReopenedNote: 'This chat is open again.',
  reportedNote: 'A chat message was reported. Please review the thread.',
  openReason: 'Say why you are opening this chat (at least 5 characters).',
  onlyPrincipalDownload: 'Only the Principal can download a chat.',
  onlyPrincipalLog: 'Only the Principal can read the whole access log.',
  onlyPrincipalVice: 'Only the Principal and the Vice Principal can reopen a chat.',
} as const;

/* ---------- pure rules (the backend of 14a-4 and the forms use the same functions) ---------- */

/** Line breaks are kept; Windows line ends become one; leading and trailing space goes. */
export const cleanChatText = (raw: unknown): string => (typeof raw === 'string' ? raw.replace(/\r\n?/g, '\n').trim() : '');

/**
 * An Indian mobile number typed in a message (CH9): ten digits starting 6 to 9, with or without +91, 91 or 0 in front, with spaces, dots or dashes
 * between the digits. A longer digit string (a receipt or admission number) is not a phone number.
 */
const PHONE = /(?<!\d)(?:\+?91[\s.-]*|0[\s.-]*)?[6-9](?:[\s.-]?\d){9}(?!\d)/;
export const hasPhoneNumber = (text: string): boolean => PHONE.test(text);

/** The first problem of a message text as the field message, or null when it can be sent. Empty, too long, then phone number. */
export function chatTextProblem(raw: unknown): string | null {
  const text = cleanChatText(raw);
  if (text === '') return CHAT_TEXTS.messageEmpty;
  if ([...text].length > CHAT_TEXT_MAX) return CHAT_TEXTS.messageTooLong;
  if (hasPhoneNumber(text)) return CHAT_TEXTS.phoneNumber;
  return null;
}

/** 0 to `max` characters after trimming; null when fine. */
export const optionalTextProblem = (raw: unknown, max: number): string | null =>
  raw === undefined || raw === null || raw === '' ? null : typeof raw !== 'string' ? 'Enter text.' : [...raw.trim()].length > max ? `Use at most ${max} characters.` : null;

/** A reason of `min` to `max` characters (close, reopen, open, download). */
export function reasonProblem(raw: unknown, min: number, max: number, what = 'Say why'): string | null {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if ([...text].length < min) return `${what} (at least ${min} characters).`;
  if ([...text].length > max) return `Use at most ${max} characters.`;
  return null;
}

/** The first `CHAT_PREVIEW_CHARS` characters on one line. */
export const chatPreview = (text: string): string => [...text.replace(/\s+/g, ' ').trim()].slice(0, CHAT_PREVIEW_CHARS).join('');

/** A thread's state: Closed is stored; read only is worked out at every read (CH5). */
export function chatThreadState(f: { closed: boolean; yearCurrent: boolean; teacherLeft: boolean; teaches: boolean }): ChatThreadState {
  if (f.closed) return 'closed';
  if (!f.yearCurrent || f.teacherLeft || !f.teaches) return 'read_only';
  return 'open';
}

/** The sentence both sides see when the thread is not open (never the leader's reason). */
export function chatStateText(state: ChatThreadState, f: { yearCurrent: boolean; teacherName: string; childFirstName: string }): string | null {
  if (state === 'open') return null;
  if (state === 'closed') return CHAT_TEXTS.closedBySchool;
  return f.yearCurrent ? CHAT_TEXTS.readOnlyTeacherLeft(f.teacherName, f.childFirstName) : CHAT_TEXTS.readOnlyYearClosed;
}

/** What a message is for the side that sent it (`held` until the other side can see it). */
export function chatMessageState(m: { deliveredAt?: number | undefined; readAt?: number | undefined }): ChatMessageState {
  if (m.deliveredAt === undefined) return 'held';
  return m.readAt === undefined ? 'delivered' : 'read';
}

/** A message the given side can see: its own (held too), and the other side's delivered ones. */
export const visibleToSide = (m: { side: ChatSide; deliveredAt?: number | undefined }, side: ChatSide): boolean => m.side === side || m.deliveredAt !== undefined;

/** Delivered messages of the other side that this side has not opened. */
export const unreadFor = (messages: readonly { side: ChatSide; deliveredAt?: number | undefined; readAt?: number | undefined }[], side: ChatSide): number =>
  messages.filter((m) => m.side !== side && m.deliveredAt !== undefined && m.readAt === undefined).length;

/** Release (CH11): the first read after `heldUntil` delivers the message at that time. */
export const isReleasable = (m: { heldUntil?: number | undefined; deliveredAt?: number | undefined }, now: number): boolean =>
  m.heldUntil !== undefined && m.deliveredAt === undefined && m.heldUntil <= now;

/**
 * When the WhatsApp or SMS note about an unread message may go (CH13): `CHAT_FALLBACK_MINUTES` after it was delivered; a time inside the quiet
 * hours moves to the quiet end. `quietEnd` is `quietEndAfter(at, from, to)` of the caller (null outside the quiet hours).
 */
export const fallbackDueAt = (deliveredAt: number, quietEnd: (at: number) => number | null): number => {
  const due = deliveredAt + CHAT_FALLBACK_MINUTES * 60_000;
  return quietEnd(due) ?? due;
};

/** Messages one side sent in one school day (the daily limit, CH10). `dayOf` maps a moment to its school day. */
export const sentToday = (messages: readonly { side: ChatSide; sentAt: number }[], side: ChatSide, today: string, dayOf: (at: number) => string): number =>
  messages.filter((m) => m.side === side && dayOf(m.sentAt) === today).length;

/**
 * "Waiting for a reply": the day the trailing run of delivered parent messages began (after the last delivered teacher message), or null when the
 * last delivered message is the teacher's or there is none. `dayOf` maps a moment to its school day.
 */
export function waitingSinceDay(messages: readonly { side: ChatSide; deliveredAt?: number | undefined }[], dayOf: (at: number) => string): string | null {
  const delivered = messages.filter((m): m is { side: ChatSide; deliveredAt: number } => m.deliveredAt !== undefined);
  let first: number | null = null;
  for (let i = delivered.length - 1; i >= 0; i--) {
    const m = delivered[i] as { side: ChatSide; deliveredAt: number };
    if (m.side !== 'parent') break;
    first = m.deliveredAt;
  }
  return first === null ? null : dayOf(first);
}

/** "Parent of Aarav" / "Parents of Aarav". */
export const parentsLabel = (guardians: number, childFirstName: string): string => `${guardians > 1 ? 'Parents' : 'Parent'} of ${childFirstName}`;

/** "Class teacher", "Co-class teacher", "Mathematics teacher", "Mathematics and Science teacher". */
export function teacherRoleLabel(role: ChatTeacherRole, subjectNames: readonly string[]): string {
  if (role !== 'subject_teacher') return CHAT_TEACHER_ROLE_LABELS[role];
  const names = [...new Set(subjectNames)];
  if (names.length === 0 || names.length > 2) return 'Subject teacher';
  return `${names.join(' and ')} teacher`;
}

/** "Teachers usually reply on school days between 08:00 and 16:00." */
export const deskLineText = (from: string, to: string): string => `Teachers usually reply on school days between ${from} and ${to}.`;

/** "Isha Menon is on leave until 25 Oct." */
export function awayLineText(teacherName: string, untilIso: string): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = Number(untilIso.slice(8, 10));
  return `${teacherName} is on leave until ${day} ${months[Number(untilIso.slice(5, 7)) - 1] ?? ''}.`;
}

/** The text a parent accepts before the first message (CHD11). */
export function chatNoticeText(mode: ChatOversightMode): string {
  const who = mode === 'reported_only' ? 'A school leader can read a chat only if a message in it is reported.' : 'Teachers and school leaders can read chats. Each time a leader opens a chat it is recorded.';
  return [who, 'Chats are kept as school records.', 'Phone numbers are never shared.', 'Nothing is sent by WhatsApp or SMS except a note that a message is waiting.'].join('\n');
}

export const oversightModeText = (mode: ChatOversightMode): string =>
  mode === 'reported_only' ? 'You can open a chat only after a message in it is reported.' : 'You can open any chat. Every opening is recorded and the parent notice says so.';

/* ---------- the four chat settings of the rules page ---------- */

const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const minutesOf = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Field messages of the four chat settings. A missing field (an older client) is not an error: the stored value stays. */
export function checkChatRules(r: { chatOn?: unknown; chatOversight?: unknown; chatDeskFrom?: unknown; chatDeskTo?: unknown }): Record<string, string> {
  const out: Record<string, string> = {};
  if (r.chatOn !== undefined && typeof r.chatOn !== 'boolean') out.chatOn = 'Choose On or Off.';
  if (r.chatOversight !== undefined && !(CHAT_OVERSIGHT_MODES as readonly unknown[]).includes(r.chatOversight)) out.chatOversight = 'Choose who can open a chat.';
  if (r.chatDeskFrom !== undefined && !isTime(r.chatDeskFrom)) out.chatDeskFrom = 'Enter a time like 08:00.';
  if (r.chatDeskTo !== undefined && !isTime(r.chatDeskTo)) out.chatDeskTo = 'Enter a time like 16:00.';
  if (isTime(r.chatDeskFrom) && isTime(r.chatDeskTo)) {
    if (r.chatDeskFrom === r.chatDeskTo) out.chatDeskTo = 'Reply hours need two different times.';
    else if (minutesOf(r.chatDeskTo) < minutesOf(r.chatDeskFrom)) out.chatDeskTo = 'Reply hours must end after they start.';
  }
  return out;
}

/** The plain-language lines of the "In short" card for chat (one line when chat is off). */
export function chatRulesLines(r: { parentsCanChat: boolean; chatWith: 'class_teacher' | 'all_teachers'; quietFrom: string; quietTo: string; chatOn?: boolean | undefined; chatOversight?: ChatOversightMode | undefined; chatDeskFrom?: string | undefined; chatDeskTo?: string | undefined }): string[] {
  const from = r.chatDeskFrom ?? DEFAULT_CHAT_RULES.chatDeskFrom;
  const to = r.chatDeskTo ?? DEFAULT_CHAT_RULES.chatDeskTo;
  if (r.chatOn === false) return ['Parent chat is switched off. Nobody can send a message; chats stay readable.'];
  const who = r.chatWith === 'class_teacher' ? 'the class teacher' : 'the class teacher and the subject teachers';
  const start = r.parentsCanChat ? `Parents can start a chat with ${who}.` : 'Only teachers can start a chat. Parents can reply.';
  const leaders = (r.chatOversight ?? DEFAULT_CHAT_RULES.chatOversight) === 'reported_only' ? 'A leader can open a chat only after a message in it is reported, and every opening is recorded.' : 'Leaders can open any chat and every opening is recorded.';
  return [`${start} ${leaders}`, `Teachers usually reply between ${from} and ${to}. A message sent between ${r.quietFrom} and ${r.quietTo} is delivered at ${r.quietTo}.`];
}

/* ---------- CSV ---------- */

/** A cell that starts with = + - or @ gets a quote in front so a spreadsheet does not run it as a formula. */
const csvCell = (v: string): string => {
  const safe = /^[=+\-@]/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export const chatCsv = (header: readonly string[], rows: readonly (readonly string[])[]): string => [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
