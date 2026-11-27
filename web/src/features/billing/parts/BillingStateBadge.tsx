import type { BillingState } from '@/api/dto/billing';
import { Badge } from '@/components/ui';
import { BILLING_STATE } from '../billingLabels';

/** The billing state of a school as a status pill. */
export function BillingStateBadge({ state }: { state: BillingState }) {
  const { label, tone } = BILLING_STATE[state];
  return <Badge tone={tone}>{label}</Badge>;
}
