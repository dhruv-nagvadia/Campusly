import { useState } from 'react';
import type { CountRowDto, CountsDto } from '@/api/dto/substitutions';
import { Card, Checkbox, DataTable, EmptyState, type Column } from '@/components/ui';
import styles from '../log.module.css';

/** Words for the limits a teacher is at: always text, never colour alone. */
function notesOf(r: CountRowDto, rules: CountsDto['rules']): string[] {
  const out: string[] = [];
  if (r.exempt) out.push('Not asked for proxies');
  if (r.week > r.weekLimit) out.push('Over the weekly limit');
  else if (r.atLimit) out.push('At the weekly limit');
  if (r.today >= rules.maxPerDay) out.push('At the daily limit today');
  return out;
}

/** Flow 13e, screen E9, tab 1: proxies taken this week against the limits ("3 of 4"), with who is at a limit. */
export function ProxyCountsTab({ data }: { data: CountsDto }) {
  const [onlyBusy, setOnlyBusy] = useState(true);
  const rows = onlyBusy ? data.rows.filter((r) => r.week > 0 || r.month > 0) : data.rows;
  const caption = `Proxies taken in the week of ${data.weekText}`;

  const columns: Column<CountRowDto>[] = [
    {
      key: 'who',
      header: 'Teacher',
      cell: (r) => (
        <span className={styles.cell}>
          <strong>{r.name}</strong>
          <span className={styles.small}>{`${r.code} · ${r.designation}`}</span>
        </span>
      ),
    },
    { key: 'today', header: 'Today', cell: (r) => <span className={styles.num}>{r.today}</span> },
    { key: 'week', header: 'This week', cell: (r) => <span className={styles.num}>{r.weekText}</span> },
    { key: 'month', header: 'This month', cell: (r) => <span className={styles.num}>{r.month}</span> },
    {
      key: 'note',
      header: 'Note',
      cell: (r) => {
        const notes = notesOf(r, data.rules);
        return notes.length === 0 ? '-' : <span className={styles.cell}>{notes.map((n) => <span key={n}>{n}</span>)}</span>;
      },
    },
  ];

  return (
    <div className={styles.panel}>
      <p className={styles.muted}>{`Week of ${data.weekText} (Monday to Saturday). Limits: ${data.rules.maxPerDay} a day, ${data.rules.maxPerWeek} a week.`}</p>
      <Checkbox label="Only teachers who took a proxy this week or this month" checked={onlyBusy} onChange={(e) => setOnlyBusy(e.target.checked)} />
      {rows.length === 0 ? (
        <Card>
          <EmptyState title="No proxies have been taken yet this week or this month.">Clear the box above to see every teacher.</EmptyState>
        </Card>
      ) : (
        <Card padded={false} title="Teachers">
          <div className={styles.switcher}>
            <div className={styles.tableWide}>
              <DataTable caption={caption} columns={columns} rows={rows} rowKey={(r) => r.staffId} />
            </div>
            <ul className={styles.cards} aria-label={caption}>
              {rows.map((r) => {
                const notes = notesOf(r, data.rules);
                return (
                  <li key={r.staffId} className={styles.card}>
                    <span className={styles.cell}>
                      <strong>{r.name}</strong>
                      <span className={styles.small}>{`${r.code} · ${r.designation}`}</span>
                    </span>
                    <ul className={styles.facts}>
                      <li className={styles.fact}>
                        <span className={styles.small}>Today</span>
                        <span className={styles.factValue}>{r.today}</span>
                      </li>
                      <li className={styles.fact}>
                        <span className={styles.small}>This week</span>
                        <span className={styles.factValue}>{r.weekText}</span>
                      </li>
                      <li className={styles.fact}>
                        <span className={styles.small}>This month</span>
                        <span className={styles.factValue}>{r.month}</span>
                      </li>
                    </ul>
                    {notes.length > 0 && <span className={styles.small}>{notes.join('. ')}</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        </Card>
      )}
    </div>
  );
}
