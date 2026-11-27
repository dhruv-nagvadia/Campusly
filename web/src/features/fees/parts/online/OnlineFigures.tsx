import { Link } from 'react-router-dom';
import type { OnlineTotals } from '@/api/dto/online';
import { Skeleton } from '@/components/ui';
import { formatPaise } from '@/lib/format';
import feeStyles from '../../fees.module.css';

interface Props {
  /** Undefined while the figures load. */
  totals: OnlineTotals | undefined;
  /** Where "Needs attention" goes: the Webhook log filtered to what needs the Accountant. */
  attentionTo: string;
}

/** The four numbers at the top: money in today and this month, orders waiting for the bank, events waiting for the Accountant. */
export function OnlineFigures({ totals, attentionTo }: Props) {
  if (!totals) return <Skeleton lines={2} />;
  return (
    <div className={feeStyles.kpis}>
      <div className={feeStyles.kpi}>
        <span className={feeStyles.kpiLabel}>Online today</span>
        <span className={feeStyles.kpiValue}>{formatPaise(totals.today)}</span>
      </div>
      <div className={feeStyles.kpi}>
        <span className={feeStyles.kpiLabel}>Online this month</span>
        <span className={feeStyles.kpiValue}>{formatPaise(totals.month)}</span>
      </div>
      <div className={feeStyles.kpi}>
        <span className={feeStyles.kpiLabel}>Waiting for the bank</span>
        <span className={feeStyles.kpiValue}>{totals.waiting}</span>
      </div>
      <Link to={attentionTo} className={feeStyles.tile} aria-label={`Needs attention: ${totals.attention}. Open the Webhook log.`}>
        <span className={feeStyles.tileTitle}>Needs attention</span>
        <span className={feeStyles.tileValue}>{totals.attention}</span>
      </Link>
    </div>
  );
}
