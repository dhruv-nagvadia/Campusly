import type { CalendarDayDto, CalendarItemDto } from '@/api/dto/calendar';
import { Button, Modal } from '@/components/ui';
import { DAY_KIND_WORD, dateHeading } from '../calendarStaffUi';
import styles from '../calendar.module.css';
import { CalendarItemRow } from './CalendarItemRow';

interface Props {
  schoolId: string;
  day: CalendarDayDto;
  items: CalendarItemDto[];
  canAdd: boolean;
  onOpen: (item: CalendarItemDto) => void;
  onPublish: (item: CalendarItemDto) => void;
  publishingKey: string | null;
  onAdd: () => void;
  onClose: () => void;
}

/** The day sheet: the date, what kind of day it is and every item of the day (a15, section 10). */
export function CalendarDaySheet({ schoolId, day, items, canAdd, onOpen, onPublish, publishingKey, onAdd, onClose }: Props) {
  const kind = day.kind === 'working' ? 'School day' : (day.label ?? DAY_KIND_WORD[day.kind]);
  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={dateHeading(day.date)}
      description={kind}
      footer={
        <>
          {canAdd && (
            <Button variant="secondary" onClick={onAdd}>
              Add to the calendar
            </Button>
          )}
          <Button onClick={onClose}>Close</Button>
        </>
      }
    >
      {items.length === 0 ? (
        <p className={styles.muted}>Nothing is planned on this day.</p>
      ) : (
        <ul className={styles.items}>
          {items.map((i) => (
            <CalendarItemRow
              key={i.key}
              schoolId={schoolId}
              item={i}
              onOpen={(it) => {
                onClose();
                onOpen(it);
              }}
              onPublish={onPublish}
              publishing={publishingKey === i.key}
            />
          ))}
        </ul>
      )}
    </Modal>
  );
}
