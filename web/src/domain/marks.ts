/**
 * Flow 15b-1: marks entry. Constants, types, labels, limits, the defaults of the marks settings and the fixed sentences that the screens and the mock
 * server share. Nothing here computes. The pure rules (typed value check and rounding, paper total with the codes, footer, Check flags, pass mark in marks,
 * import row matching, CSV) are added next to these by the backend of this part in this file, with the signatures written in section "Part 15b-1 contract"
 * (MC27) of the brief, so the grid and the server use the same functions.
 * Brief: docs/flows/15-exams-marks-results/0-requirements-15b-marks.md (3.1 to 3.10, 4 M1 to M17 and M31 to M37, 11 screens b1 to b7, b14, b15, "Part 15b-1 contract").
 * Exam types, statuses, components and the three marks codes come from `./exams` (15a-1) and are not defined again here.
 */
import { chatCsv } from './chat';
import { EXAM_TYPES, EXAM_TYPE_LABELS, MARK_CODES, type ComponentEnteredBy, type ExamType, type MarkCode } from './exams';

export { MARK_CODES };
export type { MarkCode };

/* ---------- values and sheets ---------- */

/** A cell: a number (two decimals at most), a code, or empty (`null`). AB counts zero in totals; ML and EX are left out of the total and the maximum (M9, D17). */
export type MarkValue = number | MarkCode | null;

/** What the code does to a paper total, as a short line under the code helper in the grid (M9). */
export const MARK_CODE_EFFECTS: Record<MarkCode, string> = {
  AB: 'Absent. Counts as zero.',
  ML: 'Medical leave. Left out of the total and the maximum.',
  EX: 'Exempt. Left out of the total and the maximum.',
};

/** A sheet is one exam, one division, one subject and one part of the allocation (D15). The part is the one the components are entered by (15a `ComponentEnteredBy`). */
export type MarkSheetPart = ComponentEnteredBy;
export const MARK_SHEET_PART_LABELS: Record<MarkSheetPart, string> = { whole: 'Whole subject', theory: 'Theory', practical: 'Practical' };

/**
 * `not_started` and `draft` and `submitted` are worked out from the values and the submit flag (M7); `locked` is shown from the class lock of the exam (15b-2,
 * M18) and never appears in 15b-1 answers. A sheet that still has an empty cell can only be `not_started` (no value at all) or `draft`.
 */
export const MARK_SHEET_STATUSES = ['not_started', 'draft', 'submitted', 'locked'] as const;
export type MarkSheetStatus = (typeof MARK_SHEET_STATUSES)[number];
export const MARK_SHEET_STATUS_LABELS: Record<MarkSheetStatus, string> = { not_started: 'Not started', draft: 'Draft', submitted: 'Submitted', locked: 'Locked' };

/** Where marks entry stands for a class of an exam, and for the exam as a whole (`partly_open` = some classes open, some not). `locked` comes with 15b-2. */
export const MARKS_ENTRY_STATES = ['not_open', 'partly_open', 'open', 'locked'] as const;
export type MarksEntryState = (typeof MARKS_ENTRY_STATES)[number];
export const MARKS_ENTRY_STATE_LABELS: Record<MarksEntryState, string> = { not_open: 'Not open', partly_open: 'Open for some classes', open: 'Marks entry open', locked: 'Locked' };
/** The state of one class: never `partly_open`. */
export type MarksClassState = Exclude<MarksEntryState, 'partly_open'>;

/** Why a sheet carries the Check flag (M11). A flag is information; it never blocks a submit or a lock. */
export const MARKS_FLAG_REASONS = ['many_below_pass', 'all_same', 'low_average', 'above_max'] as const;
export type MarksFlagReason = (typeof MARKS_FLAG_REASONS)[number];

/** The kinds of line in a sheet's history (3.9). The 15b-2 kinds are listed now so the list never changes shape. */
export const MARK_HISTORY_ACTIONS = [
  'saved_draft',
  'submitted',
  'edited_after_submit',
  'sent_back',
  'entered_on_behalf',
  'imported',
  'owner_changed',
  'locked',
  'unlocked',
  'change_requested',
  'change_approved',
  'change_rejected',
  'change_withdrawn',
  'grace_given',
  'grace_removed',
  'reopened_by_setup',
] as const;
export type MarkHistoryAction = (typeof MARK_HISTORY_ACTIONS)[number];
export const MARK_HISTORY_ACTION_LABELS: Record<MarkHistoryAction, string> = {
  saved_draft: 'Saved draft',
  submitted: 'Submitted',
  edited_after_submit: 'Edited after submit',
  sent_back: 'Sent back',
  entered_on_behalf: 'Entered on behalf',
  imported: 'Imported',
  owner_changed: 'Teacher changed',
  locked: 'Locked',
  unlocked: 'Unlocked',
  change_requested: 'Change requested',
  change_approved: 'Change approved',
  change_rejected: 'Change rejected',
  change_withdrawn: 'Change withdrawn',
  grace_given: 'Grace given',
  grace_removed: 'Grace removed',
  reopened_by_setup: 'Reopened by a setup change',
};

/** Reminder kinds written to the reminder log (3.10). The key (sheet, kind, person, day) stops a second one the same day (M16). */
export const MARK_REMINDER_KINDS = ['daily', 'deadline_tomorrow', 'pending_list'] as const;
export type MarkReminderKind = (typeof MARK_REMINDER_KINDS)[number];

/** How an import found each student: by admission number, or by roll number when the file has no admission number column (edge case of section 9). */
export type MarkImportMatch = 'admission_no' | 'roll';

/** The reports the export endpoint writes. 15b-1: progress, pending, sheet, student_wise. 15b-2: the marks register of a division, the moderation list and grace record, the marks change log. */
export const MARKS_EXPORT_KINDS = ['progress', 'pending', 'sheet', 'student_wise', 'register', 'moderation', 'changes'] as const;
export type MarksExportKind = (typeof MARKS_EXPORT_KINDS)[number];

/* ---------- limits ---------- */

/**
 * Longest typed value: "500.5" is 5 characters and "35.25" before rounding too, so the limit is 6 (the SRS validation list says 4 for values up to 100;
 * our maximum is 500 and half marks exist: MD13).
 */
export const MARK_VALUE_MAX_CHARS = 6;
/** The most decimals a stored number keeps. With half marks on a typed value is first rounded to the nearest half (M6). */
export const MARK_DECIMALS = 2;
export const MARK_ON_BEHALF_REASON_MIN = 5;
export const MARK_ON_BEHALF_REASON_MAX = 200;
export const MARK_SEND_BACK_NOTE_MIN = 5;
export const MARK_SEND_BACK_NOTE_MAX = 200;
export const MARK_OPEN_EARLY_REASON_MIN = 5;
export const MARK_OPEN_EARLY_REASON_MAX = 200;
/** An optional reason when the deadline is extended (3.5). */
export const MARK_DEADLINE_REASON_MAX = 200;
export const MARK_IMPORT_MAX_ROWS = 2000;
export const MARK_IMPORT_MAX_BYTES = 2 * 1024 * 1024;
/** Rejected rows listed on screen; the error file holds all of them. */
export const MARK_IMPORT_REJECTED_SHOWN = 50;
/** A history line lists at most this many changed cells; the rest is a count (M13). */
export const MARK_HISTORY_CELLS_MAX = 20;
export const MARK_HISTORY_PAGE = 30;
/** Sheet rows per page of the progress board when no class is picked (a school of 400 sheets, section 9). A picked class is never paged. */
export const MARKS_PROGRESS_PAGE = 50;
/** The pass mark in marks is the pass percent times the maximum, rounded up (27 of 80 at 33 percent, M28). */
export const MARK_PASS_ROUNDING = 'up' as const;
/** 15b-2: the reason to unlock (M20), the reason of a marks change (M24), the note of a rejection (M25, the approvals engine's own check), the optional grace and removal notes. */
export const MARK_UNLOCK_REASON_MIN = 10;
export const MARK_UNLOCK_REASON_MAX = 200;
export const MARK_CHANGE_REASON_MIN = 10;
export const MARK_CHANGE_REASON_MAX = 300;
export const MARK_REJECT_NOTE_MIN = 3;
export const MARK_REJECT_NOTE_MAX = 200;
export const MARK_GRACE_REASON_MAX = 200;
export const MARKS_GRACE_LIMIT_MIN = 0;
export const MARKS_GRACE_LIMIT_MAX = 5;
export const MARKS_GRACE_SUBJECTS_MIN = 1;
export const MARKS_GRACE_SUBJECTS_MAX = 10;
/** Named grace people (settings): a short list, so the Principal always knows who can give grace. */
export const MARKS_GRACE_STAFF_MAX = 10;
/** Grace history lines on the moderation panel. */
export const MARKS_GRACE_HISTORY_SHOWN = 100;

/** The "Check" flag settings (M11, Q32). `flagBelowPercent` is a school setting between the two bounds. */
export const MARKS_FLAG_BELOW_PERCENT_MIN = 10;
export const MARKS_FLAG_BELOW_PERCENT_MAX = 90;
/** The third trigger: the sheet average is under this percent of the maximum (the SRS example "class average 12 percent"). */
export const MARKS_FLAG_LOW_AVERAGE_PERCENT = 15;
/** An "All the same mark" flag needs at least this many students with a number, so a class of one is never flagged. */
export const MARKS_FLAG_SAME_MIN_STUDENTS = 3;

/* ---------- the marks settings (3.1; edited in 15b-2, read by 15b-1) ---------- */

export interface MarksSettingsValues {
  /** M6, Q24. Off: a decimal is refused. On: a typed value is rounded to the nearest half. */
  halfMarks: boolean;
  /** D17, Q25. The only built value: ML and EX are left out of the total and the maximum. */
  mlExHandling: 'left_out';
  /** D18, Q26. Whether the exam cell may lock one class at a time (15b-2). Locks are stored per class either way. */
  lockClassByClass: boolean;
  /** 0 to 5 marks (15b-2). */
  graceLimit: number;
  /** 1 to 10, or null for no limit (15b-2). */
  graceSubjectsMax: number | null;
  /** `principal_only`, or the Principal plus the staff in `graceStaffIds` (15b-2). */
  graceGivenBy: 'principal_only' | 'principal_and_named';
  graceStaffIds: string[];
  /** Exam types grace applies to (15b-2). */
  graceExamTypes: ExamType[];
  /** Q29. Whether a parent sees that grace was given (15c). */
  graceShownToParents: boolean;
  /** M11: a sheet is flagged Check when more than this percent of its students are below the pass mark. */
  flagBelowPercent: number;
  /** `HH:MM` on school days, the time the daily reminder is released (M16). */
  reminderTime: string;
}

export const MARKS_SETTINGS_DEFAULTS: MarksSettingsValues = {
  halfMarks: false,
  mlExHandling: 'left_out',
  lockClassByClass: true,
  graceLimit: 2,
  graceSubjectsMax: 2,
  graceGivenBy: 'principal_only',
  graceStaffIds: [],
  graceExamTypes: ['term_exam'],
  graceShownToParents: false,
  flagBelowPercent: 40,
  reminderTime: '16:00',
};

/* ---------- error codes (the mock and the pages say the same sentence) ---------- */

/** Every code of the 15b-1 endpoints with its HTTP status. The message is the default sentence; a handler may add `fields` and `details`. */
export const MARKS_ERRORS = {
  NOT_ALLOWED: { status: 403, message: 'You cannot see this page.' },
  OUT_OF_SCOPE: { status: 403, message: 'This class is outside your section.' },
  NOT_ALLOTTED: { status: 403, message: 'Only the teacher of this subject enters these marks.' },
  READ_ONLY: { status: 403, message: 'You can read this page but not change it.' },
  NOT_FOUND: { status: 404, message: 'We could not find that.' },
  VALIDATION_ERROR: { status: 400, message: 'Check the highlighted fields.' },
  INVALID_VALUE: { status: 400, message: 'Some marks are not valid.' },
  STUDENTS_WITHOUT_MARKS: { status: 400, message: 'Some students have no marks.' },
  CANNOT_CLEAR_SUBMITTED: { status: 400, message: 'A submitted sheet needs a mark in every cell. Send it back to clear a mark.' },
  ON_BEHALF_REASON_REQUIRED: { status: 400, message: 'Say why you are entering these marks (at least 5 characters).' },
  SETUP_NOT_READY: { status: 409, message: 'The exam setup is not ready for marks entry.' },
  PAPERS_NOT_OVER: { status: 409, message: 'Some classes still have a paper to come.' },
  NO_PAPERS: { status: 409, message: 'This exam has no papers to enter marks for.' },
  ALREADY_OPEN: { status: 409, message: 'Marks entry is already open for these classes.' },
  NOT_OPEN: { status: 409, message: 'Marks entry is not open for this exam yet.' },
  DEADLINE_PAST: { status: 400, message: 'Choose today or a later date.' },
  NOT_SUBMITTED: { status: 409, message: 'This sheet is not submitted, so there is nothing to send back.' },
  EXAM_LOCKED: { status: 409, message: 'This exam is locked. Marks can only change through a request the Principal approves.' },
  YEAR_CLOSED: { status: 409, message: 'This school year is closed. Marks are read-only.' },
  FILE_UNREADABLE: { status: 400, message: 'This file could not be read. Use the template.' },
  TOO_MANY_ROWS: { status: 400, message: 'This file has more than 2,000 rows. Split it and import again.' },
  CONFIRM_REQUIRED: { status: 409, message: 'This import changes marks that are already submitted. Confirm to continue.' },
  NO_STUDENTS: { status: 409, message: 'No students in this division yet.' },
  /* 15b-2 */
  SHEETS_PENDING: { status: 409, message: 'Some sheets are not submitted yet.' },
  ALREADY_LOCKED: { status: 409, message: 'These classes are already locked.' },
  NOT_LOCKED: { status: 409, message: 'This class is not locked.' },
  REASON_REQUIRED: { status: 400, message: 'Say why (10 to 200 characters).' },
  RESULT_PUBLISHED: { status: 409, message: 'A result is already published. Raise a marks change instead.' },
  REQUEST_PENDING: { status: 409, message: 'A change for this student and subject is already waiting.' },
  OVER_LIMIT: { status: 400, message: 'Grace is limited to the grace limit of the school.' },
  TOO_MANY_SUBJECTS: { status: 409, message: 'Grace is limited to a number of subjects for one student.' },
  GRACE_NOT_USED: { status: 409, message: 'Grace is not used for this kind of exam.' },
} as const;
export type MarksErrorCode = keyof typeof MARKS_ERRORS;

/* ---------- fixed sentences ---------- */

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

export const MARKS_TEXTS = {
  denied: 'You cannot see this page.',
  noTeacher: 'No teacher allocated',
  onLeave: 'On leave',
  noStudents: 'No students in this division yet.',
  noSheets: 'No sheets yet. Open marks entry to create them.',
  notOpen: 'Marks entry is not open for this exam yet.',
  notReadyExam: 'Marks entry opens once the exam has papers and its formula and scale are Ready.',
  draftSaved: 'Draft saved',
  submitted: 'Marks submitted to the exam cell',
  correctionSaved: 'Correction saved. The exam cell sees the new marks.',
  nothingChanged: 'Nothing changed.',
  sentBack: 'Sheet sent back to the teacher.',
  sheetSubmittedBy: (name: string, date: string): string => `Submitted by ${name} on ${date}`,
  onBehalfLine: (by: string, forName: string): string => `Entered by ${by} for ${forName}`,
  onBehalfLineNoOwner: (by: string): string => `Entered by ${by} (no teacher allocated)`,
  notAllotted: (division: string, subject: string): string => `Only the teacher of ${division} ${subject} enters these marks.`,
  classTeacherReadOnly: 'You can read this sheet. Only the teacher of this subject enters the marks.',
  examCellReadOnly: 'This sheet is read-only for you.',
  closedYear: 'This school year is closed. Marks are read-only.',
  lockedSheet: 'Locked. Marks can only change through a request the Principal approves.',
  submittedEditHint: 'This sheet is submitted. Saving a change makes a new version and the exam cell sees it at once.',
  /** The error on a cell (M6). `short` is the Internal assessment form: "Enter 0 to 5." */
  invalidValue: (typed: string, max: number, short = false): string => (short ? `Enter 0 to ${max}.` : `"${typed}" is not valid. Use 0 to ${max}, AB, ML or EX.`),
  wholeNumberOnly: 'Use a whole number.',
  rounded: (typed: string, stored: string): string => `${typed} was rounded to ${stored}.`,
  studentsWithoutMarks: (n: number): string => `${n} ${plural(n, 'student has', 'students have')} no marks. Fill them or save as draft.`,
  leftOn: (date: string): string => `Left on ${date}`,
  joinedOn: (date: string): string => `Joined on ${date}`,
  movedNote: (from: string, to: string): string => `Moved from ${from} to ${to}`,
  allLeftOut: 'Left out',
  absentIn: (n: number): string => `AB in ${n} ${plural(n, 'paper', 'papers')}`,
  partPending: (done: string, pending: string): string => `${done} submitted, ${pending} pending`,
  /** The footer line under the grid (FR-37-13). */
  footer: (entered: number, of: number): string => `${entered} of ${of} entered`,
  /** The entered column of the progress list: "38/40". */
  enteredCount: (entered: number, of: number): string => `${entered}/${of}`,
  /** The Check flag lines (M11). */
  flagManyBelow: (percent: number): string => `More than ${percent} percent of the students are below the pass mark.`,
  flagAllSame: 'Every student has the same mark.',
  flagLowAverage: (percent: number): string => `The class average is under ${percent} percent.`,
  flagAboveMax: 'Some marks are above the maximum of the paper. Check them.',
  /** Open marks entry (M1, M3). */
  deadlinePast: 'Choose today or a later date.',
  openEarlyNeeded: 'Some classes still have a paper to come. Say why you are opening marks entry early.',
  openEarlyReason: 'Say why you are opening early (at least 5 characters).',
  noTeacherList: (n: number): string => `${n} ${plural(n, 'sheet has', 'sheets have')} no teacher allocated. Enter the marks on their behalf or fix the allocation.`,
  opened: (sheets: number, classes: number): string => `Marks entry is open. ${sheets} ${plural(sheets, 'sheet', 'sheets')} created for ${classes} ${plural(classes, 'class', 'classes')}.`,
  openedNoNew: 'Marks entry is open. All sheets already existed.',
  deadlineExtended: (date: string): string => `The deadline is now ${date}.`,
  deadlineNothingPending: 'The deadline is now set. No sheet is pending, so nobody was told.',
  /** Opening again after a setup reopen (MC18). `sheets` is the number of new sheets (0: only the lock came back). */
  resumed: (sheets: number): string => `Marks entry resumed. ${sheets} new ${plural(sheets, 'sheet', 'sheets')} created. Every mark entered is kept.`,
  /** Import (M14). */
  importRead: (n: number, file: string): string => `${n} ${plural(n, 'mark', 'marks')} read from ${file}. Check them, then submit.`,
  importRejected: (n: number): string => `${n} ${plural(n, 'row was', 'rows were')} not imported.`,
  importConfirm: (n: number): string => `This will change ${n} submitted ${plural(n, 'mark', 'marks')}.`,
  importFileUnreadable: 'This file could not be read. Use the template.',
  importTooMany: 'This file has more than 2,000 rows. Split it and import again.',
  importNothing: 'No marks were read from this file.',
  importRollFallback: 'This file has no admission number column, so students were matched by roll number.',
  importAdmissionNotInDivision: 'Admission number not in this division',
  importAdmissionUnknown: 'Admission number not found',
  importRollUnknown: 'Roll number not in this division',
  importDuplicate: 'This student appears more than once in the file',
  importValueTooHigh: (max: number): string => `Marks above the maximum of ${max}`,
  importInvalidCode: (typed: string): string => `"${typed}" is not a mark or a code (AB, ML, EX)`,
  importWholeNumber: 'Use a whole number',
  importLeftStudent: 'Student has left this division',
  /** Progress, reminders (M15, M16). */
  allSubmitted: 'All sheets submitted',
  pendingSheets: (n: number): string => `${n} pending`,
  remindersSent: (n: number): string => `${n} ${plural(n, 'reminder', 'reminders')} sent.`,
  remindersNone: 'No reminders to send today.',
  remindersHoliday: 'Today is not a school day, so no reminders were sent.',
  /** Request and flow lines the pages show for a state (read-only reasons). */
  trusteeRead: 'Trustees can read progress but not change it.',
  officeRead: 'Office staff can read progress but not change it.',
  roleCannotOpen: 'Only the exam cell opens marks entry.',
  /** Notifications (section 7). */
  notifyOpened: (exam: string, deadline: string): string => `Marks entry for ${exam} is open. Deadline ${deadline}.`,
  notifyExtended: (exam: string, deadline: string): string => `The deadline for ${exam} marks is now ${deadline}.`,
  notifyDaily: (exam: string, sheet: string, deadline: string): string => `${exam}: ${sheet} marks are not submitted. Deadline ${deadline}.`,
  notifyTomorrow: (exam: string, sheet: string): string => `${exam}: ${sheet} marks are not submitted. The deadline is tomorrow.`,
  /** One message per teacher per exam per day when several sheets are pending (MD14): up to three names, then "and N more". */
  notifyDailyMany: (exam: string, n: number, names: string, deadline: string): string => `${exam}: ${n} of your mark sheets are not submitted (${names}). Deadline ${deadline}.`,
  notifyTomorrowMany: (exam: string, n: number, names: string): string => `${exam}: ${n} of your mark sheets are not submitted (${names}). The deadline is tomorrow.`,
  classTeacherDraftHidden: 'This sheet is not submitted yet. You can read the marks after the teacher submits.',
  notifyPendingList: (exam: string, n: number): string => `${exam}: ${n} ${plural(n, 'sheet is', 'sheets are')} still pending. See the list.`,
  notifySentBack: (sheet: string, note: string): string => `${sheet} was sent back: ${note}.`,
  notifyOnBehalf: (by: string, sheet: string, reason: string): string => `${by} entered ${sheet} marks for you: ${reason}.`,

  /* ---------- 15b-2: lock, change after lock, moderation, register, settings ---------- */
  lockConfirm: 'Teachers can no longer edit marks. Any later change needs a request approved by the Principal. Results can be published after the lock.',
  lockConfirmNeeded: 'Confirm that teachers can no longer edit marks.',
  lockBlocked: (n: number): string => `${n} ${plural(n, 'subject is', 'subjects are')} not submitted yet`,
  lockNothingReady: 'No class is ready to lock yet.',
  lockWholeNeedsAll: 'This school locks the whole exam at once. Every class must be ready.',
  lockClassByClassOff: 'This school locks the whole exam at once (see Marks settings).',
  locked: (classes: string): string => `Locked ${classes}. Teachers can no longer edit these marks.`,
  lockedSome: (classes: string, left: number): string => `Locked ${classes}. ${left} ${plural(left, 'class is', 'classes are')} not ready yet.`,
  alreadyLocked: 'This class is already locked.',
  notLockedYet: 'This sheet is not locked. Edit the marks directly.',
  classLocked: 'Locked',
  lockedInfo: 'Marks are locked. A change needs a request the Principal approves.',
  blockerNoTeacher: 'No teacher allocated and not submitted',
  blockerStudentsWithout: (n: number): string => `${n} ${plural(n, 'student has', 'students have')} no marks`,
  lockWarningFlag: (sheet: string): string => `${sheet} has a Check flag.`,
  unlockOnlyPrincipal: 'Only the Principal unlocks marks.',
  unlockReasonNeeded: 'Say why you are unlocking (10 to 200 characters).',
  unlocked: (classLabel: string): string => `${classLabel} is unlocked. Teachers can edit the marks again.`,
  notifyLocked: (exam: string): string => `${exam} is locked. Changes now need approval.`,
  notifyUnlocked: (exam: string, classLabel: string, reason: string): string => `${exam} for ${classLabel} was unlocked by the Principal: ${reason}.`,
  /** The change after lock (M24, M25). */
  changeHint: 'A change goes to the Principal and is logged with the old and new marks.',
  changeSent: (to: string, no: string): string => `Sent to ${to} (${no})`,
  changeSame: 'The new mark is the same as the old mark.',
  changeReasonNeeded: 'Say why (10 to 300 characters).',
  changeTitle: (student: string, subject: string, exam: string, from: string, to: string): string => `Marks change, ${student}, ${subject}, ${exam}: ${from} to ${to}`,
  changePendingBadge: 'A change is waiting',
  changeApplied: (student: string, from: string, to: string): string => `Marks change for ${student}: ${from} to ${to}.`,
  changeNotLocked: 'The class was unlocked. Reject this request and edit the mark directly.',
  changeStale: 'The mark changed since this request was made. Reject it and ask again.',
  changeDocText: (student: string, subject: string, exam: string, from: string, to: string, reason: string): string => `${student}, ${subject}, ${exam}: ${from} to ${to}. ${reason}`,
  notifyChangeAsked: (student: string, subject: string, from: string, to: string, reason: string): string => `Marks change: ${student}, ${subject}, ${from} to ${to}. Reason: ${reason}.`,
  notifyChangeDecided: (student: string, kind: 'approved' | 'rejected', note: string): string => `Your marks change for ${student} was ${kind}${note ? `: ${note}` : ''}.`,
  notifyReissue: (division: string): string => `A corrected mark is on a published report card of ${division}. Reissue it.`,
  /** Moderation (M28 to M30). */
  graceOnlyPrincipal: 'Only the Principal and the people the Principal named give grace.',
  graceNotLocked: 'Lock the class first. Grace is given on locked marks.',
  graceNotUsed: (type: string): string => `Grace is not used for ${type.toLowerCase()}s. The Principal can change this in Marks settings.`,
  graceNone: (limit: number): string => `No paper is within ${limit} ${plural(limit, 'mark', 'marks')} of passing.`,
  graceNoneAtAll: 'Grace is switched off (the grace limit is 0).',
  graceNeeds: (n: number): string => `needs ${n}`,
  graceLimitLine: (limit: number, subjects: number | null): string => `Grace of up to ${limit} ${plural(limit, 'mark', 'marks')}${subjects === null ? '' : `, in at most ${subjects} ${plural(subjects, 'subject', 'subjects')}`} for one student.`,
  graceTooMany: (n: number): string => `Grace is limited to ${n} ${plural(n, 'subject', 'subjects')} for one student.`,
  graceGiven: (n: number): string => `Grace given on ${n} ${plural(n, 'paper', 'papers')}. Each is flagged on the mark sheet.`,
  graceNothing: 'No grace was given. Every listed paper is already given or over the subject limit.',
  graceRemoved: 'Grace removed. The total is back to the entered marks.',
  graceNoLonger: 'grace no longer needed',
  graceCancelled: 'Grace cancelled because the changed mark is lower.',
  graceMarks: (n: number): string => `+${n} grace`,
  graceBlockedPublished: 'A result is already published. Grace can only change through a change request.',
  graceNeedsAmount: (max: number): string => `Give 1 to ${max}.`,
  graceChangePending: 'A marks change is waiting for this student.',
  /** Register (M32). */
  registerPending: (n: number): string => `${n} ${plural(n, 'paper is', 'papers are')} not submitted yet.`,
  registerNoNames: 'This is a class summary without names.',
  registerNotReady: 'No sheet of this division is submitted yet.',
  /** Settings (3.1). */
  settingsRead: 'Only the Principal changes marks settings.',
  settingsSaved: 'Marks settings saved.',
  settingsNothing: 'Nothing changed.',
} as const;

/* ---------- pure rules (Flow 15b-1 backend, brief section 19.11): the grid and the mock server run the same functions ---------- */

/** The figures one student has in a paper or sheet, as `computePaperTotal` returns them. */
export interface MarkPaperTotal {
  /** Sum of the numbers plus AB as zero plus grace; null when nothing counts yet (no number and no AB, or every cell ML or EX). */
  marks: number | null;
  /** The maximum that remains after ML and EX cells are left out (an empty cell keeps its maximum, so a half typed row shows "4 of 10"). */
  max: number;
  percent: number | null;
  leftOut: boolean;
  hasAbsent: boolean;
}

const round2 = (n: number): number => Math.floor(n * 100 + 0.5 + 1e-9) / 100;

/** 35.25 gives 35.5, 35.75 gives 36, 35.2 gives 35 (nearest half, a tie goes up). */
export const roundToHalf = (n: number): number => Math.floor(n * 2 + 0.5 + 1e-9) / 2;

/** The effect of a typed text on one cell (M6, D16, MD13). `""` clears the cell. `short` is the Internal assessment form ("Enter 0 to 5."). */
export type ParsedMarkValue = { ok: true; value: MarkValue; rounded?: number } | { ok: false; message: string };

export function parseMarkValue(raw: string, max: number, opts: { halfMarks: boolean; short?: boolean }): ParsedMarkValue {
  const t = raw.trim();
  if (t === '') return { ok: true, value: null };
  const bad = (m?: string): ParsedMarkValue => ({ ok: false, message: opts.short ? MARKS_TEXTS.invalidValue(t, max, true) : (m ?? MARKS_TEXTS.invalidValue(t, max)) });
  const upper = t.toUpperCase();
  if ((MARK_CODES as readonly string[]).includes(upper)) return { ok: true, value: upper as MarkCode };
  if (t.length > MARK_VALUE_MAX_CHARS || !/^(\d+\.?\d*|\.\d+)$/.test(t)) return bad();
  const n = Number(t);
  if (!Number.isFinite(n) || n > max) return bad();
  if (opts.halfMarks) {
    const r = roundToHalf(n);
    if (r > max) return bad();
    return r !== n ? { ok: true, value: r, rounded: r } : { ok: true, value: r };
  }
  if (!Number.isInteger(n)) return bad(MARKS_TEXTS.wholeNumberOnly);
  return { ok: true, value: n };
}

/**
 * The total of one student in one paper or sheet (M9): numbers add up, AB is zero and keeps its maximum, ML and EX leave the cell out of the total and
 * of the maximum, a student with ML or EX in every cell is `leftOut` (no percent). Grace (15b-2) is added to the marks. Two decimals, half up.
 */
export function computePaperTotal(cells: readonly { value: MarkValue; max: number }[], grace = 0): MarkPaperTotal {
  let sum = 0;
  let max = 0;
  let counted = 0;
  let absent = false;
  let out = 0;
  for (const c of cells) {
    if (c.value === 'ML' || c.value === 'EX') {
      out += 1;
      continue;
    }
    max += c.max;
    if (c.value === null) continue;
    counted += 1;
    if (c.value === 'AB') absent = true;
    else sum += c.value;
  }
  const leftOut = cells.length > 0 && out === cells.length;
  if (counted === 0) return { marks: null, max: leftOut ? 0 : max, percent: null, leftOut, hasAbsent: absent };
  const marks = round2(sum + grace);
  return { marks, max, percent: max > 0 ? round2((marks / max) * 100) : null, leftOut: false, hasAbsent: absent };
}

/** Class figures over the students with a number (AB counted as zero, ML and EX not counted). Staff only. */
export function sheetStats(totals: readonly { marks: number | null; percent: number | null }[]): { entered: number; average: number | null; averagePercent: number | null; highest: number | null } {
  const have = totals.filter((t): t is { marks: number; percent: number | null } => t.marks !== null);
  if (have.length === 0) return { entered: 0, average: null, averagePercent: null, highest: null };
  const pcts = have.map((t) => t.percent).filter((p): p is number => p !== null);
  return {
    entered: have.length,
    average: round2(have.reduce((s, t) => s + t.marks, 0) / have.length),
    averagePercent: pcts.length > 0 ? round2(pcts.reduce((s, p) => s + p, 0) / pcts.length) : null,
    highest: Math.max(...have.map((t) => t.marks)),
  };
}

/** The pass mark in marks, rounded up: 33 percent of 80 is 27 (M28). */
export const passMarkInMarks = (passPercent: number, max: number): number => Math.ceil((passPercent * max) / 100 - 1e-9);

export interface SheetFlagInput {
  /** Students counted on the sheet (those who left are not). */
  students: number;
  /** Students whose every component has a value. */
  entered: number;
  totals: readonly { marks: number | null; percent: number | null }[];
  sheetMax: number;
  passPercent: number | null;
  flagBelowPercent: number;
  anyAboveMax: boolean;
}

/** The reasons for the Check flag (M11, MC21, MD16). Only a fully entered sheet is flagged, except `above_max`. */
export function sheetFlags(i: SheetFlagInput): MarksFlagReason[] {
  const out: MarksFlagReason[] = [];
  const full = i.students > 0 && i.entered === i.students;
  const have = i.totals.filter((t) => t.marks !== null);
  if (full && have.length > 0) {
    const pcts = have.map((t) => t.percent).filter((p): p is number => p !== null);
    if (i.passPercent !== null && pcts.length > 0) {
      const below = pcts.filter((p) => p < (i.passPercent as number)).length;
      if ((below / pcts.length) * 100 > i.flagBelowPercent) out.push('many_below_pass');
    }
    if (have.length >= MARKS_FLAG_SAME_MIN_STUDENTS && have.every((t) => t.marks === have[0]?.marks)) out.push('all_same');
    if (pcts.length > 0 && pcts.reduce((s, p) => s + p, 0) / pcts.length < MARKS_FLAG_LOW_AVERAGE_PERCENT) out.push('low_average');
  }
  if (i.anyAboveMax) out.push('above_max');
  return out;
}

/** The flag lines as sentences, in the order of the reasons. */
export function sheetFlagTexts(reasons: readonly MarksFlagReason[], flagBelowPercent: number): string[] {
  return reasons.map((r) =>
    r === 'many_below_pass' ? MARKS_TEXTS.flagManyBelow(flagBelowPercent) : r === 'all_same' ? MARKS_TEXTS.flagAllSame : r === 'low_average' ? MARKS_TEXTS.flagLowAverage(MARKS_FLAG_LOW_AVERAGE_PERCENT) : MARKS_TEXTS.flagAboveMax,
  );
}

/** `not_started`, `draft` or `submitted` from the values and the flags; `locked` wins when the class is locked (15b-2). */
export function sheetStatusOf(f: { anyValue: boolean; submitted: boolean; sentBack: boolean; locked: boolean }): MarkSheetStatus {
  if (f.locked) return 'locked';
  if (f.submitted) return 'submitted';
  return f.anyValue || f.sentBack ? 'draft' : 'not_started';
}

/** A value as text in a history line or a CSV: the number, the code, or an empty string. */
export const markValueText = (v: MarkValue): string => (v === null ? '' : String(v));

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
/** "2026-12-08" gives "8 Dec" (the deadline in a message). */
export const shortDayText = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTHS_SHORT[Number(iso.slice(5, 7)) - 1] ?? ''}`;

/* ---------- import (M14, MC15, MC16) ---------- */

const normHeading = (h: string): string => h.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '');
const ADMISSION_HEADINGS = ['admissionnumber', 'admissionno', 'admno', 'admission'];
const ROLL_HEADINGS = ['rollnumber', 'rollno', 'roll'];
const NAME_HEADINGS = ['studentname', 'name'];

export type ImportHeaderMatch = { ok: true; admissionCol: number | null; rollCol: number | null; nameCol: number | null; componentCols: Record<string, number> } | { ok: false };

/** Headings are matched to the template ignoring case, spaces and the bracketed maximum. A single component also answers to "Marks". */
export function matchImportHeaders(headers: readonly string[], components: readonly { id: string; name: string; max: number }[]): ImportHeaderMatch {
  const norm = headers.map((h) => normHeading(String(h ?? '')));
  const find = (names: readonly string[]): number | null => {
    const i = norm.findIndex((h) => names.includes(h));
    return i < 0 ? null : i;
  };
  const admissionCol = find(ADMISSION_HEADINGS);
  const rollCol = find(ROLL_HEADINGS);
  const componentCols: Record<string, number> = {};
  for (const c of components) {
    const names = [normHeading(c.name), ...(components.length === 1 ? ['marks', 'mark'] : [])];
    const i = norm.findIndex((h) => names.includes(h));
    if (i >= 0) componentCols[c.id] = i;
  }
  if (Object.keys(componentCols).length === 0 || (admissionCol === null && rollCol === null)) return { ok: false };
  return { ok: true, admissionCol, rollCol, nameCol: find(NAME_HEADINGS), componentCols };
}

/** Why an imported value is refused, in the words of the error file; `ok` carries the value to write. */
export function parseImportValue(raw: string, max: number, halfMarks: boolean): { ok: true; value: MarkValue; rounded?: number } | { ok: false; problem: string } {
  const r = parseMarkValue(raw, max, { halfMarks });
  if (r.ok) return r;
  const t = raw.trim();
  if (/^(\d+\.?\d*|\.\d+)$/.test(t) && t.length <= MARK_VALUE_MAX_CHARS) return { ok: false, problem: Number(t) > max ? MARKS_TEXTS.importValueTooHigh(max) : MARKS_TEXTS.importWholeNumber };
  return { ok: false, problem: MARKS_TEXTS.importInvalidCode(t) };
}

/** The CSV template of a sheet (MC15): one row per student with the values already entered, so the file can be edited and sent back. */
export function markTemplateCsv(components: readonly { name: string; max: number }[], students: readonly { roll: number | null; admissionNo: string; name: string; values: readonly MarkValue[] }[]): string {
  const header = ['Roll number', 'Admission number', 'Student name', ...components.map((c) => `${c.name} (${c.max})`)];
  return chatCsv(
    header,
    students.map((s) => [s.roll === null ? '' : String(s.roll), s.admissionNo, s.name, ...s.values.map(markValueText)]),
  );
}

/** The error file of an import: every rejected row with a Problem column (MC16). */
export function markImportCsv(rejected: readonly { rowNumber: number; admissionNo: string; name: string; problem: string }[]): string {
  return chatCsv(
    ['Row', 'Admission number', 'Student name', 'Problem'],
    rejected.map((r) => [String(r.rowNumber), r.admissionNo, r.name, r.problem]),
  );
}

/* ---------- 15b-2 pure rules: grace, settings, the preview line ---------- */

/** What a paper total below the pass mark needs (M28). Listed only when the total is 1 up to `limit` marks under the pass mark; `giveMax` is the most grace that can be given (a whole number, never past the limit). */
export function graceNeed(total: number, passMark: number, limit: number): { need: number; listed: boolean; giveMax: number } {
  const need = round2(passMark - total);
  const listed = limit > 0 && need > 0 && need <= limit;
  return { need, listed, giveMax: listed ? Math.min(limit, Math.ceil(need - 1e-9)) : 0 };
}

/** The grace a person typed for one line (M29): a whole number from 1 to `giveMax`. Null when fine, else the sentence. */
export function graceProblem(marks: unknown, giveMax: number): string | null {
  if (typeof marks !== 'number' || !Number.isInteger(marks) || marks < 1 || marks > giveMax) return MARKS_TEXTS.graceNeedsAmount(giveMax);
  return null;
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The checks of the marks settings form (b13). Returns one sentence per wrong field (key = field name); empty when valid. */
export function marksSettingsProblems(v: Partial<MarksSettingsValues>, knownStaff: ReadonlySet<string>): Record<string, string> {
  const out: Record<string, string> = {};
  if (v.graceLimit !== undefined && (!Number.isInteger(v.graceLimit) || v.graceLimit < MARKS_GRACE_LIMIT_MIN || v.graceLimit > MARKS_GRACE_LIMIT_MAX)) out.graceLimit = `Use a whole number from ${MARKS_GRACE_LIMIT_MIN} to ${MARKS_GRACE_LIMIT_MAX}.`;
  if (v.graceSubjectsMax !== undefined && v.graceSubjectsMax !== null && (!Number.isInteger(v.graceSubjectsMax) || v.graceSubjectsMax < MARKS_GRACE_SUBJECTS_MIN || v.graceSubjectsMax > MARKS_GRACE_SUBJECTS_MAX)) out.graceSubjectsMax = `Use ${MARKS_GRACE_SUBJECTS_MIN} to ${MARKS_GRACE_SUBJECTS_MAX}, or no limit.`;
  if (v.graceGivenBy !== undefined && v.graceGivenBy !== 'principal_only' && v.graceGivenBy !== 'principal_and_named') out.graceGivenBy = 'Choose who gives grace.';
  if (v.graceStaffIds !== undefined) {
    if (!Array.isArray(v.graceStaffIds) || v.graceStaffIds.some((s) => typeof s !== 'string')) out.graceStaffIds = 'Choose staff from the list.';
    else if (v.graceStaffIds.length > MARKS_GRACE_STAFF_MAX) out.graceStaffIds = `Name at most ${MARKS_GRACE_STAFF_MAX} people.`;
    else if (v.graceStaffIds.some((s) => !knownStaff.has(s))) out.graceStaffIds = 'Choose staff from the list.';
    else if (new Set(v.graceStaffIds).size !== v.graceStaffIds.length) out.graceStaffIds = 'Each person once.';
  }
  if (v.graceExamTypes !== undefined && (!Array.isArray(v.graceExamTypes) || v.graceExamTypes.some((t) => !(EXAM_TYPES as readonly string[]).includes(t)))) out.graceExamTypes = 'Choose from the exam types.';
  if (v.flagBelowPercent !== undefined && (!Number.isInteger(v.flagBelowPercent) || v.flagBelowPercent < MARKS_FLAG_BELOW_PERCENT_MIN || v.flagBelowPercent > MARKS_FLAG_BELOW_PERCENT_MAX)) out.flagBelowPercent = `Use a whole number from ${MARKS_FLAG_BELOW_PERCENT_MIN} to ${MARKS_FLAG_BELOW_PERCENT_MAX}.`;
  if (v.reminderTime !== undefined && (typeof v.reminderTime !== 'string' || !TIME_RE.test(v.reminderTime))) out.reminderTime = 'Use a time such as 16:00.';
  for (const k of ['halfMarks', 'lockClassByClass', 'graceShownToParents'] as const) if (v[k] !== undefined && typeof v[k] !== 'boolean') out[k] = 'Choose yes or no.';
  return out;
}

/** Plain-language preview of the settings (b13): one sentence per topic. `staffNames` are the named grace people. */
export function marksSettingsPreview(v: MarksSettingsValues, staffNames: readonly string[]): string[] {
  const types = v.graceExamTypes.map((t) => `${EXAM_TYPE_LABELS[t].toLowerCase()}s`);
  const who = v.graceGivenBy === 'principal_only' || staffNames.length === 0 ? 'Only the Principal gives grace.' : `The Principal and ${staffNames.join(', ')} give grace.`;
  const grace =
    v.graceLimit === 0 || v.graceExamTypes.length === 0
      ? 'Grace is switched off.'
      : `Grace of up to ${v.graceLimit} ${v.graceLimit === 1 ? 'mark' : 'marks'}, in ${v.graceSubjectsMax === null ? 'any number of subjects' : `at most ${v.graceSubjectsMax} ${v.graceSubjectsMax === 1 ? 'subject' : 'subjects'}`}, only for ${types.join(' and ')}. ${who}`;
  return [
    grace,
    v.graceShownToParents ? 'Parents see that grace was given.' : 'Parents see the final mark only.',
    v.halfMarks ? 'Half marks are allowed. A typed 35.3 becomes 35.5.' : 'Marks are whole numbers.',
    v.lockClassByClass ? 'The exam cell can lock one class at a time.' : 'The exam cell locks the whole exam at once.',
    `A sheet gets a Check flag when more than ${v.flagBelowPercent} percent of the students are below the pass mark. Reminders go at ${v.reminderTime} on school days.`,
  ];
}
