import { z } from 'zod';
import {
  ALLOWANCE_MODES,
  CANNOT_TAKE_OTHER_MAX,
  CANNOT_TAKE_REASONS,
  EXEMPT_REASON_MAX,
  EXEMPT_REASON_MIN,
  FALLBACK_TYPES,
  ON_DUTY_KINDS,
  ON_DUTY_REASON_MAX,
  ON_DUTY_REASON_MIN,
  OVERRIDE_REASON_MAX,
  OVERRIDE_REASON_MIN,
  REMOVE_REASON_MAX,
  REMOVE_REASON_MIN,
} from '@/domain/substitution';

/**
 * Flow 13e rules for the mock server and the forms: assign, remove, cannot take, fallback, on duty, rules, exemptions.
 * Brief: 0-requirements-staff-leave-proxy.md sections 3n and 3o. The number messages of the rules are in src/domain/substitution.ts.
 */

const DATE_TEXT = 'Pick a date';
const date = z.string({ error: DATE_TEXT }).regex(/^\d{4}-\d{2}-\d{2}$/, DATE_TEXT);
const text = (min: number, max: number, message: string) =>
  z
    .string({ error: message })
    .trim()
    .min(min, message)
    .max(max, `Use ${max} characters or fewer`);

export const assignSchema = z.object({
  needKey: z.string({ error: 'Pick a period' }).min(1, 'Pick a period'),
  substituteId: z.string({ error: 'Pick a teacher' }).min(1, 'Pick a teacher'),
  overrideReason: z.string().trim().optional(),
  confirm: z.boolean().optional(),
});

export const autoAssignSchema = z.object({ date, needKeys: z.array(z.string()).optional() });

export const removeSchema = z.object({ reason: text(REMOVE_REASON_MIN, REMOVE_REASON_MAX, `Give a reason of ${REMOVE_REASON_MIN} to ${REMOVE_REASON_MAX} characters`) });

export const releaseSchema = z.object({
  date,
  staffId: z.string({ error: 'Pick a teacher' }).min(1, 'Pick a teacher'),
  /** Optional note for the substitutes; when given it needs the same length as a removal reason. */
  reason: z
    .string()
    .trim()
    .max(REMOVE_REASON_MAX, `Use at most ${REMOVE_REASON_MAX} characters`)
    .refine((v) => v === '' || v.length >= REMOVE_REASON_MIN, `Give a reason of ${REMOVE_REASON_MIN} to ${REMOVE_REASON_MAX} characters, or leave it empty`)
    .optional(),
});

export const cannotTakeSchema = z
  .object({
    reason: z.enum(CANNOT_TAKE_REASONS, { error: 'Pick a reason' }),
    text: z.string().trim().max(CANNOT_TAKE_OTHER_MAX, `Use ${CANNOT_TAKE_OTHER_MAX} characters or fewer`).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.reason === 'Other' && !v.text) ctx.addIssue({ code: 'custom', path: ['text'], message: 'Tell us the reason' });
  });

export const fallbackSchema = z.object({
  needKey: z.string({ error: 'Pick a period' }).min(1, 'Pick a period'),
  type: z.enum(FALLBACK_TYPES, { error: 'Pick an option' }),
  receivingDivisionId: z.string().optional(),
  supervisorId: z.string().optional(),
  confirm: z.boolean().optional(),
});

export const onDutySchema = z
  .object({
    staffId: z.string({ error: 'Pick a teacher' }).min(1, 'Pick a teacher'),
    from: date,
    to: date,
    periods: z.union([z.literal('day'), z.array(z.string()).min(1, 'Pick at least one period')], { error: 'Pick the periods' }),
    kind: z.enum(ON_DUTY_KINDS, { error: 'Pick a kind' }),
    reason: text(ON_DUTY_REASON_MIN, ON_DUTY_REASON_MAX, `Give a reason of ${ON_DUTY_REASON_MIN} to ${ON_DUTY_REASON_MAX} characters`),
  })
  .superRefine((v, ctx) => {
    if (v.to < v.from) ctx.addIssue({ code: 'custom', path: ['to'], message: 'The last day cannot be before the first day' });
  });

export const rulesSchema = z.object({
  maxPerDay: z.number({ error: 'Enter a number from 1 to 8' }),
  maxPerWeek: z.number({ error: 'Enter a number from 1 to 40' }),
  administrativeOfficerRuns: z.boolean(),
  pendingCreatesNeeds: z.boolean(),
  alertMinutes: z.number({ error: 'Enter a number from 1 to 60' }),
  eveningNotice: z.string({ error: 'Enter a time like 18:00' }),
  mergeLimit: z.number({ error: 'Enter a number from 10 to 200' }),
  allowanceMode: z.enum(ALLOWANCE_MODES, { error: 'Pick an allowance option' }),
  rate: z.number({ error: 'Enter a number from 0 to 5000' }),
  freePerMonth: z.number({ error: 'Enter a number from 0 to 40' }),
  longLeaveDays: z.number({ error: 'Enter a number from 2 to 60' }),
  exemptDesignations: z.array(z.string()),
});

export const exemptionSchema = z
  .object({
    staffId: z.string({ error: 'Pick a person' }).min(1, 'Pick a person'),
    reason: text(EXEMPT_REASON_MIN, EXEMPT_REASON_MAX, `Give a reason of ${EXEMPT_REASON_MIN} to ${EXEMPT_REASON_MAX} characters`),
    from: date,
    to: date.optional().or(z.literal('').transform(() => undefined)),
  })
  .superRefine((v, ctx) => {
    if (v.to && v.to < v.from) ctx.addIssue({ code: 'custom', path: ['to'], message: 'The last day cannot be before the first day' });
  });

export const overrideReasonProblem = (reason: string | undefined): string | null => {
  const r = (reason ?? '').trim();
  return r.length >= OVERRIDE_REASON_MIN && r.length <= OVERRIDE_REASON_MAX ? null : `Give a reason of ${OVERRIDE_REASON_MIN} to ${OVERRIDE_REASON_MAX} characters`;
};
