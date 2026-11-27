import { Badge, type BadgeTone } from '@/components/ui';
import { SCHOOL_STATUS_LABELS, type SchoolStatus } from '@/domain/school';

const TONE: Record<SchoolStatus, BadgeTone> = { setting_up: 'warning', live: 'success', suspended: 'danger', archived: 'neutral' };

/** Status pill of a school: Setting up, Live, Suspended or Archived. */
export function SchoolStatusBadge({ status }: { status: SchoolStatus }) {
  return <Badge tone={TONE[status]}>{SCHOOL_STATUS_LABELS[status]}</Badge>;
}
