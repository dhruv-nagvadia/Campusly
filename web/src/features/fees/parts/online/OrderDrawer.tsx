import { errorMessage } from '@/api/dto/common';
import type { OnlineOrderDetailDto } from '@/api/dto/online';
import { useGetOnlineOrderQuery } from '@/api/endpoints/online';
import { Alert, Drawer, KeyValueList, Skeleton } from '@/components/ui';
import { EVENT_LABELS } from '@/domain/onlinePay';
import { formatDateTime, formatPaise } from '@/lib/format';
import { methodLabel, OrderStatusBadge, ReceiptLinks, ResultBadge, shortHash } from './onlineBits';
import feeStyles from '../../fees.module.css';
import styles from './online.module.css';

interface Props {
  schoolId: string;
  orderId: string;
  onClose: () => void;
}

/** One online order: who paid what, the lines, what happened when, what the gateway sent, and the gateway fee. Read only. */
export function OrderDrawer({ schoolId, orderId, onClose }: Props) {
  const { data, isLoading, error } = useGetOnlineOrderQuery({ schoolId, orderId });
  return (
    <Drawer open onClose={onClose} size="lg" title={data ? `Order ${data.no}` : 'Order'} subtitle={data ? formatDateTime(data.at) : undefined}>
      {isLoading ? <Skeleton lines={8} /> : error || !data ? <Alert tone="danger">{errorMessage(error)}</Alert> : <Body schoolId={schoolId} data={data} />}
    </Drawer>
  );
}

function Body({ schoolId, data }: { schoolId: string; data: OnlineOrderDetailDto }) {
  return (
    <div className={feeStyles.stack}>
      {data.parked && <Alert tone="warning">The gateway has the money, but it could not be applied yet. See the Webhook log.</Alert>}
      {data.failReason && <Alert tone="danger">{data.failReason}</Alert>}

      <KeyValueList
        items={[
          { label: 'Status', value: <OrderStatusBadge status={data.status} parked={data.parked} /> },
          { label: 'Parent', value: `${data.parentName}, ${data.maskedMobile}` },
          { label: 'Children', value: data.children.join(', ') },
          { label: 'Method', value: methodLabel(data.method) },
          { label: 'Amount', value: formatPaise(data.amount) },
          { label: 'Gateway fee (paid by the school)', value: formatPaise(data.fee) },
          { label: 'Gateway reference', value: data.gatewayRef ? <span className={styles.mono}>{data.gatewayRef}</span> : '' },
          { label: 'Receipts', value: data.status === 'Paid' ? <ReceiptLinks schoolId={schoolId} receipts={data.receipts} /> : '' },
        ]}
      />

      <section className={feeStyles.stackTight} aria-label="Lines of this order">
        <h3 className={styles.sectionTitle}>Lines</h3>
        <ul className={styles.plainList}>
          {data.lines.map((l) => (
            <li key={l.itemId} className={styles.plainItem}>
              <span className={styles.itemMain}>
                <strong>{l.studentName}</strong>
                <span className={feeStyles.small}>{l.period ? `${l.head} · ${l.period}` : l.head}</span>
              </span>
              <span className={feeStyles.num}>{formatPaise(l.amount)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={feeStyles.stackTight} aria-label="Timeline of this order">
        <h3 className={styles.sectionTitle}>Timeline</h3>
        <ol className={styles.timeline}>
          {data.timeline.map((t, i) => (
            <li key={`${t.at}-${i}`} className={styles.timelineItem}>
              <span>{t.text}</span>
              <span className={feeStyles.small}>{formatDateTime(t.at)}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className={feeStyles.stackTight} aria-label="Webhook events of this order">
        <h3 className={styles.sectionTitle}>Webhook events</h3>
        {data.events.length === 0 ? (
          <p className={feeStyles.small}>The gateway has not sent anything for this order.</p>
        ) : (
          <ul className={styles.plainList}>
            {data.events.map((w) => (
              <li key={w.id} className={styles.plainItem}>
                <span className={styles.itemMain}>
                  <span className={styles.eventHead}>
                    <strong>{EVENT_LABELS[w.event]}</strong>
                    <ResultBadge result={w.result} />
                  </span>
                  <span className={feeStyles.small}>{`${formatDateTime(w.receivedAt)} · ${formatPaise(w.amount)} · Signature ${w.signatureOk ? 'OK' : 'wrong'}`}</span>
                  <span className={feeStyles.small}>{w.note}</span>
                  <span className={styles.mono}>{shortHash(w.payloadHash)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
