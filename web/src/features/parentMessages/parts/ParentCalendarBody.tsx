import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CalendarItemType, ParentCalendarItemDto, ParentSchoolCalendarDto } from '@/api/dto/calendar';
import { Badge, Button, Card, EmptyState, IconButton, Select, Tabs } from '@/components/ui';
import { CHANGE_TAG_DAYS } from '@/domain/calendar';
import {
  closedWords,
  itemHeading,
  itemTypeLabel,
  ITEM_TYPE_TONES,
  monthName,
  monthOf,
  sortItems,
  TYPE_FILTERS,
  upcomingItems,
  weekdayShortDay,
} from '../../communication/parentCalendarText';
import styles from '../calendar.module.css';
import { ParentCalendarDaySheet } from './ParentCalendarDaySheet';
import { ParentCalendarGrid } from './ParentCalendarGrid';
import { ParentCalendarItemCard } from './ParentCalendarItemCard';

const ALL = 'all';
/** How many dates the "Coming up" strip lists. */
const UPCOMING = 3;

interface ParentCalendarBodyProps {
  data: ParentSchoolCalendarDto;
  /** The type filter of the address (`?type=`), or null for all types. */
  type: CalendarItemType | null;
  onMonth: (month: string | null) => void;
  onChild: (studentId: string | null) => void;
  onType: (type: CalendarItemType | null) => void;
}

/** Flow 14a-3, screen a17: the child chips, the month bar, the "Coming up" strip, the month grid, the list of dates and the day sheet. Read only. */
export function ParentCalendarBody({ data, type, onMonth, onChild, onType }: ParentCalendarBodyProps) {
  const [openDate, setOpenDate] = useState<string | null>(null);
  const kids = data.children;
  const child = kids.find((k) => k.studentId === data.childId) ?? null;
  const month = monthName(data.label);

  const visible = useMemo(() => sortItems(type ? data.items.filter((i) => i.type === type) : data.items), [data.items, type]);
  const byKey = useMemo(() => new Map(visible.map((i) => [i.key, i] as const)), [visible]);
  const upcoming = useMemo(() => upcomingItems(visible, data.today).slice(0, UPCOMING), [visible, data.today]);
  const groups = useMemo(() => {
    const first = data.days[0]?.date ?? '';
    const map = new Map<string, ParentCalendarItemDto[]>();
    for (const item of visible) {
      const at = item.from < first ? first : item.from;
      map.set(at, [...(map.get(at) ?? []), item]);
    }
    return [...map.entries()];
  }, [visible, data.days]);

  const openDay = openDate ? data.days.find((d) => d.date === openDate) : undefined;
  const todayMonth = monthOf(data.today);

  return (
    <div className={styles.stack}>
      {kids.length > 1 && (
        <Tabs
          label="Choose a child"
          items={[{ id: ALL, label: 'All children' }, ...kids.map((k) => ({ id: k.studentId, label: k.name }))]}
          value={child?.studentId ?? ALL}
          onChange={(id) => onChild(id === ALL ? null : id)}
        />
      )}
      <p className={styles.childLine}>
        {child || kids.length === 1 ? (
          <>
            <span className={styles.childName}>{(child ?? kids[0])?.name}</span>
            <span className={styles.muted}>{`Class ${(child ?? kids[0])?.divisionLabel}`}</span>
          </>
        ) : (
          <>
            <span className={styles.childName}>All children</span>
            <span className={styles.muted}>{kids.map((k) => `${k.name} · Class ${k.divisionLabel}`).join(', ')}</span>
          </>
        )}
      </p>

      <div className={styles.bar}>
        <div className={styles.barMonth}>
          <IconButton label="Previous month" icon={<ChevronLeft size={20} />} variant="secondary" disabled={!data.prev} onClick={() => data.prev && onMonth(data.prev)} />
          <h2 className={styles.monthTitle} aria-live="polite">
            {data.label}
          </h2>
          <IconButton label="Next month" icon={<ChevronRight size={20} />} variant="secondary" disabled={!data.next} onClick={() => data.next && onMonth(data.next)} />
        </div>
        <div className={styles.barTools}>
          <Select
            className={styles.typeSelect}
            label="Show"
            value={type ?? ALL}
            onChange={(e) => onType(e.target.value === ALL ? null : (e.target.value as CalendarItemType))}
            options={TYPE_FILTERS.map((f) => ({ value: f.value, label: f.label }))}
          />
          <Button variant="secondary" disabled={data.month === todayMonth} onClick={() => onMonth(null)}>
            Today
          </Button>
        </div>
      </div>

      <p className={styles.summary}>
        <span>{`School days this month: ${data.schoolDays}`}</span>
        {data.updates > 0 && <span className={styles.summaryChanged}>{`${data.updates} ${data.updates === 1 ? 'date' : 'dates'} changed in the last ${CHANGE_TAG_DAYS} days.`}</span>}
        {data.yearName && <span>{`Academic year ${data.yearName}`}</span>}
      </p>

      {upcoming.length > 0 && (
        <Card title="Coming up">
          <ul className={styles.upcoming} aria-label="Coming up">
            {upcoming.map((item) => (
              <li key={item.key} className={styles.upcomingRow}>
                <span className={styles.upcomingDate}>{item.from <= data.today ? 'Today' : weekdayShortDay(item.from)}</span>
                <span className={styles.upcomingTitle}>{itemHeading(item)}</span>
                <Badge tone={ITEM_TYPE_TONES[item.type]}>{itemTypeLabel(item.type)}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <ParentCalendarGrid label={data.label} firstWeekday={data.firstWeekday} today={data.today} days={data.days} items={byKey} onOpenDay={setOpenDate} />

      {visible.length === 0 ? (
        data.items.length === 0 ? (
          <EmptyState icon={CalendarDays} title={`Nothing is planned in ${month}.`}>
            When the school adds a date for your children’s classes, it shows here.
          </EmptyState>
        ) : (
          <EmptyState
            icon={CalendarDays}
            title={`Nothing of this type in ${month}.`}
            actions={
              <Button variant="secondary" onClick={() => onType(null)}>
                Show all types
              </Button>
            }
          />
        )
      ) : (
        <ul className={styles.dateList} aria-label="Dates this month">
          {groups.map(([date, items]) => {
            const day = data.days.find((d) => d.date === date);
            const closed = day ? closedWords(day) : '';
            return (
              <li key={date} className={styles.dateGroup}>
                <h3 className={styles.dateHeading}>
                  <button type="button" className={styles.dateButton} onClick={() => setOpenDate(date)}>
                    <span>{weekdayShortDay(date)}</span>
                    {date === data.today && <span className={styles.todayWord}>Today</span>}
                    {closed && <span className={styles.dateClosed}>{closed}</span>}
                  </button>
                </h3>
                <ul className={styles.cardList} aria-label={`Dates on ${weekdayShortDay(date)}`}>
                  {items.map((item) => (
                    <ParentCalendarItemCard key={item.key} item={item} />
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      )}

      {openDay && <ParentCalendarDaySheet day={openDay} items={openDay.itemKeys.map((k) => byKey.get(k)).filter((i): i is ParentCalendarItemDto => !!i)} onClose={() => setOpenDate(null)} />}
    </div>
  );
}
