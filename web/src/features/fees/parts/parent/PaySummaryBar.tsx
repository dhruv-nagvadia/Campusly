import { Button } from '@/components/ui';
import { rupeeText } from '@/domain/fees';
import type { PickSummary } from './ticks';
import styles from './parent.module.css';

interface PaySummaryBarProps {
  summary: PickSummary;
  /** Why Pay is off apart from nothing being ticked (online payment is off); null when it can be used. */
  blockedReason: string | null;
  paying: boolean;
  onPay: () => void;
}

/** The sticky bar at the bottom of Fees: what is ticked and the Pay button. */
export function PaySummaryBar({ summary, blockedReason, paying, onPay }: PaySummaryBarProps) {
  const none = summary.lines === 0;
  const kids = `${summary.children} ${summary.children === 1 ? 'child' : 'children'}`;
  const lines = `${summary.lines} ${summary.lines === 1 ? 'line' : 'lines'}`;
  const reason = blockedReason ?? (none ? 'Tick the lines you want to pay.' : null);
  return (
    <div className={styles.summaryBar} role="region" aria-label="Payment summary">
      <div className={styles.summaryText}>
        <span className={styles.summaryMain}>{none ? 'Nothing ticked yet.' : `Paying ${rupeeText(summary.total)} for ${kids}, ${lines}`}</span>
        {reason && <span className={styles.small}>{reason}</span>}
      </div>
      <Button size="lg" loading={paying} disabled={none || !!blockedReason} onClick={onPay}>
        {none ? 'Pay' : `Pay ${rupeeText(summary.total)}`}
      </Button>
    </div>
  );
}
