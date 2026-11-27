import { Receipt } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { ReceiptRowDto } from '@/api/dto/collection';
import { useExportReceiptsMutation, useGetReceiptsQuery, type ReceiptFilters } from '@/api/endpoints/collection';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, DataTable, EmptyState, PageHeader, Select, Switch, TextField, useToast, type Column } from '@/components/ui';
import { cancelBlock, PAY_MODES } from '@/domain/collection';
import { cn } from '@/lib/cn';
import { formatDate, formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { downloadText } from '../../staff/importFile';
import { todayIso } from '../../schools/parts/PrincipalDrawer';
import { CancelReceiptModal } from '../parts/CancelReceiptModal';
import { collectPath, receiptPath, ReceiptStatusBadge } from '../parts/ReceiptBits';
import cs from '../collection.module.css';
import styles from '../fees.module.css';

const RANGE_ERROR = 'Choose a range of up to one year.';
const ORDER_ERROR = 'To cannot be before From.';
const DATE_ERROR = 'Choose a date.';
const MAX_ROWS = 500;
const NO_COLLECT = 'Only the Cashier and the Accountant can do this, and only while the academic year is open.';

const MODE_OPTIONS = [{ value: '', label: 'All modes' }, ...[...PAY_MODES, 'Online'].map((m) => ({ value: m, label: m }))];
const STATUS_OPTIONS = [{ value: '', label: 'All statuses' }, ...['Valid', 'Cancel requested', 'Cancelled', 'Cheque pending', 'Cheque bounced'].map((s) => ({ value: s, label: s }))];

/** Days from one yyyy-mm-dd to another, counting both days. */
function daysInRange(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000) + 1;
}

/** The message for the two date fields, or null when the range may be asked for. */
function rangeProblem(from: string, to: string): { from?: string; to?: string; range?: string } | null {
  if (!from || !to) return { ...(from ? {} : { from: DATE_ERROR }), ...(to ? {} : { to: DATE_ERROR }) };
  if (to < from) return { to: ORDER_ERROR };
  if (daysInRange(from, to) > 366) return { range: RANGE_ERROR };
  return null;
}

const csvText = (value: string): string => {
  // A cell that starts like a formula is kept as text when the file opens in a spreadsheet.
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** The rows on screen as CSV, with the columns of the table. Amounts are in rupees. */
function receiptsCsv(rows: ReceiptRowDto[]): string {
  const head = ['Receipt no.', 'Date', 'Student', 'Class', 'Series', 'Mode', 'Reference', 'Amount', 'Collected by', 'Status', 'Remark'];
  const lines = rows.map((r) =>
    [csvText(r.no), csvText(formatDate(r.at)), csvText(r.studentName), csvText(r.className), csvText(r.series), csvText(r.mode), csvText(r.reference), (r.amount / 100).toFixed(2), csvText(r.collectedBy), csvText(r.chequePending && r.status === 'Valid' ? `${r.status}, Cheque pending` : r.status), csvText(r.remark)].join(','),
  );
  return `${[head.join(','), ...lines].join('\n')}\n`;
}

/** Flow 12a, screen 4: find any receipt, see its state and open it. */
export function ReceiptsPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Receipts');
  const toast = useToast();
  const today = todayIso();
  // What the person typed in the two dates, and the last range that passed the checks (only that one is sent to the server).
  const [fromInput, setFromInput] = useState(today);
  const [toInput, setToInput] = useState(today);
  const [range, setRange] = useState({ from: today, to: today });
  const [series, setSeries] = useState('');
  const [mode, setMode] = useState('');
  const [status, setStatus] = useState('');
  const [classId, setClassId] = useState('');
  const [by, setBy] = useState('');
  const [whole, setWhole] = useState(false);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [cancelling, setCancelling] = useState<string | null>(null);

  // Typing in the search waits a moment before it asks the server.
  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const problem = rangeProblem(fromInput, toInput);
  const changeDates = (from: string, to: string) => {
    setFromInput(from);
    setToInput(to);
    if (!rangeProblem(from, to)) setRange({ from, to });
  };

  const filters: ReceiptFilters = {
    from: range.from,
    to: range.to,
    ...(series ? { series } : {}),
    ...(mode ? { mode } : {}),
    ...(status ? { status } : {}),
    ...(classId ? { classId } : {}),
    ...(by ? { by } : {}),
    ...(q ? { q } : {}),
    ...(whole ? { whole: true } : {}),
  };
  const { data, isLoading, isFetching, error, refetch } = useGetReceiptsQuery({ schoolId, filters });
  const [logExport] = useExportReceiptsMutation();

  const isCashier = !!data && (data.ownOnly || whole);
  const showCollectors = !!data && !isCashier && data.collectors.length > 0;

  const exportCsv = () => {
    if (!data) return;
    downloadText(`receipts-${range.from}-to-${range.to}.csv`, receiptsCsv(data.rows));
    void logExport({ schoolId, count: data.rows.length, from: range.from, to: range.to }).unwrap().catch(() => undefined);
    toast('Export done.');
  };

  const dateField = (label: string, value: string, onChange: (v: string) => void, error: string | undefined) => (
    <TextField label={label} type="date" value={value} onChange={(e) => onChange(e.target.value)} error={error} />
  );

  return (
    <div className={styles.page}>
      <PageHeader
        title="Receipts"
        subtitle="Find any receipt, see its state and open it."
        actions={
          <div className={styles.pageActions}>
            <Button variant="secondary" disabled={!data || data.rows.length === 0 || !!problem} onClick={exportCsv}>
              Export
            </Button>
            {data?.can.collect ? (
              <ButtonLink to={collectPath(schoolId)}>Collect fees</ButtonLink>
            ) : (
              <Button disabled title={NO_COLLECT}>
                Collect fees
              </Button>
            )}
          </div>
        }
      />

      <Card>
        <div className={styles.stack}>
          <div className={styles.filterRow}>
            {dateField('From', fromInput, (v) => changeDates(v, toInput), problem?.from ?? problem?.range)}
            {dateField('To', toInput, (v) => changeDates(fromInput, v), problem?.to)}
            <Select label="Series" value={series} onChange={(e) => setSeries(e.target.value)} options={[{ value: '', label: 'All series' }, ...(data?.series ?? []).map((s) => ({ value: s, label: s }))]} />
            <Select label="Mode" value={mode} onChange={(e) => setMode(e.target.value)} options={MODE_OPTIONS} />
            <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_OPTIONS} />
            <Select label="Class" value={classId} onChange={(e) => setClassId(e.target.value)} options={[{ value: '', label: 'All classes' }, ...(data?.classes ?? []).map((c) => ({ value: c.id, label: c.name }))]} />
            {showCollectors && <Select label="Collected by" value={by} onChange={(e) => setBy(e.target.value)} options={[{ value: '', label: 'Everyone' }, ...data.collectors.map((c) => ({ value: c, label: c }))]} />}
            <TextField label="Search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Receipt no., student, admission no. or reference" />
          </div>
          {isCashier && (
            <div className={cs.switchRow}>
              <Switch label="Whole counter" checked={whole} onChange={(e) => setWhole(e.target.checked)} />
            </div>
          )}
        </div>
      </Card>

      {data?.ownOnly && <Alert tone="info">Showing your receipts. Turn on Whole counter to see everyone's.</Alert>}

      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <Card padded={false}>
            {data.rows.length === 0 ? (
              <EmptyState icon={Receipt} title="No receipts for these filters." />
            ) : (
              <div className={isFetching ? styles.dim : undefined}>
                <Rows rows={data.rows} schoolId={schoolId} canCollect={data.can.collect} onCancel={setCancelling} />
                <div className={cs.tableFooter}>
                  <span className={styles.small}>{`${data.count} ${data.count === 1 ? 'receipt' : 'receipts'}${data.count >= MAX_ROWS ? `. Showing the first ${MAX_ROWS}: narrow the filters.` : ''}`}</span>
                  <span className={cs.totalText}>{`Total ${formatPaise(data.total)}`}</span>
                </div>
              </div>
            )}
          </Card>
        )}
      </QueryState>
      {cancelling && <CancelReceiptModal schoolId={schoolId} receiptId={cancelling} onClose={() => setCancelling(null)} />}
    </div>
  );
}

/* ---------- table and cards ---------- */

interface RowsProps {
  rows: ReceiptRowDto[];
  schoolId: string;
  canCollect: boolean;
  onCancel: (id: string) => void;
}

function Rows({ rows, schoolId, canCollect, onCancel }: RowsProps) {
  const navigate = useNavigate();
  const struck = (r: ReceiptRowDto) => (r.status === 'Cancelled' ? cs.struck : undefined);
  const cancelReason = (r: ReceiptRowDto): string | null => (!canCollect ? NO_COLLECT : cancelBlock(r.status, r.mode, false));

  const actions = (r: ReceiptRowDto) => {
    const why = cancelReason(r);
    return (
      <span className={cs.rowActions} onClick={(e) => e.stopPropagation()}>
        <ButtonLink to={receiptPath(schoolId, r.id)} size="sm" variant="ghost">
          Open
        </ButtonLink>
        <ButtonLink to={receiptPath(schoolId, r.id, true)} size="sm" variant="ghost">
          Print
        </ButtonLink>
        <Button size="sm" variant="secondary" disabled={!!why} title={why ?? undefined} onClick={() => onCancel(r.id)}>
          Request cancel
        </Button>
      </span>
    );
  };

  const columns: Column<ReceiptRowDto>[] = [
    {
      key: 'no',
      header: 'Receipt no.',
      cell: (r) => (
        <Link to={receiptPath(schoolId, r.id)} className={struck(r)} onClick={(e) => e.stopPropagation()}>
          {r.no}
        </Link>
      ),
    },
    { key: 'date', header: 'Date', cell: (r) => <span className={cn(styles.num, struck(r))}>{formatDate(r.at)}</span> },
    {
      key: 'student',
      header: 'Student',
      cell: (r) => (
        <span className={cn(styles.cellName, struck(r))}>
          <strong>{r.studentName}</strong>
          <span className={styles.small}>{r.className}</span>
        </span>
      ),
    },
    { key: 'series', header: 'Series', cell: (r) => <span className={struck(r)}>{r.series}</span> },
    { key: 'mode', header: 'Mode', cell: (r) => <span className={struck(r)}>{r.mode}</span> },
    { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <span className={cn(styles.num, struck(r))}>{formatPaise(r.amount)}</span> },
    { key: 'by', header: 'Collected by', cell: (r) => <span className={struck(r)}>{r.collectedBy}</span> },
    { key: 'status', header: 'Status', cell: (r) => <ReceiptStatusBadge status={r.status} chequePending={r.chequePending} /> },
    { key: 'act', header: 'Action', align: 'right', cell: actions },
  ];

  return (
    <>
      <div className={cs.tableFrom640}>
        <DataTable caption="Receipts" columns={columns} rows={rows} rowKey={(r) => r.id} onRowClick={(r) => navigate(receiptPath(schoolId, r.id))} />
      </div>
      <div className={cs.cardsBelow640}>
        {rows.map((r) => (
          <div key={r.id} className={styles.itemCard}>
            <div className={styles.itemHead}>
              <Link to={receiptPath(schoolId, r.id)} className={struck(r)}>
                {r.no}
              </Link>
              <ReceiptStatusBadge status={r.status} chequePending={r.chequePending} />
            </div>
            <span className={cn(styles.cellName, struck(r))}>
              <strong>{r.studentName}</strong>
              <span className={styles.small}>{r.className}</span>
            </span>
            <div className={cs.cardRow}>
              <span className={styles.small}>{`${formatDate(r.at)} · ${r.mode} · ${r.series}`}</span>
              <strong className={cn(styles.num, struck(r))}>{formatPaise(r.amount)}</strong>
            </div>
            <span className={styles.small}>{`Collected by ${r.collectedBy}`}</span>
            <div className={styles.cardActions}>{actions(r)}</div>
          </div>
        ))}
      </div>
    </>
  );
}
