import { Badge, type BadgeTone } from '@/components/ui';
import { APAAR_STATUS_LABELS, STUDENT_STATUS_LABELS, type ApaarStatus, type StudentStatus } from '@/domain/students';

const STATUS_TONE: Record<StudentStatus, BadgeTone> = { active: 'success', left: 'neutral', tc_issued: 'info', alumni: 'info', detained: 'warning' };
const APAAR_TONE: Record<ApaarStatus, BadgeTone> = { generated: 'success', consent_pending: 'warning', not_started: 'neutral' };

export function StudentStatusBadge({ status }: { status: StudentStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STUDENT_STATUS_LABELS[status]}</Badge>;
}

export function ApaarBadge({ status }: { status: ApaarStatus }) {
  return <Badge tone={APAAR_TONE[status]}>APAAR: {APAAR_STATUS_LABELS[status]}</Badge>;
}

/** "3 of 4": warning while a paper is missing. */
export function DocsBadge({ present, total }: { present: number; total: number }) {
  return <Badge tone={present >= total ? 'success' : 'warning'}>{`${present} of ${total} papers`}</Badge>;
}
