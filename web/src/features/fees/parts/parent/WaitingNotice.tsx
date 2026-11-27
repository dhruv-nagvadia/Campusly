import type { ParentWaitingDto } from '@/api/dto/online';
import { Alert, ButtonLink } from '@/components/ui';
import { rupeeText } from '@/domain/fees';
import { formatTime } from '@/lib/format';
import { PARKED_NOTICE, payPath } from './paths';
import styles from './parent.module.css';

/** "Payments waiting": an online order that is still with the bank (or whose money reached the bank but could not be applied). Opens the order page. */
export function WaitingNotice({ waiting }: { waiting: ParentWaitingDto[] }) {
  if (waiting.length === 0) return null;
  return (
    <div className={styles.waitingList}>
      {waiting.map((w) =>
        w.parked ? (
          <Alert key={w.orderId} tone="warning" action={<ButtonLink to={payPath(w.orderId)} variant="secondary" size="sm">Open order</ButtonLink>}>
            {PARKED_NOTICE}
          </Alert>
        ) : (
          <Alert
            key={w.orderId}
            tone="info"
            action={
              <ButtonLink to={payPath(w.orderId)} variant="secondary" size="sm">
                Check status
              </ButtonLink>
            }
          >
            {`A payment of ${rupeeText(w.amount)} started at ${formatTime(w.at)} is waiting for the bank.`}
          </Alert>
        ),
      )}
    </div>
  );
}
