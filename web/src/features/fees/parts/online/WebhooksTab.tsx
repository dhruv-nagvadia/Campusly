import { Webhook } from 'lucide-react';
import { useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { WebhookFilters, WebhookRowDto } from '@/api/dto/online';
import { useApplyWebhookMutation, useGetWebhooksQuery } from '@/api/endpoints/online';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, DataTable, EmptyState, Select, TextField, useToast, type Column } from '@/components/ui';
import { EVENT_LABELS, WEBHOOK_FILTERS, type WebhookFilter } from '@/domain/onlinePay';
import { formatDateTime, formatPaise } from '@/lib/format';
import { DuesPager } from '../DuesPager';
import { ResultBadge, shortHash, SignatureBadge } from './onlineBits';
import { OrderDrawer } from './OrderDrawer';
import { ResolveModal } from './ResolveModal';
import { useOnlineFilters } from './useOnlineFilters';
import dues from '../../dues.module.css';
import feeStyles from '../../fees.module.css';
import styles from './online.module.css';

const RESULT_OPTIONS = WEBHOOK_FILTERS.map((r) => ({ value: r, label: r }));
const NO_RESOLVE = 'Only the Accountant can resolve this.';

/** Tab 3: what the gateway sent and what Campusly did with it. The Accountant can apply or resolve a parked payment. */
export function WebhooksTab({ schoolId }: { schoolId: string }) {
  const toast = useToast();
  const f = useOnlineFilters();
  const { params, change, from, to, page } = f;
  const resultParam = params.get('result') ?? 'All';
  const result = (WEBHOOK_FILTERS as readonly string[]).includes(resultParam) ? (resultParam as WebhookFilter) : 'All';

  const filters: WebhookFilters = { from, to, ...(result !== 'All' ? { result } : {}), ...(page > 1 ? { page } : {}) };
  const { data, isLoading, isFetching, error, refetch } = useGetWebhooksQuery({ schoolId, filters });
  const [apply] = useApplyWebhookMutation();
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [resolving, setResolving] = useState<WebhookRowDto | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const fieldProblem = f.clientProblem ?? data?.problem ?? undefined;
  const rows = data?.rows ?? [];

  const applyNow = async (row: WebhookRowDto) => {
    setActionError(null);
    setApplyingId(row.id);
    try {
      await apply({ schoolId, id: row.id }).unwrap();
      toast('The payment was applied.');
    } catch (e) {
      // The server says why (the amount differs, the day is closed, the fees changed): show it where it can be read.
      setActionError(errorMessage(e));
      if (errorCode(e) === 'NOT_PARKED') void refetch();
    } finally {
      setApplyingId(null);
    }
  };

  return (
    <div className={feeStyles.stack}>
      <Card>
        <div className={styles.filters3}>
          <Select label="Result" value={result} onChange={(e) => change({ result: e.target.value === 'All' ? '' : e.target.value })} options={RESULT_OPTIONS} />
          <TextField label="From" type="date" value={f.fromInput} onChange={(e) => f.changeDates(e.target.value, f.toInput)} error={fieldProblem} />
          <TextField label="To" type="date" value={f.toInput} onChange={(e) => f.changeDates(f.fromInput, e.target.value)} />
        </div>
      </Card>

      {actionError && <Alert tone="danger">{actionError}</Alert>}

      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <Card padded={false}>
            <div className={dues.toolbar}>
              <span aria-live="polite">{`${data.total} ${data.total === 1 ? 'event' : 'events'}`}</span>
            </div>
            {rows.length === 0 ? (
              <EmptyState icon={Webhook} title="No webhook events in this range." />
            ) : (
              <div className={isFetching ? feeStyles.dim : undefined}>
                <WebhookRows rows={rows} canResolve={data.can.resolve} applyingId={applyingId} onApply={(r) => void applyNow(r)} onResolve={setResolving} onOpenOrder={setOrderId} />
                <DuesPager page={data.page} pageSize={data.pageSize} total={data.total} noun={data.total === 1 ? 'event' : 'events'} onPage={(p) => change({ page: p > 1 ? String(p) : '' }, true)} />
              </div>
            )}
          </Card>
        )}
      </QueryState>
      {resolving && <ResolveModal schoolId={schoolId} row={resolving} onClose={() => setResolving(null)} />}
      {orderId && <OrderDrawer schoolId={schoolId} orderId={orderId} onClose={() => setOrderId(null)} />}
    </div>
  );
}

/* ---------- table and cards ---------- */

interface RowsProps {
  rows: WebhookRowDto[];
  canResolve: boolean;
  applyingId: string | null;
  onApply: (row: WebhookRowDto) => void;
  onResolve: (row: WebhookRowDto) => void;
  onOpenOrder: (orderId: string) => void;
}

/** The result with its reason, and for a parked event the two buttons. People who cannot resolve see them disabled with the reason. */
function ResultCell({ r, canResolve, applyingId, onApply, onResolve }: { r: WebhookRowDto } & Omit<RowsProps, 'rows' | 'onOpenOrder'>) {
  const busy = applyingId !== null;
  return (
    <span className={styles.resultCell}>
      <ResultBadge result={r.result} />
      {r.note && <span className={dues.reasonText}>{r.note}</span>}
      {r.open && (
        <>
          <span className={styles.resultActions}>
            <Button size="sm" loading={applyingId === r.id} disabled={!canResolve || (busy && applyingId !== r.id)} onClick={() => onApply(r)}>
              Apply now
            </Button>
            <Button size="sm" variant="secondary" disabled={!canResolve || busy} onClick={() => onResolve(r)}>
              Mark resolved
            </Button>
          </span>
          {!canResolve && <span className={styles.denied}>{NO_RESOLVE}</span>}
        </>
      )}
    </span>
  );
}

function OrderCell({ r, onOpenOrder }: { r: WebhookRowDto; onOpenOrder: (orderId: string) => void }) {
  if (!r.orderId) return <span>-</span>;
  const id = r.orderId;
  return (
    <Button variant="ghost" size="sm" onClick={() => onOpenOrder(id)}>
      {r.orderNo}
    </Button>
  );
}

function WebhookRows(p: RowsProps) {
  const { rows, onOpenOrder } = p;
  const cell = (r: WebhookRowDto) => <ResultCell r={r} canResolve={p.canResolve} applyingId={p.applyingId} onApply={p.onApply} onResolve={p.onResolve} />;
  const handled = (r: WebhookRowDto) => (r.handledAt ? formatDateTime(r.handledAt) : 'Not yet');

  const columns: Column<WebhookRowDto>[] = [
    { key: 'at', header: 'Received at', cell: (r) => <span className={feeStyles.num}>{formatDateTime(r.receivedAt)}</span> },
    { key: 'event', header: 'Event', cell: (r) => <span>{EVENT_LABELS[r.event]}</span> },
    { key: 'order', header: 'Order', cell: (r) => <OrderCell r={r} onOpenOrder={onOpenOrder} /> },
    { key: 'amount', header: 'Amount reported', align: 'right', cell: (r) => <span className={feeStyles.num}>{formatPaise(r.amount)}</span> },
    { key: 'hash', header: 'Payload hash', cell: (r) => <span className={styles.mono}>{shortHash(r.payloadHash)}</span> },
    { key: 'sig', header: 'Signature', cell: (r) => <SignatureBadge ok={r.signatureOk} /> },
    { key: 'handled', header: 'Handled at', cell: (r) => <span className={feeStyles.num}>{handled(r)}</span> },
    { key: 'result', header: 'Result', cell },
  ];

  return (
    <>
      <div className={feeStyles.wideTableOnly}>
        <DataTable caption="Webhook log" columns={columns} rows={rows} rowKey={(r) => r.id} />
      </div>
      <div className={feeStyles.wideCardsOnly}>
        {rows.map((r) => (
          <div key={r.id} className={feeStyles.itemCard}>
            <div className={feeStyles.itemHead}>
              <span className={feeStyles.cellName}>
                <strong>{EVENT_LABELS[r.event]}</strong>
                <span className={feeStyles.small}>{formatDateTime(r.receivedAt)}</span>
              </span>
              <strong className={feeStyles.num}>{formatPaise(r.amount)}</strong>
            </div>
            <div className={dues.cardLine}>
              <OrderCell r={r} onOpenOrder={onOpenOrder} />
              <span className={styles.inlineSig}>
                Signature <SignatureBadge ok={r.signatureOk} />
              </span>
            </div>
            <div className={dues.cardLine}>
              <span className={styles.mono}>{shortHash(r.payloadHash)}</span>
              <span>{`Handled: ${handled(r)}`}</span>
            </div>
            {cell(r)}
          </div>
        ))}
      </div>
    </>
  );
}
