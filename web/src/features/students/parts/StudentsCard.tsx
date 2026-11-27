import { useGetStudentsSummaryQuery } from '@/api/endpoints/students';
import { Badge, ButtonLink, Card, Skeleton } from '@/components/ui';
import styles from '../students.module.css';

/** The "Students and families" card of the School profile (Flow 9): the student count with a link to the list. */
export function StudentsCard({ schoolId }: { schoolId: string }) {
  const { data, isLoading, error } = useGetStudentsSummaryQuery(schoolId);
  return (
    <Card title="Students and families">
      {isLoading ? (
        <Skeleton lines={2} />
      ) : error || !data ? (
        <p className={styles.muted}>The student count could not be loaded just now.</p>
      ) : !data.canView ? (
        <p className={styles.muted}>Your role does not open the student records.</p>
      ) : (
        <div className={styles.stack}>
          <p>
            <strong>{data.students}</strong> {data.students === 1 ? 'student' : 'students'} in <strong>{data.families}</strong> {data.families === 1 ? 'family' : 'families'}.
          </p>
          {(data.withoutDivision > 0 || data.missingDocs > 0 || data.pendingCorrections > 0) && (
            <div className={styles.tags}>
              {data.withoutDivision > 0 && <Badge tone="warning">{data.withoutDivision} without a division</Badge>}
              {data.missingDocs > 0 && <Badge tone="warning">{data.missingDocs} with missing papers</Badge>}
              {data.pendingCorrections > 0 && <Badge tone="info">{data.pendingCorrections} corrections waiting</Badge>}
            </div>
          )}
          <div className={styles.inline}>
            <ButtonLink to={`/schools/${schoolId}/students`} size="sm" variant="secondary">
              Students
            </ButtonLink>
            <ButtonLink to={`/schools/${schoolId}/families`} size="sm" variant="secondary">
              Families
            </ButtonLink>
            <ButtonLink to={`/schools/${schoolId}/divisions`} size="sm" variant="secondary">
              Divisions
            </ButtonLink>
          </div>
        </div>
      )}
    </Card>
  );
}
