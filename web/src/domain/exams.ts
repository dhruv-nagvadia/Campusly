/**
 * Flow 15a-1: exam setup, grading scales, term formulas and exam settings. Constants, types, labels, limits, the starter grading scales and the
 * fixed sentences that the screens and the mock server share. The pure rules (exam cell access, band checks, `computeTerm`, grade lookup, counts
 * text, pack and copy) are added by the backend of this part in `src/domain/examGrading.ts` and `src/domain/examPack.ts`; nothing here computes.
 * Brief: docs/flows/15-exams-marks-results/0-requirements-15a-exams-datesheets.md (3.1 to 3.6, 4 R1 to R16, 11 screens a1 to a6, "Part 15a-1 contract").
 */
import type { ClassKey } from './school';
import { PACK_NOTE } from './boardPack';

/* ---------- exams ---------- */

/** `periodic_test`: papers and dates, may sit in a best-of-N set. `internal_assessment`: parts only (Notebook, Subject enrichment), no dates (R6). */
export const EXAM_TYPES = ['periodic_test', 'internal_assessment', 'term_exam', 'other'] as const;
export type ExamType = (typeof EXAM_TYPES)[number];
export const EXAM_TYPE_LABELS: Record<ExamType, string> = {
  periodic_test: 'Periodic test',
  internal_assessment: 'Internal assessment',
  term_exam: 'Term exam',
  other: 'Other',
};
export const EXAM_TYPE_HELP: Record<ExamType, string> = {
  periodic_test: 'Short tests of the term. A formula can count the best 2 of 3.',
  internal_assessment: 'Notebook, subject enrichment and similar parts. No dates; marks are entered when the school decides.',
  term_exam: 'The main exam of the term, for example Half-yearly or Annual.',
  other: 'Any other assessment. It counts in the term only when the formula uses it.',
};
/** An Internal assessment has no date sheet and no dates (R3, R6): its from and to dates may be empty and it stays Planned until marks entry opens. */
export const EXAM_TYPE_HAS_DATES: Record<ExamType, boolean> = { periodic_test: true, internal_assessment: false, term_exam: true, other: true };

/** Derived at every read (R13). `locked` and `published` are written by 15b and 15c and tracked per class there; the exam shows the least advanced class. */
export const EXAM_STATUSES = ['planned', 'scheduled', 'marks_entry', 'locked', 'published'] as const;
export type ExamStatus = (typeof EXAM_STATUSES)[number];
export const EXAM_STATUS_LABELS: Record<ExamStatus, string> = {
  planned: 'Planned',
  scheduled: 'Scheduled',
  marks_entry: 'Marks entry',
  locked: 'Locked',
  published: 'Published',
};
/** Marks entry has started when the status is one of these: papers, components and groups are then refused (R12). */
export const EXAM_STATUSES_AFTER_SETUP: readonly ExamStatus[] = ['marks_entry', 'locked', 'published'];

export const EXAM_NAME_MAX = 80;
export const EXAM_MAX_MARKS_MIN = 1;
export const EXAM_MAX_MARKS_MAX = 500;
export const EXAM_REOPEN_REASON_MIN = 10;
export const EXAM_REOPEN_REASON_MAX = 200;

/** Where an exam came from (`source` of the list row). */
export type ExamSourceKind = 'pack' | 'copy' | 'own';

/** A paper (an exam subject of one class) is `marks` or, for a co-scholastic subject left out of marks, `grade_only` (R7; such a row has no paper). */
export type ExamPaperKind = 'marks' | 'grade_only';

/** Components (Theory 80, Practical 20; Notebook 5): the name, the maximum and which part of the allocation enters it (15b D15). */
export const COMPONENT_ENTERED_BY = ['whole', 'theory', 'practical'] as const;
export type ComponentEnteredBy = (typeof COMPONENT_ENTERED_BY)[number];
export const COMPONENT_ENTERED_BY_LABELS: Record<ComponentEnteredBy, string> = {
  whole: 'The subject teacher',
  theory: 'The theory teacher',
  practical: 'The practical teacher',
};
export const COMPONENT_NAME_MAX = 40;
export const COMPONENTS_PER_PAPER_MAX = 6;
/** Suggested names in the component box (free text is allowed). */
export const COMPONENT_NAME_SUGGESTIONS = ['Theory', 'Practical', 'Internal', 'Notebook', 'Subject enrichment'] as const;
/** The name shown for a paper that has no component (one implicit component, R10). */
export const IMPLICIT_COMPONENT_NAME = 'Total';

/** Marks codes shared with 15b (M6). In 15a they appear in the calculator only. AB counts zero; ML and EX are left out of the total and the maximum (R16). */
export const MARK_CODES = ['AB', 'ML', 'EX'] as const;
export type MarkCode = (typeof MARK_CODES)[number];
export const MARK_CODE_LABELS: Record<MarkCode, string> = { AB: 'Absent', ML: 'Medical leave', EX: 'Exempt' };

/* ---------- grading scales ---------- */

/**
 * `eight_point` and `nine_point` are the CBSE-style scales (8 or 9 bands), `five_point` has 5 bands, `cgpa` is any scale with grade points on every band,
 * `percentage` has no bands (marks and percent only), `descriptive` is a few words (Beginner, Progressing, Proficient), `co_scholastic` is a short list
 * of grades chosen by a teacher (A, B, C), with no percent ranges and no pass mark (15c grades Art, Physical Education and similar subjects with it).
 */
export const GRADING_TYPES = ['eight_point', 'nine_point', 'five_point', 'cgpa', 'percentage', 'descriptive', 'co_scholastic'] as const;
export type GradingType = (typeof GRADING_TYPES)[number];
export const GRADING_TYPE_LABELS: Record<GradingType, string> = {
  eight_point: '8-point',
  nine_point: '9-point',
  five_point: '5-point',
  cgpa: 'CGPA',
  percentage: 'Percentage only',
  descriptive: 'Descriptive',
  co_scholastic: 'Co-scholastic',
};
/** How many bands a type needs: exact for the point scales, a range for the others; `percentage` has none. */
export const GRADING_BAND_COUNTS: Record<GradingType, { min: number; max: number }> = {
  eight_point: { min: 8, max: 8 },
  nine_point: { min: 9, max: 9 },
  five_point: { min: 5, max: 5 },
  cgpa: { min: 2, max: 12 },
  percentage: { min: 0, max: 0 },
  descriptive: { min: 2, max: 6 },
  co_scholastic: { min: 2, max: 6 },
};
/** Types that carry a pass mark. `descriptive` and `co_scholastic` never fail a student. */
export const GRADING_TYPES_WITH_PASS_MARK: readonly GradingType[] = ['eight_point', 'nine_point', 'five_point', 'cgpa', 'percentage'];
/** Types whose bands have percent ranges 0 to 100 that must cover everything without a gap or an overlap. */
export const GRADING_TYPES_WITH_RANGES: readonly GradingType[] = ['eight_point', 'nine_point', 'five_point', 'cgpa', 'descriptive'];
/** Types whose every band must carry a grade point. */
export const GRADING_TYPES_NEEDING_POINTS: readonly GradingType[] = ['cgpa'];

export const GRADING_NAME_MAX = 60;
export const GRADE_LABEL_MAX = 20;
export const GRADE_DESCRIPTION_MAX = 60;
export const GRADE_POINT_MAX = 10;
export const PASS_MARK_DEFAULT = 33;
export const GRADING_CHANGE_REASON_MIN = 10;
export const GRADING_CHANGE_REASON_MAX = 200;

/** The status of a scheme or a formula: the Principal alone marks it Ready (D4, R15). */
export const SETUP_STATUSES = ['draft', 'ready'] as const;
export type SetupStatus = (typeof SETUP_STATUSES)[number];
export const SETUP_STATUS_LABELS: Record<SetupStatus, string> = { draft: 'Draft', ready: 'Ready' };
/** What a group shows for a scheme or a formula that does not exist yet. */
export type SetupState = 'none' | SetupStatus;

/** One band of a starter scale. `from` and `to` are whole percents (null for a co-scholastic grade); `point` is optional. */
export interface GradingBandSpec {
  label: string;
  from: number | null;
  to: number | null;
  point: number | null;
  description: string;
}

export const GRADING_PRESET_KEYS = ['cbse_8', 'cbse_9', 'gseb_9', 'cbse_co_3', 'descriptive_3', 'percentage'] as const;
export type GradingPresetKey = (typeof GRADING_PRESET_KEYS)[number];

export interface GradingPresetSpec {
  key: GradingPresetKey;
  name: string;
  type: GradingType;
  /** Null for the types without a pass mark. */
  passMark: number | null;
  bands: readonly GradingBandSpec[];
  /** One line shown under the preset (where the table comes from and what to confirm). */
  note: string;
}

const B = (label: string, from: number, to: number, point: number | null = null, description = ''): GradingBandSpec => ({ label, from, to, point, description });
const CO = (label: string): GradingBandSpec => ({ label, from: null, to: null, point: null, description: '' });

const CBSE_BANDS_TOP = [B('A1', 91, 100, 10), B('A2', 81, 90, 9), B('B1', 71, 80, 8), B('B2', 61, 70, 7), B('C1', 51, 60, 6), B('C2', 41, 50, 5), B('D', 33, 40, 4)];

/**
 * The starter scales (D1). **Starter values, not an official scheme:** the SRS gives the CBSE 8-point scale, public sources give a 9-point scale for GSEB
 * and (2026) for CBSE; the school attaches the one it uses and edits its own copy. The descriptive thresholds are an assumption of this product.
 */
export const GRADING_PRESETS: Record<GradingPresetKey, GradingPresetSpec> = {
  cbse_8: {
    key: 'cbse_8',
    name: 'CBSE 8-point',
    type: 'eight_point',
    passMark: PASS_MARK_DEFAULT,
    bands: [...CBSE_BANDS_TOP, B('E', 0, 32, 0)],
    note: 'The scale given in the product specification. A 2026 source says CBSE Class 10 uses 9 points: confirm with the board.',
  },
  cbse_9: {
    key: 'cbse_9',
    name: 'CBSE 9-point',
    type: 'nine_point',
    passMark: PASS_MARK_DEFAULT,
    bands: [...CBSE_BANDS_TOP, B('E1', 21, 32, 0), B('E2', 0, 20, 0)],
    note: 'The 9-point scale A1 to E2 with grade points. Confirm with the board before using it.',
  },
  gseb_9: {
    key: 'gseb_9',
    name: 'GSEB 9-point',
    type: 'nine_point',
    passMark: PASS_MARK_DEFAULT,
    bands: [B('A1', 91, 100), B('A2', 81, 90), B('B1', 71, 80), B('B2', 61, 70), B('C1', 51, 60), B('C2', 41, 50), B('D', 33, 40), B('E1', 21, 32), B('E2', 0, 20)],
    note: 'The 9-point scale used in public sources for the Gujarat board, without grade points. Confirm with the board.',
  },
  cbse_co_3: {
    key: 'cbse_co_3',
    name: 'Co-scholastic A to C',
    type: 'co_scholastic',
    passMark: null,
    bands: [CO('A'), CO('B'), CO('C')],
    note: 'Three grades chosen by a teacher for Art, Physical Education and similar subjects.',
  },
  descriptive_3: {
    key: 'descriptive_3',
    name: 'Descriptive 3-level',
    type: 'descriptive',
    passMark: null,
    bands: [B('Proficient', 70, 100), B('Progressing', 40, 69), B('Beginner', 0, 39)],
    note: 'Words instead of grades for the early classes. The percent limits are a starting point to edit.',
  },
  percentage: {
    key: 'percentage',
    name: 'Percentage only',
    type: 'percentage',
    passMark: PASS_MARK_DEFAULT,
    bands: [],
    note: 'Marks and percent, no grade letters.',
  },
};

/* ---------- exam groups ---------- */

export const EXAM_GROUP_NAME_MAX = 40;
export const EXAM_GROUPS_MAX = 12;

/**
 * The starter groups of every school (3.2, Q6). A school keeps only the classes it has, per board; a group with no class is not created.
 * `noFormalExams` classes have no exams (BR-36-08, Q7).
 */
export const EXAM_GROUP_STARTERS: readonly { name: string; from: ClassKey; to: ClassKey; noFormalExams: boolean }[] = [
  { name: 'Pre-primary', from: 'nursery', to: 'sr_kg', noFormalExams: true },
  { name: 'Classes 1 to 2', from: '1', to: '2', noFormalExams: false },
  { name: 'Classes 3 to 5', from: '3', to: '5', noFormalExams: false },
  { name: 'Classes 6 to 8', from: '6', to: '8', noFormalExams: false },
  { name: 'Classes 9 to 10', from: '9', to: '10', noFormalExams: false },
  { name: 'Classes 11 to 12', from: '11', to: '12', noFormalExams: false },
];

/* ---------- term and year formulas ---------- */

/** `term`: combines the exams of one term into the term total. `year`: combines the terms into the year total (D5, Q22). */
export const FORMULA_KINDS = ['term', 'year'] as const;
export type FormulaKind = (typeof FORMULA_KINDS)[number];
/** `exam`: one exam. `type_set`: every exam of one type in the term and group (best of N is allowed). `component`: one component, by name, of one exam (for example Notebook of the Internal assessment). `term`: the total of a term (year formulas only). */
export const FORMULA_SOURCE_KINDS = ['exam', 'type_set', 'component', 'term'] as const;
export type FormulaSourceKind = (typeof FORMULA_SOURCE_KINDS)[number];

export const TERM_TOTAL_DEFAULT = 100;
export const TERM_TOTAL_MIN = 1;
export const TERM_TOTAL_MAX = 1000;
export const FORMULA_LINES_MAX = 8;
/** A contribution is a multiple of 0.1 between 0.1 and the total. */
export const CONTRIBUTION_STEP = 0.1;
/** `0`: the term total is kept to two decimals and shown rounded half up to a whole mark; `1`: shown to one decimal (Q21). */
export type RoundTo = 0 | 1;
export const ROUND_TO_VALUES: readonly RoundTo[] = [0, 1];
export const ROUND_TO_LABELS: Record<RoundTo, string> = { 0: 'Whole marks', 1: 'One decimal' };

/* ---------- exam settings (per school, 3.1) ---------- */

export const NOTICE_MODES = ['warn', 'block'] as const;
export type NoticeMode = (typeof NOTICE_MODES)[number];
export const NOTICE_MODE_LABELS: Record<NoticeMode, string> = { warn: 'Warn and ask for a reason', block: 'Block (the Principal can still send)' };
export const SEAT_MODES = ['seat_number', 'room_only'] as const;
export type SeatMode = (typeof SEAT_MODES)[number];
export const SEAT_MODE_LABELS: Record<SeatMode, string> = { seat_number: 'A seat number for each student', room_only: 'Room only' };
export const MIX_MODES = ['two_classes', 'own_classroom', 'three_classes'] as const;
export type MixMode = (typeof MIX_MODES)[number];
export const MIX_MODE_LABELS: Record<MixMode, string> = { two_classes: 'Two classes in a room (alternate rows)', own_classroom: 'Each class in its own classroom', three_classes: 'Up to three classes in a room' };

export const NOTICE_DAYS_MIN = 0;
export const NOTICE_DAYS_MAX = 60;
export const REMINDER_TIME_MIN = '16:00';
export const REMINDER_TIME_MAX = '20:30';
export const REPORTING_MINUTES_MIN = 0;
export const REPORTING_MINUTES_MAX = 120;
export const INVIGILATORS_MIN = 1;
export const INVIGILATORS_MAX = 4;
export const HALL_TICKET_INSTRUCTIONS_MAX = 600;
export const EXAM_CELL_MEMBERS_MAX = 20;

export const HALL_TICKET_INSTRUCTIONS_DEFAULT =
  'Report by the time printed on this ticket. Bring this hall ticket (on the phone is fine), a pen, pencil and geometry box. No phones or smart watches.';

export interface ExamSettingsValues {
  /** Whole days before the first paper by which the date sheet should reach families (15a-2 uses it). */
  noticeDays: number;
  noticeMode: NoticeMode;
  /** `HH:MM`, 16:00 to 20:30 and never inside the school's quiet hours. */
  reminderTime: string;
  /** Minutes before the paper starts that a student must report. */
  reportingMinutes: number;
  seatMode: SeatMode;
  mixMode: MixMode;
  invigilators: number;
  nonTeachingInvigilate: boolean;
  hallTicketPhoto: boolean;
  hallTicketSignature: boolean;
  hallTicketInstructions: string;
  /** The lowest class whose students see their own date sheet and hall ticket (US-40-10). */
  studentFromClass: ClassKey;
  /** The rounding a new formula starts with. */
  roundTo: RoundTo;
  /** Q18: every day of an exam range is a non-teaching day for the class, not only the days with a paper. */
  noClassesDuringExams: boolean;
}

export const EXAM_SETTINGS_DEFAULTS: ExamSettingsValues = {
  noticeDays: 7,
  noticeMode: 'warn',
  reminderTime: '18:00',
  reportingMinutes: 15,
  seatMode: 'seat_number',
  mixMode: 'two_classes',
  invigilators: 2,
  nonTeachingInvigilate: false,
  hallTicketPhoto: true,
  hallTicketSignature: true,
  hallTicketInstructions: HALL_TICKET_INSTRUCTIONS_DEFAULT,
  studentFromClass: '1',
  roundTo: 0,
  noClassesDuringExams: false,
};

/** An exam cell member sees and changes the exams of the whole school or of chosen exam groups only (D3). */
export type ExamCellScopeKind = 'whole' | 'groups';

/* ---------- fixed sentences ---------- */

export const EXAM_PACK_NOTE = PACK_NOTE;

export const EXAM_TEXTS = {
  denied: 'You cannot see this page.',
  outOfScope: 'This class is outside your section.',
  setupLocked: 'Marks entry has started. Ask the Principal to reopen the setup.',
  trusteeRead: 'Trustees can read exams but not change them.',
  roleRead: 'Only the exam cell can change exams.',
  principalOnlySettings: 'Only the Principal changes the exam settings.',
  principalOnlyGrading: 'Only the Principal changes grading scales.',
  principalOnlyReady: 'Only the Principal marks a formula or a scale Ready.',
  principalOnlyReopen: 'Only the Principal can reopen the setup.',
  yearClosed: (year: string) => `${year} is closed. It is read-only.`,
  noPack: 'No starter list for this group yet. Add the exams by hand.',
  noSourceYear: 'No earlier year with exams to copy from.',
  noExamsForClass: (cls: string) => `${cls} has no formal exams.`,
  examExists: (name: string, cls: string) => `${name} already exists for ${cls}.`,
  groupMismatch: 'Classes of different exam groups cannot share one exam.',
  dateRange: 'The last date cannot be before the first date.',
  dateOutsideYear: (start: string, end: string) => `Choose dates between ${start} and ${end}.`,
  componentsMismatch: (sum: number, max: number) => `Components add up to ${sum}, paper is ${max}.`,
  weightsNotTotal: (sum: number, total: number) => `Weights add up to ${sum}, not ${total}.`,
  bestOfRange: (tests: number) => (tests > 1 ? `Best of must be 1 to ${tests - 1}. Leave it empty to count every test.` : 'Best of needs two or more tests.'),
  bandsOverlap: (a: string, b: string) => `Bands ${a} and ${b} overlap.`,
  bandsGap: (from: number, to: number) => (from === to ? `No band covers ${from}.` : `No band covers ${from} to ${to}.`),
  passMarkInsideBand: (pass: number, label: string) => `Pass mark ${pass} falls inside the band ${label}. Split the band so the pass mark is where a band starts.`,
  notDeletable: 'Only a Planned exam with no dated paper and no marks can be deleted.',
  examInFormula: 'This exam is used in a formula. Remove it from the formula first.',
  reminderInQuietHours: 'The reminder time falls inside quiet hours. Choose a time between 16:00 and 20:30 outside quiet hours.',
  readyNeedsPrincipal: 'The Principal marks this Ready.',
  gradingAttached: 'This scale is used by an exam group. Detach it from its groups first.',
  changeAfterMarks: 'Marks entry has started for an exam of these classes. Give a reason: the change is logged and the scale stays Ready.',
  reopenNotStarted: 'Marks entry has not started, so there is nothing to reopen.',
  readyScheme: 'Scale marked Ready.',
  readyFormula: 'Formula marked Ready.',
  starterNote: EXAM_PACK_NOTE,
  formulaIncomplete: 'Fix the problems marked in the formula first.',
  bandsIncomplete: 'Fix the gaps in the bands first.',
  notDeletableScale: 'Only a Draft scale that no group uses can be deleted.',
  notDeletableFormula: 'Only a Draft formula that is not in use can be deleted.',
} as const;
