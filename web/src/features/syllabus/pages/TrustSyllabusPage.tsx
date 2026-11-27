import { School } from 'lucide-react';
import { useGetTrustSyllabusQuery } from '@/api/endpoints/syllabusProgress';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Card, EmptyState, PageHeader } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { TrustSchoolCard } from '../parts/TrustSchoolCard';
import styles from '../trustSyllabus.module.css';

/** Flow 14c-2, screen c15: one card per school the Trustee may open, with the syllabus figures, each opening that school's progress board. */
export function TrustSyllabusPage() {
  useDocumentTitle('Syllabus across schools');
  const { data, isLoading, isFetching, error, refetch } = useGetTrustSyllabusQuery();
  return (
    <div className={styles.page}>
      <PageHeader title="Syllabus across schools" subtitle="Syllabus covered and behind-plan counts for each school." breadcrumb={[{ label: 'Trust' }, { label: 'Syllabus' }]} />
      <Alert tone="info">Trustees can read the syllabus but not change it.</Alert>
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={8}>
        {data &&
          (data.schools.length === 0 ? (
            <Card>
              <EmptyState icon={School} title="No syllabus to show yet.">
                {data.reason ?? 'No school of the Trust has a published syllabus yet.'}
              </EmptyState>
            </Card>
          ) : (
            <ul className={styles.cards} aria-label="Schools" aria-busy={isFetching || undefined}>
              {data.schools.map((s) => (
                <li key={s.schoolId}>
                  <TrustSchoolCard school={s} />
                </li>
              ))}
            </ul>
          ))}
      </QueryState>
    </div>
  );
}
