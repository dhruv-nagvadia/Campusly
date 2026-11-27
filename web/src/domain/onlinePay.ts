/**
 * Flow 12c online payment rules (SRS phase 22): orders, methods, gateway fee, the signed confirmation (webhook), settlement dates.
 * Pure functions shared by the screens and the mock server. Brief: docs/flows/12-fee-collection-receipts-dues/0-requirements.md
 * sections 3 and 4 (R12). Money is in paise. The gateway is simulated; nothing here talks to a real bank.
 */

import { addDaysIso } from './academic';

/* ---------- methods and fee ---------- */

export const PAY_METHODS = ['UPI', 'Card', 'Net banking'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];

/** Simulated gateway fee in basis points of the amount (the school pays it). */
export const FEE_BPS: Record<PayMethod, number> = { UPI: 0, Card: 200, 'Net banking': 150 };
export const gatewayFee = (amount: number, method: PayMethod): number => Math.round((amount * FEE_BPS[method]) / 10_000);

export const BANKS = ['SBI', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Other'] as const;

export const FEE_PAYERS = ['School'] as const;
export type FeePayer = (typeof FEE_PAYERS)[number];

/* ---------- orders ---------- */

export const ORDER_STATUSES = ['Created', 'Pending', 'Paid', 'Failed', 'Expired'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_FILTERS = ['All', ...ORDER_STATUSES] as const;
export type OrderFilter = (typeof ORDER_FILTERS)[number];

export const ORDER_MINUTES = 30;
export const ORDER_TTL_MS = ORDER_MINUTES * 60_000;
/** Largest single order: Rs 9,99,999. */
export const MAX_ORDER = 99_999_900;
export const MIN_ORDER = 100;

/** What the gateway knows about the money, apart from what Campusly has been told. */
export type GatewayState = 'none' | 'paid' | 'failed' | 'pending';

/* ---------- the test gateway page ---------- */

export const GATEWAY_OUTCOMES = ['paid', 'failed', 'close', 'delayed', 'twice', 'wrong_amount', 'bad_signature'] as const;
export type GatewayOutcome = (typeof GATEWAY_OUTCOMES)[number];

export const OUTCOME_LABELS: Record<GatewayOutcome, string> = {
  paid: 'Pay successfully',
  failed: 'Decline the payment',
  close: 'Close without paying',
  delayed: 'Pay, but delay the confirmation',
  twice: 'Send the confirmation twice',
  wrong_amount: 'Confirm a different amount',
  bad_signature: 'Confirm with a wrong signature',
};

/* ---------- webhook ---------- */

export const WEBHOOK_EVENTS = ['payment.captured', 'payment.failed'] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];
export const EVENT_LABELS: Record<WebhookEvent, string> = { 'payment.captured': 'Payment captured', 'payment.failed': 'Payment failed' };

export const WEBHOOK_RESULTS = ['Applied', 'Duplicate', 'Parked', 'Rejected', 'Ignored'] as const;
export type WebhookResult = (typeof WEBHOOK_RESULTS)[number];
/** What the log shows: a parked event is Needs attention until it is resolved. */
export const WEBHOOK_FILTERS = ['All', 'Applied', 'Duplicate', 'Needs attention', 'Resolved', 'Rejected', 'Ignored'] as const;
export type WebhookFilter = (typeof WEBHOOK_FILTERS)[number];

export const PARK_REASONS = {
  amount: 'Amount differs from the order.',
  expired: 'The order had ended.',
  balance: 'A fee balance changed (paid at the counter).',
  closed: 'Today was closed.',
  year: 'The academic year is closed.',
  other: 'The fees could not be applied.',
} as const;
export type ParkKey = keyof typeof PARK_REASONS;

/** Only the signing secret of the simulated gateway; a real one lives in the server settings. */
export const GATEWAY_SECRET = 'whsec_campusly_mock_gateway';

/** A short, stable fingerprint of a payload (16 hex characters). Not a security hash: the mock only needs a visible, repeatable value. */
export function payloadHash(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b + c + i, 0x85ebca6b) >>> 0;
    b = (b ^ (b >>> 13)) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

export const signPayload = (text: string): string => `sig_${payloadHash(`${GATEWAY_SECRET}|${text}`)}`;
export const signatureOk = (text: string, signature: string): boolean => signature === signPayload(text);

/* ---------- settlement ---------- */

const isSunday = (date: string): boolean => new Date(`${date}T12:00:00Z`).getUTCDay() === 0;

/** The bank pays the school on the next working day after the payment (Sundays skipped). */
export function settlementDate(payDate: string): string {
  let d = addDaysIso(payDate, 1);
  while (isSunday(d)) d = addDaysIso(d, 1);
  return d;
}

/** A repeatable bank reference for a settled batch. */
export const utrOf = (schoolCode: string, date: string): string => `UTR${schoolCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4)}${date.replace(/-/g, '')}`;

/* ---------- small helpers ---------- */

/** ab****@bank for a UPI id; never the whole id. */
export function maskUpi(upi: string): string {
  const at = upi.indexOf('@');
  if (at < 1) return '';
  return `${upi.slice(0, Math.min(2, at))}****${upi.slice(at)}`;
}

/** How many lines of one child are ticked at first: everything due today or earlier, else the first instalment. `dues` are in payment order. */
export function defaultTickCount(dues: string[], today: string): number {
  const overdue = dues.filter((d) => d <= today).length;
  if (overdue > 0 || dues.length === 0) return overdue;
  const first = dues[0];
  return dues.filter((d) => d === first).length;
}

export const NO_ONLINE = 'Online payment is not available now. Please pay at the school counter.';
export const ORDER_DAY_CLOSED = 'Today is closed. Please try again tomorrow or pay at the school counter.';
export const ORDER_WAITING = 'A payment for these fees is already waiting. Check its status first.';
export const ORDER_STALE = 'A fee balance changed. Please check the amounts again.';
export const NO_METHODS = 'Keep at least one method on.';
export const RESOLVE_NOTE_MIN = 5;
export const RESOLVE_NOTE_MAX = 200;

export function resolveNoteError(note: string): string | undefined {
  const n = note.trim().length;
  if (n < RESOLVE_NOTE_MIN) return `Write at least ${RESOLVE_NOTE_MIN} characters.`;
  if (n > RESOLVE_NOTE_MAX) return `Write at most ${RESOLVE_NOTE_MAX} characters.`;
  return undefined;
}
