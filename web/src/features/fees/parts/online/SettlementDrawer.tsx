import type { SettlementRowDto } from '@/api/dto/online';
import { Badge, Button, Drawer, KeyValueList } from '@/components/ui';
import { formatDate, formatPaise } from '@/lib/format';
import feeStyles from '../../fees.module.css';
import styles from './online.module.css';

interface Props {
  batch: SettlementRowDto;
  onClose: () => void;
  /** Open one order of the batch (this drawer closes). */
  onOpenOrder: (orderId: string) => void;
}

/** One settlement batch: the figures and the orders paid out in it. */
export function SettlementDrawer({ batch, onClose, onOpenOrder }: Props) {
  return (
    <Drawer open onClose={onClose} title={`Settlement of ${formatDate(batch.date)}`} subtitle={batch.status === 'Settled' ? `Bank reference ${batch.utr}` : 'Pending: the bank has not paid this batch yet'}>
      <div className={feeStyles.stack}>
        <KeyValueList
          items={[
            { label: 'Status', value: <Badge tone={batch.status === 'Settled' ? 'success' : 'warning'}>{batch.status}</Badge> },
            { label: 'Orders', value: String(batch.count) },
            { label: 'Amount', value: formatPaise(batch.amount) },
            { label: 'Gateway fee', value: formatPaise(batch.fee) },
            { label: 'Net to bank', value: formatPaise(batch.net) },
            { label: 'Bank reference', value: batch.status === 'Settled' ? <span className={styles.mono}>{batch.utr}</span> : '' },
          ]}
        />
        <section className={feeStyles.stackTight} aria-label="Orders in this settlement">
          <h3 className={styles.sectionTitle}>Orders in this settlement</h3>
          <ul className={styles.plainList}>
            {batch.orders.map((o) => (
              <li key={o.id} className={styles.plainItem}>
                <Button variant="ghost" size="sm" onClick={() => onOpenOrder(o.id)}>
                  {o.no}
                </Button>
                <span className={feeStyles.num}>{formatPaise(o.amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Drawer>
  );
}
