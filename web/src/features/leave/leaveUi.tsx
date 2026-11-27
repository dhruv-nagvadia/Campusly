import { Badge, type BadgeTone } from '@/components/ui';
import type { LeaveShownStatus } from '@/api/dto/leave';
import { dateText } from '@/domain/leave';

/** Shared bits of the Flow 13a leave screens: the status pill and the way dates and days are written. */

const TONE: Record<LeaveShownStatus, BadgeTone> = {
  Pending: 'info',
  'Info requested': 'warning',
  Approved: 'success',
  Rejected: 'danger',
  Cancelled: 'neutral',
};

export const leaveTone = (s: LeaveShownStatus): BadgeTone => TONE[s];

/** "Taken" replaces "Approved" once the last day has passed. */
export function LeaveStatusBadge({ status, taken }: { status: LeaveShownStatus; taken?: boolean }) {
  return <Badge tone={leaveTone(status)}>{status === 'Approved' && taken ? 'Taken' : status}</Badge>;
}

/** "12 Oct 2026" or "12 Oct 2026 to 14 Oct 2026". */
export const rangeText = (from: string, to: string): string => (from === to ? dateText(from) : `${dateText(from)} to ${dateText(to)}`);

/** 0.5 reads "Half day"; whole numbers read "3 days". */
export const daysLabel = (n: number): string => (n === 0.5 ? 'Half day' : `${n} ${n === 1 ? 'day' : 'days'}`);

export { dateText };
