import type { AllowanceMode, AllowanceStatus, AwaySource, CannotTakeReason, CoverType, FallbackType, OnDutyKind, SubStatus } from '@/domain/substitution';

/**
 * Flow 13e (proxy and substitution) contract. Routes are school scoped: `/schools/:id/substitutions/...`.
 * Brief: docs/flows/13-attendance-leave-proxy/0-requirements-staff-leave-proxy.md sections 3n, 3o, 3p, 4F (R47 to R60), 11 screens 6 and 19 to 25, 12.
 * Errors are `{ code, message, fields? }`.
 */

export interface SubCan {
  /** Assigns, changes, removes, auto-assigns, releases and picks fallbacks (for the scope in `scopeText`). */
  manage: boolean;
  /** Principal: proxy rules and exempt staff. */
  rules: boolean;
  /** Adds and removes On duty entries (the chart managers). */
  onDuty: boolean;
  /** Reads the log, counts and the allowance summary (chart managers, HR Executive, Trustees). */
  log: boolean;
  /** Sends the allowance for approval. */
  sendAllowance: boolean;
  /** The person has a staff record and may open My proxies. */
  mine: boolean;
  /** Why a role that reads cannot change (Trustee), or null. */
  readOnlyReason: string | null;
}

/* ---------- the board (screen 19) ---------- */

export type PeriodState = 'Open' | 'Assigned' | 'Needs attention';

export interface PeriodDto {
  /** `date|divisionId|slot`. */
  key: string;
  divisionId: string;
  /** "7-A". */
  divisionLabel: string;
  slot: string;
  /** "P3", "Whole day". */
  slotText: string;
  start: string;
  end: string;
  /** "10:20 to 11:00". */
  timeText: string;
  subject: string | null;
  /** The absent teacher's subject is the one that needs cover (elective block). */
  block: boolean;
  state: PeriodState;
  /** Set when state is Needs attention: "Substitute is away", "Cannot take: Meeting", "Teacher has arrived". */
  attention: string | null;
  cover: CoverType | null;
  /** Teacher cover: the substitute. Fallback cover: the supervisor, if one was named. */
  substituteId: string | null;
  substituteName: string | null;
  /** Merge: "7-B". */
  receivingLabel: string | null;
  coverText: string | null;
  substitutionId: string | null;
  notified: boolean;
  /** "by Kiran Desai". */
  byName: string | null;
  /** Assigned after the period had started. */
  late: boolean;
  overrideReason: string | null;
  /** The period starts within the alert minutes and is still open (R57). */
  openSoon: boolean;
  /** The need is the whole day of a pre-primary class: manual only, no Auto-assign. */
  wholeDay: boolean;
  /** The person may assign or change this period (scope of a Coordinator). */
  canAct: boolean;
}

export interface AwayTeacherDto {
  staffId: string;
  name: string;
  code: string;
  designation: string;
  source: AwaySource;
  /** "Approved leave · CL", "Not punched", "On duty · Exam duty", "Half day: first half". */
  sourceText: string;
  /** Last day of the leave when it is long (see `longLeave`). */
  leaveUntil: string | null;
  leaveUntilText: string | null;
  longLeave: boolean;
  periods: PeriodDto[];
  /** "Teacher has arrived" or "Leave cancelled": the substitutes may be released. */
  note: string | null;
  canRelease: boolean;
}

export interface BoardTilesDto {
  away: number;
  toCover: number;
  covered: number;
  open: number;
  /** "2 per day, 4 per week". */
  limitText: string;
}

export interface BoardBannerDto {
  kind: 'openSoon' | 'arrived' | 'cancelled' | 'info';
  text: string;
}

export interface BoardDto {
  date: string;
  dateText: string;
  /** Today. */
  firstDate: string;
  /** Today plus 14 days. */
  lastDate: string;
  /** A holiday, weekly off or a day with no timetable: calm note instead of the cards. */
  dayNote: string | null;
  /** The attendance month of this date is closed: nothing can be assigned, changed or removed. */
  locked: boolean;
  tiles: BoardTilesDto;
  teachers: AwayTeacherDto[];
  banners: BoardBannerDto[];
  /** Open periods that Auto-assign could try (not whole-day needs). */
  autoCount: number;
  /** Away people with no period to cover (no timetable, free day), listed by name. */
  noPeriods: { staffId: string; name: string; sourceText: string }[];
  /** Teachers with a timetable gap: leave approved but no published timetable. */
  warnings: string[];
  scopeText: string;
  can: SubCan;
}

/* ---------- assign or change (screen 20) ---------- */

export interface CandidateDto {
  staffId: string;
  name: string;
  code: string;
  designation: string;
  department: string;
  /** "Teaches Mathematics · Class teacher of this class · 1 period today · 0 proxies this week". */
  reason: string;
  warnings: string[];
  /** A limit would be passed: an override reason is needed. */
  needsOverride: boolean;
  overrideText: string | null;
  /** The top suggestion that needs no override. */
  starred: boolean;
  periodsToday: number;
  proxiesToday: number;
  proxiesWeek: number;
  proxiesMonth: number;
}

export interface UnavailableDto {
  staffId: string;
  name: string;
  /** "Busy at Demo School Satellite". */
  reason: string;
}

export interface CandidatesDto {
  period: PeriodDto;
  absentName: string;
  candidates: CandidateDto[];
  unavailable: UnavailableDto[];
  /** The person who covers now (Change), or null (Assign). */
  current: { substitutionId: string; staffId: string | null; name: string | null } | null;
  rules: { maxPerDay: number; maxPerWeek: number };
  /** The list shows at most 6 people. */
  more: number;
}

export interface AssignInput {
  needKey: string;
  substituteId: string;
  overrideReason?: string;
  /** Confirms replacing the person who already covers this period. */
  confirm?: boolean;
}

export interface AssignResultDto {
  message: string;
  period: PeriodDto;
}

export interface AutoAssignInput {
  date: string;
  needKeys?: string[];
}

export interface AutoAssignResultDto {
  message: string;
  assigned: number;
  noTeacher: number;
  skipped: number;
  /** One line per period that was not covered: "7-A P3: no teacher is free". */
  details: string[];
}

export interface RemoveInput {
  reason: string;
}

export interface ReleaseInput {
  date: string;
  staffId: string;
  /** Optional note told to the substitutes (5 to 200 characters when given). */
  reason?: string;
}

export interface CannotTakeInput {
  reason: CannotTakeReason;
  text?: string;
}

export interface ActionResultDto {
  message: string;
}

/* ---------- fallback (screen 21) ---------- */

export interface MergeChoiceDto {
  divisionId: string;
  label: string;
  teacherName: string | null;
  students: number;
  /** Students of both divisions together. */
  combined: number;
}

export interface FallbackOptionDto {
  type: FallbackType;
  label: string;
  hint: string;
  /** Can be chosen now. */
  available: boolean;
  /** Why not, or a caution ("Together 86 students, the limit is 80"). */
  warning: string | null;
  merges: MergeChoiceDto[];
  /** People who are free and may supervise (not needed for Merge). */
  supervisors: { id: string; name: string; designation: string }[];
}

export interface FallbackOptionsDto {
  period: PeriodDto;
  options: FallbackOptionDto[];
  mergeLimit: number;
}

export interface FallbackInput {
  needKey: string;
  type: FallbackType;
  receivingDivisionId?: string;
  supervisorId?: string;
  /** Confirms a merge above the limit. */
  confirm?: boolean;
}

/* ---------- on duty (screen 22) ---------- */

export interface OnDutyDto {
  id: string;
  staffId: string;
  staffName: string;
  code: string;
  from: string;
  to: string;
  rangeText: string;
  /** 'day' or the slot labels. */
  periods: 'day' | string[];
  periodsText: string;
  kind: OnDutyKind;
  reason: string;
  byName: string;
  /** The entry has ended or is in the past: it cannot be removed. */
  canRemove: boolean;
  /**
   * Flow 15a-3: the entry was made by a published exam duty (kind Exam duty). The list shows the tag "Set by exam duty" and no Remove (`canRemove` is
   * false; removing it answers 409 `MANAGED_BY_EXAM`: "This entry comes from an exam duty. Change the duty in Exams."). Absent or null for a manual entry.
   */
  fromExam?: { examId: string; examName: string } | null;
}

export interface OnDutyListDto {
  items: OnDutyDto[];
  can: SubCan;
  /** Teachers who can be picked. */
  teachers: { id: string; name: string; code: string }[];
  /** Slot labels the school uses (P1 ... P8, Z1). */
  slots: string[];
}

export interface OnDutyInput {
  staffId: string;
  from: string;
  to: string;
  periods: 'day' | string[];
  kind: OnDutyKind;
  reason: string;
}

/* ---------- rules and exempt staff (screen 23) ---------- */

export interface ProxyRulesDto {
  maxPerDay: number;
  maxPerWeek: number;
  administrativeOfficerRuns: boolean;
  pendingCreatesNeeds: boolean;
  alertMinutes: number;
  eveningNotice: string;
  mergeLimit: number;
  allowanceMode: AllowanceMode;
  rate: number;
  freePerMonth: number;
  longLeaveDays: number;
  exemptDesignations: string[];
}

export interface ExemptionDto {
  id: string;
  staffId: string;
  staffName: string;
  code: string;
  designation: string;
  reason: string;
  from: string;
  to: string | null;
  rangeText: string;
}

export interface RulesDto {
  rules: ProxyRulesDto;
  saved: boolean;
  starterNote: string | null;
  exemptions: ExemptionDto[];
  /** Designation names the school has, for the default exemptions. */
  designations: string[];
  teachers: { id: string; name: string; code: string; designation: string }[];
  can: SubCan;
  updatedByName: string | null;
}

export interface ExemptionInput {
  staffId: string;
  reason: string;
  from: string;
  to?: string;
}

/* ---------- sheet (screen 24) ---------- */

export interface SheetRowDto {
  period: string;
  timeText: string;
  divisionLabel: string;
  subject: string | null;
  absentName: string;
  coverText: string;
  substituteName: string | null;
}

export interface SheetDto {
  schoolName: string;
  date: string;
  dateText: string;
  preparedBy: string;
  rows: SheetRowDto[];
  open: number;
  away: { name: string; sourceText: string }[];
  /** "10:25" when a proxy changed after the sheet was shared; null when it did not (or was never shared). */
  revisedAt: string | null;
  can: SubCan;
}

/* ---------- log and counts (screen 25) ---------- */

export interface LogRowDto {
  id: string;
  date: string;
  dateText: string;
  divisionLabel: string;
  slotText: string;
  timeText: string;
  absentName: string;
  source: AwaySource;
  cover: CoverType;
  substituteName: string | null;
  status: SubStatus;
  late: boolean;
  overrideReason: string | null;
  byName: string;
  removeReason: string | null;
}

export interface LogDto {
  rows: LogRowDto[];
  total: number;
  page: number;
  pageSize: number;
  from: string;
  to: string;
  readOnly: boolean;
  can: SubCan;
}

export interface CountRowDto {
  staffId: string;
  name: string;
  code: string;
  designation: string;
  today: number;
  week: number;
  weekLimit: number;
  month: number;
  exempt: boolean;
  /** "3 of 4". */
  weekText: string;
  atLimit: boolean;
}

export interface CountsDto {
  /** Monday of the week. */
  week: string;
  weekText: string;
  rows: CountRowDto[];
  rules: { maxPerDay: number; maxPerWeek: number };
  can: SubCan;
}

export interface LogExportDto {
  fileName: string;
  csv: string;
  rows: number;
}

export interface AllowanceRowDto {
  staffId: string;
  name: string;
  code: string;
  periods: number;
  free: number;
  paid: number;
  amountPaise: number;
}

export interface AllowanceDto {
  month: string;
  monthText: string;
  mode: AllowanceMode;
  /** Whole rupees. */
  rate: number;
  free: number;
  rows: AllowanceRowDto[];
  totalPaise: number;
  status: AllowanceStatus | 'Not sent';
  requestNo: string | null;
  /** Why it cannot be sent now ("The month is not over", "Allowance is off"), or null. */
  blocked: string | null;
  can: SubCan;
}

export interface AllowanceSendResultDto {
  message: string;
  requestNo: string;
}

/* ---------- My proxies (screen 6) ---------- */

export interface MyProxyDto {
  substitutionId: string;
  date: string;
  dateText: string;
  period: PeriodDto;
  absentName: string;
  /** Why the teacher is away, in broad words only (On leave, On duty, Not in school); the leave type and reason stay private. */
  absentText: string;
  state: PeriodState;
  /** The person may flag "Cannot take". */
  canFlag: boolean;
  cannotTake: string | null;
  /** The register of the class for this period is theirs to mark (R58). */
  marksRegister: boolean;
}

export interface MyProxiesDto {
  date: string;
  dateText: string;
  firstDate: string;
  lastDate: string;
  today: MyProxyDto[];
  upcoming: MyProxyDto[];
  /** Proxies this week and the weekly limit. */
  weekCount: number;
  weekLimit: number;
  weekText: string;
  monthCount: number;
  exempt: boolean;
  can: SubCan;
}

/* ---------- Home ---------- */

export interface SubHomeDto {
  /** Principal, Vice Principal, Coordinator, Administrative Officer: the chart tiles. */
  chart: { away: number; open: number; openSoon: number } | null;
  /** Teacher: proxies today and the next one. */
  mine: { today: number; next: { timeText: string; divisionLabel: string; absentName: string } | null } | null;
  can: SubCan;
}

/* ---------- touch points with student attendance (R58) ---------- */

export interface RegisterHolderDto {
  divisionId: string;
  divisionLabel: string;
  /** The class teacher, or the substitute who holds the register when the class teacher is away. */
  holderId: string | null;
  holderName: string | null;
  /** 'class_teacher', 'substitute' or 'office'. */
  holderKind: 'class_teacher' | 'substitute' | 'office';
  classTeacherAway: boolean;
}

export interface RegistersDto {
  date: string;
  items: RegisterHolderDto[];
}

export interface MayMarkDto {
  may: boolean;
  /** Why not (or why yes) in a line. */
  reason: string;
  holderName: string | null;
}
