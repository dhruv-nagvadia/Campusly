import type { HolidaySource, HolidayType, RoomStatus, RoomType, SaturdayRule, YearStatus } from '@/domain/academic';
import type { SubjectType } from '@/domain/boardPack';
import type { Board, ClassKey, Medium, WeekDay } from '@/domain/school';

/**
 * Flow 6: academic years, calendar, classes, divisions, streams and electives, subjects and periods,
 * rooms. Contract: docs/flows/6-academic-year-classes-subjects/0-requirements.md (section 14).
 */

/* ---------- years ---------- */

export interface YearRefDto {
  id: string;
  name: string;
  status: YearStatus;
  /** A Closed year that was opened again for changes. */
  reopened: boolean;
  /** The year can be changed: not Closed, or reopened. */
  editable: boolean;
}

export interface YearListItemDto extends YearRefDto {
  start: string;
  end: string;
  termCount: number;
  schoolDays: number;
  holidayCount: number;
  classCount: number;
}

export interface YearListDto {
  schoolId: string;
  schoolName: string;
  years: YearListItemDto[];
  /** Dates suggested for the next year. */
  suggested: { start: string; end: string };
  /** Years that have classes: the source of "copy from". */
  copySources: { id: string; name: string }[];
  defaults: { workingDays: WeekDay[]; saturdayRule: SaturdayRule };
  can: { create: boolean };
  readOnlyReason: string | null;
}

export interface TermDto {
  id: string;
  name: string;
  start: string;
  end: string;
}

export interface HolidayDto {
  id: string;
  date: string;
  name: string;
  type: HolidayType;
  source: HolidaySource;
}

export interface EventDto {
  id: string;
  date: string;
  name: string;
  note: string;
  noTeaching: boolean;
}

export interface YearCan {
  edit: boolean;
  makeCurrent: boolean;
  close: boolean;
  reopen: boolean;
  remove: boolean;
  /** Holidays and events. */
  calendar: boolean;
}

export interface YearDto extends YearRefDto {
  schoolId: string;
  schoolName: string;
  start: string;
  end: string;
  lengthText: string;
  terms: TermDto[];
  workingDays: WeekDay[];
  saturdayRule: SaturdayRule;
  schoolDays: number;
  holidays: HolidayDto[];
  events: EventDto[];
  classCount: number;
  reopen: { by: string; at: number; reason: string } | null;
  closedBy: string | null;
  closedAt: number | null;
  createdBy: string;
  /** The Current year, which "Make current" closes, with what closing it locks. */
  current: { name: string; start: string; end: string; classCount: number; divisionCount: number; holidayCount: number } | null;
  can: YearCan;
  /** Why this year cannot be changed ("2025-26 is closed. It is read-only."), or the role / school reason. */
  readOnlyReason: string | null;
  /** Gujarat list: last date published. */
  templateUntil: string;
}

export interface TermInput {
  name: string;
  start: string;
  end: string;
}

export interface YearInput {
  start: string;
  end: string;
  terms: TermInput[];
  workingDays: WeekDay[];
  saturdayRule: SaturdayRule;
  /** Create only. */
  loadHolidays?: boolean;
  /** Create only: classes of the new year. */
  startClasses?: 'profile' | 'copy' | 'none';
  copyFromYearId?: string;
  /** The year is not 10 to 13 months and the person said continue. */
  confirmLength?: boolean;
}

export interface YearStatusInput {
  action: 'make_current' | 'close' | 'reopen';
  reason?: string;
}

export interface HolidayInput {
  name: string;
  type: HolidayType;
  /** One day. */
  date?: string;
  /** Or a range: one holiday per working day. */
  from?: string;
  to?: string;
}

export interface EventInput {
  name: string;
  date: string;
  note?: string;
  noTeaching: boolean;
}

export interface TemplateItemDto {
  date: string;
  name: string;
  type: HolidayType;
  /** Already in the year's holiday list. */
  added: boolean;
}

/** The draft Gujarat list for one year, to be reviewed and accepted by a person who edits the calendar. */
export interface TemplatePreviewDto {
  items: TemplateItemDto[];
  /** "The list is published until 31 Mar 2027", when the year runs longer. */
  note: string | null;
}

/** Only the dates the reviewer accepted. Left out means the whole list. */
export interface TemplateAcceptInput {
  dates?: string[];
}

export interface TemplateLoadDto {
  year: YearDto;
  added: number;
  /** "The list is published until 31 Mar 2027", when the year runs longer. */
  note: string | null;
}

/* ---------- classes and divisions ---------- */

export interface RoomOptionDto {
  id: string;
  name: string;
  capacity: number;
  /** Division of this year that has it, such as "8-A". */
  usedBy: string | null;
}

export interface DivisionDto {
  id: string;
  name: string;
  /** "9-A". */
  label: string;
  capacity: number;
  enrolled: number;
  roomId: string | null;
  roomName: string;
  stream: string | null;
  streamLabel: string;
  classTeacher: string | null;
  hasOverride: boolean;
}

export interface ClassDto {
  id: string;
  key: ClassKey;
  /** "Class 3", or "Class 3 (GSEB)" when two boards share the number. */
  name: string;
  board: Board;
  medium: Medium;
  activity: boolean;
  hasStreams: boolean;
  divisions: DivisionDto[];
  capacity: number;
  enrolled: number;
  teachersSet: number;
  /** This person may change this class (Coordinators: classes in their scope). */
  canEdit: boolean;
}

export interface AddableClassDto {
  key: ClassKey;
  board: Board;
  medium: Medium;
  label: string;
}

export interface ClassesDto {
  schoolId: string;
  schoolName: string;
  year: YearRefDto | null;
  summary: { classes: number; divisions: number; capacity: number };
  defaults: { capacity: number; prePrimary: number };
  classes: ClassDto[];
  addable: AddableClassDto[];
  copySources: { id: string; name: string }[];
  rooms: RoomOptionDto[];
  can: {
    /** Add or delete a class, create from profile, copy, defaults. */
    structure: boolean;
    /** Add, edit or delete a division (any class). */
    divisions: boolean;
  };
  readOnlyReason: string | null;
}

export interface DivisionInput {
  name: string;
  capacity: number;
  roomId?: string;
  stream?: string;
  /** The person said continue to a capacity below the students placed. */
  confirmed?: boolean;
}

export interface ClassInput {
  key: ClassKey;
  board: Board;
}

export interface ClassesCreateInput {
  source: 'profile' | 'copy';
  fromYearId?: string;
}

export interface DefaultsInput {
  capacity: number;
  prePrimary: number;
}

/* ---------- streams and electives ---------- */

export interface StreamDto {
  /** The stream key, or "" for a class without streams. */
  key: string;
  label: string;
  divisions: { id: string; label: string; capacity: number; enrolled: number }[];
  subjects: { subjectId: string; name: string; code: string; periods: number }[];
}

export interface ElectiveGroupDto {
  id: string;
  name: string;
  stream: string;
  streamLabel: string;
  chooseN: number;
  periods: number;
  subjects: { id: string; name: string; code: string }[];
}

export interface StreamsDto {
  schoolId: string;
  schoolName: string;
  year: YearRefDto;
  class: { id: string; key: ClassKey; name: string; board: Board; hasStreams: boolean };
  streams: StreamDto[];
  groups: ElectiveGroupDto[];
  subjects: { id: string; name: string; code: string }[];
  can: { edit: boolean };
  readOnlyReason: string | null;
}

export interface ElectiveInput {
  name: string;
  stream: string;
  chooseN: number;
  subjectIds: string[];
  periods: number;
}

/* ---------- subjects and periods ---------- */

export interface SubjectDto {
  id: string;
  name: string;
  nameGu: string;
  code: string;
  boardCode: string;
  type: SubjectType;
  active: boolean;
  inUse: boolean;
}

export interface SubjectsDto {
  schoolId: string;
  schoolName: string;
  subjects: SubjectDto[];
  can: { edit: boolean };
  readOnlyReason: string | null;
}

export interface SubjectInput {
  name: string;
  nameGu?: string;
  code: string;
  boardCode?: string;
  type: SubjectType;
  active?: boolean;
}

export type PeriodSection = 'pre_primary' | 'primary' | 'middle_secondary' | 'senior_secondary';

export interface PeriodColumnDto {
  /** "classId|stream". */
  key: string;
  classId: string;
  stream: string;
  label: string;
  section: PeriodSection;
  board: Board;
  /** Periods per week of the class in total. */
  total: number;
  divisions: { id: string; label: string; hasOverride: boolean }[];
  editable: boolean;
}

export interface PeriodCellDto {
  periods: number;
  /** Code kept for this class only; null means the subject's default. */
  boardCode: string | null;
  effectiveCode: string;
}

export interface PeriodRowDto {
  subject: SubjectDto;
  cells: Record<string, PeriodCellDto | null>;
}

export interface PeriodsDto {
  schoolId: string;
  schoolName: string;
  year: YearRefDto;
  columns: PeriodColumnDto[];
  rows: PeriodRowDto[];
  /** Periods in a week of the bell schedule; null until bell schedules exist (flow 7). */
  bellPeriods: number | null;
  can: { edit: boolean; subjects: boolean };
  readOnlyReason: string | null;
}

export interface PeriodCellInput {
  classId: string;
  stream: string;
  subjectId: string;
  /** null removes the subject from the class. */
  periods: number | null;
  /** "" no code; null the subject's default; left out keeps what the class has. */
  boardCode?: string | null;
}

export interface PeriodsInput {
  cells: PeriodCellInput[];
}

export interface OverrideRowDto {
  subjectId: string;
  name: string;
  code: string;
  classPeriods: number | null;
  periods: number | null;
}

export interface OverrideDto {
  division: { id: string; label: string; classId: string };
  overridden: boolean;
  rows: OverrideRowDto[];
  year: YearRefDto;
  can: { edit: boolean };
  readOnlyReason: string | null;
}

export interface OverrideInput {
  cells: { subjectId: string; periods: number | null }[];
}

/* ---------- rooms ---------- */

export interface RoomDto {
  id: string;
  name: string;
  type: RoomType;
  floor: string;
  capacity: number;
  canBeHome: boolean;
  status: RoomStatus;
  /** Divisions of the Current year that have it as their home room. */
  usedBy: string[];
  canDelete: boolean;
}

export interface RoomsDto {
  schoolId: string;
  schoolName: string;
  rooms: RoomDto[];
  can: { edit: boolean };
  readOnlyReason: string | null;
}

export interface RoomInput {
  name: string;
  type: RoomType;
  floor?: string;
  capacity: number;
  canBeHome: boolean;
  status: RoomStatus;
}
