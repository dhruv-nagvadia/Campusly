import type { AppliesTo, SlotType, TtDay, WeekKey } from '@/domain/timetable';
import type { YearRefDto } from './academic';

/**
 * Flow 7 shapes: teacher allocation, bell schedules, timetable.
 * Contract: docs/flows/7-allocation-bell-timetable/0-requirements.md section 14.
 */

export type AllocPart = 'whole' | 'theory' | 'practical';
export type ClassTeacherRole = 'class' | 'co';

export interface TeacherRefDto {
  id: string;
  name: string;
}

/* ---------- allocation ---------- */

/** One teacher slot: a part of a subject, or the class teacher seat. `next` is a change that starts later. */
export interface SeatDto {
  part: AllocPart;
  periods: number;
  staff: TeacherRefDto | null;
  /** The teacher is on notice or has left: the seat needs a new teacher. */
  staffStatus: 'active' | 'notice' | 'left' | null;
  /** Date the current teacher started (null for a teacher there from the first day of the year). */
  since: string | null;
  /** Flow 13e: the current teacher is on a long approved leave that ends on this date ("On leave until"), else null. */
  leaveUntil: string | null;
  next: { staff: TeacherRefDto | null; from: string } | null;
}

export interface AllocSubjectDto {
  subjectId: string;
  name: string;
  code: string;
  periods: number;
  /** Name of the elective group when the subject is an elective (they are placed as a block). */
  electiveGroup: string | null;
  seats: SeatDto[];
  split: boolean;
  /** Theory and practical can be given to two teachers. */
  canSplit: boolean;
}

export interface AllocDivisionDto {
  id: string;
  label: string;
  classKey: string;
  className: string;
  stream: string;
  /** Pre-primary: a class teacher only. */
  pre: boolean;
  classTeacher: SeatDto;
  coTeacher: SeatDto;
  subjects: AllocSubjectDto[];
  /** Subject seats with no teacher. */
  missing: number;
  /** This person may change this division. */
  editable: boolean;
}

export interface AllocTeacherDto {
  id: string;
  name: string;
  designation: string;
  limit: number;
  load: number;
  /** Subjects the person can teach (Staff profile). Empty means none were set. */
  subjectIds: string[];
  classTeacherOf: string[];
  /** Number of divisions taught. */
  divisions: number;
}

/** One subject of the school: the periods the classes need, who can take them, and how many teachers are still missing. */
export interface SubjectNeedDto {
  subjectId: string;
  name: string;
  code: string;
  /** Periods a week all divisions need in this subject. */
  periods: number;
  /** Periods that already have a teacher. */
  given: number;
  /** Periods with no teacher yet. */
  open: number;
  /** Teachers marked for the subject (Staff profile). */
  marked: number;
  /** Open periods the marked teachers can still take, counting each teacher's spare room once across subjects. */
  covered: number;
  /** Open periods nobody marked can take. */
  short: number;
  /** Teachers to find for those periods, at the school's usual weekly limit. */
  hire: number;
  /** Teachers with spare room who are not marked for the subject (the Principal can mark them). */
  couldTeach: { id: string; name: string; free: number }[];
}

export interface TeachersNeededDto {
  rows: SubjectNeedDto[];
  /** Periods a week the whole school needs (a split subject counts both parts). */
  periods: number;
  /** Periods with no teacher yet. */
  open: number;
  /** Teachers the school has and the periods they can take in all (sum of their weekly limits). */
  teachers: number;
  capacity: number;
  /** The weekly limit used to turn periods into teachers. */
  usualLimit: number;
  /** Teachers needed for all periods at the usual limit, and how many more than the school has (0 when enough). */
  needed: number;
  more: number;
}

export interface AllocationDto {
  schoolId: string;
  schoolName: string;
  year: YearRefDto;
  /** The date the table is read for (today, held inside the year). */
  asOf: string;
  /** Changes made now start on this date (today in a running year); null while the year has not started. */
  changeStarts: string | null;
  divisions: AllocDivisionDto[];
  teachers: AllocTeacherDto[];
  needs: TeachersNeededDto;
  required: number;
  missing: number;
  /** `mark`: this person may change who can teach which subject (Principal and Trust). */
  can: { change: boolean; backdate: boolean; mark: boolean };
  readOnlyReason: string | null;
}

export interface SubjectTeacherInput {
  part: AllocPart;
  staffId: string | null;
  /** yyyy-mm-dd. Needed once the year has started. */
  effective?: string;
  reason?: string;
}

export interface SplitInput {
  /** null returns the subject to one teacher. */
  parts: { part: 'theory' | 'practical'; periods: number; staffId: string }[] | null;
  effective?: string;
  reason?: string;
}

export interface ClassTeacherInput {
  role: ClassTeacherRole;
  staffId: string | null;
  /** The person is already class teacher of another division and the school confirmed. */
  confirm?: boolean;
  effective?: string;
  reason?: string;
}

export interface SubjectsOfTeacherInput {
  subjectIds: string[];
}

export interface TeachersOfSubjectInput {
  staffIds: string[];
}

export interface FillAllocationInput {
  divisionIds: string[];
}

export interface FillAllocationDto {
  assigned: number;
  left: number;
  /** Subject names with no teacher who can teach them. */
  noTeacher: string[];
}

export interface AllocHistoryRowDto {
  id: string;
  kind: 'subject' | 'class_teacher';
  division: string;
  /** "Mathematics", "Theory of Science" or "Class teacher". */
  what: string;
  staff: TeacherRefDto;
  from: string;
  to: string | null;
  by: string;
  reason: string | null;
  at: number;
}

export interface AllocHistoryDto {
  rows: AllocHistoryRowDto[];
}

export interface TeacherLoadDto {
  staff: TeacherRefDto;
  limit: number;
  load: number;
  rows: { divisionId: string; division: string; what: string; periods: number }[];
  classTeacherOf: string[];
}

/* ---------- bell schedules ---------- */

export interface BellSlotDto {
  type: SlotType;
  name: string;
  /** P1, Z1, E1, or the name. */
  label: string;
  start: string;
  end: string;
}

export interface BellScheduleDto {
  id: string;
  name: string;
  appliesTo: AppliesTo;
  days: TtDay[];
  validFrom: string;
  validUntil: string | null;
  slots: BellSlotDto[];
  teachingCount: number;
  span: { start: string; end: string } | null;
  /** True when the dates are only part of the year ("Winter"). */
  seasonal: boolean;
}

export interface BellGapDto {
  group: 'primary' | 'upper';
  days: TtDay[];
  message: string;
}

export interface BellListDto {
  schoolId: string;
  schoolName: string;
  year: YearRefDto;
  /** First and last day of the year, for the date limits of a schedule. */
  yearStart: string;
  yearEnd: string;
  schedules: BellScheduleDto[];
  /** Working days of a class group that no schedule covers. */
  gaps: BellGapDto[];
  hasPrimary: boolean;
  hasUpper: boolean;
  copySources: { id: string; name: string }[];
  can: { change: boolean };
  readOnlyReason: string | null;
}

export interface BellInput {
  name: string;
  appliesTo: AppliesTo;
  days: TtDay[];
  validFrom: string;
  validUntil?: string | null;
  slots: { type: SlotType; name: string; start: string; end: string }[];
}

/* ---------- rules ---------- */

export interface RulesDto {
  schoolId: string;
  maxPerDay: number;
  maxPerWeek: number;
  maxInRow: number;
  maxSubjectPerDay: number;
  alternate: { primary: boolean; upper: boolean };
  weekAStart: string | null;
  designations: { id: string; name: string; limit: number; custom: boolean; starter: number }[];
  starterNote: string;
  can: { change: boolean };
  readOnlyReason: string | null;
}

export interface RulesInput {
  maxPerDay: number;
  maxPerWeek: number;
  maxInRow: number;
  maxSubjectPerDay: number;
  alternate: { primary: boolean; upper: boolean };
  weekAStart: string | null;
  /** Weekly limit per designation id. */
  designationLimits: Record<string, number>;
}

/* ---------- timetable ---------- */

export type TimetableStatus = 'empty' | 'draft' | 'published' | 'changes' | 'locked';

export interface TimetableRowDto {
  divisionId: string;
  label: string;
  classKey: string;
  className: string;
  stream: string;
  pre: boolean;
  status: TimetableStatus;
  /** Why the timetable cannot be built yet. */
  lockReason: string | null;
  required: number;
  placed: number;
  version: number | null;
  effectiveFrom: string | null;
  editable: boolean;
}

export interface TimetableListDto {
  schoolId: string;
  schoolName: string;
  year: YearRefDto;
  rows: TimetableRowDto[];
  teachers: TeacherRefDto[];
  rooms: { id: string; name: string }[];
  can: { change: boolean };
  readOnlyReason: string | null;
}

export interface GridRowDto {
  label: string;
  teaching: boolean;
  type: SlotType;
  start: string;
  end: string;
}

export interface GridDayDto {
  day: TtDay;
  working: boolean;
  scheduleName: string | null;
  /** Labels of the teaching slots of this day (a day can have fewer than the rows). */
  slots: string[];
}

export interface CellDto {
  day: TtDay;
  slot: string;
  week: WeekKey;
  subjectId: string;
  subject: string;
  code: string;
  part: AllocPart;
  staff: TeacherRefDto | null;
  room: { id: string; name: string } | null;
  double: boolean;
  blockId: string | null;
  /** Names of the other subjects of an elective block. */
  blockWith: string[];
  /** The teacher differs from the allocation (changed after the timetable was published). */
  teacherChanged: boolean;
}

export interface NeedDto {
  subjectId: string;
  name: string;
  code: string;
  part: AllocPart;
  periods: number;
  placed: number;
  staff: TeacherRefDto | null;
  electiveGroupId: string | null;
  needsRoom: string | null;
  rooms: { id: string; name: string }[];
}

export interface VersionDto {
  id: string;
  status: 'draft' | 'published';
  version: number | null;
  effectiveFrom: string | null;
  publishedBy: string | null;
  publishedAt: number | null;
  /** Periods that were not placed when it was published anyway. */
  unplaced: number;
  inForce: boolean;
}

export interface DivisionTimetableDto {
  schoolId: string;
  year: YearRefDto;
  division: { id: string; label: string; className: string; stream: string; pre: boolean };
  status: TimetableStatus;
  lockReason: string | null;
  /** Fully placed: nothing missing or over. */
  complete: boolean;
  rows: GridRowDto[];
  days: GridDayDto[];
  cells: CellDto[];
  needs: NeedDto[];
  alternate: boolean;
  /** The weeks the grid has (["both"] or ["A", "B"]). */
  weeks: WeekKey[];
  versions: VersionDto[];
  /** Number of cells whose teacher differs from the allocation. */
  teacherChanges: number;
  /** Rule breaks in the cells now (a teacher double-booked after a change, a room taken, a missing teacher). */
  issues: CellIssueDto[];
  /** Periods still to place and periods over what the subjects need. */
  missingPeriods: number;
  extraPeriods: number;
  can: { edit: boolean; publish: boolean };
  /** Dates a new version can start on. */
  publishFrom: { min: string; max: string; suggested: string };
  readOnlyReason: string | null;
}

export interface ProblemDto {
  kind: string;
  severity: 'hard' | 'soft';
  message: string;
}

export interface CellIssueDto extends ProblemDto {
  day: TtDay;
  slot: string;
}

export interface PlaceInput {
  day: TtDay;
  slot: string;
  week: WeekKey;
  subjectId: string;
  part?: AllocPart;
  roomId?: string | null;
  /** Place this and the next period together. */
  double?: boolean;
  /** Accept the soft warnings. */
  confirm?: boolean;
}

export interface PlaceDto {
  placed: number;
  warnings: ProblemDto[];
}

export interface AutoFillDto {
  placed: number;
  missed: number;
  noTeacher: number;
}

export interface PublishInput {
  effectiveFrom: string;
  /** Publish although some required periods are not placed yet (after the person was warned). */
  anyway?: boolean;
}

export interface PublishDto {
  version: number;
  effectiveFrom: string;
  /** Periods that were still not placed. */
  unplaced: number;
}

export interface WeekViewCellDto {
  day: TtDay;
  /** The key of the row (start and end time). */
  slot: string;
  week: WeekKey;
  start: string;
  end: string;
  /** "7-A Mathematics". */
  text: string;
  detail: string;
  /** Flow 13e: a proxy period of this week, not part of the teacher's timetable. Shown with a "Proxy" tag. */
  proxy?: boolean;
  /** The date of a proxy period (yyyy-mm-dd). */
  date?: string;
}

export interface WeekViewDto {
  title: string;
  /** Teacher: periods taught and weekly limit. */
  load: { periods: number; limit: number } | null;
  rows: { key: string; label: string; start: string; end: string }[];
  days: TtDay[];
  cells: WeekViewCellDto[];
  weeks: WeekKey[];
  /** Other schools of the Trust the person teaches at, when any. */
  elsewhere: string[];
}
