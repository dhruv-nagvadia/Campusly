import type { SelectOption } from '@/components/ui';
import type { ServiceBilling } from '@/domain/services';
import { monthLabel, monthsBetween } from '@/domain/services';
import { formatPaise } from '@/lib/format';

/** The months an enrolment, change or stop can pick, "Oct 2026" to the year end. */
export const monthOptions = (first: string | null, last: string | null): SelectOption[] => (first && last ? monthsBetween(first, last).map((m) => ({ value: m, label: monthLabel(m) })) : []);

/** "Zone A, Rs 1,200 per month" */
export const optionText = (o: { label: string; fee: number }, billing: ServiceBilling): string => `${o.label}, ${formatPaise(o.fee)}${billing === 'monthly' ? ' per month' : ''}`;

export const BILLING_LABEL: Record<ServiceBilling, string> = { monthly: 'Monthly', 'one-time': 'One-time' };
