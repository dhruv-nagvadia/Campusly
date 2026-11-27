import type { AttendanceGroup, AttState, MarkerKind } from '@/domain/attendance';
import type { PeriodDayStatus } from '@/domain/attendancePeriod';

/**
 * Flow 13f contract: period-wise attendance (my periods, the register of one period), subject-wise attendance and the opening
 * attendance import. Dates are yyyy-mm-dd, times HH:MM in school local time.
 * Brief: docs/flows/13-attendance-leave-proxy/0-requirements-student-attendance.md (R14, R18, R19, 3.11, screens 17 to 19); screen docs f1 to f5.
 */

/* ---------- my periods (f2) ---------- */

/** `upcoming` has not started, `open` has started and is not marked, `marked`, `missed` is a period of a past day nobody marked. */
export type PeriodState = 'upcoming' | 'open' | 'marked' | 'missed';

/** Why the caller sees the period: it is theirs, they cover it, or they see it as the office. */
export type PeriodRole = 'mine' | 'cover' | 'office';

export interface PeriodRowDto {
  divisionId: string;
  /** "5-A" */
  label: string;
  classLabel: string;
  /** P1, P2 ... */
  slot: string;
  subjectName: string;
  /** HH:MM */
  start: string;
  end: string;
  /** The teacher of the period in the timetable, or null. */
  teacherName: string | null;
  /** The substitute when the period is covered ("Sunil Trivedi"), or null. */
  coveredBy: string | null;
  role: PeriodRole;
  /** The first period of the day also marks the day: the daily register is written from it. */
  first: boolean;
  state: PeriodState;
  markedBy: string | null;
  markedAt: string | null;
  /** Counts of a marked register, else null. */
  counts: { total: number; absent: number; late: number; leave: number } | null;
  canMark: boolean;
  /** Why the caller cannot mark it now (or null). */
  reason: string | null;
}

export interface PeriodsDto {
  date: string;
  dateText: string;
  yearName: string | null;
  noSchool: string | null;
  /** Why there is nothing to show ("None of your classes takes attendance period by period"). */
  note: string | null;
  /** The office roles pick a division; teachers see their own periods. */
  office: boolean;
  divisionId: string | null;
  /** Period-wise divisions the caller may filter by (office only). */
  divisions: { id: string; label: string }[];
  periods: PeriodRowDto[];
  /** The previous and next school day inside the current year (next not after today). */
  prev: string | null;
  next: string | null;
}

/* ---------- the register of one period (f3) ---------- */

export interface PeriodStudentDto {
  studentId: string;
  name: string;
  admissionNo: string;
  roll: number | null;
  status: PeriodDayStatus;
  /** HH:MM, Late only. */
  arrivedAt: string;
  medical: boolean;
  leaveNo: string | null;
  leaveReason: string | null;
  /** The child was marked Absent in the first period of the day (shown as a hint on later periods). */
  absentInFirst: boolean;
}

export interface PeriodRegisterDto {
  id: string;
  divisionId: string;
  label: string;
  classLabel: string;
  slot: string;
  subjectName: string;
  start: string;
  end: string;
  teacherName: string | null;
  coveredBy: string | null;
  first: boolean;
  /** "This is the first period: it also marks the day." and similar, or null. */
  firstNote: string | null;
  date: string;
  dateText: string;
  yearName: string;
  noSchool: string | null;
  future: boolean;
  rollsApplied: boolean;
  students: PeriodStudentDto[];
  counts: { total: number; present: number; absent: number; late: number; leave: number };
  marked: { byName: string; kind: MarkerKind; kindLabel: string; at: string; version: number } | null;
  /** The other periods of the division on the date, for stepping. */
  prevSlot: string | null;
  nextSlot: string | null;
  can: { mark: boolean; read: boolean };
  readOnlyReason: string | null;
}

export interface PeriodEntryInput {
  studentId: string;
  /** 'P' is sent only for a child pre-filled as Leave who is in the room: the leave row goes, the leave stays on record. */
  status: 'P' | 'A' | 'L';
  /** HH:MM, Late only. */
  arrivedAt?: string;
}

export interface SavePeriodInput {
  date: string;
  entries: PeriodEntryInput[];
  /** An idempotency key: the same key twice changes nothing. */
  clientRequestId: string;
}

export interface SavePeriodResult {
  register: PeriodRegisterDto;
  message: string;
}

/* ---------- subject-wise attendance (f4) ---------- */

export interface SubjectCellDto {
  subjectId: string;
  marked: number;
  absent: number;
  leave: number;
  late: number;
  /** "92.5%" or a dash when nothing is marked. */
  percent: string;
  state: AttState | null;
}

export interface SubjectReportRowDto {
  studentId: string;
  name: string;
  roll: number | null;
  cells: SubjectCellDto[];
  /** All subjects together. */
  overall: SubjectCellDto;
}

export interface UnmarkedPeriodDto {
  date: string;
  dateText: string;
  slot: string;
  subjectName: string;
  teacherName: string | null;
  start: string;
}

export interface SubjectReportDto {
  divisionId: string | null;
  label: string | null;
  classLabel: string | null;
  from: string;
  to: string;
  fromText: string;
  toText: string;
  /** Subjects with at least one period register in the range, in timetable order. */
  subjects: { id: string; name: string }[];
  rows: SubjectReportRowDto[];
  /** School days of the range that have at least one period register: only these days are counted. */
  periodDays: number;
  /** Periods of those days that nobody marked (newest first, up to 100). */
  unmarked: UnmarkedPeriodDto[];
  unmarkedTotal: number;
  minPercent: number;
  /** Period-wise divisions the caller may open. */
  divisions: { id: string; label: string }[];
  /** Why there is nothing to show (not period-wise, no registers yet), or null. */
  note: string | null;
}

export interface StudentSubjectDto {
  subjectId: string;
  name: string;
  marked: number;
  absent: number;
  leave: number;
  late: number;
  percent: string;
  state: AttState | null;
}

export interface StudentSubjectsDto {
  studentId: string;
  /** The student's division takes attendance period by period. */
  periodWise: boolean;
  subjects: StudentSubjectDto[];
  overall: SubjectCellDto | null;
  note: string | null;
}

/* ---------- opening attendance import (f5) ---------- */

export interface OpeningBatchDto {
  id: string;
  fileName: string;
  importedAt: number;
  importedAtText: string;
  importedBy: string;
  rows: number;
  replaced: number;
}

export interface OpeningAttendanceDto {
  schoolId: string;
  yearName: string | null;
  yearStart: string | null;
  /** The date of the first daily register of the year, or null when nobody has marked yet. Opening totals are for days before it. */
  firstRegister: string | null;
  firstRegisterText: string | null;
  /** Students with opening totals this year. */
  students: number;
  lastAsOf: string | null;
  lastAsOfText: string | null;
  batches: OpeningBatchDto[];
  can: { import: boolean };
  reason: string | null;
}

export interface OpeningUploadInput {
  fileName: string;
  headers: string[];
  rows: (string | null)[][];
}

export interface OpeningRowDto {
  /** The row number in the file (the header is row 1). */
  row: number;
  admissionNo: string;
  studentName: string | null;
  asOf: string;
  marked: string;
  absent: string;
  leave: string;
  half: string;
  late: string;
  /** Empty when the row is fine. */
  error: string | null;
  /** The student already has opening totals: this row replaces them. */
  replaces: boolean;
}

export interface OpeningPreviewDto {
  valid: number;
  errors: number;
  replaces: number;
  rows: OpeningRowDto[];
}

export interface OpeningResultDto {
  batchId: string;
  fileName: string;
  imported: number;
  replaced: number;
}

export type { AttendanceGroup };
