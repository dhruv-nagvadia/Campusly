import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { OrderDto } from '@/api/dto/online';
import { useCheckOrderMutation } from '@/api/endpoints/online';
import { Alert, Button, ButtonLink, Card, useToast } from '@/components/ui';
import { CancelOrderModal } from './CancelOrderModal';
import { OrderExpiry } from './OrderExpiry';
import styles from './parent.module.css';

/** The bank has not answered yet: Check status asks it; Open payment page again goes back to the gateway page when that is still possible. */
export function OrderPending({ order, now }: { order: OrderDto; now: number }) {
  const [check, { isLoading }] = useCheckOrderMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const toast = useToast();

  const onCheck = async () => {
    setProblem(null);
    try {
      const res = await check(order.id).unwrap();
      if (res.status === 'Pending') toast('Still waiting for the bank. Your money is safe.');
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  return (
    <Card title="Waiting for the bank">
      <div className={styles.stack}>
        <Alert tone="info">We have not heard from the bank yet. Your money is safe. Do not pay again.</Alert>
        <OrderExpiry order={order} now={now} />
        {problem && <Alert tone="danger">{problem}</Alert>}
        <div className={styles.actions}>
          {order.canCancel && (
            <Button variant="ghost" onClick={() => setCancelling(true)}>
              Cancel this order
            </Button>
          )}
          {order.gatewayPath && (
            <ButtonLink to={order.gatewayPath} variant="secondary">
              Open payment page again
            </ButtonLink>
          )}
          {order.canCheck && (
            <Button loading={isLoading} onClick={() => void onCheck()}>
              Check status
            </Button>
          )}
        </div>
      </div>
      <CancelOrderModal order={order} open={cancelling} onClose={() => setCancelling(false)} />
    </Card>
  );
}
