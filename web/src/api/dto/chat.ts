/**
 * Flow 14a-4 contract: parent-teacher chat. Parent: the list of chats of the family, who a child can be written to, the thread, send, read, report
 * and the first-use notice (a18); teacher: the same for the teacher's own threads and the children the teacher teaches (a19); leaders: the
 * oversight list, opening a chat (recorded), closing, reopening, resolving a report, the access log and exports (a20).
 * Dates are yyyy-mm-dd, `at` fields are epoch milliseconds. Every read carries `can` flags and a reason line for a disabled control: the page
 * never works them out.
 *
 * Privacy (R35): **no DTO of the chat has a mobile number, an email or an address**, of a guardian or of a teacher. A test walks every chat answer
 * and fails on any digits-only value of 10 or more characters. The teacher sees "Nirav Sharma, parent of Aarav", the parent sees "Isha Menon
 * (class teacher)". Another family's thread, or a thread of a teacher the caller is not, answers 404 `NOT_FOUND`.
 *
 * Names are prefixed `Chat` / `ParentChat` / `TeacherChat` so they do not meet the Flow 14b note replies (`NoteReplyDto`, `ParentNoteReplyDto`).
 * Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14a-circulars.md (3.5, 4 R31 and R33 to R38, 11 screens a18 to a20, 24 "as written").
 */
import type {
  ChatListFilter,
  ChatMessageState,
  ChatOversightFilter,
  ChatOversightMode,
  ChatSide,
  ChatTeacherRole,
  ChatThreadState,
} from '@/domain/chat';

export type { ChatListFilter, ChatMessageState, ChatOversightFilter, ChatOversightMode, ChatSide, ChatTeacherRole, ChatThreadState };

/* ---------- shared pieces ---------- */

/** A person as the other side sees them: a name and a role line, never a number. */
export interface ChatPersonDto {
  /** "Isha Menon" (parent side); "Nirav Sharma" or "Nirav Sharma and Meera Sharma" (teacher side, the guardians who may use chat). */
  name: string;
  /** "Class teacher", "Mathematics teacher" (parent side); "Parent of Aarav" or "Parents of Aarav" (teacher side). */
  roleLabel: string;
}

export interface ChatStudentDto {
  id: string;
  firstName: string;
  /** "Aarav Sharma" */
  name: string;
  /** "5-A" */
  divisionLabel: string;
}

/** The first-use notice a parent accepts before the first message (CHD11). The text follows the school's oversight setting. */
export interface ChatNoticeDto {
  /** Plain text, 3 to 5 short lines (what is kept, who may read, no numbers). */
  text: string;
  accepted: boolean;
  /** When this guardian accepted. */
  acceptedAt: number | null;
}

/** One report on one message, as a leader sees it. The reported person never sees it (CH17). */
export interface ChatReportDto {
  /** "Nirav Sharma (parent)" */
  by: string;
  side: ChatSide;
  /** 0 to 200 characters; '' when none was given. */
  reason: string;
  at: number;
  resolved: boolean;
  resolvedBy: string | null;
  resolvedAt: number | null;
  /** 0 to 300 characters. */
  resolvedNote: string | null;
}

/* ---------- messages ---------- */

export interface ChatMessageDto {
  id: string;
  side: ChatSide;
  /** This message was written by the caller's side. Always false for a leader reading a thread. */
  mine: boolean;
  /** The guardian's or the teacher's name. A parent sees which guardian of the family wrote. */
  senderName: string;
  /** 1 to 1,000 characters, plain text, line breaks kept. Never HTML. */
  text: string;
  sentAt: number;
  /** When a message held for the quiet hours reaches the other side; null when it was not held. Kept after delivery so the bubble can say "delivered at 07:00". */
  heldUntil: number | null;
  /** When the other side could see it; null while held. */
  deliveredAt: number | null;
  /** When any person of the other side opened it. Set only on the caller's own messages (the read tick); null otherwise. */
  readAt: number | null;
  /** The sender sees `held`; the other side never receives a held message. */
  state: ChatMessageState;
  /** Participants: the caller reported this message. Leaders: any open or resolved report exists. */
  reported: boolean;
  /** The other side's delivered message, not yet reported by the caller. Always false for own messages and in a thread the caller cannot report in. */
  canReport: boolean;
}

/** A message as a leader reads it: the report is included. */
export interface ChatReviewMessageDto extends ChatMessageDto {
  report: ChatReportDto | null;
}

/* ---------- threads (parent and teacher) ---------- */

export interface ChatThreadRowDto {
  id: string;
  student: ChatStudentDto;
  /** The other side (see `ChatPersonDto`). */
  other: ChatPersonDto;
  /** Teacher side only: the guardians of the family who may use chat, in the order primary first. Empty for a parent. */
  guardianNames: string[];
  startedBy: ChatSide;
  state: ChatThreadState;
  /** The sentence both sides see when the state is not `open`: "This chat is closed by the school." Never the leader's reason. Null when open. */
  stateText: string | null;
  /** Delivered messages of the other side that the caller has not opened (held ones are not counted). */
  unread: number;
  lastMessageAt: number | null;
  /** The first 80 characters of the last delivered message; null when there is none. Never present in a leader's row. */
  lastPreview: string | null;
  /** The last message in the list is the caller's own (shows "You:"). */
  lastMine: boolean | null;
  /** Parent side: "Isha Menon is on leave until 25 Oct." when the teacher has approved leave today (Flow 13a); null otherwise. Best effort. */
  awayText: string | null;
}

export interface ParentChatChildDto {
  studentId: string;
  name: string;
  /** "5-A" */
  divisionLabel: string;
}

export interface ChatListDto {
  items: ChatThreadRowDto[];
  total: number;
  page: number;
  pageSize: number;
  /** Unread delivered messages over all threads (not only this page): the "Chat (2)" tab and the Home card. */
  unread: number;
  /** The school switch. When false nothing can be started or sent; threads stay readable. */
  enabled: boolean;
  /** `CHAT_TEXTS.chatOff` when `enabled` is false, else null. */
  offReason: string | null;
  can: {
    /** The New message button: a parent when "Parents can start a chat" is on, a teacher when the teacher teaches at least one child. */
    start: boolean;
  };
  /** Why New message is disabled, else null. */
  startReason: string | null;
  /** "This school year is closed." for a Closed year, else null. */
  readOnlyReason: string | null;
  yearName: string | null;
}

export interface ParentChatListDto extends ChatListDto {
  /** The login's own child first, then the others; empty when no child is linked or every guardian link is blocked. */
  children: ParentChatChildDto[];
  /** The child the list is narrowed to (`childId`), or null for the whole family. */
  childId: string | null;
  notice: ChatNoticeDto;
  /** "No child is linked to this mobile number. Ask the school office." when `children` is empty, else null. */
  emptyText: string | null;
}

export interface ChatUnreadDto {
  /** Delivered messages not opened, over all threads. */
  unread: number;
  /** Threads that have at least one. */
  threads: number;
  enabled: boolean;
}

export interface ChatThreadDto extends ChatThreadRowDto {
  /** Oldest first. At most `CHAT_MESSAGES_PAGE`, the newest ones; older ones load with `before`. */
  messages: ChatMessageDto[];
  hasOlder: boolean;
  /** The id of the oldest message returned; pass it as `before` for the next page. Null when `hasOlder` is false. */
  olderCursor: string | null;
  can: {
    send: boolean;
    /** The Report control is offered on the other side's delivered messages. */
    report: boolean;
  };
  /** Why the box is disabled: closed, read only, chat off, notice not accepted, daily limit, year closed. Null when `can.send`. */
  sendReason: string | null;
  /**
   * The line under the box: "Quiet hours: your message is delivered at 07:00." while the quiet hours run (R31), else "Phone numbers are never
   * shared." (R35).
   */
  hint: string;
  /** Parent side: "Teachers usually reply on school days between 08:00 and 16:00." (CHD9), else null. */
  deskLine: string | null;
  textMax: number;
  /** Messages this side may still send into this thread today (of `CHAT_DAILY_LIMIT`). */
  leftToday: number;
  /** Parent side: the notice and whether this guardian accepted it. Null on the teacher side. */
  notice: ChatNoticeDto | null;
}

/* ---------- who a message can start with ---------- */

export interface ParentChatTeacherDto {
  staffId: string;
  name: string;
  /** "Class teacher" or "Mathematics teacher". */
  roleLabel: string;
  role: ChatTeacherRole;
  /** The existing thread of this child with this teacher, or null. Starting again writes into it (R33). */
  threadId: string | null;
  canStart: boolean;
  /** Why this teacher cannot be written to: "Chat with subject teachers is switched off by the school.", "This chat is closed by the school.". */
  reason: string | null;
}

export interface ParentChatChoiceDto {
  student: ChatStudentDto;
  teachers: ParentChatTeacherDto[];
}

export interface ParentChatTeachersDto {
  children: ParentChatChoiceDto[];
  enabled: boolean;
  /** "Parents can start a chat" is on. */
  canStart: boolean;
  startReason: string | null;
}

export interface TeacherChatStudentDto {
  student: ChatStudentDto;
  rollNo: number | null;
  /** "Nirav Sharma and Meera Sharma" — the guardians who may use chat; never a number. Empty text means nobody can: `canStart` false. */
  guardianNames: string;
  /** "Class teacher" or "Mathematics teacher": why this child is in the list. */
  roleLabel: string;
  threadId: string | null;
  canStart: boolean;
  reason: string | null;
}

export interface TeacherChatStudentsDto {
  items: TeacherChatStudentDto[];
  total: number;
  page: number;
  pageSize: number;
  /** Divisions the teacher teaches, for the filter. */
  divisions: { id: string; label: string }[];
  enabled: boolean;
}

/* ---------- writes (parent and teacher) ---------- */

export interface ParentChatStartInputDto {
  studentId: string;
  staffId: string;
  /** 1 to 1,000 characters. */
  text: string;
  clientRequestId: string;
}

export interface TeacherChatStartInputDto {
  studentId: string;
  text: string;
  clientRequestId: string;
}

export interface ChatSendInputDto {
  text: string;
  clientRequestId: string;
}

export interface ChatSendResultDto {
  message: ChatMessageDto;
  /** The quiet end when the message is held (R31), else null. */
  heldUntil: number | null;
  /** "Quiet hours: your message is delivered at 07:00." or "Message sent." */
  notice: string;
  leftToday: number;
  /** The same `clientRequestId` was already saved; nothing new was written. */
  duplicate: boolean;
}

export interface ChatStartResultDto extends ChatSendResultDto {
  thread: ChatThreadDto;
  /** False when the message went into the thread that already existed (R33). */
  created: boolean;
}

export interface ChatReadResultDto {
  /** Messages marked read by this call. */
  read: number;
}

export interface ChatReportInputDto {
  /** 0 to 200 characters. */
  reason?: string;
}

export interface ChatReportResultDto {
  /** `CHAT_TEXTS.reported` */
  message: string;
}

export interface ChatNoticeResultDto {
  notice: ChatNoticeDto;
}

/* ---------- oversight (a20) ---------- */

export interface ChatOversightRowDto {
  id: string;
  student: ChatStudentDto;
  guardianNames: string[];
  teacher: ChatPersonDto;
  startedBy: ChatSide;
  startedAt: number;
  state: ChatThreadState;
  messageCount: number;
  lastMessageAt: number | null;
  /** Reports not yet resolved. */
  openReports: number;
  /** All reports ever made on this thread. */
  reports: number;
  /** School days since a parent message got no teacher reply, when that is `CHAT_WAITING_DAYS` or more; null otherwise. */
  waitingDays: number | null;
}

export interface ChatOversightTilesDto {
  open: number;
  /** Threads with an unresolved report. */
  reported: number;
  closed: number;
  waiting: number;
  readOnly: number;
}

export interface ChatOversightDto {
  items: ChatOversightRowDto[];
  total: number;
  page: number;
  pageSize: number;
  tiles: ChatOversightTilesDto;
  mode: ChatOversightMode;
  /** "You can open any chat. Every opening is recorded and the parent notice says so." / "You can open a chat only after a message in it is reported." */
  modeText: string;
  enabled: boolean;
  /** Classes in the caller's scope, for the filter. */
  classes: { id: string; label: string }[];
  can: {
    /** Open a chat (false when no chat can be opened by this caller). */
    open: boolean;
    close: boolean;
    reopen: boolean;
    /** Read the school's whole access log and download a thread (Principal only). */
    viewLog: boolean;
    exportThread: boolean;
    /** "Chat settings" link to the rules page (Principal edits). */
    settings: boolean;
  };
  readOnlyReason: string | null;
  yearName: string | null;
}

export interface ChatAccessEntryDto {
  id: string;
  threadId: string;
  /** "Aarav Sharma · Isha Menon" */
  threadLabel: string;
  person: ChatPersonDto;
  at: number;
  /** "Reported message" or the free text. */
  reason: string;
  /** What was done: `opened`, `closed`, `reopened`, `exported`, `resolved`. */
  action: 'opened' | 'closed' | 'reopened' | 'exported' | 'resolved';
}

export interface ChatOpenInputDto {
  /** 5 to 200 characters. Optional only when the thread has an unresolved report (the reason is then "Reported message"). */
  reason?: string;
}

export interface ChatReviewDto {
  thread: ChatOversightRowDto;
  /** Oldest first, at most `CHAT_REVIEW_MAX_MESSAGES` (the newest). Held messages are included and marked. */
  messages: ChatReviewMessageDto[];
  truncated: boolean;
  /** Who opened this thread, newest first, at most 20 (the thread's access list, US-29-14). Includes the opening just made. */
  accessLog: ChatAccessEntryDto[];
  closed: { by: string; at: number; reason: string } | null;
  can: { close: boolean; reopen: boolean; resolve: boolean; exportThread: boolean };
  /** Why a control is disabled ("Only the Principal can download a chat."). */
  reasons: { close: string | null; reopen: string | null; resolve: string | null; exportThread: string | null };
}

export interface ChatCloseInputDto {
  /** 5 to 300 characters. Leaders only; the parent and the teacher see the fixed sentence, not the reason. */
  reason: string;
  clientRequestId: string;
}

export interface ChatReopenInputDto {
  /** 5 to 300 characters. */
  reason: string;
  clientRequestId: string;
}

export interface ChatStateResultDto {
  threadId: string;
  state: ChatThreadState;
  /** "Chat closed. Both sides are told." / "Chat reopened." */
  message: string;
  duplicate: boolean;
}

export interface ChatResolveInputDto {
  /** 0 to 300 characters. */
  note?: string;
}

export interface ChatResolveResultDto {
  message: string;
  /** Unresolved reports left on the thread. */
  openReports: number;
}

export interface ChatAccessLogDto {
  items: ChatAccessEntryDto[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ChatExportInputDto {
  /** 5 to 200 characters: why the record is downloaded (a dispute, a regulator). */
  reason: string;
}
