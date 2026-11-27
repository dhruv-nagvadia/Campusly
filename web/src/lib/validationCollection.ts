import { z } from 'zod';
import { BOUNCE_REASONS, REASON_MAX, REFUND_MODES, REMARK_MAX } from '@/domain/collection';
import { MAX_PAISE } from '@/domain/fees';
import { REQUIRED } from './validationStudents';

/**
 * Flow 12a rules for forms and for the mock server (the same schemas, as for the earlier flows). Checks that need the database
 * (balances, cash limit, cheque order) are made by the server; the reference, cheque and amount checks are in domain/collection.ts.
 * Brief: docs/flows/12-fee-collection-receipts-dues/0-requirements.md sections 3 and 4.
 */

export const REASON_SHORT = 'Write at least 10 characters.';
export const REASON_LONG = `Use ${REASON_MAX} characters or fewer.`;
const MODES = ['UPI', 'Cash', 'Card', 'Cheque', 'Bank transfer', 'Online'] as const;

const reason = z
  .string({ error: REQUIRED })
  .trim()
  .min(1, REQUIRED)
  .refine((v) => v.length >= 10, REASON_SHORT)
  .refine((v) => v.length <= REASON_MAX, REASON_LONG);

const rupees = z.number({ error: 'Enter an amount.' }).int('Enter a whole number of rupees.').min(100, 'Enter an amount.').max(MAX_PAISE, 'Enter a smaller amount.');
const day = z.string({ error: REQUIRED }).regex(/^\d{4}-\d{2}-\d{2}$/, REQUIRED);
const attachments = z.array(z.object({ name: z.string().max(120), size: z.number().int().min(0).max(5_000_000) })).max(5, 'Attach up to 5 files.').optional();

export const payLineSchema = z.object({ itemId: z.string(), pay: z.number().int().min(0), balance: z.number().int() });

export const paySchema = z.object({
  lines: z.array(payLineSchema).min(1, 'Pick what is being paid.'),
  mode: z.enum(MODES, { error: REQUIRED }),
  reference: z.string().optional(),
  remark: z.string().trim().max(REMARK_MAX, `Use ${REMARK_MAX} characters or fewer.`).optional(),
  useCredit: z.boolean(),
  key: z.string({ error: REQUIRED }).min(6),
  cheque: z.object({ number: z.string(), bank: z.string(), date: z.string() }).optional(),
});

export const cancelReceiptSchema = z.object({ reason, attachments });

export const chequeStepSchema = z.object({ date: day });
export const chequeBulkSchema = z.object({ ids: z.array(z.string()).min(1, 'Pick the cheques to deposit.'), date: day });
export const chequeBounceSchema = z.object({
  date: day,
  reason: z.enum(BOUNCE_REASONS, { error: REQUIRED }),
  note: z.string().trim().max(REMARK_MAX, `Use ${REMARK_MAX} characters or fewer.`).optional(),
  charge: z.boolean(),
});

export const closeDaySchema = z.object({
  date: day,
  counted: z.number({ error: 'Enter the cash counted.' }).int().min(0, 'Enter the cash counted.').max(MAX_PAISE, 'Enter a smaller amount.'),
  remark: z.string().trim().max(REMARK_MAX, `Use ${REMARK_MAX} characters or fewer.`).optional(),
});
export const reopenDaySchema = z.object({ reason });

export const refundSchema = z.object({
  kind: z.enum(['line', 'credit'], { error: REQUIRED }),
  itemId: z.string().optional(),
  amount: rupees,
  reason,
  mode: z.enum(REFUND_MODES, { error: REQUIRED }),
  holder: z.string().trim().max(100).optional(),
  accountNo: z.string().trim().optional(),
  ifsc: z.string().trim().optional(),
  payee: z.string().trim().max(100).optional(),
});
export const refundPaySchema = z.object({ paidOn: day, reference: z.string().trim().max(60).optional() });

export const chargeSchema = z.object({
  headId: z.string({ error: 'Pick a fee head' }).min(1, 'Pick a fee head'),
  amount: rupees,
  reason,
  due: day,
  attachments,
});
