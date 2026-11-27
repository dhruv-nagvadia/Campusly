import { BookOpen, Lock, ShieldX } from 'lucide-react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { MyPlanRowDto } from '@/api/dto/syllabus';
import { useGetMyPlansQuery } from '@/api/endpoints/syllabus';
import { QueryState } from '@/components/layout/QueryState';
import { Badge, ButtonLink, Card, EmptyState, PageHeader, ProgressBar } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { plural } from '../parts/planDraft';
import styles from '../parts/planDates.module.css';

const SUBTITLE = 'The chapters of your subjects and the dates you planned for them.';

const needsDates = (r: MyPlanRowDto): boolean => r.syllabusState === 'published' && r.withDates < r.chapters;

/** Flow 14c-1, screen c6 (teacher entry): own division-subjects with how many chapters have dates; each opens the planned dates. */
export function MyPlannedDatesPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('My planned dates');
  const { data, isLoading, isFetching, error, refetch } = useGetMyPlansQuery({ schoolId });
  const denied = isApiError(error) && (error.status === 403 || error.data.code === 'NOT_ALLOWED');

  return (
    <div className={styles.page}>
      <PageHeader title="My planned dates" subtitle={SUBTITLE} />
      {denied ? (
        <EmptyState icon={ShieldX} tone="warning" title="You cannot see this page.">
          {errorMessage(error)}
        </EmptyState>
      ) : (
        <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
          {data &&
            (data.items.length === 0 ? (
              <EmptyState icon={BookOpen} title={data.reason ?? 'You have no subject allotted yet.'}>
                When the office allots a subject to you, it appears here.
              </EmptyState>
            ) : (
              <div className={styles.stack} aria-busy={isFetching}>
                <p className={styles.small} aria-live="polite">
                  {plural(data.items.length, 'division-subject')}. {data.items.filter(needsDates).length} need dates.
                </p>
                <ul className={styles.myGrid} aria-label="My division-subjects">
                  {data.items.map((r) => (
                    <li key={`${r.divisionId}-${r.subjectId}`}>
                      <MyPlanCard schoolId={schoolId} row={r} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </QueryState>
      )}
    </div>
  );
}

function MyPlanCard({ schoolId, row }: { schoolId: string; row: MyPlanRowDto }) {
  const published = row.syllabusState === 'published';
  const title = `${row.divisionLabel} ${row.subjectName}`;
  return (
    <Card className={styles.myCard}>
      <div className={styles.myHead}>
        <div className={styles.cName}>
          <strong className={styles.chapterName}>{title}</strong>
          <span className={styles.muted}>{row.classLabel}</span>
        </div>
        <div className={styles.chipRow}>
          {!published && <Badge tone="neutral">Syllabus not published</Badge>}
          {row.locked && (
            <Badge tone="accent">
              <Lock size={12} aria-hidden="true" /> Locked
            </Badge>
          )}
          {row.openRequests > 0 && <Badge tone="warning">{plural(row.openRequests, 'open request')}</Badge>}
        </div>
      </div>
      {published ? (
        <div className={styles.stack}>
          <ProgressBar value={row.withDates} max={row.chapters} label={`Chapters with dates, ${title}`} />
          <p className={styles.small}>
            {row.withDates} of {plural(row.chapters, 'chapter')} {row.withDates === 1 ? 'has' : 'have'} dates
          </p>
        </div>
      ) : (
        <p className={styles.small}>The syllabus is not published yet.</p>
      )}
      {published ? (
        <ButtonLink to={`/schools/${schoolId}/syllabus/dates/${row.divisionId}/${row.subjectId}`} variant={needsDates(row) ? 'primary' : 'secondary'}>
          Open planned dates<span className="sr-only"> for {title}</span>
        </ButtonLink>
      ) : (
        <p className={styles.small}>You can plan dates after the Coordinator publishes it.</p>
      )}
    </Card>
  );
}
