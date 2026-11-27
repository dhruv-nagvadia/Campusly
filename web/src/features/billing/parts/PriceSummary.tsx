import type { QuoteDto } from '@/api/dto/billing';
import { cn } from '@/lib/cn';
import { formatINR } from '@/lib/format';
import styles from '../billing.module.css';

interface PriceSummaryProps {
  quote: QuoteDto;
}

/** Plan, add-ons, coupon as its own line, GST and total. Perks show as free lines. */
export function PriceSummary({ quote }: PriceSummaryProps) {
  if (quote.needsQuote) {
    return <p className={styles.muted}>Enterprise is priced for your school. We will set the price with you after you create the school.</p>;
  }
  return (
    <dl className={styles.summary} aria-label="Price">
      {quote.lines.map((l) => (
        <div key={l.key} className={cn(styles.summaryRow, l.kind === 'discount' && styles.discount)}>
          <dt>{l.label}</dt>
          <dd>{l.kind === 'perk' ? 'Free' : l.amount < 0 ? `- ${formatINR(-l.amount)}` : formatINR(l.amount)}</dd>
        </div>
      ))}
      <div className={styles.summaryRow}>
        <dt>Amount before GST</dt>
        <dd>{formatINR(quote.taxable)}</dd>
      </div>
      <div className={styles.summaryRow}>
        <dt>GST {quote.gstPercent}%</dt>
        <dd>{formatINR(quote.gst)}</dd>
      </div>
      <div className={cn(styles.summaryRow, styles.summaryTotal)}>
        <dt>Total to pay</dt>
        <dd>{formatINR(quote.total)}</dd>
      </div>
      {quote.extraDays > 0 && <p className={styles.small}>Your coupon adds {quote.extraDays} extra days to the first year.</p>}
    </dl>
  );
}
