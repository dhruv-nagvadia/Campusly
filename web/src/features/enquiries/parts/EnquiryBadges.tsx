import { Badge, type BadgeTone } from '@/components/ui';
import { ENQUIRY_STAGE_LABELS, type EnquiryStage } from '@/domain/admissions';
import { dueLabel, type DueState } from '@/domain/enquiries';
import styles from '../enquiries.module.css';

const STAGE_TONES: Record<EnquiryStage, BadgeTone> = {
  new: 'info',
  contacted: 'accent',
  visit_scheduled: 'warning',
  visited: 'accent',
  registered: 'success',
  lost: 'neutral',
};

export function StageBadge({ stage }: { stage: EnquiryStage }) {
  return <Badge tone={STAGE_TONES[stage]}>{ENQUIRY_STAGE_LABELS[stage]}</Badge>;
}

/** "Follow up today" or "Overdue 3 days"; nothing when the follow-up is later or the enquiry is closed. */
export function DueText({ due, days }: { due: DueState; days: number }) {
  const label = dueLabel(due, days);
  if (!label) return null;
  return <span className={due === 'overdue' ? styles.lateText : styles.todayText}>{label}</span>;
}
