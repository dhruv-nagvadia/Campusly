import type { TickEventDto } from '@/api/dto/syllabusProgress';
import { Badge, EmptyState } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { EVENT_LABEL, eventTarget, planDay } from './progressUi';
import styles from './progress.module.css';

/** The ticks and undos of one division-subject, newest first: the undo history the Coordinator reads (R19, R23). */
export function ProgressActivity({ events }: { events: TickEventDto[] }) {
  if (events.length === 0) return <EmptyState title="No ticks yet.">Ticks and undos of this division-subject appear here.</EmptyState>;
  return (
    <ul className={styles.log} aria-label="Activity">
      {events.map((e) => (
        <li key={e.id} className={styles.logRow}>
          <span className={styles.chipRow}>
            <Badge tone={e.kind === 'undo' || e.kind === 'office_undo' ? 'warning' : e.byKind === 'office' ? 'neutral' : 'success'}>{EVENT_LABEL[e.kind]}</Badge>
            {e.bySubstitute && <Badge tone="info">{e.substituteName ? `Taught by a substitute: ${e.substituteName}` : 'Taught by a substitute'}</Badge>}
          </span>
          <span>
            {eventTarget(e)}, completed {planDay(e.completedOn)}
          </span>
          {e.reason && <span>{`Reason: ${e.reason}`}</span>}
          <span className={styles.small}>{`${e.by}, ${formatDateTime(e.at)}`}</span>
        </li>
      ))}
    </ul>
  );
}
