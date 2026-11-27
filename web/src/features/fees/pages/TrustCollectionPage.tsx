import { School } from 'lucide-react';
import { useGetCollectionDashboardQuery } from '@/api/endpoints/collection';
import { useGetSchoolsQuery } from '@/api/endpoints/schools';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, ButtonLink, Card, EmptyState, PageHeader, Skeleton } from '@/components/ui';
import { formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import styles from '../fees.module.css';

/** Flow 12a for trustees: one card per school with today's collection and the year so far. Links open that school's own collection pages (read only for a trustee). */
export function TrustCollectionPage() {
  useDocumentTitle('Fee dashboard');
  const { data, isLoading, error, refetch } = useGetSchoolsQuery();
  return (
    <div className={styles.page}>
      <PageHeader title="Fee dashboard" subtitle="What each school collected today and this year. Open a school for its receipts, cheques and day close." breadcrumb={[{ label: 'Trust' }, { label: 'Fee dashboard' }]} />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data && data.items.length === 0 ? (
          <Card>
            <EmptyState icon={School} title="No schools yet" actions={<ButtonLink to="/schools">Open schools</ButtonLink>}>
              Add a school first. Each school collects its own fees.
            </EmptyState>
          </Card>
        ) : (
          <div className={styles.cards}>
            {data?.items.map((s) => (
              <SchoolCollectionCard key={s.id} schoolId={s.id} name={s.name} />
            ))}
          </div>
        )}
      </QueryState>
    </div>
  );
}

function SchoolCollectionCard({ schoolId, name }: { schoolId: string; name: string }) {
  const { data, isLoading, error } = useGetCollectionDashboardQuery({ schoolId });
  const base = `/schools/${schoolId}/fees`;
  return (
    <article className={styles.structCard} aria-label={name}>
      <h2 className={styles.structTitle}>{name}</h2>
      {isLoading ? (
        <Skeleton lines={3} />
      ) : error || !data ? (
        <Alert tone="info">Collection figures are not available for this school.</Alert>
      ) : data.empty ? (
        <span className={styles.small}>{data.reason ?? 'Nothing billed yet.'}</span>
      ) : (
        <dl className={styles.facts}>
          <div>
            <dt>Collected today</dt>
            <dd>{formatPaise(data.today.total)}</dd>
          </div>
          <div>
            <dt>{`Collected in ${data.year?.name ?? 'the year'}`}</dt>
            <dd>{`${formatPaise(data.thisYear.collected)} of ${formatPaise(data.thisYear.billed)}`}</dd>
          </div>
          <div>
            <dt>Overdue</dt>
            <dd>{`${formatPaise(data.overdue.amount)} from ${data.overdue.students} students`}</dd>
          </div>
        </dl>
      )}
      <div className={styles.cardActions}>
        <ButtonLink size="sm" variant="secondary" to={`${base}/collection`}>
          Open dashboard
        </ButtonLink>
        <ButtonLink size="sm" variant="secondary" to={`${base}/receipts`}>
          Receipts
        </ButtonLink>
        <ButtonLink size="sm" variant="secondary" to={`${base}/defaulters`}>
          Defaulters
        </ButtonLink>
        <ButtonLink size="sm" variant="secondary" to={`${base}/cheques`}>
          Cheques
        </ButtonLink>
        <ButtonLink size="sm" variant="secondary" to={`${base}/day-close`}>
          Day close
        </ButtonLink>
      </div>
    </article>
  );
}
