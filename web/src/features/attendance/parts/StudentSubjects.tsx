import { RotateCw } from 'lucide-react';
import type { StudentSubjectDto } from '@/api/dto/attendancePeriod';
import { errorMessage } from '@/api/dto/common';
import { useGetStudentSubjectsQuery } from '@/api/endpoints/attendancePeriod';
import { Alert, Button, Card, DataTable, Skeleton, type Column } from '@/components/ui';
import { SubjectPercent } from './SubjectPercent';
import styles from '../bySubject.module.css';

const NONE = '–';
const cell = (s: StudentSubjectDto, n: number): string => (s.marked === 0 ? NONE : String(n));

const COLUMNS: Column<StudentSubjectDto>[] = [
  { key: 'subject', header: 'Subject', cell: (s) => s.name },
  { key: 'marked', header: 'Marked', align: 'right', cell: (s) => <span className={styles.num}>{cell(s, s.marked)}</span> },
  { key: 'absent', header: 'Absent', align: 'right', cell: (s) => <span className={styles.num}>{cell(s, s.absent)}</span> },
  { key: 'late', header: 'Late', align: 'right', cell: (s) => <span className={styles.num}>{cell(s, s.late)}</span> },
  { key: 'leave', header: 'Leave', align: 'right', cell: (s) => <span className={styles.num}>{cell(s, s.leave)}</span> },
  { key: 'percent', header: 'Percent', cell: (s) => <SubjectPercent percent={s.percent} state={s.state} counts={s} /> },
];

/** Flow 13f, screen F4 part 2: the child's attendance by subject. Renders nothing for a child whose division takes attendance daily. */
export function StudentSubjects({ schoolId, studentId }: { schoolId: string; studentId: string }) {
  const { data, isLoading, error, refetch } = useGetStudentSubjectsQuery({ schoolId, studentId });

  if (isLoading) {
    return (
      <Card>
        <Skeleton lines={3} />
      </Card>
    );
  }
  if (error && !data) {
    return (
      <Alert
        tone="danger"
        title="We could not load the attendance by subject"
        action={
          <Button variant="secondary" size="sm" iconLeft={<RotateCw size={14} aria-hidden="true" />} onClick={() => void refetch()}>
            Try again
          </Button>
        }
      >
        {errorMessage(error)}
      </Alert>
    );
  }
  if (!data || !data.periodWise) return null;

  return (
    <Card title="By subject" padded={false}>
      <div className={styles.stack} style={{ padding: 'var(--space-16)' }}>
        {data.overall && (
          <div className={styles.overall}>
            <span className={styles.overallLabel}>Overall</span>
            <SubjectPercent percent={data.overall.percent} state={data.overall.state} counts={data.overall} />
            <span className={styles.small}>Counted from the periods that were marked.</span>
          </div>
        )}
        {data.subjects.length === 0 && <p className={styles.muted}>{data.note ?? 'No period has been marked yet.'}</p>}
      </div>
      {data.subjects.length > 0 && (
        <>
          <div className={styles.tableWide}>
            <DataTable caption="Attendance by subject" columns={COLUMNS} rows={data.subjects} rowKey={(s) => s.subjectId} />
          </div>
          <ul className={styles.cards} style={{ padding: '0 var(--space-16) var(--space-16)' }} aria-label="Attendance by subject">
            {data.subjects.map((s) => (
              <li key={s.subjectId} className={styles.card}>
                <div className={styles.cardHead}>
                  <span className={styles.cardName}>{s.name}</span>
                  <SubjectPercent percent={s.percent} state={s.state} counts={s} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
