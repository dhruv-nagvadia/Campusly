import { Lock, Megaphone, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { CircularRowDto, CircularStatus } from '@/api/dto/communication';
import { useGetCircularsQuery } from '@/api/endpoints/communication';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader, Skeleton, Tabs } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import styles from '../circulars.module.css';
import { CircularPager } from '../parts/CircularList';
import { audienceCountText, CircularChips, pageCount, ReadBar, whenText } from '../parts/CircularUi';

type Tab = '' | 'awaiting' | 'sent' | 'returned';
const TABS: { id: Tab; label: string }[] = [
  { id: '', label: 'All' },
  { id: 'awaiting', label: 'Awaiting approval' },
  { id: 'sent', label: 'Sent' },
  { id: 'returned', label: 'Returned' },
];
const EMPTY_TAB: Record<Exclude<Tab, ''>, string> = { awaiting: 'No circular is waiting for approval.', sent: 'No circular has been sent yet.', returned: 'No circular has been returned.' };

/** What the card says about the state of one circular. */
function StateLine({ row }: { row: CircularRowDto }) {
  switch (row.status) {
    case 'sent':
    case 'withdrawn':
      return <ReadBar percent={row.readPercent} readCount={row.readCount} />;
    case 'awaiting':
      return <p className={styles.body}>Waiting for approval. Parents do not see it yet.</p>;
    case 'returned':
      return <p className={styles.body}>Returned by the approver. Open it to see why.</p>;
    default:
      return <p className={styles.body}>Drawn back. Nothing was sent.</p>;
  }
}

/** Flow 14a-1, screen A6: the teacher's own circulars, with what happened to each, and the way to write one. */
export function MyCircularsPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Class circulars');
  const [tab, setTab] = useState<Tab>('');
  const [page, setPage] = useState(1);
  const status: CircularStatus | undefined = tab === '' ? undefined : tab;
  const { data, isLoading, isFetching, error, refetch } = useGetCircularsQuery({ schoolId, ...(status ? { status } : {}), ...(page > 1 ? { page } : {}) });

  const denied = isApiError(error) && error.status === 403;
  const header = (
    <PageHeader
      title="Class circulars"
      subtitle="Write to the parents of your classes. An approver reads it before parents do."
      actions={
        data &&
        (data.can.send ? (
          <ButtonLink to={`/schools/${schoolId}/circulars/new`} iconLeft={<Plus size={16} aria-hidden="true" />}>
            Write a circular
          </ButtonLink>
        ) : (
          <Button iconLeft={<Plus size={16} aria-hidden="true" />} disabled title={data.sendReason ?? undefined}>
            Write a circular
          </Button>
        ))
      }
    />
  );

  if (denied) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={Lock} title="You do not have access to circulars.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  const changeTab = (id: string) => {
    setTab(id as Tab);
    setPage(1);
  };

  return (
    <div className={styles.page}>
      {header}
      {data && !data.can.send && data.sendReason && <p className={styles.reasonLine}>{data.sendReason}</p>}
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={6}>
        {data && (
          <>
            {error && (
              <Alert
                tone="danger"
                title="We could not refresh this"
                action={
                  <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                    Try again
                  </Button>
                }
              >
                {errorMessage(error)}
              </Alert>
            )}
            <Tabs label="Status" value={tab} onChange={changeTab} items={TABS} />
            <Card padded={false}>
              <div className={cn(isFetching && styles.busy)} aria-busy={isFetching || undefined}>
                {data.items.length === 0 ? (
                  isFetching ? (
                    <div className={styles.cards}>
                      <Skeleton lines={4} />
                    </div>
                  ) : (
                    <EmptyState
                      icon={Megaphone}
                      title={tab === '' ? 'You have not written a circular yet.' : EMPTY_TAB[tab]}
                      actions={
                        tab === '' && data.can.send ? (
                          <ButtonLink to={`/schools/${schoolId}/circulars/new`} size="sm">
                            Write a circular
                          </ButtonLink>
                        ) : undefined
                      }
                    >
                      {tab === '' ? data.sendReason : null}
                    </EmptyState>
                  )
                ) : (
                  <>
                    <ul className={cn(styles.cards, styles.cardsThree)} aria-label="Your circulars">
                      {data.items.map((r) => (
                        <li key={r.id} className={styles.card}>
                          <div className={styles.cardHead}>
                            <Link className={styles.titleLink} to={`/schools/${schoolId}/circulars/${r.id}`}>
                              {r.title}
                            </Link>
                            <span className={styles.small}>{`${r.number} · ${whenText(r.at)}`}</span>
                          </div>
                          <CircularChips row={r} />
                          <p className={styles.body}>{`${r.audienceLabel} · ${audienceCountText(r)}`}</p>
                          <StateLine row={r} />
                          {r.status === 'returned' && (
                            <div className={styles.cardActions}>
                              <ButtonLink to={`/schools/${schoolId}/circulars/${r.id}/edit`} size="sm">
                                Edit and send again
                              </ButtonLink>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                    <CircularPager page={data.page} pages={pageCount(data.total, data.pageSize)} total={data.total} noun={data.total === 1 ? 'circular' : 'circulars'} onPage={setPage} />
                  </>
                )}
              </div>
            </Card>
          </>
        )}
      </QueryState>
    </div>
  );
}
