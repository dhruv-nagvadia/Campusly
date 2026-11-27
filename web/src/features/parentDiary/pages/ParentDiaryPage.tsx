import { Users } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useGetParentDiaryQuery } from '@/api/endpoints/diary';
import { QueryState } from '@/components/layout/QueryState';
import { ButtonLink, EmptyState, PageHeader } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import styles from '../parentDiary.module.css';
import { ChildChips } from '../parts/ChildChips';
import { ChildHomework } from '../parts/ChildHomework';
import { ChildNotFound } from '../parts/ChildNotFound';
import { DiaryTabs } from '../parts/DiaryTabs';
import { NO_CHILD } from '../parts/paths';

/** Flow 14b-I, screens b6 and b7: the parent's Diary (Homework), one child at a time; `?studentId=` picks the child. Cards are read only, online homework opens the submit drawer. */
export function ParentDiaryPage() {
  useDocumentTitle('Diary');
  const [params, setParams] = useSearchParams();
  const { data, isLoading, error, refetch } = useGetParentDiaryQuery();
  const children = data?.children ?? [];
  const wanted = params.get('studentId');
  const child = wanted ? children.find((c) => c.studentId === wanted) : children[0];

  return (
    <div className={styles.page}>
      <PageHeader title="Diary" subtitle="Homework and classwork from the school." />
      <DiaryTabs studentId={child?.studentId} />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data &&
          (children.length === 0 ? (
            <EmptyState icon={Users} title={data.emptyText ?? NO_CHILD} actions={<ButtonLink to="/home" variant="secondary">Back to Home</ButtonLink>} />
          ) : !child ? (
            <ChildNotFound />
          ) : (
            <div className={styles.stack}>
              <ChildChips kids={children} current={child} onChange={(studentId) => setParams({ studentId }, { replace: true })} />
              <div role={children.length > 1 ? 'tabpanel' : undefined} aria-label={children.length > 1 ? child.name : undefined} className={styles.stack}>
                <ChildHomework key={child.studentId} studentId={child.studentId} />
              </div>
            </div>
          ))}
      </QueryState>
    </div>
  );
}
