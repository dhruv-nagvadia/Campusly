import { Badge, type BadgeTone } from '@/components/ui';
import { APP_ACCESS_LABELS, STAFF_STATUS_LABELS, type AppAccess, type StaffStatus } from '@/domain/staff';

const STATUS_TONE: Record<StaffStatus, BadgeTone> = { active: 'success', notice: 'warning', left: 'neutral' };
const ACCESS_TONE: Record<AppAccess, BadgeTone> = { active: 'success', invited: 'warning', none: 'neutral', no_login: 'neutral', blocked: 'danger', ended: 'danger' };

export function StaffStatusBadge({ status }: { status: StaffStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STAFF_STATUS_LABELS[status]}</Badge>;
}

/** `prefix` says what the label is about where the column header is not there to say it, for example "App: ". */
export function AppAccessBadge({ access, prefix = '' }: { access: AppAccess; prefix?: string }) {
  return <Badge tone={ACCESS_TONE[access]}>{`${prefix}${APP_ACCESS_LABELS[access]}`}</Badge>;
}
