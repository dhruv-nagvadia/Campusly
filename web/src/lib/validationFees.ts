import { z } from 'zod';
import { NOTE_ERROR, NOTE_MAX, NOTE_MIN, WHOLE_RUPEES_ERROR } from '@/domain/approvals';
import {
  ACCOUNT_NO_ERROR,
  accountNoOk,
  BILLINGS_FOR_TYPE,
  COPY_PERCENT_MAX,
  FUND_SOURCES,
  HAND_TYPES,
  HEAD_NAME_MAX,
  HEAD_NAME_RE,
  IFSC_ERROR,
  ifscOk,
  INSTALMENT_PLANS,
  MAX_PAISE,
  needsScheme,
  PAN_ERROR,
  panOk,
  PICKABLE_HEAD_TYPES,
  PREFIX_ERROR,
  prefixOk,
  REASON_ERROR,
  REASON_MAX,
  REASON_MIN,
  STRUCTURE_NAME_MAX,
  HEAD_CODE_ERROR,
  headCodeOk,
  type FeeCategory,
  type HeadBilling,
  type HeadType,
  type InstalmentPlan,
} from '@/domain/fees';
import { SERVICE_STOP_REASON_MIN } from '@/domain/services';
import { REQUIRED } from './validationStudents';

/**
 * Flow 11 rules for forms and for the mock server (the same schemas, as for the earlier flows).
 * Brief: docs/flows/11-fee-structure-concessions-approvals/0-requirements.md sections 3 and 4.
 */

const text = (max: number, label = 'Use') => z.string({ error: REQUIRED }).trim().max(max, `${label} ${max} characters or fewer`);
const required = (max: number) => text(max).min(1, REQUIRED);
const note = z
  .string({ error: 'Please write a note' })
  .trim()
  .min(1, 'Please write a note')
  .refine((v) => v.length >= NOTE_MIN, NOTE_ERROR)
  .refine((v) => v.length <= NOTE_MAX, `Use ${NOTE_MAX} characters or fewer`);

/* ---------- accounts and heads ---------- */

export const feeAccountSchema = z.object({
  holder: required(100),
  shortName: text(20).optional(),
  bank: required(60),
  accountNo: z
    .string({ error: REQUIRED })
    .trim()
    .min(1, REQUIRED)
    .refine(accountNoOk, ACCOUNT_NO_ERROR),
  ifsc: z
    .string({ error: REQUIRED })
    .trim()
    .min(1, REQUIRED)
    .transform((v) => v.toUpperCase())
    .refine(ifscOk, IFSC_ERROR),
  pan: z
    .string({ error: REQUIRED })
    .trim()
    .min(1, REQUIRED)
    .transform((v) => v.toUpperCase())
    .refine(panOk, PAN_ERROR),
  prefix: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => v === '' || prefixOk(v), PREFIX_ERROR)
    .optional(),
  active: z.boolean().optional(),
});
export type FeeAccountFormInput = z.input<typeof feeAccountSchema>;

export const feeHeadSchema = z
  .object({
    name: required(HEAD_NAME_MAX).regex(HEAD_NAME_RE, "Use letters, numbers, spaces and . & ' ( ) / - only"),
    code: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => v === '' || headCodeOk(v), HEAD_CODE_ERROR)
      .optional(),
    type: z.enum(PICKABLE_HEAD_TYPES, { error: REQUIRED }),
    billing: z.string({ error: REQUIRED }),
    accountId: z.string({ error: 'Pick the account this fee is paid into.' }).min(1, 'Pick the account this fee is paid into.'),
    refundable: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (!(BILLINGS_FOR_TYPE[v.type as HeadType] as readonly string[]).includes(v.billing)) {
      ctx.addIssue({ code: 'custom', path: ['billing'], message: 'Pick how this head is billed' });
    }
  });
export type FeeHeadFormInput = z.input<typeof feeHeadSchema>;

/* ---------- structures ---------- */

export interface StructureFacts {
  name: string;
  classIds: string[];
  plan: InstalmentPlan;
  dueDates: string[];
  amounts: { headId: string; category: FeeCategory; amount: number }[];
  frcApplies: boolean;
  frcAmount?: number | undefined;
}

export const CLASS_REQUIRED = 'Pick at least one class';
export const FRC_REQUIRED = 'Enter the FRC-approved fee';
export const NO_COMPULSORY = 'Add an amount for at least one compulsory head';
export const DUE_ORDER_ERROR = 'Due date must be inside the year and later than the one before.';
export const AMOUNT_ERROR = 'Enter a whole number of rupees, up to 99,99,999';

/**
 * Problems of a structure as typed, keyed by form field. `headTypes` tells which heads are Compulsory. Used by the form and by
 * the server (which also checks classes against other structures).
 */
export function structureProblems(
  v: StructureFacts,
  headTypes: ReadonlyMap<string, HeadType>,
  year: { start: string; end: string },
): Record<string, string> {
  const out: Record<string, string> = {};
  const name = v.name.trim();
  if (!name) out.name = REQUIRED;
  else if (name.length > STRUCTURE_NAME_MAX) out.name = `Use ${STRUCTURE_NAME_MAX} characters or fewer`;
  if (v.classIds.length === 0) out.classIds = CLASS_REQUIRED;
  if (!(INSTALMENT_PLANS as readonly string[]).includes(v.plan)) out.plan = REQUIRED;
  for (const a of v.amounts) {
    if (!Number.isInteger(a.amount) || a.amount < 0 || a.amount > MAX_PAISE || a.amount % 100 !== 0) {
      out.amounts = AMOUNT_ERROR;
      break;
    }
  }
  if (!out.amounts && !v.amounts.some((a) => a.category === 'base' && a.amount > 0 && headTypes.get(a.headId) === 'Compulsory')) out.amounts = NO_COMPULSORY;
  let last = '';
  for (let i = 0; i < v.dueDates.length; i++) {
    const d = v.dueDates[i] ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < year.start || d > year.end || d <= last) {
      out[`dueDates.${i}`] = DUE_ORDER_ERROR;
      break;
    }
    last = d;
  }
  if (v.frcApplies && (v.frcAmount === undefined || v.frcAmount <= 0)) out.frcAmount = FRC_REQUIRED;
  return out;
}

export const structureSchema = z.object({
  yearId: z.string().optional(),
  name: z.string({ error: REQUIRED }),
  classIds: z.array(z.string()),
  plan: z.enum(INSTALMENT_PLANS, { error: REQUIRED }),
  dueDates: z.array(z.string()),
  amounts: z.array(z.object({ headId: z.string(), category: z.enum(['base', 'boarder', 'staff_ward']), amount: z.number() })),
  frcApplies: z.boolean(),
  frcAmount: z.number().optional(),
  frcOrder: text(60).optional(),
});

export const revisionSchema = structureSchema.extend({
  effectiveFrom: z.number({ error: REQUIRED }).int().min(1, REQUIRED),
  reason: z
    .string({ error: REQUIRED })
    .trim()
    .min(1, REQUIRED)
    .refine((v) => v.length >= REASON_MIN, REASON_ERROR)
    .refine((v) => v.length <= REASON_MAX, `Use ${REASON_MAX} characters or fewer`),
});

export const PERCENT_ERROR = 'Enter a percent from 0 to 50.';
export const copySchema = z.object({
  fromYearId: z.string({ error: REQUIRED }).min(1, REQUIRED),
  toYearId: z.string({ error: REQUIRED }).min(1, REQUIRED),
  percent: z
    .number({ error: PERCENT_ERROR })
    .min(0, PERCENT_ERROR)
    .max(COPY_PERCENT_MAX, PERCENT_ERROR),
});

/* ---------- approvals ---------- */

export const decideSchema = z.object({
  note: z.string().optional(),
  challengeId: z.string().optional(),
  otp: z.string().optional(),
  attachments: z.array(z.object({ name: z.string(), size: z.number() })).max(5, 'Attach up to 5 files').default([]),
});
export const noteSchema = z.object({ note });
export type NoteFormInput = z.input<typeof noteSchema>;

const bandSchema = z.object({
  upTo: z.number().int().nullable(),
  role: z.enum(['principal', 'trustee']),
  steps: z.array(z.enum(['reporting_head', 'principal', 'trustee'])).min(1).max(3).optional(),
});
export const matrixSchema = z.object({
  rows: z.array(z.object({ action: z.string(), bands: z.array(bandSchema), otpAbove: z.number().int() })),
});

export const PICK_TODAY_OR_LATER = 'Pick today or a later date.';
export const delegationSchema = z.object({
  scope: z.enum(['trustee', 'principal']),
  toId: z.string({ error: REQUIRED }).min(1, REQUIRED),
  until: z
    .string({ error: REQUIRED })
    .min(1, REQUIRED)
    .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v), 'Enter a real date'),
  enabled: z.boolean(),
});
export type DelegationFormInput = z.input<typeof delegationSchema>;

export { WHOLE_RUPEES_ERROR };

/* ---------- concessions ---------- */

export const PERCENT_OR_AMOUNT = 'Enter a percent or an amount';
export const concessionSchema = z
  .object({
    studentId: z.string({ error: REQUIRED }).min(1, REQUIRED),
    type: z.enum(HAND_TYPES, { error: REQUIRED }),
    mode: z.enum(['percent', 'fixed']),
    percent: z.number().optional(),
    amount: z.number().optional(),
    headIds: z.array(z.string()).min(1, 'Pick at least one fee head'),
    source: z.enum(FUND_SOURCES, { error: REQUIRED }),
    scheme: text(80).optional(),
    reference: text(60).optional(),
    reason: z
      .string({ error: REQUIRED })
      .trim()
      .min(1, REQUIRED)
      .refine((v) => v.length >= REASON_MIN, REASON_ERROR)
      .refine((v) => v.length <= REASON_MAX, `Use ${REASON_MAX} characters or fewer`),
    docs: z.array(z.object({ name: z.string(), size: z.number() })).max(5, 'Attach up to 5 files'),
  })
  .superRefine((v, ctx) => {
    if (v.mode === 'percent') {
      if (v.percent === undefined || !(v.percent > 0 && v.percent <= 100)) ctx.addIssue({ code: 'custom', path: ['percent'], message: PERCENT_OR_AMOUNT });
    } else if (v.amount === undefined || !(v.amount > 0) || v.amount % 100 !== 0) {
      ctx.addIssue({ code: 'custom', path: ['amount'], message: PERCENT_OR_AMOUNT });
    }
    if (needsScheme(v.source) && !(v.scheme ?? '').trim()) ctx.addIssue({ code: 'custom', path: ['scheme'], message: REQUIRED });
  });

export const endConcessionSchema = z.object({
  fromInstalment: z.number({ error: REQUIRED }).int().min(1, REQUIRED),
  reason: z
    .string({ error: REQUIRED })
    .trim()
    .min(1, REQUIRED)
    .refine((v) => v.length >= REASON_MIN, REASON_ERROR),
});

export const ruleChangeSchema = z.object({
  enabled: z.boolean().optional(),
  percent: z.number().min(0).max(100).optional(),
  headIds: z.array(z.string()).optional(),
});

export const feeCategorySchema = z.object({ staffWard: z.boolean(), staffId: z.string().optional() });
export const PICK_STAFF = 'Pick the staff member.';

/* ---------- opening dues ---------- */

export const openingUploadSchema = z.object({
  fileName: z.string({ error: REQUIRED }),
  headers: z.array(z.string()),
  rows: z.array(z.array(z.string().nullable())),
  replace: z.boolean().optional(),
});

export type { FeeCategory, HeadBilling };

/* ---------- optional services (flow 11b) ---------- */

const optionRow = z.object({
  id: z.string().optional(),
  label: z.string({ error: REQUIRED }),
  fee: z.number({ error: REQUIRED }),
});

export const serviceSchema = z.object({
  name: z.string({ error: REQUIRED }),
  description: z.string().optional(),
  departmentId: z.string({ error: REQUIRED }).min(1, REQUIRED),
  headId: z.string({ error: REQUIRED }).min(1, REQUIRED),
  boarding: z.boolean(),
  options: z.array(optionRow),
});
export type ServiceFormInput = z.input<typeof serviceSchema>;

export const enrolSchema = z.object({
  serviceId: z.string({ error: REQUIRED }).min(1, REQUIRED),
  studentId: z.string({ error: REQUIRED }).min(1, REQUIRED),
  optionId: z.string({ error: REQUIRED }).min(1, REQUIRED),
  from: z.string({ error: REQUIRED }).min(1, REQUIRED),
});

export const changeOptionSchema = z.object({ optionId: z.string({ error: REQUIRED }).min(1, REQUIRED), from: z.string({ error: REQUIRED }).min(1, REQUIRED) });

export const STOP_REASON_ERROR = 'Write at least 10 characters.';
export const stopServiceSchema = z.object({
  to: z.string({ error: REQUIRED }).min(1, REQUIRED),
  reason: z
    .string({ error: REQUIRED })
    .trim()
    .min(1, REQUIRED)
    .refine((v) => v.length >= SERVICE_STOP_REASON_MIN, STOP_REASON_ERROR)
    .refine((v) => v.length <= REASON_MAX, `Use ${REASON_MAX} characters or fewer`),
});

export const servicePreviewSchema = z.object({
  serviceId: z.string({ error: REQUIRED }).min(1, REQUIRED),
  optionId: z.string({ error: REQUIRED }).min(1, REQUIRED),
  studentId: z.string({ error: REQUIRED }).min(1, REQUIRED),
  from: z.string({ error: REQUIRED }).min(1, REQUIRED),
  to: z.string().optional(),
  enrolmentId: z.string().optional(),
});
