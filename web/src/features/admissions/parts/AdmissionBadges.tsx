import { Badge, type BadgeTone } from '@/components/ui';
import { APPLICATION_STAGE_LABELS, QUOTA_LABELS, type AgeStatus, type ApplicationStage, type Quota } from '@/domain/admissions';

const STAGE_TONE: Record<ApplicationStage, BadgeTone> = {
  registered: 'neutral',
  documents_verified: 'info',
  interaction: 'info',
  awaiting_principal: 'warning',
  awaiting_trustee: 'warning',
  offer_sent: 'accent',
  waitlisted: 'warning',
  admitted: 'success',
  rejected: 'danger',
  withdrawn: 'neutral',
  expired: 'neutral',
};

export function StageBadge({ stage, label }: { stage: ApplicationStage; label?: string }) {
  return <Badge tone={STAGE_TONE[stage]}>{label ?? APPLICATION_STAGE_LABELS[stage]}</Badge>;
}

/** RTE rows are tagged; management is shown too; General needs no tag. */
export function QuotaBadge({ quota }: { quota: Quota }) {
  if (quota === 'general') return null;
  return <Badge tone={quota === 'rte' ? 'info' : 'accent'}>{QUOTA_LABELS[quota]}</Badge>;
}

export function AgeBadge({ status, flag }: { status: AgeStatus; flag: string | null }) {
  if (status === 'eligible' || !flag) return null;
  return <Badge tone={status === 'below_minimum' ? 'danger' : 'warning'}>{flag}</Badge>;
}
