import { Lock } from 'lucide-react';
import { errorMessage, isApiError } from '@/api/dto/common';
import { useGetDiaryRulesQuery } from '@/api/endpoints/diary';
import { QueryState } from '@/components/layout/QueryState';
import { EmptyState, PageHeader } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import styles from '../diaryRules.module.css';
import { DiaryRulesView } from '../parts/DiaryRulesView';

/** Flow 14b-I, screen B15: how homework works and how many files a teacher can attach. The Principal and the Administrative Officer save; others read. */
export function DiaryRulesPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Diary rules');
  const { data, isLoading, error, refetch } = useGetDiaryRulesQuery({ schoolId });
  const header = <PageHeader title="Diary rules" subtitle="Set how homework works and how many files a teacher can attach." />;

  if (isApiError(error) && error.status === 403 && !data) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={Lock} title="You cannot open this page.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }
  return (
    <div className={styles.page}>
      {!data && header}
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && <DiaryRulesView schoolId={schoolId} data={data} />}
      </QueryState>
    </div>
  );
}
