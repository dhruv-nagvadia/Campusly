import type { InvoiceDto } from '@/api/dto/billing';
import { Badge, Button, Drawer, KeyValueList } from '@/components/ui';
import { formatDate, formatINR } from '@/lib/format';
import { METHOD_LABEL } from '../billingLabels';
import styles from '../billing.module.css';

const KIND = { first: 'First payment', renewal: 'Renewal', restore: 'Restore' } as const;

interface InvoiceDrawerProps {
  invoice: InvoiceDto | null;
  onClose: () => void;
}

/** One tax invoice, billed to the Trust with the school on the line. */
export function InvoiceDrawer({ invoice, onClose }: InvoiceDrawerProps) {
  return (
    <Drawer
      open={!!invoice}
      onClose={onClose}
      title={invoice ? `Invoice ${invoice.number}` : 'Invoice'}
      subtitle={invoice ? `${KIND[invoice.kind]} · ${formatDate(invoice.issuedAt)}` : undefined}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {invoice && (
        <div className={styles.invoice}>
          <KeyValueList
            items={[
              { label: 'Billed to', value: invoice.trustName },
              { label: 'GSTIN', value: invoice.trustGstin },
              { label: 'School', value: invoice.schoolName },
              { label: 'Paid with', value: METHOD_LABEL[invoice.method] },
              { label: 'Status', value: <Badge tone={invoice.status === 'paid' ? 'success' : 'neutral'}>{invoice.status === 'paid' ? 'Paid' : 'Refunded'}</Badge> },
              { label: 'Credit note', value: invoice.creditNote ?? '' },
              { label: 'Refunded on', value: invoice.refundedAt ? formatDate(invoice.refundedAt) : '' },
            ]}
          />
          <ul className={styles.lineList}>
            {invoice.lines.map((l, i) => (
              <li key={i}>
                <span>{l.label}</span>
                <span>{l.amount === 0 ? 'Free' : l.amount < 0 ? `- ${formatINR(-l.amount)}` : formatINR(l.amount)}</span>
              </li>
            ))}
          </ul>
          <dl className={styles.summary} aria-label="Totals">
            <div className={styles.summaryRow}>
              <dt>Amount before GST</dt>
              <dd>{formatINR(invoice.subtotal - invoice.discount)}</dd>
            </div>
            <div className={styles.summaryRow}>
              <dt>GST {invoice.gstPercent}%</dt>
              <dd>{formatINR(invoice.gst)}</dd>
            </div>
            <div className={`${styles.summaryRow} ${styles.summaryTotal}`}>
              <dt>Total</dt>
              <dd>{formatINR(invoice.total)}</dd>
            </div>
          </dl>
          {!invoice.trustGstin && <p className={styles.small}>Add your Trust GSTIN in the Trust profile so it appears on your invoices.</p>}
        </div>
      )}
    </Drawer>
  );
}
