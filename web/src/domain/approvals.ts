/**
 * Flow 11 approvals engine rules (SRS phase 21): matrix routing, OTP limit, maker-checker, delegation,
 * request states. Pure functions shared by the screens and the mock server.
 * Brief: docs/flows/11-fee-structure-concessions-approvals/0-requirements.md sections 3 and 4.
 *
 * Amounts are in paise, like all money in the fee flow.
 */

/* ---------- action types (a registry; later modules add theirs) ---------- */

export const APPROVAL_UNITS = ['paise', 'days'] as const;
export type ApprovalUnit = (typeof APPROVAL_UNITS)[number];

/** Who decides. A band's role is only ever one of these two (BR-21-03). */
export const APPROVER_ROLES = ['principal', 'trustee'] as const;
export type ApproverRole = (typeof APPROVER_ROLES)[number];
export const APPROVER_LABELS: Record<ApproverRole, string> = { principal: 'Principal', trustee: 'Trustee' };

export interface ActionTypeDef {
  key: string;
  label: string;
  /** Which flow raises it; shown on the rules screen. */
  raisedBy: 'Flow 11' | 'Flow 12' | 'Flow 13' | 'Flow 14' | 'Flow 15';
  /** Fixed route: two steps, no editable bands (the fee structure). */
  fixedRoute?: boolean;
  /** What the band limits count: paise (fees, the default) or days (leave). */
  unit?: ApprovalUnit;
  /** Whether Flow 11 raises it now. Others are "Used when fee collection is live". */
  live: boolean;
}

export const ACTION_TYPES: readonly ActionTypeDef[] = [
  { key: 'concession', label: 'Concession / scholarship', raisedBy: 'Flow 11', live: true },
  { key: 'concession_end', label: 'End a concession', raisedBy: 'Flow 11', live: true },
  { key: 'concession_rule', label: 'Concession rule change', raisedBy: 'Flow 11', live: true },
  { key: 'fee_structure', label: 'Fee structure', raisedBy: 'Flow 11', fixedRoute: true, live: true },
  { key: 'structure_revision', label: 'Fee structure revision', raisedBy: 'Flow 11', fixedRoute: true, live: true },
  { key: 'opening_reversal', label: 'Opening dues reversal', raisedBy: 'Flow 11', live: true },
  { key: 'receipt_cancel', label: 'Receipt cancellation', raisedBy: 'Flow 12', live: true },
  { key: 'refund', label: 'Refund', raisedBy: 'Flow 12', live: true },
  { key: 'fine_waiver', label: 'Late fine waiver', raisedBy: 'Flow 12', live: true },
  { key: 'adhoc_charge', label: 'Ad-hoc charge', raisedBy: 'Flow 12', live: true },
  { key: 'leave', label: 'Staff leave', raisedBy: 'Flow 13', unit: 'days', live: true },
  { key: 'leave_shorten', label: 'Shorten leave', raisedBy: 'Flow 13', unit: 'days', fixedRoute: true, live: true },
  { key: 'balance_adjustment', label: 'Leave balance adjustment', raisedBy: 'Flow 13', unit: 'days', live: true },
  { key: 'attendance_correction', label: 'Attendance correction', raisedBy: 'Flow 13', unit: 'days', fixedRoute: true, live: true },
  { key: 'regularisation', label: 'Missed punch (staff)', raisedBy: 'Flow 13', unit: 'days', fixedRoute: true, live: true },
  { key: 'late_waiver', label: 'Late mark waiver (staff)', raisedBy: 'Flow 13', unit: 'days', fixedRoute: true, live: true },
  { key: 'attendance_reopen', label: 'Reopen a staff attendance month', raisedBy: 'Flow 13', unit: 'days', fixedRoute: true, live: true },
  { key: 'proxy_allowance', label: 'Proxy allowance (monthly)', raisedBy: 'Flow 13', unit: 'days', fixedRoute: true, live: true },
  { key: 'circular', label: 'Teacher circular', raisedBy: 'Flow 14', unit: 'days', fixedRoute: true, live: true },
  { key: 'student_note', label: 'Note to parents', raisedBy: 'Flow 14', unit: 'days', fixedRoute: true, live: true },
  { key: 'marks_change', label: 'Marks change after lock', raisedBy: 'Flow 15', unit: 'days', fixedRoute: true, live: true },
  { key: 'result_publish', label: 'Publish results', raisedBy: 'Flow 15', unit: 'days', fixedRoute: true, live: true },
  { key: 'guardian_result_limit', label: 'Guardian result access', raisedBy: 'Flow 15', unit: 'days', fixedRoute: true, live: true },
] as const;
export type ActionKey = (typeof ACTION_TYPES)[number]['key'];

export const actionLabel = (key: string): string => ACTION_TYPES.find((a) => a.key === key)?.label ?? key;
export const actionDef = (key: string): ActionTypeDef | undefined => ACTION_TYPES.find((a) => a.key === key);
export const unitOf = (key: string): ApprovalUnit => actionDef(key)?.unit ?? 'paise';
/** Actions of the leave flow: decided by people named on the request, not by the fee roles. */
export const LEAVE_ACTIONS: readonly string[] = ['leave', 'leave_shorten', 'balance_adjustment'];
export const isLeaveAction = (key: string): boolean => LEAVE_ACTIONS.includes(key);
/** Decided by people named on the request (the staff leave flow, and a missed punch). */
export const isPeopleAction = (key: string): boolean => isLeaveAction(key) || key === 'regularisation' || key === 'circular' || key === 'student_note' || key === 'marks_change' || key === 'result_publish' || key === 'guardian_result_limit';
/** Staff attendance requests that go to the Principal on a fixed route. */
export const STAFF_ATT_ACTIONS: readonly string[] = ['regularisation', 'late_waiver', 'attendance_reopen', 'proxy_allowance'];

/* ---------- the matrix ---------- */

/** A step of a chain (Flow 13): the reporting head is found from the designation, the others are roles. */
export const STEP_KINDS = ['reporting_head', 'principal', 'trustee'] as const;
export type StepKind = (typeof STEP_KINDS)[number];
export const STEP_LABELS: Record<StepKind, string> = { reporting_head: 'Reporting head', principal: 'Principal', trustee: 'Trustee' };
export const MAX_STEPS = 3;

export interface Band {
  /** Largest amount (paise) or number of days (days rows) this band covers; null on the last band. */
  upTo: number | null;
  role: ApproverRole;
  /** A chain of up to 3 steps, in order. Absent: one step by `role` (the fee rows). */
  steps?: StepKind[];
}

export interface MatrixRow {
  action: string;
  bands: Band[];
  /** OTP needed above this amount (paise). 0 means always. Days rows never need a code. */
  otpAbove: number;
  /** Absent means paise. */
  unit?: ApprovalUnit;
}

/** One step of a request in progress (Flow 13): who may decide it and where it stands. */
export const CHAIN_STATES = ['Waiting', 'Approved', 'Rejected', 'Skipped'] as const;
export type ChainState = (typeof CHAIN_STATES)[number];
export interface ChainStep {
  kind: StepKind;
  /** The people who may decide (reporting head: any one of them); empty for the Principal and Trustee steps, which use the roles. */
  personIds: string[];
  state: ChainState;
  /** Why it was skipped, or the decision note. */
  note?: string;
  byName?: string;
  at?: number;
}

/** The chain of steps for an amount in a row: the band's `steps`, else its single role. */
export function stepsFor(row: MatrixRow | undefined, amount: number): StepKind[] {
  if (!row) return ['principal'];
  for (const b of row.bands) {
    if (b.upTo === null || amount <= b.upTo) return b.steps && b.steps.length > 0 ? [...b.steps] : [b.role];
  }
  const last = row.bands[row.bands.length - 1];
  return last?.steps && last.steps.length > 0 ? [...last.steps] : [last?.role ?? 'principal'];
}

export const MAX_BANDS = 3;

/** Defaults from the Release 8 matrix (brief section 3). */
export const DEFAULT_MATRIX: readonly MatrixRow[] = [
  { action: 'concession', bands: [{ upTo: 500_000, role: 'principal' }, { upTo: null, role: 'trustee' }], otpAbove: 1_000_000 },
  { action: 'concession_end', bands: [{ upTo: null, role: 'principal' }], otpAbove: 1_000_000 },
  { action: 'concession_rule', bands: [{ upTo: null, role: 'trustee' }], otpAbove: 0 },
  { action: 'fee_structure', bands: [{ upTo: null, role: 'principal' }, { upTo: null, role: 'trustee' }], otpAbove: 1_000_000 },
  { action: 'structure_revision', bands: [{ upTo: null, role: 'principal' }, { upTo: null, role: 'trustee' }], otpAbove: 1_000_000 },
  { action: 'opening_reversal', bands: [{ upTo: null, role: 'principal' }], otpAbove: 1_000_000 },
  { action: 'receipt_cancel', bands: [{ upTo: null, role: 'principal' }], otpAbove: 1_000_000 },
  { action: 'refund', bands: [{ upTo: null, role: 'trustee' }], otpAbove: 0 },
  { action: 'fine_waiver', bands: [{ upTo: 200_000, role: 'principal' }, { upTo: null, role: 'trustee' }], otpAbove: 500_000 },
  { action: 'adhoc_charge', bands: [{ upTo: null, role: 'principal' }], otpAbove: 1_000_000 },
  {
    action: 'leave',
    unit: 'days',
    bands: [
      { upTo: 30, role: 'principal', steps: ['reporting_head', 'principal'] },
      { upTo: null, role: 'trustee', steps: ['reporting_head', 'principal', 'trustee'] },
    ],
    otpAbove: 0,
  },
  { action: 'leave_shorten', unit: 'days', bands: [{ upTo: null, role: 'principal', steps: ['reporting_head'] }], otpAbove: 0 },
  { action: 'balance_adjustment', unit: 'days', bands: [{ upTo: null, role: 'principal' }], otpAbove: 0 },
  { action: 'attendance_correction', unit: 'days', bands: [{ upTo: null, role: 'principal' }], otpAbove: 0 },
  { action: 'regularisation', unit: 'days', bands: [{ upTo: null, role: 'principal', steps: ['reporting_head'] }], otpAbove: 0 },
  { action: 'late_waiver', unit: 'days', bands: [{ upTo: null, role: 'principal' }], otpAbove: 0 },
  { action: 'attendance_reopen', unit: 'days', bands: [{ upTo: null, role: 'principal' }], otpAbove: 0 },
  { action: 'proxy_allowance', unit: 'days', bands: [{ upTo: null, role: 'principal' }], otpAbove: 0 },
  { action: 'circular', unit: 'days', bands: [{ upTo: null, role: 'principal', steps: ['reporting_head'] }], otpAbove: 0 },
  { action: 'student_note', unit: 'days', bands: [{ upTo: null, role: 'principal', steps: ['reporting_head'] }], otpAbove: 0 },
  { action: 'marks_change', unit: 'days', bands: [{ upTo: null, role: 'principal' }], otpAbove: 0 },
  { action: 'result_publish', unit: 'days', bands: [{ upTo: null, role: 'principal' }], otpAbove: 0 },
  { action: 'guardian_result_limit', unit: 'days', bands: [{ upTo: null, role: 'principal' }], otpAbove: 0 },
];

/**
 * The approver role for an amount. An amount equal to a band limit belongs to the lower band.
 * With no row (or no bands) the request goes to the Principal.
 */
export function routeBand(bands: readonly Band[], amount: number): ApproverRole {
  for (const b of bands) if (b.upTo === null || amount <= b.upTo) return b.role;
  return bands[bands.length - 1]?.role ?? 'principal';
}

/** Whether a decision needs an OTP: always when the limit is 0, otherwise strictly above it. */
export const needsOtp = (otpAbove: number, amount: number): boolean => otpAbove === 0 || amount > otpAbove;

/**
 * Fee structures go Principal review, then Trustee. When the Principal prepared the structure the review step
 * goes to a Trustee instead (brief section 4).
 */
export function structureRoute(makerIsPrincipal: boolean): ApproverRole[] {
  return makerIsPrincipal ? ['trustee'] : ['principal', 'trustee'];
}

export interface MatrixProblem {
  /** Row-level error, keyed by field in the form. */
  field: 'upTo' | 'otpAbove' | 'bands';
  index?: number;
  message: string;
}
export const WHOLE_RUPEES_ERROR = 'Enter a whole number of rupees.';
export const BAND_ORDER_ERROR = 'Must be more than the band before.';

/** Checks one row as typed on the rules screen. */
export const WHOLE_DAYS_ERROR = 'Enter a whole number of days.';
export const STEPS_ERROR = `Use 1 to ${MAX_STEPS} steps.`;

export function checkMatrixRow(row: MatrixRow): MatrixProblem[] {
  const out: MatrixProblem[] = [];
  const days = row.unit === 'days';
  if (row.bands.length === 0 || row.bands.length > MAX_BANDS) out.push({ field: 'bands', message: `Use 1 to ${MAX_BANDS} bands` });
  let last = -1;
  row.bands.forEach((b, i) => {
    if (b.steps && (b.steps.length === 0 || b.steps.length > MAX_STEPS)) out.push({ field: 'bands', index: i, message: STEPS_ERROR });
    if (b.upTo === null) return;
    if (!Number.isInteger(b.upTo) || b.upTo < 0 || (!days && b.upTo % 100 !== 0)) out.push({ field: 'upTo', index: i, message: days ? WHOLE_DAYS_ERROR : WHOLE_RUPEES_ERROR });
    else if (b.upTo <= last) out.push({ field: 'upTo', index: i, message: BAND_ORDER_ERROR });
    else last = b.upTo;
  });
  if (!days && (!Number.isInteger(row.otpAbove) || row.otpAbove < 0 || row.otpAbove % 100 !== 0)) out.push({ field: 'otpAbove', message: WHOLE_RUPEES_ERROR });
  return out;
}

/* ---------- requests ---------- */

export const REQUEST_STATUSES = ['Pending', 'Info requested', 'Approved', 'Rejected', 'Withdrawn'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const OPEN_STATUSES: readonly RequestStatus[] = ['Pending', 'Info requested'];
export const isOpen = (s: RequestStatus): boolean => OPEN_STATUSES.includes(s);

export const HISTORY_KINDS = ['Raised', 'Asked for information', 'Replied', 'Step approved', 'Approved', 'Rejected', 'Withdrawn', 'Moved to new Principal'] as const;
export type HistoryKind = (typeof HISTORY_KINDS)[number];

export const NOTE_MIN = 10;
export const NOTE_MAX = 500;
export const NOTE_ERROR = `Write at least ${NOTE_MIN} characters.`;
/** Actions of Flow 14 whose Return reason is 5 to 300 characters (a circular, a note to parents); every other action keeps the limits above. */
export const SHORT_REASON_ACTIONS: readonly string[] = ['circular', 'student_note'];
/** Flow 15: the note of a marks change decision is 3 to 200 characters (M25), and the same for a rejected publish request and a decided guardian result limit (15c-1, P2). */
export const ACTION_NOTE_LIMITS: Readonly<Record<string, { min: number; max: number }>> = {
  marks_change: { min: 3, max: 200 },
  result_publish: { min: 3, max: 200 },
  guardian_result_limit: { min: 3, max: 200 },
};
export const noteLimitsOf = (action: string | undefined): { min: number; max: number } => {
  if (action !== undefined && ACTION_NOTE_LIMITS[action]) return ACTION_NOTE_LIMITS[action];
  return action !== undefined && SHORT_REASON_ACTIONS.includes(action) ? { min: 5, max: 300 } : { min: NOTE_MIN, max: NOTE_MAX };
};
/** The actions whose decision note has an upper limit too. */
export const hasNoteMax = (action: string | undefined): boolean => action !== undefined && (SHORT_REASON_ACTIONS.includes(action) || !!ACTION_NOTE_LIMITS[action]);
export const MAX_ATTACHMENTS = 5;

/** REQ-0001, REQ-1047: one running series per Trust. */
export const requestNo = (n: number): string => `REQ-${String(n).padStart(4, '0')}`;

/** What can happen to a request in each state. */
export const TRANSITIONS: Record<RequestStatus, readonly HistoryKind[]> = {
  Pending: ['Asked for information', 'Step approved', 'Approved', 'Rejected', 'Withdrawn'],
  'Info requested': ['Replied', 'Withdrawn'],
  Approved: [],
  Rejected: [],
  Withdrawn: [],
};

export const canAct = (status: RequestStatus, kind: HistoryKind): boolean => TRANSITIONS[status].includes(kind);

/** The status after an action. */
export function nextStatus(kind: HistoryKind, current: RequestStatus): RequestStatus {
  switch (kind) {
    case 'Asked for information':
      return 'Info requested';
    case 'Replied':
    case 'Step approved':
      return 'Pending';
    case 'Approved':
      return 'Approved';
    case 'Rejected':
      return 'Rejected';
    case 'Withdrawn':
      return 'Withdrawn';
    default:
      return current;
  }
}

/* ---------- who may decide ---------- */

export interface DelegationFacts {
  /** Person who delegates and the person who receives. */
  fromId: string;
  toId: string;
  role: ApproverRole;
  /** yyyy-mm-dd, the last day it works; it ends by itself the next day. */
  until: string;
  enabled: boolean;
}

/** A delegation works through its Until date and ends the day after. */
export const delegationActive = (d: DelegationFacts, today: string): boolean => d.enabled && today <= d.until;

export interface DeciderFacts {
  personId: string;
  /** Roles in the request's school workspace. */
  isPrincipalOfSchool: boolean;
  isViceOfSchool: boolean;
  /** Trustee access level, when the person is a trustee of the Trust. */
  trusteeLevel?: string;
}

/** Trustees who can approve at trustee level and, when needed, at principal level (BR-21-06, Q3). */
export const canTrusteeApprove = (level: string | undefined): boolean => level === 'Owner' || level === 'Approver';

export interface DecisionCheck {
  ok: boolean;
  /** Set when not ok. */
  reason?: string;
  /** True when the person decides as a delegate. */
  asDelegate?: boolean;
  /** Name of the person on whose behalf they decide (id), when a delegate. */
  onBehalfOf?: string;
}

export const MAKER_REFUSAL = 'You raised this request. Someone else must approve it.';
export const ROLE_REFUSAL = 'This request is waiting for a different approver.';

/**
 * May this person decide this request now? The maker never does, in any role or as delegate (BR-21-01).
 * Principal-level requests can also be decided by Owner and Approver trustees (BR-21-06). A Vice Principal
 * decides Principal-level requests only while a Principal delegation to them is active (BR-21-07).
 */
export function checkDecider(
  who: DeciderFacts,
  req: { makerId: string; approverRole: ApproverRole; approverIds?: readonly string[] },
  delegations: readonly DelegationFacts[],
  today: string,
): DecisionCheck {
  if (who.personId === req.makerId) return { ok: false, reason: MAKER_REFUSAL };
  // a step decided by named people (a reporting head): only they, any one of them (Flow 13)
  if (req.approverIds && req.approverIds.length > 0) return req.approverIds.includes(who.personId) ? { ok: true } : { ok: false, reason: ROLE_REFUSAL };
  if (req.approverRole === 'trustee') {
    if (canTrusteeApprove(who.trusteeLevel)) return { ok: true };
    const d = delegations.find((x) => x.toId === who.personId && x.role === 'trustee' && delegationActive(x, today));
    if (d && d.fromId !== req.makerId) return { ok: true, asDelegate: true, onBehalfOf: d.fromId };
    return { ok: false, reason: ROLE_REFUSAL };
  }
  if (who.isPrincipalOfSchool) return { ok: true };
  if (canTrusteeApprove(who.trusteeLevel)) return { ok: true };
  if (who.isViceOfSchool) {
    const d = delegations.find((x) => x.toId === who.personId && x.role === 'principal' && delegationActive(x, today));
    if (d && d.fromId !== req.makerId) return { ok: true, asDelegate: true, onBehalfOf: d.fromId };
  }
  return { ok: false, reason: ROLE_REFUSAL };
}

/* ---------- OTP for an approval (reuses the sign-in OTP numbers) ---------- */

export const APPROVAL_OTP = { length: 6, ttlMs: 5 * 60_000, maxTries: 5, lockMs: 15 * 60_000, resendMs: 30_000 } as const;

/* ---------- reminders (derived when read; nothing is sent in the mock) ---------- */

export const REMINDER_DAYS = { approver: 2, maker: 2, overdue: 7 } as const;

/** Working days (Monday to Saturday) between two instants, not counting the day it started. */
export function workingDaysBetween(from: number, to: number): number {
  let n = 0;
  const day = new Date(from);
  day.setHours(0, 0, 0, 0);
  const end = new Date(to);
  end.setHours(0, 0, 0, 0);
  while (day < end) {
    day.setDate(day.getDate() + 1);
    if (day.getDay() !== 0) n++;
  }
  return n;
}

export type Waiting = 'ok' | 'reminder' | 'overdue';

export function waitingState(status: RequestStatus, since: number, now: number): Waiting {
  if (!isOpen(status)) return 'ok';
  const calendarDays = Math.floor((now - since) / 86_400_000);
  if (calendarDays >= REMINDER_DAYS.overdue) return 'overdue';
  if (workingDaysBetween(since, now) >= REMINDER_DAYS.approver) return 'reminder';
  return 'ok';
}
