import { useSearchParams } from 'react-router-dom';
import { isApiError } from '@/api/dto/common';
import { useGetParentExamsQuery, useGetStudentExamsQuery } from '@/api/endpoints/examSheet';
import { QueryState } from '@/components/layout/QueryState';
import { ButtonLink, EmptyState, PageHeader } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { FamilyExams } from '../parts/FamilyExams';
import { PARENT_EXAMS_PATH } from '../sheetUi';
import styles from '../sheet.module.css';

/** a12: `/parent/exams?child=<studentId>`. Opening the page marks the date sheet as seen by the family. */
export function ParentExamsPage() {
  useDocumentTitle('Exams');
  const [params, setParams] = useSearchParams();
  const child = params.get('child') ?? undefined;
  const { data, isLoading, isFetching, error, refetch } = useGetParentExamsQuery(child ? { childId: child } : undefined);
  const unknownChild = !!child && isApiError(error) && error.status === 404;
  return (
    <div className={styles.page}>
      <PageHeader title="Exams" subtitle="The date sheet, the syllabus and the hall ticket of your child." />
      {unknownChild ? (
        <EmptyState title="We could not find that child." actions={<ButtonLink to={PARENT_EXAMS_PATH} replace>Show the first child</ButtonLink>} />
      ) : (
        <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
          {data && <FamilyExams data={data} viewer="parent" busy={isFetching} onChild={(id) => setParams({ child: id }, { replace: true })} />}
        </QueryState>
      )}
    </div>
  );
}

/** a13: `/student/exams`. The student sees the date sheet from the class set in the exam settings (R35). */
export function StudentExamsPage() {
  useDocumentTitle('Exams');
  const { data, isLoading, isFetching, error, refetch } = useGetStudentExamsQuery();
  return (
    <div className={styles.page}>
      <PageHeader title="Exams" subtitle="Your date sheet, syllabus and hall ticket." />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && <FamilyExams data={data} viewer="student" busy={isFetching} />}
      </QueryState>
    </div>
  );
}
