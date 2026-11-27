import { Inbox } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useGetMyRequestsQuery } from '@/api/endpoints/approvals';
import { QueryState } from '@/components/layout/QueryState';
import { Card, EmptyState, PageHeader, Tabs } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { DecisionModals, type Decision } from '../parts/DecisionModals';
import { LinkedRow, RequestRow } from '../parts/RequestList';
import { RequestPanel } from '../parts/RequestPanel';
import styles from '../approvals.module.css';

type Filter = 'open' | 'mine' | 'all';

/** Flow 11, screen 4: follow every request I raised, what waits and with whom. */
export function MyRequestsPage() {
  useDocumentTitle('My requests');
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>('open');
  const [decision, setDecision] = useState<Decision | null>(null);
  const { data, isLoading, error, refetch } = useGetMyRequestsQuery({ filter });
  const openId = params.get('request');
  const setOpen = (id: string | null) =>
    setParams((p) => {
      const next = new URLSearchParams(p);
      if (id) next.set('request', id);
      else next.delete('request');
      return next;
    }, { replace: true });

  return (
    <div className={styles.page}>
      <PageHeader title="My requests" subtitle="Follow every request you raised, and see what waits and with whom." />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <Card padded={false}>
            <div className={styles.stack} style={{ padding: 'var(--space-16)' }}>
              <div className={styles.tabsWrap}>
                <Tabs
                  label="My requests"
                  items={[
                    { id: 'open', label: 'Open', count: data.counts.open },
                    { id: 'mine', label: 'Raised by me', count: data.counts.mine },
                    { id: 'all', label: 'All', count: data.counts.all },
                  ]}
                  value={filter}
                  onChange={(id) => setFilter(id as Filter)}
                />
              </div>
            </div>
            {data.items.length === 0 && data.linked.length === 0 ? (
              <EmptyState icon={Inbox} title="Nothing here">
                {filter === 'open' ? 'No request of your school is waiting for a decision.' : filter === 'mine' ? 'You have not raised a request yet.' : 'No request has been raised yet.'}
              </EmptyState>
            ) : (
              <ul className={styles.list}>
                {data.items.map((r) => (
                  <RequestRow key={r.id} row={r} showSchool={false} allowWithdraw allowDecide={false} onOpen={(row) => setOpen(row.no)} onDecide={setDecision} />
                ))}
                {data.linked.map((l) => (
                  <LinkedRow key={l.href + l.title} item={l} showSchool={false} />
                ))}
              </ul>
            )}
          </Card>
        )}
      </QueryState>
      <RequestPanel requestId={openId} onClose={() => setOpen(null)} />
      <DecisionModals decision={decision} onClose={() => setDecision(null)} />
    </div>
  );
}
