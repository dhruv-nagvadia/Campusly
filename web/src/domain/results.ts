/**
 * Flow 15c-1: results to parents. Constants, types, labels, limits, the defaults of "What parents see", the error table and the fixed sentences that the
 * screens and the mock server share. Nothing here computes. The pure rules (`resultOf`, `trendOf`, `classFigures`, `rankOf`, the re-check window, the
 * publish checks, the message texts check) are added next to these by the backend of this part in this file, with the signatures written in section
 * 22.6 of the brief, so the parent page, the preview and the server use the same functions.
 * Brief: docs/flows/15-exams-marks-results/0-requirements-15c-results-reportcards.md (3.1 to 3.6, 4 P1 to P23, 11 screens c1 to c12, section 22).
 * Exam types and statuses, the marks codes and the class keys come from `./exams`, `./marks` and `./school` and are not defined again here.
 */
import type { ResultScheduleDto } from '@/api/dto/results';
import { IST_MS } from './communication';
import { csvCell } from './communicationForms';
import type { ExamType, MarkCode } from './exams';
import { MARK_CODE_LABELS } from './exams';
import { gradeFor, isBelowPass, markText, roundHalfUp, type BandLike } from './examGrading';
import { computePaperTotal, type MarkValue } from './marks';
import { CLASS_LABELS, type ClassKey } from './school';

export type { MarkCode };

/* ---------- statuses ---------- */

/**
 * One publication is one exam and one division (22.3, RSD2). `held` is not a status: a Scheduled publication that a pending marks change stopped carries
 * `held: true` and the sentence "Held: a marks change is waiting".
 */
export const RESULT_STATUSES = ['not_published', 'awaiting', 'scheduled', 'published', 'withdrawn'] as const;
export type ResultStatus = (typeof RESULT_STATUSES)[number];
export const RESULT_STATUS_LABELS: Record<ResultStatus, string> = {
  not_published: 'Not published',
  awaiting: 'Awaiting Principal',
  scheduled: 'Scheduled',
  published: 'Published',
  withdrawn: 'Withdrawn',
};
/** The class row of c1 is the sum of its divisions: one status when they all agree, otherwise `partly` ("Partly published, 1 of 2"). */
export type ResultClassStatus = ResultStatus | 'partly';

/** What the family sees for a publication: a result, the withdrawn message, or the child's limit sentence. */
export const RESULT_VIEW_STATES = ['ok', 'withdrawn'] as const;
export type ResultViewState = (typeof RESULT_VIEW_STATES)[number];

/** `show` of "What parents see" (3.1). */
export const RESULT_SHOW_MODES = ['marks_and_grades', 'marks_only', 'grades_only'] as const;
export type ResultShow = (typeof RESULT_SHOW_MODES)[number];
export const RESULT_SHOW_LABELS: Record<ResultShow, string> = { marks_and_grades: 'Marks and grades', marks_only: 'Marks only', grades_only: 'Grades only' };

/** The state of a student in the tracker (P11). `informed` and `printed` are set by the class teacher and count as informed. */
export const TRACKER_STATES = ['not_opened', 'seen', 'acknowledged', 'informed', 'printed'] as const;
export type TrackerState = (typeof TRACKER_STATES)[number];
export const TRACKER_STATE_LABELS: Record<TrackerState, string> = {
  not_opened: 'Not opened',
  seen: 'Seen',
  acknowledged: 'Acknowledged',
  informed: 'Informed in person',
  printed: 'Printed copy given',
};

/** How an acknowledgement was given (3.4). */
export const ACK_METHODS = ['app', 'in_person', 'printed'] as const;
export type AckMethod = (typeof ACK_METHODS)[number];
export const ACK_METHOD_LABELS: Record<AckMethod, string> = { app: 'App', in_person: 'In person', printed: 'Printed copy' };
/** The two methods a class teacher can mark (`POST /publications/:pid/informed`). */
export type InformedMethod = Exclude<AckMethod, 'app'>;

export const RECHECK_STATUSES = ['open', 'answered'] as const;
export type RecheckStatus = (typeof RECHECK_STATUSES)[number];
export const RECHECK_STATUS_LABELS: Record<RecheckStatus, string> = { open: 'Open', answered: 'Answered' };
export const RECHECK_FILTERS = ['open', 'overdue', 'answered', 'all'] as const;
export type RecheckFilter = (typeof RECHECK_FILTERS)[number];

/** The state of a guardian's result access on the Family tab (3.6, P12). The request states are the engine's open `guardian_result_limit` request. */
export const RESULT_LIMIT_STATES = ['none', 'limited', 'proposed_limit', 'proposed_restore'] as const;
export type ResultLimitState = (typeof RESULT_LIMIT_STATES)[number];
export const RESULT_LIMIT_LABELS: Record<ResultLimitState, string> = {
  none: 'Has access',
  limited: 'No access to results',
  proposed_limit: 'No access proposed',
  proposed_restore: 'Restore access proposed',
};

/** CSV and print exports of the results area (section 6). Each writes `logEvent`. */
export const RESULTS_EXPORT_KINDS = ['summary', 'class_sheet', 'tracker', 'rechecks', 'corrections'] as const;
export type ResultsExportKind = (typeof RESULTS_EXPORT_KINDS)[number];

/** What a published result shows for a paper with a code (P6): "Absent", "Medical leave", "Exempt". */
export const RESULT_CODE_TEXT: Record<MarkCode, string> = MARK_CODE_LABELS;

/** The kind of line in the corrections log of a publication (P18, P19). */
export type ResultCorrectionKind = 'mark' | 'remark';

/* ---------- limits ---------- */

export const RESULT_REMARK_MIN = 1;
export const RESULT_REMARK_MAX = 200;
export const RESULT_REMARK_CORRECTION_REASON_MIN = 5;
export const RESULT_REMARK_CORRECTION_REASON_MAX = 200;
export const RESULT_REJECT_NOTE_MIN = 3;
export const RESULT_REJECT_NOTE_MAX = 200;
export const RESULT_WITHDRAW_REASON_MIN = 5;
export const RESULT_WITHDRAW_REASON_MAX = 200;
export const RECHECK_REASON_MIN = 3;
export const RECHECK_REASON_MAX = 300;
export const RECHECK_REPLY_MIN = 1;
export const RECHECK_REPLY_MAX = 500;
export const RESULT_LIMIT_REASON_MIN = 10;
export const RESULT_LIMIT_REASON_MAX = 200;
export const RESULT_LIMIT_LETTER_MAX = 60;
export const RECHECK_WINDOW_MIN = 0;
export const RECHECK_WINDOW_MAX = 30;
export const RECHECK_REPLY_DAYS_MIN = 1;
export const RECHECK_REPLY_DAYS_MAX = 10;
export const ACK_REMIND_DAYS_MIN = 1;
export const ACK_REMIND_DAYS_MAX = 10;
export const RESULT_GROUP_MIN_LOW = 2;
export const RESULT_GROUP_MIN_HIGH = 20;
/** The re-check list pages by this many rows. */
export const RECHECK_PAGE = 30;
/** The preview lists at most this many students to pick from (the first by roll number, then a search). */
export const RESULT_PREVIEW_STUDENTS = 30;
/** One acknowledgement reminder per family per day (P11). */
export const RESULT_REMINDERS_PER_DAY = 1;

/* ---------- "What parents see" (3.1; edited in c3, read by every result) ---------- */

export interface ResultSettingsValues {
  /** US-38-05, FR-38-06. */
  show: ResultShow;
  /** Class average per subject. Hidden below `groupMin` students (P15). */
  classAverage: boolean;
  highestMarks: boolean;
  /** BR-38-02: off by default; the Principal alone switches it on and the change is logged (P16). */
  rank: boolean;
  /** 15c-4 (P25): reserved here so the settings shape never changes. No screen uses it in 15c-1. */
  answerSheets: boolean;
  /** US-38-01: the exam cell needs the Principal's approval to publish. */
  approvalRequired: boolean;
  /** 0 to 30 days; 0 switches re-check off (P13). */
  recheckWindowDays: number;
  /** 1 to 10 working days before an open re-check is overdue (P13). */
  recheckReplyDays: number;
  /** The lowest class whose students see their own result in the Student app (US-40-10; the date sheet has its own setting in 15a). */
  studentFromClass: ClassKey;
  /** 1 to 10 days after publishing before "Remind" works (US-38-11). */
  ackReminderAfterDays: number;
  /** D30: average and highest are hidden when the compared group is smaller than this. */
  groupMin: number;
  /** Q40: a Trustee may open single students (default no: class summary only). */
  trusteeSeesStudents: boolean;
}

export const RESULT_SETTINGS_DEFAULTS: ResultSettingsValues = {
  show: 'marks_and_grades',
  classAverage: true,
  highestMarks: false,
  rank: false,
  answerSheets: false,
  approvalRequired: true,
  recheckWindowDays: 3,
  recheckReplyDays: 3,
  studentFromClass: '6',
  ackReminderAfterDays: 2,
  groupMin: 5,
  trusteeSeesStudents: false,
};

/** The field names of the settings in the order of the form (c3), used by the `changed` list of a save. */
export const RESULT_SETTINGS_FIELDS = [
  'show',
  'classAverage',
  'highestMarks',
  'rank',
  'answerSheets',
  'approvalRequired',
  'recheckWindowDays',
  'recheckReplyDays',
  'studentFromClass',
  'ackReminderAfterDays',
  'groupMin',
  'trusteeSeesStudents',
] as const satisfies readonly (keyof ResultSettingsValues)[];

/** The note under the rank switch (P16). */
export const RESULT_RANK_NOTE = 'Rank is off by default: CBSE stopped publishing merit lists in 2023.';

/** Exam types whose results are published (P1): an Internal assessment feeds the term formula only. */
export const RESULT_PUBLISHED_TYPES: readonly ExamType[] = ['periodic_test', 'term_exam', 'other'];

/* ---------- error codes (the mock and the pages say the same sentence) ---------- */

/**
 * Every code of the 15c-1 endpoints with its HTTP status. The message is the default sentence; a handler may add `fields` and `details`.
 * `NOT_YOUR_CHILD` is a 404 that is also written to the access log; it never says whether the other child exists.
 */
export const RESULTS_ERRORS = {
  NOT_ALLOWED: { status: 403, message: 'You cannot do this.' },
  OUT_OF_SCOPE: { status: 403, message: 'This class is outside your section.' },
  NOT_ALLOTTED: { status: 403, message: 'This is not your class or subject.' },
  READ_ONLY: { status: 403, message: 'You can read this page but not change it.' },
  CLASS_NOT_ALLOWED: { status: 403, message: 'Your school shows results to students from a higher class.' },
  NOT_FOUND: { status: 404, message: 'We could not find that.' },
  NOT_YOUR_CHILD: { status: 404, message: 'We could not find that.' },
  VALIDATION_ERROR: { status: 400, message: 'Check the highlighted fields.' },
  YEAR_CLOSED: { status: 409, message: 'This school year is closed. Results are read-only.' },
  SETUP_NOT_READY: { status: 409, message: 'The exam needs a Ready grading scale and term formula before results can be published.' },
  NOT_LOCKED: { status: 409, message: 'Lock it in Marks entry to publish its results.' },
  CHANGE_PENDING: { status: 409, message: 'A marks change is waiting for this class.' },
  ALREADY_PUBLISHED: { status: 409, message: 'This result is already published.' },
  ALREADY_AWAITING: { status: 409, message: 'This result is already waiting for the Principal.' },
  ALREADY_SCHEDULED: { status: 409, message: 'This result is already scheduled. The Principal can publish it now or change the time.' },
  NOT_AWAITING: { status: 409, message: 'This request is no longer waiting.' },
  NOT_PUBLISHED: { status: 409, message: 'This result is not published.' },
  NOT_SCHEDULED: { status: 409, message: 'This result is not scheduled.' },
  NOTHING_TO_PUBLISH: { status: 409, message: 'No class can be published now.' },
  TIME_IN_PAST: { status: 400, message: 'Choose a time that has not passed.' },
  REASON_REQUIRED: { status: 400, message: 'Say why.' },
  REMARK_LENGTH: { status: 400, message: 'A remark is 1 to 200 characters.' },
  PUBLISHED: { status: 409, message: 'This result is published. Only the Principal can correct a remark, with a reason.' },
  NO_REMARKS_YET: { status: 409, message: 'Remarks are written after the marks are locked.' },
  REMINDER_TOO_EARLY: { status: 409, message: 'Reminders start some days after the result is published.' },
  REMINDER_LIMIT: { status: 409, message: 'A reminder already went to these families today.' },
  NOTHING_TO_REMIND: { status: 409, message: 'Every family has seen and acknowledged this result, or been informed.' },
  INFORMED_DATE: { status: 400, message: 'Choose a date from the day the result was published up to today.' },
  WINDOW_CLOSED: { status: 409, message: 'The re-check window has closed.' },
  RECHECK_OFF: { status: 409, message: 'Re-check requests are not accepted by this school.' },
  RECHECK_OPEN: { status: 409, message: 'A re-check for this subject is already open.' },
  NOT_IN_RESULT: { status: 409, message: 'This subject is not in the published result.' },
  ALREADY_ANSWERED: { status: 409, message: 'This re-check is already answered.' },
  REPLY_REQUIRED: { status: 400, message: 'Write the reply (1 to 500 characters).' },
  ALREADY_LIMITED: { status: 409, message: 'This guardian already has no access to results.' },
  NOT_LIMITED: { status: 409, message: 'This guardian has access to results.' },
  REQUEST_PENDING: { status: 409, message: 'A request for this guardian is already waiting for the Principal.' },
} as const;
export type ResultsErrorCode = keyof typeof RESULTS_ERRORS;

/* ---------- fixed sentences ---------- */

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

/**
 * The sentences of 15c-1. A message to a family never contains marks, a grade, a percent or a rank (BR-38-03, BR-40-01): the `notify*` family texts take only
 * names (the child's first name, the exam, the subject). The backend test "no marks in any message" scans the outbox for digits followed by a percent sign
 * and for the grade labels of the scheme.
 */
export const RESULTS_TEXTS = {
  denied: 'You cannot see this page.',
  trusteeRead: 'Trustees can read the class summary but not change it.',
  officeRead: 'Office staff can read the class summary but not change it.',
  principalOnlySettings: 'Only the Principal changes what parents see.',
  principalOnlyRank: 'Only the Principal switches rank on.',
  principalOnlyPublish: 'Only the Principal publishes. Send it for approval.',
  principalOnlyWithdraw: 'Only the Principal withdraws a published result.',
  principalOnlySchedule: 'Only the Principal chooses a time to publish.',
  principalNoSend: 'You can publish this yourself.',
  principalOnlyDecide: 'Only the Principal decides a publish request.',
  /** c1 banners and row reasons (P1, P3). */
  noExamLocked: 'No exam is locked yet.',
  notLocked: 'Lock it in Marks entry to publish its results.',
  internalNotPublished: 'An Internal assessment is not published as a result. It counts in the term result.',
  changePending: (nos: string): string => `A marks change is waiting (${nos}). Decide it first.`,
  held: 'Held: a marks change is waiting',
  scheduledFor: (when: string): string => `Scheduled for ${when}`,
  partly: (done: number, of: number): string => `Partly published, ${done} of ${of}`,
  examPartly: (done: number, of: number): string => `Partly published, ${done} of ${of}`,
  yearClosed: 'This school year is closed. Results are read-only.',
  setupNotReady: 'The exam needs a Ready grading scale and term formula first.',
  noStudents: 'No students in this division.',
  /** Send, publish, schedule, withdraw (P2, P4, P17). */
  sentToPrincipal: (no: string): string => `Sent to the Principal (${no}).`,
  publishedOne: (label: string): string => `${label} published. Every parent gets the result within a minute.`,
  publishedAll: (n: number): string => `${n} ${plural(n, 'class', 'classes')} published. Every parent gets the result within a minute.`,
  publishedLater: (when: string): string => `Scheduled for ${when}. Families see nothing before then.`,
  scheduleChanged: (when: string): string => `The result is now scheduled for ${when}.`,
  scheduleCancelled: 'The schedule is cancelled. The result is not published.',
  skippedLine: (label: string, why: string): string => `${label}: ${why}`,
  rejected: (note: string): string => `Rejected: ${note}`,
  rejectNoteNeeded: 'Write why (3 to 200 characters).',
  withdrawn: (label: string): string => `${label} is withdrawn. Families no longer see it.`,
  withdrawReasonNeeded: 'Say why you are withdrawing it (5 to 200 characters).',
  republishNote: 'Publishing again tells the families and asks them to acknowledge again.',
  /** The family screens (P6, P10, P13, P17). */
  withdrawnFamily: 'This result has been withdrawn by the school and will be shared again.',
  correctedOn: (date: string): string => `Corrected on ${date}`,
  absent: 'Absent',
  medicalLeave: 'Medical leave',
  exempt: 'Exempt',
  noRank: 'Rank is not shown.',
  acknowledgedBy: (name: string, date: string): string => `Acknowledged by ${name} on ${date}`,
  acknowledgeHint: 'The class teacher can see that you have seen the result.',
  studentCannotAcknowledge: 'Your parents acknowledge the result.',
  acknowledged: 'Thank you. The class teacher can see that you have seen the result.',
  alreadyAcknowledged: (name: string, date: string): string => `${name} acknowledged this result on ${date}.`,
  newResult: 'New',
  recheckLine: (days: number): string => `The parent can acknowledge the result and ask for a re-check within ${days} ${plural(days, 'day', 'days')}.`,
  recheckUntil: (date: string): string => `You can ask for a re-check until ${date}.`,
  recheckClosed: (date: string): string => `The re-check window closed on ${date}.`,
  recheckOff: 'This school does not take re-check requests.',
  recheckWhat: 'A re-check looks again at the adding up and the entry of marks. Answers are not marked again.',
  recheckReasonHint: 'Write what should be checked.',
  recheckSent: 'Re-check asked. The subject teacher will reply.',
  recheckOpenLine: 'Re-check asked. Waiting for the subject teacher.',
  recheckAnswered: (name: string, date: string): string => `Answered by ${name} on ${date}.`,
  noResults: 'No result has been shared yet.',
  noResultsChild: (name: string): string => `No result has been shared for ${name} yet.`,
  limited: 'Results for this child are not available in this account. Please contact the school office.',
  studentNotYet: 'Results are shown to students from a higher class. Your parents can see your results.',
  progressTitle: 'Progress this year',
  trendOne: 'First published exam of the year.',
  /** The tracker (P11). */
  trackerEmpty: 'Nothing is published for this division yet.',
  trackerNotPublished: 'This result is not published, so there is nothing to track yet.',
  remindSent: (n: number): string => `Reminder sent to ${n} ${plural(n, 'family', 'families')}.`,
  remindTooEarly: (days: number): string => `Reminders start ${days} ${plural(days, 'day', 'days')} after the result is published.`,
  remindNothing: 'Every family has acknowledged, or been informed.',
  remindToday: 'A reminder already went to these families today.',
  informedSaved: (name: string, how: string): string => `${name} is marked: ${how}.`,
  movedNote: (from: string): string => `Moved here from ${from}.`,
  /** Subject remarks (P8, P18). */
  remarkHint: 'A remark is optional. It shows under the subject on the result.',
  remarksSaved: (n: number): string => `${n} ${plural(n, 'remark', 'remarks')} saved.`,
  remarksNothing: 'Nothing changed.',
  remarksPublished: 'This result is published. Only the Principal can correct a remark, with a reason.',
  remarksNotLocked: 'Remarks are written after the marks are locked.',
  remarkCorrected: 'Corrected',
  /** Re-check desk (P13). */
  recheckRaised: (student: string, subject: string, exam: string): string => `Re-check asked: ${student}, ${subject}, ${exam}.`,
  recheckAnsweredNote: (reply: string): string => `Re-check answered: ${reply}.`,
  recheckAnsweredWhatsApp: (subject: string): string => `Your re-check request for ${subject} is answered. Open the app to read the reply.`,
  recheckOverdue: (n: number, days: number): string => `${n} re-check ${plural(n, 'request is', 'requests are')} open for more than ${days} working ${plural(days, 'day', 'days')}.`,
  recheckReassigned: (name: string): string => `The re-check now goes to ${name}.`,
  recheckReplySaved: 'Reply sent to the parent.',
  recheckChangeHint: 'If a mark is wrong, ask for a marks change. The result changes only after the Principal approves it.',
  /** Guardian limit (P12). */
  limitEffect: 'This guardian will not see any result, report card or result message of this child. The other guardian is not told.',
  restoreEffect: 'This guardian will see results of this child again.',
  limitProposed: (no: string): string => `Sent to the Principal (${no}).`,
  limitLastReceiver: (student: string): string => `No guardian can receive results for ${student}.`,
  limitSelf: 'You raised this request. Someone else must approve it.',
  /** Settings (3.1). */
  settingsSaved: 'What parents see is saved. It applies to results opened from now on.',
  settingsNothing: 'Nothing changed.',
  /** Notifications (section 7): never a mark, a grade, a percent or a rank. */
  notifyPublished: (exam: string, child: string): string => `Result published: ${exam} result for ${child} is out. Open Exams to see it.`,
  notifyPublishedSms: (school: string, exam: string, child: string): string => `${school}: ${exam} result for ${child} is published. Please see it in the school app.`,
  notifyRepublished: (exam: string, child: string): string => `The corrected ${exam} result for ${child} is out. Please open Exams and acknowledge it again.`,
  notifyPublishRaised: (exam: string, classLabel: string, n: number): string => `Publish ${exam} results, ${classLabel}. ${n} ${plural(n, 'student', 'students')}.`,
  notifyPublishRejected: (classLabel: string, note: string): string => `Publish request for ${classLabel} was rejected: ${note}.`,
  notifyPublishHeld: (exam: string, classLabel: string): string => `The ${exam} result for ${classLabel} is on hold: a marks change is waiting.`,
  notifyReminder: (child: string, exam: string): string => `Please see and acknowledge ${child}'s ${exam} result in the app.`,
  notifyCorrected: (child: string, exam: string): string => `${child}'s ${exam} result has been corrected. Please open Exams.`,
  notifyUpdated: (child: string, exam: string): string => `${child}'s ${exam} result was updated.`,
  notifyWithdrawn: (exam: string, classLabel: string): string => `The ${exam} result for ${classLabel} has been withdrawn and will be shared again soon.`,
  notifyLimitProposed: (student: string): string => `${student}: results access for one guardian is proposed.`,
  notifyLimitDecided: (student: string): string => `${student}: results access for one guardian is decided.`,
  /** Approvals card titles. */
  publishTitle: (exam: string, classLabel: string): string => `Publish ${exam} results, ${classLabel}`,
  limitTitle: (student: string, restore: boolean): string => `${restore ? 'Restore' : 'Limit'} results access, ${student}`,
} as const;

/* ---------- pure rules (Flow 15c-1 backend, brief section 22.6): the parent page, the preview and the mock server run the same functions ---------- */

const round2 = (n: number): number => roundHalfUp(n, 2);

export interface ResultPaperInput {
  subjectId: string;
  /** The entered cells of the paper (all its parts), with the maximum of each. */
  cells: readonly { value: MarkValue; max: number }[];
  /** Grace marks given on this paper (15b-2); zero when none. Added to the total, never shown as a number. */
  grace: number;
}

export interface ResultSubjectFigures {
  subjectId: string;
  /** Paper total (components plus grace), two decimals; null when nothing counts (every cell ML or EX, or blank). */
  total: number | null;
  /** The maximum that remains after ML and EX cells are left out; 0 for a paper that is left out. */
  max: number;
  percent: number | null;
  /** Grade label of the scale for the whole percent; null for a code paper, a gap or a scale with no ranges. */
  grade: string | null;
  /** AB, ML or EX when every cell of the paper is that one code (P7). */
  code: MarkCode | null;
  belowPass: boolean;
  /** The paper is left out of the overall total and maximum (every cell ML or EX, or nothing entered). */
  leftOut: boolean;
}

export interface ResultFigures {
  subjects: ResultSubjectFigures[];
  /** Sum of the counted paper totals over the sum of their maxima, two decimals, half up. AB is zero, ML and EX are left out (P7). */
  overallPercent: number | null;
  overallGrade: string | null;
  /** Papers below the pass mark of the scale (an absent paper is one). */
  belowPass: number;
}

/** The code a whole paper carries: every cell is the same code. */
function wholeCode(cells: readonly { value: MarkValue }[]): MarkCode | null {
  const first = cells[0]?.value;
  if (first !== 'AB' && first !== 'ML' && first !== 'EX') return null;
  return cells.every((c) => c.value === first) ? first : null;
}

/** RS7: the figures of one student from the papers of one exam and the grading scale of the exam's group. */
export function resultOf(papers: readonly ResultPaperInput[], scale: { bands: readonly BandLike[]; passMark: number | null }): ResultFigures {
  const bands = scale.bands;
  const subjects = papers.map<ResultSubjectFigures>((p) => {
    const t = computePaperTotal(p.cells, p.grace);
    const code = wholeCode(p.cells);
    const leftOut = t.leftOut || t.marks === null;
    if (leftOut) return { subjectId: p.subjectId, total: null, max: 0, percent: null, grade: null, code, belowPass: false, leftOut: true };
    const grade = code === 'AB' ? null : (gradeFor(bands, t.percent === null ? null : roundHalfUp(t.percent, 0))?.label ?? null);
    return { subjectId: p.subjectId, total: t.marks, max: t.max, percent: t.percent, grade, code, belowPass: isBelowPass(scale, t.percent), leftOut: false };
  });
  const counted = subjects.filter((s) => !s.leftOut && s.total !== null);
  const sum = counted.reduce((n, s) => n + (s.total as number), 0);
  const max = counted.reduce((n, s) => n + s.max, 0);
  const overallPercent = max > 0 ? round2((sum / max) * 100) : null;
  const overallGrade = overallPercent === null ? null : (gradeFor(bands, roundHalfUp(overallPercent, 0))?.label ?? null);
  return { subjects, overallPercent, overallGrade, belowPass: subjects.filter((s) => s.belowPass).length };
}

/** The same keys as `ResultColumnsDto` (kept here so this file does not import the DTO value). */
export interface ResultColumnsLike {
  marks: boolean;
  percent: boolean;
  grade: boolean;
  remark: boolean;
  classAverage: boolean;
  highest: boolean;
  rank: boolean;
}

/**
 * RS7, D30: which columns of a result the school's settings switch on. `groupOk` is the privacy floor of the compared group (P15). Class average and
 * highest are marks of other children, so they are not shown with Grades only.
 */
export function viewColumns(settings: ResultSettingsValues, groupOk: boolean): ResultColumnsLike {
  const marks = settings.show !== 'grades_only';
  return {
    marks,
    percent: marks,
    grade: settings.show !== 'marks_only',
    remark: true,
    classAverage: marks && settings.classAverage && groupOk,
    highest: marks && settings.highestMarks && groupOk,
    rank: settings.rank,
  };
}

/** RS8: class average and highest of one subject over the whole class, never below the privacy floor, never with names. */
export function classFigures(totals: readonly number[], groupMin: number): { average: number | null; highest: number | null } {
  if (totals.length === 0 || totals.length < groupMin) return { average: null, highest: null };
  return { average: round2(totals.reduce((s, n) => s + n, 0) / totals.length), highest: Math.max(...totals) };
}

/** RS9: competition rank over the overall percent (equal percents share a rank: 1, 1, 3). `of` is the number of ranked students. */
export function rankOf(percents: ReadonlyMap<string, number>, studentId: string): { rank: number; of: number } | null {
  const mine = percents.get(studentId);
  if (mine === undefined) return null;
  let better = 0;
  for (const p of percents.values()) if (p > mine) better += 1;
  return { rank: better + 1, of: percents.size };
}

/** "up", "down" or "same" for the last point against the one before; null when either is missing. */
export function trendArrow(a: number | null, b: number | null): 'up' | 'down' | 'same' | null {
  if (a === null || b === null) return null;
  return b > a ? 'up' : b < a ? 'down' : 'same';
}

/** RS10: "Periodic Test 1" gives "PT1", "Half-yearly" gives "HY"; one word keeps its name. */
export function shortExamName(name: string): string {
  const words = name.split(/[\s-]+/).filter(Boolean);
  if (words.length <= 1) return name.trim();
  return words.map((w) => (/^\d+$/.test(w) ? w : w.charAt(0).toUpperCase())).join('');
}

export interface TrendInputPoint {
  examId: string;
  name: string;
  publishedAt: number;
  subjects: Readonly<Record<string, number | null>>;
  overall: number | null;
}

/** RS10: published exams in date order; per subject the value at each exam (null when none) and the arrow of the last two values. */
export function trendOf(points: readonly TrendInputPoint[]): {
  exams: { examId: string; name: string; shortName: string; publishedAt: number }[];
  subjects: { subjectId: string; values: (number | null)[]; arrow: 'up' | 'down' | 'same' | null }[];
  overall: (number | null)[];
} {
  const sorted = [...points].sort((a, b) => a.publishedAt - b.publishedAt || a.name.localeCompare(b.name));
  const ids: string[] = [];
  for (const p of sorted) for (const id of Object.keys(p.subjects)) if (!ids.includes(id)) ids.push(id);
  const subjects = ids
    .map((subjectId) => {
      const values = sorted.map((p) => p.subjects[subjectId] ?? null);
      const have = values.filter((v): v is number => v !== null);
      const arrow = have.length >= 2 ? trendArrow(have[have.length - 2] ?? null, have[have.length - 1] ?? null) : null;
      return { subjectId, values, arrow };
    })
    .filter((s) => s.values.some((v) => v !== null));
  return {
    exams: sorted.map((p) => ({ examId: p.examId, name: p.name, shortName: shortExamName(p.name), publishedAt: p.publishedAt })),
    subjects,
    overall: sorted.map((p) => p.overall),
  };
}

/** The line a list shows for a result: "82.4%, grade A2", "A2" or "82.4%"; null when nothing can be shown (a withdrawn result, or only codes). */
export function headlineOf(percent: number | null, grade: string | null, show: ResultShow): string | null {
  const pct = percent === null ? null : `${markText(percent)}%`;
  if (show === 'grades_only') return grade;
  if (show === 'marks_only') return pct;
  if (pct && grade) return `${pct}, grade ${grade}`;
  return pct ?? grade;
}

const addDaysIso = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** P13: the re-check window is the publication date plus `days`, the last day included; 0 days means re-check is off. */
export function recheckWindow(publishedOn: string, days: number, today: string): { state: 'off' | 'open' | 'closed'; lastDay: string | null } {
  if (days <= 0) return { state: 'off', lastDay: null };
  const lastDay = addDaysIso(publishedOn, days);
  return { state: today <= lastDay ? 'open' : 'closed', lastDay };
}

/** RS15: the day a request raised on `raisedOn` becomes overdue: the `replyDays`-th working day after it. A request is overdue after that day. */
export function recheckDueOn(raisedOn: string, replyDays: number, isWorkingDay: (d: string) => boolean): string {
  let d = raisedOn;
  let left = Math.max(1, replyDays);
  for (let i = 0; i < 400 && left > 0; i += 1) {
    d = addDaysIso(d, 1);
    if (isWorkingDay(d)) left -= 1;
  }
  return d;
}

export interface PublishCheckInput {
  type: ExamType;
  yearClosed: boolean;
  setupReady: boolean;
  /** The class of the division is locked (15b). */
  locked: boolean;
  /** Numbers of the pending marks change requests of the division ("REQ-0245"). */
  pendingChangeNos: readonly string[];
  status: ResultStatus;
  /** Active students of the division at the exam. */
  students: number;
  /** A send for approval, not a publish: a Scheduled row cannot be sent. */
  forSend?: boolean;
}

/** RS2 in one place: why a division cannot be published (or sent) now, most important first. Empty when it can. */
export function publishProblems(i: PublishCheckInput): { code: ResultsErrorCode; text: string }[] {
  const out: { code: ResultsErrorCode; text: string }[] = [];
  if (!RESULT_PUBLISHED_TYPES.includes(i.type)) out.push({ code: 'NOT_FOUND', text: RESULTS_TEXTS.internalNotPublished });
  if (i.yearClosed) out.push({ code: 'YEAR_CLOSED', text: RESULTS_TEXTS.yearClosed });
  if (i.status === 'published') out.push({ code: 'ALREADY_PUBLISHED', text: RESULTS_ERRORS.ALREADY_PUBLISHED.message });
  if (i.status === 'awaiting') out.push({ code: 'ALREADY_AWAITING', text: RESULTS_ERRORS.ALREADY_AWAITING.message });
  if (i.status === 'scheduled' && i.forSend) out.push({ code: 'ALREADY_SCHEDULED', text: RESULTS_ERRORS.ALREADY_SCHEDULED.message });
  if (!i.locked) out.push({ code: 'NOT_LOCKED', text: RESULTS_TEXTS.notLocked });
  else if (!i.setupReady) out.push({ code: 'SETUP_NOT_READY', text: RESULTS_TEXTS.setupNotReady });
  if (i.pendingChangeNos.length > 0) out.push({ code: 'CHANGE_PENDING', text: RESULTS_TEXTS.changePending(i.pendingChangeNos.join(', ')) });
  if (i.students === 0) out.push({ code: 'NOTHING_TO_PUBLISH', text: RESULTS_TEXTS.noStudents });
  return out;
}

const isBool = (v: unknown): boolean => typeof v === 'boolean';
const isInt = (v: unknown, lo: number, hi: number): boolean => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** RS24: the problems of a settings save, keyed by field. */
export function resultSettingsProblems(v: Partial<ResultSettingsValues>, classKeys: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  if (v.show !== undefined && !(RESULT_SHOW_MODES as readonly string[]).includes(v.show)) out.show = 'Choose what parents see.';
  for (const k of ['classAverage', 'highestMarks', 'rank', 'answerSheets', 'approvalRequired', 'trusteeSeesStudents'] as const) {
    if (v[k] !== undefined && !isBool(v[k])) out[k] = 'Choose on or off.';
  }
  if (v.recheckWindowDays !== undefined && !isInt(v.recheckWindowDays, RECHECK_WINDOW_MIN, RECHECK_WINDOW_MAX)) out.recheckWindowDays = `Enter ${RECHECK_WINDOW_MIN} to ${RECHECK_WINDOW_MAX} days.`;
  if (v.recheckReplyDays !== undefined && !isInt(v.recheckReplyDays, RECHECK_REPLY_DAYS_MIN, RECHECK_REPLY_DAYS_MAX)) out.recheckReplyDays = `Enter ${RECHECK_REPLY_DAYS_MIN} to ${RECHECK_REPLY_DAYS_MAX} working days.`;
  if (v.ackReminderAfterDays !== undefined && !isInt(v.ackReminderAfterDays, ACK_REMIND_DAYS_MIN, ACK_REMIND_DAYS_MAX)) out.ackReminderAfterDays = `Enter ${ACK_REMIND_DAYS_MIN} to ${ACK_REMIND_DAYS_MAX} days.`;
  if (v.groupMin !== undefined && !isInt(v.groupMin, RESULT_GROUP_MIN_LOW, RESULT_GROUP_MIN_HIGH)) out.groupMin = `Enter ${RESULT_GROUP_MIN_LOW} to ${RESULT_GROUP_MIN_HIGH} students.`;
  if (v.studentFromClass !== undefined && !classKeys.includes(v.studentFromClass)) out.studentFromClass = 'Choose a class.';
  return out;
}

/** The plain-language preview of the settings, one line per topic (c3). */
export function resultSettingsPreview(v: ResultSettingsValues): string[] {
  const lines: string[] = [];
  lines.push(`Parents see ${RESULT_SHOW_LABELS[v.show].toLowerCase()}.`);
  lines.push(v.classAverage && v.show !== 'grades_only' ? `Class average is shown when a class has at least ${v.groupMin} students.` : 'Class average is not shown.');
  lines.push(v.highestMarks && v.show !== 'grades_only' ? `Highest marks are shown when a class has at least ${v.groupMin} students.` : 'Highest marks are not shown.');
  lines.push(v.rank ? "Rank is shown to the child's own guardians and the child only." : 'Rank is not shown.');
  if (v.rank) lines.push(RESULT_RANK_NOTE);
  lines.push(v.approvalRequired ? 'The Principal approves every publish.' : 'The exam cell publishes directly.');
  lines.push(
    v.recheckWindowDays === 0
      ? 'Re-check is switched off.'
      : `Parents can ask for a re-check within ${v.recheckWindowDays} ${v.recheckWindowDays === 1 ? 'day' : 'days'}. The subject teacher replies within ${v.recheckReplyDays} working ${v.recheckReplyDays === 1 ? 'day' : 'days'}.`,
  );
  lines.push(`Students see their own result from ${CLASS_LABELS[v.studentFromClass]}.`);
  lines.push(`Reminders to parents start ${v.ackReminderAfterDays} ${v.ackReminderAfterDays === 1 ? 'day' : 'days'} after publishing.`);
  return lines;
}

/** The epoch milliseconds of a school-time moment (IST), or null for a bad date or time. */
export function scheduleMoment(at: ResultScheduleDto): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(at.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(at.time)) return null;
  const t = Date.parse(`${at.date}T${at.time}:00Z`);
  return Number.isFinite(t) ? t - IST_MS : null;
}

/** P4: the problem with a chosen time (`at` field), or null when it is in the future. */
export function scheduleProblem(at: ResultScheduleDto, now: number): string | null {
  const t = scheduleMoment(at);
  if (t === null) return 'Choose a date and a time.';
  return t <= now ? RESULTS_ERRORS.TIME_IN_PAST.message : null;
}

const CSV_HEADERS: Record<Exclude<ResultsExportKind, 'class_sheet'>, string[]> = {
  summary: ['Class', 'Division', 'Students', 'Status', 'Average percent', 'Below pass', 'Seen by parents percent', 'Acknowledged'],
  tracker: ['Roll number', 'Student', 'State', 'First seen on', 'Acknowledged by', 'Acknowledged on', 'Method', 'Informed on', 'Informed by'],
  rechecks: ['Request', 'Exam', 'Class', 'Student', 'Subject', 'Raised by', 'Raised on', 'Reason', 'Status', 'Reply', 'Answered by', 'Answered on', 'Days to reply', 'Marks change'],
  corrections: ['Date', 'Kind', 'Student', 'Subject', 'Old', 'New', 'Reason', 'Request', 'By'],
};

/** One CSV text (with a byte order mark so Excel reads it): the header of the kind, then the rows. `subjects` names the subject columns of a class sheet. */
export function resultsCsv(kind: ResultsExportKind, rows: readonly (readonly (string | number | null)[])[], subjects: readonly string[] = []): string {
  const header = kind === 'class_sheet' ? ['Roll number', 'Student', ...subjects, 'Overall percent', 'Overall grade', 'Below pass'] : CSV_HEADERS[kind];
  return `\uFEFF${[header, ...rows].map((r) => r.map((c) => csvCell(c === null ? '' : String(c))).join(',')).join('\n')}`;
}

/** RS27: does a message show marks, a grade, a percent or a rank? No message to a family may (BR-38-03). Names, exams and subjects are fine. */
export function mentionsMarks(text: string): boolean {
  return (
    /\d+(\.\d+)?\s*%/.test(text) ||
    /\b\d+(\.\d+)?\s*(marks?|out of)\b/i.test(text) ||
    /\bmarks?\s*[:=-]?\s*\d/i.test(text) ||
    /\bgrade\s+[A-E][1-9]?\b/i.test(text) ||
    /\b[A-E][1-9]\b/.test(text) ||
    /\brank\s*(is|:|-)?\s*\d/i.test(text) ||
    /\b\d+(st|nd|rd|th)\s+rank\b/i.test(text)
  );
}
