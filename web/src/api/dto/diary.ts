/**
 * Flow 14b-I contract: the Diary rules, homework and classwork (post, edit, withdraw, seen figures), online submission and review, the
 * Coordinator overview and the parent Diary (Homework). Dates are yyyy-mm-dd, times HH:MM, `at` fields are epoch milliseconds.
 * No mobile number appears in any DTO of this file (guardians are named only).
 * Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14b-diary.md (sections 3.1 to 3.3, 4 HW1 to HW17, 11 screens b1 to b7 and b21, 12, 18).
 * Notes, templates, the behaviour log and the student page Notes tab (14b-II, 14b-III) are not in this file yet; the rules DTO already carries their
 * settings so the contract does not change later.
 */

export type HomeworkType = 'homework' | 'classwork';
/** "Edited" is not a status: it is the flag `edited` on the row (decision D5). */
export type HomeworkStatus = 'posted' | 'withdrawn';
export type HomeworkAttachmentKind = 'photo' | 'pdf' | 'voice' | 'link';
/** `submitted` waits for the teacher, `reviewed` is closed, `redo` was sent back with a remark. A student with no row is "Not submitted" (null). */
export type SubmissionStatus = 'submitted' | 'reviewed' | 'redo';
export type ReviewDecision = 'reviewed' | 'redo';
/** `mine` own homework, `class` every homework of the caller's own division(s) (class teacher), `school` everything in scope (leaders). */
export type HomeworkScope = 'mine' | 'class' | 'school';
export type NoteWriterRule = 'all_subject_teachers' | 'class_teachers_only';
export type NoteCategory = 'appreciation' | 'academic' | 'behaviour' | 'health' | 'general';
/** Parent card: `upcoming` "Due 14 Oct" (amber), `today` "Due today", `past` "Was due 14 Oct", `none` classwork. */
export type DueState = 'upcoming' | 'today' | 'past' | 'none';

export interface DiaryPersonDto {
  id: string;
  name: string;
}

/* ---------- rules (section 3.1, the rules card of b15) ---------- */

export interface DiaryRulesDto {
  /** Notes (14b-II): who may write. */
  noteWriters: NoteWriterRule;
  /** Notes (14b-II): categories that need a check before the parent sees the note. Appreciation and General are never allowed here. */
  approvalCategories: NoteCategory[];
  /** Whole school days 1 to 10 after which a Sent note with no acknowledgement is "not seen". */
  notSeenDays: number;
  /** Class number 1 to 12 from which "Students submit online" is offered, or null = Off. */
  onlineFromClass: number | null;
  /** Class number 1 to 12 from which homework is expected (the "No homework in 3 days" check). */
  homeworkFromClass: number;
  /** Homework items a day for a division, 1 to 20, or null = no limit (warn only, never blocks). */
  dailyLimit: number | null;
  /** Working days 1 to 10 without homework before a division is listed. */
  noHomeworkDays: number;
  /** Notes (14b-II): students in one note, 1 to 30. */
  maxStudentsPerNote: number;
  /** Attachments per homework, 1 to 10. */
  maxAttachments: number;
  /** File size limit in MB, 1 to 25. */
  maxFileMb: number;
  /** Voice note length in seconds, 15 to 300. */
  maxVoiceSec: number;
  /** Allowed file types, upper case ("JPG", "PNG", "PDF"). */
  allowedTypes: string[];
  /** Behaviour log switch (14b-III, Q10). */
  behaviourLogOn: boolean;
}

export interface DiaryRulesResultDto {
  rules: DiaryRulesDto;
  /** False until someone has saved: the page says "Using standard settings." */
  saved: boolean;
  updatedBy: string | null;
  updatedAt: number | null;
  /** Only the Principal and the Administrative Officer save. */
  can: { edit: boolean };
  /** "Only the Principal or the Administrative Officer can change these rules." for everyone else, else null. */
  readOnlyReason: string | null;
  /** Plain-language lines that follow from the values, for the preview block. */
  preview: string[];
}

/* ---------- the post form (b2) ---------- */

/** A division and subject the caller may post to (HW1): own allocation covering the date, or a substitution of that date. */
export interface HomeworkPairDto {
  divisionId: string;
  /** "7-A" */
  divisionLabel: string;
  /** Class number 1 to 12 of the division. */
  classNumber: number;
  subjectId: string;
  subjectName: string;
  /** The "Students submit online" tick is offered for this pair (class at or above the rule). */
  onlineAllowed: boolean;
  /** Students who would see it today (the number in "Posted to 38 students"). */
  studentCount: number;
  /** Homework items already posted today to this division (withdrawn not counted, classwork not counted). */
  postedToday: number;
  /** The caller covers this pair for the date (a substitution); it is open for that date only. */
  cover: boolean;
}

/** A period of the published timetable the caller may name on classwork. */
export interface HomeworkSlotDto {
  divisionId: string;
  subjectId: string;
  /** P1, P2 ... */
  slot: string;
  start: string;
  end: string;
  /** "P3 · 09:50 to 10:30" */
  label: string;
}

export interface HomeworkLimitsDto {
  titleMax: number;
  instructionsMax: number;
  attachments: number;
  fileMb: number;
  voiceSec: number;
  allowedTypes: string[];
  /** Classwork may be added for today or up to this many school days back (default 2). */
  classworkDaysBack: number;
  remarkMax: number;
  reasonMin: number;
  reasonMax: number;
}

export interface HomeworkOptionsDto {
  /** The date the options were built for (the query `date`, default today). */
  date: string;
  today: string;
  yearName: string | null;
  /** False when the caller has no pair, or the year is not Current. */
  canPost: boolean;
  /** "You are not allocated to a division yet." / "This year is closed.", else null. */
  postReason: string | null;
  pairs: HomeworkPairDto[];
  /** Periods of `date` for the caller's pairs (classwork only). */
  slots: HomeworkSlotDto[];
  /** The earliest `taughtOn` date allowed (today less the school days back). */
  taughtOnFrom: string;
  limits: HomeworkLimitsDto;
  dailyLimit: number | null;
}

/** A notice that does not stop the post ("5-A already has 3 homework items today.", "14 Oct is a holiday: Diwali"). */
export interface HomeworkWarningDto {
  /** `DAILY_LIMIT`, `DUE_HOLIDAY`, `DUE_SUNDAY` ... stable, machine readable. */
  code: string;
  message: string;
  /** The division it is about, when it is about one. */
  divisionId: string | null;
}

export interface HomeworkWarningsDto {
  warnings: HomeworkWarningDto[];
}

export interface HomeworkAttachmentDto {
  kind: HomeworkAttachmentKind;
  name: string;
  /** Bytes. The demo keeps the name and size, never the file. */
  size: number;
  /** Voice note only, seconds. */
  durationSec?: number;
  /** Link only, must start http:// or https://. */
  url?: string;
}

export interface HomeworkTargetDto {
  divisionId: string;
  subjectId: string;
}

export interface HomeworkInputDto {
  type: HomeworkType;
  /** One row is made per target; they share the title, text and attachments and one batch. */
  targets: HomeworkTargetDto[];
  /** 1 to 120 characters. */
  title: string;
  /** Up to 2,000 characters. */
  instructions?: string;
  /** Homework only: today or later, inside the year. */
  dueDate?: string;
  /** Classwork only: the day taught, today or up to 2 school days back (default today). */
  taughtOn?: string;
  /** Classwork only: a period of that day, makes "Missed in class" exact for period-wise divisions. */
  slot?: string;
  /** Homework only; ignored (refused) for a pair where it is not offered. */
  onlineSubmission: boolean;
  attachments: HomeworkAttachmentDto[];
  /** Idempotency key: a double tap returns the first result. */
  clientRequestId: string;
  /** Epoch ms on the device, for the later offline queue. */
  clientSubmittedAt?: number;
}

/** What may change on an edit (HW9): text, due date, attachments and, until a submission exists, the online tick. */
export interface HomeworkEditInputDto {
  title: string;
  instructions?: string;
  dueDate?: string;
  onlineSubmission: boolean;
  attachments: HomeworkAttachmentDto[];
}

export interface HomeworkPostedItemDto {
  id: string;
  divisionLabel: string;
  /** Students who could see it when posted. */
  students: number;
}

export interface HomeworkPostResultDto {
  items: HomeworkPostedItemDto[];
  /** "Posted to 38 students and their parents" (the counts of all divisions added). */
  message: string;
  warnings: HomeworkWarningDto[];
}

export interface HomeworkEditResultDto {
  id: string;
  message: string;
  /** True when the due date moved: "Homework due date changed" went out. */
  dueDateChanged: boolean;
}

/* ---------- list (b1) ---------- */

export interface HomeworkRowDto {
  id: string;
  type: HomeworkType;
  status: HomeworkStatus;
  divisionId: string;
  divisionLabel: string;
  subjectId: string;
  subjectName: string;
  title: string;
  /** Homework only. */
  dueDate: string | null;
  /** Classwork only. */
  taughtOn: string | null;
  postedAt: number;
  postedBy: DiaryPersonDto;
  /** The caller posted it (the "Mine" tab). */
  mine: boolean;
  /** Edited after posting (chip "Edited"). */
  edited: boolean;
  editedAt: number | null;
  attachmentCount: number;
  /** Online submission is on: the card shows submission figures, else "In notebook". */
  online: boolean;
  /** Students who could see it (the denominator of the figures). */
  students: number;
  seenCount: number;
  /** Whole percent, cut down: never 100 until every child has seen it; null when there are no students. */
  seenPercent: number | null;
  /** Students with a submission in any status; 0 when not online. */
  submitted: number;
  /** Submitted and waiting for the teacher (status `submitted`). */
  toReview: number;
  reviewed: number;
  redo: number;
  late: number;
}

export interface HomeworkTilesDto {
  /** Homework and classwork posted by the caller (or in scope) this week. */
  postedThisWeek: number;
  /** Submissions waiting for the caller's review. */
  toReview: number;
}

export interface HomeworkListDto {
  scope: HomeworkScope;
  tiles: HomeworkTilesDto;
  items: HomeworkRowDto[];
  total: number;
  page: number;
  pageSize: number;
  /** Divisions and subjects the caller may filter by, for the filter bar. */
  divisions: { id: string; label: string }[];
  subjects: { id: string; name: string }[];
  /** The "My class" tab is offered (class teacher or co-class teacher). */
  hasClassTab: boolean;
  can: { post: boolean };
  /** Why "Post homework" is not offered ("You are not allocated to a division yet."), else null. */
  postReason: string | null;
  /** "This year is closed." for a Closed year, else null. */
  readOnlyReason: string | null;
}

/* ---------- detail, submissions, review (b3, b4) ---------- */

export interface HomeworkHistoryDto {
  at: number;
  by: string;
  kind: 'edit' | 'withdraw';
  /** The content before the change. */
  before: { title: string; instructions: string; dueDate: string | null; attachments: HomeworkAttachmentDto[] };
  /** Withdraw reason. */
  reason: string | null;
}

export interface SubmissionSummaryDto {
  status: SubmissionStatus;
  late: boolean;
  submittedAt: number;
  fileCount: number;
  remark: string | null;
}

export interface HomeworkStudentRowDto {
  studentId: string;
  roll: number | null;
  name: string;
  seen: boolean;
  /** The guardian who opened it first ("Nirav Sharma"), no phone number. */
  seenBy: string | null;
  seenAt: number | null;
  /** Null = Not submitted (the tag "Pending"). */
  submission: SubmissionSummaryDto | null;
}

export interface HomeworkDetailDto extends HomeworkRowDto {
  instructions: string;
  attachments: HomeworkAttachmentDto[];
  /** "P3 · 09:50 to 10:30" for classwork that names a period. */
  slotLabel: string | null;
  /** "Done in the notebook; no online submission." for notebook homework and classwork, else null. */
  notebookNote: string | null;
  withdrawnReason: string | null;
  withdrawnBy: string | null;
  withdrawnAt: number | null;
  history: HomeworkHistoryDto[];
  /** The roll list: every student who could see it. */
  studentRows: HomeworkStudentRowDto[];
  /** Rows with status `submitted`, the number "Mark all as reviewed" would mark. */
  reviewAllCount: number;
  can: {
    edit: boolean;
    withdraw: boolean;
    review: boolean;
    reviewAll: boolean;
    /** The online tick may still be changed (no submission exists yet). */
    changeOnline: boolean;
  };
  readOnlyReason: string | null;
}

export interface SubmissionFileDto {
  name: string;
  size: number;
  kind: 'photo' | 'pdf';
}

export interface SubmissionHistoryDto {
  at: number;
  files: SubmissionFileDto[];
  /** The remark that came with the earlier decision, if any. */
  remark: string | null;
  status: SubmissionStatus;
}

export interface SubmissionDto {
  homeworkId: string;
  homeworkTitle: string;
  studentId: string;
  studentName: string;
  roll: number | null;
  files: SubmissionFileDto[];
  status: SubmissionStatus;
  late: boolean;
  submittedAt: number;
  uploadedBy: 'guardian' | 'student';
  /** The guardian's (or student's) name, no phone number. */
  uploadedByName: string;
  /** Up to 200 characters. */
  remark: string | null;
  reviewedBy: string | null;
  reviewedAt: number | null;
  history: SubmissionHistoryDto[];
  /** Neighbours in the roll list that have a submission, for "previous child" and "next child". */
  prevStudentId: string | null;
  nextStudentId: string | null;
  can: { review: boolean };
  /** "Withdrawn homework cannot be reviewed." / "Already reviewed." / "Teachers of other subjects can only read.", else null. */
  readOnlyReason: string | null;
}

export interface ReviewInputDto {
  studentId: string;
  decision: ReviewDecision;
  /** Up to 200 characters; required text is not forced (the teacher may leave it empty). */
  remark?: string;
}

export interface ReviewResultDto {
  /** "Reviewed" or "Asked to redo". */
  message: string;
  status: SubmissionStatus;
}

export interface ReviewAllInputDto {
  /** Default "Checked". */
  remark?: string;
}

export interface ReviewAllResultDto {
  /** "All submissions marked reviewed". */
  message: string;
  reviewed: number;
}

export interface WithdrawInputDto {
  /** 5 to 300 characters. */
  reason: string;
}

export interface WithdrawResultDto {
  message: string;
  /** Families told (only those that had opened it). */
  notified: number;
}

/** A CSV built on the server, the download is logged. */
export interface DiaryExportDto {
  fileName: string;
  csv: string;
}

/* ---------- overview (b5) and Home cards (b21) ---------- */

export interface OverviewDayDto {
  date: string;
  /** "Mon 14" */
  label: string;
}

export interface OverviewDivisionRowDto {
  divisionId: string;
  /** "7-A" */
  label: string;
  classNumber: number;
  /** Class is at or above `homeworkFromClass`: a division with no homework is listed only when this is true. */
  expected: boolean;
  /** Homework items (type homework only) posted on each of `days`, same order. */
  counts: number[];
  total: number;
}

export interface HomeworkOverviewTilesDto {
  postedIn5Days: number;
  /** Mean seen percent of the homework of the 5 days; null when none. */
  seenAveragePercent: number | null;
  /** Divisions expected to get homework with none in the last N working days. */
  noHomework: { count: number; divisions: string[] };
  /** Online submissions: submitted / expected, null when no online homework was posted. */
  online: { submitted: number; expected: number } | null;
}

export interface HomeworkOverviewDto {
  /** The last working day of the window (the query `date`, default today). */
  date: string;
  days: OverviewDayDto[];
  tiles: HomeworkOverviewTilesDto;
  byDivision: OverviewDivisionRowDto[];
  /** Latest homework of the window (page of `total`), with the teacher in `postedBy`. */
  latest: HomeworkRowDto[];
  total: number;
  page: number;
  pageSize: number;
  /** Classes the caller may filter by. */
  classes: { id: string; label: string }[];
  /** "Your scope: Classes 6 to 8" for a Coordinator or Section Head, else null. */
  scopeLine: string | null;
  /** Read only roles (Administrative Officer, Trustee): no export, no rules link. */
  can: { export: boolean; openRules: boolean };
  readOnlyReason: string | null;
}

export interface DiaryHomeDto {
  /** A teacher: submissions waiting for review (null for others). */
  homeworkToReview: number | null;
  /** Coordinator and Section Head: divisions with no homework in N working days (null for others). */
  divisionsWithNoHomework: number | null;
}

/* ---------- the parent Diary (b6, b7) ---------- */

export interface ParentDiaryChildDto {
  studentId: string;
  name: string;
  /** "5-A" */
  divisionLabel: string;
  /** Homework due today or later that has not been submitted or is notebook homework still due. */
  homeworkDue: number;
  /** Notes not acknowledged: always 0 until 14b-II. */
  newNotes: number;
}

export interface ParentDiaryDto {
  /** The login's own child first, then the others. */
  children: ParentDiaryChildDto[];
  /** "No child is linked to this mobile number. Ask the school office." when `children` is empty, else null. */
  emptyText: string | null;
}

export interface ParentSubmissionDto {
  status: SubmissionStatus;
  late: boolean;
  submittedAt: number;
  fileCount: number;
  /** The teacher's remark for Reviewed and Redo asked. */
  remark: string | null;
}

export interface ParentHomeworkItemDto {
  id: string;
  type: HomeworkType;
  /** The day the card is grouped under: `taughtOn` for classwork, the posted date for homework. */
  day: string;
  subjectName: string;
  teacherName: string;
  title: string;
  instructions: string;
  attachments: HomeworkAttachmentDto[];
  dueDate: string | null;
  dueState: DueState;
  taughtOn: string | null;
  postedAt: number;
  edited: boolean;
  editedAt: number | null;
  /** Classwork: the child was Absent or on Leave that day or period (HW14). Never the reason. */
  missedInClass: boolean;
  /** Online submission is on for this homework; false = "In notebook" (homework only). */
  online: boolean;
  /** This child has already been marked as having seen it; the page marks only items where this is false. */
  seen: boolean;
  submission: ParentSubmissionDto | null;
  /** The Submit photo button is offered. */
  canSubmit: boolean;
  /** Why not ("Reviewed", "This year is closed.", "Homework was withdrawn."), else null. */
  submitReason: string | null;
}

export interface ParentHomeworkListDto {
  studentId: string;
  childName: string;
  divisionLabel: string;
  yearName: string | null;
  /** Newest first. The page groups by `day`. */
  items: ParentHomeworkItemDto[];
  total: number;
  page: number;
  pageSize: number;
  /** "This year is closed." for a Closed year, else null. */
  readOnlyReason: string | null;
  /** Submission limits for the drawer (5 photos or 1 PDF, 10 MB each). */
  submitLimits: { photos: number; pdfs: number; fileMb: number };
}

export interface MarkSeenInputDto {
  studentId: string;
  homeworkIds: string[];
}

export interface MarkSeenResultDto {
  /** Newly marked (already seen items are ignored). */
  marked: number;
}

export interface SubmitHomeworkInputDto {
  studentId: string;
  files: SubmissionFileDto[];
  clientRequestId: string;
}

export interface SubmitHomeworkResultDto {
  /** "Photo uploaded. The teacher will review it." */
  message: string;
  status: SubmissionStatus;
  late: boolean;
}
