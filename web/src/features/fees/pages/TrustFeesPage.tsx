import { School } from 'lucide-react';
import { useGetFeeHomeQuery } from '@/api/endpoints/fees';
import { useGetSchoolsQuery } from '@/api/endpoints/schools';
import { QueryState } from '@/components/layout/QueryState';
import { Badge, ButtonLink, Card, EmptyState, PageHeader, Skeleton } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import styles from '../fees.module.css';

/** Flow 11, screen 10 for trustees: one card per school, with counts of structures by status. A card opens that school's structures. */
export function TrustFeesPage() {
  useDocumentTitle('Fee structures');
  const { data, isLoading, error, refetch } = useGetSchoolsQuery();
  return (
    <div className={styles.page}>
      <PageHeader
        title="Fee structures"
        subtitle="Pick a school to see what each class pays, what is approved and what waits."
        breadcrumb={[{ label: 'Trust' }, { label: 'Fee structures' }]}
        actions={
          <ButtonLink variant="secondary" to="/trust/fees/heads">
            Fee heads
          </ButtonLink>
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data && data.items.length === 0 ? (
          <Card>
            <EmptyState icon={School} title="No schools yet" actions={<ButtonLink to="/schools">Open schools</ButtonLink>}>
              Add a school first. Each school has its own fee structures.
            </EmptyState>
          </Card>
        ) : (
          <div className={styles.cards}>
            {data?.items.map((s) => (
              <SchoolFeeCard key={s.id} schoolId={s.id} name={s.name} />
            ))}
          </div>
        )}
      </QueryState>
    </div>
  );
}

function SchoolFeeCard({ schoolId, name }: { schoolId: string; name: string }) {
  const { data, isLoading } = useGetFeeHomeQuery({ schoolId });
  const st = data?.structures;
  return (
    <article className={styles.structCard} aria-label={name}>
      <h2 className={styles.structTitle}>{name}</h2>
      {isLoading ? (
        <Skeleton lines={2} />
      ) : st ? (
        <>
          <ul className={styles.chipList}>
            <li>
              <Badge tone="success">{`${st.approved} approved`}</Badge>
            </li>
            <li>
              <Badge tone="info">{`${st.waiting} waiting`}</Badge>
            </li>
            <li>
              <Badge tone="neutral">{`${st.draft} draft`}</Badge>
            </li>
            {st.returned > 0 && (
              <li>
                <Badge tone="warning">{`${st.returned} returned`}</Badge>
              </li>
            )}
          </ul>
          {st.missingClasses > 0 && <span className={styles.small}>{`${st.missingClasses} classes have no approved structure`}</span>}
        </>
      ) : (
        <span className={styles.small}>No structure data for your access level.</span>
      )}
      <div className={styles.cardActions}>
        <ButtonLink size="sm" variant="secondary" to={`/schools/${schoolId}/fees/structures`}>
          Open structures
        </ButtonLink>
        <ButtonLink size="sm" variant="secondary" to={`/schools/${schoolId}/fees/concessions`}>
          Concessions
        </ButtonLink>
      </div>
    </article>
  );
}
