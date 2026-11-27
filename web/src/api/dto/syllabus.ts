/**
 * Flow 14c-1 contract: syllabus planner, syllabus editor (units, chapters, topics, outcomes), start / import / board template / copy,
 * planned dates per division with "Spread evenly", plan locks and date-change requests, and the syllabus settings.
 * Dates are yyyy-mm-dd, times HH:MM, `at` fields are epoch milliseconds. Every read carries `can` flags and a `readOnlyReason`.
 * Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14c-syllabus.md (sections 3, 4, 11, 12 and 18 "as written").
 * Ticks, progress, alerts, reports (14c-2) are in ./syllabusProgress and lesson plans (14c-3) in ./lessonPlans; only the small lesson plan shapes the
 * progress DTOs need are here (`LessonPlanWeekState`, `LessonPlanCountDto`, `LessonPlanGlanceDto`).
 */

export type SyllabusStatus = 'draft' | 'published';
/** A class subject with no syllabus yet is `none`. */
export type SyllabusState = 'none' | SyllabusStatus;
export type SyllabusSource = 'manual' | 'import' | 'template' | 'copy';
/** Active, or Dropped (a chapter or topic with a tick is dropped, never deleted). */
export type NodeStatus = 'active' | 'dropped';
export type YearStatusKey = 'upcoming' | 'current' | 'closed';

/** Counts of a syllabus tree. */
export interface SyllabusCountsDto {
  units: number;
  chapters: number;
  topics: number;
  outcomes: number;
}

export interface SyllabusTotalsDto extends SyllabusCountsDto {
  /** Sum of planned periods of the active chapters. */
  periods: number;
}

/** Limits the pages show as counters and the server enforces (brief 3.3, R5, R8, Q27). */
export interface SyllabusLimitsDto {
  units: number;
  chapters: number;
  topicsPerChapter: number;
  outcomesPerChapter: number;
  nameMax: number;
  outcomeTextMax: number;
  outcomeCodeMax: number;
  periodsMax: number;
  reasonMin: number;
  reasonMax: number;
  importRows: number;
  importMb: number;
}

/** Placeholder for 14c-2: the planner and plan rows carry `progress: null` until ticks exist. */
export interface SyllabusProgressDto {
  chaptersDone: number;
  chaptersActive: number;
  /** Whole percent, cut down. */
  percent: number;
}

export interface TermChoiceDto {
  id: string;
  name: string;
}

/* ---------- settings (c13 page, read by c6 for the finish date) ---------- */

export type LessonPlanScope = 'all' | 'sections' | 'none';
export type SectionKey = 'pre_primary' | 'primary' | 'middle_secondary' | 'senior_secondary';
export type PlanFrequency = 'weekly' | 'chapter';

export interface SyllabusSettingsDto {
  lessonPlansFor: LessonPlanScope;
  /** Used only when `lessonPlansFor` is `sections`. */
  sections: SectionKey[];
  /** `chapter` is stored but refused by the server in the first cut (D8): the page shows it disabled. */
  planFrequency: PlanFrequency;
  /** ISO weekday 1 (Monday) to 7 (Sunday) and `HH:MM`. */
  dueDay: number;
  dueTime: string;
  firstReminderDay: number;
  firstReminderTime: string;
  secondReminderTime: string;
  /** Chapters 1 to 20. */
  teacherLagLevel: number;
  /** Chapters, more than the teacher level, up to 30. */
  principalLagLevel: number;
  /** Days 1 to 30. */
  alertRepeatDays: number;
  dailyCheckTime: string;
  /** The date "Spread evenly" ends on; inside the Current year. */
  plannedFinish: string;
  /** A tick may be dated back at most this many days, 0 to 30. */
  backDateDays: number;
}

/* ---------- lesson plan shapes shared with the progress DTOs (14c-3; the lesson plan DTOs are in ./lessonPlans) ---------- */

/**
 * The week state of one teacher (brief 3.6): `waiting` nothing sent and the due time has not passed ("Not due yet"); `draft` saved and not sent
 * (before the due time; after it the state is `not_submitted`); `submitted`, `approved`, `returned`; `not_submitted` the due time passed and nothing
 * was sent; `on_leave` approved leave on every teaching date of the week; `not_required` the school, the section or the role does not ask for a plan,
 * or the teacher has no period that week; `no_school` the week has no teaching dates. "Late" is a flag next to the state, never a state.
 */
export type LessonPlanWeekState = 'waiting' | 'draft' | 'submitted' | 'approved' | 'returned' | 'not_submitted' | 'on_leave' | 'not_required' | 'no_school';

/** "Lesson plans this week" for a scope: the week most recently due. `submitted` is Submitted plus Approved, `required` excludes On leave and Not required. */
export interface LessonPlanCountDto {
  week: string;
  /** "Week of 19 Oct 2026" */
  weekLabel: string;
  submitted: number;
  required: number;
  /** Submitted plans the caller may decide, over every week of the year (0 for a Trustee). */
  toReview: number;
}

/** The caller's own plan at a glance (the c7 banner and the Home card). */
export interface LessonPlanGlanceDto {
  week: string;
  weekLabel: string;
  state: LessonPlanWeekState;
  late: boolean;
  dueDate: string;
  /** "Due Saturday 18:00" */
  dueText: string;
}

export interface SyllabusSettingsInputDto extends SyllabusSettingsDto {
  /** Send true again after `CONFIRM_REQUIRED` (hiding Lesson plan, changing frequency). */
  confirm?: boolean;
}

export interface SyllabusSettingsResultDto {
  settings: SyllabusSettingsDto;
  /** False until the Principal has saved: the page says "Using standard settings." */
  saved: boolean;
  updatedBy: string | null;
  updatedAt: number | null;
  /** The default planned finish date of this year (last working day of February), for the "reset" link. */
  plannedFinishDefault: string;
  yearStart: string;
  yearEnd: string;
  can: { edit: boolean };
  readOnlyReason: string | null;
  /** Plain-language lines that follow from the values. */
  preview: string[];
}

/* ---------- planner (c1) ---------- */

export interface PlannerDivisionDto {
  divisionId: string;
  /** "7-B" */
  label: string;
  /** The allotted subject teacher on today's date, or null: "No teacher allotted". */
  teacherName: string | null;
  /** `not_published` until the syllabus is Published; `no_plan` when no active chapter has a date. */
  planState: 'not_published' | 'no_plan' | 'planned';
  locked: boolean;
}

export interface PlannerSubjectDto {
  subjectId: string;
  subjectName: string;
  /** Stream key of Classes 11 and 12, else "". */
  stream: string;
  streamLabel: string | null;
  /** Null when `status` is `none`. */
  syllabusId: string | null;
  status: SyllabusState;
  counts: SyllabusCountsDto;
  source: SyllabusSource | null;
  /** File name, template title and edition, copied year / class / subject; null for `manual`. */
  sourceName: string | null;
  divisions: PlannerDivisionDto[];
  /** Always null in 14c-1. */
  progress: SyllabusProgressDto | null;
  can: { open: boolean; start: boolean };
  /** Why Start is not offered ("This class is outside your section."), else null. */
  readOnlyReason: string | null;
}

export interface PlannerClassDto {
  classId: string;
  /** "Class 7" */
  classLabel: string;
  board: string;
  groupId: string;
  subjects: PlannerSubjectDto[];
}

export interface PlannerDto {
  yearId: string;
  yearLabel: string;
  yearStatus: YearStatusKey;
  /** Class groups for the filter. */
  groups: { id: string; label: string }[];
  classes: PlannerClassDto[];
  tiles: { noSyllabus: number; draft: number; published: number };
  /** Date-change requests waiting for this caller to decide (0 for a teacher or a Trustee). */
  pendingRequests: number;
  /** "Your scope: Classes 6 to 8" for a Coordinator or Section Head, else null. */
  scopeLine: string | null;
  can: { build: boolean };
  readOnlyReason: string | null;
}

/** The place a syllabus lives in (class, stream, subject) and whether one exists: lets the editor route use ids of the class and subject. */
export interface SyllabusSlotDto {
  classId: string;
  classLabel: string;
  board: string;
  stream: string;
  streamLabel: string | null;
  subjectId: string;
  subjectName: string;
  yearId: string;
  yearLabel: string;
  yearStatus: YearStatusKey;
  syllabusId: string | null;
  status: SyllabusState;
  can: { start: boolean };
  readOnlyReason: string | null;
}

/* ---------- the syllabus tree (c2) ---------- */

export interface OutcomeDto {
  id: string;
  /** "LO-1" when the person left it blank. */
  code: string;
  text: string;
  /** Topics of the same chapter this outcome is linked to. */
  topicIds: string[];
}

export interface TopicDto {
  id: string;
  name: string;
  status: NodeStatus;
}

export interface ChapterDto {
  id: string;
  /** Running number across the whole syllabus (the screens also show "Unit 2, Chapter 3"). */
  number: number;
  name: string;
  /** Planned periods 1 to 99; null in a Draft until filled. */
  periods: number | null;
  status: NodeStatus;
  dropReason: string | null;
  droppedBy: string | null;
  droppedAt: number | null;
  topics: TopicDto[];
  outcomes: OutcomeDto[];
  /** Divisions that have a tick in this chapter (always 0 until 14c-2): decides the "kept in the history" warning. */
  divisionsWithProgress: number;
}

export interface UnitDto {
  id: string;
  number: number;
  name: string;
  termId: string | null;
  chapters: ChapterDto[];
}

export type SyllabusChangeKind =
  | 'added_chapter'
  | 'added_unit'
  | 'dropped_chapter'
  | 'renamed'
  | 'reordered'
  | 'topic_added'
  | 'topic_dropped'
  | 'periods_changed'
  | 'outcomes_changed'
  | 'published'
  | 'imported';

export interface SyllabusChangeDto {
  id: string;
  /** Version of the syllabus after the change. */
  version: number;
  kind: SyllabusChangeKind;
  detail: string;
  /** 10 to 200 characters for every change to a Published syllabus; null for Draft steps. */
  reason: string | null;
  by: string;
  at: number;
  divisionsWithProgress: number;
}

/** One line of the Publish checklist ("3 chapters have no planned periods"). */
export interface PublishProblemDto {
  code: 'NO_CHAPTERS' | 'CHAPTERS_WITHOUT_PERIODS' | 'DUPLICATE_NAME';
  message: string;
  /** Chapters to fix, for the links. */
  chapterIds: string[];
}

export interface SyllabusDetailDto {
  id: string;
  classId: string;
  classLabel: string;
  board: string;
  stream: string;
  streamLabel: string | null;
  subjectId: string;
  subjectName: string;
  yearId: string;
  yearLabel: string;
  yearStatus: YearStatusKey;
  status: SyllabusStatus;
  source: SyllabusSource;
  sourceName: string | null;
  /** 1, 2 ... one more for each saved change to the Published structure. */
  version: number;
  createdBy: string;
  createdAt: number;
  publishedBy: string | null;
  publishedAt: number | null;
  /** All units and chapters in order, Dropped ones included (the editor shows them in a separate section). */
  units: UnitDto[];
  totals: SyllabusTotalsDto;
  terms: TermChoiceDto[];
  limits: SyllabusLimitsDto;
  /** Divisions of the class with no teacher allotted for this subject ("7-B"). */
  divisionsNoTeacher: string[];
  /** Empty when the syllabus can be published; for a Published syllabus always empty. */
  publishProblems: PublishProblemDto[];
  /** Newest first; the change log tab. */
  changes: SyllabusChangeDto[];
  can: {
    /** Edit the whole tree (Draft). */
    editDraft: boolean;
    /** Save reasoned changes (Published). */
    change: boolean;
    publish: boolean;
    /** Delete a Draft. */
    delete: boolean;
  };
  /** "This class is outside your section.", "This year is closed.", or null. */
  readOnlyReason: string | null;
}

/** A topic, outcome, chapter or unit sent back by the editor. `id` is kept for existing nodes so ticks and dates survive a save. */
export interface OutcomeInputDto {
  id?: string;
  code?: string;
  text: string;
  /** Ids of existing topics of the same chapter. */
  topicIds?: string[];
  /** Names of topics of the same chapter that are new in this save (an import row, a template); the server links them by name. */
  topicNames?: string[];
}

export interface TopicInputDto {
  id?: string;
  name: string;
}

export interface ChapterInputDto {
  id?: string;
  name: string;
  periods?: number | null;
  topics: TopicInputDto[];
  outcomes: OutcomeInputDto[];
}

export interface UnitInputDto {
  id?: string;
  name: string;
  termId?: string | null;
  chapters: ChapterInputDto[];
}

export interface SyllabusStructureInputDto {
  units: UnitInputDto[];
  clientRequestId: string;
}

/** Counts after a save, with the message the page shows. */
export interface SyllabusSavedDto {
  message: string;
  totals: SyllabusTotalsDto;
  version: number;
}

/* ---------- start, copy, board template (c3, c5) ---------- */

export interface StartSyllabusInputDto {
  classId: string;
  /** "" for a class without streams. */
  stream: string;
  subjectId: string;
  /** `import` goes through the import endpoints. */
  source: 'manual' | 'copy' | 'template';
  fromSyllabusId?: string;
  templateId?: string;
  clientRequestId: string;
}

export interface SyllabusStartedDto {
  syllabusId: string;
  /** "Draft started with 12 chapters." */
  message: string;
  counts: SyllabusCountsDto;
}

export interface CopySourceDto {
  syllabusId: string;
  yearLabel: string;
  classLabel: string;
  streamLabel: string | null;
  subjectName: string;
  status: SyllabusStatus;
  /** Counts that would be copied (Dropped chapters and topics are left out). */
  counts: SyllabusCountsDto;
  /** Dropped chapters not copied, for the line "2 dropped chapters are not copied". */
  droppedLeftOut: number;
  /** Same board, class key, stream and subject (the previous-year default). */
  sameSlot: boolean;
}

export interface CopySourcesDto {
  items: CopySourceDto[];
  /** "There is no earlier syllabus to copy." when empty, else null. */
  reason: string | null;
}

export interface BoardTemplateRowDto {
  id: string;
  title: string;
  /** "2026-27" */
  edition: string;
  board: string;
  classLabel: string;
  subjectName: string;
  streamLabel: string | null;
  counts: SyllabusCountsDto;
  /** "Starter list. Confirm with a school before launch." */
  sourceNote: string;
}

export interface BoardTemplatesDto {
  items: BoardTemplateRowDto[];
  /** "No board template for CBSE Class 7 Mathematics yet." when empty, else null. */
  reason: string | null;
}

export interface BoardTemplateDetailDto extends BoardTemplateRowDto {
  /** Read-only tree preview, no ids, no dates. */
  units: UnitInputDto[];
}

/* ---------- import (c4) ---------- */

export interface ImportTemplateDto {
  fileName: string;
  csv: string;
}

/** The file is read in the browser: headings and rows (cell text, as typed) are posted. */
export interface ImportRequestDto {
  classId: string;
  stream: string;
  subjectId: string;
  fileName: string;
  headers: string[];
  rows: string[][];
}

export interface ImportCommitRequestDto extends ImportRequestDto {
  /** Used when a Draft already exists: replace it or add to it. */
  mode: 'replace' | 'add';
  clientRequestId: string;
}

export interface ImportRowErrorDto {
  /** Sheet row number (the header row is 1). */
  row: number;
  /** Column heading, or "Row" for an error of the whole row. */
  field: string;
  message: string;
}

export interface ImportPreviewDto {
  fileName: string;
  rowsRead: number;
  validRows: number;
  errorRows: number;
  errors: ImportRowErrorDto[];
  /** What the valid rows would make. */
  counts: SyllabusCountsDto;
  /** The parsed tree of the valid rows, for a read-only preview. */
  tree: UnitInputDto[];
  /** A Draft already exists for this class, stream and subject: the page asks Replace or Add. */
  existingDraftId: string | null;
  existingDraftCounts: SyllabusCountsDto | null;
  /** False when nothing valid can be imported or the syllabus is Published. */
  canImport: boolean;
  readOnlyReason: string | null;
}

export interface ImportCommitResultDto {
  syllabusId: string;
  /** "126 rows read, 120 imported as Draft, 6 left out." */
  message: string;
  rowsRead: number;
  imported: number;
  leftOut: number;
  counts: SyllabusCountsDto;
  /** The uploaded error rows with a Problem column; null when none were left out. */
  errorFile: { fileName: string; csv: string } | null;
}

/* ---------- publish and change a Published syllabus (c2) ---------- */

export interface PublishResultDto {
  /** "Syllabus published. 6 teachers told." */
  message: string;
  version: number;
  notifiedTeachers: number;
  /** "7-B" etc.: published anyway, no teacher yet (exception E2). */
  divisionsNoTeacher: string[];
}

/** One saved batch of changes to a Published syllabus; one reason covers the batch. */
export type SyllabusOpDto =
  | { op: 'add_unit'; name: string; termId?: string | null }
  | { op: 'add_chapter'; unitId: string; name: string; periods: number; topics?: string[]; outcomes?: OutcomeInputDto[]; toIndex?: number }
  | { op: 'rename'; target: 'unit' | 'chapter' | 'topic'; id: string; name: string }
  | { op: 'move'; target: 'unit' | 'chapter' | 'topic'; id: string; toIndex: number; toUnitId?: string }
  | { op: 'drop_chapter'; chapterId: string }
  | { op: 'add_topic'; chapterId: string; name: string }
  | { op: 'drop_topic'; topicId: string }
  | { op: 'set_periods'; chapterId: string; periods: number }
  | { op: 'set_outcomes'; chapterId: string; outcomes: OutcomeInputDto[] };

export interface SyllabusChangesInputDto {
  /** 10 to 200 characters. */
  reason: string;
  ops: SyllabusOpDto[];
  /** Send true again after `CONFIRM_REQUIRED` (dropping a chapter that divisions have progress in). */
  confirm?: boolean;
  clientRequestId: string;
}

/** `details` of `CONFIRM_REQUIRED` on a change that drops a chapter or topic with progress. */
export interface DropWarningDto {
  chapterId: string;
  chapterName: string;
  divisions: number;
}

export interface SyllabusChangesResultDto {
  /** "Changes saved. 4 teachers told." */
  message: string;
  version: number;
  notifiedTeachers: number;
  /** Chapters the change touched that have progress, for the "3 divisions completed this chapter" line. */
  touched: DropWarningDto[];
  /** Divisions whose chapters now run in a different order from their dates: "Please check the planned dates." */
  orderChangedDivisions: string[];
}

/* ---------- planned dates (c6) ---------- */

export type PlanChapterStatus = 'no_date' | 'planned' | 'in_progress' | 'done';

export interface PlanHistoryRowDto {
  by: string;
  at: number;
  oldStart: string | null;
  oldEnd: string | null;
  newStart: string | null;
  newEnd: string | null;
}

export interface PlanChapterDto {
  chapterId: string;
  /** Running number of the chapter in the class syllabus. */
  number: number;
  unitName: string;
  name: string;
  periods: number | null;
  /** Position in this division's order (starts as the class order). */
  order: number;
  /** "Not for this division". */
  excluded: boolean;
  excludeReason: string | null;
  start: string | null;
  end: string | null;
  /** A lock covers this chapter's term. */
  locked: boolean;
  /** `in_progress` and `done` stay unused until 14c-2 (ticks); the server answers `planned` or `no_date`. */
  status: PlanChapterStatus;
  completedOn: string | null;
  setBy: string | null;
  setAt: number | null;
  history: PlanHistoryRowDto[];
  /** The open date-change request for this chapter, if any. */
  openRequestId: string | null;
}

/** `capacity`: more periods planned than the timetable has before the finish date ("Shorten some chapters or confirm"). */
export type PlanWarningCode = 'holiday' | 'no_teaching' | 'exam' | 'overlap' | 'after_finish' | 'order_changed' | 'capacity';

export interface PlanWarningDto {
  /** Unique inside one answer ("holiday:ch_12:end"): the value sent back in `acknowledged`. */
  key: string;
  code: PlanWarningCode;
  chapterId: string | null;
  field: 'start' | 'end' | null;
  /** "12 Nov is Diwali. Move to 13 Nov?" */
  message: string;
  /** The next teaching date, for the one-tap fix; null when none applies. */
  suggestedDate: string | null;
}

export interface PlanCapacityDto {
  from: string;
  to: string;
  plannedPeriods: number;
  availablePeriods: number;
  periodsPerWeek: number;
  /** The subject has 0 periods in the timetable: "No periods in the timetable". */
  noPeriods: boolean;
  /** "100 periods planned, 74 available before 28 Feb. Shorten some chapters or confirm." or a plain "OK" line. */
  message: string;
  /** More periods planned than available. */
  short: boolean;
}

export type PlanLockState = 'none' | 'partial' | 'all';

export interface PlanLockDto {
  id: string;
  classId: string;
  subjectId: string;
  stream: string;
  /** Null: the whole year. */
  termId: string | null;
  termName: string;
  lockedBy: string;
  lockedAt: number;
}

export interface PlanDto {
  divisionId: string;
  /** "7-B" */
  divisionLabel: string;
  classId: string;
  classLabel: string;
  subjectId: string;
  subjectName: string;
  syllabusId: string;
  syllabusVersion: number;
  teacher: { id: string; name: string } | null;
  yearStart: string;
  yearEnd: string;
  /** The planned finish date of the settings. */
  finishDate: string;
  terms: TermChoiceDto[];
  /** Chapters in this division's order, Active only (Dropped chapters keep their dates and are not listed). */
  chapters: PlanChapterDto[];
  warnings: PlanWarningDto[];
  capacity: PlanCapacityDto;
  /** Locks on the class-subject. */
  locks: PlanLockDto[];
  /** Open (pending) requests of this division-subject. */
  requests: PlanRequestDto[];
  can: {
    /** Save dates directly. False when locked for a teacher (then `request` is true) or read only. */
    edit: boolean;
    spread: boolean;
    reorder: boolean;
    exclude: boolean;
    /** Raise a date-change request (the plan is locked and the caller is the teacher). */
    request: boolean;
    /** Lock or unlock (Coordinator in scope, Vice Principal, Principal). */
    lock: boolean;
    /** Approve or reject requests. */
    decide: boolean;
  };
  /** "Only the teacher of 7-B Maths sets these dates.", "No teacher allotted.", "This year is closed.", or null. */
  readOnlyReason: string | null;
}

export interface PlanChapterInputDto {
  chapterId: string;
  start: string | null;
  end: string | null;
  /** Position in this division's order. */
  order: number;
  excluded?: boolean;
  /** 10 to 200 characters, required when `excluded` is set true. */
  reason?: string;
}

export interface PlanSaveInputDto {
  chapters: PlanChapterInputDto[];
  /** Warning keys the person confirmed. */
  acknowledged: string[];
  /** True: check only, answer the warnings and save nothing. */
  dryRun?: boolean;
  clientRequestId: string;
}

export interface PlanSaveResultDto {
  /** "Dates saved." or "Checked. Nothing saved." */
  message: string;
  saved: boolean;
  plan: PlanDto;
}

export interface SpreadInputDto {
  /** Default: the later of today and the year start. */
  start?: string;
  /** Default: the planned finish date of the settings. */
  finish?: string;
  /** False: preview only. True: save the proposed dates. */
  apply: boolean;
  /** Warning keys confirmed (used with `apply`). */
  acknowledged?: string[];
  /** Other divisions of the same class and subject to spread in the same step ("spread all my divisions"). */
  alsoDivisionIds?: string[];
  clientRequestId: string;
}

export interface SpreadChapterDto {
  chapterId: string;
  name: string;
  periods: number | null;
  start: string;
  end: string;
  /** Teaching dates the chapter takes. */
  teachingDays: number;
  /** The dates before the spread, for the "was" column. */
  previousStart: string | null;
  previousEnd: string | null;
}

export interface SpreadDivisionDto {
  divisionId: string;
  divisionLabel: string;
  chapters: SpreadChapterDto[];
  /** Chapters left out because they are completed, Dropped or "Not for this division". */
  leftOut: number;
  warnings: PlanWarningDto[];
  capacity: PlanCapacityDto;
  /** Teaching dates between start and finish. */
  teachingDates: number;
}

export interface SpreadResultDto {
  /** "Dates saved for 7-A and 7-B." or "Preview: nothing saved." */
  message: string;
  applied: boolean;
  start: string;
  finish: string;
  divisions: SpreadDivisionDto[];
}

/* ---------- lock and date-change requests (c6) ---------- */

export interface PlanLockInputDto {
  classId: string;
  subjectId: string;
  stream: string;
  /** Null: the whole year. */
  termId: string | null;
  locked: boolean;
}

export interface PlanLockResultDto {
  message: string;
  /** The locks of the class-subject after the change. */
  locks: PlanLockDto[];
}

export type PlanRequestStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';

export interface PlanRequestDto {
  id: string;
  /** `PCR/26/0004` */
  number: string;
  divisionId: string;
  divisionLabel: string;
  classLabel: string;
  subjectId: string;
  subjectName: string;
  chapterId: string;
  chapterName: string;
  oldStart: string | null;
  oldEnd: string | null;
  newStart: string;
  newEnd: string;
  reason: string;
  raisedBy: { id: string; name: string };
  raisedAt: number;
  status: PlanRequestStatus;
  decidedBy: string | null;
  decidedAt: number | null;
  /** The decision note (required on Reject). */
  note: string | null;
  can: { withdraw: boolean; decide: boolean };
  /** Why Approve and Reject are disabled, else null. */
  readOnlyReason: string | null;
}

export interface PlanRequestListDto {
  items: PlanRequestDto[];
  total: number;
  counts: { pending: number; decided: number };
}

export interface PlanRequestInputDto {
  divisionId: string;
  subjectId: string;
  chapterId: string;
  start: string;
  end: string;
  /** 10 to 200 characters. */
  reason: string;
  clientRequestId: string;
}

export interface PlanRequestDecisionInputDto {
  decision: 'approve' | 'reject';
  /** 3 to 200 characters, required on reject. */
  note?: string;
}

export interface PlanRequestResultDto {
  /** "Request sent to the Coordinator." / "Approved: the dates changed." */
  message: string;
  request: PlanRequestDto;
}

/* ---------- the teacher's entry to c6 (until c7 exists) ---------- */

export interface MyPlanRowDto {
  divisionId: string;
  divisionLabel: string;
  classLabel: string;
  subjectId: string;
  subjectName: string;
  stream: string;
  /** Teachers see a syllabus only when Published; otherwise `not_published`. */
  syllabusState: 'not_published' | 'published';
  chapters: number;
  /** Active chapters that have both dates. */
  withDates: number;
  locked: boolean;
  openRequests: number;
  /** Always null in 14c-1. */
  progress: SyllabusProgressDto | null;
}

export interface MyPlansDto {
  items: MyPlanRowDto[];
  /** "You have no subject allotted yet." when empty, else null. */
  reason: string | null;
}
