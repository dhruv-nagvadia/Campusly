/**
 * Flow 13c student leave, absent alerts, follow-ups and the message texts: pure rules shared by the screens and the mock server.
 * Brief: docs/flows/13-attendance-leave-proxy/0-requirements-student-attendance.md sections 3.6 to 3.9, 4 (R22 to R37) and 7.
 */
import type { AttendanceRules } from './attendance';

/* ---------- leave: kinds, reasons, status ---------- */

export const LEAVE_KINDS = ['advance', 'after'] as const;
export type LeaveKind = (typeof LEAVE_KINDS)[number];

export const REASON_TYPES = ['medical', 'family', 'travel', 'sports', 'religious', 'other'] as const;
export type ReasonType = (typeof REASON_TYPES)[number];
export const REASON_TYPE_LABELS: Record<ReasonType, string> = {
  medical: 'Medical',
  family: 'Family function',
  travel: 'Travel',
  sports: 'Sports or competition',
  religious: 'Religious or festival',
  other: 'Other',
};

export const CHANNELS = ['app', 'phone', 'letter', 'in_person'] as const;
export type LeaveChannel = (typeof CHANNELS)[number];
export const CHANNEL_LABELS: Record<LeaveChannel, string> = { app: 'App or web', phone: 'Phone', letter: 'Letter', in_person: 'In person' };
/** The ways a staff member may record a leave (the app channel is the parent's own). */
export const RECORD_CHANNELS: readonly LeaveChannel[] = ['phone', 'letter', 'in_person'];

export const LEAVE_STATUSES = ['Pending', 'Approved', 'Rejected', 'Cancelled'] as const;
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];

export const LEAVE_STEPS = ['class_teacher', 'principal'] as const;
export type LeaveStep = (typeof LEAVE_STEPS)[number];
export const STEP_LABELS: Record<LeaveStep, string> = { class_teacher: 'Waiting for the class teacher', principal: 'Waiting for the Principal' };

export const DOCUMENT_STATES = ['none', 'pending', 'received'] as const;
export type DocumentState = (typeof DOCUMENT_STATES)[number];
export const DOCUMENT_LABELS: Record<DocumentState, string> = { none: 'Not needed', pending: 'Certificate pending', received: 'Certificate received' };
export const DOCUMENT_HINT = "Please send the doctor's certificate within 3 days of return.";

export const LEAVE_REASON_MIN = 3;
export const LEAVE_REASON_MAX = 200;
export const LEAVE_NOTE_MIN = 3;
export const LEAVE_NOTE_MAX = 200;
export const LEAVE_MAX_DAYS = 60;
export const LEAVE_MAX_PENDING = 5;
export const LEAVE_MAX_FILES = 3;
export const FILE_MAX_BYTES = 5 * 1024 * 1024;
export const FILE_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png'] as const;
/** A medical leave of this many working days or more starts with the certificate pending (R31). */
export const DOCUMENT_AFTER_DAYS = 3;

export const LEAVE_TEXT = {
  dates: 'Check the dates',
  reason: 'Write a reason',
  noSchoolDays: 'These dates have no school days',
  past: 'Leave cannot start in the past.',
  overlap: 'This child already has leave on these dates.',
  tooLong: `A leave can be at most ${LEAVE_MAX_DAYS} days.`,
  limit: `This child already has ${LEAVE_MAX_PENDING} requests waiting. Wait for an answer first.`,
  left: 'This child has left the school. Leave cannot be recorded.',
  closed: 'This academic year is closed. Leave cannot be recorded.',
  noteRequired: 'Write why the leave is not approved.',
  selfApproval: 'You cannot decide leave for your own child.',
  empty: 'No leave requests waiting.',
} as const;

export const leaveNumber = (yearStart: string, seq: number): string => `LVR/${yearStart.slice(2, 4)}/${String(seq).padStart(4, '0')}`;

export const isLongLeave = (workingDays: number, rules: Pick<AttendanceRules, 'longLeaveDays'>): boolean => workingDays > rules.longLeaveDays;

export const needsDocument = (reason: ReasonType, workingDays: number): boolean => reason === 'medical' && workingDays >= DOCUMENT_AFTER_DAYS;

export interface LeaveDatesInput {
  from: string;
  to: string;
  today: string;
  workingDays: number;
  calendarDays: number;
  rules: Pick<AttendanceRules, 'explainDays' | 'leaveToday'>;
}

export interface LeaveProblem {
  code: 'VALIDATION_ERROR' | 'LEAVE_PAST' | 'LEAVE_NO_WORKING_DAY' | 'LEAVE_TOO_LONG';
  field: 'from' | 'to';
  message: string;
}

/** The kind of a leave from its dates: starting before today is an explanation of an absence (R23, R29). */
export const leaveKindOf = (from: string, today: string): LeaveKind => (from < today ? 'after' : 'advance');

/** The first problem with the dates, or null (R23, R24). `daysBack` is how many days ago the leave starts. */
export function leaveDateProblem(i: LeaveDatesInput): LeaveProblem | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.from)) return { code: 'VALIDATION_ERROR', field: 'from', message: LEAVE_TEXT.dates };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.to) || i.to < i.from) return { code: 'VALIDATION_ERROR', field: 'to', message: LEAVE_TEXT.dates };
  if (i.calendarDays > LEAVE_MAX_DAYS) return { code: 'LEAVE_TOO_LONG', field: 'to', message: LEAVE_TEXT.tooLong };
  if (i.from < i.today) {
    const daysBack = Math.round((Date.parse(`${i.today}T00:00:00Z`) - Date.parse(`${i.from}T00:00:00Z`)) / 86_400_000);
    if (i.rules.explainDays <= 0 || daysBack > i.rules.explainDays || i.to > i.today) return { code: 'LEAVE_PAST', field: 'from', message: LEAVE_TEXT.past };
  } else if (i.from === i.today && !i.rules.leaveToday) {
    return { code: 'LEAVE_PAST', field: 'from', message: LEAVE_TEXT.past };
  }
  if (i.workingDays <= 0) return { code: 'LEAVE_NO_WORKING_DAY', field: 'to', message: LEAVE_TEXT.noSchoolDays };
  return null;
}

export function fileProblem(name: string, size: number): string | null {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (!(FILE_EXTENSIONS as readonly string[]).includes(ext)) return 'Use a PDF, JPG or PNG file.';
  if (size > FILE_MAX_BYTES) return 'Each file can be up to 5 MB.';
  return null;
}

/** Whether `a` to `b` and `c` to `d` share a date (ISO dates compare as text). */
export const rangesOverlap = (a: string, b: string, c: string, d: string): boolean => a <= d && c <= b;

export const dateRangeText = (from: string, to: string, label: (iso: string) => string): string => (from === to ? label(from) : `${label(from)} to ${label(to)}`);

/* ---------- follow-up (R36, R37) ---------- */

export const FOLLOWUP_STATUSES = ['to_call', 'contacted', 'closed'] as const;
export type FollowupStatus = (typeof FOLLOWUP_STATUSES)[number];
export const FOLLOWUP_LABELS: Record<FollowupStatus, string> = { to_call: 'To call', contacted: 'Parent contacted', closed: 'Closed' };

export const FOLLOWUP_CLOSE_REASONS = ['returned', 'leave_started', 'left_school', 'by_staff'] as const;
export type FollowupCloseReason = (typeof FOLLOWUP_CLOSE_REASONS)[number];
export const FOLLOWUP_CLOSE_LABELS: Record<FollowupCloseReason, string> = { returned: 'Returned', leave_started: 'Leave started', left_school: 'Left school', by_staff: 'Closed by staff' };
/** The reasons a person may pick when closing by hand. */
export const MANUAL_CLOSE_REASONS: readonly FollowupCloseReason[] = ['by_staff', 'left_school'];

export const CALL_OUTCOMES = ['reached', 'not_reachable', 'message_left'] as const;
export type CallOutcome = (typeof CALL_OUTCOMES)[number];
export const OUTCOME_LABELS: Record<CallOutcome, string> = { reached: 'Reached', not_reachable: 'Not reachable', message_left: 'Message left' };
export const FOLLOW_NOTE_MIN = 1;
export const FOLLOW_NOTE_MAX = 500;

export type FollowupLevel = 1 | 2 | 3;
export const LEVEL_LABELS: Record<FollowupLevel, string> = { 1: 'Level 1', 2: 'Level 2', 3: 'Review enrolment' };
export const NOT_REACHABLE_HINT = 'Try the second guardian or the emergency contact.';

/** The level of a run of absent working days (R37). */
export const followLevelOf = (days: number, r: Pick<AttendanceRules, 'followLevel2' | 'followLevel3'>): FollowupLevel => (days >= r.followLevel3 ? 3 : days >= r.followLevel2 ? 2 : 1);

/**
 * The run of absent days that ends at the latest marked day. `days` are the child's marked days from the newest to the oldest;
 * Leave rows are skipped (or count as absent when the switch is On); Late, Half day and Present break the run.
 */
export function absentRun(days: readonly { date: string; status: 'P' | 'A' | 'L' | 'H' | 'LV' }[], leaveCounts: boolean): { length: number; since: string | null } {
  let length = 0;
  let since: string | null = null;
  for (const d of days) {
    if (d.status === 'A' || (d.status === 'LV' && leaveCounts)) {
      length += 1;
      since = d.date;
    } else if (d.status === 'LV') {
      continue;
    } else {
      break;
    }
  }
  return { length, since };
}

/* ---------- alerts (R32, R33) ---------- */

export const ALERT_KINDS = ['absent', 'correction', 'low'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];
export const ALERT_STATUSES = ['Queued', 'Sent', 'Cancelled', 'Not delivered'] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];
export const ALERT_CHANNELS = ['whatsapp', 'sms'] as const;
export type AlertChannel = (typeof ALERT_CHANNELS)[number];
export const ALERT_CHANNEL_LABELS: Record<AlertChannel, string> = { whatsapp: 'WhatsApp', sms: 'SMS' };
/** The outbox keeps a sample of this many messages per run; the alert table keeps every message. */
export const OUTBOX_SAMPLE = 5;
/** The same low-attendance state is not sent again to a child within this many days. */
export const LOW_NOTICE_DAYS = 14;

export const NOT_DELIVERED_NO_MOBILE = 'No mobile number on the guardian.';
export const NOT_DELIVERED_NO_MESSAGES = 'No guardian receives messages.';
/** A number ending in this digit is taken as not on WhatsApp in the demo: the alert goes as an SMS instead. */
export const SMS_ONLY_DIGIT = '0';
export const alertChannelOf = (mobile: string): 'whatsapp' | 'sms' => (mobile.endsWith(SMS_ONLY_DIGIT) ? 'sms' : 'whatsapp');
export const ALERT_KIND_LABELS: Record<AlertKind, string> = { absent: 'Absent alert', correction: 'Correction', low: 'Low attendance' };
export const NOTHING_DUE_TEXT = 'Nothing is waiting to be sent.';

/* ---------- message texts: no reason, no medical word, no teacher name (section 7) ---------- */

export const MESSAGES = {
  absent: (student: string, division: string, date: string, school: string): string =>
    `Dear Parent, ${student} of ${division} is marked absent today, ${date}. If this is a mistake, please contact the class teacher. - ${school}`,
  corrected: (student: string, date: string, status: string, school: string): string => `Attendance for ${student} on ${date} has been corrected to ${status}. - ${school}`,
  low: (student: string, percent: string, min: number, school: string): string => `Attendance of ${student} is ${percent} percent. The school minimum is ${min} percent. - ${school}`,
  leaveReceived: (student: string, from: string, to: string): string => `Leave request for ${student}, ${from} to ${to}.`,
  leaveApproved: (student: string, range: string): string => `Leave for ${student} (${range}) is approved.`,
  leaveRejected: (student: string, range: string, note: string): string => `Leave for ${student} (${range}) is not approved: ${note}.`,
  leaveWaitingPrincipal: (student: string): string => `Leave for ${student} is waiting for the Principal.`,
  followCreated: (student: string, division: string, days: number): string => `${student} (${division}) has been absent for ${days} days. Please call the parent and log the call.`,
  followEscalated: (student: string, division: string, days: number): string => `Follow-up pending: ${student} (${division}), absent ${days} days.`,
  followReview: (student: string, days: number): string => `${student} has been absent for ${days} days. Please review the enrolment.`,
} as const;

/** The percent shown in a message: the number without the sign. */
export const percentNumber = (text: string): string => text.replace('%', '');
