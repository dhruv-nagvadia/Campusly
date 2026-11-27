import type { Bucket, ChannelSetting, FineType, LogChannel, LogKind } from '@/domain/dues';

/** Flow 12b contract: defaulters, demand notices, late fine and reminder settings, the reminders log. Money in paise, dates YYYY-MM-DD. */

export interface DuesCan {
  /** Sends reminders and prints notices (Cashier, Accountant). */
  remind: boolean;
  /** Changes the fine amounts and the reminder steps (Accountant, Principal). */
  settings: boolean;
}

/* ---------- defaulters (screen 11) ---------- */

export interface DefaulterRowDto {
  studentId: string;
  name: string;
  admissionNo: string;
  className: string;
  left: boolean;
  parentName: string;
  /** Masked, like 98****3210. */
  parentMobile: string;
  overdue: number;
  fine: number;
  credit: number;
  oldestDue: string;
  days: number;
  chequePending: boolean;
  lastReminder: { at: number; label: string } | null;
}

export interface DefaultersFilters {
  q?: string;
  classId?: string;
  bucket?: Bucket;
  /** Paise. */
  min?: number;
  sort?: 'overdue' | 'days' | 'name' | 'class';
  dir?: 'asc' | 'desc';
  page?: number;
}

export interface DefaultersDto {
  year: { id: string; name: string; status: 'current' | 'closed' } | null;
  rows: DefaulterRowDto[];
  /** Children matching the filters (all pages). */
  total: number;
  /** Ids of every child matching the filters, for "select all". */
  ids: string[];
  page: number;
  pageSize: number;
  totals: { children: number; overdue: number; fines: number; remindersThisMonth: number };
  classes: { id: string; name: string }[];
  fineRuleOn: boolean;
  can: DuesCan;
  reason: string | null;
}

export interface RemindResultDto {
  sent: number;
  skipped: number;
}

/* ---------- demand notice (screen 12) ---------- */

export interface NoticeLineDto {
  fee: string;
  period: string;
  due: string;
  amount: number;
  fine: boolean;
}

export interface NoticeDto {
  studentId: string;
  school: { name: string; address: string; phone: string };
  date: string;
  parentName: string;
  childName: string;
  className: string;
  admissionNo: string;
  lines: NoticeLineDto[];
  total: number;
  credit: number;
}

export interface NoticesDto {
  notices: NoticeDto[];
  /** Children dropped because nothing is overdue now. */
  dropped: string[];
  payBy: string;
  printedBy: string;
}

/* ---------- late fine and reminders (screen 13) ---------- */

export interface FineRuleDto {
  enabled: boolean;
  type: FineType;
  amount: number;
  graceDays: number;
  cap: number | null;
  startsOn: string;
  updatedBy: string | null;
  updatedAt: number | null;
  /** Fines already charged in the current year. */
  charged: { count: number; amount: number };
  can: { edit: boolean; toggle: boolean };
  reason: string | null;
  toggleReason: string | null;
}

export interface ReminderScheduleDto {
  steps: { days: number; label: string; enabled: boolean }[];
  channels: ChannelSetting[];
  lastRun: { at: number; by: string } | null;
  can: { edit: boolean; run: boolean };
  reason: string | null;
}

export interface FineRuleInput {
  enabled: boolean;
  type: FineType;
  amount: number;
  graceDays: number;
  cap: number | null;
  startsOn: string;
}

export interface ReminderScheduleInput {
  steps: { days: number; enabled: boolean }[];
  channels: ChannelSetting[];
}

/* ---------- reminders log (screen 15) ---------- */

export interface ReminderLogRowDto {
  id: string;
  at: number;
  studentId: string;
  studentName: string;
  className: string;
  kind: LogKind;
  step: number | null;
  stepLabel: string;
  channel: LogChannel;
  result: 'Sent' | 'Skipped';
  reason: string;
  amount: number;
  by: string;
}

export interface ReminderLogFilters {
  from?: string;
  to?: string;
  kind?: LogKind | 'All';
  result?: 'Sent' | 'Skipped' | 'All';
  q?: string;
  page?: number;
}

export interface ReminderLogDto {
  rows: ReminderLogRowDto[];
  total: number;
  page: number;
  pageSize: number;
  totals: { sent: number; skipped: number; notices: number };
  from: string;
  to: string;
  problem: string | null;
}

/* ---------- waiver (screen 14) ---------- */

export interface WaiveInput {
  amount: number;
  reason: string;
}
