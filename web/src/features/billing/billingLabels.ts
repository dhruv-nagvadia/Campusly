import type { BadgeTone } from '@/components/ui';
import type { BillingState, PaymentMethod, SchoolBillingDto } from '@/api/dto/billing';
import { formatDate } from '@/lib/format';

/** Words and colours for each billing state of a school (docs/reference/billing-model.md, section 4). */
export const BILLING_STATE: Record<BillingState, { label: string; tone: BadgeTone }> = {
  awaiting_payment: { label: 'Awaiting payment', tone: 'warning' },
  awaiting_quote: { label: 'Awaiting price', tone: 'info' },
  trial: { label: 'Free trial', tone: 'info' },
  paid_waiting: { label: 'Paid, not Live yet', tone: 'accent' },
  active: { label: 'Active', tone: 'success' },
  expiring: { label: 'Renew soon', tone: 'warning' },
  grace: { label: 'Read-only', tone: 'danger' },
  blocked: { label: 'Blocked', tone: 'danger' },
  archived: { label: 'Archived', tone: 'neutral' },
};

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Debit or credit card' },
  { value: 'netbanking', label: 'Net banking' },
];

export const METHOD_LABEL: Record<PaymentMethod, string> = { upi: 'UPI', card: 'Card', netbanking: 'Net banking' };

const days = (n: number) => `${Math.abs(n)} ${Math.abs(n) === 1 ? 'day' : 'days'}`;

/** One line that says what matters about the period of a school: when it ends, or what to do next. */
export function periodText(b: SchoolBillingDto): string {
  switch (b.state) {
    case 'awaiting_payment':
      return b.trial ? 'Free trial starts when the school goes Live' : 'Pay to start. The year begins when the school goes Live.';
    case 'awaiting_quote':
      return 'We set the Enterprise price with you';
    case 'trial':
      return b.trialEndsOn ? `Trial ends on ${formatDate(b.trialEndsOn)} (${days(b.daysLeft ?? 0)} left)` : 'Trial starts when the school goes Live';
    case 'paid_waiting':
      return b.goLiveBy ? `Go Live by ${formatDate(b.goLiveBy)}, or the year starts by itself` : 'Waiting to go Live';
    case 'active':
    case 'expiring':
      return b.endsOn ? `Ends on ${formatDate(b.endsOn)} (${days(b.daysLeft ?? 0)} left)` : '';
    case 'grace':
      return b.graceEndsOn ? `Read-only until ${formatDate(b.graceEndsOn)}, then blocked` : 'Read-only until payment';
    case 'blocked':
      return 'Blocked. Your data is kept. Pay to continue.';
    case 'archived':
      return b.restoreNeedsPayment ? 'The paid year ended. Pay to restore.' : b.endsOn ? `Paid until ${formatDate(b.endsOn)}. Restore is free until then.` : 'Restore is free.';
  }
}
