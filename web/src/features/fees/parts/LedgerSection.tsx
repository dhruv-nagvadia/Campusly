import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { LedgerDto, LedgerRowDto } from '@/api/dto/collection';
import { useGetStudentLedgerQuery } from '@/api/endpoints/collection';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, DataTable, EmptyState, Select, type BadgeTone, type Column } from '@/components/ui';
import type { LedgerKind } from '@/domain/collection';
import { formatDateTime, formatPaise } from '@/lib/format';
import { ScrollText } from 'lucide-react';
import { collectPath, receiptPath } from './ReceiptBits';
import styles from '../fees.module.css';

interface Props {
  schoolId: string;
  studentId: string;
  onCharge: () => void;
  onRefund: () => void;
}

type Chip = 'all' | 'billed' | 'paid' | 'adjust';
const CHIPS: { id: Chip; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'billed', label: 'Billed' },
  { id: 'paid', label: 'Paid' },
  { id: 'adjust', label: 'Adjustments' },
];
const GROUP: Record<LedgerKind, Chip> = {
  Billed: 'billed',
  Charge: 'billed',
  Fine: 'billed',
  Receipt: 'paid',
  'Credit used': 'paid',
  Concession: 'adjust',
  'Cancelled receipt': 'adjust',
  Refund: 'adjust',
  'Credit added': 'adjust',
  Waiver: 'adjust',
  'Cheque bounced': 'adjust',
};
const TONE: Partial<Record<LedgerKind, BadgeTone>> = { Receipt: 'success', 'Cancelled receipt': 'neutral', Refund: 'info', 'Cheque bounced': 'danger', Charge: 'warning', Fine: 'warning' };

/** Screen 10: every money event of one child for a year, newest first, with the running balance. Read only. */
export function LedgerSection({ schoolId, studentId, onCharge, onRefund }: Props) {
  const [yearId, setYearId] = useState('');
  const { data, isLoading, error, refetch } = useGetStudentLedgerQuery({ schoolId, studentId, yearId });
  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
      {data && <Ledger data={data} schoolId={schoolId} studentId={studentId} onYear={setYearId} onCharge={onCharge} onRefund={onRefund} />}
    </QueryState>
  );
}

function Ledger({ data, schoolId, studentId, onYear, onCharge, onRefund }: { data: LedgerDto; schoolId: string; studentId: string; onYear: (id: string) => void; onCharge: () => void; onRefund: () => void }) {
  const [chip, setChip] = useState<Chip>('all');
  const rows = data.rows.filter((r) => chip === 'all' || GROUP[r.kind] === chip);
  const detail = (r: LedgerRowDto) =>
    r.receiptId ? <Link to={receiptPath(schoolId, r.receiptId)}>{r.detail}</Link> : r.requestId ? <Link to={`/schools/${schoolId}/approvals?request=${r.requestId}`}>{r.detail}</Link> : r.detail;
  const money = (r: LedgerRowDto) => (r.amount === 0 ? '-' : `${r.amount > 0 ? '+' : '-'} ${formatPaise(Math.abs(r.amount))}`);
  const columns: Column<LedgerRowDto>[] = [
    { key: 'date', header: 'Date', cell: (r) => formatDateTime(r.at) },
    { key: 'kind', header: 'Entry', cell: (r) => <Badge tone={TONE[r.kind] ?? 'neutral'}>{r.kind}</Badge> },
    { key: 'detail', header: 'Detail', cell: detail },
    { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <span className={styles.num}>{money(r)}</span> },
    { key: 'balance', header: 'Balance after', align: 'right', cell: (r) => <span className={styles.num}>{formatPaise(r.balanceAfter)}</span> },
    { key: 'by', header: 'By', cell: (r) => r.by || '-' },
  ];

  return (
    <Card
      title="Ledger"
      actions={
        <span className={styles.inline}>
          {data.can.collect && (
            <ButtonLink to={collectPath(schoolId, studentId)} size="sm">
              Collect fees
            </ButtonLink>
          )}
          {data.can.charge && (
            <Button size="sm" variant="secondary" onClick={onCharge}>
              Add a charge
            </Button>
          )}
          {data.can.refund && data.summary.credit > 0 && (
            <Button size="sm" variant="secondary" onClick={onRefund}>
              Refund credit
            </Button>
          )}
        </span>
      }
    >
      <div className={styles.stack}>
        {data.years.length > 1 && (
          <div style={{ maxWidth: 220 }}>
            <Select label="Academic year" value={data.year?.id ?? ''} onChange={(e) => onYear(e.target.value)} options={data.years.map((y) => ({ value: y.id, label: y.name }))} />
          </div>
        )}
        {data.reason && <Alert tone="info">{data.reason}</Alert>}
        {data.left && <Alert tone="warning">Left school. The balance below is still due.</Alert>}
        <div className={styles.kpis}>
          <Tile label="Billed" value={data.summary.billed} />
          <Tile label="Concessions" value={data.summary.concessions} />
          <Tile label="Paid" value={data.summary.paid} />
          <Tile label="Refunded" value={data.summary.refunded} />
          <Tile label="Balance" value={data.summary.balance} />
          <Tile label="Credit" value={data.summary.credit} />
        </div>
        {data.creditNote && <p className={styles.small}>{data.creditNote}</p>}
        <div className={styles.inline} role="group" aria-label="Entry type">
          {CHIPS.map((c) => (
            <Button key={c.id} size="sm" variant={chip === c.id ? 'primary' : 'secondary'} aria-pressed={chip === c.id} onClick={() => setChip(c.id)}>
              {c.label}
            </Button>
          ))}
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={ScrollText} title="No entries yet.">
            Fees billed, payments and changes for this year appear here.
          </EmptyState>
        ) : (
          <>
            <div className={styles.wideTableOnly}>
              <DataTable caption="Ledger entries" columns={columns} rows={rows} rowKey={(r) => r.id} />
            </div>
            <div className={styles.wideCardsOnly}>
              {rows.map((r) => (
                <div key={r.id} className={styles.itemCard}>
                  <div className={styles.itemHead}>
                    <Badge tone={TONE[r.kind] ?? 'neutral'}>{r.kind}</Badge>
                    <span className={styles.small}>{formatDateTime(r.at)}</span>
                  </div>
                  <span>{detail(r)}</span>
                  <span className={styles.small}>{`${money(r)} · Balance after ${formatPaise(r.balanceAfter)}${r.by ? ` · ${r.by}` : ''}`}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className={styles.kpi}>
      <span className={styles.kpiLabel}>{label}</span>
      <span className={styles.kpiValue}>{formatPaise(value)}</span>
    </div>
  );
}
