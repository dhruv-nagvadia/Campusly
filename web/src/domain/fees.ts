/**
 * Flow 11 fee rules: heads, structures, instalments, billing, concessions, opening dues.
 * Pure functions used by the screens and by the mock server (docs/rules/2-api-and-mock.md).
 * Brief: docs/flows/11-fee-structure-concessions-approvals/0-requirements.md sections 3 and 4.
 *
 * Money is stored in paise (1 rupee = 100 paise); screens show whole rupees.
 */

import { CLASS_KEYS, type ClassKey } from './school';

/* ---------- money ---------- */

export const PAISE = 100;
export const toPaise = (rupees: number): number => Math.round(rupees * PAISE);
export const toRupees = (paise: number): number => paise / PAISE;
/** "Rs 12,000" with Indian grouping, for sentences (a request title, a concession label). Whole rupees. */
export const rupeeText = (paise: number): string => `Rs ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(toRupees(paise))}`;
/** Largest single amount a form accepts: Rs 99,99,999. */
export const MAX_RUPEES = 9_999_999;
export const MAX_PAISE = MAX_RUPEES * PAISE;
const TEN_RUPEES = 10 * PAISE;
const HUNDRED_RUPEES = 100 * PAISE;

/** Round down to a multiple of `step`. */
const floorTo = (value: number, step: number): number => Math.floor(value / step) * step;

/* ---------- receiving accounts ---------- */

export const IFSC_ERROR = 'IFSC is 11 characters: 4 letters, 0, then 6 letters or digits';
export const ifscOk = (v: string): boolean => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v.trim().toUpperCase());
export const PAN_ERROR = 'PAN is 10 characters like ABCDE1234F';
export const panOk = (v: string): boolean => /^[A-Z]{5}\d{4}[A-Z]$/.test(v.trim().toUpperCase());
export const PREFIX_MAX = 12;
export const PREFIX_ERROR = 'Use capital letters, digits or / and - (up to 12 characters)';
export const prefixOk = (v: string): boolean => /^[A-Z0-9/-]{1,12}$/.test(v.trim().toUpperCase());
export const ACCOUNT_NO_ERROR = 'Account number is 9 to 18 digits';
export const accountNoOk = (v: string): boolean => /^\d{9,18}$/.test(v.trim());
export const maskAccountNo = (v: string): string => (v.length <= 4 ? v : `${'X'.repeat(Math.max(4, v.length - 4))}${v.slice(-4)}`);

/* ---------- fee heads ---------- */

export const HEAD_TYPES = ['Compulsory', 'One-time', 'Optional service', 'Ad-hoc', 'System'] as const;
export type HeadType = (typeof HEAD_TYPES)[number];
/** Types a person can pick; System heads are made with the Trust. */
export const PICKABLE_HEAD_TYPES = ['Compulsory', 'One-time', 'Optional service', 'Ad-hoc'] as const;

export const HEAD_BILLINGS = ['Per instalment', 'Annual', 'One-time', 'Monthly (service)', 'As charged'] as const;
export type HeadBilling = (typeof HEAD_BILLINGS)[number];

/** The billing a head type usually has; offered as the default in the form. */
export const DEFAULT_BILLING: Record<HeadType, HeadBilling> = {
  Compulsory: 'Per instalment',
  'One-time': 'One-time',
  'Optional service': 'Monthly (service)',
  'Ad-hoc': 'As charged',
  System: 'As charged',
};

/** Billings that make sense for each type (the form only lists these). */
export const BILLINGS_FOR_TYPE: Record<HeadType, readonly HeadBilling[]> = {
  Compulsory: ['Per instalment', 'Annual'],
  'One-time': ['One-time'],
  'Optional service': ['Monthly (service)', 'One-time'],
  'Ad-hoc': ['As charged'],
  System: ['As charged'],
};

export const HEAD_NAME_MAX = 60;
export const HEAD_NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} .&'()/-]*$/u;
export const HEAD_CODE_ERROR = 'Use exactly 3 capital letters';
export const headCodeOk = (v: string): boolean => /^[A-Z]{3}$/.test(v);
/** First three letters of the name, capitalised, as the suggested code. */
export function suggestHeadCode(name: string): string {
  const letters = name.toUpperCase().replace(/[^A-Z]/g, '');
  return letters.slice(0, 3).padEnd(3, 'X');
}

/** The heads every Trust gets and nobody edits or deletes. */
export const SYSTEM_HEADS = [
  { code: 'LFN', name: 'Late fine' },
  { code: 'CHQ', name: 'Cheque bounce charge' },
  { code: 'OPB', name: 'Opening balance (previous year)' },
] as const;
export const OPENING_HEAD_CODE = 'OPB';

/** Whether a head with this type counts towards the FRC limit (BR-17-05). */
export const countsForFrc = (type: HeadType): boolean => type === 'Compulsory';
/** Heads that a structure may carry. */
export const inStructure = (type: HeadType): boolean => type === 'Compulsory' || type === 'One-time';

/* ---------- categories ---------- */

export const FEE_CATEGORIES = ['base', 'boarder', 'staff_ward'] as const;
export type FeeCategory = (typeof FEE_CATEGORIES)[number];
export const CATEGORY_LABELS: Record<FeeCategory, string> = { base: 'Base', boarder: 'Boarder', staff_ward: 'Staff ward' };

/** Working rule (a): one category row, Boarder first, then Staff ward, else base. */
export function pickCategory(student: { boarder?: boolean; staffWard?: boolean }): FeeCategory {
  if (student.boarder) return 'boarder';
  if (student.staffWard) return 'staff_ward';
  return 'base';
}

/**
 * The amount a student pays for one head given the category rows of a structure.
 * A missing category row falls back to the base amount.
 */
export function amountFor(rows: readonly { category: FeeCategory; amount: number }[], category: FeeCategory): number | undefined {
  return rows.find((r) => r.category === category)?.amount ?? rows.find((r) => r.category === 'base')?.amount;
}

/* ---------- structures ---------- */

export const INSTALMENT_PLANS = ['Monthly', 'Quarterly', 'Half-yearly', 'Annual'] as const;
export type InstalmentPlan = (typeof INSTALMENT_PLANS)[number];
export const PLAN_COUNT: Record<InstalmentPlan, number> = { Monthly: 12, Quarterly: 4, 'Half-yearly': 2, Annual: 1 };
export const PLAN_MONTHS: Record<InstalmentPlan, number> = { Monthly: 1, Quarterly: 3, 'Half-yearly': 6, Annual: 12 };
export const PLAN_LABELS: Record<InstalmentPlan, string> = {
  Monthly: 'Monthly (12)',
  Quarterly: 'Quarterly (4)',
  'Half-yearly': 'Half-yearly (2)',
  Annual: 'Annual (1)',
};

export const STRUCTURE_STATUSES = ['Draft', 'Principal review', 'Trustee approval', 'Approved', 'Returned', 'Superseded'] as const;
export type StructureStatus = (typeof STRUCTURE_STATUSES)[number];
/** Statuses where the Accountant can still edit amounts. */
export const EDITABLE_STATUSES: readonly StructureStatus[] = ['Draft', 'Returned'];
export const isEditable = (s: StructureStatus): boolean => EDITABLE_STATUSES.includes(s);
export const isLocked = (s: StructureStatus): boolean => s === 'Approved' || s === 'Superseded';
export const isOpenForApproval = (s: StructureStatus): boolean => s === 'Principal review' || s === 'Trustee approval';

export const STRUCTURE_NAME_MAX = 60;
export const COPY_PERCENT_MAX = 50;
export const COPY_PERCENT_DEFAULT = 8;

export interface InstalmentDraft {
  no: number;
  label: string;
  /** First day of the first month covered, yyyy-mm-dd. */
  from: string;
  /** Number of months covered. */
  months: number;
  /** yyyy-mm-dd */
  due: string;
}

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const pad2 = (n: number): string => String(n).padStart(2, '0');
const ymd = (y: number, m0: number, d: number): string => {
  const date = new Date(Date.UTC(y, m0, d));
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
};

export const DEFAULT_DUE_DAY = 10;

/**
 * The instalments of a structure for a year: the plan splits the 12 months from the year start
 * into equal periods. The due date is the 10th of the first month of each period.
 */
export function generateInstalments(plan: InstalmentPlan, yearStart: string, dueDay: number = DEFAULT_DUE_DAY): InstalmentDraft[] {
  const [yy, mm] = yearStart.split('-').map(Number);
  const startY = yy ?? 2026;
  const startM0 = (mm ?? 4) - 1;
  const step = PLAN_MONTHS[plan];
  const out: InstalmentDraft[] = [];
  for (let i = 0; i < PLAN_COUNT[plan]; i++) {
    const m0 = startM0 + i * step;
    const y = startY + Math.floor(m0 / 12);
    const month0 = m0 % 12;
    const label =
      plan === 'Monthly'
        ? `${MONTH_ABBR[month0]} ${y}`
        : plan === 'Quarterly'
          ? `Q${i + 1}`
          : plan === 'Half-yearly'
            ? `Term ${i + 1}`
            : 'Annual';
    out.push({ no: i + 1, label, from: ymd(y, month0, 1), months: step, due: ymd(y, month0, Math.min(dueDay, 28)) });
  }
  return out;
}

/** Split a head's yearly total across the instalments: even shares rounded down to Rs 10, remainder in the last. */
export function splitAcross(totalPaise: number, parts: number): number[] {
  if (parts <= 1) return [totalPaise];
  const share = floorTo(Math.floor(totalPaise / parts), TEN_RUPEES);
  const out = Array.from({ length: parts }, () => share);
  out[parts - 1] = totalPaise - share * (parts - 1);
  return out;
}

export interface HeadAmountFacts {
  headId: string;
  type: HeadType;
  billing: HeadBilling;
  /** Yearly amount in paise for the student's category. */
  amount: number;
}

export interface PlannedItem {
  headId: string;
  /** 1-based instalment number. */
  instalment: number;
  amount: number;
}

/**
 * The fee items one student gets from an approved structure (brief section 3):
 * per-instalment heads are split, annual heads fall in the first instalment, one-time heads
 * bill only a student who joined in the structure's year (BR-17-07), also in the first instalment.
 */
export function planItems(heads: readonly HeadAmountFacts[], instalmentCount: number, joinedThisYear: boolean): PlannedItem[] {
  const out: PlannedItem[] = [];
  for (const h of heads) {
    if (h.amount <= 0) continue;
    if (h.billing === 'Per instalment') {
      splitAcross(h.amount, instalmentCount).forEach((amount, i) => {
        if (amount > 0) out.push({ headId: h.headId, instalment: i + 1, amount });
      });
    } else if (h.billing === 'One-time') {
      if (joinedThisYear) out.push({ headId: h.headId, instalment: 1, amount: h.amount });
    } else {
      out.push({ headId: h.headId, instalment: 1, amount: h.amount });
    }
  }
  return out;
}

/** Whether a student who joined on `joinedOn` is "new this year" for a year starting on `yearStart`. */
export const joinedInYear = (joinedOn: string, yearStart: string, yearEnd: string): boolean => joinedOn >= yearStart && joinedOn <= yearEnd;

/* ---------- FRC (Q1: block, with a switch) ---------- */

export const FRC_ORDER_MAX = 60;
export interface FrcCheck {
  ok: boolean;
  /** Paise over the limit (0 when ok or when FRC does not apply). */
  over: number;
}
/** The compulsory total of a structure is the base amounts of the heads that count (BR-17-05). */
export function frcCheck(applies: boolean, compulsoryTotal: number, frcLimit: number | undefined): FrcCheck {
  if (!applies || frcLimit === undefined) return { ok: true, over: 0 };
  return compulsoryTotal > frcLimit ? { ok: false, over: compulsoryTotal - frcLimit } : { ok: true, over: 0 };
}
export const frcBlockMessage = (overPaise: number): string =>
  `Compulsory fees are above the FRC-approved fee by ₹ ${new Intl.NumberFormat('en-IN').format(toRupees(overPaise))}.`;

/* ---------- copy last year ---------- */

/** An old compulsory amount with the increase added, rounded to Rs 100. One-time heads are copied unchanged. */
export function increased(amount: number, percent: number): number {
  return Math.round((amount * (1 + percent / 100)) / HUNDRED_RUPEES) * HUNDRED_RUPEES;
}

/* ---------- revision and credit ---------- */

/**
 * Re-billing a revised structure touches unpaid money only. If the student has paid more than the new
 * figure for an instalment, the surplus becomes credit; otherwise the balance is the new figure less paid.
 */
export function rebill(newAmount: number, paid: number): { balance: number; credit: number } {
  if (paid > newAmount) return { balance: 0, credit: paid - newAmount };
  return { balance: newAmount - paid, credit: 0 };
}

/* ---------- concessions ---------- */

export const CONCESSION_TYPES = ['Sibling', 'Staff ward', 'RTE 12(1)(c)', 'Merit', 'Hardship'] as const;
export type ConcessionType = (typeof CONCESSION_TYPES)[number];
export const AUTOMATIC_TYPES: readonly ConcessionType[] = ['Sibling', 'RTE 12(1)(c)'];
export const HAND_TYPES = ['Staff ward', 'Merit', 'Hardship'] as const;
export type HandType = (typeof HAND_TYPES)[number];
export const isAutomatic = (t: ConcessionType): boolean => AUTOMATIC_TYPES.includes(t);

export const FUND_SOURCES = ['Trust scholarship fund', 'Welfare fund', 'Alumni fund', 'Government scholarship', 'Waived (no fund)'] as const;
export type FundSource = (typeof FUND_SOURCES)[number];
export const needsScheme = (s: FundSource): boolean => s === 'Government scholarship';

export const CONCESSION_STATUSES = ['Pending', 'Approved', 'Rejected', 'Ended'] as const;
export type ConcessionStatus = (typeof CONCESSION_STATUSES)[number];

export const REASON_MIN = 10;
export const REASON_MAX = 500;
export const REASON_ERROR = `Write at least ${REASON_MIN} characters.`;
export const CONCESSION_DOC_MAX_BYTES = 5 * 1024 * 1024;
export const CONCESSION_DOC_EXT = ['pdf', 'jpg', 'jpeg', 'png'] as const;
export const CONCESSION_DOC_MAX_FILES = 5;
export const CONCESSION_DOC_ERROR = 'PDF, JPG or PNG, up to 5 MB';
export function checkConcessionDoc(name: string, size: number): string | null {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (!(CONCESSION_DOC_EXT as readonly string[]).includes(ext) || size > CONCESSION_DOC_MAX_BYTES) return CONCESSION_DOC_ERROR;
  return null;
}

export interface RuleFacts {
  type: ConcessionType;
  percent: number;
  /** Fee head ids the rule applies to. */
  headIds: readonly string[];
  enabled: boolean;
}

export interface ChildFacts {
  studentId: string;
  /** Position in CLASS_KEYS (higher is older). */
  classKey: ClassKey;
  admissionNo: string;
  schoolId: string;
}

/**
 * Sibling concession: every child except the eldest in the same school (BR-18-05). The eldest is the one in
 * the highest class; twins in one class are told apart by the earlier admission number.
 * Returns the ids of the children who get the concession.
 */
export function siblingBeneficiaries(children: readonly ChildFacts[]): Set<string> {
  const bySchool = new Map<string, ChildFacts[]>();
  for (const c of children) bySchool.set(c.schoolId, [...(bySchool.get(c.schoolId) ?? []), c]);
  const out = new Set<string>();
  for (const group of bySchool.values()) {
    if (group.length < 2) continue;
    const ordered = [...group].sort((a, b) => {
      const diff = CLASS_KEYS.indexOf(b.classKey) - CLASS_KEYS.indexOf(a.classKey);
      return diff !== 0 ? diff : a.admissionNo.localeCompare(b.admissionNo, undefined, { numeric: true });
    });
    for (const c of ordered.slice(1)) out.add(c.studentId);
  }
  return out;
}

export interface ConcessionLine {
  type: ConcessionType;
  /** Paise taken off this item. */
  amount: number;
  /** Id of the hand-granted concession, when it is one. */
  concessionId?: string;
}

export interface HandGrant {
  concessionId: string;
  type: HandType;
  /** Exactly one of percent or fixed (paise) is set. */
  percent?: number;
  fixed?: number;
  headIds: readonly string[];
  /** An ended concession still counts for instalments up to this one. */
  lastInstalment?: number;
}

export interface ItemFacts {
  key: string;
  headId: string;
  amount: number;
  /** 1-based instalment. */
  instalment?: number;
}

/**
 * Spread a fixed amount over target items in proportion to their amounts; the last item takes the rounding
 * remainder. Never gives an item more than it costs.
 */
export function spreadFixed(amounts: readonly number[], fixed: number): number[] {
  const total = amounts.reduce((s, a) => s + a, 0);
  if (total <= 0 || fixed <= 0) return amounts.map(() => 0);
  const target = Math.min(fixed, total);
  const out = amounts.map((a) => Math.floor((a / total) * target));
  const given = out.reduce((s, a) => s + a, 0);
  let rest = target - given;
  for (let i = out.length - 1; i >= 0 && rest > 0; i--) {
    const room = (amounts[i] ?? 0) - (out[i] ?? 0);
    const add = Math.min(room, rest);
    out[i] = (out[i] ?? 0) + add;
    rest -= add;
  }
  return out;
}

/**
 * Concessions for a student's unpaid items, in the order of working rule (b): RTE first (and then nothing
 * else), then sibling, then approved hand-granted ones, always capped at the item amount (BR-18-08).
 * Returns the lines per item key.
 */
export function concessionsFor(
  items: readonly ItemFacts[],
  facts: { rte: boolean; siblingBeneficiary: boolean; rules: readonly RuleFacts[]; grants: readonly HandGrant[] },
): Map<string, ConcessionLine[]> {
  const out = new Map<string, ConcessionLine[]>();
  const left = new Map(items.map((i) => [i.key, i.amount]));
  const add = (key: string, line: ConcessionLine): void => {
    const room = left.get(key) ?? 0;
    const amount = Math.min(line.amount, room);
    if (amount <= 0) return;
    left.set(key, room - amount);
    out.set(key, [...(out.get(key) ?? []), { ...line, amount }]);
  };
  const rule = (type: ConcessionType): RuleFacts | undefined => facts.rules.find((r) => r.type === type && r.enabled);

  const rte = facts.rte ? rule('RTE 12(1)(c)') : undefined;
  if (rte) {
    for (const it of items) if (rte.headIds.includes(it.headId)) add(it.key, { type: 'RTE 12(1)(c)', amount: Math.floor((it.amount * rte.percent) / 100) });
    return out;
  }
  const sib = facts.siblingBeneficiary ? rule('Sibling') : undefined;
  if (sib) {
    for (const it of items) if (sib.headIds.includes(it.headId)) add(it.key, { type: 'Sibling', amount: Math.floor((it.amount * sib.percent) / 100) });
  }
  for (const g of facts.grants) {
    const targets = items.filter((i) => g.headIds.includes(i.headId) && (g.lastInstalment === undefined || (i.instalment ?? 1) <= g.lastInstalment));
    if (g.percent !== undefined) {
      for (const it of targets) add(it.key, { type: g.type, concessionId: g.concessionId, amount: Math.floor((it.amount * g.percent) / 100) });
    } else if (g.fixed !== undefined) {
      const shares = spreadFixed(
        targets.map((t) => left.get(t.key) ?? 0),
        g.fixed,
      );
      targets.forEach((t, i) => add(t.key, { type: g.type, concessionId: g.concessionId, amount: shares[i] ?? 0 }));
    }
  }
  return out;
}

/** Rupee value of a percent concession for the rest of the year, which is what the request amount means. */
export function percentValue(percent: number, targetTotalUnpaid: number): number {
  return Math.floor((targetTotalUnpaid * percent) / 100);
}

/* ---------- opening dues ---------- */

export const OPENING_ROWS_MAX = 5000;
export const OPENING_EXT = ['xlsx', 'csv'] as const;
export const OPENING_FILE_ERROR = 'Upload an .xlsx or .csv file';
export const OPENING_FILE_MAX_BYTES = 5 * 1024 * 1024;

export interface OpeningRowInput {
  admissionNo: string;
  /** Rupees as typed; negative = opening advance. */
  amount: string;
  /** The year the dues belong to, e.g. "2025-26". */
  belongsTo: string;
  remarks?: string;
}

export type OpeningRowError = 'Student not found' | 'Amount must be a number and not zero' | 'Amount is too large' | 'Year is required' | 'Remarks are too long' | 'Duplicate row';
export const OPENING_REMARKS_MAX = 120;

export function checkOpeningRow(row: OpeningRowInput, knownAdmissionNos: ReadonlySet<string>): OpeningRowError | null {
  if (!knownAdmissionNos.has(row.admissionNo.trim())) return 'Student not found';
  const text = row.amount.trim().replace(/,/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(text) || Number(text) === 0) return 'Amount must be a number and not zero';
  if (Math.abs(Number(text)) > MAX_RUPEES) return 'Amount is too large';
  if (!row.belongsTo.trim()) return 'Year is required';
  if ((row.remarks ?? '').length > OPENING_REMARKS_MAX) return 'Remarks are too long';
  return null;
}

/** A student with fee items already paid cannot have an opening-dues row replaced. */
export const canReplaceOpening = (paidPaise: number): boolean => paidPaise === 0;
