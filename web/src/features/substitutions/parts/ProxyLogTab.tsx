import { Download, History } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { LogRowDto } from '@/api/dto/substitutions';
import { useExportProxyLogMutation, useGetProxyLogQuery } from '@/api/endpoints/substitutions';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, DataTable, EmptyState, Select, TextField, useToast, type BadgeTone, type Column } from '@/components/ui';
import { BOARD_DAYS_AHEAD, type SubStatus } from '@/domain/substitution';
import { monthFirst, monthOf } from '@/domain/staffAttendance';
import { addDays, istDay } from '../../fees/parts/today';
import { downloadText } from '../../staff/importFile';
import styles from '../log.module.css';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATUS_TONE: Record<SubStatus, BadgeTone> = { Assigned: 'success', 'Needs attention': 'warning', Removed: 'neutral' };

const validDate = (v: string | null): string | undefined => (v && DATE_RE.test(v) ? v : undefined);

/** The cover as two lines: who or what covers, then what kind of cover it is. */
function coverLines(r: LogRowDto): { main: string; sub: string | null } {
  if (r.cover === 'Teacher') return { main: r.substituteName ?? 'No teacher', sub: 'Teacher' };
  return { main: r.cover, sub: r.substituteName ? `With ${r.substituteName}` : null };
}

interface Props {
  schoolId: string;
  /** Teachers for the filter, from the counts of the week. */
  teachers: { id: string; name: string }[];
}

/** Flow 13e, screen E9, tab 2: every substitution in a range of dates, with filters, pages and a CSV export. */
export function ProxyLogTab({ schoolId, teachers }: Props) {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const today = istDay();
  const from = validDate(params.get('from')) ?? monthFirst(monthOf(today));
  const to = validDate(params.get('to')) ?? addDays(today, BOARD_DAYS_AHEAD);
  const staffId = params.get('staffId') ?? '';
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);
  const rangeError = to < from ? 'The last day cannot be before the first day' : undefined;

  const filter = { schoolId, from, to, ...(staffId ? { staffId } : {}) };
  const { data, isLoading, isFetching, error, refetch } = useGetProxyLogQuery({ ...filter, page }, { skip: !!rangeError });
  const [exportLog, { isLoading: exporting }] = useExportProxyLogMutation();
  const [exportError, setExportError] = useState<string | null>(null);

  const setParam = (key: string, value: string) => {
    setExportError(null);
    setParams(
      (p) => {
        const q = new URLSearchParams(p);
        if (value) q.set(key, value);
        else q.delete(key);
        q.delete('page');
        return q;
      },
      { replace: true },
    );
  };
  const goToPage = (next: number) =>
    setParams(
      (p) => {
        const q = new URLSearchParams(p);
        if (next > 1) q.set('page', String(next));
        else q.delete('page');
        return q;
      },
      { replace: true },
    );

  const runExport = async () => {
    setExportError(null);
    try {
      const res = await exportLog(filter).unwrap();
      downloadText(res.fileName, res.csv);
      toast(`${res.rows.toLocaleString('en-IN')} ${res.rows === 1 ? 'row' : 'rows'} exported`);
    } catch (e) {
      setExportError(errorMessage(e));
    }
  };

  const options = [{ value: '', label: 'All teachers' }, ...teachers.map((t) => ({ value: t.id, label: t.name }))];
  if (staffId && !teachers.some((t) => t.id === staffId)) options.push({ value: staffId, label: 'Selected teacher' });

  const rows = data?.rows ?? [];
  const firstNo = data ? (data.page - 1) * data.pageSize + 1 : 0;
  const lastNo = firstNo + rows.length - 1;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const caption = `Substitutions from ${from} to ${to}`;

  const columns: Column<LogRowDto>[] = [
    { key: 'date', header: 'Date', cell: (r) => r.dateText },
    {
      key: 'period',
      header: 'Class and period',
      cell: (r) => (
        <span className={styles.cell}>
          <strong>{`${r.divisionLabel}, ${r.slotText}`}</strong>
          <span className={styles.small}>{r.timeText}</span>
        </span>
      ),
    },
    {
      key: 'absent',
      header: 'Absent teacher',
      cell: (r) => (
        <span className={styles.cell}>
          <span>{r.absentName}</span>
          <span className={styles.small}>{r.source}</span>
        </span>
      ),
    },
    {
      key: 'cover',
      header: 'Cover',
      cell: (r) => {
        const c = coverLines(r);
        return (
          <span className={styles.cell}>
            <strong>{c.main}</strong>
            {c.sub && <span className={styles.small}>{c.sub}</span>}
          </span>
        );
      },
    },
    { key: 'status', header: 'Status', cell: (r) => <StatusCell row={r} /> },
    { key: 'by', header: 'Assigned by', cell: (r) => <ByCell row={r} /> },
  ];

  return (
    <div className={styles.panel}>
      <div className={styles.filters}>
        <TextField label="From" type="date" value={from} onChange={(e) => setParam('from', e.target.value)} />
        <TextField label="To" type="date" value={to} min={from} onChange={(e) => setParam('to', e.target.value)} error={rangeError} />
        <Select label="Teacher" value={staffId} onChange={(e) => setParam('staffId', e.target.value)} options={options} helper="Matches the absent teacher and the substitute." />
      </div>
      <div className={styles.toolbar}>
        <p className={styles.muted} aria-live="polite">
          {data ? `${data.total.toLocaleString('en-IN')} ${data.total === 1 ? 'substitution' : 'substitutions'} in these dates.` : ' '}
        </p>
        <div className={styles.buttons}>
          <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting} disabled={!!rangeError} onClick={() => void runExport()}>
            Export CSV
          </Button>
        </div>
      </div>
      {exportError && <Alert tone="danger">{exportError}</Alert>}
      {data?.readOnly && <Alert tone="info">This academic year is closed. The records stay as they were.</Alert>}

      {!rangeError && (
        <div aria-busy={isFetching || undefined}>
          <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={8}>
            {error && data && (
              <Alert
                tone="danger"
                title="We could not refresh this"
                action={
                  <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                    Try again
                  </Button>
                }
              >
                {errorMessage(error)}
              </Alert>
            )}
            {data && data.total === 0 && (
              <Card>
                <EmptyState icon={History} title="No substitutions in these dates.">
                  Change the dates or the teacher to look further back.
                </EmptyState>
              </Card>
            )}
            {data && data.total > 0 && (
              <Card padded={false} title="Substitutions">
                {rows.length === 0 ? (
                  <EmptyState title="There is nothing on this page.">Go back to an earlier page.</EmptyState>
                ) : (
                  <div className={styles.switcher}>
                    <div className={styles.tableWide}>
                      <DataTable caption={caption} columns={columns} rows={rows} rowKey={(r) => r.id} />
                    </div>
                    <ul className={styles.cards} aria-label={caption}>
                      {rows.map((r) => {
                        const c = coverLines(r);
                        return (
                          <li key={r.id} className={styles.card}>
                            <div className={styles.cardHead}>
                              <span className={styles.cell}>
                                <strong>{`${r.divisionLabel}, ${r.slotText}`}</strong>
                                <span className={styles.small}>{`${r.dateText}, ${r.timeText}`}</span>
                              </span>
                              <StatusCell row={r} />
                            </div>
                            <span>{`Absent: ${r.absentName} (${r.source})`}</span>
                            <span>{`Cover: ${c.main}${c.sub ? `, ${c.sub}` : ''}`}</span>
                            <ByCell row={r} />
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
                <nav className={styles.pager} aria-label="Pages">
                  <span>{rows.length > 0 ? `Showing ${firstNo} to ${lastNo} of ${data.total.toLocaleString('en-IN')} substitutions` : `${data.total.toLocaleString('en-IN')} substitutions`}</span>
                  {pages > 1 && (
                    <span className={styles.pagerButtons}>
                      <Button variant="secondary" size="sm" disabled={data.page <= 1} onClick={() => goToPage(data.page - 1)}>
                        Previous
                      </Button>
                      <Button variant="secondary" size="sm" disabled={data.page >= pages} onClick={() => goToPage(data.page + 1)}>
                        Next
                      </Button>
                    </span>
                  )}
                </nav>
              </Card>
            )}
          </QueryState>
        </div>
      )}
    </div>
  );
}

function StatusCell({ row: r }: { row: LogRowDto }) {
  return (
    <span className={styles.cell}>
      <span>
        <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge>
      </span>
      {r.status === 'Removed' && r.removeReason && <span className={styles.small}>{`Removed: ${r.removeReason}`}</span>}
    </span>
  );
}

function ByCell({ row: r }: { row: LogRowDto }) {
  return (
    <span className={styles.cell}>
      <span>{r.byName}</span>
      {r.late && <span className={styles.small}>Assigned late, after the period had started</span>}
      {r.overrideReason && <span className={styles.small}>{`Limit overridden: ${r.overrideReason}`}</span>}
    </span>
  );
}
