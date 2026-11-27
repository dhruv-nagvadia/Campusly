import { Link } from 'react-router-dom';
import type { CalendarItemDto } from '@/api/dto/calendar';
import { Badge, Button } from '@/components/ui';
import { CALENDAR_SOURCE_LABELS } from '@/domain/calendar';
import { cn } from '@/lib/cn';
import { ITEM_TYPE_LABELS, itemTarget, rangeText, shortDate, TYPE_ICON } from '../calendarStaffUi';
import styles from '../calendar.module.css';

interface Props {
  schoolId: string;
  item: CalendarItemDto;
  onOpen: (item: CalendarItemDto) => void;
  /** Shown for a Flow 6 row with no entry when the person may show it. */
  onPublish: (item: CalendarItemDto) => void;
  publishing: boolean;
}

/** One item of the calendar in the list and in the day sheet: title, chips, dates, classes and every line that explains its state (a15, section 9). */
export function CalendarItemRow({ schoolId, item, onOpen, onPublish, publishing }: Props) {
  const Icon = TYPE_ICON[item.type];
  const cancelled = item.status === 'cancelled';
  const target = itemTarget(item);
  const deadline = item.source === 'deadline';
  const closes = item.circular?.closesOn ?? item.to;
  const copy = item.source !== 'own' && !deadline;

  const title = (
    <>
      <Icon size={16} aria-hidden="true" />
      <span className={cn(cancelled && styles.struck)}>{item.title}</span>
    </>
  );

  return (
    <li className={styles.item}>
      <div className={styles.itemHead}>
        {target.kind === 'link' ? (
          <Link className={styles.link} to={target.href}>
            {title}
          </Link>
        ) : (
          <button type="button" className={styles.itemTitle} onClick={() => onOpen(item)}>
            {title}
          </button>
        )}
        <div className={styles.itemBadges}>
          <Badge tone="accent">{ITEM_TYPE_LABELS[item.type]}</Badge>
          {item.holidayKind && <Badge>{item.holidayKind}</Badge>}
          {!deadline && <Badge tone={item.shown ? 'success' : 'neutral'}>{item.shown ? 'Shown to parents' : 'Not shown to parents'}</Badge>}
          {cancelled && <Badge tone="danger">Cancelled</Badge>}
        </div>
      </div>

      <p className={styles.muted}>
        {deadline ? `Closes ${shortDate(closes)}` : `${rangeText(item.from, item.to)} · ${item.classLabel}`}
        {item.series ? ` · ${item.series.text}` : ''}
      </p>

      {cancelled && item.change && item.change.kind === 'cancelled' && <p className={cn(styles.muted, styles.danger)}>{item.change.text}</p>}
      {!cancelled && item.change && <p className={styles.muted}>{`Date changed: ${item.change.text}`}</p>}
      {item.noTeaching && <p className={styles.small}>No teaching on this day</p>}
      {item.type === 'holiday' && item.source === 'own' && <p className={styles.small}>Display only: attendance and the timetable do not change.</p>}
      {copy && <p className={styles.small}>{CALENDAR_SOURCE_LABELS[item.source]}</p>}
      {item.note && <p className={styles.small}>{item.note}</p>}
      {item.circular && !deadline && (
        <p className={styles.small}>
          <Link className={styles.link} to={`/schools/${schoolId}/circulars/${item.circular.id}`}>
            {`${item.circular.number} ${item.circular.title}`}
          </Link>
          {item.circular.tag ? ` (${item.circular.tag})` : ''}
        </p>
      )}

      {(item.can.publish || (deadline && item.href)) && (
        <div className={styles.itemActions}>
          {item.can.publish && (
            <Button size="sm" variant="secondary" loading={publishing} onClick={() => onPublish(item)}>
              Show to parents
            </Button>
          )}
          {deadline && item.href && (
            <Link className={styles.link} to={item.href}>
              Results
            </Link>
          )}
        </div>
      )}
    </li>
  );
}
