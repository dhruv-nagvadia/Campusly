/**
 * School setup rules (flow 4): class ranges, boards, presets, what a board pack loads, number series
 * and leader scopes. One definition used by the screens and by the mock server.
 * Brief: docs/flows/4-school-setup/0-requirements.md
 */

import { subjectsPerClass } from './boardPack';
import { DEPARTMENT_NAMES } from './staff';

/* ---------- classes, boards, mediums ---------- */

export const CLASS_KEYS = ['nursery', 'jr_kg', 'sr_kg', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] as const;
export type ClassKey = (typeof CLASS_KEYS)[number];

const PRE_PRIMARY: readonly ClassKey[] = ['nursery', 'jr_kg', 'sr_kg'];

export const CLASS_LABELS: Record<ClassKey, string> = {
  nursery: 'Nursery',
  jr_kg: 'Jr KG',
  sr_kg: 'Sr KG',
  '1': 'Class 1',
  '2': 'Class 2',
  '3': 'Class 3',
  '4': 'Class 4',
  '5': 'Class 5',
  '6': 'Class 6',
  '7': 'Class 7',
  '8': 'Class 8',
  '9': 'Class 9',
  '10': 'Class 10',
  '11': 'Class 11',
  '12': 'Class 12',
};

export const classIndex = (key: ClassKey): number => CLASS_KEYS.indexOf(key);
export const isPrePrimary = (key: ClassKey): boolean => PRE_PRIMARY.includes(key);

export const BOARDS = ['CBSE', 'GSEB', 'ICSE', 'NONE'] as const;
export type Board = (typeof BOARDS)[number];
export const BOARD_LABELS: Record<Board, string> = { CBSE: 'CBSE', GSEB: 'GSEB', ICSE: 'ICSE', NONE: 'None (pre-primary)' };

export const MEDIUMS = ['English', 'Gujarati', 'Hindi'] as const;
export type Medium = (typeof MEDIUMS)[number];

export interface ClassRange {
  from: ClassKey;
  to: ClassKey;
  board: Board;
  medium: Medium;
}

/** "Classes 6 to 8", "Class 9", "Nursery to Sr KG", "Sr KG to Class 2". */
export function classSpan(from: ClassKey, to: ClassKey): string {
  if (from === to) return CLASS_LABELS[from];
  if (!isPrePrimary(from) && !isPrePrimary(to)) return `Classes ${from} to ${to}`;
  return `${CLASS_LABELS[from]} to ${CLASS_LABELS[to]}`;
}

const rowName = (r: ClassRange): string => `${r.board === 'NONE' ? 'pre-primary' : r.board} ${r.medium}`;

export interface RangeCheck {
  /** One message per row, null when the row is fine. */
  rows: (string | null)[];
  /** Message about the list as a whole. */
  general: string | null;
}

export const FROM_AFTER_TO = "'From' must not be after 'To'";
export const NO_RANGE = 'Add at least one class range';
export const PRESCHOOL_ONLY = 'Pre-primary rows can only cover Nursery to Sr KG';

/** Checks the class ranges of a school (screen 3). Same rules on the form and on the server. */
export function checkRanges(ranges: readonly ClassRange[]): RangeCheck {
  const rows: (string | null)[] = ranges.map(() => null);
  if (ranges.length === 0) return { rows, general: NO_RANGE };
  ranges.forEach((r, i) => {
    const from = classIndex(r.from);
    const to = classIndex(r.to);
    if (from > to) {
      rows[i] = FROM_AFTER_TO;
      return;
    }
    if (r.board === 'NONE' && !isPrePrimary(r.to)) {
      rows[i] = PRESCHOOL_ONLY;
      return;
    }
    // The same board and medium cannot cover a class twice: the message names the classes.
    for (let j = 0; j < i; j++) {
      const other = ranges[j];
      if (!other || other.board !== r.board || other.medium !== r.medium) continue;
      // A row whose From is after its To is reported on its own row, so it cannot overlap anything.
      if (classIndex(other.from) > classIndex(other.to)) continue;
      const lo = Math.max(from, classIndex(other.from));
      const hi = Math.min(to, classIndex(other.to));
      if (lo > hi) continue;
      const a = CLASS_KEYS[lo];
      const b = CLASS_KEYS[hi];
      if (!a || !b) continue;
      rows[i] = `${classSpan(a, b)} ${a === b ? 'is' : 'are'} in two ${rowName(r)} rows.`;
      return;
    }
  });
  return { rows, general: null };
}

export const rangesValid = (ranges: readonly ClassRange[]): boolean => {
  const c = checkRanges(ranges);
  return !c.general && c.rows.every((m) => m === null);
};

/** Every class the school teaches, in order. */
export function classesOf(ranges: readonly ClassRange[]): ClassKey[] {
  const set = new Set<ClassKey>();
  for (const r of ranges) {
    for (let i = classIndex(r.from); i <= classIndex(r.to); i++) {
      const k = CLASS_KEYS[i];
      if (k) set.add(k);
    }
  }
  return CLASS_KEYS.filter((k) => set.has(k));
}

/** "CBSE, GSEB · English, Gujarati" for lists. */
export function boardsLabel(ranges: readonly ClassRange[]): string {
  const boards = [...new Set(ranges.map((r) => r.board))].map((b) => (b === 'NONE' ? 'Pre-primary' : b));
  const mediums = [...new Set(ranges.map((r) => r.medium))];
  if (boards.length === 0) return '';
  return `${boards.join(', ')} · ${mediums.join(', ')}`;
}

/** The text of one range row, e.g. "Classes 1 to 5 · CBSE · English". */
export function rangeLabel(r: ClassRange): string {
  return `${classSpan(r.from, r.to)} · ${r.board === 'NONE' ? 'Pre-primary' : r.board} · ${r.medium}`;
}

/* ---------- presets ---------- */

export interface Preset {
  key: string;
  label: string;
  ranges: ClassRange[];
}

export const PRESETS: Preset[] = [
  { key: 'cbse_nursery_10', label: 'CBSE Nursery-10', ranges: [{ from: 'nursery', to: '10', board: 'CBSE', medium: 'English' }] },
  { key: 'cbse_nursery_12', label: 'CBSE Nursery-12', ranges: [{ from: 'nursery', to: '12', board: 'CBSE', medium: 'English' }] },
  { key: 'gseb_1_12', label: 'GSEB 1-12', ranges: [{ from: '1', to: '12', board: 'GSEB', medium: 'Gujarati' }] },
  {
    key: 'cbse_gseb',
    label: 'CBSE + GSEB on one campus',
    ranges: [
      { from: 'nursery', to: '10', board: 'CBSE', medium: 'English' },
      { from: '1', to: '10', board: 'GSEB', medium: 'Gujarati' },
    ],
  },
  { key: 'preschool', label: 'Pre-school only', ranges: [{ from: 'nursery', to: 'sr_kg', board: 'NONE', medium: 'English' }] },
];

/* ---------- school facts ---------- */

export const MANAGEMENT_TYPES = ['private_unaided', 'govt_aided', 'minority_unaided'] as const;
export type ManagementType = (typeof MANAGEMENT_TYPES)[number];
export const MANAGEMENT_LABELS: Record<ManagementType, string> = {
  private_unaided: 'Private unaided',
  govt_aided: 'Government aided',
  minority_unaided: 'Minority (unaided)',
};
export const MINORITY_HINT = 'Minority schools are exempt from the 25% RTE quota.';

export const CAMPUS_TYPES = ['day', 'day_boarding', 'residential'] as const;
export type CampusType = (typeof CAMPUS_TYPES)[number];
export const CAMPUS_LABELS: Record<CampusType, string> = { day: 'Day school', day_boarding: 'Day boarding', residential: 'Residential' };

export const INTAKE_TYPES = ['coed', 'boys', 'girls'] as const;
export type IntakeType = (typeof INTAKE_TYPES)[number];
export const INTAKE_LABELS: Record<IntakeType, string> = { coed: 'Co-ed', boys: 'Boys', girls: 'Girls' };

export type SchoolStatus = 'setting_up' | 'live' | 'suspended' | 'archived';
export const SCHOOL_STATUS_LABELS: Record<SchoolStatus, string> = {
  setting_up: 'Setting up',
  live: 'Live',
  suspended: 'Suspended',
  archived: 'Archived',
};

export const LOGO_ERROR = 'PNG or JPG, up to 2 MB';
export const LOGO_ACCEPT = '.png,.jpg,.jpeg';
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
/** Null when the logo file is fine (screen 2). */
export function checkLogo(name: string, size: number): string | null {
  return /\.(png|jpe?g)$/i.test(name) && size <= LOGO_MAX_BYTES ? null : LOGO_ERROR;
}

export const UDISE_ERROR = 'UDISE code is 11 digits';
export const udiseOk = (v: string): boolean => /^\d{11}$/.test(v.trim());

/* ---------- year, days, times ---------- */

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;
export const monthName = (m: number): string => MONTH_NAMES[m - 1] ?? '';

/**
 * Academic year start month (brief Q10, Q11): April when any CBSE or ICSE range exists, June for GSEB only.
 * A pre-school only campus also starts in June (build decision, brief section 13).
 */
export function defaultStartMonth(ranges: readonly ClassRange[]): number {
  if (ranges.length === 0) return 4;
  return ranges.some((r) => r.board === 'CBSE' || r.board === 'ICSE') ? 4 : 6;
}

export const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];
export const DEFAULT_WORKING_DAYS: WeekDay[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DEFAULT_START_TIME = '07:30';
export const DEFAULT_END_TIME = '13:50';

/** "2026-27" for a date: the year starts in `startMonth`. */
export function academicYearName(now: Date, startMonth: number): string {
  const month = now.getMonth() + 1;
  const start = month >= startMonth ? now.getFullYear() : now.getFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/* ---------- what a board pack loads on create ---------- */

export interface PackDepartment {
  name: string;
  /** Loaded but switched off (the Hostel of a day school). */
  on: boolean;
}



export interface PackSummary {
  departments: PackDepartment[];
  /** One line per range: how many subjects each class gets. */
  subjects: { label: string; perClass: string }[];
  /** Class-subject pairs loaded in total. */
  subjectTotal: number;
  /** True when every range is pre-primary: activity based, no period timetable. */
  activityOnly: boolean;
}

export function packSummary(ranges: readonly ClassRange[], campus: CampusType): PackSummary {
  const departments = DEPARTMENT_NAMES.map((name) => ({ name, on: name !== 'Hostel' || campus !== 'day' }));
  let subjectTotal = 0;
  const subjects = ranges.map((r) => {
    const counts: number[] = [];
    for (let i = classIndex(r.from); i <= classIndex(r.to); i++) {
      const k = CLASS_KEYS[i];
      if (k) counts.push(subjectsPerClass(r.board, k));
    }
    subjectTotal += counts.reduce((a, b) => a + b, 0);
    const lo = Math.min(...counts);
    const hi = Math.max(...counts);
    if (hi === 0) return { label: rangeLabel(r), perClass: 'activity based, no subject table' };
    return { label: rangeLabel(r), perClass: lo === hi ? `${lo} subjects per class` : lo === 0 ? `up to ${hi} subjects per class (pre-primary is activity based)` : `${lo} to ${hi} subjects per class` };
  });
  return { departments, subjects, subjectTotal, activityOnly: ranges.length > 0 && ranges.every((r) => r.board === 'NONE') };
}

/* ---------- identifiers and number series ---------- */

export const SHORT_CODE_ERROR = 'Use 2-4 letters';
export const shortCodeOk = (v: string): boolean => /^[A-Za-z]{2,4}$/.test(v.trim());

export const ADMISSION_FORMAT_ERROR = 'Format needs a running number';
const FORMAT_CHARS = /^[A-Za-z0-9/\-_.{}]+$/;

/** Admission format: letters, digits and / - _ . with {YYYY} or {YY}; it must end with the running number. */
export function admissionFormatProblem(format: string): string | null {
  const f = format.trim();
  if (f.length < 3 || f.length > 30) return 'Use 3 to 30 characters';
  if (!FORMAT_CHARS.test(f)) return 'Use letters, digits and / - _ . only';
  const unknown = [...f.matchAll(/\{([^}]*)\}/g)].find((m) => m[1] !== 'YYYY' && m[1] !== 'YY');
  if (unknown || /[{}]/.test(f.replace(/\{(YYYY|YY)\}/g, ''))) return 'Use {YYYY} or {YY} for the year';
  if (!/\d+$/.test(f)) return ADMISSION_FORMAT_ERROR;
  return null;
}

/** "BOP/2026/0412" from a format, a year and how many numbers were already given out. */
export function admissionNumber(format: string, year: number, offset = 0): string {
  const f = format.trim().replace('{YYYY}', String(year)).replace('{YY}', String(year % 100).padStart(2, '0'));
  return f.replace(/(\d+)$/, (digits) => String(Number(digits) + offset).padStart(digits.length, '0'));
}

export const RECEIPT_PREFIX_ERROR = 'Use 2 to 20 capital letters, digits, - or /';
export const receiptPrefixOk = (v: string): boolean => /^[A-Z0-9][A-Z0-9/-]{1,19}$/.test(v.trim().toUpperCase());
export const RECEIPT_START_ERROR = 'Enter a whole number from 1 to 999999';
export const receiptStartOk = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= 999_999;
export const receiptNumber = (prefix: string, start: number): string => `${prefix.trim().toUpperCase()}/${String(start).padStart(4, '0')}`;

export const EMPLOYEE_PREFIX_ERROR = 'Use 2 to 6 letters or digits';
export const employeePrefixOk = (v: string): boolean => /^[A-Za-z0-9]{2,6}$/.test(v.trim());
export const employeeCode = (prefix: string, n = 1): string => `${prefix.trim().toUpperCase()}-${String(n).padStart(4, '0')}`;

export const defaultAdmissionFormat = (code: string): string => `${code.toUpperCase()}/{YYYY}/0001`;
export const defaultReceiptPrefix = (code: string): string => `SCH-${code.toUpperCase()}`;

/* ---------- leadership ---------- */

export const LEADER_ROLES = ['vice_principal', 'section_head', 'coordinator'] as const;
export type LeaderRole = (typeof LEADER_ROLES)[number];
export type LeadershipRole = 'principal' | LeaderRole;
export const LEADER_ROLE_LABELS: Record<LeadershipRole, string> = {
  principal: 'Principal',
  vice_principal: 'Vice Principal',
  section_head: 'Section Head',
  coordinator: 'Coordinator',
};

export type ScopeKind = 'whole' | 'pre_primary' | 'primary' | 'middle_secondary' | 'senior_secondary' | 'custom';

const BANDS: Record<Exclude<ScopeKind, 'whole' | 'custom'>, { label: string; from: ClassKey; to: ClassKey }> = {
  pre_primary: { label: 'Pre-primary', from: 'nursery', to: 'sr_kg' },
  primary: { label: 'Primary 1-5', from: '1', to: '5' },
  middle_secondary: { label: 'Middle and Secondary 6-10', from: '6', to: '10' },
  senior_secondary: { label: 'Senior Secondary 11-12', from: '11', to: '12' },
};

export interface LeaderScope {
  kind: ScopeKind;
  /** Custom range only. */
  from?: ClassKey;
  to?: ClassKey;
}

export const WHOLE_SCHOOL: LeaderScope = { kind: 'whole' };

export function scopeLabel(scope: LeaderScope): string {
  if (scope.kind === 'whole') return 'Whole school';
  if (scope.kind === 'custom') return scope.from && scope.to ? classSpan(scope.from, scope.to) : 'Custom range';
  return BANDS[scope.kind].label;
}

/** Scopes a school can offer: a band only shows when the school has a class in it (screen 12). */
export function availableScopes(ranges: readonly ClassRange[]): { kind: ScopeKind; label: string }[] {
  const classes = new Set(classesOf(ranges));
  const out: { kind: ScopeKind; label: string }[] = [{ kind: 'whole', label: 'Whole school' }];
  for (const kind of ['pre_primary', 'primary', 'middle_secondary', 'senior_secondary'] as const) {
    const band = BANDS[kind];
    const has = CLASS_KEYS.slice(classIndex(band.from), classIndex(band.to) + 1).some((k) => classes.has(k));
    if (has) out.push({ kind, label: band.label });
  }
  out.push({ kind: 'custom', label: 'Custom range' });
  return out;
}

/** True when a class is inside a leader's scope (a Coordinator edits only these classes). */
export function scopeCovers(scope: LeaderScope, key: ClassKey): boolean {
  if (scope.kind === 'whole') return true;
  const band = scope.kind === 'custom' ? (scope.from && scope.to ? { from: scope.from, to: scope.to } : null) : BANDS[scope.kind];
  if (!band) return false;
  const i = classIndex(key);
  return i >= classIndex(band.from) && i <= classIndex(band.to);
}

export const SCOPE_RANGE_ERROR = 'Choose classes the school teaches, with From not after To';

/** True when a custom scope is inside the classes of the school. */
export function customScopeOk(scope: LeaderScope, ranges: readonly ClassRange[]): boolean {
  if (scope.kind !== 'custom') return true;
  if (!scope.from || !scope.to) return false;
  if (classIndex(scope.from) > classIndex(scope.to)) return false;
  const classes = new Set(classesOf(ranges));
  return classes.has(scope.from) && classes.has(scope.to);
}

/* ---------- archive and go live ---------- */

export const GO_LIVE_UDISE = 'Add the UDISE code to go Live';
export const ARCHIVED_BANNER = 'This school is archived and read-only.';
