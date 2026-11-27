import { Badge, type BadgeTone } from '@/components/ui';
import type { RequestRowDto } from '@/api/dto/approvals';
import type { RequestStatus } from '@/domain/approvals';

const STATUS_TONE: Record<RequestStatus, BadgeTone> = {
  Pending: 'info',
  'Info requested': 'warning',
  Approved: 'success',
  Rejected: 'danger',
  Withdrawn: 'neutral',
};

export const statusTone = (s: RequestStatus): BadgeTone => STATUS_TONE[s];

/** "Needs Principal", "Info requested", "Approved"... Info requested is highlighted; a long wait adds a second pill. */
export function StateBadge({ row }: { row: Pick<RequestRowDto, 'status' | 'stateLabel' | 'waiting'> }) {
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 'var(--space-4)' }}>
      <Badge tone={statusTone(row.status)}>{row.stateLabel}</Badge>
      {row.waiting === 'overdue' && <Badge tone="danger">Overdue</Badge>}
      {row.waiting === 'reminder' && <Badge tone="warning">Waiting 2 days</Badge>}
    </span>
  );
}

export function TypeBadge({ label }: { label: string }) {
  return <Badge tone="neutral">{label}</Badge>;
}
