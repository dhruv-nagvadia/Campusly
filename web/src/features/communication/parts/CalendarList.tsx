import type { CalendarItemDto } from '@/api/dto/calendar';
import { dateHeading } from '../calendarStaffUi';
import styles from '../calendar.module.css';
import { CalendarItemRow } from './CalendarItemRow';

interface Props {
  schoolId: string;
  groups: { date: string; items: CalendarItemDto[] }[];
  onOpen: (item: CalendarItemDto) => void;
  onPublish: (item: CalendarItemDto) => void;
  publishingKey: string | null;
}

/** Items grouped by date: a date heading, then one row per item (the List view, and the list under the strip on a phone). */
export function CalendarList({ schoolId, groups, onOpen, onPublish, publishingKey }: Props) {
  return (
    <div className={styles.listCard}>
      {groups.map((g) => (
        <section key={g.date} className={styles.dateGroup} aria-label={dateHeading(g.date)}>
          <h3 className={styles.dateHeading}>{dateHeading(g.date)}</h3>
          <ul className={styles.items}>
            {g.items.map((i) => (
              <CalendarItemRow key={i.key} schoolId={schoolId} item={i} onOpen={onOpen} onPublish={onPublish} publishing={publishingKey === i.key} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
