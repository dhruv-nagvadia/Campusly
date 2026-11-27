import { Badge, type BadgeTone } from '@/components/ui';
import type { FrcLineDto } from '@/api/dto/fees';
import type { StructureStatus } from '@/domain/fees';
import { formatPaise } from '@/lib/format';

const TONE: Record<StructureStatus, BadgeTone> = {
  Draft: 'neutral',
  'Principal review': 'info',
  'Trustee approval': 'info',
  Approved: 'success',
  Returned: 'warning',
  Superseded: 'neutral',
};

export function StructureStatusBadge({ status }: { status: StructureStatus }) {
  return <Badge tone={TONE[status]}>{status}</Badge>;
}

/** "Within" green, "Above by Rs 3,300" red, or "FRC not applied". */
export function FrcBadge({ frc }: { frc: FrcLineDto }) {
  if (frc.state === 'none') return <Badge tone="neutral">FRC not applied</Badge>;
  if (frc.state === 'within') return <Badge tone="success">Within the FRC fee</Badge>;
  return <Badge tone="danger">{`Above by ${formatPaise(frc.over)}`}</Badge>;
}

export const FRC_REASON = 'Above the FRC-approved fee. Get FRC approval first.';
