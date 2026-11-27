/**
 * Flow 14a-1 contract: circulars, staff notices, communication rules, message credits, "could not deliver", the parent, student and public
 * circular pages. Dates are yyyy-mm-dd, times HH:MM, `at` fields are ISO-less epoch milliseconds unless the name ends in `Text`.
 * Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14a-circulars.md (sections 3, 4, 11, 12). Polls, consent forms, the calendar
 * and chat (14a-2 to 14a-4) are not built yet: `kind` already allows them so the contract does not change later.
 */

import type { ChatOversightMode } from '@/domain/chat';

export type CircularKind = 'circular' | 'poll' | 'consent';
/** `route` is in the contract for transport (Phase 44) and is never offered. */
export type AudienceType = 'school' | 'class' | 'division' | 'staff' | 'route';
export type CircularChannel = 'app' | 'whatsapp' | 'sms' | 'email';
/** Awaiting approval, Sent, Returned, Withdrawn, Cancelled (a teacher drew a circular back before it was decided). */
export type CircularStatus = 'awaiting' | 'sent' | 'returned' | 'withdrawn' | 'cancelled';
export type ApproverRule = 'coordinator' | 'principal' | 'either';
export type SenderRoleKey = 'principal' | 'vice_principal' | 'administrative_officer' | 'coordinator';

/* ---------- rules (a4) ---------- */

export interface CommunicationRulesDto {
  /** `HH:MM`, may cross midnight. */
  quietFrom: string;
  quietTo: string;
  parentsCanChat: boolean;
  chatWith: 'class_teacher' | 'all_teachers';
  /**
   * Flow 14a-4 (optional in the type until the 14a-4 backend returns them; the defaults are `DEFAULT_CHAT_RULES` in `src/domain/chat.ts`):
   * `chatOn` is the school switch for the whole chat (Off: no new thread, no new message, threads stay readable); `chatOversight` says whether a
   * leader may open any thread or only a thread with a reported message (Q6); `chatDeskFrom` and `chatDeskTo` are the hours teachers usually reply,
   * shown to parents only. Saved with the same PUT as the rest of the rules; the Principal alone saves.
   */
  chatOn?: boolean;
  chatOversight?: ChatOversightMode;
  chatDeskFrom?: string;
  chatDeskTo?: string;
  wholeSchoolRoles: SenderRoleKey[];
  emergencyRoles: SenderRoleKey[];
  teacherApproval: boolean;
  approver: ApproverRule;
  /** Whole minutes 5 to 240. */
  waitMinutes: number;
  maxReminders: number;
  reminderGapHours: number;
  maxAttachments: number;
  maxFileMb: number;
  /** Class number 1 to 12 (the class key) from which students see notices. */
  studentFromClass: number;
}

export interface CommunicationRulesResultDto {
  rules: CommunicationRulesDto;
  /** False until the Principal has saved: the page says "Using standard settings." */
  saved: boolean;
  updatedBy: string | null;
  updatedAt: number | null;
  can: { edit: boolean };
  readOnlyReason: string | null;
  /** Plain-language lines that follow from the values, for the preview block. */
  preview: string[];
}

/* ---------- credits ---------- */

export type CreditLedgerKind = 'grant' | 'used' | 'topup' | 'adjust';

export interface CreditLedgerRowDto {
  kind: CreditLedgerKind;
  /** Signed: negative when credits were used. */
  count: number;
  at: number;
  /** "Circular CIR/26/0004" or "Plan credits". */
  note: string;
}

export interface CreditsDto {
  balance: number;
  granted: number;
  periodStart: string;
  periodEnd: string;
  warnAt: number;
  low: boolean;
  ledger: CreditLedgerRowDto[];
}

/* ---------- composer helpers (a2) ---------- */

export interface AudienceChoiceDto {
  id: string;
  label: string;
  /** "Class 7" or "7-B". */
  hint: string | null;
}

export interface AudienceOptionsDto {
  /** The audiences this caller may use. A role that may not send an audience does not get it. */
  types: AudienceType[];
  classes: AudienceChoiceDto[];
  divisions: AudienceChoiceDto[];
  /** "Your scope: Classes 6 to 8" for a Coordinator, else null. */
  scopeLine: string | null;
  kinds: CircularKind[];
  /** The caller may tick Emergency. */
  canEmergency: boolean;
  /** Teacher circulars go through approval: the button reads "Send for approval". */
  needsApproval: boolean;
  /** Who will approve, in words ("the Coordinator of Classes 6 to 8"), for the composer line. */
  approverText: string | null;
  /** Optional (14a-1 backend): the approver text for each division the caller may pick, so the composer line follows the chosen division. */
  approverByDivision?: Record<string, string>;
  limits: { attachments: number; fileMb: number; titleMax: number; bodyMax: number };
  channelsDefault: CircularChannel[];
}

export interface AudienceCountDto {
  families: number;
  guardians: number;
  staff: number;
  /** Guardians with an email address. */
  withEmail: number;
  /** Families with no guardian who receives messages (they are counted but cannot be reached). */
  unreachable: number;
  /** The largest possible number of WhatsApp and SMS messages for the ticked channels. */
  estimate: number;
  balance: number;
  /** "Your balance is 300. WhatsApp and SMS may stop. The app notification is still sent." or null. */
  creditWarning: string | null;
}

export interface AttachmentDto {
  name: string;
  size: number;
  type: string;
}

export interface CircularInputDto {
  kind: CircularKind;
  title: string;
  body: string;
  audience: { type: AudienceType; ids: string[] };
  channels: CircularChannel[];
  emergency?: boolean;
  urgent?: boolean;
  /** Poll options (14a-2). */
  options?: string[];
  /** Poll and consent closing date (14a-2). */
  closeOn?: string;
  attachments: AttachmentDto[];
  calendarEntryId?: string;
  /** The circular this one corrects. */
  correctsId?: string;
  clientRequestId: string;
}

/* ---------- list and detail (a1, a3, a6) ---------- */

export interface SenderDto {
  id: string;
  name: string;
  /** "Principal", "Class teacher, 7-B". */
  role: string;
}

export interface CircularRowDto {
  id: string;
  /** `CIR/26/0004` */
  number: string;
  /** Epoch milliseconds of sending (or of writing when it was never sent). */
  at: number;
  title: string;
  kind: CircularKind;
  /** "All parents", "Class 7", "7-B and 7-C", "All staff". */
  audienceLabel: string;
  families: number;
  staff: number;
  sender: SenderDto;
  channels: CircularChannel[];
  status: CircularStatus;
  emergency: boolean;
  urgent: boolean;
  /** Whole percent, cut down; null when nobody is in the audience or it was never sent. */
  readPercent: number | null;
  readCount: number;
  /** "Awaiting approval", "Returned", "Withdrawn", "Cancelled" or null. */
  tag: string | null;
  /** Optional (14a-2 backend): set for a poll or consent form that was sent, else absent or null. */
  form?: FormBriefDto | null;
}

/** Optional (14a-2 backend): the state of a poll or consent form on a list row and on the detail header. */
export interface FormBriefDto {
  /** yyyy-mm-dd; the form closes at 23:59 of that date unless it was closed early. */
  closesOn: string;
  closed: boolean;
  /** Poll: families that answered. Consent form: children with an answer. */
  responded: number;
  /** Poll: families in the audience. Consent form: children in the audience. */
  total: number;
}

export interface CircularTilesDto {
  sentThisTerm: number;
  /** Mean read percent at 24 hours of the circulars of this term older than 24 hours; null when none. */
  averageReadPercent: number | null;
  waitingForApproval: number;
}

export interface CircularListDto {
  tiles: CircularTilesDto;
  items: CircularRowDto[];
  total: number;
  page: number;
  pageSize: number;
  can: { send: boolean };
  /** Why "New circular" is not offered, else null. */
  sendReason: string | null;
  /** The caller sees only own circulars (a teacher). */
  own: boolean;
}

export type StepKey = 'app' | 'whatsapp' | 'sms' | 'email' | 'reminder';

export interface StepDto {
  key: StepKey;
  /** "App", "WhatsApp after the wait", "SMS where WhatsApp failed", "Email", "Reminder 1". */
  label: string;
  dueAt: number;
  doneAt: number | null;
  sent: number;
  failed: number;
  /** Waiting for the end of quiet hours. */
  held: boolean;
  /** The WhatsApp or SMS step ran out of credits and is tried again when credits are added (14a-1 backend addition, optional). */
  waitingForCredits?: boolean;
}

export interface DeliveryDto {
  families: number;
  read: number;
  byChannel: { app: number; whatsapp: number; sms: number; email: number; notRead: number };
  notDelivered: number;
  reminders: { sent: number; max: number; nextAt: number | null };
  /** "318 of 412 read (77%)". */
  summary: string;
}

export interface ApprovalInfoDto {
  requestId: string;
  requestNo: string;
  /** "Waiting for the Coordinator", "Approved by Anil Kumar". */
  text: string;
  decidedBy: string | null;
  decidedAt: number | null;
}

export interface CircularDetailDto extends CircularRowDto {
  body: string;
  attachments: AttachmentDto[];
  steps: StepDto[];
  delivery: DeliveryDto;
  approval: ApprovalInfoDto | null;
  returnedReason: string | null;
  withdrawnReason: string | null;
  withdrawnBy: string | null;
  corrects: { id: string; title: string } | null;
  correctedBy: { id: string; title: string } | null;
  /** The audience as chosen, ids and type, so a Returned circular can be edited. */
  audience: { type: AudienceType; ids: string[] };
  emergency: boolean;
  history: { at: number; text: string }[];
  can: {
    edit: boolean;
    cancel: boolean;
    withdraw: boolean;
    remind: boolean;
    correct: boolean;
    seeFamilies: boolean;
    /** Mobile numbers are shown to this caller (Administrative Officer, Principal). */
    seeMobiles: boolean;
  };
  /** Why Remind is disabled ("Sent 2 of 2 reminders."), else null. */
  remindReason: string | null;
  readOnlyReason: string | null;
  /** Optional (14a-1 backend), staff notices only: staff in the audience who cannot sign in, so they will never see it. */
  staffNoLogin?: number;
  /** Optional (14a-2 backend), poll only: the options as written, so a Returned poll can be edited. The closing date is `form.closesOn`. */
  options?: string[];
  /** Optional (14a-3 backend): the calendar entry this circular is linked to (one to one), else null or absent. */
  calendarEntry?: CalendarLinkDto | null;
}

/** Optional (14a-3 backend): a calendar entry as it is named on a circular (staff) or in the parent's circular view. */
export interface CalendarLinkDto {
  id: string;
  title: string;
  /** yyyy-mm-dd */
  from: string;
  to: string;
  /** Cancelled entries stay linked and say so. */
  cancelled: boolean;
  /** Parent view: the entry is shown to parents. Staff view: whether it is shown. */
  shown: boolean;
}

export type FamilyReadState = 'read' | 'delivered' | 'failed' | 'not_delivered';

export interface GuardianReadDto {
  name: string;
  relation: string;
  /** Only when `can.seeMobiles`, else a masked value like "98250 XXXXX". */
  mobile: string;
  state: FamilyReadState;
  channel: CircularChannel | null;
  at: number | null;
}

export interface FamilyReadRowDto {
  familyId: string;
  /** "Aarav 7-B, Diya 9-A". */
  studentLabels: string;
  guardians: GuardianReadDto[];
  /** The state of the family as a whole: read if any guardian read it. */
  state: FamilyReadState;
}

export interface FamilyReadListDto {
  items: FamilyReadRowDto[];
  total: number;
  page: number;
  pageSize: number;
  counts: { read: number; delivered: number; failed: number; notDelivered: number };
}

export interface RemindResultDto {
  /** "Reminder sent to 94 on WhatsApp and SMS". */
  message: string;
  guardians: number;
  whatsapp: number;
  sms: number;
  /** Set when credits ran out part way. */
  creditsShort: boolean;
}

export interface RunDueResultDto {
  /** "Released 3 steps: 214 WhatsApp, 12 SMS." or "Nothing is due." */
  message: string;
  steps: number;
}

export interface CircularSentDto {
  id: string;
  number: string;
  status: CircularStatus;
  /** "Sent to 412 families", "Sent for approval", "Sent to 58 staff". */
  message: string;
  requestNo: string | null;
}

/* ---------- could not deliver (a5) ---------- */

export interface UndeliveredRowDto {
  familyId: string;
  studentLabels: string;
  guardianName: string;
  relation: string;
  /** Full number for the office, masked otherwise. */
  mobile: string;
  reason: 'no_mobile' | 'not_receiving' | 'all_failed';
  reasonText: string;
  circularId: string | null;
  circularTitle: string | null;
  /** Flow 9 page where the number is corrected. */
  fixHref: string;
}

export interface UndeliveredDto {
  items: UndeliveredRowDto[];
  total: number;
  /** "6 families could not be reached. Please check their mobile numbers." */
  summary: string;
}

/* ---------- staff notices (a8) ---------- */

export interface NoticeRowDto {
  id: string;
  number: string;
  at: number;
  title: string;
  body: string;
  sender: SenderDto;
  emergency: boolean;
  attachments: AttachmentDto[];
  unread: boolean;
  /** Withdrawn notices keep showing with this tag. */
  tag: string | null;
}

export interface NoticesDto {
  items: NoticeRowDto[];
  unread: number;
}

/* ---------- parent and student pages (a9 to a12) ---------- */

export interface ParentCircularRowDto {
  id: string;
  number: string;
  at: number;
  title: string;
  kind: CircularKind;
  emergency: boolean;
  tag: string | null;
  unread: boolean;
  /** First 140 characters of the body. */
  preview: string;
  senderLabel: string;
  /** Children of the family this circular is for ("Aarav, Diya"), empty for a whole-school circular. */
  forLabel: string;
  /** Optional (14a-2 backend), poll and consent form only: what the family still has to do. Absent or null for a circular. */
  answerState?: ParentAnswerState | null;
  /** Optional (14a-2 backend), poll and consent form only: yyyy-mm-dd of closing. */
  closesOn?: string | null;
}

/**
 * Optional (14a-2 backend). needed: nothing answered yet; partly: a consent form with some of the children answered; answered: all answered;
 * closed: the form is closed (answered or not, see `ParentFormDto`).
 */
export type ParentAnswerState = 'needed' | 'partly' | 'answered' | 'closed';

export interface ParentCircularListDto {
  items: ParentCircularRowDto[];
  unread: number;
  /** Optional (14a-2 backend): open polls and consent forms with `answerState` needed or partly, for the Home card and the Messages tab badge. */
  awaitingAnswer?: number;
}

export interface ParentCircularDto extends ParentCircularRowDto {
  body: string;
  attachments: AttachmentDto[];
  corrects: { id: string; title: string } | null;
  correctedBy: { id: string; title: string } | null;
  withdrawnReason: string | null;
  /** Optional (14a-3 backend): the published calendar entry of this circular, so the parent can open the calendar at that date. Null when none or not shown to parents. */
  calendarEntry?: CalendarLinkDto | null;
}

export interface StudentNoticeRowDto {
  id: string;
  number: string;
  at: number;
  title: string;
  preview: string;
  emergency: boolean;
  tag: string | null;
}

export interface StudentNoticeDto extends StudentNoticeRowDto {
  body: string;
  attachments: AttachmentDto[];
  senderLabel: string;
  /** "Your parent answers this in the parent app." for a poll or consent form, else null. */
  note: string | null;
}

export interface StudentNoticesDto {
  items: StudentNoticeRowDto[];
  /** False when the student's class is below the class set in the rules. */
  offered: boolean;
  reason: string | null;
}

export interface PublicCircularDto {
  schoolName: string;
  title: string;
  body: string;
  at: number;
  emergency: boolean;
  tag: string | null;
  /** "Open the app to read the attachment and answer." for a poll, a consent form, or when there are attachments. */
  appNote: string | null;
}

/* ---------- Home cards ---------- */

export interface CommunicationHomeDto {
  /** Principal and approvers. */
  waitingForApproval: number;
  /** Principal: the unread rate of recent circulars (100 minus the mean read percent at 24 hours); null when none. */
  unreadPercent: number | null;
  /** Administrative Officer and Principal: families that could not be reached. */
  couldNotDeliver: number;
  /** A teacher: own circulars waiting for approval. */
  myAwaiting: number;
  /** Staff: unread notices. */
  unreadNotices: number;
  /** Credits left, for the office. */
  credits: number | null;
}

export interface ParentMessagesHomeDto {
  unread: number;
  /** Optional (14a-2 backend): open polls and consent forms that still need an answer from this family. */
  awaitingAnswer?: number;
}
