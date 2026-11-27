import type { PlanServiceDto } from './services';
import type {
  ConcessionStatus,
  ConcessionType,
  FeeCategory,
  FundSource,
  HandType,
  HeadBilling,
  HeadType,
  InstalmentPlan,
  StructureStatus,
} from '@/domain/fees';
import type { ApproverRole } from '@/domain/approvals';
import type { ClassKey } from '@/domain/school';

/**
 * Flow 11 fees contract (heads, accounts, structures, opening dues, concessions, student fee plan). Money is in paise.
 * Brief: docs/flows/11-fee-structure-concessions-approvals/0-requirements.md section 14.
 */

/* ---------- accounts and heads ---------- */

export interface FeeAccountDto {
  id: string;
  holder: string;
  shortName: string;
  bank: string;
  /** Full number for an Owner, otherwise the last 4 with X before. */
  accountNo: string;
  ifsc: string;
  pan: string;
  /** Empty for the main account (it uses each school's prefix). */
  prefix: string;
  main: boolean;
  lastNo: number;
  active: boolean;
  /** Receipts already use the series: the prefix is fixed. */
  used: boolean;
}

export interface FeeHeadDto {
  id: string;
  code: string;
  name: string;
  type: HeadType;
  billing: HeadBilling;
  accountId: string;
  accountName: string;
  refundable: boolean;
  active: boolean;
  system: boolean;
  /** Structures that use the head: the type is fixed once it is above 0. */
  usedIn: number;
}

export interface FeeHeadsDto {
  heads: FeeHeadDto[];
  accounts: FeeAccountDto[];
  can: { editHeads: boolean; editAccounts: boolean };
  /** "Needs fee setup permission." when the person cannot edit heads. */
  reason: string | null;
}

export interface FeeHeadInput {
  name: string;
  code?: string;
  type: Exclude<HeadType, 'System'>;
  billing: HeadBilling;
  accountId: string;
  refundable: boolean;
}

export interface FeeAccountInput {
  holder: string;
  shortName?: string;
  bank: string;
  accountNo: string;
  ifsc: string;
  pan: string;
  prefix?: string;
  active?: boolean;
}

/* ---------- structures ---------- */

export interface StructureYearDto {
  id: string;
  name: string;
  status: 'upcoming' | 'current' | 'closed';
}

export interface StructureEventDto {
  at: number;
  by: string;
  text: string;
}

export interface FrcLineDto {
  applies: boolean;
  /** Paise. */
  amount: number | null;
  order: string | null;
  state: 'within' | 'above' | 'none';
  over: number;
}

export interface InstalmentDto {
  no: number;
  label: string;
  months: number;
  due: string;
}

export interface StructureCardDto {
  id: string;
  name: string;
  yearId: string;
  yearName: string;
  classes: { id: string; label: string }[];
  status: StructureStatus;
  locked: boolean;
  version: number;
  plan: InstalmentPlan;
  instalments: InstalmentDto[];
  /** Paise. */
  compulsory: number;
  oneTime: number;
  oneTimeHeads: string[];
  frc: FrcLineDto;
  /** Students billed by an Approved structure. */
  billing: number | null;
  recent: StructureEventDto[];
  waitingFor: ApproverRole | null;
  can: { edit: boolean; submit: boolean; revise: boolean };
  /** Why Submit for review is off. */
  submitReason: string | null;
  returnNote: string | null;
}

export interface StructuresDto {
  schoolId: string;
  schoolName: string;
  years: StructureYearDto[];
  year: StructureYearDto | null;
  structures: StructureCardDto[];
  /** Classes of the year with no approved structure. */
  missing: string[];
  /** Offered while the year has none and an earlier one has. */
  copyFrom: { yearId: string; yearName: string } | null;
  can: { create: boolean; copy: boolean };
  readOnlyReason: string | null;
}

/** One row of the amounts table. Cells are paise per year; a category with no cell uses the base amount. */
export interface StructureAmountRowDto {
  headId: string;
  name: string;
  code: string;
  type: HeadType;
  billing: HeadBilling;
  base: number;
  boarder: number | null;
  staffWard: number | null;
  /** The split across instalments for the base amount, in paise. */
  split: number[];
}

export interface StructureVersionDto {
  id: string;
  version: number;
  status: StructureStatus;
  at: number;
}

export interface StructureDetailDto extends StructureCardDto {
  schoolId: string;
  schoolName: string;
  rows: StructureAmountRowDto[];
  categories: FeeCategory[];
  history: StructureEventDto[];
  versions: StructureVersionDto[];
  /** Approved: the classes billed. */
  billingClasses: string[];
  effectiveFrom: number | null;
  revisionReason: string | null;
  /** The open request for the step, with what the caller may do on it. */
  request: { id: string; no: string; role: ApproverRole; step: 'review' | 'approve'; canDecide: boolean; needsOtp: boolean; reason: string | null } | null;
  banner: string | null;
  preparedBy: string;
  createdAt: number;
}

export interface StructureAmountInput {
  headId: string;
  category: FeeCategory;
  /** Paise. */
  amount: number;
}

export interface StructureInput {
  yearId?: string;
  name: string;
  classIds: string[];
  plan: InstalmentPlan;
  /** yyyy-mm-dd, one per instalment. */
  dueDates: string[];
  amounts: StructureAmountInput[];
  frcApplies: boolean;
  frcAmount?: number;
  frcOrder?: string;
}

export interface StructureEditorDto {
  schoolId: string;
  schoolName: string;
  year: StructureYearDto;
  /** Active Compulsory and One-time heads. */
  heads: { id: string; name: string; code: string; type: HeadType; billing: HeadBilling }[];
  classes: { id: string; label: string; takenBy: string | null }[];
  /** The structure being edited, or null for a new one. */
  structure: StructureDetailDto | null;
  defaults: { plan: InstalmentPlan; instalments: InstalmentDto[] };
  yearStart: string;
  yearEnd: string;
}

export interface CopyStructuresInput {
  fromYearId: string;
  toYearId: string;
  percent: number;
}
export interface CopyStructuresResultDto {
  created: number;
  skippedClasses: string[];
}

export interface RevisionInput extends StructureInput {
  effectiveFrom: number;
  reason: string;
}
export interface RevisionEditorDto {
  approved: StructureDetailDto;
  /** Instalments not yet due, the only ones a revision can start from. */
  startable: number[];
  draft: StructureDetailDto | null;
}

export interface SubmitResultDto {
  requestId: string;
  requestNo: string;
  role: ApproverRole;
}

/* ---------- opening dues ---------- */

export interface OpeningRowDto {
  row: number;
  admissionNo: string;
  studentName: string | null;
  amount: string;
  belongsTo: string;
  /** Empty when the row is fine. */
  error: string | null;
  /** The student already has opening dues. */
  duplicate: boolean;
  canReplace: boolean;
}

export interface OpeningPreviewDto {
  valid: number;
  errors: number;
  duplicates: number;
  /** Paise of the valid rows (advances count as negative). */
  total: number;
  rows: OpeningRowDto[];
}

export interface OpeningBatchDto {
  id: string;
  fileName: string;
  importedAt: number;
  importedBy: string;
  rows: number;
  total: number;
  status: 'Imported' | 'Reversed';
  /** A reversal request is open. */
  reversalNo: string | null;
  paidRows: number;
}

export interface OpeningDuesDto {
  schoolId: string;
  yearName: string | null;
  batches: OpeningBatchDto[];
  can: { import: boolean };
  reason: string | null;
}

export interface OpeningUploadInput {
  fileName: string;
  headers: string[];
  rows: string[][];
  /** Replace rows of students who already have opening dues (only where nothing is paid). */
  replace?: boolean;
}

export interface OpeningResultDto {
  batchId: string;
  imported: number;
  skipped: number;
  replaced: number;
  total: number;
  fileName: string;
}

/* ---------- concessions ---------- */

export interface ConcessionRuleDto {
  id: string;
  type: ConcessionType;
  label: string;
  how: string;
  automatic: boolean;
  /** Percent for automatic rules; null for "by request". */
  percent: number | null;
  headIds: string[];
  headNames: string[];
  enabled: boolean;
  students: number;
  /** Paise given this year. */
  value: number;
  /** A change waits for another Trustee. */
  pending: { requestId: string; no: string } | null;
}

export interface ConcessionRowDto {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  classKey: ClassKey | null;
  type: HandType;
  /** "20%" or "Rs 12,000". */
  valueLabel: string;
  value: number;
  source: FundSource;
  reason: string;
  raisedBy: string;
  status: ConcessionStatus;
  requestId: string;
  requestNo: string;
  canEnd: boolean;
  /** Staff ward whose staff member has left. */
  staffLeft: boolean;
}

export interface ConcessionsDto {
  schoolId: string;
  schoolName: string;
  rules: ConcessionRuleDto[];
  granted: ConcessionRowDto[];
  staffLeft: number;
  classes: { key: ClassKey; label: string }[];
  can: { editRules: boolean; grant: boolean; end: boolean };
  ruleReason: string | null;
  /** Fund names a concession can draw from. */
  sources: FundSource[];
}

export interface RuleChangeInput {
  enabled?: boolean;
  percent?: number;
  headIds?: string[];
}

export interface ConcessionInput {
  studentId: string;
  type: HandType;
  mode: 'percent' | 'fixed';
  /** Percent 1 to 100. */
  percent?: number;
  /** Paise. */
  amount?: number;
  headIds: string[];
  source: FundSource;
  scheme?: string;
  reference?: string;
  reason: string;
  docs: { name: string; size: number }[];
}

export interface ConcessionQuoteDto {
  /** Paise for the rest of the year. */
  value: number;
  role: ApproverRole;
  needsOtp: boolean;
}

export interface ConcessionStudentDto {
  id: string;
  name: string;
  admissionNo: string;
  className: string;
  /** Why the student cannot be picked. */
  disabled: string | null;
  staffWard: boolean;
}

export interface ConcessionFormDto {
  /** Rules that are On and need approval. */
  types: HandType[];
  heads: { id: string; name: string }[];
  defaultHeadIds: string[];
  sources: FundSource[];
}

export interface ConcessionSentDto {
  requestId: string;
  requestNo: string;
  role: ApproverRole;
}

export interface EndConcessionInput {
  fromInstalment: number;
  reason: string;
}

export interface EndConcessionFormDto {
  studentName: string;
  type: HandType;
  value: number;
  remaining: number;
  instalments: { no: number; label: string }[];
}

/* ---------- student fee plan and category ---------- */

export interface PlanItemDto {
  id: string;
  headName: string;
  headCode: string;
  amount: number;
  concession: number;
  /** "Sibling concession 10%", "RTE 12(1)(c) 100%", "Hardship support Rs 6,000". */
  concessionLabels: string[];
  paid: number;
  balance: number;
  due: string;
}

export interface PlanInstalmentDto {
  no: number;
  label: string;
  due: string;
  items: PlanItemDto[];
  amount: number;
  concession: number;
  paid: number;
  balance: number;
}

export interface PlanChipDto {
  id: string;
  label: string;
  status: ConcessionStatus;
  requestNo: string;
}

/** A request about this child's money that waits for a decision (an ad-hoc charge, a refund). */
export interface PlanPendingDto {
  id: string;
  kind: 'charge' | 'refund' | 'waiver';
  label: string;
  requestNo: string;
}

/** A late fine charged to this child (Flow 12b). */
export interface PlanFineDto {
  id: string;
  /** "Instalment 2". */
  period: string;
  due: string;
  amount: number;
  /** Waived part. */
  concession: number;
  paid: number;
  balance: number;
  /** Number of an open waiver request, when one waits. */
  waiverRequestNo: string | null;
}

export interface StudentFeePlanDto {
  studentId: string;
  studentName: string;
  className: string;
  years: StructureYearDto[];
  year: StructureYearDto | null;
  structure: { id: string; name: string; version: number } | null;
  category: FeeCategory;
  joinedThisYear: boolean;
  totals: { amount: number; concession: number; paid: number; balance: number };
  previous: PlanItemDto[];
  /** Ad-hoc charges (a duplicate ID card, a cheque bounce charge), already approved. */
  charges: PlanItemDto[];
  /** Late fines (Flow 12b), already counted in the totals. */
  fines: PlanFineDto[];
  pending: PlanPendingDto[];
  instalments: PlanInstalmentDto[];
  credit: number;
  chips: PlanChipDto[];
  /** Optional services of the year (Active and Stopped), with what each has billed. */
  services: PlanServiceDto[];
  warning: string | null;
  can: { grant: boolean; editCategory: boolean; enrolService: boolean; collect: boolean; charge: boolean; refund: boolean; waive: boolean };
  /** Why those buttons are off (closed year, no structure). */
  reason: string | null;
  readOnly: boolean;
}

export interface FeeCategoryDto {
  studentId: string;
  staffWard: boolean;
  staffId: string | null;
  staffName: string | null;
  /** Read only: from the Hostel service in 11b, "Day scholar" until then. */
  dayScholar: string;
  newOrExisting: 'New this year' | 'Existing';
  managementQuota: boolean;
  staff: { id: string; name: string }[];
  can: { edit: boolean };
}

export interface FeeCategoryInput {
  staffWard: boolean;
  staffId?: string;
}

/* ---------- Home ---------- */

export interface FeeHomeDto {
  structures: { approved: number; waiting: number; draft: number; returned: number; missingClasses: number } | null;
  myRequests: { open: number; infoRequested: number } | null;
  concessions: { pending: number } | null;
}
