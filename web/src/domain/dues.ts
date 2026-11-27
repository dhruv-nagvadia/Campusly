/**
 * Flow 12b dues rules (SRS phase 20): the late fine, the overdue buckets, the reminder steps and the words of a reminder.
 * Pure functions shared by the screens and the mock server. Brief: docs/flows/12-fee-collection-receipts-dues/0-requirements.md
 * sections 3 and 4 (R9); screens 11 to 15. Money is in paise, dates are YYYY-MM-DD.
 */

import { addDaysIso, daysBetween } from './academic';

/* ---------- late fine ---------- */

export const FINE_TYPES = ['Flat per instalment', 'Per day', 'Per month'] as const;
export type FineType = (typeof FINE_TYPES)[number];
export const FINE_UNIT: Record<FineType, string> = { 'Flat per instalment': 'Rs per instalment', 'Per day': 'Rs per day', 'Per month': 'Rs per month' };

export interface FineRule {
  enabled: boolean;
  type: FineType;
  /** Paise. */
  amount: number;
  graceDays: number;
  /** Paise; null means no limit. */
  cap: number | null;
  /** Items due before this date never get a fine. */
  startsOn: string;
}

export const FINE_AMOUNT_MIN = 100;
export const FINE_AMOUNT_MAX = 1_000_000;
export const GRACE_MAX = 60;
export const MONTH_DAYS = 30;

/** Q4 default: Rs 100 a month after 10 grace days, at most Rs 1,000 an instalment, off until the Principal turns it on. */
export const defaultFineRule = (yearStart: string): FineRule => ({ enabled: false, type: 'Per month', amount: 10_000, graceDays: 10, cap: 100_000, startsOn: yearStart });

export const FINE_AMOUNT_ERROR = 'Enter an amount from 1 to 10,000.';
export const GRACE_ERROR = 'Grace days must be from 0 to 60.';
export const CAP_ERROR = 'The highest fine cannot be below the amount.';

export type FineRuleField = 'amount' | 'graceDays' | 'cap' | 'startsOn';
export function fineRuleErrors(r: Pick<FineRule, 'amount' | 'graceDays' | 'cap' | 'startsOn'>): Partial<Record<FineRuleField, string>> {
  const e: Partial<Record<FineRuleField, string>> = {};
  if (!Number.isInteger(r.amount) || r.amount < FINE_AMOUNT_MIN || r.amount > FINE_AMOUNT_MAX || r.amount % 100 !== 0) e.amount = FINE_AMOUNT_ERROR;
  if (!Number.isInteger(r.graceDays) || r.graceDays < 0 || r.graceDays > GRACE_MAX) e.graceDays = GRACE_ERROR;
  if (r.cap !== null && (!Number.isInteger(r.cap) || r.cap < r.amount)) e.cap = CAP_ERROR;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.startsOn)) e.startsOn = 'Pick a date.';
  return e;
}

/** Days after the grace period that the item has been overdue on `today` (0 when the fine has not started). */
export const fineDays = (due: string, graceDays: number, today: string): number => Math.max(0, daysBetween(addDaysIso(due, graceDays), today));

/** The fine on `today` for an instalment due on `due` (R9: starts the day after due date plus grace, stops growing at the cap). */
export function fineAmount(rule: FineRule, due: string, today: string): number {
  if (!rule.enabled || due < rule.startsOn) return 0;
  const days = fineDays(due, rule.graceDays, today);
  if (days < 1) return 0;
  const raw = rule.type === 'Flat per instalment' ? rule.amount : rule.type === 'Per day' ? rule.amount * days : rule.amount * Math.ceil(days / MONTH_DAYS);
  return rule.cap === null ? raw : Math.min(raw, rule.cap);
}

/* ---------- overdue ---------- */

export const BUCKETS = ['All', '1 to 30 days', '31 to 60 days', '61 to 90 days', 'Over 90 days'] as const;
export type Bucket = (typeof BUCKETS)[number];

export const daysOverdue = (oldestDue: string, today: string): number => Math.max(0, daysBetween(oldestDue, today));

export function inBucket(days: number, bucket: Bucket): boolean {
  switch (bucket) {
    case 'All':
      return days >= 1;
    case '1 to 30 days':
      return days >= 1 && days <= 30;
    case '31 to 60 days':
      return days >= 31 && days <= 60;
    case '61 to 90 days':
      return days >= 61 && days <= 90;
    case 'Over 90 days':
      return days > 90;
  }
}

/* ---------- reminders ---------- */

export const REMINDER_STEP_DAYS = [-3, 0, 3, 7, 15, 30] as const;
export const CHANNELS = ['App', 'WhatsApp', 'SMS'] as const;
export type ReminderChannel = (typeof CHANNELS)[number];
export const LOG_KINDS = ['Scheduled', 'Sent by hand', 'Demand notice'] as const;
export type LogKind = (typeof LOG_KINDS)[number];
export const LOG_CHANNELS = [...CHANNELS, 'Printed'] as const;
export type LogChannel = (typeof LOG_CHANNELS)[number];

export interface ReminderStep {
  days: number;
  enabled: boolean;
}
export interface ChannelSetting {
  channel: ReminderChannel;
  enabled: boolean;
}

export const defaultSteps = (): ReminderStep[] => REMINDER_STEP_DAYS.map((days) => ({ days, enabled: true }));
export const defaultChannels = (): ChannelSetting[] => CHANNELS.map((channel) => ({ channel, enabled: true }));

export const CHANNEL_ERROR = 'Keep at least one channel on.';
export const MAX_NOTICES = 50;
export const NOTICE_LIMIT_ERROR = `Select up to ${MAX_NOTICES} children for notices.`;
export const PAY_BY_ERROR = 'Pick today or a later date.';

export function stepLabel(days: number): string {
  if (days < 0) return `${-days} days before due date`;
  if (days === 0) return 'On due date';
  return `${days} days after due date`;
}

/**
 * The step to send today for an item due on `due`: the latest enabled step already reached, if it was not sent before.
 * A missed step is not sent late when a later one has been reached (brief screen 13).
 */
export function stepToSend(steps: readonly ReminderStep[], due: string, today: string, sent: ReadonlySet<number>): number | null {
  const gone = daysBetween(due, today);
  const reached = steps.filter((s) => s.enabled && s.days <= gone).sort((a, b) => b.days - a.days)[0];
  return reached && !sent.has(reached.days) ? reached.days : null;
}

export interface ReminderFacts {
  child: string;
  className: string;
  amount: number;
  oldestDue: string;
  today: string;
}

/** Text of a reminder (SMS, WhatsApp or App). `rupees` formats paise like "Rs 1,200". */
export function reminderText(f: ReminderFacts, rupees: (paise: number) => string, date: (iso: string) => string): string {
  const gone = daysBetween(f.oldestDue, f.today);
  const when = gone < 0 ? `will be due on ${date(f.oldestDue)}` : gone === 0 ? 'is due today' : `has been due since ${date(f.oldestDue)}`;
  return `Fee reminder: ${rupees(f.amount)} for ${f.child} (${f.className}) ${when}. Please pay at the school counter. Ignore this if you have already paid.`;
}

export const REMINDERS_RANGE_ERROR = 'Choose a range of up to 366 days.';
export const REMINDERS_ORDER_ERROR = 'Pick a start date that is not after the end date.';
