import { Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { BalanceCellDto, BalanceRowDto, LeaveRowDto, LeaveShownStatus } from '@/api/dto/leave';
import { useGetLeaveBalancesQuery, useGetLeaveListQuery } from '@/api/endpoints/leave';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, DataTable, EmptyState, PageHeader, Select, Tabs, TextField, useToast, type Column } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { downloadText } from '../../staff/importFile';
import { daysLabel, LeaveStatusBadge, rangeText } from '../leaveUi';
import { AdjustBalanceDrawer } from '../parts/AdjustBalanceDrawer';
import { ImportBalancesDrawer } from '../parts/ImportBalancesDrawer';
import { LeaveDetailDrawer } from '../parts/LeaveDetailDrawer';
import styles from '../balances.module.css';
import shared from '../leave.module.css';

const TABS = [
  { id: 'balances', label: 'Balances' },
  { id: 'requests', label: 'Requests' },
];
const STATUSES: ('All' | LeaveShownStatus)[] = ['All', 'Pending', 'Info requested', 'Approved', 'Rejected', 'Cancelled'];
const ORDER_ERROR = 'To cannot be before From.';

function useDebounced(value: string, ms = 300): string {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

const csvText = (value: string): string => {
  // A cell that starts like a formula is kept as text when the file opens in a spreadsheet.
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Flow 13a, screen 8: balances of every staff member by leave type, and the list of all leave requests. */
export function LeaveBalancesPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Leave balances');
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'requests' ? 'requests' : 'balances';

  const changeTab = (id: string) => {
    const next = new URLSearchParams(params);
    next.delete('open');
    if (id === 'requests') next.set('tab', 'requests');
    else next.delete('tab');
    setParams(next, { replace: true });
  };

  return (
    <div className={shared.page}>
      <PageHeader title="Leave balances" subtitle="What each person has, used and left by leave type, and every leave request of the school." />
      <div className={shared.tabsWrap}>
        <Tabs label="Leave balances" items={TABS} value={tab} onChange={changeTab} />
      </div>
      {tab === 'balances' ? <BalancesTab schoolId={schoolId} /> : <RequestsTab schoolId={schoolId} />}
    </div>
  );
}

/* ---------- shared bits ---------- */

function Pager({ page, pageSize, total, busy, onPage }: { page: number; pageSize: number; total: number; busy: boolean; onPage: (p: number) => void }) {
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className={styles.tableFooter}>
      <span className={styles.small}>{`${from} to ${to} of ${total}`}</span>
      <div className={styles.pagerButtons}>
        <Button size="sm" variant="secondary" disabled={page <= 1 || busy} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button size="sm" variant="secondary" disabled={to >= total || busy} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}

const num = (n: number): string => String(n);

/** "9 / 12" (left of allowed), "2 pending", and a word when it is used up or negative (colour never stands alone). */
function CellValue({ cell }: { cell: BalanceCellDto }) {
  const negative = cell.left < 0;
  const used = !negative && cell.allowed > 0 && cell.left === 0;
  return (
    <span className={styles.value}>
      <span className={cn(styles.valueMain, (negative || used) && styles.bad)}>{`${num(cell.left)} / ${num(cell.allowed)}`}</span>
      {cell.pending > 0 && <span className={styles.small}>{`${num(cell.pending)} pending`}</span>}
      {(negative || used) && <span className={cn(styles.small, styles.bad)}>{negative ? 'Negative' : 'Used up'}</span>}
    </span>
  );
}

/* ---------- Balances ---------- */

function BalancesTab({ schoolId }: { schoolId: string }) {
  const toast = useToast();
  const [dept, setDept] = useState('');
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim());
  const [page, setPage] = useState(1);
  const [known, setKnown] = useState<{ code: string; name: string }[]>([]);
  const [adjusting, setAdjusting] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const { data, isLoading, isFetching, error, refetch } = useGetLeaveBalancesQuery({ schoolId, departmentId: dept, typeCode: type, q, page });

  // The type filter lists every type: remember them while no type is chosen.
  if (data && !type && data.types.map((t) => t.code).join() !== known.map((t) => t.code).join()) setKnown(data.types);

  const manage = !!data?.can.manage;
  const filtered = !!(dept || type || q);

  const exportCsv = () => {
    if (!data) return;
    const head = ['Name', 'Staff code', 'Designation', 'Department', ...data.types.flatMap((t) => [`${t.code} left`, `${t.code} allowed`, `${t.code} used`, `${t.code} pending`]), 'LWP days'];
    const lines = data.rows.map((r) =>
      [r.name, r.staffId, r.designation, r.department, ...data.types.flatMap((t) => {
        const c = r.cells.find((x) => x.typeCode === t.code);
        return c ? [num(c.left), num(c.allowed), num(c.used), num(c.pending)] : ['', '', '', ''];
      }), num(r.lwpDays)].map(csvText).join(','),
    );
    downloadText(`leave-balances-${data.year?.name ?? 'year'}.csv`, `${[head.map(csvText).join(','), ...lines].join('\n')}\n`);
    toast(`Exported ${data.rows.length} ${data.rows.length === 1 ? 'row' : 'rows'} of this page.`);
  };

  return (
    <div className={shared.stack}>
      {data && !manage && data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      {data && (
        <div className={styles.bar}>
          <Button variant="secondary" disabled={data.rows.length === 0} onClick={exportCsv} title="Exports the rows on this page">
            Export CSV
          </Button>
          {manage && <Button onClick={() => setImporting(true)}>Import opening balances</Button>}
        </div>
      )}
      <Card padded={false}>
        <div className={styles.filters}>
          <Select label="Department" value={dept} onChange={(e) => { setDept(e.target.value); setPage(1); }} options={[{ value: '', label: 'All departments' }, ...(data?.departments ?? []).map((d) => ({ value: d.id, label: d.name }))]} />
          <Select label="Leave type" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} options={[{ value: '', label: 'All leave types' }, ...known.map((t) => ({ value: t.code, label: `${t.name} (${t.code})` }))]} />
          <TextField label="Search" type="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Name or staff code" />
        </div>
      </Card>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <Card padded={false} title={data.year ? `Leave year ${data.year.name}` : undefined}>
            {data.rows.length === 0 ? (
              <EmptyState icon={Users} title="No staff match.">
                {filtered ? 'Change or clear the filters to see more people.' : 'Staff appear here once they are added to the school.'}
              </EmptyState>
            ) : (
              <div className={isFetching ? styles.dim : undefined}>
                <BalanceRows rows={data.rows} types={data.types} manage={manage} onAdjust={setAdjusting} />
                <Pager page={data.page} pageSize={data.pageSize} total={data.total} busy={isFetching} onPage={setPage} />
              </div>
            )}
          </Card>
        )}
      </QueryState>
      {adjusting && <AdjustBalanceDrawer schoolId={schoolId} staffId={adjusting} onClose={() => setAdjusting(null)} />}
      {importing && <ImportBalancesDrawer schoolId={schoolId} onClose={() => setImporting(false)} />}
    </div>
  );
}

function BalanceRows({ rows, types, manage, onAdjust }: { rows: BalanceRowDto[]; types: { code: string; name: string }[]; manage: boolean; onAdjust: (staffId: string) => void }) {
  const person = (r: BalanceRowDto, wide = false) => (
    <span className={cn(styles.cellName, wide && styles.noWrap)}>
      <strong>{r.name}</strong>
      <span className={styles.small}>{`${r.staffId} · ${r.designation}`}</span>
      <span className={styles.small}>{r.department}</span>
    </span>
  );
  const columns: Column<BalanceRowDto>[] = [
    { key: 'staff', header: 'Staff', cell: (r) => person(r, true) },
    ...types.map((t) => ({
      key: t.code,
      header: t.code,
      cell: (r: BalanceRowDto) => {
        const c = r.cells.find((x) => x.typeCode === t.code);
        return c ? <CellValue cell={c} /> : '-';
      },
    })),
    { key: 'lwp', header: 'LWP days', align: 'right', cell: (r) => <span className={styles.num}>{num(r.lwpDays)}</span> },
    ...(manage
      ? [
          {
            key: 'act',
            header: 'Action',
            align: 'right' as const,
            cell: (r: BalanceRowDto) => (
              <Button size="sm" variant="secondary" onClick={() => onAdjust(r.staffId)}>
                Adjust balance
              </Button>
            ),
          },
        ]
      : []),
  ];
  return (
    <div className={styles.switcher}>
      <div className={styles.tableWide}>
        <DataTable caption="Leave balances by staff member and leave type" columns={columns} rows={rows} rowKey={(r) => r.staffId} />
      </div>
      <div className={styles.cardsNarrow}>
        {rows.map((r) => (
          <div key={r.staffId} className={styles.itemCard}>
            {person(r)}
            <ul className={styles.typeGrid}>
              {r.cells.map((c) => (
                <li key={c.typeCode} className={styles.typeTile}>
                  <span className={styles.small}>{c.typeCode}</span>
                  <CellValue cell={c} />
                </li>
              ))}
              <li className={styles.typeTile}>
                <span className={styles.small}>LWP days</span>
                <span className={styles.valueMain}>{num(r.lwpDays)}</span>
              </li>
            </ul>
            {manage && (
              <div className={styles.cardActions}>
                <Button size="sm" variant="secondary" onClick={() => onAdjust(r.staffId)}>
                  Adjust balance
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- Requests ---------- */

function RequestsTab({ schoolId }: { schoolId: string }) {
  const [params, setParams] = useSearchParams();
  const openId = params.get('open');
  const [status, setStatus] = useState<'All' | LeaveShownStatus>('All');
  const [dept, setDept] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim());
  const [page, setPage] = useState(1);
  const badRange = !!from && !!to && to < from;
  const { data, isLoading, isFetching, error, refetch } = useGetLeaveListQuery({ schoolId, status, departmentId: dept, from: badRange ? '' : from, to: badRange ? '' : to, q, page });

  const open = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('open', id);
    setParams(next, { replace: true });
  };
  const close = () => {
    const next = new URLSearchParams(params);
    next.delete('open');
    setParams(next, { replace: true });
  };
  const filtered = status !== 'All' || !!(dept || from || to || q);

  return (
    <div className={shared.stack}>
      <Card padded={false}>
        <div className={styles.chipRow}>
          <ul className={shared.chips} aria-label="Status">
            {STATUSES.map((s) => (
              <li key={s}>
                <button type="button" aria-pressed={status === s} className={cn(shared.chip, status === s && shared.chipOn)} onClick={() => { setStatus(s); setPage(1); }}>
                  {s}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.filters}>
          <Select label="Department" value={dept} onChange={(e) => { setDept(e.target.value); setPage(1); }} options={[{ value: '', label: 'All departments' }, ...(data?.departments ?? []).map((d) => ({ value: d.id, label: d.name }))]} />
          <TextField label="From" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
          <TextField label="To" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} error={badRange ? ORDER_ERROR : undefined} />
          <TextField label="Search" type="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Name, staff code or LV number" />
        </div>
      </Card>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <Card padded={false}>
            {data.rows.length === 0 ? (
              <EmptyState icon={Users} title="No leave requests match.">
                {filtered ? 'Change or clear the filters to see more requests.' : 'Leave requests of the school appear here.'}
              </EmptyState>
            ) : (
              <div className={isFetching ? styles.dim : undefined}>
                <RequestRows rows={data.rows} onOpen={open} />
                <Pager page={data.page} pageSize={data.pageSize} total={data.total} busy={isFetching} onPage={setPage} />
              </div>
            )}
          </Card>
        )}
      </QueryState>
      <LeaveDetailDrawer schoolId={schoolId} id={openId} onClose={close} />
    </div>
  );
}

function RequestRows({ rows, onOpen }: { rows: LeaveRowDto[]; onOpen: (id: string) => void }) {
  const types = (r: LeaveRowDto) => r.typeCodes.join(' + ');
  const staff = (r: LeaveRowDto, wide = false) => (
    <span className={cn(styles.cellName, wide && styles.noWrap)}>
      <strong>{r.staffName}</strong>
      <span className={styles.small}>{`${r.designation}${r.department ? ` · ${r.department}` : ''}`}</span>
    </span>
  );
  const columns: Column<LeaveRowDto>[] = [
    { key: 'no', header: 'Number', cell: (r) => <span className={styles.num}>{r.no}</span> },
    { key: 'staff', header: 'Staff', cell: (r) => staff(r, true) },
    { key: 'type', header: 'Type', cell: types },
    { key: 'dates', header: 'Dates', cell: (r) => rangeText(r.from, r.to) },
    { key: 'days', header: 'Days', align: 'right', cell: (r) => <span className={styles.num}>{daysLabel(r.days)}</span> },
    { key: 'status', header: 'Status', cell: (r) => <LeaveStatusBadge status={r.status} taken={r.taken} /> },
    { key: 'step', header: 'Step', cell: (r) => r.stepText ?? '-' },
  ];
  return (
    <div className={styles.switcher}>
      <div className={styles.tableWide}>
        <DataTable caption="Leave requests" columns={columns} rows={rows} rowKey={(r) => r.id} onRowClick={(r) => onOpen(r.id)} />
      </div>
      <div className={styles.cardsNarrow}>
        {rows.map((r) => (
          <div key={r.id} className={styles.itemCard}>
            <div className={styles.itemHead}>
              <Button size="sm" variant="ghost" onClick={() => onOpen(r.id)}>
                {r.no}
              </Button>
              <LeaveStatusBadge status={r.status} taken={r.taken} />
            </div>
            {staff(r)}
            <span>{`${types(r)} · ${daysLabel(r.days)}`}</span>
            <span className={styles.small}>{rangeText(r.from, r.to)}</span>
            {r.stepText && <span className={styles.small}>{r.stepText}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
