import type { OrderDto } from '@/api/dto/online';
import { Card } from '@/components/ui';
import { formatPaise } from '@/lib/format';
import styles from './parent.module.css';

/** What the order is for: its lines (child, fee head, period, amount) and the total. Read only. */
export function OrderSummaryCard({ order }: { order: OrderDto }) {
  return (
    <Card title="Order summary">
      <div className={styles.stack}>
        <ul className={styles.orderLines} aria-label="Lines of this order">
          {order.lines.map((l) => (
            <li key={l.itemId} className={styles.orderLine}>
              <span className={styles.orderLineName}>
                <strong>{l.head}</strong>
                <span className={styles.small}>{`${l.studentName}${l.period ? ` · ${l.period}` : ''}`}</span>
              </span>
              <span className={styles.num}>{formatPaise(l.amount)}</span>
            </li>
          ))}
        </ul>
        <div className={styles.orderTotal}>
          <span>Total</span>
          <span className={styles.num}>{formatPaise(order.amount)}</span>
        </div>
        <span className={styles.small}>{`Order number ${order.no}`}</span>
      </div>
    </Card>
  );
}
