import { ArrowRight } from 'lucide-react';
import type { ParentCalendarItemDto } from '@/api/dto/calendar';
import { Badge, ButtonLink } from '@/components/ui';
import { cn } from '@/lib/cn';
import { itemHeading, itemTypeLabel, ITEM_TYPE_TONES, rangeText, shortDay } from '../../communication/parentCalendarText';
import styles from '../calendar.module.css';
import { ANSWER_MARKERS } from './formHelpers';
import { circularPath } from './paths';

/**
 * Flow 14a-3, screen a17: one date of the family's calendar, as a card (the list and the day sheet draw the same card). The type, the "Date changed" and
 * "Cancelled" tags and the answer state are words as well as colours. A linked circular is a button; a closing date opens its form. Text only, no HTML.
 */
export function ParentCalendarItemCard({ item, headingLevel = 4 }: { item: ParentCalendarItemDto; /** 3 inside the day sheet, 4 under the date headings of the list. */ headingLevel?: 3 | 4 }) {
  const Heading = headingLevel === 3 ? 'h3' : 'h4';
  const cancelled = item.status === 'cancelled';
  const circular = item.circular;
  const circularLink = item.type === 'deadline' ? (item.href ?? (circular ? circularPath(circular.id) : null)) : circular ? circularPath(circular.id) : null;
  const marker = circular?.answerState ? ANSWER_MARKERS[circular.answerState] : null;
  return (
    <li className={cn(styles.card, cancelled && styles.cardCancelled)}>
      <div className={styles.cardHead}>
        <Heading className={cn(styles.cardTitle, cancelled && styles.struck)}>{itemHeading(item)}</Heading>
        <span className={styles.tags}>
          <Badge tone={ITEM_TYPE_TONES[item.type]}>{itemTypeLabel(item.type)}</Badge>
          {cancelled && <Badge tone="danger">Cancelled</Badge>}
          {!cancelled && item.change?.kind === 'moved' && <Badge tone="warning">Date changed</Badge>}
        </span>
      </div>
      <p className={styles.cardMeta}>{item.type === 'deadline' ? `Closes on ${shortDay(item.from)}` : rangeText(item.from, item.to)}</p>
      {item.forLabel && <p className={styles.forLabel}>{`For ${item.forLabel}`}</p>}
      {item.note && <p className={styles.cardNote}>{item.note}</p>}
      {item.change && <p className={styles.changeText}>{item.change.text}</p>}
      {circular && (
        <div className={styles.cardLinked}>
          {item.type !== 'deadline' && <p className={styles.cardMeta}>{`Linked: ${circular.title}`}</p>}
          <span className={styles.tags}>
            {marker && <Badge tone={marker.tone}>{marker.word}</Badge>}
            {circular.tag && <Badge tone="warning">{circular.tag}</Badge>}
            {marker && circular.answerState !== 'closed' && circular.answerState !== 'answered' && circular.closesOn && item.type !== 'deadline' && (
              <span className={styles.small}>{`Closes on ${shortDay(circular.closesOn)}`}</span>
            )}
          </span>
        </div>
      )}
      {circularLink && (
        <div className={styles.cardActions}>
          <ButtonLink to={circularLink} variant="secondary" size="sm" iconRight={<ArrowRight size={14} aria-hidden="true" />}>
            Open the circular
          </ButtonLink>
        </div>
      )}
    </li>
  );
}
