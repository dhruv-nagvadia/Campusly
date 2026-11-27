import { History } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useGetEnrolmentsQuery } from '@/api/endpoints/students';
import { QueryState } from '@/components/layout/QueryState';
import { Badge, EmptyState } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { StudentStatusBadge } from './StudentBadges';
import styles from '../students.module.css';

interface HistoryTabProps {
  schoolId: string;
  studentId: string;
}

/** Flow 9, screen 7: every academic year of the student with class, division, roll number and status. */
export function HistoryTab({ schoolId, studentId }: HistoryTabProps) {
  const { data, isLoading, error, refetch } = useGetEnrolmentsQuery({ schoolId, studentId });
  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={4}>
      {data && (
        <div className={styles.stack}>
          {data.canMove && (
            <p className={styles.muted}>
              To change the division, use <Link to={`/schools/${schoolId}/divisions`}>Divisions and roll numbers</Link>.
            </p>
          )}
          {data.items.length === 0 ? (
            <EmptyState icon={History} title="No enrolment yet.">
              This student is not enrolled in any academic year.
            </EmptyState>
          ) : (
            <ol className={styles.timeline}>
              {data.items.map((r) => (
                <li key={r.yearId} className={cn(styles.timelineItem, r.readOnly && styles.timelineClosed)}>
                  <span className={styles.itemHead}>
                    <strong>
                      {r.yearName} · {r.divisionLabel ?? `${r.classLabel}, no division`}
                      {r.roll ? ` · Roll ${r.roll}` : ''}
                    </strong>
                    <span className={styles.inline}>
                      <StudentStatusBadge status={r.status} />
                      {r.readOnly && <Badge tone="neutral">Closed year, read only</Badge>}
                    </span>
                  </span>
                  <span className={styles.docMeta}>
                    {r.classLabel} · From {formatDate(r.from)}
                    {r.to ? ` to ${formatDate(r.to)}` : ' (now)'}
                  </span>
                  {r.reason && <span className={styles.docMeta}>{r.reason}</span>}
                  {r.spells.length > 1 && (
                    <ul className={styles.spells}>
                      {r.spells.map((sp) => (
                        <li key={`${sp.divisionLabel}-${sp.from}`}>
                          {sp.divisionLabel ?? 'No division'}: from {formatDate(sp.from)}
                          {sp.to ? ` to ${formatDate(sp.to)}` : ' (now)'}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </QueryState>
  );
}
