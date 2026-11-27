import { BookOpen, CalendarRange, ClipboardList, ShieldX } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { MineCardDto } from '@/api/dto/syllabusProgress';
import { useGetMySyllabusQuery } from '@/api/endpoints/syllabusProgress';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, ButtonLink, EmptyState, PageHeader, Tabs } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { lessonPlanPath } from '../lessonPlanUi';
import { LessonPlanWeekChip } from '../parts/LessonPlanWeekChip';
import { ProgressCard } from '../parts/ProgressCard';
import { myDatesPath, planDay, plural } from '../parts/progressUi';
import styles from '../parts/progress.module.css';
import lpStyles from '../lessonPlan.module.css';

const behindCount = (items: MineCardDto[]): number => items.filter((c) => c.figures && (c.figures.status === 'behind' || c.figures.status === 'one_behind')).length;

/** Flow 14c-2, screen c7: my division-subjects with progress, the chapter now being taught, ticks and undo; the class teacher's "My class" tab. */
export function MySyllabusPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('My syllabus');
  const [params, setParams] = useSearchParams();
  const { data, isLoading, isFetching, error, refetch } = useGetMySyllabusQuery({ schoolId });
  const denied = isApiError(error) && (error.status === 403 || error.data.code === 'NOT_ALLOWED');
  const myClass = data?.myClass ?? null;
  const tab = myClass && params.get('tab') === 'class' ? 'class' : 'mine';
  const setTab = (id: string) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (id === 'class') next.set('tab', 'class');
        else next.delete('tab');
        return next;
      },
      { replace: true },
    );

  return (
    <div className={styles.page}>
      <PageHeader
        title="My syllabus"
        subtitle="Your chapters and topics: tick them done after class."
        actions={
          <>
            {data?.lessonPlan && (
              <ButtonLink to={lessonPlanPath(schoolId, data.lessonPlan.week)} variant="secondary" iconLeft={<ClipboardList size={16} aria-hidden="true" />}>
                Lesson plan
              </ButtonLink>
            )}
            <ButtonLink to={myDatesPath(schoolId)} variant="secondary" iconLeft={<CalendarRange size={16} aria-hidden="true" />}>
              My planned dates
            </ButtonLink>
          </>
        }
      />
      {denied ? (
        <EmptyState icon={ShieldX} tone="warning" title="You cannot see this page.">
          {errorMessage(error)}
        </EmptyState>
      ) : (
        <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
          {data && (
            <div className={styles.stack} aria-busy={isFetching}>
              {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
              {data.lessonPlan && (
                <Alert
                  tone={data.lessonPlan.state === 'returned' ? 'warning' : data.lessonPlan.state === 'not_submitted' ? 'danger' : 'info'}
                  action={
                    <ButtonLink to={lessonPlanPath(schoolId, data.lessonPlan.week)} size="sm" variant="secondary">
                      Open lesson plan
                    </ButtonLink>
                  }
                >
                  <span className={lpStyles.linkLine}>
                    Lesson plan for the {data.lessonPlan.weekLabel.replace(/^Week/, 'week')}: <LessonPlanWeekChip state={data.lessonPlan.state} /> {data.lessonPlan.dueText}.
                  </span>
                </Alert>
              )}
              {myClass && (
                <Tabs
                  label="My syllabus"
                  value={tab}
                  onChange={setTab}
                  items={[
                    { id: 'mine', label: 'My subjects', count: data.items.length },
                    { id: 'class', label: 'My class', count: myClass.items.length },
                  ]}
                />
              )}
              {tab === 'mine' ? (
                data.items.length === 0 ? (
                  <EmptyState icon={BookOpen} title={data.reason ?? 'You have no subject allotted yet.'}>
                    When the office allots a subject to you, it appears here.
                  </EmptyState>
                ) : (
                  <>
                    <p className={styles.small} aria-live="polite">
                      {plural(data.items.length, 'division-subject')}. {behindCount(data.items)} behind the plan. Today is {planDay(data.today)}.
                    </p>
                    <ul className={styles.grid} aria-label="My division-subjects">
                      {data.items.map((c) => (
                        <li key={`${c.divisionId}-${c.subjectId}`}>
                          <ProgressCard schoolId={schoolId} card={c} today={data.today} backDateDays={data.backDateDays} from="mine" />
                        </li>
                      ))}
                    </ul>
                  </>
                )
              ) : (
                myClass && (
                  <>
                    <p className={styles.small}>
                      {myClass.divisionLabel} ({myClass.classLabel}): every subject of your division, read only unless you teach it.
                    </p>
                    {myClass.items.length === 0 ? (
                      <EmptyState icon={BookOpen} title="No subjects to show for this division yet." />
                    ) : (
                      <ul className={styles.grid} aria-label={`Subjects of ${myClass.divisionLabel}`}>
                        {myClass.items.map((c) => (
                          <li key={`${c.divisionId}-${c.subjectId}`}>
                            <ProgressCard schoolId={schoolId} card={c} today={data.today} backDateDays={data.backDateDays} from="class" />
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )
              )}
            </div>
          )}
        </QueryState>
      )}
    </div>
  );
}
