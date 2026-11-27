import { Users } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import { useCreateOrderMutation, useGetParentFeesQuery } from '@/api/endpoints/online';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, ButtonLink, EmptyState, PageHeader } from '@/components/ui';
import { NO_ONLINE, ORDER_STALE } from '@/domain/onlinePay';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { ChildFeesCard } from '../parts/parent/ChildFeesCard';
import { PaySummaryBar } from '../parts/parent/PaySummaryBar';
import { payPath, RECEIPTS_PATH } from '../parts/parent/paths';
import { afterToggle, summaryOf, ticksOf, type TickCounts } from '../parts/parent/ticks';
import { WaitingNotice } from '../parts/parent/WaitingNotice';
import styles from '../parts/parent/parent.module.css';

/** Errors after which what is on screen is out of date: the page reads the fees again. */
const RELOAD_CODES = new Set(['STALE_BALANCE', 'ORDER_WAITING', 'ORDER_SEQUENCE', 'ONLINE_OFF', 'NOT_FOUND', 'YEAR_CLOSED', 'DAY_CLOSED']);

/** Flow 12c, screen 16: what each child owes, tick whole lines (the lines above a ticked line come with it), and pay them in one order. */
export function ParentFeesPage() {
  useDocumentTitle('Fees');
  const navigate = useNavigate();
  const { data, isLoading, isFetching, error, refetch } = useGetParentFeesQuery();
  const [createOrder, { isLoading: creating }] = useCreateOrderMutation();
  // The lines the parent ticked or cleared, per child. A child that is not here uses the default (see ticks.ts).
  const [picked, setPicked] = useState<TickCounts>({});
  const [problem, setProblem] = useState<string | null>(null);

  const today = data?.today ?? '';
  const children = data?.children ?? [];
  const summary = summaryOf(children, picked, today);
  const open = data?.online.open ?? false;
  const yearClosed = data?.year?.status === 'closed';
  const showBar = children.some((c) => c.lines.length > 0 && !c.left) && !yearClosed;

  const setCount = (childId: string, count: number) => {
    setProblem(null);
    setPicked((p) => ({ ...p, [childId]: count }));
  };

  const pay = async () => {
    setProblem(null);
    try {
      const order = await createOrder({ lines: summary.picks }).unwrap();
      navigate(payPath(order.id));
    } catch (e) {
      const code = errorCode(e);
      setProblem(code === 'STALE_BALANCE' ? ORDER_STALE : errorMessage(e));
      if (code && RELOAD_CODES.has(code)) {
        setPicked({});
        void refetch();
      }
    }
  };

  return (
    <div className={styles.page}>
      <PageHeader
        title="Fees"
        subtitle={data ? `${data.school.name}${data.year ? ` · Academic year ${data.year.name}` : ''}` : 'What each child owes, and how to pay it online.'}
        actions={
          <ButtonLink to={RECEIPTS_PATH} variant="secondary">
            Receipts
          </ButtonLink>
        }
      />

      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {!data.year && <Alert tone="info">No academic year is open for fees yet. Ask the school office.</Alert>}
            {yearClosed && <Alert tone="warning">This academic year is closed.</Alert>}
            {!open && data.online.reason && <Alert tone="warning">{data.online.reason}</Alert>}
            <WaitingNotice waiting={data.waiting} />
            {problem && <Alert tone="danger">{problem}</Alert>}

            {children.length === 0 ? (
              <EmptyState icon={Users} title="No child is linked to this mobile number. Ask the school office." actions={<ButtonLink to="/home" variant="secondary">Back to Home</ButtonLink>} />
            ) : (
              <div className={cn(styles.stack, isFetching && styles.dim)}>
                {children.map((c) => (
                  <ChildFeesCard
                    key={c.id}
                    child={c}
                    ticked={ticksOf(c, picked, today)}
                    onTicked={(n) => setCount(c.id, n)}
                    onToggle={(i) => setCount(c.id, afterToggle(ticksOf(c, picked, today), i))}
                  />
                ))}
              </div>
            )}

            {showBar && <PaySummaryBar summary={summary} blockedReason={open ? null : (data.online.reason ?? NO_ONLINE)} paying={creating} onPay={() => void pay()} />}
          </>
        )}
      </QueryState>
    </div>
  );
}
