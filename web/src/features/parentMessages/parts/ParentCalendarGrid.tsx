import { Activity, BellRing, CalendarDays, FileText, Flag, Users, type LucideIcon } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import type { CalendarDayDto, CalendarItemType, ParentCalendarItemDto } from '@/api/dto/calendar';
import { cn } from '@/lib/cn';
import { closedShort, closedWords, dayCellName, isClosed } from '../../communication/parentCalendarText';
import styles from '../calendar.module.css';

const WEEKDAYS = [
  { short: 'Sun', long: 'Sunday' },
  { short: 'Mon', long: 'Monday' },
  { short: 'Tue', long: 'Tuesday' },
  { short: 'Wed', long: 'Wednesday' },
  { short: 'Thu', long: 'Thursday' },
  { short: 'Fri', long: 'Friday' },
  { short: 'Sat', long: 'Saturday' },
];

const TYPE_ICONS: Record<CalendarItemType, LucideIcon> = {
  holiday: Flag,
  exam: FileText,
  ptm: Users,
  event: CalendarDays,
  activity: Activity,
  deadline: BellRing,
};

const CHIP_CLASS: Record<CalendarItemType, string | undefined> = {
  holiday: styles.chipHoliday,
  exam: styles.chipExam,
  ptm: styles.chipPtm,
  event: styles.chipEvent,
  activity: styles.chipActivity,
  deadline: styles.chipDeadline,
};

interface ParentCalendarGridProps {
  /** "October 2026" */
  label: string;
  firstWeekday: number;
  today: string;
  days: CalendarDayDto[];
  /** The items of the month that pass the filter, by `key`. */
  items: ReadonlyMap<string, ParentCalendarItemDto>;
  onOpenDay: (date: string) => void;
}

/**
 * Flow 14a-3, screen a17: the month as a grid (7 columns, Sunday first). Closed days are named and hatched, not only coloured; a day with items shows up
 * to two chips (one on a tablet) and "+n". On a phone a cell is the day number, a dot when something is planned and the closed-day word. Arrow keys move
 * between days, Enter opens the day sheet.
 */
export function ParentCalendarGrid({ label, firstWeekday, today, days, items, onOpenDay }: ParentCalendarGridProps) {
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const firstInYear = days.find((d) => d.kind !== 'outside_year')?.date ?? days[0]?.date ?? '';
  const [picked, setPicked] = useState<string | null>(null);
  const stop = picked && days.some((d) => d.date === picked) ? picked : days.some((d) => d.date === today) ? today : firstInYear;

  const cells: (CalendarDayDto | null)[] = [...Array<null>(firstWeekday).fill(null), ...days];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (CalendarDayDto | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  const move = (e: KeyboardEvent, index: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? 7 : e.key === 'ArrowUp' ? -7 : e.key === 'Home' ? -(index % 7) : e.key === 'End' ? 6 - (index % 7) : 0;
    if (step === 0) return;
    e.preventDefault();
    const target = days[Math.min(days.length - 1, Math.max(0, index + step))];
    if (!target) return;
    setPicked(target.date);
    refs.current.get(target.date)?.focus();
  };

  return (
    <div role="grid" aria-label={label} className={styles.grid}>
      <div role="row" className={styles.weekRow}>
        {WEEKDAYS.map((w) => (
          <div key={w.long} role="columnheader" aria-label={w.long} className={styles.weekday}>
            <span aria-hidden="true">{w.short}</span>
          </div>
        ))}
      </div>
      {weeks.map((week, wi) => (
        <div role="row" className={styles.weekRow} key={wi}>
          {week.map((day, ci) => {
            if (!day) return <div role="gridcell" aria-hidden="true" className={cn(styles.cell, styles.cellBlank)} key={ci} />;
            const mine = day.itemKeys.map((k) => items.get(k)).filter((i): i is ParentCalendarItemDto => !!i);
            const isToday = day.date === today;
            const outside = day.kind === 'outside_year';
            const words = closedWords(day);
            const index = days.indexOf(day);
            return (
              <div role="gridcell" className={cn(styles.cell, isClosed(day.kind) && styles.cellClosed, outside && styles.cellOutside, isToday && styles.cellToday)} key={day.date}>
                <button
                  type="button"
                  ref={(el) => {
                    if (el) refs.current.set(day.date, el);
                    else refs.current.delete(day.date);
                  }}
                  className={styles.cellButton}
                  tabIndex={day.date === stop ? 0 : -1}
                  aria-label={dayCellName(day.date, day, mine.length, isToday)}
                  aria-current={isToday ? 'date' : undefined}
                  aria-disabled={outside || undefined}
                  onClick={() => !outside && onOpenDay(day.date)}
                  onFocus={() => setPicked(day.date)}
                  onKeyDown={(e) => move(e, index)}
                >
                  <span className={styles.dayNumber}>{day.day}</span>
                  {words && (
                    <>
                      <span className={cn(styles.closedWord, styles.onlyPhone)} aria-hidden="true">
                        {closedShort(day.kind)}
                      </span>
                      <span className={cn(styles.closedWord, styles.fromTablet)} aria-hidden="true">
                        {words}
                      </span>
                    </>
                  )}
                  {mine.length > 0 && <span className={styles.dot} aria-hidden="true" />}
                  {mine.length > 0 && (
                    <span className={styles.chips} aria-hidden="true">
                      {mine.slice(0, 2).map((item, i) => {
                        const Icon = TYPE_ICONS[item.type];
                        const cancelled = item.status === 'cancelled';
                        return (
                          <span key={item.key} className={cn(styles.chip, cancelled ? styles.chipCancelled : CHIP_CLASS[item.type], i === 1 && styles.chipSecond)}>
                            <Icon size={12} aria-hidden="true" className={styles.chipIcon} />
                            <span className={cn(styles.chipText, cancelled && styles.struck)}>{item.title}</span>
                            {cancelled ? <span className={styles.chipTag}>Cancelled</span> : item.change?.kind === 'moved' ? <span className={styles.chipTag}>Changed</span> : null}
                          </span>
                        );
                      })}
                      {mine.length > 1 && <span className={cn(styles.more, styles.moreTablet)}>{`+${mine.length - 1}`}</span>}
                      {mine.length > 2 && <span className={cn(styles.more, styles.moreDesktop)}>{`+${mine.length - 2}`}</span>}
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
