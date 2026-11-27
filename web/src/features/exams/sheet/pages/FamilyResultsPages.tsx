import { Lock, SearchX } from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';
import { isApiError } from '@/api/dto/common';
import { useGetParentResultQuery, useGetParentResultsQuery, useGetStudentResultQuery, useGetStudentResultsQuery } from '@/api/endpoints/results';
import { QueryState } from '@/components/layout/QueryState';
import { ButtonLink, EmptyState, PageHeader } from '@/components/ui';
import { RESULTS_ERRORS } from '@/domain/results';
import { FamilyResultsList } from '@/features/exams/results/parts/FamilyResultsList';
import { ResultView } from '@/features/exams/results/parts/ResultView';
import { PARENT_RESULTS_PATH, parentResultsPath, STUDENT_RESULTS_PATH } from '@/features/exams/results/resultsUi';
import styles from '@/features/exams/results/resultView.module.css';
import { useDocumentTitle } from '@/lib/hooks';
import { parentExamsPath, STUDENT_EXAMS_PATH } from '../sheetUi';

/** Flow 15c-1, screens c9 and c10: `/parent/exams/results`, `/parent/exams/results/:publicationId`, `/student/exams/results`, `/student/exams/results/:publicationId`. */

const NOT_FOUND = 'This result was not found.';

/** A single result that is missing or not the family's (the same words for both) or refused (a student below the chosen class). */
function ResultRefused({ error, backTo }: { error: unknown; backTo: string }) {
  const back = (
    <ButtonLink to={backTo} variant="secondary" replace>
      Back to results
    </ButtonLink>
  );
  if (isApiError(error) && error.status === 403) return <EmptyState icon={Lock} tone="warning" title={error.data.message || RESULTS_ERRORS.CLASS_NOT_ALLOWED.message} actions={back} />;
  return <EmptyState icon={SearchX} title={NOT_FOUND} actions={back} />;
}

const refused = (error: unknown): boolean => isApiError(error) && (error.status === 403 || error.status === 404);

/** c9 list: `/parent/exams/results?child=<studentId>`. */
export function ParentResultsPage() {
  useDocumentTitle('Results');
  const [params, setParams] = useSearchParams();
  const child = params.get('child') ?? undefined;
  const { data, isLoading, isFetching, error, refetch } = useGetParentResultsQuery(child ? { childId: child } : undefined);
  const unknownChild = !!child && isApiError(error) && error.status === 404;
  return (
    <div className={styles.page}>
      <PageHeader title="Results" subtitle="The published results of your child." breadcrumb={[{ label: 'Exams', to: parentExamsPath(child) }, { label: 'Results' }]} />
      {unknownChild ? (
        <EmptyState title="We could not find that child." actions={<ButtonLink to={PARENT_RESULTS_PATH} replace>Show the first child</ButtonLink>} />
      ) : (
        <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
          {data && <FamilyResultsList data={data} viewer="parent" busy={isFetching} backTo={parentExamsPath(child)} onChild={(id) => setParams({ child: id }, { replace: true })} />}
        </QueryState>
      )}
    </div>
  );
}

/** c9 one result: `/parent/exams/results/:publicationId?child=<studentId>`. Opening it writes a view for the guardian. */
export function ParentResultPage() {
  useDocumentTitle('Result');
  const { publicationId = '' } = useParams();
  const [params] = useSearchParams();
  const child = params.get('child') ?? undefined;
  const { data, isLoading, error, refetch } = useGetParentResultQuery({ publicationId, childId: child }, { refetchOnMountOrArgChange: true });
  const listPath = parentResultsPath(child);
  return (
    <div className={styles.page}>
      <PageHeader title="Result" subtitle="Marks, remarks and progress of your child." breadcrumb={[{ label: 'Exams', to: parentExamsPath(child) }, { label: 'Results', to: listPath }, { label: 'Result' }]} />
      {!isLoading && refused(error) ? (
        <ResultRefused error={error} backTo={listPath} />
      ) : (
        <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
          {data && <ResultView key={`${data.publicationId}-${data.version}`} data={data} viewer="parent" childId={child ?? data.child.studentId} />}
        </QueryState>
      )}
    </div>
  );
}

/** c10 list: `/student/exams/results`. Below the class the school chose the list says so (state `class_not_allowed`). */
export function StudentResultsPage() {
  useDocumentTitle('Results');
  const { data, isLoading, isFetching, error, refetch } = useGetStudentResultsQuery();
  return (
    <div className={styles.page}>
      <PageHeader title="Results" subtitle="Your published results." breadcrumb={[{ label: 'Exams', to: STUDENT_EXAMS_PATH }, { label: 'Results' }]} />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data && <FamilyResultsList data={data} viewer="student" busy={isFetching} backTo={STUDENT_EXAMS_PATH} />}
      </QueryState>
    </div>
  );
}

/** c10 one result: `/student/exams/results/:publicationId`, read only. */
export function StudentResultPage() {
  useDocumentTitle('Result');
  const { publicationId = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetStudentResultQuery({ publicationId }, { refetchOnMountOrArgChange: true });
  return (
    <div className={styles.page}>
      <PageHeader title="Result" subtitle="Your marks, remarks and progress." breadcrumb={[{ label: 'Exams', to: STUDENT_EXAMS_PATH }, { label: 'Results', to: STUDENT_RESULTS_PATH }, { label: 'Result' }]} />
      {!isLoading && refused(error) ? (
        <ResultRefused error={error} backTo={STUDENT_RESULTS_PATH} />
      ) : (
        <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
          {data && <ResultView key={`${data.publicationId}-${data.version}`} data={data} viewer="student" />}
        </QueryState>
      )}
    </div>
  );
}
