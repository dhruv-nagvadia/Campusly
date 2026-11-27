import type { RollRule, StudentGender, StudentStatus } from '@/domain/students';
import type { YearRefDto } from './academic';

/**
 * Flow 9 (divisions, roll numbers, My class) shapes.
 * Contract: docs/flows/9-student-records-import/0-requirements.md section 14B.
 */

/* ---------- divisions and roll numbers (screen 16) ---------- */

export interface PlacementClassDto {
  classId: string;
  key: string;
  /** "Class 6", "Nursery". */
  name: string;
  board: string;
  divisions: number;
  /** Students placed in a division of this class. */
  students: number;
  /** Students of this class who have no division yet. */
  unplaced: number;
  /** Divisions that are not locked. */
  unlocked: number;
  /** This person may place students and lock rolls of this class. */
  canPlace: boolean;
}

export interface PlacementDto {
  schoolId: string;
  schoolName: string;
  year: YearRefDto;
  /** The school's roll number rule (a setting of the school). */
  rule: RollRule;
  classes: PlacementClassDto[];
  unplaced: number;
  /** Divisions of the year that hold students and are not locked. */
  unlockedDivisions: number;
  can: { place: boolean; setDefaultRule: boolean };
  readOnlyReason: string | null;
}

export interface RosterStudentDto {
  enrolmentId: string;
  studentId: string;
  name: string;
  admissionNo: string;
  gender: StudentGender;
  roll: number | null;
  status: StudentStatus;
  pinned: boolean;
}

export interface DivisionCardDto {
  id: string;
  /** "6-A". */
  label: string;
  name: string;
  /** "Science (PCM)" for Class 11 and 12, else "". */
  stream: string;
  capacity: number;
  strength: number;
  boys: number;
  girls: number;
  other: number;
  seatsLeft: number;
  classTeacher: string | null;
  locked: boolean;
  lockedBy: string | null;
  lockedAt: number | null;
  unlockReason: string | null;
  confirmedBy: string | null;
  confirmedAt: number | null;
  problem: { note: string; by: string; at: number } | null;
  /** Every student has a roll number. */
  rollsApplied: boolean;
  /** Why Lock is disabled (null: it can be used). */
  lockReason: string | null;
  students: RosterStudentDto[];
}

export interface UnplacedStudentDto {
  enrolmentId: string;
  studentId: string;
  name: string;
  admissionNo: string;
  gender: StudentGender;
  dob: string;
}

export interface PlacementClassDetailDto {
  classId: string;
  key: string;
  name: string;
  rule: RollRule;
  divisions: DivisionCardDto[];
  unplaced: UnplacedStudentDto[];
  can: { edit: boolean; setDefaultRule: boolean };
  /** Why a button is disabled (null: it can be used). */
  reasons: { place: string | null; balance: string | null; apply: string | null; bulk: string | null };
  readOnlyReason: string | null;
}

/* ---------- changes ---------- */

export interface PlaceStudentsInput {
  classId: string;
}

export interface PlaceOneInput {
  enrolmentId: string;
  divisionId: string;
}

export interface MoveStudentInput {
  enrolmentId: string;
  divisionId: string;
  /** Needed when the student is in a division now (the move is kept in the history). */
  reason?: string;
  /** Keep the student in the new division when students are balanced. */
  pin?: boolean;
}

export interface BulkMoveInput {
  fromDivisionId: string;
  enrolmentIds: string[];
  divisionId: string;
  /** yyyy-mm-dd, inside the year and not later than today. */
  effective: string;
  reason: string;
}

export interface PinInput {
  enrolmentId: string;
  pinned: boolean;
}

export interface BalanceInput {
  classId: string;
}

export interface BalanceDivisionDto {
  id: string;
  label: string;
  capacity: number;
  before: { total: number; boys: number; girls: number; other: number };
  after: { total: number; boys: number; girls: number; other: number };
}

export interface BalanceMoveDto {
  enrolmentId: string;
  name: string;
  from: string;
  to: string;
}

export interface BalancePreviewDto {
  classId: string;
  className: string;
  /** Balanced by gender; "percentage" appears only when last year's results exist. */
  basis: 'gender' | 'percentage';
  divisions: BalanceDivisionDto[];
  moves: BalanceMoveDto[];
  pinned: number;
  note: string;
}

export interface ApplyRollInput {
  classId: string;
  /** The rule for this class; absent: the school's rule. */
  rule?: RollRule;
  /** Make this rule the school's rule from now on (Principal and Administrative Officer). */
  makeDefault?: boolean;
}

export interface UnlockInput {
  reason: string;
}

export interface ReportProblemInput {
  note: string;
}

export interface PlacementResultDto {
  message: string;
  count: number;
}

export interface RollApplyResultDto extends PlacementResultDto {
  /** Divisions that were renumbered. */
  divisions: number;
  /** Locked divisions that were left as they are. */
  skippedLocked: number;
}

/* ---------- My class (screen 13) ---------- */

export interface MyStudentDto {
  studentId: string;
  roll: number | null;
  name: string;
  dob: string;
  guardians: { name: string; relation: string; mobile: string }[];
  /** Medical alert or the kind of special need, shown in red. */
  alert: string | null;
  status: StudentStatus;
}

export interface MyDivisionDto {
  id: string;
  label: string;
  strength: number;
  locked: boolean;
  rollsApplied: boolean;
  confirmedBy: string | null;
  confirmedAt: number | null;
  problem: { note: string; by: string; at: number } | null;
  canConfirm: boolean;
  /** Why Confirm list is disabled (null: it can be used). */
  confirmReason: string | null;
  students: MyStudentDto[];
}

export interface MyClassDto {
  schoolId: string;
  schoolName: string;
  yearName: string | null;
  isClassTeacher: boolean;
  divisions: MyDivisionDto[];
}
