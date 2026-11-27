import type { AttState, DayStatus } from '@/domain/attendance';
import type {
  AlertChannel,
  AlertKind,
  AlertStatus,
  CallOutcome,
  DocumentState,
  FollowupCloseReason,
  FollowupLevel,
  FollowupStatus,
  LeaveChannel,
  LeaveKind,
  LeaveStatus,
  LeaveStep,
  ReasonType,
} from '@/domain/attendanceLeave';

/**
 * Flow 13c contract: student leave (parent and staff), follow-ups, absent alerts, low attendance, and the parent's attendance pages.
 * Dates are yyyy-mm-dd, times HH:MM in school local time. Every read says what the caller may do in `can`.
 * Brief: docs/flows/13-attendance-leave-proxy/0-requirements-student-attendance.md sections 3, 4 and 12; screen docs c1 to c9.
 */

/* ---------- leave (staff side, screens c1 to c3) ---------- */

export type LeaveTab = 'pending' | 'decided' | 'past';

export interface LeaveDecisionDto {
  stepLabel: string;
  verdict: 'Approved' | 'Rejected';
  byName: string;
  atText: string;
  note: string;
}

export interface LeaveDto {
  id: string;
  no: string;
  studentId: string;
  studentName: string;
  admissionNo: string;
  divisionId: string;
  divisionLabel: string;
  kind: LeaveKind;
  /** An explanation of an absence that already happened. */
  explanation: boolean;
  from: string;
  to: string;
  rangeText: string;
  workingDays: number;
  reasonType: ReasonType;
  reasonTypeLabel: string;
  /** The free text: null for a caller who may read only the type (R38). */
  reason: string | null;
  attachments: { name: string; size: number }[] | null;
  requestedByName: string;
  requestedByRelation: string;
  /** A staff member typed it for the parent. */
  recorded: boolean;
  channel: LeaveChannel;
  channelLabel: string;
  receivedOnText: string | null;
  status: LeaveStatus;
  step: LeaveStep;
  /** "Waiting for the class teacher", "Approved", ... */
  statusText: string;
  long: boolean;
  document: DocumentState;
  documentLabel: string;
  documentHint: string | null;
  decisions: LeaveDecisionDto[];
  cancelledText: string | null;
  createdAt: number;
  createdText: string;
  tab: LeaveTab;
  can: { decide: boolean; cancel: boolean; document: boolean };
  /** Why Decide is disabled (or null when it is allowed or not relevant). */
  decideReason: string | null;
  effects: { leaveDays: number; explainedDays: number; conversions: number } | null;
}

export interface LeaveListDto {
  items: LeaveDto[];
  counts: Record<LeaveTab, number>;
  /** Requests the caller may decide now. */
  mine: number;
  divisions: { id: string; label: string }[];
  can: { record: boolean };
  /** Why the caller cannot record leave (or null). */
  recordReason: string | null;
  /** The caller may read the free text of a reason. */
  readsReason: boolean;
}

export interface LeavePreviewDto {
  /** Days that become Leave in registers opened afterwards. */
  leaveDays: number;
  /** Absent days of today inside the edit window that change to Leave at once. */
  changeNow: number;
  /** Absent days in locked registers: a correction goes to the Principal. */
  locked: number;
  /** Absent days that become Explained (stay Absent). */
  explained: number;
  /** A long leave at step 1: the Principal is asked next. */
  principalNext: boolean;
  lines: string[];
}

export interface DecideLeaveInput {
  decision: 'approve' | 'reject';
  note?: string;
}

export interface DecideLeaveResultDto {
  leave: LeaveDto;
  message: string;
}

/** The result of Record leave: the saved leave and the toast text. */
export type RecordLeaveResultDto = DecideLeaveResultDto;

export interface LeavePreviewInput {
  studentId: string;
  from: string;
  to: string;
}

export interface RecordLeaveInput {
  studentId: string;
  from: string;
  to: string;
  reasonType: ReasonType;
  reason: string;
  channel: LeaveChannel;
  /** The date of the call or letter. */
  receivedOn: string;
  files: { name: string; size: number }[];
}

export interface CancelLeaveInput {
  note: string;
}

export interface LeaveStudentDto {
  id: string;
  name: string;
  admissionNo: string;
  divisionLabel: string;
}

/* ---------- follow-ups (screen c4) ---------- */

export interface FollowupNoteDto {
  id: string;
  text: string;
  outcome: CallOutcome;
  outcomeLabel: string;
  byName: string;
  atText: string;
}

export interface FollowupGuardianDto {
  name: string;
  relation: string;
  /** Masked for a teacher (Flow 9). */
  mobile: string;
}

export interface FollowupDto {
  id: string;
  studentId: string;
  studentName: string;
  divisionId: string;
  divisionLabel: string;
  since: string;
  sinceText: string;
  days: number;
  level: FollowupLevel;
  levelLabel: string;
  status: FollowupStatus;
  statusLabel: string;
  closedReason: FollowupCloseReason | null;
  closedLabel: string | null;
  primary: FollowupGuardianDto | null;
  /** Another guardian or the emergency contact, for a "Not reachable" call. */
  second: FollowupGuardianDto | null;
  ownerName: string | null;
  lastNote: string | null;
  notes: FollowupNoteDto[];
  escalated: boolean;
  /** Level 3: link to the student profile (Change status, Flow 9) for the Principal. */
  reviewHref: string | null;
  createdText: string;
  can: { log: boolean; close: boolean };
}

export interface FollowupsDto {
  items: FollowupDto[];
  counts: { to_call: number; contacted: number; closed: number };
  divisions: { id: string; label: string }[];
}

export interface LogCallInput {
  text: string;
  outcome: CallOutcome;
}

export interface CloseFollowupInput {
  reason: Extract<FollowupCloseReason, 'by_staff' | 'left_school'>;
}

/* ---------- absent alerts (screen c5) ---------- */

export interface AlertRunDto {
  id: string;
  atText: string;
  by: string;
  sent: number;
  whatsapp: number;
  sms: number;
  notDelivered: number;
}

export interface AlertRowDto {
  id: string;
  kind: AlertKind;
  kindLabel: string;
  studentName: string;
  divisionLabel: string;
  guardianName: string;
  /** Masked. */
  mobile: string;
  channel: AlertChannel | null;
  channelLabel: string | null;
  status: AlertStatus;
  /** The time it was sent, or the time it is due for a waiting one. */
  timeText: string;
  note: string;
}

export interface AlertsDto {
  date: string;
  dateText: string;
  alertTime: string;
  tiles: { sent: number; waiting: number; notDelivered: number; cancelled: number };
  runs: AlertRunDto[];
  alerts: AlertRowDto[];
  notDelivered: AlertRowDto[];
  canSend: boolean;
  /** Alerts that are due now and not yet sent. */
  dueNow: number;
}

export interface SendNowResultDto {
  sent: number;
  notDelivered: number;
  message: string;
}

/* ---------- low attendance (screen c6) ---------- */

export interface ExplainedDayDto {
  date: string;
  dateText: string;
  reasonTypeLabel: string;
  documentLabel: string;
  leaveNo: string;
}

export interface LowRowDto {
  studentId: string;
  name: string;
  admissionNo: string;
  divisionId: string;
  divisionLabel: string;
  classLabel: string;
  marked: number;
  presentEquivalent: number;
  absent: number;
  /** "74.9%" */
  percent: string;
  state: Exclude<AttState, 'ok'>;
  canMiss: number;
  missText: string;
  explained: ExplainedDayDto[];
}

export interface LowDto {
  asOf: string;
  asOfText: string;
  rows: LowRowDto[];
  classes: { id: string; label: string }[];
  divisions: { id: string; classId: string; label: string }[];
  minPercent: number;
  warnPercent: number;
  minDays: number;
  canExport: boolean;
}

export interface LowExportDto {
  fileName: string;
  rows: LowRowDto[];
}

/* ---------- the parent (screens c7 and c8) ---------- */

export interface ParentChildAttendanceDto {
  id: string;
  name: string;
  /** "5-A" */
  divisionLabel: string;
  admissionNo: string;
  left: boolean;
  /** Today's status, `none` when the register is not marked yet, `holiday` on a day without school. */
  today: DayStatus | 'none' | 'holiday';
  todayText: string;
  /** "89.1%" or "–". */
  percent: string;
  state: AttState | null;
  stateNote: string | null;
  markedDays: number;
  absent: number;
  late: number;
  half: number;
  leave: number;
  missText: string | null;
  minPercent: number;
  pendingLeave: number;
}

export interface ParentAttendanceDto {
  schoolName: string;
  yearName: string | null;
  today: string;
  todayText: string;
  children: ParentChildAttendanceDto[];
}

export type ParentCalendarStatus = DayStatus | 'unmarked' | 'holiday' | 'off' | 'none';

export interface ParentCalendarDayDto {
  date: string;
  day: number;
  status: ParentCalendarStatus;
  /** Holiday name, or "Absent (explained)". */
  note: string | null;
}

export interface ParentCalendarDto {
  studentId: string;
  month: string;
  label: string;
  prev: string | null;
  next: string | null;
  firstWeekday: number;
  days: ParentCalendarDayDto[];
}

export interface ParentLeaveDto {
  id: string;
  no: string;
  studentId: string;
  studentName: string;
  rangeText: string;
  workingDays: number;
  reasonTypeLabel: string;
  status: LeaveStatus;
  statusText: string;
  explanation: boolean;
  /** The teacher's note on a rejection. */
  note: string | null;
  documentHint: string | null;
  createdText: string;
  canCancel: boolean;
}

export interface ParentLeavesDto {
  today: string;
  /** The next working day: the form starts with it. */
  nextWorkingDay: string | null;
  children: { id: string; name: string; divisionLabel: string; left: boolean }[];
  items: ParentLeaveDto[];
  explainDays: number;
  leaveToday: boolean;
  yearClosed: boolean;
}

export interface ParentLeaveInput {
  studentId: string;
  from: string;
  to: string;
  reasonType: ReasonType;
  reason: string;
  files: { name: string; size: number }[];
}

export interface ParentLeaveResultDto {
  leave: ParentLeaveDto;
  message: string;
}
