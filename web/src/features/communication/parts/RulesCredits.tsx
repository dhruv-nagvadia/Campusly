import { AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import type { CreditLedgerKind, CreditLedgerRowDto } from '@/api/dto/communication';
import { errorMessage } from '@/api/dto/common';
import { useGetCreditsQuery } from '@/api/endpoints/communication';
import { Alert, Badge, Button, Card, Skeleton } from '@/components/ui';
import { formatDate, formatDateTime } from '@/lib/format';
import styles from './Rules.module.css';

const SHOWN = 8;
const KIND_LABELS: Record<CreditLedgerKind, string> = { grant: 'Granted', used: 'Used', topup: 'Top-up', adjust: 'Adjustment' };

/** `2026-10-01` as a date without the time zone moving it. */
const day = (ymd: string): string => {
  const [y, m, d] = ymd.split('-').map(Number);
  return y && m && d ? formatDate(new Date(y, m - 1, d)) : ymd;
};
const num = (n: number): string => n.toLocaleString('en-IN');
const signed = (n: number): string => (n > 0 ? `+${num(n)}` : n < 0 ? `−${num(-n)}` : '0');

function LedgerRow({ row }: { row: CreditLedgerRowDto }) {
  return (
    <li className={styles.ledgerRow}>
      <span className={styles.ledgerText}>
        <span>{`${KIND_LABELS[row.kind]}: ${row.note}`}</span>
        <span className={styles.small}>{formatDateTime(row.at)}</span>
      </span>
      <span className={styles.ledgerCount}>
        {signed(row.count)}
        <span className="sr-only"> credits</span>
      </span>
    </li>
  );
}

/** Flow 14a-1, screen a4: the balance of message credits, the period, the Low state and the ledger. Fails on its own and never blocks the rules. */
export function RulesCredits({ schoolId }: { schoolId: string }) {
  const { data, isLoading, error, refetch } = useGetCreditsQuery({ schoolId });
  const [all, setAll] = useState(false);

  let body;
  if (isLoading) body = <Skeleton lines={3} />;
  else if (error || !data) {
    body = (
      <Alert
        tone="danger"
        action={
          <Button size="sm" variant="secondary" onClick={() => void refetch()}>
            Try again
          </Button>
        }
      >
        {error ? errorMessage(error) : 'Message credits could not be loaded.'}
      </Alert>
    );
  } else {
    const rows = [...data.ledger].sort((a, b) => b.at - a.at);
    const shown = all ? rows : rows.slice(0, SHOWN);
    body = (
      <div className={styles.stack}>
        <div className={styles.balanceRow}>
          <span className={styles.balance}>{num(data.balance)}</span>
          <span className={styles.balanceLabel}>{`credits left of ${num(data.granted)} granted`}</span>
        </div>
        <p className={styles.muted}>{`Period: ${day(data.periodStart)} to ${day(data.periodEnd)}. One credit is one WhatsApp or SMS message. The app notification and email use none.`}</p>
        {data.low && (
          <div className={styles.lowLine}>
            <Badge tone="warning">
              <AlertTriangle size={12} aria-hidden="true" /> Low
            </Badge>
            <span className={styles.muted}>{`Fewer than ${num(data.warnAt)} credits left. At 0, WhatsApp and SMS stop; the app notification is still sent.`}</span>
          </div>
        )}
        {rows.length === 0 ? (
          <p className={styles.muted}>No credit changes yet.</p>
        ) : (
          <>
            <ul className={styles.ledger} aria-label="Credit changes, newest first">
              {shown.map((r, i) => (
                <LedgerRow key={`${r.at}-${i}`} row={r} />
              ))}
            </ul>
            {rows.length > SHOWN && (
              <div>
                <Button size="sm" variant="secondary" onClick={() => setAll((v) => !v)}>
                  {all ? 'Show fewer' : `Show all ${rows.length}`}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  return <Card title="Message credits">{body}</Card>;
}
