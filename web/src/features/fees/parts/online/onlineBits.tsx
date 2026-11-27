import { Link } from 'react-router-dom';
import { Badge, type BadgeTone } from '@/components/ui';
import type { OrderStatus, PayMethod, WebhookFilter } from '@/domain/onlinePay';
import { receiptPath } from '../ReceiptBits';
import dues from '../../dues.module.css';
import styles from './online.module.css';

/** Small pieces shared by the four tabs of the Online payments page: badges, labels, links. */

export type OnlineTab = 'orders' | 'settlements' | 'webhooks' | 'settings';

const ORDER_TONE: Record<OrderStatus, BadgeTone> = { Created: 'neutral', Pending: 'warning', Paid: 'success', Failed: 'danger', Expired: 'neutral' };

/** The status of an order. An order whose confirmation is parked also says "Needs attention". */
export function OrderStatusBadge({ status, parked }: { status: OrderStatus; parked: boolean }) {
  return (
    <span className={dues.badges}>
      <Badge tone={ORDER_TONE[status]}>{status}</Badge>
      {parked && <Badge tone="warning">Needs attention</Badge>}
    </span>
  );
}

const RESULT_TONE: Record<Exclude<WebhookFilter, 'All'>, BadgeTone> = {
  Applied: 'success',
  Duplicate: 'neutral',
  'Needs attention': 'warning',
  Resolved: 'info',
  Rejected: 'danger',
  Ignored: 'neutral',
};

export function ResultBadge({ result }: { result: Exclude<WebhookFilter, 'All'> }) {
  return <Badge tone={RESULT_TONE[result]}>{result}</Badge>;
}

/** The check of the gateway's signature: a wrong one is never applied. */
export function SignatureBadge({ ok }: { ok: boolean }) {
  return <Badge tone={ok ? 'success' : 'danger'}>{ok ? 'OK' : 'Wrong'}</Badge>;
}

/** The method of an order; an order that has not been opened at the gateway has none yet. */
export const methodLabel = (method: PayMethod | null): string => method ?? 'Not chosen yet';

/** The first 12 characters of the payload hash, enough to compare by eye. */
export const shortHash = (hash: string): string => hash.slice(0, 12);

/** Rupees with two decimals, for a CSV file. */
export const rupees = (paise: number): string => (paise / 100).toFixed(2);

/** Receipt numbers of a paid order, each opening the receipt. A click on a link never opens the row behind it. */
export function ReceiptLinks({ schoolId, receipts }: { schoolId: string; receipts: { id: string; no: string }[] }) {
  if (receipts.length === 0) return <span>-</span>;
  return (
    <span className={styles.linkList}>
      {receipts.map((r) => (
        <Link key={r.id} to={receiptPath(schoolId, r.id)} onClick={(e) => e.stopPropagation()}>
          {r.no}
        </Link>
      ))}
    </span>
  );
}
