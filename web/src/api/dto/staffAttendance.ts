import type { DayFlag, DayStatus, LateRuleEffect, PhoneLocation } from '@/domain/staffAttendance';
import type { StaffCategory } from '@/domain/leave';

/**
 * Flow 13d (staff attendance) contract. Routes are school scoped: `/schools/:id/staff-attendance/...`.
 * Brief: docs/flows/13-attendance-leave-proxy/0-requirements-staff-leave-proxy.md sections 3h to 3m, 4D, 4E and screens 4, 5, 9, 14 to 16, 18.
 */

export interface StaffAttCan {
  /** The person has a staff record here: they have My attendance. */
  self: boolean;
  /** Sees every staff member: HR Executive, Principal, Vice Principal, Administrative Officer. */
  readAll: boolean;
  /** HR Executive: mark absent, manual punch, review punches, shifts, late rules, months, waivers. */
  manage: boolean;
  /** HR Executive and Administrative Officer: campus settings and device import. */
  settings: boolean;
}

export type PunchSourceDto = 'biometric' | 'app' | 'offline' | 'regularised' | 'manual';
export const PUNCH_SOURCE_LABELS: Record<PunchSourceDto, string> = {
  biometric: 'Biometric',
  app: 'App · geo-fence',
  offline: 'Offline punch',
  regularised: 'Regularised',
  manual: 'Manual',
};

export type RegStatusDto = 'Pending' | 'Approved' | 'Rejected' | 'Withdrawn';

/* ---------- the phone (dev panel) ---------- */

export interface PhoneReadingDto {
  location: PhoneLocation;
  /** Metres from the campus when the location is outside. */
  distanceM?: number;
}

/* ---------- My attendance (screen 4) and the missed punch (5) ---------- */

export interface PunchCardDto {
  date: string;
  dateText: string;
  shiftName: string | null;
  /** "07:30 to 14:00". */
  shiftText: string | null;
  /** The category has app punch on and the person may use it. */
  appPunch: boolean;
  /** Why the punch buttons are not offered (device only, left, no shift, month closed), or null. */
  blocked: string | null;
  /** A note about the day ("Today is a holiday", "On leave today"). */
  dayNote: string | null;
  inTime: string | null;
  outTime: string | null;
  status: DayStatus | null;
  statusText: string;
  lateMin: number;
  flags: DayFlag[];
  canPunchIn: boolean;
  canPunchOut: boolean;
}

export type MyDayKind = 'working' | 'off' | 'holiday' | 'before' | 'future';

export interface MyDayDto {
  date: string;
  day: number;
  kind: MyDayKind;
  /** The holiday name, "Weekly off", "2nd Saturday", or null. */
  note: string | null;
  status: DayStatus | null;
  /** "P", "L", "H", "A", "NP", "LV", "OD", "LP", "WO", "HO" or "" for the calendar cell. */
  code: string;
  statusText: string;
  inTime: string | null;
  outTime: string | null;
  hours: number;
  lateMin: number;
  /** The leave type code on a leave day. */
  leaveCode: string | null;
  flags: DayFlag[];
  canRegularise: boolean;
  regularisation: RegStatusDto | null;
}

export interface MyTotalsDto {
  present: number;
  late: number;
  halfDay: number;
  absent: number;
  notPunched: number;
  /** Days of leave by type code. */
  leave: { code: string; days: number }[];
  lwp: number;
  onDuty: number;
  lateMarks: number;
  lateDeductions: number;
}

export interface RegRowDto {
  id: string;
  date: string;
  dateText: string;
  inTime: string | null;
  outTime: string | null;
  reason: string;
  status: RegStatusDto;
  requestNo: string;
  staffName: string;
}

export interface MyAttendanceDto {
  staff: { id: string; name: string; designation: string; department: string } | null;
  today: PunchCardDto | null;
  month: string;
  monthText: string;
  prev: string | null;
  next: string | null;
  firstWeekday: number;
  days: MyDayDto[];
  totals: MyTotalsDto;
  locked: boolean;
  startsOn: string;
  regs: { used: number; limit: number; windowDays: number };
  requests: RegRowDto[];
  /** The campus is set (latitude and longitude saved). */
  campusSet: boolean;
}

export interface PunchInput {
  action: 'in' | 'out';
  phone: PhoneReadingDto;
  /** The phone's clock (ms): a difference of more than 5 minutes from the server sends the punch to HR. */
  phoneTime: number;
  /** Confirms a second press within a minute. */
  confirm?: boolean;
}
export interface PunchResultDto {
  message: string;
  today: PunchCardDto;
  /** The punch waits for HR (clock, age). */
  needsReview: boolean;
}

export interface OfflinePunchItem {
  /** Phone time of the press (ms). */
  at: number;
  /** Phone clock minus real time at that moment, in minutes. */
  skewMin: number;
  direction: 'in' | 'out';
  phone: PhoneReadingDto;
}
export interface OfflinePunchInput {
  punches: OfflinePunchItem[];
}
export interface OfflinePunchResultDto {
  message: string;
  saved: number;
  duplicates: number;
  needsReview: number;
  rejected: number;
  today: PunchCardDto;
}

export interface RegularisationInput {
  date: string;
  inTime?: string | undefined;
  outTime?: string | undefined;
  reason: string;
}
export interface RegularisationResultDto {
  message: string;
  request: RegRowDto;
}

/* ---------- Today (screen 9) and what HR does on it ---------- */

export interface TodayTilesDto {
  total: number;
  present: number;
  late: number;
  halfDay: number;
  onLeave: number;
  leavePending: number;
  notPunched: number;
  notYet: number;
  absent: number;
  onDuty: number;
  noShift: number;
}

export interface TodayRowDto {
  staffId: string;
  name: string;
  code: string;
  designation: string;
  department: string;
  shiftName: string | null;
  inTime: string | null;
  outTime: string | null;
  source: PunchSourceDto | null;
  status: DayStatus | null;
  statusText: string;
  flags: DayFlag[];
  /** HR marked the day Absent (Undo is offered). */
  absentMarked: boolean;
  /** Unmapped, Needs review counts for the row's punches. */
  reviewCount: number;
}

export type TodayKind = 'working' | 'off' | 'holiday' | 'before' | 'future';

export interface TodayDto {
  date: string;
  dateText: string;
  kind: TodayKind;
  note: string | null;
  tiles: TodayTilesDto;
  rows: TodayRowDto[];
  total: number;
  page: number;
  pages: number;
  departments: { id: string; name: string }[];
  reviewCount: number;
  unmappedCount: number;
  locked: boolean;
  startsOn: string;
  can: StaffAttCan;
}

export interface MarkAbsentInput {
  staffId: string;
  date: string;
  reason: string;
}
export interface UndoAbsentInput {
  staffId: string;
  date: string;
  reason?: string | undefined;
}
export interface ManualPunchInput {
  staffId: string;
  date: string;
  time: string;
  direction: 'in' | 'out';
  reason: string;
}

export interface ReviewPunchDto {
  id: string;
  staffId: string | null;
  name: string;
  date: string;
  dateText: string;
  time: string;
  source: PunchSourceDto;
  flags: string[];
  reason: string;
}
export interface ReviewDto {
  items: ReviewPunchDto[];
}
export interface PunchReviewInput {
  decision: 'accept' | 'reject';
  note?: string | undefined;
}

export interface LateWaiverCheckInput {
  /** One person, or null for everyone. */
  staffId: string | null;
  from: string;
  to: string;
}
export interface LateWaiverCheckDto {
  count: number;
  people: number;
  sample: { staffName: string; dateText: string }[];
}
export interface LateWaiverInput extends LateWaiverCheckInput {
  reason: string;
}
export interface LateWaiverResultDto {
  message: string;
  requestNo: string;
  count: number;
}

/* ---------- Shifts, late rules and settings (screen 14) ---------- */

export interface ShiftDto {
  id: string;
  name: string;
  category: StaffCategory | null;
  staffIds: string[];
  staffNames: string[];
  reportTime: string;
  endTime: string;
  graceMin: number;
  cutoffTime: string;
  halfIfFirstAfter: string;
  halfIfLastBefore: string;
  lateCount: number;
  lateEffect: LateRuleEffect;
  effectiveFrom: string;
  appliesText: string;
  /** Staff the shift covers today. */
  staffCount: number;
}

export interface SettingsDto {
  lat: number;
  lng: number;
  radiusM: number;
  appPunchTeaching: boolean;
  appPunchNonTeaching: boolean;
  punchOutRequired: boolean;
  regLimit: number;
  regWindowDays: number;
  summaryTime: string;
  closeCutoffDay: number;
  startsOn: string;
  saved: boolean;
}

export interface ShiftsDto {
  shifts: ShiftDto[];
  settings: SettingsDto;
  staffOptions: { id: string; name: string; code: string }[];
  staffWithoutShift: number;
  starterNote: string;
  can: StaffAttCan;
}

export interface ShiftInput {
  name: string;
  category: StaffCategory | null;
  staffIds: string[];
  reportTime: string;
  endTime: string;
  graceMin: number;
  cutoffTime: string;
  halfIfFirstAfter: string;
  halfIfLastBefore: string;
  lateCount: number;
  lateEffect: LateRuleEffect;
  effectiveFrom: string;
}
export type SettingsInput = Omit<SettingsDto, 'startsOn' | 'saved'>;

/* ---------- Devices, mapping and import (screen 15) ---------- */

export interface DeviceDto {
  id: string;
  name: string;
  brand: string;
  model: string;
  serial: string;
  location: string;
  status: 'Active' | 'Off';
  lastImportText: string | null;
  mappedCount: number;
}
export interface DeviceUserDto {
  id: string;
  deviceId: string;
  deviceName: string;
  deviceUserId: string;
  staffId: string;
  staffName: string;
  code: string;
}
export interface UnmappedDto {
  deviceId: string;
  deviceName: string;
  deviceUserId: string;
  punches: number;
  firstText: string;
  lastText: string;
}
export interface PunchImportDto {
  id: string;
  deviceName: string;
  fileName: string;
  rows: number;
  saved: number;
  unmapped: number;
  duplicates: number;
  by: string;
  atText: string;
}
export interface DevicesDto {
  devices: DeviceDto[];
  users: DeviceUserDto[];
  unmapped: UnmappedDto[];
  imports: PunchImportDto[];
  staffOptions: { id: string; name: string; code: string }[];
  brands: string[];
  can: StaffAttCan;
}
export interface DeviceInput {
  name: string;
  brand: string;
  model: string;
  serial: string;
  location: string;
  status?: 'Active' | 'Off' | undefined;
}
export interface MapDeviceUserInput {
  deviceUserId: string;
  staffId: string;
}

export interface ImportCheckInput {
  csv: string;
  fileName: string;
}
export interface ImportSampleDto {
  line: number;
  deviceUserId: string;
  staffName: string | null;
  dateText: string;
  time: string;
  direction: 'in' | 'out' | 'unknown';
  state: 'ok' | 'unmapped' | 'duplicate';
}
export interface ImportCheckDto {
  rows: number;
  ok: number;
  unmapped: number;
  duplicates: number;
  problems: { line: number; message: string }[];
  warnings: string[];
  sample: ImportSampleDto[];
  /** Some dates fall in a closed month: those rows are not saved. */
  lockedRows: number;
}
export interface ImportResultDto {
  message: string;
  saved: number;
  unmapped: number;
  duplicates: number;
  affectedDays: number;
}

/* ---------- Attendance months (screen 16) ---------- */

export type MonthStatusDto = 'Open' | 'Closing' | 'Locked';

export interface BlockerCountDto {
  kind: string;
  label: string;
  count: number;
}
export interface MonthRowDto {
  month: string;
  label: string;
  status: MonthStatusDto;
  /** Locked by the cut-off day, not by HR. */
  autoLocked: boolean;
  keepOpen: boolean;
  reopenedCount: number;
  blockers: BlockerCountDto[];
  lockedByText: string | null;
  reopenRequestNo: string | null;
  /** Month has ended and nothing blocks it. */
  canClose: boolean;
  /** The month is the running one: it cannot be closed yet. */
  running: boolean;
}
export interface MonthsDto {
  months: MonthRowDto[];
  cutoffDay: number;
  startsOn: string;
  can: StaffAttCan;
}
export interface BlockerItemDto {
  kind: string;
  label: string;
  staffId: string | null;
  staffName: string;
  date: string;
  dateText: string;
}
export interface BlockersDto {
  month: string;
  label: string;
  items: BlockerItemDto[];
}
export interface ReopenInput {
  reason: string;
}
export interface KeepOpenInput {
  on: boolean;
}
export interface MonthActionResultDto {
  message: string;
  month: MonthRowDto;
  requestNo?: string;
}
export interface MonthExportInput {
  kind: 'payroll' | 'register';
}
export interface MonthExportDto {
  fileName: string;
  csv: string;
  rows: number;
}

/* ---------- Home ---------- */

export interface StaffAttHomeDto {
  /** The person's own punch card, when they have a staff record. */
  mine: PunchCardDto | null;
  /** The school's morning figures, for leaders and HR. */
  school: { total: number; present: number; late: number; onLeave: number; notPunched: number; reviewCount: number } | null;
  can: StaffAttCan;
}
