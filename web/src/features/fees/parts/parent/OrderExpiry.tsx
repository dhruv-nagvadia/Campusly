import type { OrderDto } from '@/api/dto/online';
import { ORDER_MINUTES } from '@/domain/onlinePay';
import { formatTime } from '@/lib/format';
import styles from './parent.module.css';

/** "Valid for 30 minutes. Ends at 2:30 pm (12 minutes left)." `now` comes from a minute tick. */
export function OrderExpiry({ order, now }: { order: OrderDto; now: number }) {
  const left = Math.max(0, Math.ceil((order.expiresAt - now) / 60_000));
  const leftText = left === 0 ? 'ending now' : `${left} ${left === 1 ? 'minute' : 'minutes'} left`;
  return <p className={styles.muted}>{`Valid for ${ORDER_MINUTES} minutes. Ends at ${formatTime(order.expiresAt)} (${leftText}).`}</p>;
}
