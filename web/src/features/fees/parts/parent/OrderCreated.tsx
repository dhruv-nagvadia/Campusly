import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { OrderDto } from '@/api/dto/online';
import { useStartOrderMutation } from '@/api/endpoints/online';
import { Alert, Button, ButtonLink, Card, Radio, RadioGroup } from '@/components/ui';
import { rupeeText } from '@/domain/fees';
import { NO_ONLINE, type PayMethod } from '@/domain/onlinePay';
import { CancelOrderModal } from './CancelOrderModal';
import { OrderExpiry } from './OrderExpiry';
import { FEES_PATH } from './paths';
import styles from './parent.module.css';

interface OrderCreatedProps {
  order: OrderDto;
  now: number;
  /** Reads the order again (it may have ended meanwhile). */
  reload: () => void;
}

/** A new order: choose how to pay, then go to the payment page. */
export function OrderCreated({ order, now, reload }: OrderCreatedProps) {
  const navigate = useNavigate();
  const [start, { isLoading }] = useStartOrderMutation();
  const [chosen, setChosen] = useState<PayMethod | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const method = chosen ?? order.methods[0] ?? null;

  const pay = async () => {
    if (!method) return;
    setProblem(null);
    try {
      const res = await start({ id: order.id, method }).unwrap();
      navigate(res.gatewayPath);
    } catch (e) {
      setProblem(errorMessage(e));
      reload();
    }
  };

  const blocked = !order.canPay || !method;
  return (
    <Card title="Pay with">
      <div className={styles.stack}>
        <OrderExpiry order={order} now={now} />
        {order.methods.length > 0 ? (
          <RadioGroup legend="Pay with">
            {order.methods.map((m) => (
              <Radio key={m} name="method" label={m} value={m} checked={method === m} onChange={() => setChosen(m)} />
            ))}
          </RadioGroup>
        ) : null}
        <p className={styles.muted}>{`You pay exactly ${rupeeText(order.amount)}. The school pays the gateway fee.`}</p>
        {blocked && <Alert tone="warning">{NO_ONLINE}</Alert>}
        {problem && <Alert tone="danger">{problem}</Alert>}
        <div className={styles.actions}>
          {order.canCancel && (
            <Button variant="ghost" onClick={() => setCancelling(true)}>
              Cancel this order
            </Button>
          )}
          <ButtonLink to={FEES_PATH} variant="secondary">
            Back
          </ButtonLink>
          <Button loading={isLoading} disabled={blocked} onClick={() => void pay()}>
            {`Pay ${rupeeText(order.amount)}`}
          </Button>
        </div>
      </div>
      <CancelOrderModal order={order} open={cancelling} onClose={() => setCancelling(false)} />
    </Card>
  );
}
