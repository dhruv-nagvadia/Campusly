import type { TrialDto } from '@/api/dto/trust';
import { Badge } from '@/components/ui';

/** "Trial, 9 days left". Warning tone in the last 3 days. */
export function TrialBadge({ trial }: { trial: TrialDto | null }) {
  if (!trial) return null;
  return <Badge tone={trial.daysLeft <= 3 ? 'warning' : 'info'}>{`Trial, ${trial.daysLeft} ${trial.daysLeft === 1 ? 'day' : 'days'} left`}</Badge>;
}
