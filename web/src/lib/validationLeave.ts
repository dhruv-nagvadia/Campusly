import { z } from 'zod';
import {
  ADJUST_MAX,
  ADJUST_MIN,
  ADJUST_REASON_MAX,
  ADJUST_REASON_MIN,
  CREDIT_MODES,
  ENCASHMENT_MODES,
  GENDER_RESTRICTIONS,
  HALF_DAYS,
  IMPORT_MAX_ROWS,
  isHalfStep,
  LEAVE_KINDS,
  LEAVE_TYPE_STATUSES,
  OPENING_MAX,
  QUOTA_MAX,
  REASON_MAX,
  REASON_MIN,
  REMINDER_HOURS_MAX,
  REMINDER_HOURS_MIN,
  STAFF_CATEGORIES,
  TYPE_CODE_RE,
  TYPE_NAME_MAX,
  TYPE_NAME_MIN,
} from '@/domain/leave';
import { EMPLOYMENT_TYPES } from '@/domain/staff';
import { REQUIRED } from './validationStudents';

/**
 * Flow 13a rules for the mock server (and the screens that need them): the leave form, leave types, the policy, balance
 * adjustments and the opening-balance file. Brief: docs/flows/13-attendance-leave-proxy/0-requirements-staff-leave-proxy.md section 3.
 */

export const DATE_TEXT = 'Check the dates';
const date = z.string({ error: DATE_TEXT }).regex(/^\d{4}-\d{2}-\d{2}$/, DATE_TEXT);
const file = z.object({ name: z.string().min(1), size: z.number().int().min(0).max(5 * 1024 * 1024, 'Each file can be up to 5 MB.') });
export const LEAVE_FILE_RE = /\.(pdf|jpe?g|png)$/i;
export const LEAVE_FILES_MAX = 3;
const files = z
  .array(file)
  .max(LEAVE_FILES_MAX, `Attach up to ${LEAVE_FILES_MAX} files.`)
  .refine((all) => all.every((f) => LEAVE_FILE_RE.test(f.name)), 'Use PDF, JPG or PNG files.')
  .default([]);

export const reasonError = (v: string): string | undefined => {
  const n = v.trim().length;
  if (n < REASON_MIN) return 'Write a reason';
  if (n > REASON_MAX) return `Write at most ${REASON_MAX} characters.`;
  return undefined;
};

const mobile = z
  .string()
  .regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number.')
  .optional();

export const checkSchema = z.object({
  staffId: z.string().optional(),
  typeCode: z.string({ error: 'Choose a leave type' }).min(1, 'Choose a leave type'),
  from: date,
  to: date,
  half: z.enum(HALF_DAYS).default('none'),
  expectedDelivery: date.optional(),
  livingChildren: z.number().int().min(0).max(10).optional(),
  attachments: files,
  docLater: z.boolean().optional(),
  split: z.object({ balanceDays: z.number().min(0), withoutPayDays: z.number().min(0) }).optional(),
});

export const applySchema = checkSchema.extend({
  reason: z.string({ error: 'Write a reason' }).superRefine((v, ctx) => {
    const e = reasonError(v);
    if (e) ctx.addIssue({ code: 'custom', message: e });
  }),
  contact: mobile,
  onBehalfReason: z.string().optional(),
});

const cancelNote = z.string().optional();
export const cancelSchema = z.object({ reason: cancelNote, recall: z.boolean().optional() });
export const shortenSchema = z.object({ lastDay: date });
export const documentsSchema = z.object({ attachments: files.refine((a) => a.length > 0, 'Add the file.') });

export const typeSchema = z.object({
  code: z
    .string({ error: REQUIRED })
    .transform((v) => v.trim().toUpperCase())
    .refine((v) => TYPE_CODE_RE.test(v), 'Use 2 to 5 letters or digits.'),
  name: z
    .string({ error: REQUIRED })
    .transform((v) => v.trim())
    .refine((v) => v.length >= TYPE_NAME_MIN && v.length <= TYPE_NAME_MAX, `Use ${TYPE_NAME_MIN} to ${TYPE_NAME_MAX} characters.`),
  kind: z.enum(LEAVE_KINDS, { error: REQUIRED }),
  paid: z.boolean(),
  usesBalance: z.boolean(),
  halfDay: z.boolean(),
  maxAtOnce: z.number().int().min(1, 'Use 1 to 365 days.').max(365, 'Use 1 to 365 days.').nullable(),
  noticeDays: z.number().int().min(0, 'Use 0 to 60 days.').max(60, 'Use 0 to 60 days.'),
  backdateDays: z.number().int().min(0, 'Use 0 to 7 days.').max(7, 'Use 0 to 7 days.'),
  documentAfter: z.number().int().min(0).max(365, 'Use 0 to 365 days.').nullable(),
  sandwich: z.boolean(),
  gender: z.enum(GENDER_RESTRICTIONS),
  statutory: z.boolean(),
  status: z.enum(LEAVE_TYPE_STATUSES),
  sort: z.number().int().min(1, 'Use 1 to 20.').max(20, 'Use 1 to 20.'),
});

const quota = z
  .number({ error: 'Enter 0 to 365' })
  .min(0, 'Enter 0 to 365')
  .max(QUOTA_MAX, 'Enter 0 to 365')
  .refine(isHalfStep, 'Use steps of 0.5.');

export const policySchema = z.object({
  rows: z.array(
    z.object({
      typeCode: z.string().min(1),
      category: z.enum(STAFF_CATEGORIES),
      days: quota,
      credit: z.enum(CREDIT_MODES),
      proRata: z.boolean(),
      employment: z.array(z.enum(EMPLOYMENT_TYPES)).min(1, 'Tick at least one employment type.'),
      waitDays: z.number().int().min(0).max(365, 'Use 0 to 365 days.'),
      carryLimit: z.number().min(0).max(300, 'Use 0 to 300 days.'),
      encashment: z.enum(ENCASHMENT_MODES),
      encashDays: z.number().min(0).max(300, 'Use 0 to 300 days.'),
      effectiveFrom: date,
    }),
  ),
  settings: z.object({
    saturdayHalf: z.boolean(),
    sandwich: z.boolean(),
    applyToday: z.boolean(),
    sickAfterReturn: z.number().int().min(0).max(7, 'Use 0 to 7 days.'),
    reminderHours: z.number().int().min(REMINDER_HOURS_MIN, `Use ${REMINDER_HOURS_MIN} to ${REMINDER_HOURS_MAX} hours.`).max(REMINDER_HOURS_MAX, `Use ${REMINDER_HOURS_MIN} to ${REMINDER_HOURS_MAX} hours.`),
  }),
  confirmBelowUsed: z.boolean().optional(),
});

export const adjustReasonError = (v: string): string | undefined => {
  const n = v.trim().length;
  if (n < ADJUST_REASON_MIN) return `Write at least ${ADJUST_REASON_MIN} characters.`;
  if (n > ADJUST_REASON_MAX) return `Write at most ${ADJUST_REASON_MAX} characters.`;
  return undefined;
};

export const adjustSchema = z.object({
  staffId: z.string({ error: REQUIRED }).min(1, REQUIRED),
  typeCode: z.string({ error: 'Choose a leave type' }).min(1, 'Choose a leave type'),
  kind: z.enum(['Opening', 'Adjustment']),
  days: z.number({ error: 'Enter the days' }).refine(isHalfStep, 'Use steps of 0.5.'),
  reason: z.string({ error: REQUIRED }).superRefine((v, ctx) => {
    const e = adjustReasonError(v);
    if (e) ctx.addIssue({ code: 'custom', message: e });
  }),
});
export const ADJUST_RANGE_TEXT = (kind: 'Opening' | 'Adjustment'): string => (kind === 'Opening' ? `Use 0 to ${OPENING_MAX}.` : `Use ${ADJUST_MIN} to +${ADJUST_MAX}.`);

export const importSchema = z.object({
  rows: z
    .array(z.object({ staffCode: z.string(), typeCode: z.string(), days: z.number() }))
    .min(1, 'The file has no rows.')
    .max(IMPORT_MAX_ROWS, `Use up to ${IMPORT_MAX_ROWS} rows.`),
});
