import { useState } from 'react';
import type { WeekViewDto } from '@/api/dto/timetable';
import { Alert, Badge, Button, EmptyState, ProgressBar } from '@/components/ui';
import { TT_DAY_LABELS, rangeText } from '@/domain/timetable';
import { cn } from '@/lib/cn';
import styles from '../timetable.module.css';

/** Flow 7, screens 15 and 16: The week of one teacher or one room: days across, times down, read only. */
export function WeekGrid({ view, empty }: { view: WeekViewDto; empty: string }) {
  const alternate = view.weeks.includes('A');
  const [week, setWeek] = useState<'A' | 'B'>('A');
  const cells = view.cells.filter((c) => !alternate || c.week === 'both' || c.week === week);

  return (
    <div className={styles.stack}>
      {view.load && (
        <div className={styles.tight}>
          <span>
            <strong>{view.load.periods}</strong> of {view.load.limit} periods a week
          </span>
          <ProgressBar value={view.load.periods} max={view.load.limit} label="Periods taught" />
        </div>
      )}
      {view.elsewhere.length > 0 && <Alert tone="info">Also teaches at {view.elsewhere.join(', ')}. A period here is refused when the same time is taken there.</Alert>}
      {alternate && (
        <div className={styles.weekTabs} role="group" aria-label="Week">
          {(['A', 'B'] as const).map((w) => (
            <Button key={w} size="sm" variant={week === w ? 'primary' : 'secondary'} onClick={() => setWeek(w)} aria-pressed={week === w}>
              Week {w}
            </Button>
          ))}
        </div>
      )}
      {cells.length === 0 ? (
        <EmptyState title="Nothing placed yet.">{empty}</EmptyState>
      ) : (
        <>
          <div className={styles.gridOnly}>
            <table className={styles.grid}>
              <caption className="sr-only">{view.title}</caption>
              <thead>
                <tr>
                  <th scope="col" className={styles.gridHead}>
                    Time
                  </th>
                  {view.days.map((d) => (
                    <th key={d} scope="col">
                      {TT_DAY_LABELS[d]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {view.rows.map((r) => (
                  <tr key={r.key}>
                    <th scope="row" className={styles.gridHead}>
                      {r.start}
                      <small>{r.end}</small>
                    </th>
                    {view.days.map((d) => {
                      const here = cells.filter((c) => c.day === d && c.slot === r.key);
                      return (
                        <td key={d}>
                          <div className={cn(styles.cell, here.length > 0 ? styles.cellFilled : styles.cellOff)}>
                            {here.length === 0 ? (
                              <span className={styles.cellEmptyText}>-</span>
                            ) : (
                              here.map((c, i) => (
                                <span key={i}>
                                  <span className={styles.cellSubject}>
                                    {c.proxy && <Badge tone="info">Proxy</Badge>} {c.text}
                                  </span>
                                  {c.detail && <span className={styles.cellSub}>{c.detail}</span>}
                                </span>
                              ))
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
          <div className={styles.dayOnly}>
            {view.days.map((d) => {
              const today = cells.filter((c) => c.day === d).sort((a, b) => a.start.localeCompare(b.start));
              return (
                <section key={d} className={styles.tight} aria-label={TT_DAY_LABELS[d]}>
                  <strong>{TT_DAY_LABELS[d]}</strong>
                  {today.length === 0 ? (
                    <span className={styles.small}>Nothing placed.</span>
                  ) : (
                    today.map((c, i) => (
                      <div key={i} className={styles.daySlot}>
                        <span className={styles.daySlotHead}>{rangeText(c.start, c.end)}</span>
                        <div className={cn(styles.cell, styles.cellFilled)}>
                          <span className={styles.cellSubject}>
                            {c.proxy && <Badge tone="info">Proxy</Badge>} {c.text}
                          </span>
                          {c.detail && <span className={styles.cellSub}>{c.detail}</span>}
                        </div>
                      </div>
                    ))
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
