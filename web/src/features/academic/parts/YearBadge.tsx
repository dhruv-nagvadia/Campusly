import { Badge } from '@/components/ui';
import { YEAR_STATUS_LABELS, type YearStatus } from '@/domain/academic';
import styles from '../academic.module.css';

const TONE = { current: 'accent', upcoming: 'info', closed: 'neutral' } as const;

/** Upcoming, Current or Closed (and "Reopened" while a closed year can be changed again). */
export function YearBadge({ status, reopened }: { status: YearStatus; reopened?: boolean }) {
  return (
    <span className={styles.inline}>
      <Badge tone={TONE[status]}>{YEAR_STATUS_LABELS[status]}</Badge>
      {reopened && <Badge tone="warning">Reopened</Badge>}
    </span>
  );
}
