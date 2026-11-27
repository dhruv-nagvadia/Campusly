import type {
  AttendanceGroup,
  AttendanceRules,
  AttState,
  CorrectionKind,
  DayStatus,
  EntryStatus,
  HistoryKind,
  MarkerKind,
  RegisterWindow,
} from '@/domain/attendance';

/**
 * Flow 13b contract: student attendance (mark, register of a day, correction, daily dashboard, rules and freeze, monthly register,
 * student tab). Dates are yyyy-mm-dd, times HH:MM in school local time. Every read says what the caller may do in `can`.
 * Brief: docs/flows/13-attendance-leave-proxy/0-requirements-student-attendance.md sections 3, 4 and 12; screen docs b1 to b8.
 */

/** The state of a division on a day. `no_one`: the class teacher and the co-class teacher are on leave and nobody covers. */
export type DivisionState = 'not_marked' | 'marked' | 'marked_late' | 'no_one' | 'no_school';

export interface CountsDto {
  total: number;
  present: number;
  absent: number;
  late: number;
  half: number;
  leave: number;
}

/* ---------- today (cards for the marker, Home) ---------- */

export interface TodayCardDto {
  divisionId: string;
  /** "5-A" */
  label: string;
  classLabel: string;
  classTeacher: string | null;
  state: DivisionState;
  counts: CountsDto;
  markedBy: string | null;
  /** HH:MM */
  markedAt: string | null;
  cutoff: string;
  /** Whether the caller may mark this division. */
  canMark: boolean;
  /** True when the caller is the class teacher or the co-class teacher. */
  mine: boolean;
  /** The division takes attendance period by period (13f): the daily card cannot mark it, the teachers mark their periods. */
  periodWise: boolean;
}

export interface TodayDto {
  date: string;
  dateText: string;
  yearName: string | null;
  /** The reason there is no school ("Diwali", "Weekly off"), or null. */
  noSchool: string | null;
  /** Why there is nothing to show (no year, not a marker). */
  note: string | null;
  cards: TodayCardDto[];
  /** Leave requests the caller may decide now (13c). */
  leaveWaiting: number;
  /** Follow-ups still to call that the caller may see (13c). */
  followupsToCall: number;
}

/* ---------- register ---------- */

export interface RegisterStudentDto {
  studentId: string;
  name: string;
  admissionNo: string;
  roll: number | null;
  status: DayStatus;
  remark: string;
  /** HH:MM, Late only. */
  arrivedAt: string;
  /** The child has a medical alert (the text is not shown here). */
  medical: boolean;
  /** "Joined 12 Oct" on the first day of a child who joined this month, else null. */
  joined: string | null;
  /** The approved leave behind a Leave row (13c), else null. Only the number and the reason type are shown here. */
  leaveNo: string | null;
  leaveReason: string | null;
  /** An Absent day covered by an approved explanation: it stays Absent (R29). */
  explained: boolean;
}

/** A leave waiting for a decision for a student of the division (13c). */
export interface RegisterLeaveCardDto {
  id: string;
  no: string;
  studentName: string;
  rangeText: string;
  workingDays: number;
  reasonTypeLabel: string;
  stepLabel: string;
  canDecide: boolean;
}

export interface RegisterMarkedDto {
  byName: string;
  kind: MarkerKind;
  kindLabel: string;
  /** HH:MM */
  at: string;
  late: boolean;
  changedAfterCutoff: boolean;
  corrected: boolean;
  version: number;
}

export interface RegisterCorrectionDto {
  requestId: string;
  requestNo: string;
  /** Pending, Info requested, Approved, Rejected, Withdrawn. */
  status: string;
  /** Who decides now ("the Principal"), for a Pending one. */
  waitingFor: string | null;
  note: string | null;
}

export interface RegisterCan {
  /** May save the register now (inside the window). */
  mark: boolean;
  /** May raise a correction (locked or frozen-free date, no open correction). */
  correct: boolean;
  /** May read the register. */
  read: boolean;
}

export interface RegisterDto {
  id: string;
  divisionId: string;
  label: string;
  classLabel: string;
  classTeacher: string | null;
  date: string;
  dateText: string;
  yearName: string;
  state: DivisionState;
  /** `none` when no register can be opened for the date (holiday, future). */
  window: RegisterWindow | 'none';
  windowText: string;
  cutoff: string;
  /** The reason there is no school on the date, or null. */
  noSchool: string | null;
  future: boolean;
  /** False when no student of the division has a roll number yet. */
  rollsApplied: boolean;
  students: RegisterStudentDto[];
  counts: CountsDto;
  marked: RegisterMarkedDto | null;
  correction: RegisterCorrectionDto | null;
  hasHistory: boolean;
  /** The previous and next working day inside the Current year (next not after today). */
  prev: string | null;
  next: string | null;
  can: RegisterCan;
  /** Why the caller cannot mark (or null). */
  readOnlyReason: string | null;
  /** Why the caller cannot raise a correction (or null). */
  correctReason: string | null;
  /** The freeze that covers the date (reason shown on the page). */
  freezeText: string | null;
  /** Pending leave of the division that touches the date (13c). */
  leaves: RegisterLeaveCardDto[];
  /** The division takes attendance period by period (13f): the daily register is filled by the first period and cannot be saved here. */
  periodWise: boolean;
}

export interface EntryInput {
  studentId: string;
  /** 'P' is sent only for a child pre-filled as Leave who came to school: the leave row goes, the leave stays on record. */
  status: Exclude<EntryStatus, 'LV'> | 'P';
  remark?: string;
  /** HH:MM, Late only. */
  arrivedAt?: string;
}

export interface SaveRegisterInput {
  date: string;
  entries: EntryInput[];
  /** An idempotency key: the same key twice changes nothing. */
  clientRequestId: string;
}

export interface SaveRegisterResult {
  register: RegisterDto;
  message: string;
}

export interface HistoryItemDto {
  id: string;
  at: number;
  atText: string;
  byName: string;
  role: string;
  studentName: string;
  /** "Present", "Absent", "Not marked". */
  from: string;
  to: string;
  kind: HistoryKind;
  kindLabel: string;
  reason: string | null;
  requestNo: string | null;
}

export interface HistoryDto {
  items: HistoryItemDto[];
}

/* ---------- correction ---------- */

export interface CorrectionLineInput {
  studentId: string;
  newStatus: DayStatus;
  remark?: string;
}

export interface CorrectionInput {
  divisionId: string;
  date: string;
  lines: CorrectionLineInput[];
  reason: string;
}

export interface CorrectionResultDto {
  requestId: string;
  requestNo: string;
  kind: CorrectionKind;
  /** "the Principal" or "a Trustee". */
  to: string;
}

/* ---------- daily dashboard ---------- */

export interface DailyRowDto {
  divisionId: string;
  label: string;
  classLabel: string;
  group: AttendanceGroup;
  classTeacher: string | null;
  state: DivisionState;
  markedBy: string | null;
  markedAt: string | null;
  counts: CountsDto;
  canMark: boolean;
}

export interface DailyTilesDto {
  /** "93.5%" or "–". */
  presentPercent: string;
  /** Students present in marked divisions / students of marked divisions. */
  present: number;
  studentsMarked: number;
  absent: number;
  late: number;
  half: number;
  leave: number;
  marked: number;
  divisions: number;
  cutoff: string;
  notMarked: { divisionId: string; label: string }[];
}

export interface DailyDayDto {
  date: string;
  /** "14 Oct" */
  label: string;
  /** Every division had a register. */
  allMarked: boolean;
}

export interface DailyDto {
  date: string;
  dateText: string;
  noSchool: string | null;
  tiles: DailyTilesDto | null;
  rows: DailyRowDto[];
  recent: DailyDayDto[];
  prev: string | null;
  next: string | null;
  /** Receptionist and Admission Counsellor see counts only (no marker names). */
  countsOnly: boolean;
  /** "Showing Primary only." for a leader with a scope. */
  scopeNote: string | null;
  canMark: boolean;
}

/* ---------- rules and freeze ---------- */

export interface RuleOverrideDto {
  group: AttendanceGroup;
  label: string;
  hint: string;
  /** HH:MM, or null: the school default applies. */
  cutoff: string | null;
}

export interface FreezeDto {
  /** null: all classes. */
  classId: string | null;
  classLabel: string;
  until: string;
  untilText: string;
  reason: string;
  byName: string;
  at: number;
}

export interface RulesDto {
  schoolStart: string;
  schoolEnd: string;
  rules: AttendanceRules;
  overrides: RuleOverrideDto[];
  freezes: FreezeDto[];
  classes: { id: string; label: string }[];
  can: { edit: boolean; freeze: boolean };
  readOnlyReason: string | null;
  freezeReason: string | null;
  /** The rules were never saved by a person: starter values. */
  saved: boolean;
}

export interface SaveRulesInput {
  rules: AttendanceRules;
  overrides: { group: AttendanceGroup; cutoff: string | null }[];
  /** Send again with true after the answer CONFIRM_ALERT_BEFORE_CUTOFF (409). */
  confirm?: boolean;
}

export interface FreezeInput {
  /** null: all classes. */
  classId: string | null;
  until: string;
  reason: string;
  /** Clears the freeze of this class (or all classes) instead of setting one. */
  clear?: boolean;
}

/* ---------- monthly register ---------- */

export interface MonthlyDayDto {
  date: string;
  day: number;
  weekday: string;
  /** A Saturday kept as a half day. */
  half: boolean;
}

export interface MonthlyRowDto {
  studentId: string;
  name: string;
  roll: number | null;
  /** One cell per day: '' present, 'A', 'L', 'H', 'LV', '·' for a day nobody marked, '-' when the child was not enrolled. */
  cells: string[];
  absent: number;
  late: number;
  half: number;
  leave: number;
  /** "89.1%" or "–". */
  yearPercent: string;
  state: AttState | null;
}

export interface MonthlyDto {
  schoolName: string;
  divisionId: string;
  label: string;
  classLabel: string;
  classTeacher: string | null;
  principal: string | null;
  month: string;
  monthText: string;
  days: MonthlyDayDto[];
  rows: MonthlyRowDto[];
  markedDays: number;
  prevMonth: string | null;
  nextMonth: string | null;
  minPercent: number;
  divisions: { id: string; label: string }[];
}

/* ---------- student tab ---------- */

export type CalendarDayStatus = DayStatus | 'unmarked' | 'holiday' | 'off' | 'none';

export interface StudentCalendarDayDto {
  date: string;
  day: number;
  weekday: string;
  status: CalendarDayStatus;
  /** Holiday or weekly off name. */
  note: string | null;
}

export interface StudentMonthDto {
  month: string;
  label: string;
  marked: number;
  absent: number;
  /** "89.1%" or "–". */
  percent: string;
}

export interface StudentAttendanceDto {
  studentId: string;
  studentName: string;
  yearName: string | null;
  divisionId: string | null;
  divisionLabel: string | null;
  /** "89.1%" or "–". */
  percent: string;
  state: AttState | null;
  /** "Not enough days yet" when the state is hidden. */
  stateNote: string | null;
  markedDays: number;
  presentEquivalent: number;
  absent: number;
  late: number;
  half: number;
  leave: number;
  minPercent: number;
  canMiss: number | null;
  missText: string | null;
  calendar: {
    month: string;
    label: string;
    prev: string | null;
    next: string | null;
    /** Weekday index of the first day (0 Sunday) for the grid. */
    firstWeekday: number;
    days: StudentCalendarDayDto[];
  };
  byMonth: StudentMonthDto[];
  /** Fee roles and the front desk see counts only, not the calendar. */
  countsOnly: boolean;
  /** Whether a day may link to the register (B2). */
  canOpenRegister: boolean;
  /** 13c: the child's leave, the open follow-up and the explained days, for the roles that may read them (empty otherwise). */
  leaves: StudentLeaveLineDto[];
  followup: StudentFollowupLineDto | null;
  explainedDays: StudentExplainedDto[];
}

export interface StudentLeaveLineDto {
  id: string;
  no: string;
  rangeText: string;
  workingDays: number;
  reasonTypeLabel: string;
  status: string;
  statusText: string;
}

export interface StudentFollowupLineDto {
  id: string;
  levelLabel: string;
  sinceText: string;
  days: number;
  statusLabel: string;
}

export interface StudentExplainedDto {
  date: string;
  dateText: string;
  reasonTypeLabel: string;
  documentLabel: string;
  leaveNo: string;
}
