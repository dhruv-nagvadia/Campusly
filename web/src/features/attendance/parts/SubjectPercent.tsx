import type { AttState } from '@/domain/attendance';
import { AttStateBadge } from '../attendanceUi';
import styles from '../subject.module.css';

const NONE = '–';

/** What a screen reader hears for a subject cell: the counts behind the percent. */
export const subjectCountsText = (c: { marked: number; absent: number; late: number; leave: number }): string =>
  c.marked === 0 ? 'No period marked' : `${c.marked} marked, ${c.absent} absent, ${c.late} late, ${c.leave} on leave`;

/** The percent of a subject (a dash when nothing is marked) with the state chip; the counts are read out and shown as the title. */
export function SubjectPercent({ percent, state, counts }: { percent: string; state: AttState | null; counts: { marked: number; absent: number; late: number; leave: number } }) {
  const none = counts.marked === 0;
  return (
    <span className={styles.percentCell} title={subjectCountsText(counts)}>
      <span className={styles.percentValue}>{none ? NONE : percent}</span>
      {!none && state && <AttStateBadge state={state} />}
      <span className="sr-only">{`. ${subjectCountsText(counts)}`}</span>
    </span>
  );
}
