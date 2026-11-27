import type { ChainStepDto, RequestCanDto, RequestHistoryDto } from './approvals';
import type {
  CreditMode,
  DayCount,
  EncashmentMode,
  GenderRestriction,
  HalfDay,
  LeaveKind,
  LeaveTypeStatus,
  LeaveStatus,
  LedgerKind,
  Split,
  StaffCategory,
} from '@/domain/leave';
import type { EmploymentType } from '@/domain/staff';

/**
 * Flow 13a contract: staff leave (My leave, apply, detail, calendar, policy, types, balances). Days are in steps of 0.5; dates
 * are yyyy-mm-dd. Every read says what the caller may do in `can`, so pages never work it out.
 * Brief: docs/flows/13-attendance-leave-proxy/0-requirements-staff-leave-proxy.md sections 3, 4 and 12.
 */

export type LeaveShownStatus = LeaveStatus | 'Info requested';

export interface LeaveCan {
  /** Applies for own leave. */
  apply: boolean;
  /** Applies for another staff member (HR Executive, Principal, Administrative Officer). */
  onBehalf: boolean;
  /** Changes leave types, the policy, balances and imports (HR Executive). */
  manage: boolean;
  /** Opens the policy and the balances read-only (HR Executive, Principal, Administrative Officer, Vice Principal, Trustees). */
  read: boolean;
  /** Sees types and reasons in the calendar and the full list (approvers and HR). */
  reasons: boolean;
}

export interface LeaveYearDto {
  id: string;
  name: string;
  start: string;
  end: string;
  status: 'current' | 'closed';
}

export interface LeaveRowDto {
  id: string;
  /** LV/26/0042 */
  no: string;
  staffId: string;
  staffName: string;
  designation: string;
  department: string;
  /** One code per part, in order: ["CL", "LWP"]. */
  typeCodes: string[];
  from: string;
  to: string;
  days: number;
  status: LeaveShownStatus;
  /** Approved and the last day has passed. */
  taken: boolean;
  /** "Step 1 of 2: Anjali Mehta", or null. */
  stepText: string | null;
  createdAt: number;
  requestId: string;
  requestNo: string;
}

export interface LeaveTileDto {
  code: string;
  name: string;
  kind: LeaveKind;
  usesBalance: boolean;
  statutory: boolean;
  /** The type allows a half day. */
  halfDay: boolean;
  eligible: boolean;
  /** Why the type is disabled (not eligible). */
  reason: string | null;
  /** Days a year the policy gives, or null. */
  quota: number | null;
  /** Days the person could use so far this year (credit, carried, adjusted). */
  allowed: number;
  used: number;
  pending: number;
  /** Balance minus pending. */
  left: number;
  /** Types without a balance show "No limit" (or "By law" when statutory). */
  noLimit: boolean;
}

export interface MyLeaveDto {
  school: { id: string; name: string };
  year: LeaveYearDto | null;
  /** Null when the caller has no staff record in this school. */
  staff: { id: string; name: string; designation: string; department: string } | null;
  tiles: LeaveTileDto[];
  rows: LeaveRowDto[];
  total: number;
  page: number;
  pageSize: number;
  upcoming: LeaveRowDto | null;
  can: LeaveCan;
  /** Why Apply is disabled, or null. */
  applyReason: string | null;
  resetNote: string | null;
}

export interface MyLeaveFilters {
  status?: 'All' | LeaveShownStatus;
  page?: number;
}

/* ---------- apply and check ---------- */

export interface LeaveCheckInput {
  /** Apply on behalf: the staff code. */
  staffId?: string;
  typeCode: string;
  from: string;
  to: string;
  half: HalfDay;
  expectedDelivery?: string;
  livingChildren?: number;
  attachments: { name: string; size: number }[];
  docLater?: boolean;
  split?: Split;
}

export interface LeaveApplyInput extends LeaveCheckInput {
  reason: string;
  contact?: string;
  /** On behalf only: 10 to 200 characters. */
  onBehalfReason?: string;
}

export interface LeaveProblemDto {
  code: string;
  message: string;
  field: string | null;
}

export interface LeaveChainStepPreviewDto {
  label: string;
  names: string[];
  skipped: boolean;
  note: string | null;
}

export interface LeaveCheckDto {
  ok: boolean;
  problems: LeaveProblemDto[];
  days: number;
  /** The last date (changes for maternity leave). */
  to: string;
  perDate: DayCount[];
  parts: { typeCode: string; from: string; to: string; days: number }[];
  /** Balance of the chosen type: null for types without one. */
  balance: { allowed: number; used: number; pending: number; left: number; after: number } | null;
  /** Offered when the balance is short: fills the parts. */
  split: Split | null;
  /** "Goes to Anjali Mehta, then Kiran Desai", or "" when it cannot be built. */
  goesTo: string;
  chain: LeaveChainStepPreviewDto[];
  alsoOff: string[];
  /** Periods the teacher has on those dates; null when not a teacher or no timetable is published. */
  periods: number | null;
  documentNeeded: boolean;
  documentLaterAllowed: boolean;
}

/* ---------- detail ---------- */

export interface LeaveLedgerLineDto {
  kind: LedgerKind;
  typeCode: string;
  days: number;
  at: number;
  by: string;
  reason: string | null;
}

export interface LeaveDetailCan {
  /** The maker or the staff member cancels (Pending, or Approved and not started). */
  cancel: boolean;
  /** Approved and started: ask to come back early. */
  shorten: boolean;
  /** The Principal recalls an Approved leave that has not ended. */
  recall: boolean;
  addDocument: boolean;
  /** Reply to a question from an approver (engine). */
  reply: boolean;
  /** Engine decisions on the request. */
  decide: boolean;
}

export interface LeaveDetailDto extends LeaveRowDto {
  parts: { typeCode: string; typeName: string; from: string; to: string; days: number; half: HalfDay }[];
  reason: string;
  contact: string | null;
  expectedDelivery: string | null;
  livingChildren: number | null;
  attachments: { name: string; size: number }[];
  docDueBy: string | null;
  appliedLate: boolean;
  onBehalf: { byName: string; reason: string } | null;
  endedOn: string | null;
  cancel: { byName: string; at: number; reason: string; recall: boolean } | null;
  chain: ChainStepDto[];
  history: RequestHistoryDto[];
  ledger: LeaveLedgerLineDto[];
  /** "Takes 3 CL, 6 left" for a Pending leave; null when it has no balance. */
  balanceText: string | null;
  periods: number | null;
  /** The engine request: what the caller may do on it and why not. */
  request: { id: string; no: string; can: RequestCanDto; reason: string | null };
  can: LeaveDetailCan;
  /** The approver's question while Info requested. */
  question: string | null;
}

export interface LeaveCancelInput {
  reason?: string;
  recall?: boolean;
}
export interface LeaveShortenInput {
  lastDay: string;
}
export interface LeaveDocumentsInput {
  attachments: { name: string; size: number }[];
}

/* ---------- list for HR and approvers ---------- */

export interface LeaveListFilters {
  status?: 'All' | LeaveShownStatus;
  departmentId?: string;
  from?: string;
  to?: string;
  q?: string;
  page?: number;
}

export interface LeaveListDto {
  rows: LeaveRowDto[];
  total: number;
  page: number;
  pageSize: number;
  departments: { id: string; name: string }[];
  can: LeaveCan;
}

/* ---------- calendar ---------- */

export interface CalendarAwayDto {
  staffId: string;
  name: string;
  designation: string;
  from: string;
  to: string;
  days: number;
  half: HalfDay;
  /** Pending leave shows for approvers and HR only. */
  pending: boolean;
  /** Only when `can.reasons`. */
  typeCode: string | null;
  applicationId: string | null;
}

export interface LeaveCalendarDto {
  month: string;
  /** Date to the label of a holiday or weekly off. */
  offDays: { date: string; label: string }[];
  away: CalendarAwayDto[];
  departments: { id: string; name: string }[];
  /** The department shown (null: the whole school). */
  departmentId: string | null;
  can: LeaveCan;
}

export interface LeaveCalendarFilters {
  month?: string;
  departmentId?: string;
}

/* ---------- types and policy ---------- */

export interface LeaveTypeDto {
  id: string;
  code: string;
  name: string;
  kind: LeaveKind;
  paid: boolean;
  usesBalance: boolean;
  halfDay: boolean;
  maxAtOnce: number | null;
  noticeDays: number;
  backdateDays: number;
  documentAfter: number | null;
  sandwich: boolean;
  gender: GenderRestriction;
  statutory: boolean;
  status: LeaveTypeStatus;
  sort: number;
  system: boolean;
  /** Pending applications use this type, so it cannot be switched Off. */
  inUse: boolean;
}

export type LeaveTypeInput = Omit<LeaveTypeDto, 'id' | 'system' | 'inUse'>;

export interface PolicyRowDto {
  typeCode: string;
  category: StaffCategory;
  days: number;
  credit: CreditMode;
  proRata: boolean;
  employment: EmploymentType[];
  waitDays: number;
  carryLimit: number;
  encashment: EncashmentMode;
  encashDays: number;
  effectiveFrom: string;
}

export interface LeaveSettingsDto {
  saturdayHalf: boolean;
  sandwich: boolean;
  applyToday: boolean;
  sickAfterReturn: number;
  reminderHours: number;
}

export interface LeavePolicyDto {
  types: LeaveTypeDto[];
  rows: PolicyRowDto[];
  settings: LeaveSettingsDto;
  /** False until HR saves once: the screen says the values are the starter ones. */
  saved: boolean;
  updatedBy: string | null;
  updatedAt: number | null;
  /** The school's Saturday rule is half day, so "Saturday counts as" applies. */
  saturdayIsHalf: boolean;
  yearName: string | null;
  yearStart: string | null;
  /** "Teachers get 12 CL and 10 SL a year; office staff get ...". */
  preview: string[];
  can: LeaveCan;
  readOnlyReason: string | null;
}

export interface LeavePolicyInput {
  rows: PolicyRowDto[];
  settings: LeaveSettingsDto;
  /** Confirms a quota below the days already used. */
  confirmBelowUsed?: boolean;
}

/* ---------- balances ---------- */

export interface BalanceCellDto {
  typeCode: string;
  allowed: number;
  used: number;
  pending: number;
  left: number;
  noBalance: boolean;
}

export interface BalanceRowDto {
  staffId: string;
  name: string;
  designation: string;
  department: string;
  category: StaffCategory;
  cells: BalanceCellDto[];
  /** Days of Leave without pay used this year. */
  lwpDays: number;
}

export interface LeaveBalancesFilters {
  departmentId?: string;
  typeCode?: string;
  q?: string;
  page?: number;
}

export interface LeaveBalancesDto {
  year: LeaveYearDto | null;
  /** Types with a balance, in column order. */
  types: { code: string; name: string }[];
  rows: BalanceRowDto[];
  total: number;
  page: number;
  pageSize: number;
  departments: { id: string; name: string }[];
  can: LeaveCan;
  readOnlyReason: string | null;
}

export interface LeaveStaffOptionDto {
  staffId: string;
  name: string;
  designation: string;
  department: string;
}

export interface AdjustBalanceInput {
  staffId: string;
  typeCode: string;
  kind: 'Opening' | 'Adjustment';
  days: number;
  reason: string;
}

export interface AdjustResultDto {
  requestId: string;
  requestNo: string;
}

export interface ImportRowInput {
  staffCode: string;
  typeCode: string;
  days: number;
}

export interface ImportCheckRowDto {
  line: number;
  staffCode: string;
  staffName: string | null;
  typeCode: string;
  days: number;
  ok: boolean;
  message: string | null;
}

export interface ImportCheckDto {
  rows: ImportCheckRowDto[];
  okCount: number;
  errorCount: number;
}
