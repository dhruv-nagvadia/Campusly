/**
 * Flow 15c-1 contract: results to parents. Screens c1 (results to parents, the class table) with c2 (preview), c4 (publish, schedule, the Approvals card) and
 * c8 (withdraw, corrections log) as dialogs and drawers, c3 (what parents see), c5 (subject remarks), c6 (acknowledgement tracker), c7 (re-check requests),
 * c9 (parent results) and c10 (student results), c11 (guardian result access on the Family tab and its Approvals card) and c12 (Home cards).
 * Dates are yyyy-mm-dd, times `HH:MM`, `at` fields are epoch milliseconds. Every read carries `can` flags and a reason line for each control that is
 * disabled: the page never works them out. A result is a child's personal data: a list of marks is only ever answered to the child's own guardians, the
 * student, and to the Principal and the exam cell in a preview, never to a Trustee (unless the school allows it), a Platform Admin or another family. The
 * family DTOs carry only what the school's settings let the family see (a hidden column is `null`, never sent), no other child's name or marks, no mobile
 * number. A message to a family never contains marks, a grade, a percent or a rank.
 *
 * Names are prefixed `Result` / `Results` / `Recheck` so they do not meet the 15a exam types (`exams.ts`), the 15b marks types (`marks.ts`) or the 15a-2 family
 * Exams tab (`examSheet.ts`). Types, labels, limits, error codes and fixed sentences are in `src/domain/results.ts`.
 * Brief: docs/flows/15-exams-marks-results/0-requirements-15c-results-reportcards.md (3.1 to 3.6, 4 P1 to P23, 11 screens c1 to c12, section 22).
 */
import type { ResultSettingsValues } from '@/domain/results';
import type {
  AckMethod,
  InformedMethod,
  RecheckFilter,
  RecheckStatus,
  ResultClassStatus,
  ResultCorrectionKind,
  ResultLimitState,
  ResultShow,
  ResultStatus,
  ResultViewState,
  ResultsExportKind,
  TrackerState,
} from '@/domain/results';
import type { ExamType } from '@/domain/exams';
import type { MarkCode } from '@/domain/marks';
import type { ClassKey } from '@/domain/school';

export type {
  AckMethod,
  InformedMethod,
  RecheckFilter,
  RecheckStatus,
  ResultClassStatus,
  ResultCorrectionKind,
  ResultLimitState,
  ResultShow,
  ResultStatus,
  ResultViewState,
  ResultsExportKind,
  TrackerState,
};

/* ---------- shared pieces ---------- */

/** A person as the screens show them: the name only (never a number). */
export interface ResultsPersonDto {
  id: string;
  /** "Isha Menon" */
  name: string;
}

/** A moment chosen by the Principal to publish (P4): school time, in the future. */
export interface ResultScheduleDto {
  /** yyyy-mm-dd */
  date: string;
  /** HH:MM */
  time: string;
}

/** An exam as the picker of c1, c5, c6 and c7 shows it: only exams whose result can be published (an Internal assessment is never listed, P1). */
export interface ResultsExamChoiceDto {
  id: string;
  name: string;
  type: ExamType;
  /** "Term 1" */
  termName: string;
  /** "Class 7, Class 8" */
  classLabels: string[];
  /** Classes of the exam whose marks are locked (15b). */
  lockedClasses: number;
  totalClasses: number;
  /** Classes whose every division is published. */
  publishedClasses: number;
  /** "Published", "Partly published, 3 of 6", "Locked", "Marks entry" (D28: the exam status is the sum of its classes). */
  statusText: string;
}

/* ---------- c3: what parents see (settings) ---------- */

/** GET /settings */
export interface ResultSettingsDto {
  values: ResultSettingsValues;
  defaults: ResultSettingsValues;
  /** The plain-language preview, one line per topic ("Parents see marks and grades. Class average is shown. Rank is not shown."). */
  preview: string[];
  /** The classes the Student app can start from: the choices of `studentFromClass`. */
  classChoices: { key: ClassKey; label: string }[];
  updatedByName: string | null;
  updatedAt: number | null;
  /** `edit`: the Principal. `rank`: the same person, kept apart so the rank switch can carry its own note. */
  can: { edit: boolean; reason: string | null };
  readOnlyReason: string | null;
}

/** PUT /settings: the fields to change; the others stay. `rank` writes its own `logEvent`. */
export interface ResultSettingsInputDto {
  values: Partial<ResultSettingsValues>;
}

export interface ResultSettingsSaveResultDto {
  settings: ResultSettingsDto;
  /** The names of the fields that changed, in the order of the form. */
  changed: string[];
  /** "What parents see is saved. It applies to results opened from now on." or "Nothing changed." */
  message: string;
}

/* ---------- c1: results to parents (the class table) ---------- */

/** What the caller may do with one row, and why not (the page shows the reason in place of a disabled button's tooltip). */
export interface ResultsRowCanDto {
  /** Preview as the parent of a sample student sees it (c2). */
  preview: boolean;
  /** Send for approval (exam cell when approval is on). */
  send: boolean;
  /** Publish now (Principal; the exam cell when approval is off). Also "Publish again" after a withdrawal. */
  publish: boolean;
  /** Choose a time (Principal only): on a row that can be published, and on a Scheduled row to change the time. */
  schedule: boolean;
  /** Cancel a Scheduled row. */
  cancelSchedule: boolean;
  /** Withdraw a Published row (Principal). */
  withdraw: boolean;
  /** Open the tracker of the division (class teacher, exam cell, Principal). A class row opens the first division. */
  tracker: boolean;
  /** The corrections log of the publication (Principal, exam cell). */
  corrections: boolean;
}
export interface ResultsRowReasonsDto {
  send: string | null;
  publish: string | null;
  schedule: string | null;
  withdraw: string | null;
  preview: string | null;
}

/** One division of one exam: the publication of c1 (the row that is stored). `publicationId` is null until the row has been touched. */
export interface ResultsDivisionRowDto {
  publicationId: string | null;
  divisionId: string;
  /** "7-B" */
  label: string;
  classId: string;
  /** Active students of the division at the exam (a student who left is not counted). */
  students: number;
  status: ResultStatus;
  /** "Not published", "Awaiting Principal", "Scheduled", "Published", "Withdrawn". */
  statusLabel: string;
  /** A Scheduled row that a pending marks change stopped (P4). `heldText` is "Held: a marks change is waiting". */
  held: boolean;
  heldText: string | null;
  /** Scheduled: the moment and "Scheduled for 5 Aug, 16:00". */
  scheduledAt: number | null;
  scheduledText: string | null;
  publishedAt: number | null;
  publishedByName: string | null;
  /** 0 before the first publish; 1 at the first publish, plus one for every publish after a withdrawal (P17). */
  version: number;
  /** Awaiting Principal: the approvals request. */
  requestId: string | null;
  requestNo: string | null;
  /** A rejected request returns the row to Not published with the note ("Rejected: ..."). Cleared by the next send. */
  rejectedNote: string | null;
  withdrawnAt: number | null;
  withdrawnByName: string | null;
  withdrawnReason: string | null;
  /** The class of the division is locked (15b ML1). */
  locked: boolean;
  /** The sentence in place of the publish buttons: not locked, a marks change waiting, year closed, no students, setup not ready; null when publishable or published. */
  blockedReason: string | null;
  /** The numbers of the pending marks change requests of this division ("REQ-0245"). */
  pendingChangeNos: string[];
  /** Average of the students' overall percents, AB counted zero (P7); null when nobody has a result or the caller may not see averages. */
  averagePercent: number | null;
  /** Students with a paper below the pass mark of its scale. */
  belowPass: number;
  /** Published only: students whose result was opened by at least one guardian ("Seen by parents"). A student's own opening is not counted. */
  seen: number;
  /** The students counted for "Seen by parents": those with at least one guardian who can see results (a limited guardian does not count, a student with no guardian is left out). */
  families: number;
  /** seen / families as a whole percent; null before the result is published. */
  seenPercent: number | null;
  /** Students whose result has been acknowledged. */
  acknowledged: number;
  /** Corrections of a published result (marks changed and remarks corrected). */
  corrections: number;
  can: ResultsRowCanDto;
  reasons: ResultsRowReasonsDto;
}

/** One class of the exam: the sum of its divisions. Actions on it act on every division that is ready and report the rest (`skipped`). */
export interface ResultsClassRowDto {
  classId: string;
  /** "Class 7" */
  label: string;
  status: ResultClassStatus;
  /** One of the status labels, or "Partly published, 1 of 2". */
  statusLabel: string;
  students: number;
  averagePercent: number | null;
  belowPass: number;
  /** Over the published divisions; null when none is published. */
  seenPercent: number | null;
  acknowledged: number;
  /** The class is locked (15b locks a class, so all its divisions are). */
  locked: boolean;
  /** "Lock it in Marks entry to publish its results" or "A marks change is waiting (REQ-0245)" when no division can be published; null otherwise. */
  blockedReason: string | null;
  divisions: ResultsDivisionRowDto[];
  can: ResultsRowCanDto;
  reasons: ResultsRowReasonsDto;
}

/** What the page says when there is no table: no exam, none locked, all internal. */
export type ResultsBoardState = 'ok' | 'no_exam' | 'none_locked';

/** GET /?examId= */
export interface ResultsBoardDto {
  yearLabel: string;
  /** Exams of the year whose result can be published (marks entry open, locked or published), the one in `exam` first. Never an Internal assessment. */
  exams: ResultsExamChoiceDto[];
  exam: ResultsExamChoiceDto | null;
  state: ResultsBoardState;
  /** "No exam is locked yet." or the sentence for `no_exam`; null when `ok`. */
  stateText: string | null;
  classes: ResultsClassRowDto[];
  counts: {
    classes: number;
    published: number;
    scheduled: number;
    awaiting: number;
    notPublished: number;
    withdrawn: number;
  };
  /** The school's choices that shape what a click does: "The Principal approves every publish" (approval on) or "The exam cell publishes directly". */
  approvalRequired: boolean;
  /** Re-checks open and overdue for the exam (the link to c7). */
  rechecks: { open: number; overdue: number };
  can: {
    /** Principal: "Publish all N classes" (every class that is ready). */
    publishAll: boolean;
    publishAllReason: string | null;
    /** How many classes "Publish all" would publish now. */
    publishAllCount: number;
    /** The settings tab (c3) and the re-check tab (c7) are shown. */
    settings: boolean;
    rechecks: boolean;
    export: boolean;
  };
  readOnlyReason: string | null;
}

/* ---------- c2: preview ---------- */

/** GET /preview?examId=&classId=&divisionId=&studentId= (the first student by roll number when omitted). Never writes a view. */
export interface ResultPreviewDto {
  exam: ResultsExamChoiceDto;
  classLabel: string;
  divisionLabel: string;
  student: { id: string; name: string; roll: number | null };
  /** Up to 30 students of the division to pick another; the first by roll number. */
  students: { id: string; name: string; roll: number | null }[];
  divisions: { id: string; label: string }[];
  /** The same shape the parent gets, with the columns the settings switch on and `acknowledgement.canAcknowledge` false. */
  view: ResultViewDto;
  /** "The parent can acknowledge the result and ask for a re-check within 3 days." */
  recheckLine: string;
  /** "Parents see marks and grades. Class average is shown." from the settings. */
  settingsLine: string;
  /** The Principal and the exam cell may change the settings: a link to c3. */
  canEditSettings: boolean;
}

/* ---------- c1, c4, c8: send, publish, schedule, withdraw ---------- */

/** POST /send: send one class (or one division) for approval. One approvals request `result_publish` covers the divisions sent. */
export interface ResultSendInputDto {
  examId: string;
  classId: string;
  /** Omitted: every division of the class that is ready. */
  divisionId?: string;
  clientRequestId: string;
}

/** A division or class the call did not act on, and why ("7-B: A marks change is waiting (REQ-0245)"). */
export interface ResultSkippedDto {
  classId: string;
  divisionId: string | null;
  label: string;
  /** A code of `RESULTS_ERRORS`: `NOT_LOCKED`, `CHANGE_PENDING`, `ALREADY_PUBLISHED`, `ALREADY_AWAITING`, `SETUP_NOT_READY`. */
  code: string;
  text: string;
}

export interface ResultSendResultDto {
  requestId: string;
  requestNo: string;
  /** "Class 7" or "Class 7, 7-B". */
  label: string;
  /** Divisions in the request. */
  divisions: number;
  students: number;
  skipped: ResultSkippedDto[];
  duplicate: boolean;
  /** "Sent to the Principal (REQ-0312)." */
  message: string;
}

/** POST /publish: Principal (always) or the exam cell (only when approval is off, and only now). Exactly one of `classId` and `all`. */
export interface ResultPublishInputDto {
  examId: string;
  /** One class; with `divisionId` one division. */
  classId?: string;
  divisionId?: string;
  /** "Publish all N classes": every class that is ready. */
  all?: boolean;
  /** Principal only: school time in the future (`TIME_IN_PAST`). Omitted: publish now. */
  at?: ResultScheduleDto;
  clientRequestId: string;
}

export interface ResultPublishResultDto {
  examId: string;
  /** Divisions now Published (when `scheduled` is false) or Scheduled. */
  divisions: number;
  classes: number;
  students: number;
  scheduled: boolean;
  scheduledText: string | null;
  /** The divisions that were not ready, each with its reason. A call with none ready answers 409 `NOTHING_TO_PUBLISH` (or the single code when one class was asked for). */
  skipped: ResultSkippedDto[];
  /** Guardians told by the app notice, and the WhatsApp or SMS copies (held to 07:00 inside quiet hours, P9). Zero when scheduled (they are sent when it fires). */
  told: { app: number; whatsapp: number; sms: number; held: number };
  duplicate: boolean;
  /** "5 classes published. Every parent gets the result within a minute." or "Scheduled for 5 Aug, 16:00. Families see nothing before then." */
  message: string;
}

/** The approval decision of a `result_publish` request is the shared `POST /approvals/:id/approve` with `publishAt` (see `DecideBody` in `approvals.ts`). */

/** PUT /publications/:pid/schedule (Principal): replace the time of a Scheduled row. DELETE cancels it (`NOT_SCHEDULED`). */
export interface ResultScheduleInputDto {
  at: ResultScheduleDto;
  clientRequestId: string;
}

export interface ResultScheduleResultDto {
  publicationId: string;
  status: ResultStatus;
  scheduledText: string | null;
  duplicate: boolean;
  message: string;
}

/** POST /publications/:pid/withdraw (Principal). */
export interface ResultWithdrawInputDto {
  /** 5 to 200 characters. */
  reason: string;
  clientRequestId: string;
}

export interface ResultWithdrawResultDto {
  publicationId: string;
  label: string;
  /** Guardians told "The Half-yearly result for Class 7 has been withdrawn and will be shared again soon.". */
  told: number;
  /** 15c-3: a Published report card of the class that uses this result must be reissued. Always null in 15c-1. */
  reportCardWarning: string | null;
  duplicate: boolean;
  message: string;
}

/** GET /publications/:pid/corrections: the log of changes to a published result (a marks change from 15b, a remark correction). */
export interface ResultCorrectionDto {
  id: string;
  at: number;
  kind: ResultCorrectionKind;
  studentName: string;
  subjectName: string;
  /** "18" and "21", or the old and new remark text. */
  oldText: string;
  newText: string;
  reason: string | null;
  /** The approvals request of a marks change ("REQ-0245"); null for a remark. */
  requestNo: string | null;
  byName: string;
}

export interface ResultCorrectionsDto {
  publicationId: string;
  label: string;
  items: ResultCorrectionDto[];
  /** The 15c-3 report card of the class must be reissued: always false in 15c-1. */
  reissueNeeded: boolean;
}

/* ---------- c5: subject remarks ---------- */

/** One list entry of c5: a subject of a division of a locked exam, and how many remarks are written. */
export interface ResultRemarkSetDto {
  divisionId: string;
  /** "7-B" */
  divisionLabel: string;
  subjectId: string;
  subjectName: string;
  /** The teacher of the subject in the division (the first allotted; null when none). */
  teacher: ResultsPersonDto | null;
  students: number;
  written: number;
  /** Not published, Scheduled, Published ... of the division: remarks close at publishing (P8). */
  status: ResultStatus;
  statusLabel: string;
  /** The caller may write here. */
  mine: boolean;
}

export interface ResultRemarkRowDto {
  studentId: string;
  roll: number | null;
  name: string;
  /** The text as saved; null when none. */
  remark: string | null;
  /** The Principal corrected it after publishing: the "Corrected" tag. */
  corrected: boolean;
  writtenByName: string | null;
  writtenAt: number | null;
  /** A paper code of the student in this subject ("Absent"); the remark may still be written. */
  codeText: string | null;
}

/** GET /remarks?examId=&divisionId=&subjectId= */
export interface ResultRemarksDto {
  exams: ResultsExamChoiceDto[];
  exam: ResultsExamChoiceDto | null;
  /** The subjects the caller may open: own sheets for a teacher, every one of the classes in scope for the exam cell and the Principal. */
  sets: ResultRemarkSetDto[];
  set: ResultRemarkSetDto | null;
  rows: ResultRemarkRowDto[];
  /** 200. */
  maxChars: number;
  /** After publishing only the Principal edits, and must send `correctionReason`. */
  correction: boolean;
  can: { write: boolean; writeReason: string | null };
  readOnlyReason: string | null;
}

/** PUT /remarks: the rows as typed; an empty text clears the remark; a row not listed stays. */
export interface ResultRemarksSaveInputDto {
  examId: string;
  divisionId: string;
  subjectId: string;
  remarks: { studentId: string; text: string }[];
  /** Required (5 to 200) after the division is published (the Principal). */
  correctionReason?: string;
  clientRequestId: string;
}

export interface ResultRemarksSaveResultDto {
  saved: number;
  cleared: number;
  /** "3 remarks saved." or "Nothing changed." */
  message: string;
  duplicate: boolean;
  /** Per-row field errors come back as a 400 `REMARK_LENGTH` with `fields` keyed `remarks.<studentId>`. */
  set: ResultRemarkSetDto;
}

/* ---------- c6: acknowledgement tracker ---------- */

export interface ResultTrackerRowDto {
  studentId: string;
  roll: number | null;
  name: string;
  state: TrackerState;
  stateLabel: string;
  /** First time any guardian or the student opened it (a date); null when not opened. The log of single openings is never shown to a teacher. */
  firstSeenOn: string | null;
  /** Acknowledged: who, when and how ("Nirav Sharma", "12 Dec", App). */
  acknowledgedByName: string | null;
  acknowledgedOn: string | null;
  method: AckMethod | null;
  /** Informed in person or Printed copy given: the date and the teacher. */
  informedOn: string | null;
  informedByName: string | null;
  /** "Moved here from 7-B" for a student who changed division after the exam. */
  note: string | null;
  /** The student has no guardian who can receive the result (all limited or none): the teacher sees it, the reason is never shown. */
  noReceiver: boolean;
  can: { informed: boolean };
}

/** GET /tracker?examId=&divisionId= (the first division the caller may see when omitted). */
export interface ResultsTrackerDto {
  exams: ResultsExamChoiceDto[];
  exam: ResultsExamChoiceDto | null;
  /** The divisions the caller may open: the class teacher's own (co-class teacher too), every division in scope for the exam cell and the Principal. */
  divisions: { id: string; label: string; classId: string }[];
  divisionId: string | null;
  divisionLabel: string | null;
  publication: {
    id: string;
    status: ResultStatus;
    statusLabel: string;
    version: number;
    publishedAt: number | null;
    /** "Half-yearly result, version 2, published 12 Dec." */
    text: string;
  } | null;
  /** `ok`, or the sentence for a division with nothing published ("Nothing is published for this division yet."). */
  state: 'ok' | 'no_exam' | 'not_published';
  stateText: string | null;
  rows: ResultTrackerRowDto[];
  counts: { students: number; notOpened: number; seen: number; acknowledged: number; informed: number; printed: number };
  reminder: {
    /** Families that "Remind" would reach now. */
    families: number;
    /** The day the button starts to work ("Reminders start on 14 Dec"); null when it already does. */
    startsOn: string | null;
    /** The day the last reminder went (yyyy-mm-dd); null when none. */
    lastOn: string | null;
  };
  can: { remind: boolean; remindReason: string | null; informed: boolean; export: boolean };
  readOnlyReason: string | null;
}

/** POST /publications/:pid/remind: one reminder to the families that have not acknowledged and were not informed; at most one per family per day. */
export interface ResultRemindInputDto {
  clientRequestId: string;
}

export interface ResultRemindResultDto {
  reminded: number;
  /** Families skipped because they already got a reminder today. */
  skipped: number;
  duplicate: boolean;
  /** "Reminder sent to 6 families." */
  message: string;
}

/** POST /publications/:pid/informed: "Informed in person" or "Printed copy given" with a date. Counts the student as informed. The same method again changes the date. */
export interface ResultInformedInputDto {
  studentId: string;
  method: InformedMethod;
  /** yyyy-mm-dd: from the day of publishing up to today. Omitted: today. */
  date?: string;
  clientRequestId: string;
}

export interface ResultInformedResultDto {
  row: ResultTrackerRowDto;
  duplicate: boolean;
  message: string;
}

/* ---------- c7: re-check requests ---------- */

/** A re-check request as staff see it. The parent's name, the reason and the reply; no mobile number. */
export interface RecheckRowDto {
  id: string;
  /** "RC-0012" */
  no: string;
  examId: string;
  examName: string;
  classLabel: string;
  divisionId: string;
  divisionLabel: string;
  studentId: string;
  studentName: string;
  roll: number | null;
  subjectId: string;
  subjectName: string;
  /** The guardian who asked: "Nirav Sharma". */
  raisedByName: string;
  raisedAt: number;
  reason: string;
  status: RecheckStatus;
  /** Open for more than the reply time (working days). */
  overdue: boolean;
  /** The day it becomes overdue (yyyy-mm-dd). */
  dueOn: string;
  assignedTo: ResultsPersonDto | null;
  reply: string | null;
  answeredBy: ResultsPersonDto | null;
  answeredAt: number | null;
  /** The reply was written by someone other than the assigned teacher (the Coordinator replying on behalf). */
  onBehalf: boolean;
  /** What the teacher needs to check: the paper total as entered, grace and the shown total ("28 of 40, grace +1, shown 29"). Staff only. */
  paperText: string;
  /** The locked sheets of the subject in the division (theory and practical give two): the link to open one and to ask for a marks change (15b M24). */
  sheets: { sheetId: string; partLabel: string }[];
  /** The marks change raised from this re-check (the 15b request), with its state. */
  change: { requestId: string; no: string; status: string; stateLabel: string } | null;
  can: { reply: boolean; reassign: boolean; requestChange: boolean };
  /** Why the buttons are disabled ("Only the teacher of this subject answers.", "Already answered."); null when the caller can act. */
  canReason: string | null;
}

/** GET /rechecks?examId=&status=&page= . A teacher sees own division-subjects; the exam cell and the Principal see the school (the scope of the exam cell). */
export interface RechecksDto {
  exams: ResultsExamChoiceDto[];
  /** Null: every exam. */
  examId: string | null;
  filter: RecheckFilter;
  counts: { open: number; overdue: number; answered: number; all: number };
  items: RecheckRowDto[];
  total: number;
  page: number;
  pageSize: number;
  /** The school's reply time in working days ("Replies are due in 3 working days."). */
  replyDays: number;
  /** The re-check window is off in the settings: new requests are refused. */
  recheckOff: boolean;
  /** Teachers a request can be handed to (the exam cell and the Principal only; empty for others). */
  teacherChoices: ResultsPersonDto[];
  can: { reassign: boolean; export: boolean };
  readOnlyReason: string | null;
}

/** POST /rechecks/:rid/reply: the assigned teacher, or an exam cell member or the Principal on behalf. Answers the parent in the app. */
export interface RecheckReplyInputDto {
  /** 1 to 500 characters. */
  reply: string;
  clientRequestId: string;
}

export interface RecheckReplyResultDto {
  row: RecheckRowDto;
  duplicate: boolean;
  /** "Reply sent to the parent." */
  message: string;
}

/** POST /rechecks/:rid/reassign (exam cell, Principal): hand an Open request to another teacher of the subject. */
export interface RecheckReassignInputDto {
  teacherId: string;
  clientRequestId: string;
}

export interface RecheckReassignResultDto {
  row: RecheckRowDto;
  duplicate: boolean;
  message: string;
}

/* ---------- c9, c10: the family result (parent and student) ---------- */

/** The columns the school's settings switch on. The page draws only these; a column that is off is `null` in every row as well. */
export interface ResultColumnsDto {
  marks: boolean;
  percent: boolean;
  grade: boolean;
  remark: boolean;
  classAverage: boolean;
  highest: boolean;
  rank: boolean;
}

/** One re-check request as the family sees it. */
export interface ResultRecheckFamilyDto {
  id: string;
  subjectId: string;
  subjectName: string;
  reason: string;
  raisedAt: number;
  raisedByName: string;
  status: RecheckStatus;
  reply: string | null;
  answeredByName: string | null;
  answeredAt: number | null;
}

export interface ResultSubjectRecheckDto {
  /** Show the "Ask for a re-check" button: a guardian, window open, no Open request for the subject. */
  canAsk: boolean;
  /** Why not, as a sentence, when the button is hidden and there is something to say (closed window, Open request, a student); null otherwise. */
  reason: string | null;
  /** Newest first. */
  requests: ResultRecheckFamilyDto[];
}

/** One subject row of a result. Hidden values are `null`: with Grades only, `marks`, `max`, `percent` are `null`; with Marks only, `grade` is `null`. */
export interface ResultSubjectRowDto {
  subjectId: string;
  subjectName: string;
  /** The paper total (components plus grace), a number with at most two decimals; null for a code or when hidden. */
  marks: number | null;
  /** The maximum after ML and EX parts are left out; null when `marks` is hidden or the paper is a code. */
  max: number | null;
  percent: number | null;
  grade: string | null;
  /** AB, ML or EX when the whole paper is one code; the row then shows `codeText` and no grade (P7). */
  code: MarkCode | null;
  /** "Absent", "Medical leave", "Exempt"; null otherwise. */
  codeText: string | null;
  remark: string | null;
  /** The Principal corrected the remark after publishing ("Corrected"). */
  remarkCorrected: boolean;
  /** Only when the class is at least `groupMin` and the setting is on; otherwise null (P15). Never with names. */
  classAverage: number | null;
  classHighest: number | null;
  /** "grace given" only when the marks settings let parents see grace (15b Q29); null otherwise. The number of marks is never sent. */
  graceText: string | null;
  /** This mark was changed after publishing (an approved marks change): "Corrected on 14 Dec". */
  correctedText: string | null;
  recheck: ResultSubjectRecheckDto;
  /** 15c-4: "View answer sheet". Always null in 15c-1. */
  answerSheetId: string | null;
}

/** One point of the progress lines: a published exam of the year. */
export interface ResultTrendPointDto {
  examId: string;
  /** The exam's short name ("PT1", "HY"): the first letters of its words, or its name when short. */
  shortName: string;
  /** The percent as a number; null when hidden (Grades only) or the paper is a code. */
  percent: number | null;
  grade: string | null;
  /** "72%" or "A2": what the line prints. */
  text: string;
}

export interface ResultTrendDto {
  /** The published exams of the year in date order: Internal assessments and exams not published are left out. */
  exams: { examId: string; name: string; shortName: string; publishedAt: number }[];
  subjects: {
    subjectId: string;
    subjectName: string;
    points: ResultTrendPointDto[];
    /** Last point against the one before; null with one point ("no arrow"). */
    arrow: 'up' | 'down' | 'same' | null;
  }[];
  /** The overall percent per exam. */
  overall: ResultTrendPointDto[];
}

/** The acknowledgement of a result by the family (P10). One per student and version; any guardian can give it. */
export interface ResultAckDto {
  acknowledged: boolean;
  /** The first name for a guardian other than the one who acknowledged; the full name for the one who did and for staff. */
  byName: string | null;
  at: number | null;
  method: AckMethod | null;
  /** "Acknowledged by Nirav Sharma on 12 Dec" or null. */
  text: string | null;
  /** A guardian who has not acknowledged. False for the student, for a result already acknowledged and for a preview. */
  canAcknowledge: boolean;
  /** "Your parents acknowledge the result." for a student; null otherwise. */
  reason: string | null;
}

export interface ResultRecheckWindowDto {
  /** `off` (window 0), `open`, `closed`. */
  state: 'off' | 'open' | 'closed';
  /** The last day (publication date plus the window, last day included). */
  lastDay: string | null;
  /** "You can ask for a re-check until 15 Dec.", "The re-check window closed on 15 Dec." or the off sentence; always filled. */
  text: string;
  /** The line that explains what a re-check is (totalling and entry only). */
  what: string;
}

/** One result as a family (and the preview) sees it. Computed on every read from the locked marks, the settings and the grading scale: never a stored copy. */
export interface ResultViewDto {
  publicationId: string;
  examId: string;
  examName: string;
  termName: string;
  classLabel: string;
  divisionLabel: string;
  child: { studentId: string; name: string; roll: number | null };
  state: ResultViewState;
  /** The withdrawn sentence for `withdrawn`; null for `ok`. A withdrawn result carries no marks at all. */
  message: string | null;
  version: number;
  publishedAt: number;
  /** "Corrected on 14 Dec" when a mark of this result changed after publishing; null otherwise. */
  correctedText: string | null;
  show: ResultShow;
  columns: ResultColumnsDto;
  overall: {
    /** Null with Grades only, or when every paper is a code. AB counts zero, ML and EX are left out (P7). */
    percent: number | null;
    grade: string | null;
    /** The child's own rank in the class (all divisions) and the class size; only when rank is on, else null. Never another child's data. */
    rank: number | null;
    rankOf: number | null;
  };
  subjects: ResultSubjectRowDto[];
  /** "Progress this year"; the published exams of the year, the child's own figures only. */
  trend: ResultTrendDto;
  acknowledgement: ResultAckDto;
  recheck: ResultRecheckWindowDto;
  /** The "New" tag: this version is not acknowledged yet by any guardian of the family (the student's own result: not opened by the student before this call). Always false in a preview. */
  isNew: boolean;
}

/** One row of the family list. */
export interface ResultListItemDto {
  publicationId: string;
  examId: string;
  examName: string;
  termName: string;
  publishedAt: number;
  version: number;
  state: ResultViewState;
  /** The "New" tag (P10): shows until a guardian of the family acknowledges this version (the student's own list: until the student opens it). */
  isNew: boolean;
  acknowledged: boolean;
  /** "Acknowledged by Nirav Sharma on 12 Dec" or null. */
  ackText: string | null;
  /** "Corrected on 14 Dec" or null. */
  correctedText: string | null;
  /** The overall figure as the settings show it: "82.4%, grade A2", "A2" or "82.4%"; null for a withdrawn result. */
  headline: string | null;
  /** Open re-check requests of this child in this result. */
  rechecksOpen: number;
}

export type ResultsFamilyState = 'ok' | 'no_child' | 'no_year' | 'empty' | 'limited' | 'class_not_allowed';

export interface ResultsFamilyChildDto {
  studentId: string;
  name: string;
  classLabel: string;
  /** Results with the "New" tag. */
  newCount: number;
}

/** GET /parent/exams/results?childId= and GET /student/exams/results. The list never writes a view; opening one result does. */
export interface ResultsFamilyListDto {
  children: ResultsFamilyChildDto[];
  childId: string | null;
  yearName: string | null;
  state: ResultsFamilyState;
  /** The sentence for every state but `ok` ("No result has been shared yet.", the limited sentence, "Results are shown to students from a higher class."). */
  emptyText: string | null;
  /** Newest first. */
  items: ResultListItemDto[];
  /** Results with the "New" tag over the shown child (the Home card and the badge on the Exams tab). */
  newCount: number;
  /** The Student tab: the student's own name and class; null for the Parent tab. */
  self: { studentId: string; name: string; classLabel: string } | null;
}

/** POST /parent/exams/results/:pid/acknowledge. A student cannot (403 `NOT_ALLOWED`); there is no undo. */
export interface ResultAcknowledgeInputDto {
  childId: string;
  clientRequestId: string;
}

export interface ResultAcknowledgeResultDto {
  acknowledgement: ResultAckDto;
  /** True when another guardian had acknowledged first: the answer is 200 with their first name, not an error. */
  alreadyBy: string | null;
  duplicate: boolean;
  message: string;
}

/** POST /parent/exams/results/:pid/recheck: a guardian only, inside the window, for a subject of the published result. */
export interface ResultRecheckInputDto {
  childId: string;
  subjectId: string;
  /** 3 to 300 characters. */
  reason: string;
  clientRequestId: string;
}

export interface ResultRecheckResultDto {
  request: ResultRecheckFamilyDto;
  duplicate: boolean;
  /** "Re-check asked. The subject teacher will reply." */
  message: string;
}

/* ---------- c11: guardian result access ---------- */

/** The state on a guardian row of the Family tab. Visible to the Administrative Officer and the Principal only; the server sends no flag to any other role. */
export interface GuardianResultsLimitDto {
  state: ResultLimitState;
  reason: string | null;
  letterRef: string | null;
  /** Who set it (the Principal who approved) or who proposed it (the office). */
  by: string | null;
  at: number | null;
  /** The open approvals request for `proposed_limit` and `proposed_restore`. */
  requestId: string | null;
  requestNo: string | null;
}

/** PUT /students/:sid/guardians/:gid/results-limit: the office (or the Principal, who then goes to a Trustee) proposes. The Principal or Trustee approves in Approvals. */
export interface ResultsLimitInputDto {
  /** true: no access to results; false: restore access. */
  blocked: boolean;
  /** 10 to 200 characters. */
  reason: string;
  /** Reference of the written instruction, up to 60 characters. */
  letterRef?: string;
  clientRequestId: string;
}

export interface ResultsLimitResultDto {
  guardianId: string;
  limit: GuardianResultsLimitDto;
  /** Who decides: the Principal, or a Trustee when the Principal proposed it. */
  to: 'Principal' | 'Trustee';
  /** "Sent to the Principal (REQ-0318)." */
  message: string;
  /** "No guardian can receive results for Aarav Sharma." when this limit would leave nobody to receive them; null otherwise. A warning, never an error. */
  warning: string | null;
  duplicate: boolean;
}

/* ---------- c12: Home cards ---------- */

export interface ResultsHomePrincipalDto {
  /** Publish requests waiting for the Principal. */
  awaiting: number;
  scheduled: number;
  held: number;
  /** Open re-checks past the reply time over the school. */
  overdueRechecks: number;
}

export interface ResultsHomeCellDto {
  examId: string;
  examName: string;
  /** Classes locked and not published (Not published or Withdrawn). */
  toPublish: number;
  awaiting: number;
  scheduled: number;
  overdueRechecks: number;
  /** Seen by parents, over the published classes of the exam. */
  seenPercent: number | null;
}

export interface ResultsHomeClassTeacherDto {
  examId: string;
  examName: string;
  divisionId: string;
  divisionLabel: string;
  /** Students whose result nobody has acknowledged and who were not informed. */
  notAcknowledged: number;
}

export interface ResultsHomeSubjectTeacherDto {
  /** Open re-check requests of the caller's division-subjects. */
  rechecksOpen: number;
  overdue: number;
  /** Subjects of locked divisions with no remark written yet and not published (information only). */
  remarksToWrite: number;
}

/** GET /home: the figures of the Home cards by the caller's role. A block is null when the caller does not get that card. A parent's "New result" card reads `ResultsFamilyListDto.newCount`. */
export interface ResultsHomeDto {
  principal: ResultsHomePrincipalDto | null;
  cell: ResultsHomeCellDto | null;
  classTeachers: ResultsHomeClassTeacherDto[];
  subjectTeacher: ResultsHomeSubjectTeacherDto | null;
}

/* ---------- jobs, exports ---------- */

/** POST /jobs/run: "Run results jobs now". Releases the scheduled publishes that are due, holds the ones a marks change stopped, alerts the exam cell about overdue re-checks and releases the held WhatsApp and SMS copies. Each runs once (idempotent). */
export interface ResultsJobsResultDto {
  message: string;
  /** Scheduled publications published in this run. */
  released: number;
  /** Scheduled publications held because a marks change is waiting. */
  held: number;
  /** Overdue re-check alerts sent (one per exam cell member and day). */
  overdueAlerts: number;
  /** Held WhatsApp and SMS copies released. */
  copiesReleased: number;
}

/** POST /export. `summary` (per class: students, average, below pass, published, seen, acknowledged), `class_sheet` (per division: students with marks and grades, staff with names only), `tracker`, `rechecks` (the re-check log), `corrections` (the marks-corrected log). `print` writes the audit event of a printed page and returns no file. */
export interface ResultsExportInputDto {
  kind: ResultsExportKind;
  examId?: string;
  classId?: string;
  /** `class_sheet` and `tracker`. */
  divisionId?: string;
  /** `corrections`. */
  publicationId?: string;
  format: 'csv' | 'print';
  clientRequestId: string;
}
