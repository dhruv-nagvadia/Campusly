import { CreditCard } from 'lucide-react';
import { useEffect, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { OnlineOrderRowDto, OnlineOrdersFilters } from '@/api/dto/online';
import { onlineApi, useGetOnlineOrdersQuery, useLogOnlineExportMutation } from '@/api/endpoints/online';
import { QueryState } from '@/components/layout/QueryState';
import { Button, Card, DataTable, EmptyState, Select, TextField, useToast, type Column } from '@/components/ui';
import { ORDER_FILTERS, PAY_METHODS, type OrderFilter, type PayMethod } from '@/domain/onlinePay';
import { formatDateTime, formatPaise } from '@/lib/format';
import { downloadText } from '../../../staff/importFile';
import { DuesPager } from '../DuesPager';
import { methodLabel, OrderStatusBadge, ReceiptLinks } from './onlineBits';
import { ordersCsv } from './onlineCsv';
import { OrderDrawer } from './OrderDrawer';
import { useOnlineFilters } from './useOnlineFilters';
import dues from '../../dues.module.css';
import feeStyles from '../../fees.module.css';
import styles from './online.module.css';

const STATUS_OPTIONS = ORDER_FILTERS.map((s) => ({ value: s, label: s }));
const METHOD_OPTIONS = [{ value: 'All', label: 'All' }, ...PAY_METHODS.map((m) => ({ value: m, label: m }))];

/** Tab 1: every online order, newest first. A row opens the order in a drawer. Export CSV writes every page of the filtered list. */
export function OrdersTab({ schoolId }: { schoolId: string }) {
  const toast = useToast();
  const f = useOnlineFilters();
  const { params, setParams, change, from, to, page } = f;

  const statusParam = params.get('status') ?? 'All';
  const status = (ORDER_FILTERS as readonly string[]).includes(statusParam) ? (statusParam as OrderFilter) : 'All';
  const methodParam = params.get('method') ?? 'All';
  const method = (PAY_METHODS as readonly string[]).includes(methodParam) ? (methodParam as PayMethod) : 'All';
  const q = params.get('q') ?? '';
  const [search, setSearch] = useState(q);
  const [openId, setOpenId] = useState<string | null>(null);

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

  const filters: OnlineOrdersFilters = { from, to, ...(status !== 'All' ? { status } : {}), ...(method !== 'All' ? { method } : {}), ...(q ? { q } : {}), ...(page > 1 ? { page } : {}) };
  const { data, isLoading, isFetching, error, refetch } = useGetOnlineOrdersQuery({ schoolId, filters });
  const [logExport] = useLogOnlineExportMutation();
  const [fetchPage] = onlineApi.useLazyGetOnlineOrdersQuery();
  const [exporting, setExporting] = useState(false);

  const fieldProblem = f.clientProblem ?? data?.problem ?? undefined;
  const rows = data?.rows ?? [];

  const exportCsv = async () => {
    if (!data) return;
    setExporting(true);
    try {
      const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
      const all: OnlineOrderRowDto[] = [];
      for (let p = 1; p <= pages; p++) {
        const one = await fetchPage({ schoolId, filters: { ...filters, page: p } }, true).unwrap();
        all.push(...one.rows);
      }
      downloadText(`online-orders-${from}-to-${to}.csv`, ordersCsv(all));
      void logExport({ schoolId, what: 'orders', count: all.length }).unwrap().catch(() => undefined);
      toast('Export done.');
    } catch (e) {
      toast(errorMessage(e), 'danger');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className={feeStyles.stack}>
      <Card>
        <div className={styles.filters5}>
          <TextField label="From" type="date" value={f.fromInput} onChange={(e) => f.changeDates(e.target.value, f.toInput)} error={fieldProblem} />
          <TextField label="To" type="date" value={f.toInput} onChange={(e) => f.changeDates(f.fromInput, e.target.value)} />
          <Select label="Status" value={status} onChange={(e) => change({ status: e.target.value === 'All' ? '' : e.target.value })} options={STATUS_OPTIONS} />
          <Select label="Method" value={method} onChange={(e) => change({ method: e.target.value === 'All' ? '' : e.target.value })} options={METHOD_OPTIONS} />
          <TextField label="Search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Order, reference, child or mobile" />
        </div>
      </Card>

      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <Card padded={false}>
            <div className={dues.toolbar}>
              <span aria-live="polite">{`${data.total} ${data.total === 1 ? 'order' : 'orders'}`}</span>
              <Button variant="secondary" loading={exporting} disabled={data.total === 0 || !!fieldProblem} onClick={() => void exportCsv()}>
                Export CSV
              </Button>
            </div>
            {rows.length === 0 ? (
              <EmptyState icon={CreditCard} title="No online payments in this range." />
            ) : (
              <div className={isFetching ? feeStyles.dim : undefined}>
                <OrderRows rows={rows} schoolId={schoolId} onOpen={setOpenId} />
                <DuesPager page={data.page} pageSize={data.pageSize} total={data.total} noun={data.total === 1 ? 'order' : 'orders'} onPage={(p) => change({ page: p > 1 ? String(p) : '' }, true)} />
              </div>
            )}
          </Card>
        )}
      </QueryState>
      {openId && <OrderDrawer schoolId={schoolId} orderId={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

/* ---------- table and cards ---------- */

function ParentCell({ r }: { r: OnlineOrderRowDto }) {
  return (
    <span className={feeStyles.cellName}>
      <span>{r.parentName}</span>
      <span className={feeStyles.small}>{r.maskedMobile}</span>
    </span>
  );
}

function OrderRows({ rows, schoolId, onOpen }: { rows: OnlineOrderRowDto[]; schoolId: string; onOpen: (id: string) => void }) {
  const columns: Column<OnlineOrderRowDto>[] = [
    { key: 'at', header: 'Date and time', cell: (r) => <span className={feeStyles.num}>{formatDateTime(r.at)}</span> },
    { key: 'no', header: 'Order', cell: (r) => <strong className={feeStyles.num}>{r.no}</strong> },
    { key: 'parent', header: 'Parent', cell: (r) => <ParentCell r={r} /> },
    { key: 'children', header: 'Children', cell: (r) => <span className={styles.wrapText}>{r.children.join(', ')}</span> },
    { key: 'method', header: 'Method', cell: (r) => <span>{methodLabel(r.method)}</span> },
    { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <span className={feeStyles.num}>{formatPaise(r.amount)}</span> },
    { key: 'status', header: 'Status', cell: (r) => <OrderStatusBadge status={r.status} parked={r.parked} /> },
    { key: 'ref', header: 'Gateway reference', cell: (r) => <span className={styles.mono}>{r.gatewayRef || '-'}</span> },
    { key: 'receipts', header: 'Receipts', cell: (r) => <ReceiptLinks schoolId={schoolId} receipts={r.receipts} /> },
  ];

  return (
    <>
      <div className={feeStyles.wideTableOnly}>
        <DataTable caption="Online orders" columns={columns} rows={rows} rowKey={(r) => r.id} onRowClick={(r) => onOpen(r.id)} />
      </div>
      <div className={feeStyles.wideCardsOnly}>
        {rows.map((r) => (
          <div key={r.id} className={feeStyles.itemCard}>
            <div className={feeStyles.itemHead}>
              <span className={feeStyles.cellName}>
                <strong>{r.no}</strong>
                <span className={feeStyles.small}>{formatDateTime(r.at)}</span>
              </span>
              <OrderStatusBadge status={r.status} parked={r.parked} />
            </div>
            <div className={dues.cardLine}>
              <ParentCell r={r} />
              <strong className={feeStyles.num}>{formatPaise(r.amount)}</strong>
            </div>
            <div className={dues.cardLine}>
              <span className={styles.wrapText}>{r.children.join(', ')}</span>
              <span>{methodLabel(r.method)}</span>
            </div>
            {r.gatewayRef && <span className={styles.mono}>{r.gatewayRef}</span>}
            {r.receipts.length > 0 && <ReceiptLinks schoolId={schoolId} receipts={r.receipts} />}
            <div className={feeStyles.cardActions}>
              <Button size="sm" variant="secondary" onClick={() => onOpen(r.id)}>
                {`Details of ${r.no}`}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
