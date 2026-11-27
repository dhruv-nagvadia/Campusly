/**
 * Flow 15a-1 contract: exam setup. Screens a1 to a6: the exam list (a1), one exam with its papers and components (a2), the starter pack and
 * "copy from last year" dialogs (a3), grading scales (a4), term and year formulas with the calculator (a5), and exam settings with exam groups
 * and the exam cell (a6). Dates are yyyy-mm-dd, times `HH:MM`, `at` fields are epoch milliseconds. Every read carries `can` flags and a reason line
 * for a disabled control: the page never works them out.
 *
 * Names are prefixed `Exam`, `Grading`, `Formula` and `ExamCell` so they do not meet `TermDto` (Flow 6), the `Paper*` consent shapes of 14a-2 or the
 * syllabus `TermChoiceDto`. Everything of 15a-1 uses ONE cache tag, `Exams` (settings, groups, schemes and formulas change what the list and the
 * readiness lines show, and the data is small). 15a-2 adds `ExamSchedule` and `HallTickets` next to it.
 * Brief: docs/flows/15-exams-marks-results/0-requirements-15a-exams-datesheets.md (3, 4 R1 to R16, 11 screens a1 to a6, "Part 15a-1 contract").
 */
import type { YearStatus } from '@/domain/academic';
import type { SubjectType } from '@/domain/boardPack';
import type {
  ComponentEnteredBy,
  ExamCellScopeKind,
  ExamPaperKind,
  ExamSettingsValues,
  ExamSourceKind,
  ExamStatus,
  ExamType,
  FormulaKind,
  FormulaSourceKind,
  GradingPresetKey,
  GradingType,
  MarkCode,
  RoundTo,
  SetupState,
  SetupStatus,
} from '@/domain/exams';
import type { Board, ClassKey } from '@/domain/school';

export type {
  ComponentEnteredBy,
  ExamCellScopeKind,
  ExamPaperKind,
  ExamSettingsValues,
  ExamSourceKind,
  ExamStatus,
  ExamType,
  FormulaKind,
  FormulaSourceKind,
  GradingPresetKey,
  GradingType,
  MarkCode,
  RoundTo,
  SetupState,
  SetupStatus,
};

/* ---------- shared pieces ---------- */

/** A problem or a warning with a sentence the page shows as it is. `field` names a form field (`name`, `rows.3.components`, `lines.1.bestOf`), `ref` an id the problem is about. */
export interface ExamProblemDto {
  code: string;
  message: string;
  field?: string;
  ref?: string;
}

export interface ExamTermDto {
  id: string;
  name: string;
  start: string;
  end: string;
}

/** The academic year an exam page works in. Exams, groups, schemes and formulas belong to one year (BR-36-10). */
export interface ExamYearDto {
  id: string;
  /** "2026-27" */
  name: string;
  status: YearStatus;
  /** A Closed year that was reopened by the Principal (Flow 6): editable again. */
  reopened: boolean;
  terms: ExamTermDto[];
}

export interface ExamYearChoiceDto {
  id: string;
  name: string;
  status: YearStatus;
}

/** A class of the year as an exam picks it. `label` is "Class 7", or "Class 7 (GSEB)" when two boards share the number. */
export interface ExamClassDto {
  id: string;
  key: ClassKey;
  label: string;
  board: Board;
  /** The exam group of the class, or null when the class is in no group yet. */
  groupId: string | null;
  /** The caller may change exams of this class (exam cell scope, R1). */
  inScope: boolean;
}

export interface ExamGroupRefDto {
  id: string;
  name: string;
}

/** A group as a picker shows it. */
export interface ExamGroupOptionDto extends ExamGroupRefDto {
  board: Board;
  noFormalExams: boolean;
  /** "Classes 9 to 10" */
  classText: string;
  classes: ExamClassDto[];
}

export interface ExamOptionsDto {
  terms: ExamTermDto[];
  groups: ExamGroupOptionDto[];
}

/** What a group needs before 15b may open marks entry for its exams (R15). */
export interface ExamGroupReadinessDto {
  /** True when the scheme is Ready and every term formula the group's exams need is Ready (and the Year formula, when one exists). */
  ready: boolean;
  scheme: SetupState;
  coScheme: SetupState;
  terms: { termId: string; termName: string; formula: SetupState }[];
  /** `not_needed` for a year with one term. */
  year: SetupState | 'not_needed';
  /** The sentence for the first thing missing, for example "The formula for Term 2 is a draft."; null when ready. */
  text: string | null;
}

/** Can marks entry open for this exam? 15b reads it; a1 and a2 show the reasons. */
export interface ExamSetupReadyDto {
  ok: boolean;
  /** "Marks entry cannot open: the grading scale of Classes 9 to 10 is not Ready." One sentence per missing thing. */
  reasons: string[];
}

export interface ExamSourceDto {
  kind: ExamSourceKind;
  /** "Starter list (CBSE)", "Copied from 2025-26 Half-yearly" or "Added by hand". */
  text: string;
}

/* ---------- a1: the exam list ---------- */

export interface ExamListQuery {
  yearId?: string;
  termId?: string;
  groupId?: string;
  status?: ExamStatus;
  /** Part of the exam name. */
  q?: string;
}

export interface ExamListItemDto {
  id: string;
  name: string;
  type: ExamType;
  termId: string;
  termName: string;
  groupId: string;
  groupName: string;
  /** The classes of the exam; a teacher gets only the classes taught. */
  classes: { id: string; label: string }[];
  /** "Classes 5 to 10" */
  classText: string;
  /** Null for an Internal assessment without dates, and for any exam whose dates are not set. */
  from: string | null;
  to: string | null;
  defaultMax: number;
  /** Derived from the term formula, never typed: "10 of 100", "best 2 of 3 PTs, 10 of 100" or "Not in the term formula". */
  countsInTerm: string;
  /** Number of papers (class and subject pairs) and how many of them have a date (15a-2; 0 in 15a-1). */
  papers: number;
  datedPapers: number;
  /** Null until 15b: `{ done: 120, of: 480 }` papers entered. */
  marksEntered: { done: number; of: number } | null;
  /** Null until 15c: `{ published: 3, of: 6 }` classes. */
  results: { published: number; of: number } | null;
  status: ExamStatus;
  /** Tag "Reopened" on the row. */
  reopened: boolean;
  source: ExamSourceDto;
  setupReady: ExamSetupReadyDto;
  can: { edit: boolean; delete: boolean; reopen: boolean };
  /** Why Edit is disabled for this row ("This class is outside your section.", "Marks entry has started..."), or null. */
  readOnlyReason: string | null;
}

export interface ExamTilesDto {
  total: number;
  planned: number;
  scheduled: number;
  marksEntry: number;
  locked: number;
  published: number;
}

/** One step of the order-of-work strip (set up, send date sheet, enter marks, lock, publish results, report cards). */
export interface ExamStripStepDto {
  key: 'setup' | 'datesheet' | 'marks' | 'lock' | 'results' | 'report_cards';
  label: string;
  state: 'done' | 'current' | 'todo';
  /** "6 of 8 exams set up" or "Comes in a later part"; null when there is nothing to say. */
  text: string | null;
}

export interface ExamListCan {
  /** Add exam, Use board pack and Copy from last year. */
  add: boolean;
  usePack: boolean;
  copyYear: boolean;
  /** The tabs Grading scales, Term formula and Exam settings are shown (exam cell and Vice Principal; hidden for a teacher, the Administrative Officer and Trustees). */
  viewSetup: boolean;
  /** Download the exam list as CSV. */
  exportList: boolean;
}

export interface ExamListDto {
  year: ExamYearDto;
  years: ExamYearChoiceDto[];
  items: ExamListItemDto[];
  total: number;
  tiles: ExamTilesDto;
  options: ExamOptionsDto;
  strip: ExamStripStepDto[];
  /** Groups whose scale or formula is not Ready yet, one sentence each ("Classes 9 to 10: the formula for Term 2 is a draft."). Empty for a reader outside the exam cell. */
  notReady: { groupId: string; groupName: string; text: string }[];
  can: ExamListCan;
  /** The reason Add and the other buttons are disabled: role, closed year, frozen school, read-only billing, Trustee. */
  readOnlyReason: string | null;
}

/* ---------- a2: one exam, its papers and components ---------- */

export interface ExamComponentDto {
  /** Null for a row not saved yet (never returned by the server). */
  id: string | null;
  name: string;
  /** A whole number 1 to the paper maximum. */
  max: number;
  order: number;
  enteredBy: ComponentEnteredBy;
}

export interface ExamPaperRowDto {
  /** Stable client key `classId:stream:subjectId`. */
  key: string;
  /** The paper id, or null when the subject is not in the exam. Kept when a save replaces the papers (15a-2 hangs dates on it). */
  id: string | null;
  classId: string;
  /** Stream key of Classes 11 and 12, or "". */
  stream: string;
  streamName: string | null;
  subjectId: string;
  subjectName: string;
  subjectType: SubjectType;
  inExam: boolean;
  kind: ExamPaperKind;
  /** A co-scholastic subject that the school also gives marks ("Also give marks"). False for every other subject. */
  alsoMarks: boolean;
  /** The paper maximum; the exam default for a subject that is not in the exam yet. */
  max: number;
  countsInTerm: boolean;
  components: ExamComponentDto[];
  /** Sum of the component maximums (0 with no component) and `max - sum` when there are components, else 0. */
  componentSum: number;
  difference: number;
  /** The teacher of the subject in the class today, or "No teacher allotted" (R7, R30); never an error. */
  teacherText: string;
  /** "Not in this exam", "Graded A to C on the report card" or null. */
  note: string | null;
}

export interface ExamClassPapersDto {
  classId: string;
  classLabel: string;
  inScope: boolean;
  rows: ExamPaperRowDto[];
}

export interface ExamLimitsDto {
  nameMax: number;
  maxMarksMin: number;
  maxMarksMax: number;
  componentNameMax: number;
  componentsPerPaperMax: number;
  reopenReasonMin: number;
  reopenReasonMax: number;
}

export interface ExamReopenDto {
  by: string;
  at: number;
  reason: string;
}

export interface ExamDto extends Omit<ExamListItemDto, 'can' | 'readOnlyReason'> {
  yearId: string;
  /** Marks entry has started: papers, components and the classes are refused (R12). */
  setupLocked: boolean;
  /** The sentence for the lock ("Marks entry has started. Ask the Principal to reopen the setup."), or null. */
  lockText: string | null;
  reopen: ExamReopenDto | null;
  /** One block per class of the exam, in class order. */
  classPapers: ExamClassPapersDto[];
  /** The term formula lines that use this exam, as text, for the preview ("Periodic tests of Term 1, best 2 of 3: 10 of 100"). */
  formulaText: string[];
  options: ExamOptionsDto;
  limits: ExamLimitsDto;
  createdBy: string;
  createdAt: number;
  can: {
    edit: boolean;
    /** Save papers and components. */
    editPapers: boolean;
    delete: boolean;
    reopen: boolean;
  };
  readOnlyReason: string | null;
  /** Why Delete is disabled ("Only a Planned exam with no dated paper and no marks can be deleted."), or null. */
  deleteReason: string | null;
}

export interface ExamInputDto {
  name: string;
  type: ExamType;
  termId: string;
  groupId: string;
  classIds: string[];
  /** Required except for an Internal assessment. */
  from: string | null;
  to: string | null;
  defaultMax: number;
  /** A create sent twice with the same key is saved once and answered with `duplicate: true`. */
  clientRequestId?: string;
}

export interface ExamComponentInputDto {
  name: string;
  max: number;
  enteredBy: ComponentEnteredBy;
}

/** One paper to keep. Rows of subjects that are left out are simply not sent. Matched to the saved papers by class, stream and subject. */
export interface ExamPaperInputDto {
  classId: string;
  stream: string;
  subjectId: string;
  max: number;
  countsInTerm: boolean;
  /** Empty: one implicit component "Total". */
  components: ExamComponentInputDto[];
}

export interface ExamPapersInputDto {
  rows: ExamPaperInputDto[];
}

export interface ExamReopenInputDto {
  reason: string;
}

export interface ExamSaveResultDto {
  id: string;
  message: string;
  /** For example papers whose maximum is no longer the exam default; never blocks. */
  warnings: ExamProblemDto[];
  duplicate: boolean;
}

export interface ExamDeleteResultDto {
  message: string;
}

export interface ExamReopenResultDto {
  message: string;
}

/** POST `/exams/export`: the exam list of the year as CSV (exam, type, term, group, classes, dates, maximum, counts in term as, status). */
export interface ExamExportInputDto {
  yearId?: string;
}

/* ---------- a3: starter pack and copy from last year ---------- */

export interface ExamPackPreviewQuery {
  groupId: string;
  /** The year the pack is for; omitted: the Current year (else the nearest Upcoming one). Added by the 15a-1 backend. */
  yearId?: string;
}

export interface ExamPackExamDto {
  name: string;
  type: ExamType;
  /** 1 or 2: the position of the term in the year. */
  termNo: number;
  /** The year's term it lands in, or null when the year has no such term ("This year has one term."). */
  termName: string | null;
  classText: string;
  defaultMax: number;
  /** "Notebook 5, Subject enrichment 5" or "" */
  componentsText: string;
  action: 'create' | 'skip';
  /** For a skip: "Already exists." or "This year has one term." */
  reason: string | null;
}

export interface ExamPackSchemeDto {
  presetKey: GradingPresetKey;
  name: string;
  /** `marks`: the scale of the group; `co_scholastic`: the co-scholastic scale. */
  use: 'marks' | 'co_scholastic';
  action: 'create' | 'exists';
}

export interface ExamPackFormulaDto {
  /** "Term 1", "Term 2" or "Year" */
  label: string;
  /** "Periodic tests best 2 of 3: 10, Internal assessment: 10, Half-yearly: 80 (total 100)" */
  text: string;
  action: 'create' | 'exists';
}

export interface ExamPackPreviewDto {
  board: Board;
  groupId: string;
  groupName: string;
  /** False: the group has no starter list (pre-primary, Classes 11 to 12, a board without a pack). */
  available: boolean;
  /** "No starter list for this group yet. Add the exams by hand." when not available. */
  unavailableText: string | null;
  /** "Starter list. Confirm with a school before launch." */
  note: string;
  exams: ExamPackExamDto[];
  schemes: ExamPackSchemeDto[];
  formulas: ExamPackFormulaDto[];
  counts: { create: number; skip: number };
}

export interface ExamPackApplyInputDto {
  groupId: string;
  /** The year the pack is for; omitted: the Current year (else the nearest Upcoming one). Added by the 15a-1 backend. */
  yearId?: string;
  clientRequestId?: string;
}

export interface ExamSkippedDto {
  name: string;
  reason: string;
}

export interface ExamPackResultDto {
  created: number;
  skipped: ExamSkippedDto[];
  /** Formulas (Draft) and schemes created. */
  formulas: number;
  schemes: number;
  examIds: string[];
  /** "Created 6 exams, skipped 1." */
  message: string;
  duplicate: boolean;
}

export interface ExamCopyMappingDto {
  /** "Class 7" of the source year */
  from: string;
  /** "Class 7" of this year, or null when the class does not exist this year (skipped). */
  to: string | null;
}

export interface ExamCopySourceDto {
  yearId: string;
  name: string;
  status: YearStatus;
  exams: number;
  groups: number;
  schemes: number;
  formulas: number;
  classes: ExamCopyMappingDto[];
  /** Terms by position: "Term 1" to "Term 1"; a null `to` is skipped. */
  terms: { from: string; to: string | null }[];
  canCopy: boolean;
  /** Why not ("This year already has every one of these exams."), or null. */
  reason: string | null;
}

export interface ExamCopySourcesDto {
  targetYear: ExamYearChoiceDto;
  sources: ExamCopySourceDto[];
  /** "No earlier year with exams to copy from." when `sources` is empty. */
  emptyText: string | null;
}

export interface ExamCopyInputDto {
  sourceYearId: string;
  targetYearId: string;
  clientRequestId?: string;
}

export interface ExamCopyResultDto {
  created: number;
  skipped: ExamSkippedDto[];
  groups: number;
  schemes: number;
  formulas: number;
  message: string;
  duplicate: boolean;
}

/* ---------- a4: grading scales ---------- */

export interface GradingBandDto {
  label: string;
  /** Whole percents 0 to 100; null for a co-scholastic grade. */
  from: number | null;
  to: number | null;
  /** 0 to 10, optional. */
  point: number | null;
  description: string;
  /** Worked out by the server: the band lies wholly below the pass mark. Never sent. */
  belowPass: boolean;
}

export interface GradingBandInputDto {
  label: string;
  from: number | null;
  to: number | null;
  point: number | null;
  description: string;
}

export interface GradingSourceDto {
  kind: 'preset' | 'own';
  presetKey: GradingPresetKey | null;
  /** "Starter list: CBSE 8-point" or "Made by this school". */
  text: string;
}

export interface GradingSchemeDto {
  id: string;
  name: string;
  type: GradingType;
  /** Best grade first. */
  bands: GradingBandDto[];
  /** Whole percent 0 to 100; null for `descriptive` and `co_scholastic`. */
  passMark: number | null;
  /** The exam groups this scale is attached to (the marks scale or the co-scholastic scale of each). */
  groups: ExamGroupRefDto[];
  source: GradingSourceDto;
  version: number;
  status: SetupStatus;
  readyBy: string | null;
  readyAt: number | null;
  /** An exam of an attached group is at Marks entry or later: a change then needs a reason and the scale stays Ready (decision EXD9). */
  inUse: boolean;
  inUseText: string | null;
  /** Gaps, passMark inside a band, wrong count: shown under the editor; "Ready" is refused while any exists. */
  problems: ExamProblemDto[];
  updatedBy: string;
  updatedAt: number;
  can: { edit: boolean; ready: boolean; delete: boolean };
  /** Why the buttons are disabled for this scale, or null. */
  readOnlyReason: string | null;
}

/** A starter scale as the "Add a scale" dialog lists it. */
export interface GradingPresetDto {
  key: GradingPresetKey;
  name: string;
  type: GradingType;
  passMark: number | null;
  bands: GradingBandDto[];
  note: string;
  /** This year already has a scale made from it (a second copy is allowed but asked for). */
  added: boolean;
}

/** A group as the scale editor shows it, with what is attached now. */
export interface GradingGroupDto extends ExamGroupRefDto {
  board: Board;
  classText: string;
  noFormalExams: boolean;
  schemeId: string | null;
  schemeName: string | null;
  coSchemeId: string | null;
  coSchemeName: string | null;
}

export interface GradingLimitsDto {
  nameMax: number;
  labelMax: number;
  descriptionMax: number;
  pointMax: number;
  reasonMin: number;
  reasonMax: number;
}

export interface GradingListDto {
  year: ExamYearDto;
  years: ExamYearChoiceDto[];
  schemes: GradingSchemeDto[];
  groups: GradingGroupDto[];
  presets: GradingPresetDto[];
  limits: GradingLimitsDto;
  can: { create: boolean; edit: boolean; ready: boolean };
  readOnlyReason: string | null;
}

export interface GradingSaveInputDto {
  name: string;
  type: GradingType;
  bands: GradingBandInputDto[];
  passMark: number | null;
  /** The groups this scale is attached to after the save. A group that had another scale of the same use (marks or co-scholastic) moves to this one. */
  groupIds: string[];
  /** Required (10 to 200 characters) when the scale is in use: the change is logged. */
  reason?: string;
}

export interface GradingCreateInputDto extends GradingSaveInputDto {
  yearId: string;
  /** When set, `name`, `type`, `bands` and `passMark` are taken from the starter scale (and may still be sent to override). */
  presetKey?: GradingPresetKey;
  clientRequestId?: string;
}

export interface GradingSaveResultDto {
  id: string;
  status: SetupStatus;
  problems: ExamProblemDto[];
  message: string;
  duplicate: boolean;
}

export interface GradingDeleteResultDto {
  message: string;
}

export interface GradingReadyResultDto {
  id: string;
  message: string;
}

/* ---------- exam groups (a6, and the pickers of a4 and a5) ---------- */

export interface ExamGroupDto extends ExamGroupRefDto {
  board: Board;
  classKeys: ClassKey[];
  /** "Classes 9 to 10" */
  classText: string;
  noFormalExams: boolean;
  /** The scales attached for the year the page shows (a scheme lists its groups; the group has no scheme field of its own). */
  schemeId: string | null;
  schemeName: string | null;
  coSchemeId: string | null;
  coSchemeName: string | null;
  /** Exams of the group in the year shown. */
  exams: number;
  /** An exam of the group has started marks entry in any year: the classes of this group cannot change (R12). */
  locked: boolean;
  readiness: ExamGroupReadinessDto;
}

export interface ExamGroupsDto {
  year: ExamYearDto;
  years: ExamYearChoiceDto[];
  groups: ExamGroupDto[];
  /** Every class of the year with the group it is in; a class in no group is listed with `groupId: null` (the page asks to place it). */
  classes: ExamClassDto[];
  limits: { nameMax: number; groupsMax: number };
  can: { edit: boolean };
  readOnlyReason: string | null;
}

export interface ExamGroupInputDto {
  /** Absent for a new group (a split). A group missing from the list is removed (a merge): refused while it has exams in any year (`GROUP_HAS_EXAMS`). */
  id?: string;
  name: string;
  board: Board;
  classKeys: ClassKey[];
  noFormalExams: boolean;
}

/** PUT `/groups`: the whole layout of the school (groups are not per year). Every class of the school is in exactly one group per board. */
export interface ExamGroupsInputDto {
  groups: ExamGroupInputDto[];
}

export interface ExamGroupsSaveResultDto {
  message: string;
  groups: ExamGroupRefDto[];
}

/* ---------- a5: term and year formulas ---------- */

/** What a formula line counts. `term` is for Year formulas only. */
export type FormulaSourceDto =
  | { kind: 'exam'; examId: string }
  | { kind: 'type_set'; examType: ExamType }
  | { kind: 'component'; examId: string; componentName: string }
  | { kind: 'term'; termId: string };

/** One test the calculator can be fed: the exam (or its component) and its maximum. */
export interface FormulaTestDto {
  label: string;
  max: number;
}

export interface FormulaLineDto {
  id: string;
  source: FormulaSourceDto;
  /** "Periodic tests of Term 1", "Half-yearly", "Notebook of Internal Assessment 1", "Term 1" */
  sourceText: string;
  /** Marks out of the term total, a multiple of 0.1. */
  contributes: number;
  /** Count only the best N tests of a `type_set`; null counts every test (their average, scaled). */
  bestOf: number | null;
  /** How many tests a `type_set` has now (M); null for the other sources. */
  testCount: number | null;
  /** The tests behind the line, for the calculator rows. One entry for an exam, a component or a term. */
  tests: FormulaTestDto[];
  /** "out of 40" */
  maxText: string;
  /** A sentence when this line cannot work yet ("No periodic tests in Term 1 for this group yet."), else null. */
  problem: string | null;
}

/** A source the "Add line" menu offers. */
export interface FormulaSourceChoiceDto {
  source: FormulaSourceDto;
  text: string;
  testCount: number;
  max: number | null;
  /** The line is already in the formula. */
  used: boolean;
}

/** One exam of the group and term with what the formula makes of it ("10 of 100"); the same text as `countsInTerm` on the list. */
export interface FormulaExamCountDto {
  examId: string;
  examName: string;
  text: string;
}

export interface FormulaLimitsDto {
  totalMin: number;
  totalMax: number;
  linesMax: number;
  step: number;
}

export interface FormulaDto {
  /** Null while no formula is saved for this tab yet (the page offers to start one). */
  id: string | null;
  kind: FormulaKind;
  /** Null for a Year formula. */
  termId: string | null;
  /** "Term 1" or "Year" */
  label: string;
  groupId: string;
  groupName: string;
  classText: string;
  termTotal: number;
  roundTo: RoundTo;
  lines: FormulaLineDto[];
  /** Sum of the contributions and `termTotal - sum`; the page shows the red difference. */
  sum: number;
  difference: number;
  status: SetupStatus | 'none';
  readyBy: string | null;
  readyAt: number | null;
  version: number;
  /** Weights not equal to the total, lines that cannot work, best-of out of range: "Ready" is refused while any exists. */
  problems: ExamProblemDto[];
  /** What each exam of the group and term counts as. Empty for a Year formula. */
  examCounts: FormulaExamCountDto[];
  /** The sources the "Add line" menu offers. */
  choices: FormulaSourceChoiceDto[];
  /** The scale of the group (for the calculator's grade) or null. */
  scheme: { id: string; name: string; status: SetupStatus } | null;
  limits: FormulaLimitsDto;
  can: { edit: boolean; ready: boolean; delete: boolean; calc: boolean };
  readOnlyReason: string | null;
  /** Ready by the Principal only; the sentence under the button for others ("The Principal marks this Ready."). */
  readyReason: string | null;
  /** An exam of the group in this term (or, for a Year formula, any term) has started marks entry: a change needs a reason (EXD9). Added by the 15a-1 backend. */
  inUse?: boolean;
  inUseText?: string | null;
}

export interface FormulaTabDto {
  /** `term:<termId>` or `year`. */
  key: string;
  termId: string | null;
  label: string;
  status: SetupState;
  /** First problem, for the tab badge tooltip. */
  text: string | null;
}

export interface FormulaGroupOverviewDto {
  group: ExamGroupRefDto;
  classText: string;
  noFormalExams: boolean;
  inScope: boolean;
  tabs: FormulaTabDto[];
  scheme: { id: string; name: string; status: SetupStatus } | null;
}

export interface FormulaOverviewDto {
  year: ExamYearDto;
  years: ExamYearChoiceDto[];
  groups: FormulaGroupOverviewDto[];
  can: { edit: boolean; ready: boolean };
  readOnlyReason: string | null;
}

export interface FormulaLineInputDto {
  source: FormulaSourceDto;
  contributes: number;
  bestOf: number | null;
}

export interface FormulaSaveInputDto {
  yearId: string;
  groupId: string;
  kind: FormulaKind;
  /** Required for a Term formula, null for a Year formula. */
  termId: string | null;
  termTotal: number;
  roundTo: RoundTo;
  lines: FormulaLineInputDto[];
  /** Required (10 to 200 characters) when the formula is in use (decision EXD9). */
  reason?: string;
}

export interface FormulaSaveResultDto {
  id: string;
  status: SetupStatus;
  /** Weights not equal to the total and the like. A Draft is always saved; the problems come back here. */
  problems: ExamProblemDto[];
  message: string;
}

export interface FormulaDeleteResultDto {
  message: string;
}

export interface FormulaReadyResultDto {
  id: string;
  message: string;
}

/** One test of the calculator. `marks` is empty when a code is chosen. */
export interface FormulaCalcTestDto {
  label: string;
  marks: number | null;
  max: number;
  code: MarkCode | null;
}

export interface FormulaCalcSampleDto {
  /** Index of the line in `lines`. */
  lineIndex: number;
  tests: FormulaCalcTestDto[];
}

/** POST `/formula/calc`: the unsaved formula and a sample student. The answer comes from the same pure function the results use (`computeTerm`). */
export interface FormulaCalcInputDto {
  yearId: string;
  groupId: string;
  kind: FormulaKind;
  termId: string | null;
  termTotal: number;
  roundTo: RoundTo;
  lines: FormulaLineInputDto[];
  sample: FormulaCalcSampleDto[];
  /** The scale for the grade; omitted: the scale of the group. */
  schemeId?: string | null;
}

export interface FormulaCalcLineDto {
  lineIndex: number;
  /** The tests that counted: "PT 2 36/40", "PT 3 30/40". */
  used: string[];
  /** The tests left out: "PT 1 (medical leave)". */
  leftOut: string[];
  /** Percent of the counted tests (two decimals) and the marks it makes in the term; null when the whole line is left out. */
  percent: number | null;
  scaled: number | null;
  /** "Best 2 of 3: average 82.5 percent, 8.25 of 10" */
  text: string;
}

export interface FormulaCalcResultDto {
  lines: FormulaCalcLineDto[];
  /** The total kept to two decimals and the maximum after left-out lines; `totalText` is the shown, rounded value ("77 of 100"). */
  total: number;
  max: number;
  totalText: string;
  /** Percent of the maximum, whole number rounded half up (the grade is looked up on it, decision EXD11); null when everything is left out. */
  percent: number | null;
  grade: { label: string; point: number | null; description: string; belowPass: boolean } | null;
  belowPass: boolean;
  /** "Below the pass mark of 33" or "All lines left out." and similar. */
  note: string | null;
  problems: ExamProblemDto[];
}

/* ---------- a6: exam settings and the exam cell ---------- */

export interface ExamCellScopeDto {
  kind: ExamCellScopeKind;
  /** The chosen exam groups for `groups`; empty for `whole`. Groups belong to the school and stay from year to year. */
  groupIds: string[];
}

export interface ExamCellMemberDto {
  staffId: string;
  name: string;
  designation: string;
  scope: ExamCellScopeDto;
  /** "Whole school" or "Classes 9 to 10". */
  scopeText: string;
}

/** Who is exam cell without being named: the Vice Principal and the leaders in scope (D3). Read only, so the page can say who already has the rights. */
export interface ExamCellLeaderDto {
  name: string;
  roleText: string;
  scopeText: string;
}

export interface ExamStaffChoiceDto {
  staffId: string;
  name: string;
  designation: string;
}

export interface ExamSettingsLimitsDto {
  noticeDaysMin: number;
  noticeDaysMax: number;
  reminderTimeMin: string;
  reminderTimeMax: string;
  reportingMinutesMin: number;
  reportingMinutesMax: number;
  invigilatorsMin: number;
  invigilatorsMax: number;
  instructionsMax: number;
  membersMax: number;
}

export interface ExamSettingsDto {
  settings: ExamSettingsValues;
  members: ExamCellMemberDto[];
  /** Vice Principal and leaders who are exam cell by their role. */
  leaders: ExamCellLeaderDto[];
  staffChoices: ExamStaffChoiceDto[];
  /** The school's exam groups for the member scope picker. */
  groups: ExamGroupRefDto[];
  /** Plain sentences: "A date sheet should go out 7 days before the first paper; families get a reminder at 6:00 pm the evening before." */
  preview: string[];
  /** The school's quiet hours as text ("9:00 pm to 7:00 am"), so the reminder helper can name them. */
  quietHoursText: string;
  saved: boolean;
  updatedBy: string | null;
  updatedAt: number | null;
  limits: ExamSettingsLimitsDto;
  can: { edit: boolean };
  readOnlyReason: string | null;
}

export interface ExamCellMemberInputDto {
  staffId: string;
  scope: ExamCellScopeDto;
}

export interface ExamSettingsInputDto {
  settings: ExamSettingsValues;
  members: ExamCellMemberInputDto[];
}

export interface ExamSettingsSaveResultDto {
  message: string;
  preview: string[];
}
