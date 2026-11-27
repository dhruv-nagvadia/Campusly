import { Landmark } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { SettlementRowDto } from '@/api/dto/online';
import { useGetSettlementsQuery, useLogOnlineExportMutation } from '@/api/endpoints/online';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, DataTable, EmptyState, useToast, type Column } from '@/components/ui';
import { FEE_BPS, PAY_METHODS } from '@/domain/onlinePay';
import { formatDate, formatPaise } from '@/lib/format';
import { downloadText } from '../../../staff/importFile';
import { settlementsCsv } from './onlineCsv';
import { OrderDrawer } from './OrderDrawer';
import { SettlementDrawer } from './SettlementDrawer';
import dues from '../../dues.module.css';
import feeStyles from '../../fees.module.css';
import styles from './online.module.css';

/** "UPI 0%, Card 2%, Net banking 1.5%": the simulated rates, from the same table the server uses. */
const RATES = PAY_METHODS.map((m) => `${m} ${FEE_BPS[m] / 100}%`).join(', ');
const FEE_NOTE = `Gateway fees: ${RATES}. The school pays the fee; the parent pays exactly the fees due.`;

const StatusBadge = ({ status }: { status: SettlementRowDto['status'] }) => <Badge tone={status === 'Settled' ? 'success' : 'warning'}>{status}</Badge>;

/** Tab 2: one batch per settlement date. A row opens the orders in the batch; an order opens its own drawer. Read only. */
export function SettlementsTab({ schoolId }: { schoolId: string }) {
  const toast = useToast();
  const { data, isLoading, error, refetch } = useGetSettlementsQuery({ schoolId });
  const [logExport] = useLogOnlineExportMutation();
  const [date, setDate] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const rows = data?.rows ?? [];
  const batch = rows.find((r) => r.date === date);

  const exportCsv = () => {
    downloadText('online-settlements.csv', settlementsCsv(rows));
    void logExport({ schoolId, what: 'settlements', count: rows.length }).unwrap().catch((e: unknown) => toast(errorMessage(e), 'danger'));
    toast('Export done.');
  };

  return (
    <div className={feeStyles.stack}>
      <Alert tone="info">{FEE_NOTE}</Alert>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data && (
          <Card padded={false}>
            <div className={dues.toolbar}>
              <span>{`${rows.length} ${rows.length === 1 ? 'settlement' : 'settlements'}`}</span>
              <Button variant="secondary" disabled={rows.length === 0} onClick={exportCsv}>
                Export CSV
              </Button>
            </div>
            {rows.length === 0 ? <EmptyState icon={Landmark} title="No settlements yet." /> : <SettlementRows rows={rows} onOpen={setDate} />}
          </Card>
        )}
      </QueryState>
      {batch && (
        <SettlementDrawer
          batch={batch}
          onClose={() => setDate(null)}
          onOpenOrder={(id) => {
            setDate(null);
            setOrderId(id);
          }}
        />
      )}
      {orderId && <OrderDrawer schoolId={schoolId} orderId={orderId} onClose={() => setOrderId(null)} />}
    </div>
  );
}

function SettlementRows({ rows, onOpen }: { rows: SettlementRowDto[]; onOpen: (date: string) => void }) {
  const columns: Column<SettlementRowDto>[] = [
    { key: 'date', header: 'Settlement date', cell: (r) => <strong className={feeStyles.num}>{formatDate(r.date)}</strong> },
    { key: 'count', header: 'Orders', align: 'right', cell: (r) => <span className={feeStyles.num}>{r.count}</span> },
    { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <span className={feeStyles.num}>{formatPaise(r.amount)}</span> },
    { key: 'fee', header: 'Gateway fee', align: 'right', cell: (r) => <span className={feeStyles.num}>{formatPaise(r.fee)}</span> },
    { key: 'net', header: 'Net to bank', align: 'right', cell: (r) => <strong className={feeStyles.num}>{formatPaise(r.net)}</strong> },
    { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
    { key: 'utr', header: 'Bank reference', cell: (r) => <span className={styles.mono}>{r.status === 'Settled' ? r.utr : '-'}</span> },
  ];

  return (
    <>
      <div className={feeStyles.wideTableOnly}>
        <DataTable caption="Settlements" columns={columns} rows={rows} rowKey={(r) => r.date} onRowClick={(r) => onOpen(r.date)} />
      </div>
      <div className={feeStyles.wideCardsOnly}>
        {rows.map((r) => (
          <div key={r.date} className={feeStyles.itemCard}>
            <div className={feeStyles.itemHead}>
              <strong>{formatDate(r.date)}</strong>
              <StatusBadge status={r.status} />
            </div>
            <div className={dues.cardLine}>
              <span>{`${r.count} ${r.count === 1 ? 'order' : 'orders'}, ${formatPaise(r.amount)}`}</span>
              <span>{`Fee ${formatPaise(r.fee)}`}</span>
            </div>
            <div className={dues.cardLine}>
              <span>Net to bank</span>
              <strong className={feeStyles.num}>{formatPaise(r.net)}</strong>
            </div>
            {r.status === 'Settled' && <span className={styles.mono}>{r.utr}</span>}
            <div className={feeStyles.cardActions}>
              <Button size="sm" variant="secondary" onClick={() => onOpen(r.date)}>
                {`Orders of ${formatDate(r.date)}`}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
