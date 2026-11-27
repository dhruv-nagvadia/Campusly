import type { SubjectReportDto } from '@/api/dto/attendancePeriod';
import { Card } from '@/components/ui';
import styles from '../subject.module.css';

/** Periods of the counted days that nobody marked: they are left out of the percentages. */
export function UnmarkedPeriods({ data }: { data: SubjectReportDto }) {
  const { unmarked, unmarkedTotal } = data;
  return (
    <Card title="Periods not marked">
      <div className={styles.stack}>
        {unmarkedTotal === 0 ? (
          <p className={styles.note}>Every period of these days was marked.</p>
        ) : (
          <>
            <p className={styles.note}>{`${unmarkedTotal} ${unmarkedTotal === 1 ? 'period was' : 'periods were'} not marked. They are left out of the percentages above.`}</p>
            <ul className={styles.unmarked} aria-label="Periods not marked">
              {unmarked.map((u) => (
                <li key={`${u.date}-${u.slot}`} className={styles.unmarkedItem}>
                  <strong>{`${u.dateText} · ${u.slot} ${u.subjectName} · ${u.start}`}</strong>
                  <span className={styles.small}>{u.teacherName ?? 'No teacher in the timetable'}</span>
                </li>
              ))}
            </ul>
            {unmarked.length < unmarkedTotal && <p className={styles.small}>{`Showing the latest ${unmarked.length} of ${unmarkedTotal}.`}</p>}
          </>
        )}
      </div>
    </Card>
  );
}
