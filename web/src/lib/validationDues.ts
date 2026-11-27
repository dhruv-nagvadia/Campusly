import { z } from 'zod';
import { CHANNELS, FINE_AMOUNT_MAX, FINE_AMOUNT_MIN, FINE_TYPES, GRACE_MAX, MAX_NOTICES, NOTICE_LIMIT_ERROR, REMINDER_STEP_DAYS } from '@/domain/dues';
import { REASON_SHORT } from './validationCollection';
import { REASON_MAX } from '@/domain/collection';
import { MAX_PAISE } from '@/domain/fees';
import { REQUIRED } from './validationStudents';

/**
 * Flow 12b rules for forms and for the mock server (the same schemas). Cross-field checks that the screens also show while typing
 * (highest fine against the amount) are in domain/dues.ts `fineRuleErrors`; the server runs both.
 * Brief: docs/flows/12-fee-collection-receipts-dues/0-requirements.md section 3; screens 11 to 15.
 */

const day = z.string({ error: REQUIRED }).regex(/^\d{4}-\d{2}-\d{2}$/, REQUIRED);

export const fineRuleSchema = z.object({
  enabled: z.boolean(),
  type: z.enum(FINE_TYPES, { error: REQUIRED }),
  amount: z.number({ error: 'Enter an amount from 1 to 10,000.' }).int().min(FINE_AMOUNT_MIN, 'Enter an amount from 1 to 10,000.').max(FINE_AMOUNT_MAX, 'Enter an amount from 1 to 10,000.'),
  graceDays: z.number({ error: 'Grace days must be from 0 to 60.' }).int().min(0, 'Grace days must be from 0 to 60.').max(GRACE_MAX, 'Grace days must be from 0 to 60.'),
  cap: z.number().int().min(0).max(MAX_PAISE).nullable(),
  startsOn: day,
});

export const scheduleSchema = z.object({
  steps: z.array(z.object({ days: z.number().int(), enabled: z.boolean() })).length(REMINDER_STEP_DAYS.length),
  channels: z.array(z.object({ channel: z.enum(CHANNELS), enabled: z.boolean() })).length(CHANNELS.length),
});

export const remindSchema = z.object({ studentIds: z.array(z.string()).min(1, 'Pick at least one child.').max(500) });

export const noticeLogSchema = z.object({
  studentIds: z.array(z.string()).min(1, 'Pick at least one child.').max(MAX_NOTICES, NOTICE_LIMIT_ERROR),
  payBy: day,
});

export const waiveSchema = z.object({
  amount: z.number({ error: 'Enter an amount.' }).int('Enter a whole number of rupees.').min(100, 'Enter an amount.').max(MAX_PAISE, 'Enter a smaller amount.'),
  reason: z
    .string({ error: REQUIRED })
    .trim()
    .min(1, REQUIRED)
    .refine((v) => v.length >= 10, REASON_SHORT)
    .refine((v) => v.length <= REASON_MAX, `Use ${REASON_MAX} characters or fewer.`),
});
