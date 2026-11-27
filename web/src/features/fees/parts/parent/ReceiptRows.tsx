import { Link, useNavigate } from 'react-router-dom';
import type { ParentReceiptRowDto } from '@/api/dto/online';
import { Badge, DataTable, type Column } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatDate, formatPaise } from '@/lib/format';
import { ReceiptStatusBadge } from '../ReceiptBits';
import { parentReceiptPath } from './paths';
import styles from './parent.module.css';

function Marks({ row }: { row: ParentReceiptRowDto }) {
  return (
    <span className={styles.badges}>
      <ReceiptStatusBadge status={row.status} chequePending={row.chequePending} />
      {row.online && <Badge tone="info">Paid online</Badge>}
    </span>
  );
}

/** The receipts of the family: a table from 640 up, cards on a phone. A cancelled receipt is struck through. */
export function ReceiptRows({ rows }: { rows: ParentReceiptRowDto[] }) {
  const navigate = useNavigate();
  const struck = (r: ParentReceiptRowDto) => (r.status === 'Cancelled' ? styles.struck : undefined);

  const columns: Column<ParentReceiptRowDto>[] = [
    {
      key: 'no',
      header: 'Receipt number',
      cell: (r) => (
        <Link to={parentReceiptPath(r.id)} className={struck(r)} onClick={(e) => e.stopPropagation()}>
          {r.no}
        </Link>
      ),
    },
    { key: 'date', header: 'Date', cell: (r) => <span className={cn(styles.num, struck(r))}>{formatDate(r.at)}</span> },
    { key: 'child', header: 'Child', cell: (r) => <span className={cn(styles.wrapText, struck(r))}>{r.studentName}</span> },
    { key: 'mode', header: 'Mode', cell: (r) => <span className={struck(r)}>{r.mode}</span> },
    { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <span className={cn(styles.num, struck(r))}>{formatPaise(r.amount)}</span> },
    { key: 'status', header: 'Status', cell: (r) => <Marks row={r} /> },
  ];

  return (
    <>
      <div className={styles.tableFrom640}>
        <DataTable caption="Receipts" columns={columns} rows={rows} rowKey={(r) => r.id} onRowClick={(r) => navigate(parentReceiptPath(r.id))} />
      </div>
      <div className={styles.cardsBelow640}>
        {rows.map((r) => (
          <div key={r.id} className={styles.listCard}>
            <div className={styles.listCardHead}>
              <Link to={parentReceiptPath(r.id)} className={struck(r)}>
                {r.no}
              </Link>
              <Marks row={r} />
            </div>
            <span className={cn(styles.wrapText, struck(r))}>
              <strong>{r.studentName}</strong>
            </span>
            <div className={styles.listCardRow}>
              <span className={styles.small}>{`${formatDate(r.at)} · ${r.mode}`}</span>
              <strong className={cn(styles.num, struck(r))}>{formatPaise(r.amount)}</strong>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
