import { FileQuestion } from 'lucide-react';
import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { errorCode } from '@/api/dto/common';
import { useGetOrderQuery } from '@/api/endpoints/online';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, ButtonLink, EmptyState, PageHeader } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { OrderCreated } from '../parts/parent/OrderCreated';
import { OrderExpired, OrderFailed } from '../parts/parent/OrderEnded';
import { OrderPaid } from '../parts/parent/OrderPaid';
import { OrderPending } from '../parts/parent/OrderPending';
import { OrderSummaryCard } from '../parts/parent/OrderSummaryCard';
import { FEES_PATH, PARKED_NOTICE } from '../parts/parent/paths';
import { useNow } from '../parts/parent/useNow';
import styles from '../parts/parent/parent.module.css';

/** Flow 12c, screen 17 (order page): one page, five looks by order status: Created, Pending, Paid, Failed, Expired. */
export function ParentPayPage() {
  const { orderId = '' } = useParams();
  useDocumentTitle('Pay fees');
  const { data, isLoading, error, refetch } = useGetOrderQuery(orderId);
  const now = useNow();

  // The clock passed the end of an unpaid order: ask the server once, it ends the order (money already at the gateway keeps it open).
  const ranOut = !!data && (data.status === 'Created' || data.status === 'Pending') && data.expiresAt <= now;
  useEffect(() => {
    if (ranOut) void refetch();
  }, [ranOut, refetch]);

  if (error && errorCode(error) === 'NOT_FOUND') {
    return (
      <div className={styles.page}>
        <PageHeader title="Pay fees" />
        <EmptyState icon={FileQuestion} title="This order was not found." actions={<ButtonLink to={FEES_PATH}>Go to Fees</ButtonLink>} />
      </div>
    );
  }

  const parked = !!data?.parked && data.status !== 'Paid';

  return (
    <div className={styles.page}>
      <PageHeader title="Pay fees" subtitle={data ? `Order ${data.no}` : undefined} breadcrumb={[{ label: 'Fees', to: FEES_PATH }, { label: 'Pay' }]} />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <div className={styles.orderLayout}>
            <div className={styles.stack}>
              <OrderSummaryCard order={data} />
            </div>
            <div className={styles.stack}>
              {parked ? (
                <>
                  <Alert tone="warning">{PARKED_NOTICE}</Alert>
                  <div className={styles.actions}>
                    <ButtonLink to={FEES_PATH} variant="secondary">
                      Back to Fees
                    </ButtonLink>
                  </div>
                </>
              ) : (
                <>
                  {data.status === 'Created' && <OrderCreated order={data} now={now} reload={() => void refetch()} />}
                  {data.status === 'Pending' && <OrderPending order={data} now={now} />}
                  {data.status === 'Paid' && <OrderPaid order={data} />}
                  {data.status === 'Failed' && <OrderFailed order={data} />}
                  {data.status === 'Expired' && <OrderExpired />}
                </>
              )}
            </div>
          </div>
        )}
      </QueryState>
    </div>
  );
}
