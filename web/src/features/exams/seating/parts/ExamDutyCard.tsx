import { ListChecks } from 'lucide-react';
import { isApiError } from '@/api/dto/common';
import { useGetExamDutyCardQuery } from '@/api/endpoints/examSeating';
import { Badge, ButtonLink, Card, Skeleton } from '@/components/ui';
import { dutiesPath, myDutiesPath } from '../seatingUi';
import styles from '../seating.module.css';

/**
 * Flow 15a-3: the Home card "Exam duties". A teacher or staff member sees the next own duty; the exam cell sees the unfilled and not published duties of the
 * next exam. A role the server does not serve (403) or a school with nothing to show (404) gets no card at all, not an error.
 */
export function ExamDutyCard({ schoolId }: { schoolId: string }) {
  const { data, isLoading, error } = useGetExamDutyCardQuery({ schoolId });
  if (isApiError(error) && (error.status === 403 || error.status === 404)) return null;
  if (isLoading) return <Skeleton lines={2} />;
  if (!data) return null;
  const teacher = data.kind === 'teacher';
  return (
    <Card icon={ListChecks} tone="accent" title="Exam duties" aria-label="Exam duties">
      {data.lines.length === 0 ? (
        <p className={styles.small}>{teacher ? 'You have no exam duty coming up.' : 'No exam duties need attention.'}</p>
      ) : (
        <div className={styles.lines}>
          {data.lines.map((l) => (
            <p key={l}>{l}</p>
          ))}
        </div>
      )}
      {!teacher && (
        <div className={styles.tags}>
          <Badge tone={data.unfilled > 0 ? 'danger' : 'neutral'}>{`${data.unfilled} unfilled`}</Badge>
          <Badge tone={data.unpublished > 0 ? 'warning' : 'neutral'}>{`${data.unpublished} not published`}</Badge>
        </div>
      )}
      <div className={styles.buttons}>
        {teacher ? (
          <ButtonLink to={myDutiesPath(schoolId)}>My exam duties</ButtonLink>
        ) : (
          <ButtonLink to={dutiesPath(schoolId, data.next ? `exam=${data.next.examId}` : '')} aria-label="Open the invigilation duties">
            Invigilation duties
          </ButtonLink>
        )}
      </div>
    </Card>
  );
}
