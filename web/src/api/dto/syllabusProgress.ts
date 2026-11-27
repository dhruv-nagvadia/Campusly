/**
 * Flow 14c-2 contract: ticks of topics and chapters, progress per division-subject, the teacher's "My syllabus" (c7), progress by class and
 * subject with the behind-schedule status (c8), the division-subject detail with office corrections (c9), the coverage report and CSV
 * exports (c10), lag alerts and the daily check, Home cards and the Trust overview (c15).
 * Dates are yyyy-mm-dd, times HH:MM, `at` fields are epoch milliseconds. Every read carries `can` flags and a `readOnlyReason`.
 * Shared shapes (OutcomeDto, SyllabusChangeDto, SyllabusProgressDto, PlanChapterStatus, NodeStatus, YearStatusKey, TermChoiceDto) come from
 * ./syllabus. Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14c-syllabus.md (R15 to R23, R30, R36 and section 19 "as written").
 * Lesson plans, their review, the settings page and the plan reminders are 14c-3 (./lessonPlans): the fields that depend on them were `null` or 0 in
 * 14c-2 and are filled by 14c-3 (a few optional fields were added, marked "14c-3" below; section 20 of the brief lists every change).
 */
import type { LessonPlanCountDto, LessonPlanGlanceDto, NodeStatus, OutcomeDto, PlanChapterStatus, SyllabusChangeDto, SyllabusProgressDto, YearStatusKey } from './syllabus';

/* ---------- figures (R20, R21, R22; one set per division-subject and date, never stored) ---------- */

/**
 * Status against the plan (R21). `behind` is lag 2 or more, `one_behind` lag 1, `on_track` lag 0, `ahead` lag below 0, `no_plan` when no
 * active chapter has a planned date (never counted as behind). A division-subject with no teacher allotted has no status (R16): it is in the
 * "No teacher allotted" list instead.
 */
export type ProgressStatusKey = 'no_plan' | 'behind' | 'one_behind' | 'on_track' | 'ahead';

/** The stage of a division-subject: `revision` when every active chapter is done, `no_chapters` when no active chapter is left. */
export type ProgressStage = 'teaching' | 'revision' | 'no_chapters';

/** The first chapter, in the division's order, that is neither done, Dropped nor excluded ("Now: Chapter 5 Linear equations"). */
export interface NowTeachingDto {
  chapterId: string;
  /** Running number of the chapter in the class syllabus. */
  number: number;
  name: string;
  unitName: string;
  plannedStart: string | null;
  plannedEnd: string | null;
}

/** `chaptersDone`, `chaptersActive` and `percent` (whole number, cut down) are the 14c-1 placeholder fields; the rest is new. */
export interface ProgressFiguresDto extends SyllabusProgressDto {
  /** Active chapters whose planned end is on or before the as-of date. */
  plannedByToday: number;
  /** `plannedByToday` over `chaptersActive`, whole percent, cut down. */
  plannedPercent: number;
  /** Active chapters that have both dates. */
  datedChapters: number;
  /** `plannedByToday` minus `chaptersDone` (may be negative). */
  lag: number;
  status: ProgressStatusKey;
  /** "Behind by 2", "1 behind", "On track", "Ahead", "No plan". */
  statusLabel: string;
  stage: ProgressStage;
  nowTeaching: NowTeachingDto | null;
  /** Latest completed-on date of a tick that is not undone; null when none. */
  lastTickOn: string | null;
  /** The date the figures are for (today unless the page asked for another). */
  asOf: string;
}

export interface TeacherRefDto {
  /** Staff id of the allotted teacher. */
  id: string;
  name: string;
}

/* ---------- ticks and the chapter list of one division-subject (c7 card, c9) ---------- */

export type TickKind = 'tick' | 'undo' | 'office_add' | 'office_undo';
/** Who made the tick: the allotted teacher, or the office (a correction with a reason). */
export type TickByKind = 'teacher' | 'office';

export interface TickEventDto {
  id: string;
  kind: TickKind;
  chapterId: string;
  chapterName: string;
  /** The topic, or null for the chapter as a whole (Done, or a chapter without topics). */
  topicId: string | null;
  topicName: string | null;
  /** The date the teaching was completed on (not the day it was recorded). */
  completedOn: string;
  by: string;
  byKind: TickByKind;
  /** When it was recorded. */
  at: number;
  /** The undo or correction reason (10 to 200 characters); null for a plain tick or a same-day undo. */
  reason: string | null;
  bySubstitute: boolean;
  /** The substitute's name when the proxy record of that date shows one, else null. */
  substituteName: string | null;
}

export interface ProgressTopicDto {
  topicId: string;
  name: string;
  status: NodeStatus;
  /** A tick that is not undone exists. */
  ticked: boolean;
  completedOn: string | null;
  markedBy: string | null;
  markedByKind: TickByKind | null;
  bySubstitute: boolean;
  substituteName: string | null;
  /** Undoing this tick needs a reason: it was recorded on an earlier day than today (R19). */
  undoNeedsReason: boolean;
}

export interface ProgressChapterDto {
  chapterId: string;
  /** Running number of the chapter in the class syllabus. */
  number: number;
  unitName: string;
  name: string;
  periods: number | null;
  /** `no_date`, `planned`, `in_progress` (some topics ticked), `done` (every active topic ticked). */
  status: PlanChapterStatus;
  plannedStart: string | null;
  plannedEnd: string | null;
  /** "Not for this division": left out of every figure. */
  excluded: boolean;
  /** Planned end is on or before the as-of date and the chapter is not done. */
  overdue: boolean;
  /** This is the "Now teaching" chapter. */
  isNow: boolean;
  /** Active topics in order. An empty list means the chapter counts as one topic: the only action is Done on the chapter. */
  topics: ProgressTopicDto[];
  /** Latest completed-on of the chapter's ticks when `status` is `done`, else null. */
  completedOn: string | null;
  /** Who ticked the last topic (the one that completed the chapter). */
  completedBy: string | null;
  completedByKind: TickByKind | null;
  /** Taught by a substitute (any tick of the chapter). */
  bySubstitute: boolean;
  /** Learning outcomes of the chapter (R23). */
  outcomes: OutcomeDto[];
  /** Undoing the chapter's ticks needs a reason (any tick to be undone was recorded on an earlier day). */
  undoNeedsReason: boolean;
  /** Ticks and undos of this chapter, newest first (the "activity list of the chapter"). */
  activity: TickEventDto[];
  can: {
    /** Done on the chapter, or tick a topic, is offered. False when done, Dropped, excluded or read only. */
    tick: boolean;
    /** Undo is offered (something to undo). */
    undo: boolean;
    /** The office may add or undo with a reason. */
    correct: boolean;
  };
}

/** A date on which the proxy record shows a substitute for the division and subject: lets the screen suggest "Taught by substitute". */
export interface SubstituteDayDto {
  date: string;
  substituteName: string;
}

export interface ProgressLimitsDto {
  /** A tick may be dated back at most this many days (setting `backDateDays`); the office is not limited. */
  backDateDays: number;
  reasonMin: number;
  reasonMax: number;
}

/** GET /divisions/:did/subjects/:sid/progress: c9, and the chapter list the c7 card opens. */
export interface ProgressDetailDto {
  divisionId: string;
  /** "7-B" */
  divisionLabel: string;
  classId: string;
  classLabel: string;
  subjectId: string;
  subjectName: string;
  stream: string;
  streamLabel: string | null;
  yearId: string;
  yearLabel: string;
  yearStatus: YearStatusKey;
  yearStart: string;
  /** The server's today. */
  today: string;
  /** `null` until a syllabus of the class is Published. */
  syllabusId: string | null;
  syllabusVersion: number | null;
  syllabusState: 'not_published' | 'published';
  teacher: TeacherRefDto | null;
  /** Null when not published, or no teacher is allotted (R16). */
  figures: ProgressFiguresDto | null;
  /** Active chapters in this division's order, then Dropped chapters are not listed (they are in `changes`). Excluded chapters are listed with `excluded`. */
  chapters: ProgressChapterDto[];
  /** All ticks and undos of the division-subject, newest first, up to 100 (the undo history the Coordinator reads). */
  activity: TickEventDto[];
  /** Syllabus change log, newest first (the same rows as the c2 change log). */
  changes: SyllabusChangeDto[];
  /** Dates in the dating-back window that have a substitute for this division and subject. */
  substituteDays: SubstituteDayDto[];
  limits: ProgressLimitsDto;
  can: {
    /** The caller is an allotted teacher and may tick and undo. */
    tick: boolean;
    /** The caller is the office (Coordinator in scope, Vice Principal, Principal) and may correct with a reason. */
    correct: boolean;
    /** CSV and print of the subject detail sheet. */
    export: boolean;
  };
  /** "Only the teacher of 7-B Maths ticks progress.", "This year is closed.", "This class is outside your section.", "No teacher allotted.", or null. */
  readOnlyReason: string | null;
}

/**
 * POST .../ticks: Done on a chapter (no `topicId`: ticks every active topic that is not ticked, in one group; a chapter without topics gets
 * one tick) or one topic. `completedOn` defaults to today.
 */
export interface TickInputDto {
  chapterId: string;
  topicId?: string;
  /** Not in the future, not before the year start, not more than `limits.backDateDays` before today. */
  completedOn?: string;
  bySubstitute?: boolean;
  /** Idempotency key: the same key sent twice is saved once (R36). */
  clientRequestId: string;
  /** When the teacher tapped, epoch ms (an offline queue sends it later). */
  clientTickedAt?: number;
}

/** POST .../ticks/undo: with `topicId` undoes that topic's tick; without it undoes every tick of the chapter that is not undone. */
export interface UndoTickInputDto {
  chapterId: string;
  topicId?: string;
  /** Required (10 to 200 characters) when any tick to undo was recorded on an earlier day. */
  reason?: string;
  clientRequestId: string;
}

/** POST .../ticks/correct: the office adds or undoes a tick for the teacher, always with a reason. */
export interface CorrectTickInputDto {
  chapterId: string;
  topicId?: string;
  action: 'add' | 'undo';
  /** For `add`: any date from the year start to today (the office is not limited by the dating-back days). */
  completedOn?: string;
  /** 10 to 200 characters. */
  reason: string;
  bySubstitute?: boolean;
  clientRequestId: string;
}

export interface TickResultDto {
  /** "Chapter 5 marked done." / "Topic ticked." / "Tick undone." / "Tick saved by the office." */
  message: string;
  /** The chapter became completed with this action. */
  chapterCompleted: boolean;
  /** The same `clientRequestId` was seen before: nothing changed, the earlier answer is returned (R36). */
  duplicate: boolean;
  /** The division-subject after the change, so the page needs no second read. */
  detail: ProgressDetailDto;
}

/* ---------- c7: my syllabus (teacher) ---------- */

export interface MineCardDto {
  divisionId: string;
  divisionLabel: string;
  classId: string;
  classLabel: string;
  subjectId: string;
  subjectName: string;
  stream: string;
  streamLabel: string | null;
  /** Null when no teacher is allotted (shown on the "My class" tab). */
  teacher: TeacherRefDto | null;
  syllabusId: string | null;
  syllabusState: 'not_published' | 'published';
  /** Null when not published or no teacher. */
  figures: ProgressFiguresDto | null;
  /** The "Now teaching" chapter with its topics for ticking on the card; null in Revision or when not published. */
  current: ProgressChapterDto | null;
  can: {
    /** The caller is allotted to this division-subject and the year allows ticks. */
    tick: boolean;
  };
  /** "Only the teacher of 7-B Maths ticks progress." on the My class tab, "This year is closed.", or null. */
  readOnlyReason: string | null;
}

export interface MyClassDto {
  divisionId: string;
  divisionLabel: string;
  classLabel: string;
  /** Every subject of the division, read only unless the caller is also allotted. */
  items: MineCardDto[];
}

export interface MineDto {
  yearId: string;
  yearLabel: string;
  yearStatus: YearStatusKey;
  today: string;
  /** The caller's own division-subjects. */
  items: MineCardDto[];
  /** The class teacher's own division (second tab "My class"); null for anyone who is not a class or co-class teacher. */
  myClass: MyClassDto | null;
  backDateDays: number;
  /** "You have no subject allotted yet." when `items` is empty, else null. */
  reason: string | null;
  /** "This year is closed." or "Ticks start when the year starts.", else null. */
  readOnlyReason: string | null;
  /**
   * 14c-3: the caller's own lesson plan at a glance, for the "Lesson plan" button and banner on c7. Null when the caller is not asked for lesson
   * plans (setting None, a section the setting leaves out, the Principal, the Vice Principal, the Administrative Officer, no allotment): the page
   * then draws no lesson plan link. Optional in the type so the 14c-2 mock compiles until the backend sends it; the 14c-3 backend always sends it.
   */
  lessonPlan?: LessonPlanGlanceDto | null;
}

/* ---------- c8: progress by class and subject ---------- */

export type ProgressStatusFilter = 'all' | 'behind' | 'one_behind' | 'on_track' | 'ahead' | 'no_plan';

export interface ProgressRowDto {
  divisionId: string;
  divisionLabel: string;
  classId: string;
  classLabel: string;
  /** Class group id of the planner filter. */
  groupId: string;
  subjectId: string;
  subjectName: string;
  stream: string;
  streamLabel: string | null;
  teacher: TeacherRefDto;
  /** The teacher is away today (approved leave): no lag alert goes to them, the row still shows (R30). */
  teacherAway: boolean;
  figures: ProgressFiguresDto;
}

/** A division-subject with a Published syllabus and no allotted teacher (R16): listed apart, never behind. */
export interface NoTeacherRowDto {
  divisionId: string;
  divisionLabel: string;
  classId: string;
  classLabel: string;
  subjectId: string;
  subjectName: string;
  stream: string;
  streamLabel: string | null;
  /** Active chapters, and how many have both dates. */
  chapters: number;
  datedChapters: number;
}

export interface ProgressClassChipDto {
  classId: string;
  classLabel: string;
  groupId: string;
  /** Rows of the class that are "Behind by 2 or more" (R21: rows that are only "1 behind" do not count). */
  behind: number;
  rows: number;
  /** "3 behind" or "on track". */
  label: string;
}

export interface ProgressTilesDto {
  /** Syllabus covered: sum of chapters done over sum of active chapters, rows with a plan only (R22). */
  covered: { done: number; active: number; percent: number };
  /** Planned by now: sum of planned-by-today over the same total. */
  planned: { planned: number; active: number; percent: number };
  /** Rows with lag of 2 or more. */
  behind: number;
  /** Rows with no dates (`no_plan`). */
  plansMissing: number;
  /** Division-subjects in the `noTeacher` list. */
  noTeacher: number;
  /**
   * Lesson plans of the week most recently due, submitted or approved out of required, over the caller's scope (R22), with the number waiting for
   * the caller. 14c-3 fills it; null when the school does not ask for lesson plans (setting None) or the year is not Current.
   */
  lessonPlans: LessonPlanCountDto | null;
}

export interface ChoiceDto {
  id: string;
  label: string;
}

export interface ProgressFilterOptionsDto {
  groups: ChoiceDto[];
  classes: ChoiceDto[];
  subjects: ChoiceDto[];
  teachers: ChoiceDto[];
}

/** GET /progress: c8. Rows are sorted by lag, largest first, then class, division, subject; the page may re-sort. */
export interface ProgressBoardDto {
  yearId: string;
  yearLabel: string;
  yearStatus: YearStatusKey;
  /** Server today, and the date the figures are for. */
  today: string;
  asOf: string;
  yearStart: string;
  tiles: ProgressTilesDto;
  classChips: ProgressClassChipDto[];
  rows: ProgressRowDto[];
  noTeacher: NoTeacherRowDto[];
  filters: ProgressFilterOptionsDto;
  /** "Your scope: Classes 6 to 8" for a Coordinator or Section Head, else null. */
  scopeLine: string | null;
  /** The last daily check, for the line "Last check 20 Oct 16:00: 4 behind"; null when none ran. */
  lastCheck: SyllabusRunDto | null;
  can: { export: boolean; runCheck: boolean };
  /** "Trustees can read the syllabus but not change it." for a Trustee, else null. */
  readOnlyReason: string | null;
}

/* ---------- c10: coverage report and exports ---------- */

export interface CoverageTotalDto {
  /** Null for the grand total. */
  classId: string | null;
  /** "Class 7", or "Whole school". */
  label: string;
  rows: number;
  chaptersDone: number;
  chaptersActive: number;
  percent: number;
  plannedByToday: number;
  plannedPercent: number;
  /** Rows with lag of 2 or more. */
  behind: number;
}

/** GET /report: the "Syllabus coverage" report of section 6 (one row per division-subject, totals per class, school name and date). */
export interface CoverageReportDto {
  schoolName: string;
  yearLabel: string;
  asOf: string;
  generatedAt: number;
  generatedBy: string;
  /** Human lines of the active filters ("Class 7", "Behind by 2 or more") for the print header; empty when none. */
  filterLines: string[];
  rows: ProgressRowDto[];
  classTotals: CoverageTotalDto[];
  total: CoverageTotalDto;
  noTeacher: NoTeacherRowDto[];
  filters: ProgressFilterOptionsDto;
  can: { export: boolean };
  /** "Trustees can read the syllabus but not change it." is not shown here (a Trustee may export); null unless the school is frozen. */
  readOnlyReason: string | null;
}

/** POST /report/export, POST /divisions/:did/subjects/:sid/progress/export, POST /syllabi/:sid/export: each writes an audit event. */
export interface ExportInputDto {
  /** `print` writes the audit event for a printed sheet and returns no file. */
  format: 'csv' | 'print';
  clientRequestId: string;
}

export interface ReportExportInputDto extends ExportInputDto {
  classId?: string;
  divisionId?: string;
  subjectId?: string;
  teacherId?: string;
  status?: ProgressStatusFilter;
  asOf?: string;
}

export interface ExportResultDto {
  fileName: string;
  /** The CSV text; null for `print`. */
  csv: string | null;
  /** "Report exported. 84 rows." */
  message: string;
}

/* ---------- alerts and the daily check (R30, brief 3.9) ---------- */

export type SyllabusAlertKind = 'teacher_lag' | 'principal_lag' | 'daily_summary' | 'plan_reminder_1' | 'plan_reminder_2' | 'plan_not_submitted';

export interface SyllabusAlertDto {
  id: string;
  kind: SyllabusAlertKind;
  /** Null for a daily summary and for plan alerts. */
  divisionId: string | null;
  divisionLabel: string | null;
  classLabel: string | null;
  subjectId: string | null;
  subjectName: string | null;
  personId: string;
  personName: string;
  /** "Teacher", "Principal", "Coordinator" ... */
  personRole: string;
  /** The lag when the alert was queued (the number of division-subjects for a daily summary); null for plan alerts. */
  lag: number | null;
  /** The text sent. */
  message: string;
  queuedAt: number;
  sentAt: number | null;
  /** 14c-3: the Monday of the plan week for `plan_reminder_1`, `plan_reminder_2` and `plan_not_submitted`; null for lag alerts and summaries. Optional so the 14c-2 mock compiles. */
  week?: string | null;
}

/** GET /alerts?from=&to=&kind=&classId=: newest first. There is no accept or acknowledge action in this release. */
export interface SyllabusAlertListDto {
  items: SyllabusAlertDto[];
  total: number;
  /** Counts by kind inside the date range. */
  counts: Partial<Record<SyllabusAlertKind, number>>;
  from: string;
  to: string;
  readOnlyReason: string | null;
}

export interface CheckRowRefDto {
  divisionLabel: string;
  classLabel: string;
  subjectName: string;
}

export type CheckTrigger = 'system' | 'person';

/**
 * One run of the daily check, one per teaching day. 14c-3: `remindersSent` and `notSubmittedSent` are no longer 0; they are the number of
 * `plan_reminder_1` and `plan_reminder_2`, and of `plan_not_submitted` alerts of that date (derived from the alert rows, so a reminder released at
 * 12:00 and a notice released at 18:00 raise the counts of that day's run even though the lag part ran at 16:00).
 */
export interface SyllabusRunDto {
  id: string;
  /** The day the run was for. */
  date: string;
  runAt: number;
  triggeredBy: CheckTrigger;
  /** "System", or the person who pressed Run the check now. */
  triggeredByName: string;
  rowsChecked: number;
  behind: number;
  alertsSent: number;
  summariesSent: number;
  remindersSent: number;
  notSubmittedSent: number;
  /** Division-subjects with no teacher allotted (left out of the check). */
  noTeacher: CheckRowRefDto[];
  /** Division-subjects with a teacher and no planned dates. */
  noPlan: CheckRowRefDto[];
}

/** GET /check */
export interface SyllabusCheckDto {
  today: string;
  /** The daily check time of the settings (HH:MM). */
  checkTime: string;
  /** Today is a teaching day; the check does not run on a holiday. */
  workingDay: boolean;
  /** The check time has passed and today's run has not happened: the next read releases it. */
  dueNow: boolean;
  lastRun: SyllabusRunDto | null;
  /** Most recent runs, newest first, up to 14. */
  recent: SyllabusRunDto[];
  can: { run: boolean };
  /** "Only the Principal or the Vice Principal runs the check." or null. */
  readOnlyReason: string | null;
  /**
   * 14c-3: the lesson plan side of the check. Null when the school does not ask for lesson plans (setting None). Optional so the 14c-2 mock
   * compiles; the 14c-3 backend always sends it.
   */
  lessonPlans?: CheckLessonPlansDto | null;
}

/** The plan week most recently due, its counts, and the next reminder or notice that will go out. */
export interface CheckLessonPlansDto {
  week: string;
  weekLabel: string;
  required: number;
  /** Submitted plus Approved. */
  submitted: number;
  notSubmitted: number;
  /** The next reminder or notice that is still ahead (first reminder, second reminder, not-submitted notice), else null. `text` reads "Second reminder: Sat 31 Oct, 12:00". */
  next: { kind: 'plan_reminder_1' | 'plan_reminder_2' | 'plan_not_submitted'; at: number; text: string } | null;
  /** A reminder or notice whose time has passed has not been released yet: the next read or "Run the check now" releases it. */
  dueNow: boolean;
}

/** What one press of "Run the check now" sent (14c-3). */
export interface CheckSentDto {
  alerts: number;
  summaries: number;
  reminders: number;
  notSubmitted: number;
}

/** POST /check/run */
export interface CheckRunResultDto {
  /** "Check done. 2 alerts sent." or "Check done. No new alerts." (14c-3: the count includes reminders and not-submitted notices, "Check done. 2 alerts and 5 reminders sent.") */
  message: string;
  run: SyllabusRunDto;
  /** 14c-3: what this press sent; all 0 when nothing was due. Optional so the 14c-2 mock compiles; the 14c-3 backend always sends it. */
  sent?: CheckSentDto;
}

/* ---------- c15: Home cards and the Trust overview ---------- */

export interface HomeNowDto {
  divisionId: string;
  divisionLabel: string;
  subjectId: string;
  subjectName: string;
  /** Null in Revision. */
  chapterId: string | null;
  chapterName: string | null;
  stage: ProgressStage;
  status: ProgressStatusKey;
  statusLabel: string;
}

/** GET /home: what the Home page cards need, one small read. `kind` says which card the caller gets. */
export interface SyllabusHomeDto {
  kind: 'teacher' | 'leader' | 'none';
  /** Teacher card "Syllabus now": one line per own division-subject with a Published syllabus. */
  now: HomeNowDto[];
  /** Leader cards: "Syllabus covered X%, behind N". Null for a teacher. */
  leader: {
    coveredPercent: number;
    plannedPercent: number;
    behind: number;
    plansMissing: number;
    /** Principal hint "Syllabus not published for N class-subjects" (Q38); null for everyone else. */
    unpublished: number | null;
  } | null;
  /**
   * Lesson plan cards ("Plans to review", "Lesson plan due"). 14c-3 fills it. Null when the school does not ask for lesson plans, for a Trustee, for
   * a year that is not Current, and for a person who is neither asked for a plan nor a reviewer.
   */
  lessonPlans: HomeLessonPlansDto | null;
}

export interface HomeLessonPlansDto {
  /** Leaders: Submitted plans waiting for this person to decide, over every week of the year (own plan not counted); null for a teacher. */
  toReview: number | null;
  /** The due date of the caller's next plan to send (the `mine` week); null when nothing is due (the plan is Submitted or Approved, On leave, no plan asked). */
  dueOn: string | null;
  /** The caller's own plan at a glance (a teacher, or a Coordinator or Section Head who teaches); null when the caller sends none. Optional so the 14c-2 mock compiles. */
  mine?: LessonPlanGlanceDto | null;
}

export interface TrustSyllabusSchoolDto {
  schoolId: string;
  schoolName: string;
  board: string;
  yearLabel: string;
  coveredPercent: number;
  plannedPercent: number;
  behind: number;
  plansMissing: number;
  noTeacher: number;
  /** 14c-3: the school's lesson plans of the week most recently due (whole school); null when the school does not ask for them. `toReview` is 0 for a Trustee. */
  lessonPlans: LessonPlanCountDto | null;
}

/** GET /trust/syllabus: one card per school the Trustee may open; each opens c8 of that school, read only. */
export interface TrustSyllabusDto {
  schools: TrustSyllabusSchoolDto[];
  /** "No school of the Trust has a published syllabus yet." when empty, else null. */
  reason: string | null;
}
