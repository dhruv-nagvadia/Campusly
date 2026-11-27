/**
 * Flow 14c-3 contract: the weekly lesson plan a teacher writes and sends (c11), the review list and the plan detail with approve, return,
 * reopen and "Approve all" (c12), the lesson plan sheet and the compliance file. The settings page and the daily check with plan reminders
 * and not-submitted notices (c13), the Home cards and the Trust numbers use the 14c-1 and 14c-2 DTOs, which gain the optional fields listed in
 * section 20 of the brief (`LessonPlanWeekState`, `LessonPlanCountDto` and `LessonPlanGlanceDto` live in ./syllabus, the check and Home shapes in
 * ./syllabusProgress).
 * Dates are yyyy-mm-dd, times HH:MM, `at` fields are epoch milliseconds. A **week** is always the Monday date of the week (`mondayOf`); any date
 * sent as `week` is moved to its Monday by the server. Every read carries `can` flags and a `readOnlyReason`.
 * Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14c-syllabus.md (3.6, 4 R24 to R29 and R32 to R35, 7, 11 screens c11 to c13,
 * 20 "as written").
 */
import type { LessonPlanWeekState, PlanChapterStatus, YearStatusKey } from './syllabus';
import type { ChoiceDto, NowTeachingDto, ProgressStatusKey, TeacherRefDto } from './syllabusProgress';

/* ---------- shared pieces ---------- */

/** The real status of a plan. `draft` is private to the teacher and has no version (Q26). */
export type LessonPlanStatus = 'draft' | 'submitted' | 'approved' | 'returned';

/** Why a line has "No class this week" (Q22). */
export type NoClassReason = 'exam' | 'revision_test' | 'activity_week' | 'other';

export type LessonPlanAction = 'submitted' | 'edited' | 'returned' | 'approved' | 'reopened';

export type LessonPlanWeekKind = 'earlier' | 'this' | 'next' | 'later';

/** The limits the form shows as counters and the server enforces. */
export interface LessonPlanLimitsDto {
  /** Topic, method, activity or aid, homework planned: 500 characters each. */
  textMax: number;
  /** Return and Reopen remark: 10 to 500 characters (an Approve remark is optional, up to 500). */
  remarkMin: number;
  remarkMax: number;
}

/** When the plan for a week is due and until when it can be written and sent (R26, R27, Q21). */
export interface LessonPlanDueDto {
  /** The due day: the day of the settings in the week before the plan's week (default Saturday). */
  date: string;
  time: string;
  /** "Due Saturday 18:00", and after the time "Was due Saturday 18:00". */
  text: string;
  passed: boolean;
  /** First day the plan can be started: the day after the previous plan's due day (6 days before this plan's due day). */
  opensOn: string;
  /** Last day a plan can be sent for the week = the last teaching date of the week; null when the week has no teaching dates. After it the plan is `WEEK_CLOSED`. */
  endsOn: string | null;
}

export interface LessonPlanHeaderDto {
  id: string;
  /** `LP/26/0012`, per school and year, never reused. */
  number: string;
  status: LessonPlanStatus;
  /** Null for a Draft. Every Submit and every save of a Submitted plan makes the next version (FR-31-08). */
  version: number | null;
  /** The first Submit came after the due time (a flag, not a status). */
  late: boolean;
  /** When the current version was sent; null for a Draft. */
  submittedAt: number | null;
  firstSubmittedAt: number | null;
  /** Who decided last, with the role ("Vice Principal"), and when. */
  reviewedBy: string | null;
  reviewerRole: string | null;
  reviewedAt: number | null;
  /** The version the decision was made on. */
  reviewedVersion: number | null;
  /** The Return or Reopen remark (shown at the top of a Returned plan) or the optional Approve remark. */
  remark: string | null;
  updatedAt: number;
}

/** One saved block of a plan: one division-subject. */
export interface LessonPlanLineDto {
  /** `${divisionId}:${subjectId}`, unique inside a plan. */
  key: string;
  divisionId: string;
  /** "7-B" */
  divisionLabel: string;
  classLabel: string;
  subjectId: string;
  subjectName: string;
  stream: string;
  streamLabel: string | null;
  /** Periods of the division-subject in the published timetable that week (Week A or B respected). */
  periods: number;
  chapterId: string | null;
  /** Running number of the chapter in the class syllabus. */
  chapterNumber: number | null;
  chapterName: string | null;
  unitName: string | null;
  topic: string;
  method: string;
  /** Activity or teaching aid; "" when blank. */
  activity: string;
  /** Homework planned; "" when blank. */
  homework: string;
  noClass: boolean;
  noClassReason: NoClassReason | null;
}

/** A chapter the teacher may pick for a block. */
export interface LessonPlanChapterChoiceDto {
  chapterId: string;
  number: number;
  unitName: string;
  name: string;
  /** `no_date`, `planned`, `in_progress` or `done` for this division. */
  status: PlanChapterStatus;
  plannedStart: string | null;
  plannedEnd: string | null;
  /** The chapter now being taught (first not done, not dropped, not excluded). */
  isNow: boolean;
  /** The first active topic not yet ticked, or the chapter's own name when it has no topics; what fills `topic` when the chapter is picked. */
  nextTopic: string;
}

/** A block of the form. When the form is read only `chapters` is empty and `prefilled` is false. */
export interface LessonPlanFormLineDto extends LessonPlanLineDto {
  /** True when the server suggested the chapter and topic and nothing is saved for this block yet (a new block, or a copy). */
  prefilled: boolean;
  syllabusState: 'published' | 'not_published';
  /** Chapter must be chosen to Submit: the syllabus is Published, has an active chapter and the block is not "No class this week". */
  chapterRequired: boolean;
  /** Active chapters in the division's order, "Not for this division" chapters left out. Empty when `syllabusState` is `not_published`. */
  chapters: LessonPlanChapterChoiceDto[];
}

export interface LessonPlanHistoryRowDto {
  id: string;
  /** The version the row belongs to; null for Returned, Approved and Reopened rows of no new version. */
  version: number | null;
  action: LessonPlanAction;
  by: string;
  /** "Teacher", "Coordinator", "Vice Principal", "Principal". */
  byRole: string;
  at: number;
  remark: string | null;
  /** The lines of that version (empty for a decision row). */
  lines: LessonPlanLineDto[];
}

/* ---------- c11: my lesson plan (teacher; also a Coordinator or Section Head who teaches) ---------- */

export interface LessonWeekChoiceDto {
  /** Monday. */
  week: string;
  /** "26 Oct to 1 Nov" */
  label: string;
  kind: LessonPlanWeekKind;
}

export interface MyWeekChoiceDto extends LessonWeekChoiceDto {
  /** The caller's state for that week; null when it is not worked out for a week not yet open. */
  state: LessonPlanWeekState | null;
}

export interface LessonPlanCopyDto {
  /** Copy last week is offered: the previous week has a plan of the caller (Submitted, Approved or Returned, or a Draft) and the form can be edited. */
  available: boolean;
  /** The week the copy would come from (the previous week that has a plan). */
  fromWeek: string | null;
  fromLabel: string | null;
  /** Why it is not offered: "Last week has no lesson plan to copy." / "This plan is read only."; null when available. */
  reason: string | null;
}

/** GET /lesson-plans/mine?week=&copyFrom=: one answer holds everything c11 shows. */
export interface MyLessonPlanDto {
  yearId: string;
  yearLabel: string;
  yearStatus: YearStatusKey;
  /** The server's today. */
  today: string;
  /** Monday of the week shown. Without `week` the server picks the first writable week (this week, then next) whose plan is not Submitted or Approved, else the next open week, else this week. */
  week: string;
  /** "Week of 26 Oct 2026" */
  weekLabel: string;
  weekKind: LessonPlanWeekKind;
  /** Next week (when open), this week and up to 10 earlier weeks that have teaching dates, newest first. */
  weeks: MyWeekChoiceDto[];
  prevWeek: string | null;
  nextWeek: string | null;
  state: LessonPlanWeekState;
  /** The first Submit came after the due time. */
  late: boolean;
  due: LessonPlanDueDto;
  /** The saved plan; null until a Draft or a Submit exists. */
  plan: LessonPlanHeaderDto | null;
  /**
   * The blocks. With a saved plan: its lines, plus (only when `can.edit`) prefilled blocks for division-subjects allotted since, that have no
   * line yet. Without a plan: one prefilled block per division-subject the teacher is allotted with at least one period that week (R25).
   * Empty for `not_required`, `on_leave` and `no_school`.
   */
  lines: LessonPlanFormLineDto[];
  /** Versions and decisions, newest first (the history drawer). Empty for a Draft or no plan. */
  history: LessonPlanHistoryRowDto[];
  copy: LessonPlanCopyDto;
  /** Set when this answer is the result of `copyFrom=<week>`: the lines are the copy and nothing is saved. "Copied from the week of 19 Oct." */
  copiedFrom: string | null;
  limits: LessonPlanLimitsDto;
  can: {
    /** The form may be changed (a Draft, Returned or Submitted plan, or no plan yet, the week is open, the year allows it). */
    edit: boolean;
    saveDraft: boolean;
    /** "Submit to coordinator" (also "Save changes" on a Submitted plan). */
    submit: boolean;
    copyLast: boolean;
  };
  /** Why there is nothing to write: "You are on approved leave this week. No lesson plan is needed." / "Lesson plans are not asked from the Principal." / "No school this week." / "Your school does not ask for lesson plans." / "You have no subject allotted yet." / "You can write the plan for the week of 9 Nov from 1 Nov."; else null. */
  reason: string | null;
  /** Why the form is read only although there are lines: "This plan is approved. Ask your coordinator to reopen it.", "The week is over.", "This year is closed.", "Trustees do not write lesson plans."; else null. */
  readOnlyReason: string | null;
}

export interface LessonPlanLineInputDto {
  divisionId: string;
  subjectId: string;
  /** Required to Submit when the line's `chapterRequired` is true; ignored for "No class this week". */
  chapterId?: string | null;
  /** Required to Submit unless `noClass` (up to 500). */
  topic: string;
  /** Required to Submit unless `noClass` (up to 500). */
  method: string;
  activity?: string;
  homework?: string;
  noClass?: boolean;
  /** Required when `noClass` is true. */
  noClassReason?: NoClassReason | null;
}

/**
 * PUT /lesson-plans/mine. `submit: false` saves a private Draft (or the working copy of a Returned plan) and only checks lengths; `submit: true`
 * checks everything and makes the plan Submitted with the next version. Send every block of the form (a block that is missing is `LINES_INCOMPLETE`).
 */
export interface LessonPlanSaveInputDto {
  week: string;
  lines: LessonPlanLineInputDto[];
  submit: boolean;
  /** Idempotency key: the same key sent twice is saved once and answered with `duplicate: true`. */
  clientRequestId: string;
}

export interface LessonPlanSaveResultDto {
  /** "Draft saved." / "Lesson plan sent to the coordinator." / "Changes saved. The coordinator will see version 2." / "Plan sent again. Version 3." */
  message: string;
  duplicate: boolean;
  /** The whole page after the change, so the page needs no second read. */
  plan: MyLessonPlanDto;
}

/* ---------- c12: review ---------- */

/** The states a reviewer's list can hold: a Draft is private and shows as `waiting` or `not_submitted`; `not_required` and `no_school` teachers are not listed. */
export type LessonPlanReviewState = 'submitted' | 'approved' | 'returned' | 'not_submitted' | 'on_leave' | 'waiting';

export interface ReviewWeekChoiceDto extends LessonWeekChoiceDto {
  /** Submitted plans of that week waiting for this caller to decide. */
  waiting: number;
}

export interface LessonPlanTilesDto {
  /** Teachers who must send a plan that week: not On leave, not Not required. */
  required: number;
  /** Submitted plus Approved. */
  sent: number;
  /** Submitted, waiting for a decision. */
  submitted: number;
  approved: number;
  returned: number;
  notSubmitted: number;
  onLeave: number;
  /** Nothing sent and the due time has not passed. */
  waiting: number;
  /** Plans first sent after the due time. */
  late: number;
}

export interface LessonPlanRowDto {
  /** `${week}:${staffId}` */
  key: string;
  staffId: string;
  personId: string;
  teacherName: string;
  /** "7-A Mathematics, 7-B Mathematics and 2 more". */
  subjectsText: string;
  lineCount: number;
  state: LessonPlanReviewState;
  late: boolean;
  /** Null when there is no plan (Not submitted, On leave, waiting) or the plan is a private Draft. */
  planId: string | null;
  number: string | null;
  version: number | null;
  submittedAt: number | null;
  reviewedBy: string | null;
  reviewedAt: number | null;
  /** The Return remark of a Returned row. */
  remark: string | null;
  /** The row is the caller's own plan. */
  own: boolean;
  /** "On leave from 26 Oct to 30 Oct" for an On leave row, else null. */
  note: string | null;
  can: {
    /** Open the detail drawer (the row has a plan). */
    open: boolean;
    approve: boolean;
    return: boolean;
  };
  /** Why Approve and Return are disabled on a row that has a plan: "You cannot approve your own plan.", "Already approved by Sunita Mehta.", "This year is closed.", "Trustees can read lesson plans but not decide them."; else null. */
  readOnlyReason: string | null;
}

export interface WaitingWeekDto {
  week: string;
  label: string;
  waiting: number;
}

/** What "Approve all N" would send: only the plans the caller may decide, with the version each was seen at. */
export interface ApprovableDto {
  count: number;
  seen: { planId: string; version: number }[];
}

export interface LessonPlanReviewDto {
  yearId: string;
  yearLabel: string;
  yearStatus: YearStatusKey;
  today: string;
  /** Without `week` the plan week that was most recently due (the week of the last due time that has passed). */
  week: string;
  weekLabel: string;
  weekKind: LessonPlanWeekKind;
  weeks: ReviewWeekChoiceDto[];
  due: LessonPlanDueDto;
  /** Tiles and tab counts are for the whole week in the caller's scope; the class and teacher filters change only `rows`. */
  tiles: LessonPlanTilesDto;
  counts: Record<LessonPlanReviewState, number>;
  /** The rows of the `state` tab (all states when `state` is omitted), sorted by state group (Submitted first), then teacher name. */
  rows: LessonPlanRowDto[];
  approvable: ApprovableDto;
  /** Other weeks (up to 8, newest first) that still have Submitted plans for this caller to decide. */
  otherWeeks: WaitingWeekDto[];
  filters: { classes: ChoiceDto[]; teachers: ChoiceDto[] };
  /** "Your scope: Classes 6 to 8" for a Coordinator or Section Head, else null. */
  scopeLine: string | null;
  /** The setting: when `none` the page says "Your school does not ask for lesson plans." and lists nothing. */
  requiredFor: 'all' | 'sections' | 'none';
  /** The caller's own plan for the week (a Coordinator or Section Head who teaches); null when the caller sends none. Lets the page show "Send my plan". */
  mine: { state: LessonPlanWeekState; late: boolean } | null;
  can: {
    approveAll: boolean;
    /** The compliance file. */
    export: boolean;
  };
  readOnlyReason: string | null;
}

/** How the plan of a line sits against the syllabus progress (the "planned chapters beside the progress" of c12). */
export type LessonPlanMatch = 'now' | 'later' | 'earlier' | 'done' | 'none';

export interface LessonPlanBesideDto {
  match: LessonPlanMatch;
  /** "Chapter 5 is the chapter now being taught." / "Chapter 7 comes after the chapter now being taught (Chapter 5)." / "Chapter 3 is already done." / "No chapter chosen." / "The syllabus is not published." */
  matchText: string;
  planned: {
    chapterId: string;
    number: number;
    name: string;
    status: PlanChapterStatus;
    plannedStart: string | null;
    plannedEnd: string | null;
  } | null;
  /** The chapter now being taught in the division-subject today; null in Revision, not published or no teacher. */
  now: NowTeachingDto | null;
  /** Figures as of today; null when not published or no teacher. */
  progress: { status: ProgressStatusKey; statusLabel: string; chaptersDone: number; chaptersActive: number; percent: number; lag: number } | null;
}

export interface LessonPlanReviewLineDto extends LessonPlanLineDto {
  beside: LessonPlanBesideDto;
}

/** GET /lesson-plans/:pid. Shows the last **sent** version, never the teacher's working copy. */
export interface LessonPlanDetailDto {
  id: string;
  number: string;
  week: string;
  weekLabel: string;
  teacher: TeacherRefDto;
  teacherPersonId: string;
  /** Same as `plan.status`, kept for the row chip: `submitted`, `approved` or `returned`. */
  state: Exclude<LessonPlanReviewState, 'not_submitted' | 'on_leave' | 'waiting'>;
  plan: LessonPlanHeaderDto;
  due: LessonPlanDueDto;
  lines: LessonPlanReviewLineDto[];
  /** Versions and decisions, newest first, with the lines of each version. */
  history: LessonPlanHistoryRowDto[];
  /** The caller is the author. */
  own: boolean;
  limits: LessonPlanLimitsDto;
  can: {
    approve: boolean;
    return: boolean;
    /** Reopen an Approved plan (it becomes Returned). */
    reopen: boolean;
    /** The A4 sheet (CSV or print). */
    export: boolean;
  };
  readOnlyReason: string | null;
}

export interface LessonPlanDecisionInputDto {
  decision: 'approve' | 'return' | 'reopen';
  /** The version the reviewer read. A newer one gives `PLAN_CHANGED`: a plan is never decided unseen. */
  version: number;
  /** Required for `return` and `reopen` (10 to 500 characters); optional for `approve` (up to 500). */
  remark?: string;
  clientRequestId: string;
}

export interface LessonPlanDecisionResultDto {
  /** "Lesson plan approved." / "Lesson plan returned to Isha Menon." / "Lesson plan reopened. It is back with Isha Menon." */
  message: string;
  duplicate: boolean;
  plan: LessonPlanDetailDto;
}

export interface ApproveAllInputDto {
  week: string;
  /** `LessonPlanReviewDto.approvable.seen` as loaded: plans that were not on the screen, or whose version changed, are left alone. */
  seen: { planId: string; version: number }[];
  clientRequestId: string;
}

export interface ApproveAllResultDto {
  /** "6 lesson plans approved." (and, when some were left, " 1 plan changed and was left for you to read.") */
  message: string;
  week: string;
  approved: number;
  /** The caller's own plan. */
  skippedOwn: number;
  /** Not a reviewer of that plan (outside the scope). */
  skippedOutOfScope: number;
  /** The plan has a newer version than the one seen. */
  skippedChanged: number;
  /** Already decided by someone else. */
  skippedDecided: number;
}

/* ---------- exports ---------- */

/** POST /lesson-plans/compliance/export: one row per week and teacher (week, teacher, subjects, state, late, submitted at, version, reviewed by, reviewed at). CSV only. */
export interface LessonPlanComplianceExportInputDto {
  format: 'csv';
  /** Monday of the first and last week; at most 26 weeks. */
  from: string;
  to: string;
  classId?: string;
  teacherId?: string;
  clientRequestId: string;
}
