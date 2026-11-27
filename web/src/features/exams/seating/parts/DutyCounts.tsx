import type { DutyRosterDto } from '@/api/dto/examSeating';
import { Card } from '@/components/ui';
import { stampText } from '../../sheet/sheetUi';
import { plural } from '../seatingUi';
import styles from '../duties.module.css';

/** The side cards of a16: duties per teacher with the spread line, every conflict of the exam in one list, and the history. */
export function DutyCounts({ roster }: { roster: DutyRosterDto }) {
  return (
    <div className={styles.side}>
      <Card title="Duties per teacher" aria-label="Duties per teacher">
        {roster.counts.length === 0 ? (
          <p className={styles.muted}>No duty is assigned yet.</p>
        ) : (
          <>
            {roster.spreadText && <p className={styles.strong}>{roster.spreadText}</p>}
            <ul className={styles.countList}>
              {roster.counts.map((c) => (
                <li key={c.staffId} className={styles.countRow}>
                  <span className={styles.countWho}>
                    <span className={styles.strong}>{c.name}</span>
                    <span className={styles.small}>{c.designation}</span>
                  </span>
                  <span className={styles.small}>{`${plural(c.count, 'duty', 'duties')}, ${plural(c.days, 'day')}`}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <Card title="Conflicts" aria-label="Conflicts">
        {roster.conflicts.length === 0 ? (
          <p className={styles.muted}>No conflicts.</p>
        ) : (
          <ul className={styles.countList}>
            {roster.conflicts.map((c) => (
              <li key={c.dutyId} className={styles.conflictRow}>
                <span className={styles.strong}>{c.where}</span>
                {c.conflicts.map((k) => (
                  <span key={`${k.code}-${k.text}`} className={k.severity === 'error' ? styles.dangerText : styles.small}>
                    {k.text}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="History" aria-label="History">
        {roster.history.length === 0 ? (
          <p className={styles.muted}>Nothing has happened yet.</p>
        ) : (
          <ul className={styles.countList}>
            {roster.history.map((h) => (
              <li key={h.id} className={styles.conflictRow}>
                <span className={styles.strong}>{h.text}</span>
                <span className={styles.small}>{`${h.by}, ${stampText(h.at)}`}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
