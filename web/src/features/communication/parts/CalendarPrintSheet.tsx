import type { CalendarItemDto, SchoolCalendarDto } from '@/api/dto/calendar';
import { DAY_KIND_WORD, dateHeading, groupByDate, ITEM_TYPE_LABELS, monthWeeks, rangeText, WEEKDAY_SHORT } from '../calendarStaffUi';
import styles from '../calendarPrint.module.css';

interface Props {
  data: SchoolCalendarDto;
  byKey: Map<string, CalendarItemDto>;
  schoolName: string;
}

/** The A4 landscape sheet of the month in view: school name, heading, the grid with the item titles, then the list. Hidden on screen; the only thing printed. */
export function CalendarPrintSheet({ data, byKey, schoolName }: Props) {
  const weeks = monthWeeks(data.days, data.firstWeekday);
  const groups = groupByDate(data.items, data.month);
  return (
    <section className={styles.sheet} aria-hidden="true">
      <header className={styles.head}>
        <span>{schoolName}</span>
        <h1 className={styles.title}>{`School calendar ${data.label}`}</h1>
        <span>{`Academic year ${data.yearName}`}</span>
      </header>
      <table className={styles.grid}>
        <thead>
          <tr>
            {WEEKDAY_SHORT.map((w) => (
              <th key={w}>{w}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, wi) => (
            <tr key={wi}>
              {week.map((d, di) => (
                <td key={d?.date ?? `e${di}`} className={styles.cell}>
                  {d && (
                    <>
                      <strong>{d.day}</strong>
                      {d.kind !== 'working' && <span className={styles.kind}>{d.label ?? DAY_KIND_WORD[d.kind]}</span>}
                      {d.itemKeys.map((k) => {
                        const i = byKey.get(k);
                        return i ? (
                          <span key={k} className={i.status === 'cancelled' ? styles.struck : undefined}>
                            {i.title}
                          </span>
                        ) : null;
                      })}
                    </>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {groups.map((g) => (
        <div key={g.date} className={styles.group}>
          <strong>{dateHeading(g.date)}</strong>
          <ul className={styles.list}>
            {g.items.map((i) => (
              <li key={i.key}>
                {`${i.title} (${ITEM_TYPE_LABELS[i.type]}, ${rangeText(i.from, i.to)}, ${i.classLabel}${i.status === 'cancelled' ? ', cancelled' : ''}${i.source !== 'deadline' && !i.shown ? ', not shown to parents' : ''})`}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
