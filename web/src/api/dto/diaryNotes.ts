/**
 * Flow 14b-II contract: notes to the guardians of one child (write, approval check, delivery, acknowledgement, reply thread, class teacher
 * lists, "informed by phone"), note templates, the Coordinator and Principal overview, the student page Notes tab, the "Do not send notes"
 * flag on a guardian, and the parent's Notes (list, note, acknowledge, reply). Dates are yyyy-mm-dd, times HH:MM, `at` fields are epoch ms.
 * No mobile number appears in any DTO of this file; the two class teacher lists carry a masked hint only (Q12), never a full number.
 * Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14b-diary.md (sections 3.4 to 3.7, 4 NT1 to NT8 and PV1 to PV10, 11 screens
 * b8 to b19, 12, 20). Rules (who may write, categories that need a check, "not seen" days, students per note) are `DiaryRulesDto` in ./diary.
 * The behaviour log (b20) and the Home cards of notes (b21) are 14b-III and are in ./diaryBehaviour; the student Notes tab only carries the year's points when the caller may see them.
 */

import type { ApprovalInfoDto } from './communication';
import type { DiaryPersonDto, NoteCategory } from './diary';

/** Awaiting approval, Sent, Returned, Withdrawn. The approvals engine's "Rejected" is mapped to `returned`; "Info requested" is not used for notes. */
export type NoteStatus = 'awaiting' | 'sent' | 'returned' | 'withdrawn';
/** The script of the text: set by the writer or taken from the text. The app UI stays English (D2). */
export type NoteLanguage = 'en' | 'gu' | 'hi';
/** `mine` own notes, `class` every note about the caller's own division(s) (class teacher, co-class), `school` everything in scope (leaders). */
export type NoteScope = 'mine' | 'class' | 'school';
/** The tabs of b8. `sent` holds Sent and Withdrawn notes; `waiting` is Awaiting approval; `needs_reply` is a Sent note whose last reply is the parent's. */
export type NoteListTab = 'sent' | 'waiting' | 'returned' | 'needs_reply';
/**
 * What a Sent note shows next to it. Order of precedence: `seen` (a guardian acknowledged by button or reply), `phone` (Informed by phone),
 * `undelivered` (no recipient could be built, or every recipient failed), `not_seen`. Null on a note that is not Sent.
 */
export type NoteSeenState = 'seen' | 'not_seen' | 'phone' | 'undelivered';
export type NoteDecision = 'approve' | 'return';
export type NoteChannel = 'app' | 'whatsapp' | 'sms';
export type NoteRecipientStatus = 'delivered' | 'failed';
export type NoteAckSource = 'button' | 'reply' | 'phone';
export type NoteHistoryKind = 'created' | 'edited' | 'sent_for_approval' | 'approved' | 'returned' | 'sent' | 'withdrawn' | 'phone' | 'undelivered';
export type NoteReplySide = 'parent' | 'teacher';

/* ---------- limits and small shared shapes ---------- */

export interface NoteLimitsDto {
  textMin: number;
  textMax: number;
  replyMax: number;
  /** Return and withdraw reasons, 5 to 300. */
  reasonMin: number;
  reasonMax: number;
  /** "Informed by phone" remark, 5 to 300. */
  remarkMin: number;
  remarkMax: number;
  voiceSec: number;
  templateMin: number;
  templateMax: number;
  /** Replies one guardian may add to one note in a day (Q28), 20. */
  repliesPerDay: number;
}

/** A voice note: the demo keeps the name and the length, never the sound (Q23). */
export interface NoteVoiceDto {
  name: string;
  /** Seconds, up to the rule (default 120). */
  durationSec: number;
}

/** A reply in the thread as staff see it: names only, no mobile number on either side. */
export interface NoteReplyDto {
  id: string;
  side: NoteReplySide;
  /** The guardian's or the teacher's name. */
  name: string;
  /** 1 to 1,000 characters. */
  text: string;
  sentAt: number;
  /** The message waits for the end of the branch quiet hours (stays false until 14a quiet hours apply to notes). */
  heldForQuietHours: boolean;
}

/** `{ n }` is replaced by the child's first name when the note is created. */
export interface NoteTemplateDto {
  id: string;
  category: NoteCategory;
  language: NoteLanguage;
  /** Up to 300 characters, may contain `{n}`. */
  text: string;
  active: boolean;
  updatedAt: number | null;
  updatedBy: string | null;
}

/* ---------- write a note (b9) ---------- */

export type NoteWriterRole = 'class_teacher' | 'co_class_teacher' | 'subject_teacher';

export interface NoteDivisionOptionDto {
  divisionId: string;
  /** "5-A" */
  label: string;
  classNumber: number;
  /** The caller's part in this division; a subject teacher may write only when the rule is "All subject teachers". */
  role: NoteWriterRole;
  /** Who checks a note that needs approval here, in words ("the Section Head of Primary"); null when none of the categories needs approval. */
  approverText: string | null;
}

export interface NoteCategoryOptionDto {
  category: NoteCategory;
  /** "Appreciation", "Academic", "Behaviour", "Health", "General" */
  label: string;
  /** From the rules at this moment; copied onto the note when it is written. */
  needsApproval: boolean;
  /** "Behaviour notes go to the coordinator for a check before the parent sees them." for the chosen division, null when not needed. */
  approvalBanner: string | null;
  /** A standing line for the category ("For safety or protection concerns, speak to the Principal." on Behaviour), else null. */
  banner: string | null;
}

export interface NoteStudentOptionDto {
  studentId: string;
  roll: number | null;
  name: string;
  /** The student may be ticked. False for the caller's own child (`OWN_CHILD`, Q34). */
  selectable: boolean;
  /** "Your own child. Another teacher writes this note.", else null. */
  reason: string | null;
}

export interface NoteOptionsDto {
  today: string;
  yearName: string | null;
  /** False when the caller may not write (rule "Class teachers only" and not a class teacher, no division, year not Current). The button is hidden, not disabled. */
  canWrite: boolean;
  /** Why not, for the empty state ("You are not allocated to a division yet.", "This year is closed."), else null. */
  writeReason: string | null;
  divisions: NoteDivisionOptionDto[];
  /** The roll list of `divisionId` (the query), empty without it. Active and Detained students only. */
  divisionId: string | null;
  students: NoteStudentOptionDto[];
  categories: NoteCategoryOptionDto[];
  /** Active templates of every language, for the chips of the chosen category. */
  templates: NoteTemplateDto[];
  /** Students in one note (the rule, default 10). */
  maxStudents: number;
  limits: NoteLimitsDto;
}

export interface NoteInputDto {
  divisionId: string;
  /** 1 up to `maxStudents`; one note is made per student. */
  studentIds: string[];
  category: NoteCategory;
  /** 8 to 1,000 characters unless a voice note is attached. `{n}` becomes the child's first name per note. */
  text?: string;
  language?: NoteLanguage;
  voice?: NoteVoiceDto;
  /** Idempotency key: a double tap returns the first result. */
  clientRequestId: string;
}

export interface NoteCreatedItemDto {
  id: string;
  studentId: string;
  studentName: string;
  status: NoteStatus;
  /** REQ-nnnn when the note went for approval, else null. */
  requestNo: string | null;
}

export interface NoteCreateResultDto {
  notes: NoteCreatedItemDto[];
  sent: number;
  awaitingApproval: number;
  /** "Sent to the parents of 3 students" or "Sent to the coordinator for a check". */
  message: string;
}

/* ---------- list (b8, b11) ---------- */

export interface NoteRowDto {
  id: string;
  studentId: string;
  studentName: string;
  roll: number | null;
  /** The division at writing, "5-A". */
  divisionLabel: string;
  category: NoteCategory;
  status: NoteStatus;
  language: NoteLanguage;
  /** First 120 characters; empty for a voice-only note. */
  preview: string;
  hasVoice: boolean;
  writer: DiaryPersonDto;
  /** The caller wrote it. */
  mine: boolean;
  createdAt: number;
  /** The moment of status Sent; null before. */
  sentAt: number | null;
  needsApproval: boolean;
  /** REQ-nnnn of the open or last request, null when it never needed one. */
  requestNo: string | null;
  seen: NoteSeenState | null;
  /** The first guardian who acknowledged ("Nirav Sharma"), else null. */
  seenBy: string | null;
  seenAt: number | null;
  /** School days since Sent while there is no acknowledgement, else null. */
  daysSinceSent: number | null;
  replyCount: number;
  lastReplyAt: number | null;
  lastReplySide: NoteReplySide | null;
  /** A Sent note whose last reply is the parent's and no teacher answered after it. */
  needsReply: boolean;
}

export interface NoteListDto {
  scope: NoteScope;
  tab: NoteListTab;
  /** Counts of the four tabs for the same scope and filters, for the tab labels. */
  tabs: Record<NoteListTab, number>;
  items: NoteRowDto[];
  total: number;
  page: number;
  pageSize: number;
  /** Divisions the caller may filter by. */
  divisions: { id: string; label: string }[];
  /** The "My class" link to b11 is offered (class teacher or co-class teacher). */
  hasClassTab: boolean;
  can: { write: boolean };
  /** Why "Write a note" is not offered, else null (the button is hidden when the rule forbids it). */
  writeReason: string | null;
  readOnlyReason: string | null;
}

/* ---------- detail and thread (b10) ---------- */

export interface NoteRecipientDto {
  guardianId: string;
  name: string;
  relation: string;
  channel: NoteChannel;
  status: NoteRecipientStatus;
  deliveredAt: number | null;
  /** The guardian opened the note in the app. */
  readAt: number | null;
}

export interface NoteAcknowledgementDto {
  guardianId: string | null;
  /** The guardian's name; for source `phone` the guardian told by phone, or null. */
  name: string | null;
  at: number;
  source: NoteAckSource;
  /** The class teacher who recorded a phone call. */
  recordedBy: string | null;
  remark: string | null;
}

export interface NoteHistoryDto {
  at: number;
  by: string;
  kind: NoteHistoryKind;
  /** Return or withdraw reason, phone remark. */
  reason: string | null;
  /** `edited` only: the content before the change. */
  before: { category: NoteCategory; text: string } | null;
}

export interface NoteDetailDto extends NoteRowDto {
  /** The final text (`{n}` already replaced). Empty for a voice-only note. */
  text: string;
  voice: NoteVoiceDto | null;
  yearName: string;
  approval: ApprovalInfoDto | null;
  /** Names of the people who may decide while Awaiting ("Anjali Mehta, Sunita Mehta"). */
  approverNames: string[];
  returnedReason: string | null;
  withdrawnReason: string | null;
  withdrawnBy: string | null;
  withdrawnAt: number | null;
  /** Recipients built when the note was Sent (guardians less any with "Do not send notes"); empty before. */
  recipients: NoteRecipientDto[];
  /** The note has no recipient or every recipient failed (PV4). */
  undelivered: boolean;
  acknowledgements: NoteAcknowledgementDto[];
  /** "Informed by phone" with who and when, else null. */
  phone: { at: number; by: string; guardianName: string | null; remark: string } | null;
  thread: NoteReplyDto[];
  history: NoteHistoryDto[];
  can: {
    edit: boolean;
    /** "Send again" (a Returned note). */
    send: boolean;
    withdraw: boolean;
    reply: boolean;
    /** The caller is a named approver who is not the writer. */
    decide: boolean;
    /** The caller may record "Informed by phone" (class teacher, co-class, or the leader in scope when the division has no class teacher). */
    phone: boolean;
  };
  /** "You wrote this note. Someone else must approve it." in place of the buttons for the writer, else null. */
  decideReason: string | null;
  /** Why Reply is missing ("This note was withdrawn by the school.", "This year is closed.", "Only the writer answers."), else null. */
  replyReason: string | null;
  /** Why Withdraw or Edit is missing, else null. */
  actionReason: string | null;
  readOnlyReason: string | null;
}

export interface NoteEditInputDto {
  category: NoteCategory;
  text?: string;
  language?: NoteLanguage;
  voice?: NoteVoiceDto;
}

export interface NoteEditResultDto {
  id: string;
  status: NoteStatus;
  /** REQ-nnnn of the new request when an Awaiting note was edited (Q29), else null. */
  requestNo: string | null;
  message: string;
}

export interface NoteSendResultDto {
  id: string;
  status: NoteStatus;
  requestNo: string | null;
  /** "Sent to the coordinator for a check" or "Sent to the parent". */
  message: string;
}

export interface NoteDecisionInputDto {
  decision: NoteDecision;
  /** Required (5 to 300) for `return`. */
  reason?: string;
}

export interface NoteDecisionResultDto {
  id: string;
  status: NoteStatus;
  requestNo: string | null;
  /** "Approved. Note sent to the parent." / "Returned. The teacher is told your reason." */
  message: string;
}

export interface NoteDecideManyInputDto {
  noteIds: string[];
  /** Only approve is bulk; a return needs its own reason per note. */
  decision: 'approve';
}

export interface NoteDecideManyResultDto {
  approved: number;
  /** Notes that could not be decided (already decided, year closed, request changed), each with the cause; the rest were approved. */
  failed: { noteId: string; studentName: string; code: string; message: string }[];
  message: string;
}

export interface NoteWithdrawInputDto {
  /** 5 to 300 characters. */
  reason: string;
}

export interface NoteWithdrawResultDto {
  id: string;
  status: NoteStatus;
  message: string;
  /** Guardians told ("A note sent on 12 Oct was withdrawn by the school."); 0 for a note that never reached a parent. */
  notified: number;
}

export interface NoteReplyInputDto {
  /** 1 to 1,000 characters. */
  text: string;
  clientRequestId: string;
}

export interface NoteReplyResultDto {
  reply: NoteReplyDto;
  /** "Reply sent". */
  message: string;
}

export interface NotePhoneInputDto {
  /** The guardian who was told, optional. */
  guardianId?: string;
  /** 5 to 300 characters. */
  remark: string;
  /** The day of the call, yyyy-mm-dd, default today; not in the future and not before the note was sent. */
  onDate?: string;
  clientRequestId: string;
}

export interface NotePhoneResultDto {
  /** "Recorded: informed by phone." */
  message: string;
  seen: NoteSeenState;
}

/* ---------- Check before sending (b14) ---------- */

export interface NoteCheckRowDto {
  noteId: string;
  requestNo: string;
  studentId: string;
  studentName: string;
  divisionLabel: string;
  category: NoteCategory;
  writer: DiaryPersonDto;
  /** When it was sent for approval. */
  at: number;
  /** The full text, shown without opening the note. */
  text: string;
  language: NoteLanguage;
  voice: NoteVoiceDto | null;
  /** The caller may approve or return this note. */
  canDecide: boolean;
  /** "You wrote this note. Someone else must approve it." or "Waiting for the Coordinator.", else null. */
  reason: string | null;
}

export interface NoteCheckDto {
  items: NoteCheckRowDto[];
  total: number;
  /** Notes the caller may decide right now (what "Approve selected" works on). */
  decidable: number;
  /** "Your scope: Classes 6 to 8" for a leader, else null. */
  scopeLine: string | null;
  readOnlyReason: string | null;
}

/* ---------- class teacher lists (b11, b12) ---------- */

export interface NoteGuardianHintDto {
  guardianId: string;
  name: string;
  relation: string;
  /** Masked, never the full number ("98250 XXXXX"); the office or the school line makes the call (Q12). */
  maskedMobile: string;
}

export interface NotSeenRowDto {
  noteId: string;
  studentId: string;
  studentName: string;
  roll: number | null;
  category: NoteCategory;
  writerName: string;
  sentAt: number;
  /** School days since Sent. */
  daysSince: number;
  guardians: NoteGuardianHintDto[];
  /** The one reminder (WhatsApp then SMS) already went out. */
  reminderSent: boolean;
}

export interface NotSeenDto {
  divisionId: string;
  divisionLabel: string;
  /** The rule (default 2 school days). */
  days: number;
  /** Divisions the caller may pick (a class teacher has own, a leader the divisions in scope). */
  divisions: { id: string; label: string }[];
  items: NotSeenRowDto[];
  total: number;
  can: { phone: boolean };
  readOnlyReason: string | null;
}

export interface FamilyNotOpenedRowDto {
  studentId: string;
  studentName: string;
  roll: number | null;
  /** Null when the family never opened the Diary. */
  lastOpenedAt: number | null;
  /** School days since the last visit; null when never. */
  daysSince: number | null;
  guardians: NoteGuardianHintDto[];
}

export interface FamiliesNotOpenedDto {
  divisionId: string;
  divisionLabel: string;
  days: number;
  divisions: { id: string; label: string }[];
  items: FamilyNotOpenedRowDto[];
  total: number;
  readOnlyReason: string | null;
}

/* ---------- overview (b13) ---------- */

export interface NotesOverviewTilesDto {
  /** Sent notes written in the month (all categories). */
  notesThisMonth: number;
  appreciation: number;
  behaviour: number;
  /** Whole percent of the month's Sent notes with a button or reply acknowledgement (phone does not count, Q13); null when none. */
  acknowledgedPercent: number | null;
  /** Sent notes with no acknowledgement after the rule's school days. */
  notSeen: number;
  waitingForApproval: number;
}

export interface NotesOverviewDto {
  /** yyyy-mm of the window (the query, default this month). */
  month: string;
  monthLabel: string;
  tiles: NotesOverviewTilesDto;
  /** The category buttons with counts for the month and scope (all statuses except Awaiting and Returned are counted as Sent). */
  categories: { category: NoteCategory; count: number }[];
  items: NoteRowDto[];
  total: number;
  page: number;
  pageSize: number;
  classes: { id: string; label: string }[];
  /** "Your scope: Classes 6 to 8" for a Coordinator or Section Head, else null. */
  scopeLine: string | null;
  /** Administrative Officer: read only, no export. `behaviour` (14b-III): the person may open the behaviour log and the school has it switched on. */
  can: { export: boolean; openRules: boolean; check: boolean; behaviour: boolean };
  readOnlyReason: string | null;
}

/* ---------- templates (b15) ---------- */

export interface NoteTemplatesDto {
  items: NoteTemplateDto[];
  /** Only the Coordinator and the Principal change templates (Q32). */
  can: { edit: boolean };
  /** "Only the Coordinator or the Principal can change templates." for everyone else, else null. */
  readOnlyReason: string | null;
  limits: Pick<NoteLimitsDto, 'templateMin' | 'templateMax'>;
}

export interface NoteTemplateInputDto {
  category: NoteCategory;
  language: NoteLanguage;
  /** 8 to 300 characters. */
  text: string;
  active: boolean;
  clientRequestId: string;
}

export interface NoteTemplateEditDto {
  category: NoteCategory;
  language: NoteLanguage;
  text: string;
  active: boolean;
}

/* ---------- student page: Notes tab (b18) and the guardian flag (b19) ---------- */

export interface StudentNoteDto {
  id: string;
  category: NoteCategory;
  status: NoteStatus;
  language: NoteLanguage;
  text: string;
  voice: NoteVoiceDto | null;
  writer: DiaryPersonDto;
  createdAt: number;
  sentAt: number | null;
  seen: NoteSeenState | null;
  seenBy: string | null;
  seenAt: number | null;
  /** "Withdrawn by Kavita Desai: reason" style data for the tag. */
  withdrawnReason: string | null;
  withdrawnBy: string | null;
  replies: NoteReplyDto[];
  requestNo: string | null;
}

export interface StudentNotesDto {
  studentId: string;
  studentName: string;
  divisionLabel: string | null;
  yearId: string;
  yearName: string;
  /** A Closed year: notes are read only, tagged with the year (US-30-18). */
  closed: boolean;
  years: { id: string; name: string; current: boolean }[];
  /** False for a role that may not read notes (hidden text in `hiddenText`, `items` empty). Nothing is sent to such a caller. */
  visible: boolean;
  /** "Notes are visible to the class teacher, coordinators and the office." when `visible` is false. */
  hiddenText: string | null;
  /** Notes of the year the caller may see (Sent and Withdrawn; Awaiting and Returned for staff who read them). */
  count: number;
  byCategory: { category: NoteCategory; count: number }[];
  items: StudentNoteDto[];
  /** Points of the year (Sent Appreciation +1, Sent Behaviour -1) for staff who may see them; null for others and when the log is off. */
  behaviourPoints: number | null;
  readOnlyReason: string | null;
}

/** The flag on a guardian as the Administrative Officer and the Principal see it; never sent to any other role, never to the guardian. */
export interface GuardianNotesBlockDto {
  /** 5 to 200 characters. */
  reason: string;
  /** Reference of the written instruction, up to 60 characters. */
  letterRef: string | null;
  by: string;
  at: number;
}

export interface NotesBlockInputDto {
  blocked: boolean;
  /** Required (5 to 200) when `blocked` is true. */
  reason?: string;
  letterRef?: string;
}

export interface NotesBlockResultDto {
  guardianId: string;
  blocked: boolean;
  /** "This parent will not receive or see any note about this child." / "Notes to this parent are switched on again." */
  message: string;
  notesBlock: GuardianNotesBlockDto | null;
}

/* ---------- the parent (b16, b17) ---------- */

/** `sent` or `withdrawn`: Awaiting and Returned notes do not exist for a parent (PV2). */
export type ParentNoteStatus = 'sent' | 'withdrawn';

export interface ParentNoteRowDto {
  id: string;
  studentId: string;
  category: NoteCategory;
  status: ParentNoteStatus;
  writerName: string;
  sentAt: number;
  /** The full text in its script; null when withdrawn. */
  text: string | null;
  language: NoteLanguage;
  voice: NoteVoiceDto | null;
  /** "This note was withdrawn by the school" when withdrawn, else null. */
  withdrawnText: string | null;
  /** Any guardian of the family acknowledged: the school's "Seen". New notes are the ones where this is false. */
  acknowledged: boolean;
  /** "Seen by Nirav Sharma, 14 Oct" data: the first acknowledgement. */
  acknowledgedBy: string | null;
  acknowledgedAt: number | null;
  /** This guardian already tapped Acknowledge or replied. */
  youAcknowledged: boolean;
  replyCount: number;
  lastReplyAt: number | null;
}

export interface ParentNotesListDto {
  studentId: string;
  childName: string;
  divisionLabel: string;
  yearName: string | null;
  /** Newest first. */
  items: ParentNoteRowDto[];
  total: number;
  page: number;
  pageSize: number;
  /** Sent notes nobody in the family acknowledged: the "Notes (1)" on the tab and the red chip. */
  unacknowledged: number;
  /** "This year is closed." for a Closed year, else null. */
  readOnlyReason: string | null;
}

export interface ParentNoteReplyDto {
  id: string;
  side: NoteReplySide;
  name: string;
  text: string;
  sentAt: number;
  /** The guardian's own reply (shown on the right). */
  mine: boolean;
  heldForQuietHours: boolean;
}

export interface ParentNoteAckDto {
  name: string;
  at: number;
  /** This guardian's own acknowledgement. */
  you: boolean;
}

export interface ParentNoteDto extends ParentNoteRowDto {
  studentName: string;
  divisionLabel: string;
  thread: ParentNoteReplyDto[];
  acknowledgements: ParentNoteAckDto[];
  /** The Acknowledge button is offered (Sent, this guardian has not acknowledged, year not closed). */
  canAcknowledge: boolean;
  /** "You have already acknowledged this note." / "This year is closed.", else null. */
  acknowledgeReason: string | null;
  canReply: boolean;
  /** "This note was withdrawn by the school." / "This year is closed.", else null: no reply box then. */
  replyReason: string | null;
  replyMax: number;
  /** Replies this guardian may still add to this note today (of 20). */
  repliesLeftToday: number;
  /** "Replies sent at night reach the teacher in the morning." while the branch quiet hours apply, else null. */
  quietHoursLine: string | null;
  /** "The teacher can see that you have read it" shown under the acknowledgement. */
  readLine: string;
}

export interface ParentAcknowledgeResultDto {
  message: string;
  acknowledgedBy: string;
  at: number;
}

export interface ParentReplyInputDto {
  /** 1 to 1,000 characters, no attachments. */
  text: string;
  clientRequestId: string;
}

export interface ParentReplyResultDto {
  reply: ParentNoteReplyDto;
  /** "Reply sent". */
  message: string;
  /** The reply also recorded this guardian's acknowledgement (source reply). */
  acknowledged: boolean;
}
