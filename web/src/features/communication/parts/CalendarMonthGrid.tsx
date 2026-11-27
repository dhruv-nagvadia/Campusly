import { EyeOff } from 'lucide-react';
import type { CalendarDayDto, CalendarDayKind, CalendarItemDto, SchoolCalendarDto } from '@/api/dto/calendar';
import { cn } from '@/lib/cn';
import { DAY_KIND_WORD, itemName, LEGEND_KINDS, longDate, monthWeeks, TYPE_ICON, WEEKDAY_LONG, WEEKDAY_SHORT } from '../calendarStaffUi';
import styles from '../calendar.module.css';

const KIND_CLASS: Record<CalendarDayKind, string | undefined> = {
  working: undefined,
  half_day: styles.kindHalfDay,
  weekly_off: styles.kindWeeklyOff,
  holiday: styles.kindHoliday,
  no_teaching: styles.kindNoTeaching,
  outside_year: styles.kindOutside,
};

const MAX_CHIPS = 3;

interface Props {
  data: SchoolCalendarDto;
  byKey: Map<string, CalendarItemDto>;
  onItem: (item: CalendarItemDto) => void;
  onDay: (date: string) => void;
}

const kindWord = (d: CalendarDayDto): string => (d.kind === 'working' ? '' : (d.label ?? DAY_KIND_WORD[d.kind]));

function dayName(d: CalendarDayDto, count: number, today: string): string {
  const bits = [longDate(d.date)];
  if (d.date === today) bits.push('today');
  const w = kindWord(d);
  if (w) bits.push(w);
  bits.push(count === 0 ? 'nothing planned' : `${count} ${count === 1 ? 'item' : 'items'}`);
  return bits.join(', ');
}

/** The month: a table of days with up to three chips each (from 640), a compact strip of days on a phone, and the legend of the day kinds. */
export function CalendarMonthGrid({ data, byKey, onItem, onDay }: Props) {
  const weeks = monthWeeks(data.days, data.firstWeekday);
  const itemsOf = (d: CalendarDayDto): CalendarItemDto[] => d.itemKeys.flatMap((k) => byKey.get(k) ?? []);

  return (
    <>
      <div className={styles.gridWrap}>
        <table className={styles.grid}>
          <caption className="sr-only">{data.label}</caption>
          <thead>
            <tr>
              {WEEKDAY_SHORT.map((w, i) => (
                <th key={w} scope="col" abbr={WEEKDAY_LONG[i]}>
                  {w}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week, wi) => (
              <tr key={`${data.month}-${wi}`}>
                {week.map((d, di) => {
                  if (!d) return <td key={`e${di}`} className={cn(styles.cell, styles.kindOutside)} />;
                  const list = itemsOf(d);
                  const today = d.date === data.today;
                  const outside = d.kind === 'outside_year';
                  const word = kindWord(d);
                  return (
                    <td key={d.date} className={cn(styles.cell, KIND_CLASS[d.kind], today && styles.today)}>
                      <div className={styles.cellInner}>
                        {outside ? (
                          <span className={styles.dayButton}>
                            <span className={styles.dayNum}>{d.day}</span>
                          </span>
                        ) : (
                          <button type="button" className={styles.dayButton} aria-label={dayName(d, list.length, data.today)} aria-current={today ? 'date' : undefined} onClick={() => onDay(d.date)}>
                            <span className={styles.dayNum} aria-hidden="true">
                              {d.day}
                            </span>
                            {word && (
                              <span className={styles.kindLabel} aria-hidden="true">
                                {word}
                              </span>
                            )}
                          </button>
                        )}
                        {list.length > 0 && (
                          <ul className={styles.chips}>
                            {list.slice(0, MAX_CHIPS).map((item, idx) => {
                              const Icon = TYPE_ICON[item.type];
                              const hidden = item.source !== 'deadline' && !item.shown;
                              return (
                                <li key={item.key} className={idx > 0 ? styles.chipExtra : undefined}>
                                  <button
                                    type="button"
                                    className={cn(styles.chip, hidden && styles.chipHidden, item.status === 'cancelled' && styles.chipCancelled)}
                                    aria-label={itemName(item)}
                                    title={itemName(item)}
                                    onClick={() => onItem(item)}
                                  >
                                    <Icon size={12} aria-hidden="true" className={styles.chipIcon} />
                                    <span className={styles.chipTitle}>{item.title}</span>
                                    {hidden && <EyeOff size={12} aria-hidden="true" className={styles.chipIcon} />}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                        {list.length > MAX_CHIPS && (
                          <button type="button" className={cn(styles.more, styles.moreWide)} onClick={() => onDay(d.date)}>
                            {`+${list.length - MAX_CHIPS} more`}
                          </button>
                        )}
                        {list.length > 1 && (
                          <button type="button" className={cn(styles.more, styles.moreNarrow)} onClick={() => onDay(d.date)}>
                            {`+${list.length - 1} more`}
                          </button>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={styles.strip} role="group" aria-label={`${data.label}, days with items are marked`}>
        {WEEKDAY_SHORT.map((w, i) => (
          <span key={w} className={styles.stripHead} aria-hidden="true" title={WEEKDAY_LONG[i]}>
            {w.slice(0, 1)}
          </span>
        ))}
        {weeks.flat().map((d, i) => {
          if (!d) return <span key={`s${i}`} className={styles.stripEmpty} />;
          if (d.kind === 'outside_year')
            return (
              <span key={d.date} className={cn(styles.stripDay, styles.kindOutside)} aria-hidden="true">
                {d.day}
              </span>
            );
          const count = d.itemKeys.length;
          const today = d.date === data.today;
          return (
            <button
              key={d.date}
              type="button"
              className={cn(styles.stripDay, KIND_CLASS[d.kind], today && styles.today)}
              aria-label={dayName(d, count, data.today)}
              aria-current={today ? 'date' : undefined}
              onClick={() => onDay(d.date)}
            >
              <span>{d.day}</span>
              {count > 0 ? <span className={styles.dot} aria-hidden="true" /> : <span className={styles.dotSpace} aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      <ul className={styles.legend} aria-label="What the colours of the days mean">
        {LEGEND_KINDS.map((k) => (
          <li key={k}>
            <span className={cn(styles.swatch, KIND_CLASS[k])} aria-hidden="true" />
            {DAY_KIND_WORD[k]}
          </li>
        ))}
        <li>
          <span className={cn(styles.swatch, styles.swatchToday)} aria-hidden="true" />
          Today
        </li>
      </ul>
    </>
  );
}
