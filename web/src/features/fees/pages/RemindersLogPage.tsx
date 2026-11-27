import { History } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { ReminderLogFilters, ReminderLogRowDto } from '@/api/dto/dues';
import { duesApi, useGetReminderLogQuery, useLogExportMutation } from '@/api/endpoints/dues';
import { QueryState } from '@/components/layout/QueryState';
import { Badge, Button, Card, DataTable, EmptyState, PageHeader, Select, TextField, useToast, type Column } from '@/components/ui';
import { addDaysIso, daysBetween } from '@/domain/academic';
import { LOG_KINDS, REMINDERS_ORDER_ERROR, REMINDERS_RANGE_ERROR, type LogKind } from '@/domain/dues';
import { formatDateTime, formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { downloadText } from '../../staff/importFile';
import { feesTabPath, remindersCsv } from '../parts/duesBits';
import { DuesPager } from '../parts/DuesPager';
import { istDay } from '../parts/today';
import duesStyles from '../dues.module.css';
import feeStyles from '../fees.module.css';

const DATE_ERROR = 'Choose a date.';
const isoDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

const KIND_OPTIONS = [{ value: 'All', label: 'All' }, ...LOG_KINDS.map((k) => ({ value: k, label: k }))];
const RESULT_OPTIONS = [
  { value: 'All', label: 'All' },
  { value: 'Sent', label: 'Sent' },
  { value: 'Skipped', label: 'Skipped' },
];

/** The message for the dates, or null when the range may be asked for. */
function rangeProblem(from: string, to: string): string | null {
  if (!isoDate(from) || !isoDate(to)) return DATE_ERROR;
  if (from > to) return REMINDERS_ORDER_ERROR;
  if (daysBetween(from, to) > 365) return REMINDERS_RANGE_ERROR;
  return null;
}

/** Flow 12b, screen 15: what was sent to which parent and when. Scheduled reminders, reminders by hand and printed notices. Read only. */
export function RemindersLogPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Reminders log');
  const toast = useToast();
  const [params, setParams] = useSearchParams();

  const today = istDay();
  const urlFrom = params.get('from');
  const urlTo = params.get('to');
  const to = isoDate(urlTo) ? urlTo : today;
  const from = isoDate(urlFrom) ? urlFrom : addDaysIso(to, -29);
  const kindParam = params.get('kind') ?? 'All';
  const kind = (LOG_KINDS as readonly string[]).includes(kindParam) ? (kindParam as LogKind) : 'All';
  const resultParam = params.get('result');
  const result = resultParam === 'Sent' || resultParam === 'Skipped' ? resultParam : 'All';
  const q = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);

  // What was typed in the dates; only a range that passes the checks goes to the address and the server.
  const [fromInput, setFromInput] = useState(from);
  const [toInput, setToInput] = useState(to);
  const [search, setSearch] = useState(q);
  const clientProblem = rangeProblem(fromInput, toInput);

  const change = (patch: Record<string, string>, keepPage = false) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        for (const [k, v] of Object.entries(patch)) {
          if (v) n.set(k, v);
          else n.delete(k);
        }
        if (!keepPage) n.delete('page');
        return n;
      },
      { replace: true },
    );

  const changeDates = (nextFrom: string, nextTo: string) => {
    setFromInput(nextFrom);
    setToInput(nextTo);
    if (!rangeProblem(nextFrom, nextTo)) change({ from: nextFrom, to: nextTo });
  };

  // Typing in the search waits a moment before it changes the address.
  useEffect(() => {
    const t = setTimeout(() => {
      setParams(
        (p) => {
          const want = search.trim();
          if ((p.get('q') ?? '') === want) return p;
          const n = new URLSearchParams(p);
          if (want) n.set('q', want);
          else n.delete('q');
          n.delete('page');
          return n;
        },
        { replace: true },
      );
    }, 300);
    return () => clearTimeout(t);
  }, [search, setParams]);

  const filters: ReminderLogFilters = { from, to, ...(kind !== 'All' ? { kind } : {}), ...(result !== 'All' ? { result } : {}), ...(q ? { q } : {}), ...(page > 1 ? { page } : {}) };
  const { data, isLoading, isFetching, error, refetch } = useGetReminderLogQuery({ schoolId, filters });
  const [logExport] = useLogExportMutation();
  const [fetchPage] = duesApi.useLazyGetReminderLogQuery();
  const [exporting, setExporting] = useState(false);

  const fieldProblem = clientProblem ?? data?.problem ?? undefined;
  const rows = data?.rows ?? [];

  const exportCsv = async () => {
    if (!data) return;
    setExporting(true);
    try {
      const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
      const all: ReminderLogRowDto[] = [];
      for (let p = 1; p <= pages; p++) {
        const one = await fetchPage({ schoolId, filters: { ...filters, page: p } }, true).unwrap();
        all.push(...one.rows);
      }
      downloadText(`reminders-${from}-to-${to}.csv`, remindersCsv(all));
      void logExport({ schoolId, what: 'reminders', count: all.length }).unwrap().catch(() => undefined);
      toast('Export done.');
    } catch (e) {
      toast(errorMessage(e), 'danger');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className={feeStyles.page}>
      <PageHeader
        title="Reminders log"
        subtitle="What was sent to which parent and when: scheduled reminders, reminders sent by hand and printed demand notices."
        actions={
          <div className={feeStyles.pageActions}>
            <Button variant="secondary" loading={exporting} disabled={!data || data.total === 0 || !!fieldProblem} onClick={() => void exportCsv()}>
              Export CSV
            </Button>
          </div>
        }
      />

      <Card>
        <div className={feeStyles.filterRow}>
          <TextField label="From" type="date" value={fromInput} onChange={(e) => changeDates(e.target.value, toInput)} error={fieldProblem} />
          <TextField label="To" type="date" value={toInput} onChange={(e) => changeDates(fromInput, e.target.value)} />
          <Select label="Type" value={kind} onChange={(e) => change({ kind: e.target.value === 'All' ? '' : e.target.value })} options={KIND_OPTIONS} />
          <Select label="Result" value={result} onChange={(e) => change({ result: e.target.value === 'All' ? '' : e.target.value })} options={RESULT_OPTIONS} />
          <TextField label="Search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Child or admission no." />
        </div>
      </Card>

      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            <div className={duesStyles.kpis3}>
              <div className={feeStyles.kpi}>
                <span className={feeStyles.kpiLabel}>Sent</span>
                <span className={feeStyles.kpiValue}>{data.totals.sent}</span>
              </div>
              <div className={feeStyles.kpi}>
                <span className={feeStyles.kpiLabel}>Skipped</span>
                <span className={feeStyles.kpiValue}>{data.totals.skipped}</span>
              </div>
              <div className={feeStyles.kpi}>
                <span className={feeStyles.kpiLabel}>Demand notices</span>
                <span className={feeStyles.kpiValue}>{data.totals.notices}</span>
              </div>
            </div>

            <Card padded={false}>
              {rows.length === 0 ? (
                <EmptyState icon={History} title="No reminders in this range." />
              ) : (
                <div className={isFetching ? feeStyles.dim : undefined}>
                  <LogRows rows={rows} schoolId={schoolId} />
                  <DuesPager page={data.page} pageSize={data.pageSize} total={data.total} noun={data.total === 1 ? 'entry' : 'entries'} onPage={(p) => change({ page: p > 1 ? String(p) : '' }, true)} />
                </div>
              )}
            </Card>
          </>
        )}
      </QueryState>
    </div>
  );
}

/* ---------- table and cards ---------- */

function ResultCell({ r }: { r: ReminderLogRowDto }) {
  return (
    <span className={feeStyles.cellName}>
      <span>
        <Badge tone={r.result === 'Sent' ? 'success' : 'warning'}>{r.result}</Badge>
      </span>
      {r.result === 'Skipped' && r.reason && <span className={duesStyles.reasonText}>{r.reason}</span>}
    </span>
  );
}

function LogRows({ rows, schoolId }: { rows: ReminderLogRowDto[]; schoolId: string }) {
  const amount = (r: ReminderLogRowDto) => (r.amount > 0 ? formatPaise(r.amount) : '-');

  const columns: Column<ReminderLogRowDto>[] = [
    { key: 'at', header: 'Date and time', cell: (r) => <span className={feeStyles.num}>{formatDateTime(r.at)}</span> },
    {
      key: 'child',
      header: 'Child',
      cell: (r) => (
        <span className={feeStyles.cellName}>
          <Link to={feesTabPath(schoolId, r.studentId)}>{r.studentName}</Link>
        </span>
      ),
    },
    { key: 'class', header: 'Class', cell: (r) => <span>{r.className}</span> },
    { key: 'kind', header: 'Type', cell: (r) => <span>{r.kind}</span> },
    { key: 'step', header: 'Step', cell: (r) => <span>{r.stepLabel}</span> },
    { key: 'channel', header: 'Channel', cell: (r) => <span>{r.channel}</span> },
    { key: 'result', header: 'Result', cell: (r) => <ResultCell r={r} /> },
    { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <span className={feeStyles.num}>{amount(r)}</span> },
    { key: 'by', header: 'By', cell: (r) => <span>{r.by}</span> },
  ];

  return (
    <>
      <div className={feeStyles.wideTableOnly}>
        <DataTable caption="Reminders log" columns={columns} rows={rows} rowKey={(r) => r.id} />
      </div>
      <div className={feeStyles.wideCardsOnly}>
        {rows.map((r) => (
          <div key={r.id} className={feeStyles.itemCard}>
            <div className={feeStyles.itemHead}>
              <span className={feeStyles.cellName}>
                <strong>
                  <Link to={feesTabPath(schoolId, r.studentId)}>{r.studentName}</Link>
                </strong>
                <span className={feeStyles.small}>{r.className}</span>
              </span>
              <ResultCell r={r} />
            </div>
            <div className={duesStyles.cardLine}>
              <span>{formatDateTime(r.at)}</span>
              <strong className={feeStyles.num}>{amount(r)}</strong>
            </div>
            <div className={duesStyles.cardLine}>
              <span>{r.stepLabel ? `${r.kind}: ${r.stepLabel}` : r.kind}</span>
              <span>{r.channel}</span>
            </div>
            <span className={feeStyles.small}>{`By ${r.by}`}</span>
          </div>
        ))}
      </div>
    </>
  );
}
