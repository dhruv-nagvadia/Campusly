/**
 * Flow 15b-1 contract: marks entry. Open marks entry for an exam with a deadline and extend it (b2), the progress board (b1), the teacher's own sheets (b3),
 * the marks grid with draft, submit, correction, enter on behalf, send back, import and history (b4, b5, b6, b15), the class teacher's read-only class view with
 * the student-wise grid (b7) and the Home figures (b14). Lock and unlock, change after lock, moderation, the register and the marks settings are 15b-2 and are
 * not in this file; the optional fields they will fill are marked below.
 * Dates are yyyy-mm-dd, times HH:MM, `at` fields are epoch milliseconds. Every read carries `can` flags and a reason line for each control that is disabled:
 * the page never works them out. Marks are a child's personal data (M37): a list of marks is only ever answered to a role with scope, never to a parent, a
 * student or a Platform Admin, and the progress board and Home figures carry counts and averages, never a student's marks.
 *
 * 15b-2 (section 21 of the brief) adds the lock and unlock (b8), the change after lock (b9), moderation (b11), the marks register (b12) and the marks settings
 * (b13) at the end of this file, plus the optional fields the 15b-1 DTOs already reserved.
 *
 * Names are prefixed `Mark` / `Marks` so they do not meet the 15a exam types (`src/api/dto/exams.ts`) or the Flow 14 homework and notes.
 * Brief: docs/flows/15-exams-marks-results/0-requirements-15b-marks.md (3, 4 M1 to M17 and M31 to M37, 11 screens b1 to b7 b14 b15, "Part 15b-1 contract").
 */
import type { MarksSettingsValues } from '@/domain/marks';
import type {
  MarkCode,
  MarkHistoryAction,
  MarkImportMatch,
  MarkReminderKind,
  MarkSheetPart,
  MarkSheetStatus,
  MarkValue,
  MarksClassState,
  MarksEntryState,
  MarksExportKind,
  MarksFlagReason,
} from '@/domain/marks';
import type { YearStatus } from '@/domain/academic';
import type { ExamType } from '@/domain/exams';
import type { ExamSetupReadyDto } from './exams';

export type {
  MarkCode,
  MarkHistoryAction,
  MarkImportMatch,
  MarkReminderKind,
  MarkSheetPart,
  MarkSheetStatus,
  MarkValue,
  MarksClassState,
  MarksEntryState,
  MarksExportKind,
  MarksFlagReason,
};

/* ---------- shared pieces ---------- */

/** A teacher or staff member as the screens show them: the name only (never a number). */
export interface MarksPersonDto {
  id: string;
  /** "Isha Menon" */
  name: string;
}

/** The Check flag of a sheet (M11). Information only. */
export interface MarksFlagDto {
  reasons: MarksFlagReason[];
  /** The reasons as sentences, one per reason, in the order of `reasons`. */
  texts: string[];
}

/** An exam as the pickers and headers show it. `setup` is the 15a exam; `entryState` is worked out from the open rows of its classes. */
export interface MarksExamChoiceDto {
  id: string;
  name: string;
  type: ExamType;
  /** "Term 1" */
  termName: string;
  /** "Class 7, Class 8" */
  classLabels: string[];
  /** The last dated paper over all its classes, null for an Internal assessment (no dates). */
  lastPaperDate: string | null;
  entryState: MarksEntryState;
  /** The Principal reopened the setup after marks entry began (15a EX13): `open` on its open classes is then **Resume marks entry** (MC18). */
  reopened: boolean;
  /** Why marks entry cannot open for any class yet (formula or scale not Ready, no papers); null when it can open for at least one class. */
  openBlockedReason: string | null;
  /** The earliest deadline over the open classes; null when nothing is open. */
  deadline: string | null;
}

/* ---------- b1: progress board ---------- */

/** One class button of the board: a tick when every sheet is submitted, otherwise the number pending (M15). */
export interface MarksClassButtonDto {
  classId: string;
  /** "Class 7" */
  label: string;
  state: MarksClassState;
  sheets: number;
  submitted: number;
  /** Sheets that are not submitted (Not started or Draft); a locked class counts none (M22). */
  pending: number;
  allSubmitted: boolean;
  deadline: string | null;
  /** The class still has a paper to come (the last paper date is today or later), so opening is early. */
  papersToCome: boolean;
  /** Divisions-subjects with no teacher allocated in this class. */
  noTeacher: number;
}

export interface MarksCountsDto {
  /** Sheets of the open classes of the picked exam. */
  sheets: number;
  submitted: number;
  draft: number;
  notStarted: number;
  locked: number;
  /** 15b-2: change requests Approved since the lock. Always 0 in 15b-1. */
  changesAfterLock: number;
}

/** One row of the sheet table (division, subject, part, teacher ...). No student's marks. */
export interface MarksSheetRowDto {
  sheetId: string;
  classId: string;
  /** "Class 7" */
  classLabel: string;
  divisionId: string;
  /** "7-B" */
  divisionLabel: string;
  subjectId: string;
  subjectName: string;
  part: MarkSheetPart;
  /** "Whole subject", "Theory", "Practical". */
  partLabel: string;
  teacher: MarksPersonDto | null;
  /** True when no valid allocation row covers this division, subject and part (M4). `teacher` is then null. */
  noTeacher: boolean;
  /** The teacher is away today (Flow 13 `awayOn`). A note only: it blocks nothing. */
  onLeave: boolean;
  /** Active students of the sheet (those who take the subject), not counting students who left. */
  students: number;
  /** Students whose every component has a value. */
  entered: number;
  /** "38/40" */
  enteredText: string;
  /** Class average of the sheet in marks and in percent of the sheet maximum (AB zero, ML and EX not counted); null when nobody has a number, or the caller may not see averages. */
  averageMarks: number | null;
  averagePercent: number | null;
  status: MarkSheetStatus;
  statusLabel: string;
  /** "Theory submitted, Practical pending" when the paper has two sheets and they differ; null otherwise. */
  partNote: string | null;
  flag: MarksFlagDto | null;
  /** The caller is the teacher of this sheet (the row offers Open). */
  mine: boolean;
  /** The exam cell entered at least once for this sheet ("on behalf" tag). */
  onBehalf: boolean;
  deadline: string | null;
  /** The deadline has passed and the sheet is not submitted. */
  overdue: boolean;
  submittedAt: number | null;
  lastSavedAt: number | null;
  /** The caller may open the grid (read only or not): false for a role without scope. */
  canOpen: boolean;
}

export interface MarksProgressCanDto {
  /** Open marks entry (b2). */
  open: boolean;
  openReason: string | null;
  extendDeadline: boolean;
  extendDeadlineReason: string | null;
  runReminders: boolean;
  runRemindersReason: string | null;
  /** Send back and enter on behalf are offered per row; this is the role's right (the row can still be locked). */
  sendBack: boolean;
  enterOnBehalf: boolean;
  /** CSV of the progress list and the print of the pending list. */
  export: boolean;
  /** Class average, highest and the Check flag are shown (the exam cell, the Principal and a Trustee: yes; office staff: no). */
  seeAverages: boolean;
  /** The caller also has sheets of their own (a Coordinator who teaches): offers a link to b3. */
  mySheets: boolean;
  /** 15b-2: lock, unlock, moderation and the register. Optional until the 15b-2 backend returns them. */
  lock?: boolean;
  lockReason?: string | null;
  unlock?: boolean;
  moderate?: boolean;
  register?: boolean;
  settings?: boolean;
}

/** GET /progress?examId=&classId=&page= */
export interface MarksProgressDto {
  yearId: string;
  yearLabel: string;
  yearStatus: YearStatus;
  /** A Closed year that the Principal reopened: editable again (M33). */
  yearReopened: boolean;
  /** The server's today. */
  today: string;
  /** Exams the caller may see, the ones in marks entry first. Empty when the school has no exam yet. */
  exams: MarksExamChoiceDto[];
  /** The exam shown: the one asked for, else the first in Marks entry, else the next one that can open; null when `exams` is empty. */
  exam: MarksExamChoiceDto | null;
  counts: MarksCountsDto;
  classes: MarksClassButtonDto[];
  /** The class picked; null shows every open class with the pending sheets first and pages by `MARKS_PROGRESS_PAGE`. */
  classId: string | null;
  rows: MarksSheetRowDto[];
  total: number;
  page: number;
  pageSize: number;
  /** The last "Run reminders now" or clock release, "Reminders sent today at 16:00: 6" ; null before the first. */
  remindersText: string | null;
  /** The settings the page quotes: the reminder time, the flag percent and half marks. */
  reminderTime: string;
  can: MarksProgressCanDto;
  /** Why the page is read only for this caller, or for this school state ("This school year is closed. Marks are read-only."); null when it is not. */
  readOnlyReason: string | null;
}

/* ---------- b2: open marks entry, extend the deadline ---------- */

/** One sheet that has no teacher (M4), listed before opening and after. */
export interface MarksNoTeacherDto {
  classId: string;
  divisionId: string;
  divisionLabel: string;
  subjectId: string;
  subjectName: string;
  part: MarkSheetPart;
  partLabel: string;
}

export interface MarksOpenClassDto {
  classId: string;
  label: string;
  /** `not_open` can be opened, `open` already is (it shows its deadline), `locked` is closed for good (15b-2). */
  state: MarksClassState;
  /** The caller may open this class (exam cell scope, year, setup ready). An open class of a reopened exam can be opened again to resume (MC18). */
  canOpen: boolean;
  /** Opening this class again resumes marks entry after a setup reopen: it creates the missing sheets and keeps every mark. */
  resume: boolean;
  /** Why not, in a sentence: "Class 7 has no papers.", "This class is outside your section."; null when `canOpen`. */
  blockedReason: string | null;
  lastPaperDate: string | null;
  /** The class still has a paper dated today or later: opening needs a reason (M1). */
  papersToCome: boolean;
  /** Sheets the opening creates (zero when already open). */
  sheetsToCreate: number;
  noTeacher: MarksNoTeacherDto[];
  deadline: string | null;
}

/** GET /exams/:eid/open-preview */
export interface MarksOpenPreviewDto {
  exam: MarksExamChoiceDto;
  today: string;
  /** The 15a answer: the exam has papers and the formula and the scale of its group are Ready (15a R15). `ok: false` carries one sentence per missing thing. */
  setup: ExamSetupReadyDto;
  /** An Internal assessment can open at any time (M1). */
  internal: boolean;
  classes: MarksOpenClassDto[];
  /** A deadline the form offers: 7 calendar days from today, moved to the next school day. */
  suggestedDeadline: string;
  can: { open: boolean; reason: string | null };
}

/** POST /exams/:eid/open */
export interface MarksOpenInputDto {
  /** Classes of the exam to open; at least one. */
  classIds: string[];
  /** Today or later. */
  deadline: string;
  /** Needed when a chosen class still has a paper to come: 5 to 200 characters. Without it the server answers 409 `PAPERS_NOT_OVER` with the classes. */
  openEarlyReason?: string;
  clientRequestId: string;
}

export interface MarksOpenResultDto {
  examId: string;
  openedClassIds: string[];
  sheetsCreated: number;
  /** Sheets with no teacher (a list, not an error: M4). */
  noTeacher: MarksNoTeacherDto[];
  deadline: string;
  /** Teachers told "Marks entry for X is open." (one message per teacher, however many sheets). */
  teachersTold: number;
  duplicate: boolean;
  message: string;
}

/** PUT /exams/:eid/deadline */
export interface MarksDeadlineInputDto {
  /** Omitted: every open class of the exam. */
  classId?: string;
  /** Today or later. */
  deadline: string;
  /** 0 to 200 characters. */
  reason?: string;
  clientRequestId: string;
}

export interface MarksDeadlineResultDto {
  examId: string;
  deadline: string;
  previousDeadline: string | null;
  /** Teachers with a pending sheet told the new date; zero when nothing is pending. */
  teachersTold: number;
  duplicate: boolean;
  message: string;
}

/* ---------- b3: my marks entry ---------- */

export interface MyMarkSheetDto {
  sheetId: string;
  classLabel: string;
  divisionId: string;
  divisionLabel: string;
  subjectName: string;
  part: MarkSheetPart;
  partLabel: string;
  students: number;
  entered: number;
  enteredText: string;
  status: MarkSheetStatus;
  statusLabel: string;
  deadline: string | null;
  overdue: boolean;
  flag: MarksFlagDto | null;
  /** "Anjali Mehta entered these marks for you." ; null when nobody entered on behalf. */
  onBehalfLine: string | null;
  /** The grid is read only for the caller (locked, closed year). */
  readOnlyReason: string | null;
}

export interface MyMarksExamDto {
  examId: string;
  examName: string;
  termName: string;
  entryState: MarksEntryState;
  /** The earliest deadline of the caller's sheets in this exam. */
  deadline: string | null;
  overdue: boolean;
  /** "3 of 7 submitted" */
  summary: string;
  counts: { sheets: number; submitted: number; draft: number; notStarted: number; locked: number };
  sheets: MyMarkSheetDto[];
}

/** A division of which the caller is class teacher or co-class teacher (the second tab "My division"). */
export interface MyMarksDivisionDto {
  divisionId: string;
  /** "5-A" */
  label: string;
  role: 'class' | 'co';
  /** Sheets of the division in open exams that are not yet submitted. */
  pending: number;
  /** The exam the class view opens by default (the first in marks entry), null when none is open. */
  examId: string | null;
}

/** GET /mine?examId= */
export interface MyMarksDto {
  yearId: string;
  yearLabel: string;
  yearStatus: YearStatus;
  /** A Closed year that the Principal reopened: editable again (M33). */
  yearReopened: boolean;
  today: string;
  /** Exams in marks entry first. A picked `examId` returns only that exam. */
  exams: MyMarksExamDto[];
  divisions: MyMarksDivisionDto[];
  /** The caller has no allocation in the current year (the page says "You do not teach a subject in any division yet."). */
  noAllocation: boolean;
  readOnlyReason: string | null;
}

/* ---------- b4: the marks grid ---------- */

/** A component column of the grid (15a component, filtered to the sheet's part). */
export interface MarkComponentDto {
  id: string;
  /** "Theory", "Practical", "Notebook"; "Total" for a paper without components. */
  name: string;
  max: number;
  order: number;
  /** The Internal assessment form: the cell error is the short "Enter 0 to 5." */
  short: boolean;
}

export interface MarkCellDto {
  componentId: string;
  value: MarkValue;
  /** 15b-2: this cell was changed after the lock (the corrected flag). Always false in 15b-1. */
  corrected: boolean;
  /** 15b-2: the value entered before the first correction after the lock; absent when the cell was never corrected. */
  originalValue?: MarkValue;
}

/** The total of one student on the sheet, computed by the pure function the grid also runs (M9). */
export interface MarkTotalDto {
  /** Sum of the numbers plus AB as zero, plus grace; null when nothing counts yet (empty, or every cell ML or EX). */
  marks: number | null;
  /** The maximum that remains after ML and EX cells are left out. */
  max: number;
  /** marks / max * 100, two decimals; null when `marks` is null. */
  percent: number | null;
  /** Every cell is ML or EX: the row says "Left out" and has no percent. */
  leftOut: boolean;
  /** At least one AB (the "AB in 2 papers" chip of the class view counts these). */
  hasAbsent: boolean;
  /** 15b-2: grace added by moderation and its line "+2 grace". 0 and null in 15b-1. Grace belongs to the paper: it is added to `marks` on the first sheet of the paper only, the other sheet shows the line. */
  grace: number;
  graceText: string | null;
}

export interface MarkStudentRowDto {
  studentId: string;
  /** From the enrolment, read at every open; null when the student has no roll number yet. */
  roll: number | null;
  /** "Aarav Sharma" */
  name: string;
  /** Shown to staff on the grid and written in the import template. */
  admissionNo: string;
  /** The student left this division after the exam started: the row stays greyed with the marks entered, counted nowhere (M2). */
  left: { on: string; text: string } | null;
  /** The student joined after the first day of the exam range: a blank row Submit asks for (M2). */
  joinedOn: string | null;
  /** "Moved from 7-A to 7-B" when the division changed during the exam. */
  movedNote: string | null;
  /** One cell per component, in the order of `components`. */
  cells: MarkCellDto[];
  total: MarkTotalDto;
}

export interface MarkFooterColumnDto {
  componentId: string;
  entered: number;
  average: number | null;
  highest: number | null;
}

/** The live footer (FR-37-13): over the students with a number, AB counted as zero, ML and EX not counted. Staff only. */
export interface MarkFooterDto {
  students: number;
  entered: number;
  average: number | null;
  highest: number | null;
  columns: MarkFooterColumnDto[];
}

/** Entered on behalf (M17, M21). Recorded once per sheet. */
export interface MarkBehalfDto {
  reason: string;
  byName: string;
  /** The teacher the sheet belongs to; null when nobody is allocated. */
  forName: string | null;
  at: number;
  /** "Entered by Anjali Mehta for Isha Menon" */
  line: string;
}

export interface MarkSheetCanDto {
  /** The caller may type in the grid (the owner, or the exam cell on behalf). */
  edit: boolean;
  editReason: string | null;
  /** Submit needs `edit`; a Submitted sheet offers "Save correction" instead (MD7). */
  submit: boolean;
  import: boolean;
  importReason: string | null;
  /** Exam cell only, and only for a Submitted sheet. */
  sendBack: boolean;
  sendBackReason: string | null;
  /** The caller is the exam cell and not the owner: the first save asks for the reason (b6). */
  enterOnBehalf: boolean;
  /** The history drawer (the owner, the exam cell, the Principal). */
  history: boolean;
  /** Print of the sheet (A4). */
  print: boolean;
  /** 15b-2: Request a change on a locked sheet. Optional until then. */
  requestChange?: boolean;
  requestChangeReason?: string | null;
}

/** GET /sheets/:sid */
export interface MarkSheetDto {
  id: string;
  examId: string;
  examName: string;
  examType: ExamType;
  termName: string;
  classId: string;
  classLabel: string;
  divisionId: string;
  /** "7-B" */
  divisionLabel: string;
  subjectId: string;
  subjectName: string;
  part: MarkSheetPart;
  partLabel: string;
  status: MarkSheetStatus;
  statusLabel: string;
  /** 1 at the first save; plus one for each submit, correction and send-back (3.2). */
  version: number;
  /** Plus one for every save that changed a cell. The page sends it back as `baseRevision` (MD4). */
  revision: number;
  deadline: string | null;
  overdue: boolean;
  /** The exam's classes are in marks entry; false when the page is reached by an old link ("Marks entry is not open for this exam yet."). */
  open: boolean;
  /** The grid columns. */
  components: MarkComponentDto[];
  /** Sum of the columns of this sheet. */
  sheetMax: number;
  /** The maximum of the whole paper (both sheets of a paper with Theory and Practical). */
  paperMax: number;
  /** Pass percent of the scale of the exam's group (whole number); null for a scale without a pass mark. */
  passPercent: number | null;
  /** Pass mark in marks of this sheet, rounded up (27 of 80 at 33 percent); null when `passPercent` is null. Highlights a total under it. */
  passMark: number | null;
  /** The settings the grid needs: half marks decide whether a decimal is refused or rounded to .5 (M6). */
  halfMarks: boolean;
  owner: MarksPersonDto | null;
  noTeacher: boolean;
  onLeave: boolean;
  /** Rows in roll order, then the students without a roll number; students who left last, greyed. */
  students: MarkStudentRowDto[];
  /** Null for a caller who may not see averages (never in 15b-1: the grid is for the owner, the exam cell and the Principal). */
  footer: MarkFooterDto | null;
  submittedBy: string | null;
  submittedAt: number | null;
  /** "Submitted by Isha Menon on 8 Dec 2026"; null while not submitted. */
  submittedLine: string | null;
  behalf: MarkBehalfDto | null;
  firstSavedAt: number | null;
  lastSavedAt: number | null;
  lastSavedBy: string | null;
  /** 15b-2: the sheet has corrected cells after the lock. Always false in 15b-1. */
  corrected: boolean;
  /** 15b-2: the marks change requests of this sheet, waiting ones first (b9, b10). Absent in 15b-1 answers. */
  changes?: MarkSheetChangeDto[];
  flag: MarksFlagDto | null;
  historyCount: number;
  can: MarkSheetCanDto;
  /** The sentence for a read-only grid: locked, closed year, class teacher view, not your sheet; null when the caller may type. */
  readOnlyReason: string | null;
  /** The class teacher opened a sheet that is not Submitted yet: every cell is null, the totals and the footer are empty and `readOnlyReason` says so (MD11). */
  valuesHidden: boolean;
}

/** One cell of a save: the text as typed ("81", "ab", "35.3", "" to clear). The server normalises it (M6). */
export interface MarkCellInputDto {
  studentId: string;
  componentId: string;
  value: string;
}

/** PUT /sheets/:sid. `cells` holds only the cells the page changed; the others are untouched (a partial save, M13). */
export interface MarkSheetSaveInputDto {
  cells: MarkCellInputDto[];
  /** Submit after saving: needs a value in every cell of every student ("N students have no marks"). Ignored on a Submitted sheet, where a save is a correction. */
  submit?: boolean;
  /** 5 to 200 characters; needed on the first save by the exam cell for a sheet it does not own and that has no reason yet (M17). */
  onBehalfReason?: string;
  /** The `revision` the page loaded; the server uses it to report what others saved since (MD4). */
  baseRevision: number;
  /** The same id twice is saved once and answered with `duplicate: true`. */
  clientRequestId: string;
  /** Epoch ms when the person pressed Save on the device (M36). */
  clientSavedAt: number;
}

/** A typed value the server rounded to a half (M6): the cell shows `stored` with the note. */
export interface MarkRoundedCellDto {
  studentId: string;
  componentId: string;
  typed: string;
  stored: number;
}

/** A cell the caller changed that somebody else had changed to a different value since `baseRevision`: the caller's value won (MD4). */
export interface MarkOverwrittenCellDto {
  studentId: string;
  componentId: string;
  studentName: string;
  componentName: string;
  /** The value the other save had put there. */
  theirValue: MarkValue;
  yourValue: MarkValue;
  theirName: string;
  theirAt: number;
}

/** A cell of an older request that the server kept as it was because a newer save of the same cell exists (an offline save, M36). */
export interface MarkKeptCellDto {
  studentId: string;
  componentId: string;
  studentName: string;
  componentName: string;
  keptValue: MarkValue;
  keptAt: number;
}

/** Another save of the same sheet since `baseRevision`, for the line "Pooja Shah saved this sheet at 10:12 while you were typing." */
export interface MarkOtherSaveDto {
  byName: string;
  at: number;
  cells: number;
}

export interface MarkSheetSaveResultDto {
  /** The sheet after the save, with its new `revision` and totals. */
  sheet: MarkSheetDto;
  /** Cells whose value changed. Zero for a repeated save: no history line is written (M13). */
  changed: number;
  /** Cells in the request that already had that value. */
  unchanged: number;
  rounded: MarkRoundedCellDto[];
  overwritten: MarkOverwrittenCellDto[];
  keptNewer: MarkKeptCellDto[];
  otherSaves: MarkOtherSaveDto[];
  /** The request was a submit and it went through (the sheet is now Submitted), or a correction of a Submitted sheet. */
  submitted: boolean;
  /** The save of a Submitted sheet changed marks, so it made a new version (MD7). */
  correction: boolean;
  duplicate: boolean;
  /** "Draft saved", "Marks submitted to the exam cell", "Correction saved. The exam cell sees the new marks.", "Nothing changed." */
  message: string;
}

/** POST /sheets/:sid/send-back */
export interface MarkSendBackInputDto {
  /** 5 to 200 characters. */
  note: string;
  clientRequestId: string;
}

export interface MarkSendBackResultDto {
  sheet: MarkSheetDto;
  /** The owner was told (false when nobody is allocated). */
  teacherTold: boolean;
  duplicate: boolean;
  message: string;
}

/* ---------- b15: sheet history ---------- */

/** One changed cell of a history line: "Aarav Sharma, Theory: 31 to 33". */
export interface MarkHistoryCellDto {
  studentId: string;
  studentName: string;
  componentName: string;
  oldValue: MarkValue;
  newValue: MarkValue;
}

export interface MarkHistoryRowDto {
  id: string;
  at: number;
  /** The person who did it. */
  byName: string;
  /** The teacher the sheet belongs to when the exam cell entered on behalf; null otherwise (M21). */
  onBehalfOf: string | null;
  action: MarkHistoryAction;
  actionLabel: string;
  /** "12 marks changed", "Submitted: 40 students", "Sent back". */
  summary: string;
  /** At most `MARK_HISTORY_CELLS_MAX` changed cells. */
  cells: MarkHistoryCellDto[];
  /** Changed cells beyond the listed ones. */
  moreCells: number;
  /** The reason or note: send-back note, on-behalf reason, open-early reason, import file name. */
  note: string | null;
  version: number;
}

/** GET /sheets/:sid/history?page= */
export interface MarkHistoryDto {
  sheetId: string;
  items: MarkHistoryRowDto[];
  total: number;
  page: number;
  pageSize: number;
}

/* ---------- b5: import ---------- */

/** GET /sheets/:sid/import-template */
export interface MarkImportTemplateDto {
  /** "marks-7-B-Mathematics-Half-yearly.csv" */
  fileName: string;
  /** Roll number, admission number, student name and one column per component with its maximum in the heading ("Theory (80)"). */
  csv: string;
}

/** POST /sheets/:sid/import: the file was read in the browser; headings and rows are sent as text. */
export interface MarkImportInputDto {
  fileName: string;
  headers: string[];
  rows: string[][];
  /** Needed when the import would change marks that are already submitted (409 `CONFIRM_REQUIRED` with the count). */
  confirm?: boolean;
  /** 5 to 200 characters; needed like on a save when the exam cell imports into a sheet it does not own and that has no reason yet (MC13). */
  onBehalfReason?: string;
  clientRequestId: string;
}

export interface MarkImportRejectedRowDto {
  /** The row number in the file, counting the heading as row 1. */
  rowNumber: number;
  admissionNo: string;
  name: string;
  /** "Admission number not in this division", "Marks above the maximum of 80", ... (`MARKS_TEXTS`). */
  problem: string;
}

export interface MarkImportResultDto {
  fileName: string;
  /** Data rows read (not counting the heading and empty rows). */
  rowsRead: number;
  /** Rows imported into the grid as a draft. */
  rowsImported: number;
  /** Cells written. */
  marksImported: number;
  matchedBy: MarkImportMatch;
  /** The first `MARK_IMPORT_REJECTED_SHOWN` rejected rows. */
  rejected: MarkImportRejectedRowDto[];
  rejectedCount: number;
  /** CSV of all rejected rows with a Problem column; null when none were rejected. */
  errorCsv: string | null;
  errorFileName: string | null;
  /** Submitted marks the import changed (0 on a draft). */
  changedSubmitted: number;
  /** "40 marks read from marks.csv. Check them, then submit." plus "3 rows were not imported." */
  message: string;
  /** A note such as the roll-number fallback; null otherwise. */
  note: string | null;
  duplicate: boolean;
  sheet: MarkSheetDto;
}

/* ---------- b7: class view ---------- */

export interface MarksClassViewSheetDto {
  sheetId: string;
  subjectId: string;
  subjectName: string;
  part: MarkSheetPart;
  partLabel: string;
  teacher: MarksPersonDto | null;
  noTeacher: boolean;
  onLeave: boolean;
  entered: number;
  students: number;
  enteredText: string;
  status: MarkSheetStatus;
  statusLabel: string;
  flag: MarksFlagDto | null;
  /** The caller owns this sheet (offers Open and edit). */
  mine: boolean;
}

/** A subject column of the student-wise grid (the paper, both parts together). */
export interface MarksClassViewSubjectDto {
  subjectId: string;
  subjectName: string;
  paperMax: number;
  /** The paper's sheets are all Submitted (or locked): until then a student's cell shows no marks (MD11). */
  allSubmitted: boolean;
}

/** One student in one subject, both parts added. `marks` is null until the paper's sheets are all submitted (MD11). */
export interface MarksClassViewCellDto {
  subjectId: string;
  marks: number | null;
  /** The maximum that remains after ML and EX are left out. */
  max: number;
  percent: number | null;
  /** Set when the whole paper is one code (every component the same code). */
  code: MarkCode | null;
  hasAbsent: boolean;
  leftOut: boolean;
}

export interface MarksClassViewStudentDto {
  studentId: string;
  roll: number | null;
  name: string;
  left: { on: string; text: string } | null;
  cells: MarksClassViewCellDto[];
  /** Papers with AB, for the chip "AB in 2 papers"; 0 hides it. */
  absentPapers: number;
  /** "AB in 2 papers" or null. */
  absentText: string | null;
}

export interface MarksClassViewCanDto {
  /** Print of the student-wise grid (A4). */
  print: boolean;
  /** The caller may open a sheet's grid (read only unless `mine`). */
  openSheets: boolean;
}

/** GET /divisions/:did/class-view?examId= */
export interface MarksClassViewDto {
  today: string;
  /** Exams of the division's class that are in marks entry, newest first, for the exam picker. */
  exams: MarksExamChoiceDto[];
  exam: MarksExamChoiceDto | null;
  divisionId: string;
  divisionLabel: string;
  classId: string;
  classLabel: string;
  classTeacher: MarksPersonDto | null;
  /** Sheets of the division, pending ones first. */
  sheets: MarksClassViewSheetDto[];
  subjects: MarksClassViewSubjectDto[];
  students: MarksClassViewStudentDto[];
  counts: { sheets: number; submitted: number; draft: number; notStarted: number };
  can: MarksClassViewCanDto;
  readOnlyReason: string | null;
}

/* ---------- b14: Home cards ---------- */

export interface MarksHomeTeacherDto {
  examId: string;
  examName: string;
  /** Sheets of the caller in open exams that are not submitted. */
  sheetsToEnter: number;
  draft: number;
  notStarted: number;
  deadline: string | null;
  overdue: boolean;
}

export interface MarksHomeCellDto {
  examId: string;
  examName: string;
  sheets: number;
  submitted: number;
  pending: number;
  noTeacher: number;
  /** Pending sheets past their deadline. */
  overdue: number;
  deadline: string | null;
}

export interface MarksHomePrincipalDto {
  /** 15b-2: marks changes waiting for the Principal, and papers waiting for grace. Always 0 in 15b-1. */
  changesWaiting: number;
  moderationWaiting: number;
}

/** GET /home: the figures of the Marks Home cards, by the caller's role. A block is null when the caller does not get that card. */
export interface MarksHomeDto {
  today: string;
  teacher: MarksHomeTeacherDto | null;
  cell: MarksHomeCellDto | null;
  principal: MarksHomePrincipalDto | null;
}

/* ---------- reminders, exports ---------- */

export interface MarksReminderRunDto {
  at: number;
  /** Today is not a school day: nothing was sent. */
  holiday: boolean;
  /** Counts by kind of message (M16). */
  sent: Record<MarkReminderKind, number>;
  /** Sheets that were pending when it ran. */
  pendingSheets: number;
  message: string;
}

/** POST /export */
export interface MarksExportInputDto {
  kind: MarksExportKind;
  examId: string;
  classId?: string;
  /** `sheet`: the sheet to print. */
  sheetId?: string;
  /** `student_wise`: the division to print. */
  divisionId?: string;
  /** `print` writes the audit event for a printed page and returns no file. */
  format: 'csv' | 'print';
  clientRequestId: string;
}

/* ======================================================================================================================
 * 15b-2: lock and unlock (b8), change after lock (b9, b10), moderation (b11), marks register (b12), marks settings (b13)
 * ====================================================================================================================== */

/* ---------- b8: lock and unlock ---------- */

/** A sheet that stops a class from locking: "7-B Mathematics, Draft: 12 of 20 entered". */
export interface MarksLockBlockerDto {
  sheetId: string;
  /** "7-B Mathematics" */
  label: string;
  statusLabel: string;
  /** "Draft, 12 of 20 entered", "No teacher allocated and not submitted", "1 student has no marks". */
  reason: string;
}

export interface MarksLockClassDto {
  classId: string;
  /** "Class 7" */
  label: string;
  state: MarksClassState;
  sheets: number;
  submitted: number;
  /** The class can be locked now: open, not locked, every sheet submitted and complete (M18). */
  canLock: boolean;
  /** Why not: "3 subjects are not submitted yet"; null when `canLock` or when the class is locked. */
  blockedReason: string | null;
  blockers: MarksLockBlockerDto[];
  /** Information only: sheets with a Check flag. */
  warnings: string[];
  /** Locked: when and by whom. */
  lockedAt: number | null;
  lockedByName: string | null;
  /** The Principal can unlock this class now (locked, no result published). */
  canUnlock: boolean;
  unlockReason: string | null;
}

/** GET /exams/:eid/lock-preview */
export interface MarksLockPreviewDto {
  exam: MarksExamChoiceDto;
  classes: MarksLockClassDto[];
  /** Whether the school lets the exam cell lock one class at a time (settings, D18). */
  lockClassByClass: boolean;
  /** "Teachers can no longer edit marks. Any later change needs a request approved by the Principal. Results can be published after the lock." */
  confirmText: string;
  can: { lock: boolean; lockReason: string | null; unlock: boolean; unlockReason: string | null };
}

/** POST /exams/:eid/lock. `classIds` omitted locks every class that is ready ("Lock the whole exam") and lists the others. */
export interface MarksLockInputDto {
  classIds?: string[];
  /** Must be true: the person read the confirmation text. */
  confirm: boolean;
  clientRequestId: string;
}

export interface MarksLockResultDto {
  examId: string;
  lockedClassIds: string[];
  /** "Class 7, Class 8" */
  lockedLabels: string[];
  /** Classes that were asked for or open but not ready, with what blocks them. */
  notReady: { classId: string; label: string; blockers: MarksLockBlockerDto[] }[];
  /** Every class of the exam is now locked (the exam is Locked). */
  examLocked: boolean;
  /** Teachers and the Principal told "X is locked", one message per person. */
  teachersTold: number;
  duplicate: boolean;
  message: string;
}

/** POST /exams/:eid/unlock (Principal only, before a result is published). */
export interface MarksUnlockInputDto {
  classId: string;
  /** 10 to 200 characters. */
  reason: string;
  clientRequestId: string;
}

export interface MarksUnlockResultDto {
  examId: string;
  classId: string;
  label: string;
  /** The exam cell members and the teachers told. */
  teachersTold: number;
  duplicate: boolean;
  message: string;
}

/* ---------- b9, b10: change after lock ---------- */

/** One marks change request as the grid and the moderation panel show it (the approvals inbox shows the same request in its own DTO). */
export interface MarkSheetChangeDto {
  requestId: string;
  /** "REQ-0245" */
  no: string;
  studentId: string;
  studentName: string;
  componentId: string;
  componentName: string;
  oldValue: MarkValue;
  newValue: MarkValue;
  reason: string;
  askedByName: string;
  at: number;
  /** "Pending", "Info requested", "Approved", "Rejected", "Withdrawn". */
  status: string;
  /** Who decides it now: "Needs Principal", "Needs Trustee". */
  stateLabel: string;
  decidedByName: string | null;
  decidedAt: number | null;
  note: string | null;
}

/** POST /sheets/:sid/change-request */
export interface MarksChangeInputDto {
  studentId: string;
  componentId: string;
  /** The text as typed ("33", "ab"): 0 to the component maximum, or AB, ML, EX. */
  newValue: string;
  /** 10 to 300 characters. */
  reason: string;
  /** Flow 15c-1: the re-check this change comes from (c7). The request is stored on the re-check as its linked marks change; 404 `NOT_FOUND` for a re-check of another subject, student or exam. */
  recheckId?: string;
  clientRequestId: string;
}

export interface MarksChangeResultDto {
  requestId: string;
  requestNo: string;
  /** Who decides: the Principal, or a Trustee when the Principal raised it. */
  to: 'Principal' | 'Trustee';
  /** "Sent to the Principal (REQ-0245)" */
  message: string;
  duplicate: boolean;
}

/* ---------- b11: moderation ---------- */

export const MARKS_MODERATION_STATES = ['ok', 'not_locked', 'type_not_used', 'switched_off', 'published'] as const;
export type MarksModerationState = (typeof MARKS_MODERATION_STATES)[number];

/** One paper total that is 1 up to the grace limit marks under the pass mark (M28). */
export interface MarksModerationLineDto {
  /** `studentId:paperId`, the key of the row. */
  key: string;
  studentId: string;
  studentName: string;
  roll: number | null;
  divisionId: string;
  divisionLabel: string;
  subjectId: string;
  subjectName: string;
  paperId: string;
  /** The paper total before grace. */
  total: number;
  max: number;
  /** The pass mark of the paper in marks (rounded up). */
  passMark: number;
  /** passMark minus total. */
  need: number;
  /** "needs 2" */
  needText: string;
  /** The most grace that can be given on this row (whole number, within the limit and the pass mark). */
  giveMax: number;
  /** Grace given on this row now (0 when none). */
  grace: number;
  graceId: string | null;
  /** total plus grace when given. */
  newTotal: number | null;
  canGive: boolean;
  giveReason: string | null;
  canRemove: boolean;
  removeReason: string | null;
  /** The corrected mark now passes without the grace (a change request after the grace). */
  noLongerNeeded: boolean;
  /** A marks change for this student and subject is waiting (M27). */
  changePending: boolean;
}

export interface MarksGraceHistoryDto {
  id: string;
  at: number;
  byName: string;
  studentName: string;
  divisionLabel: string;
  subjectName: string;
  originalTotal: number;
  grace: number;
  newTotal: number;
  reason: string | null;
  active: boolean;
  removedAt: number | null;
  removedByName: string | null;
  /** The limit and the pass mark at the time (never rewritten by a later change of the setting, 3.7). */
  limitAtTime: number;
  passMarkAtTime: number;
}

export interface MarksModerationClassDto {
  classId: string;
  label: string;
  locked: boolean;
  /** Papers listed (within the limit of the pass mark). */
  listed: number;
  /** Listed papers still without grace. */
  waiting: number;
}

export interface MarksModerationExamDto {
  id: string;
  name: string;
  termName: string;
  type: ExamType;
  typeLabel: string;
  /** "Class 9, Class 10" first and last. */
  classText: string;
}

/** GET /moderation?examId=&classId= */
export interface MarksModerationDto {
  yearLabel: string;
  /** Exams of the school with at least one locked class that the caller may moderate. */
  exams: MarksModerationExamDto[];
  exam: MarksModerationExamDto | null;
  classes: MarksModerationClassDto[];
  classId: string | null;
  classLabel: string | null;
  state: MarksModerationState;
  /** The sentence for every state but `ok`. */
  stateText: string | null;
  /** The limit lines: "Grace of up to 2 marks, in at most 2 subjects for one student." */
  limitText: string;
  settings: { graceLimit: number; graceSubjectsMax: number | null; graceExamTypes: ExamType[]; graceShownToParents: boolean };
  lines: MarksModerationLineDto[];
  history: MarksGraceHistoryDto[];
  counts: { listed: number; given: number; waiting: number; students: number };
  /** Marks change requests waiting for this class (they also block publishing, M27). */
  pendingChanges: number;
  can: { give: boolean; giveReason: string | null; giveAll: boolean; export: boolean };
  readOnlyReason: string | null;
}

/** POST /moderation/grace: lines, or `all: true` (every listed line within the limits). */
export interface MarksGraceInputDto {
  examId: string;
  classId: string;
  lines?: { studentId: string; subjectId: string; marks: number }[];
  all?: boolean;
  /** 0 to 200 characters. */
  reason?: string;
  clientRequestId: string;
}

export interface MarksGraceResultDto {
  given: number;
  skipped: { studentName: string; subjectName: string; reason: string }[];
  duplicate: boolean;
  /** "Grace given on 14 papers. Each is flagged on the mark sheet." */
  message: string;
}

/** DELETE /moderation/grace/:gid */
export interface MarksGraceRemoveInputDto {
  reason?: string;
  clientRequestId: string;
}

export interface MarksGraceRemoveResultDto {
  duplicate: boolean;
  message: string;
}

/* ---------- b12: marks register ---------- */

export interface MarksRegisterPaperDto {
  paperId: string;
  subjectId: string;
  subjectName: string;
  max: number;
  components: { id: string; name: string; max: number }[];
  /** Some sheet of this paper is not submitted: its cells are empty and the column says Pending. */
  pending: boolean;
}

export interface MarksRegisterCellDto {
  paperId: string;
  /** One value per component of the paper, in order (both parts of a theory and practical paper). */
  values: MarkValue[];
  total: number | null;
  /** The maximum after ML and EX are left out. */
  max: number;
  percent: number | null;
  /** The whole paper is one code. */
  code: MarkCode | null;
  grace: number;
  graceText: string | null;
  /** The grade of the scale for the rounded percent; null when the scale has none for it. */
  grade: string | null;
  belowPass: boolean;
  corrected: boolean;
  leftOut: boolean;
  hasAbsent: boolean;
}

export interface MarksRegisterRowDto {
  studentId: string;
  roll: number | null;
  name: string;
  /** The student left the division: the row is greyed. */
  left: { on: string; text: string } | null;
  cells: MarksRegisterCellDto[];
  /** "Pass", "2 below pass", "AB in 1 paper", "Left out". */
  status: string;
}

export interface MarksRegisterSummaryDto {
  subjectName: string;
  students: number;
  /** Over the students with a number; null when none. */
  average: number | null;
  averagePercent: number | null;
  highest: number | null;
  belowPass: number;
}

export interface MarksRegisterDivisionDto {
  id: string;
  /** "7-B" */
  label: string;
  classId: string;
}

/** GET /register?examId=&divisionId= */
export interface MarksRegisterDto {
  exams: MarksExamChoiceDto[];
  exam: MarksExamChoiceDto | null;
  divisions: MarksRegisterDivisionDto[];
  divisionId: string | null;
  divisionLabel: string | null;
  /** The class of the division is locked: the register is final. */
  locked: boolean;
  papers: MarksRegisterPaperDto[];
  /** Empty for a role that sees no names (Trustee, office staff): they get `summary` only. */
  rows: MarksRegisterRowDto[];
  summary: MarksRegisterSummaryDto[];
  /** Names are shown (exam cell, Principal); false for the class summary without names. */
  names: boolean;
  /** "2 papers are not submitted yet."; null when none. */
  pendingText: string | null;
  can: { export: boolean };
  readOnlyReason: string | null;
}

/* ---------- b13: marks settings ---------- */

export interface MarksSettingsStaffDto {
  id: string;
  name: string;
  /** "Teacher", "Coordinator" */
  roleText: string;
}

/** GET /settings */
export interface MarksSettingsDto {
  values: MarksSettingsValues;
  defaults: MarksSettingsValues;
  /** The plain-language preview, one line per topic. */
  preview: string[];
  /** Staff the Principal can name for grace. */
  staffChoices: MarksSettingsStaffDto[];
  updatedByName: string | null;
  updatedAt: number | null;
  can: { edit: boolean; reason: string | null };
  readOnlyReason: string | null;
}

/** PUT /settings: the fields to change; the others stay. */
export interface MarksSettingsInputDto {
  values: Partial<Omit<MarksSettingsValues, 'mlExHandling'>>;
}

export interface MarksSettingsSaveResultDto {
  settings: MarksSettingsDto;
  /** The names of the fields that changed. */
  changed: string[];
  message: string;
}
