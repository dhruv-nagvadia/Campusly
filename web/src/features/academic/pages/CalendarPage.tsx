import { useParams } from 'react-router-dom';
import type { YearDto } from '@/api/dto/academic';
import { useGetYearQuery } from '@/api/endpoints/academic';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, ButtonLink, PageHeader } from '@/components/ui';
import { addDaysIso, addMonthsIso, dayKindOf, daysBetween, monthStart, weekdayOf } from '@/domain/academic';
import { MONTH_NAMES } from '@/domain/school';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { YearBadge } from '../parts/YearBadge';
import styles from '../academic.module.css';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Flow 6, screen 8: The year as a calendar, month by month: weekly offs, holidays and events. */
export function CalendarPage() {
  const { schoolId } = useSchoolArea();
  const { yearId = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetYearQuery({ schoolId, yearId });
  useDocumentTitle(data ? `Calendar ${data.name}` : 'Calendar');
  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && <Calendar year={data} />}
      </QueryState>
    </div>
  );
}

function monthsOf(year: YearDto): string[] {
  const out: string[] = [];
  let m = monthStart(year.start);
  while (m <= year.end) {
    out.push(m);
    m = addMonthsIso(m, 1);
  }
  return out;
}

function Calendar({ year }: { year: YearDto }) {
  const { schoolId, isTrust } = useSchoolArea();
  const holidays = new Map(year.holidays.map((h) => [h.date, h]));
  const events = new Map(year.events.map((e) => [e.date, e]));

  return (
    <>
      <PageHeader
        title={`Calendar ${year.name}`}
        subtitle={
          <span className={styles.inline}>
            {year.schoolName}
            <YearBadge status={year.status} reopened={year.reopened} />
          </span>
        }
        breadcrumb={[
          ...(isTrust ? [{ label: 'Schools', to: '/schools' }, { label: year.schoolName, to: `/schools/${schoolId}` }] : []),
          { label: 'Academic years', to: `/schools/${schoolId}/years` },
          { label: year.name, to: `/schools/${schoolId}/years/${year.id}` },
          { label: 'Calendar' },
        ]}
        actions={
          <ButtonLink variant="secondary" to={`/schools/${schoolId}/years/${year.id}`}>
            Holidays and events
          </ButtonLink>
        }
      />
      {year.readOnlyReason && <Alert tone="info">{year.readOnlyReason}</Alert>}

      <ul className={styles.legend} aria-label="Legend">
        <li>
          <span className={cn(styles.swatch, styles.dayOff)} />
          Weekly off
        </li>
        <li>
          <span className={cn(styles.swatch, styles.dayHoliday)} />
          Holiday
        </li>
        <li>
          <span className={cn(styles.swatch, styles.dayEvent)} />
          Event
        </li>
        <li>
          <span className={cn(styles.swatch, styles.dayNoTeaching)} />
          No teaching
        </li>
      </ul>

      <div className={styles.months}>
        {monthsOf(year).map((m) => {
          const days = daysBetween(m, addMonthsIso(m, 1));
          const lead = weekdayOf(m);
          const month = Number(m.slice(5, 7));
          return (
            <section key={m} className={styles.month} aria-label={`${MONTH_NAMES[month - 1]} ${m.slice(0, 4)}`}>
              <h2 className={styles.monthTitle}>
                {MONTH_NAMES[month - 1]} {m.slice(0, 4)}
              </h2>
              <ol className={styles.grid} aria-hidden="true">
                {WEEKDAYS.map((d, i) => (
                  <li key={i} className={styles.weekday}>
                    {d}
                  </li>
                ))}
              </ol>
              <ol className={styles.grid}>
                {Array.from({ length: lead }, (_, i) => (
                  <li key={`lead-${i}`} className={cn(styles.day, styles.dayOutside)} aria-hidden="true" />
                ))}
                {Array.from({ length: days }, (_, i) => {
                  const date = addDaysIso(m, i);
                  const inside = date >= year.start && date <= year.end;
                  const holiday = holidays.get(date);
                  const event = events.get(date);
                  const off = dayKindOf(date, year.workingDays, year.saturdayRule);
                  const note = holiday ? `Holiday: ${holiday.name}` : event ? `${event.noTeaching ? 'No teaching' : 'Event'}: ${event.name}` : off.kind === 'weekly_off' ? off.label : off.half ? 'Half day' : '';
                  return (
                    <li
                      key={date}
                      className={cn(
                        styles.day,
                        !inside && styles.dayOutside,
                        inside && off.kind === 'weekly_off' && styles.dayOff,
                        inside && event && (event.noTeaching ? styles.dayNoTeaching : styles.dayEvent),
                        inside && holiday && styles.dayHoliday,
                      )}
                      title={note || undefined}
                      aria-label={inside ? `${Number(date.slice(8, 10))} ${MONTH_NAMES[month - 1]}${note ? `, ${note}` : ''}` : undefined}
                    >
                      {Number(date.slice(8, 10))}
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
    </>
  );
}
