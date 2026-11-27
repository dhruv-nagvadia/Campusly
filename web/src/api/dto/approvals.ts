import type { ApprovalUnit, ApproverRole, Band, ChainState, HistoryKind, RequestStatus, StepKind, Waiting } from '@/domain/approvals';
import type { ConcessionType, FeeCategory, StructureStatus } from '@/domain/fees';
import type { OtpChallengeDto } from './auth';

/**
 * Flow 11 approvals contract. Money is in paise. Brief: docs/flows/11-fee-structure-concessions-approvals/0-requirements.md section 14.
 * Every list and detail already says what the caller may do, so pages never work it out.
 */

export type RequestTab = 'for-you' | 'others' | 'open' | 'mine' | 'all';
export type RequestTypeFilter = 'all' | 'fees' | 'concessions' | 'corrections' | 'admissions' | 'receipts' | 'leave' | 'attendance' | 'circulars' | 'notes' | 'marks' | 'results';

export interface RequestCanDto {
  /** Approve, reject and ask for information. */
  decide: boolean;
  /** The approve button needs a code first. */
  needsOtp: boolean;
  withdraw: boolean;
  reply: boolean;
}

export interface RequestRowDto {
  id: string;
  /** REQ-1047 */
  no: string;
  action: string;
  actionLabel: string;
  title: string;
  /** Paise; 0 when the request has no amount. */
  amount: number;
  schoolId: string;
  schoolName: string;
  makerName: string;
  createdAt: number;
  status: RequestStatus;
  /** "Needs Principal", "Needs Trustee", "Info requested", "Approved", "Rejected", "Withdrawn" */
  stateLabel: string;
  approverRole: ApproverRole;
  /** Flow 13: "Step 1 of 2" for a request with a chain, else null. */
  stepText: string | null;
  waiting: Waiting;
  can: RequestCanDto;
  /** Why the caller cannot decide, in place of the buttons. */
  reason: string | null;
}

/** An older approval that keeps its own screen: a link row with no buttons here. */
export interface LinkedApprovalDto {
  kind: 'correction' | 'admission' | 'receipt_cancel';
  title: string;
  schoolId: string;
  schoolName: string;
  raisedBy: string;
  at: number;
  /** Where the existing screen is. */
  href: string;
  /** Needs this person (they can decide it there) or only with others. */
  forYou: boolean;
}

export interface ApprovalsDto {
  /** Includes the linked older approvals. */
  counts: { forYou: number; others: number };
  items: RequestRowDto[];
  linked: LinkedApprovalDto[];
  schools: { id: string; name: string }[];
  /** Which delegation card the caller may open, if any. */
  delegation: 'trustee' | 'principal' | null;
  /** Full access trustees see the list and no buttons. */
  readOnlyReason: string | null;
}

export interface MyRequestsDto {
  items: RequestRowDto[];
  linked: LinkedApprovalDto[];
  counts: { open: number; mine: number; all: number };
}

export interface RequestHistoryDto {
  id: string;
  kind: HistoryKind;
  actorName: string;
  note: string | null;
  /** "Approved by <delegate> (delegate of <person>)" is built from this. */
  onBehalfOf: string | null;
  otpUsed: boolean;
  at: number;
}

export interface StructureSummaryDto {
  structureId: string;
  name: string;
  yearName: string;
  classes: string;
  status: StructureStatus;
  version: number;
  plan: string;
  /** Paise. */
  compulsory: number;
  oneTime: number;
  frc: { state: 'within' | 'above' | 'none'; over: number; amount: number | null };
  instalments: string[];
  heads: { name: string; type: string; base: number }[];
}

export interface ConcessionSummaryDto {
  concessionId: string;
  studentId: string;
  studentName: string;
  className: string;
  type: ConcessionType;
  percent: number | null;
  fixed: number | null;
  heads: string[];
  value: number;
  source: string;
  scheme: string | null;
  reference: string | null;
  reason: string;
  docs: { name: string; size: number }[];
}

/** One step of a chain request (Flow 13). */
export interface ChainStepDto {
  kind: StepKind;
  label: string;
  /** Who may decide: names of the people (reporting head) or the role name. */
  names: string[];
  state: ChainState;
  byName: string | null;
  at: number | null;
  note: string | null;
  current: boolean;
}

export interface RequestDetailDto extends RequestRowDto {
  detail: string;
  /** Flow 13: the chain of a leave request, in order. */
  chain: ChainStepDto[] | null;
  attachments: { name: string; size: number }[];
  history: RequestHistoryDto[];
  structure: StructureSummaryDto | null;
  concession: ConcessionSummaryDto | null;
  /** Extra lines for requests that have no summary of their own (a rule change, an opening dues reversal). */
  lines: { label: string; text: string }[];
  /** Flow 13: the leave application behind a leave request, so the panel can open it. */
  leaveId: string | null;
  /** The approver's question while the request is Info requested. */
  question: string | null;
  /** Set when the record changed and the approval cannot be applied. */
  cannotApply: string | null;
  /** First step of a fee structure: the button reads "Send to Trustee". */
  step: 'review' | 'approve' | null;
  recordHref: string | null;
  recordLabel: string | null;
}

export interface DecideBody {
  note?: string;
  challengeId?: string;
  otp?: string;
  /** Reply only: up to 5 files of 5 MB (PDF, JPG, PNG). */
  attachments?: { name: string; size: number }[];
  /** Flow 15c-1: approving a `result_publish` request may choose a time (school time, in the future: 400 `TIME_IN_PAST`); omitted publishes now. Ignored for every other action. */
  publishAt?: { date: string; time: string };
}

export type RequestActionKind = 'approve' | 'reject' | 'ask-info' | 'reply' | 'withdraw';
export type ApprovalOtpDto = OtpChallengeDto;

export interface MatrixRowDto {
  action: string;
  label: string;
  /** Flow 11 raises it now (otherwise "Used when fee collection is live"). */
  live: boolean;
  fixedRoute: boolean;
  bands: Band[];
  /** Paise; 0 means always. Days rows never need a code. */
  otpAbove: number;
  unit: ApprovalUnit;
}

export interface MatrixDto {
  rows: MatrixRowDto[];
  can: { edit: boolean };
  /** "Only an Owner can change approval rules." when not. */
  reason: string | null;
  trusteeApprovers: string[];
}
export interface MatrixInput {
  rows: { action: string; bands: Band[]; otpAbove: number }[];
}

export interface DelegationDto {
  scope: 'trustee' | 'principal';
  candidates: { personId: string; name: string; label: string }[];
  current: { toId: string; toName: string; until: string; enabled: boolean; active: boolean } | null;
  canSet: boolean;
  reason: string | null;
}
export interface DelegationInput {
  scope: 'trustee' | 'principal';
  toId: string;
  until: string;
  enabled: boolean;
}

/** Counts for the menu badge and the Home cards. */
export interface ApprovalSummaryDto {
  forYou: number;
  /**
   * Top three waiting for this person. `kind` (the request action, or the linked screen's kind), `kindLabel` and `at`
   * (when it was raised) let the Home card show an icon and "2 hours ago"; optional so older callers keep working.
   */
  items: { id: string; no: string; title: string; stateLabel: string; kind?: string; kindLabel?: string; at?: number }[];
}

export { type FeeCategory };
