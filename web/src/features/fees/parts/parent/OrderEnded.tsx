import { CircleSlash, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { OrderDto } from '@/api/dto/online';
import { useCreateOrderMutation } from '@/api/endpoints/online';
import { Alert, Button, ButtonLink, Card } from '@/components/ui';
import { ORDER_STALE } from '@/domain/onlinePay';
import { FEES_PATH, payPath } from './paths';
import styles from './parent.module.css';

/** The payment failed: nothing was taken. Try again makes a new order on the same lines while the balances still match. */
export function OrderFailed({ order }: { order: OrderDto }) {
  const navigate = useNavigate();
  const [create, { isLoading }] = useCreateOrderMutation();
  const [problem, setProblem] = useState<string | null>(null);

  const retry = async () => {
    setProblem(null);
    try {
      const next = await create({ lines: order.lines.map((l) => ({ itemId: l.itemId, balance: l.amount })) }).unwrap();
      navigate(payPath(next.id));
    } catch (e) {
      setProblem(errorCode(e) === 'STALE_BALANCE' ? ORDER_STALE : errorMessage(e));
    }
  };

  return (
    <Card>
      <div className={styles.stack}>
        <p className={`${styles.resultMark} ${styles.markBad}`}>
          <XCircle size={28} aria-hidden="true" />
          <span>The payment did not go through. No money was taken.</span>
        </p>
        {order.failReason && <p className={styles.muted}>{`Reason: ${order.failReason}`}</p>}
        {problem && <Alert tone="danger">{problem}</Alert>}
        <div className={styles.actions}>
          <ButtonLink to={FEES_PATH} variant="secondary">
            Back to Fees
          </ButtonLink>
          <Button loading={isLoading} onClick={() => void retry()}>
            Try again
          </Button>
        </div>
      </div>
    </Card>
  );
}

/** The order ended (30 minutes passed, or it was cancelled). */
export function OrderExpired() {
  return (
    <Card>
      <div className={styles.stack}>
        <p className={styles.resultMark}>
          <CircleSlash size={28} aria-hidden="true" />
          <span>This order has ended. Please start again from Fees.</span>
        </p>
        <div className={styles.actions}>
          <ButtonLink to={FEES_PATH}>Go to Fees</ButtonLink>
        </div>
      </div>
    </Card>
  );
}
