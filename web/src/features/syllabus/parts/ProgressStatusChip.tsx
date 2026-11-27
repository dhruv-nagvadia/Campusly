import { AlertTriangle, CalendarX, CheckCircle2, Clock, TrendingUp, type LucideIcon } from 'lucide-react';
import type { ProgressStatusKey } from '@/api/dto/syllabusProgress';
import { Badge } from '@/components/ui';
import { STATUS_TONE } from './progressUi';

const ICON: Record<ProgressStatusKey, LucideIcon> = { behind: AlertTriangle, one_behind: Clock, on_track: CheckCircle2, ahead: TrendingUp, no_plan: CalendarX };

/** The status against the plan: the server's sentence with an icon, so colour is never the only signal (R21). */
export function ProgressStatusChip({ status, label }: { status: ProgressStatusKey; label: string }) {
  const Icon = ICON[status];
  return (
    <Badge tone={STATUS_TONE[status]}>
      <Icon size={12} aria-hidden="true" /> {label}
    </Badge>
  );
}
