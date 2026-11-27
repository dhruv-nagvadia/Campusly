import { ChevronRight, IndianRupee } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useGetCollectionDashboardQuery } from '@/api/endpoints/collection';
import { Card, Skeleton } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatPaise } from '@/lib/format';
import { Failed } from './DashStates';
import styles from './dashboard.module.css';

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "₹1.2L", "₹45K", "₹800": short rupee labels for the chart axis (amounts in paise). */
function shortRupees(paise: number): string {
  const r = paise / 100;
  if (r >= 100_000) return `₹${(r / 100_000).toFixed(r >= 1_000_000 ? 0 : 1).replace(/\.0$/, '')}L`;
  if (r >= 1_000) return `₹${Math.round(r / 1_000)}K`;
  return `₹${Math.round(r)}`;
}

/** A round top for the axis: 1, 2 or 5 times a power of ten, at least the highest bar. */
function niceMax(paise: number): number {
  if (paise <= 0) return 100_000;
  const p = 10 ** Math.floor(Math.log10(paise));
  for (const m of [1, 2, 5, 10]) if (m * p >= paise) return m * p;
  return 10 * p;
}

/** Principal Home: money collected on each of the last 7 days, then the year's collected, billed and overdue. */
export function FeeCollectionCard({ schoolId }: { schoolId: string }) {
  const { data, isLoading, isError, refetch } = useGetCollectionDashboardQuery({ schoolId });
  const days = data?.lastDays ?? [];
  const top = niceMax(Math.max(0, ...days.map((d) => d.amount)));
  const week = days.reduce((s, d) => s + d.amount, 0);

  return (
    <Card
      icon={IndianRupee}
      tone="accent"
      title="Fee collection"
      actions={
        <Link to="/school/collection" aria-label="Open fee collection" className={styles.headerLink}>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
      }
    >
      {isLoading ? (
        <Skeleton lines={5} />
      ) : isError || !data ? (
        <Failed what="Fee collection" onRetry={() => void refetch()} />
      ) : (
        <div className={styles.stack}>
          <div>
            <p className={styles.bigLine}>
              <span className="tabular">{formatPaise(week)}</span>
            </p>
            <p className={styles.muted}>Collected in the last 7 days</p>
          </div>
          <div className={styles.chart} aria-hidden="true">
            <div className={styles.axis}>
              <span>{shortRupees(top)}</span>
              <span>{shortRupees(top / 2)}</span>
              <span>₹0</span>
            </div>
            <div className={styles.bars}>
              {days.map((d, i) => {
                const pct = Math.round((d.amount / top) * 100);
                const isToday = i === days.length - 1;
                return (
                  <div key={d.date} className={styles.barCol}>
                    <div className={styles.barTrack}>
                      <div className={cn(styles.bar, isToday && styles.barToday)} ref={(el) => el?.style.setProperty('--bar', `${pct}%`)} />
                    </div>
                    <span className={styles.barLabel}>{isToday ? 'Today' : WEEKDAY[new Date(`${d.date}T00:00:00`).getDay()]}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <table className="sr-only">
            <caption>Fee collection, last 7 days</caption>
            <tbody>
              {days.map((d) => (
                <tr key={d.date}>
                  <th scope="row">{d.date}</th>
                  <td>{formatPaise(d.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className={styles.totals}>
            <div>
              <dt>Collected (this year)</dt>
              <dd className="tabular">{formatPaise(data.thisYear.collected)}</dd>
            </div>
            <div>
              <dt>Billed (this year)</dt>
              <dd className="tabular">{formatPaise(data.thisYear.billed)}</dd>
            </div>
            <div>
              <dt>Overdue</dt>
              <dd className={cn('tabular', data.overdue.amount > 0 && styles.danger)}>{formatPaise(data.overdue.amount)}</dd>
              {data.overdue.students > 0 && <dd className={styles.small}>{`${data.overdue.students} students`}</dd>}
            </div>
          </dl>
        </div>
      )}
    </Card>
  );
}
