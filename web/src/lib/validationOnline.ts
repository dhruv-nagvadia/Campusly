import { z } from 'zod';
import { BANKS, GATEWAY_OUTCOMES, PAY_METHODS, WEBHOOK_EVENTS } from '@/domain/onlinePay';
import { REQUIRED } from './validationStudents';

/**
 * Flow 12c rules for the mock server (and the screens that need them): ticked lines, the method, the gateway page buttons,
 * the signed confirmation, the online settings and the note when a parked payment is resolved. Brief section 3 "Online payment".
 */

export const orderSchema = z.object({
  lines: z.array(z.object({ itemId: z.string(), balance: z.number().int().min(0) })).min(1, 'Tick what you want to pay.'),
});

export const startSchema = z.object({ method: z.enum(PAY_METHODS, { error: 'Pick how you want to pay.' }) });

export const outcomeSchema = z.object({
  outcome: z.enum(GATEWAY_OUTCOMES, { error: REQUIRED }),
  upi: z.string().optional(),
  bank: z.enum(BANKS).optional(),
});

export const callbackSchema = z.object({
  event: z.enum(WEBHOOK_EVENTS, { error: REQUIRED }),
  orderRef: z.string().min(1),
  paymentRef: z.string().min(1),
  amount: z.number().int(),
  reason: z.string().optional(),
  signature: z.string(),
});

export const onlineSettingsSchema = z.object({
  enabled: z.boolean(),
  methods: z.object({ UPI: z.boolean(), Card: z.boolean(), 'Net banking': z.boolean() }),
});

export const resolveSchema = z.object({ note: z.string({ error: 'Write at least 5 characters.' }) });
