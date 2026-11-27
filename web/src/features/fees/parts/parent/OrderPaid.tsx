import { CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { OrderDto } from '@/api/dto/online';
import { ButtonLink, Card, KeyValueList } from '@/components/ui';
import { rupeeText } from '@/domain/fees';
import { formatDateTime, formatPaise } from '@/lib/format';
import { FEES_PATH, parentReceiptPath, RECEIPTS_PATH } from './paths';
import styles from './parent.module.css';

/** The payment was applied: the tick, the reference, the receipts made (one per child) and where the message went. */
export function OrderPaid({ order }: { order: OrderDto }) {
  return (
    <Card>
      <div className={styles.stack}>
        <p className={`${styles.resultMark} ${styles.markOk}`}>
          <CheckCircle2 size={28} aria-hidden="true" />
          <span>{`Payment received. ${rupeeText(order.amount)} paid.`}</span>
        </p>
        <KeyValueList
          items={[
            { label: 'Gateway reference', value: order.gatewayRef },
            { label: 'Date and time', value: order.paidAt ? formatDateTime(order.paidAt) : '' },
          ]}
        />
        {order.receipts.length > 0 && (
          <div className={styles.stackTight}>
            <strong>Receipts made</strong>
            <ul className={styles.receiptLinks}>
              {order.receipts.map((r) => (
                <li key={r.id} className={styles.receiptLink}>
                  <Link to={parentReceiptPath(r.id)}>{r.no}</Link>
                  <span className={styles.wrapText}>{r.studentName}</span>
                  <span className={styles.num}>{formatPaise(r.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className={styles.muted}>{`A message was sent to ${order.maskedMobile}.`}</p>
        <div className={styles.actions}>
          <ButtonLink to={FEES_PATH} variant="secondary">
            Back to Fees
          </ButtonLink>
          <ButtonLink to={RECEIPTS_PATH}>Receipts</ButtonLink>
        </div>
      </div>
    </Card>
  );
}
