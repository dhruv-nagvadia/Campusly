import type { CalendarDayDto, ParentCalendarItemDto } from '@/api/dto/calendar';
import { Button, Modal } from '@/components/ui';
import { closedWords, longDay } from '../../communication/parentCalendarText';
import styles from '../calendar.module.css';
import { ParentCalendarItemCard } from './ParentCalendarItemCard';

interface ParentCalendarDaySheetProps {
  day: CalendarDayDto;
  items: ParentCalendarItemDto[];
  onClose: () => void;
}

/** Flow 14a-3, screen a17: one day in a dialog: the date, whether the school is closed, and every item of the day as in the list. Closes with Esc. */
export function ParentCalendarDaySheet({ day, items, onClose }: ParentCalendarDaySheetProps) {
  const closed = closedWords(day);
  return (
    <Modal
      open
      onClose={onClose}
      title={longDay(day.date)}
      size="md"
      description={closed || undefined}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {items.length === 0 ? (
        <p className={styles.muted}>Nothing is planned on this day.</p>
      ) : (
        <ul className={styles.cardList} aria-label={`Dates on ${longDay(day.date)}`}>
          {items.map((item) => (
            <ParentCalendarItemCard key={item.key} item={item} headingLevel={3} />
          ))}
        </ul>
      )}
    </Modal>
  );
}
