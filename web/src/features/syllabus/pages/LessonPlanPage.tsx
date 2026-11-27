import { CalendarOff, ChevronLeft, ChevronRight, History, ShieldX } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { LessonPlanSaveResultDto, MyLessonPlanDto } from '@/api/dto/lessonPlans';
import { useGetMyLessonPlanQuery } from '@/api/endpoints/lessonPlans';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, EmptyState, IconButton, PageHeader, Select } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { WEEK_STATE_LABEL } from '../lessonPlanUi';
import { LessonPlanBanner } from '../parts/LessonPlanBanner';
import { LessonPlanForm } from '../parts/LessonPlanForm';
import { LessonPlanHistoryDrawer } from '../parts/LessonPlanHistoryDrawer';
import { LessonPlanLateBadge, LessonPlanWeekChip } from '../parts/LessonPlanWeekChip';
import { minePath } from '../parts/progressUi';
import styles from '../lessonPlan.module.css';

const KIND_TEXT = { earlier: '', this: ', this week', next: ', next week', later: '' } as const;

/** One option of the week select: "26 Oct to 1 Nov, this week" or, for an earlier week, its state. */
function weekOptions(data: MyLessonPlanDto): { value: string; label: string }[] {
  const out = data.weeks.map((w) => ({ value: w.week, label: `${w.label}${KIND_TEXT[w.kind] || (w.state ? `, ${WEEK_STATE_LABEL[w.state]}` : '')}` }));
  return out.some((o) => o.value === data.week) ? out : [{ value: data.week, label: data.weekLabel }, ...out];
}

/** Flow 14c-3, screen c11: my lesson plan for a week: one block per division-subject, Save draft, Submit, Copy last week, versions. */
export function LessonPlanPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Lesson plan');
  const [params, setParams] = useSearchParams();
  const week = params.get('week') ?? undefined;
  const { currentData, isFetching, error, refetch } = useGetMyLessonPlanQuery({ schoolId, week });
  const [saved, setSaved] = useState<{ base: MyLessonPlanDto; result: MyLessonPlanDto } | null>(null);
  const [versions, setVersions] = useState(false);

  const denied = isApiError(error) && (error.status === 403 || error.data.code === 'NOT_ALLOWED');
  // The answer of a save holds the whole page, so it is shown at once; the read that follows replaces it.
  const data = saved && saved.base === currentData ? saved.result : currentData;
  const onSaved = (r: LessonPlanSaveResultDto) => {
    if (currentData) setSaved({ base: currentData, result: r.plan });
  };
  const goTo = (value: string | null) => {
    if (value) setParams({ week: value });
  };

  return (
    <div className={styles.page}>
      <PageHeader
        title="Lesson plan"
        subtitle="Your plan for the week."
        actions={
          <>
            {data && data.history.length > 0 && (
              <Button variant="secondary" className={styles.touchBtn} iconLeft={<History size={16} aria-hidden="true" />} onClick={() => setVersions(true)}>
                Versions
              </Button>
            )}
            <ButtonLink to={minePath(schoolId)} variant="secondary" className={styles.touchBtn}>
              My syllabus
            </ButtonLink>
          </>
        }
      />
      {denied ? (
        <EmptyState icon={ShieldX} tone="warning" title="You cannot see this page.">
          {errorMessage(error)}
        </EmptyState>
      ) : (
        <QueryState loading={!data && !error} error={data ? undefined : error} retry={() => void refetch()} lines={8}>
          {data && (
            <div className={styles.stack} aria-busy={isFetching}>
              <div className={styles.weekRow}>
                <IconButton
                  label="Previous week"
                  icon={<ChevronLeft size={20} />}
                  className={styles.weekArrow}
                  disabled={!data.prevWeek}
                  onClick={() => goTo(data.prevWeek)}
                />
                <Select label="Week" hideLabel options={weekOptions(data)} value={data.week} onChange={(e) => goTo(e.target.value)} className={styles.weekSelect} />
                <IconButton
                  label="Next week"
                  icon={<ChevronRight size={20} />}
                  className={styles.weekArrow}
                  disabled={!data.nextWeek}
                  onClick={() => goTo(data.nextWeek)}
                />
              </div>

              <div className={styles.weekHead}>
                <h2 className={styles.weekTitle}>{data.weekLabel}</h2>
                <div className={styles.chipRow}>
                  <LessonPlanWeekChip state={data.state} />
                  {data.late && <LessonPlanLateBadge />}
                </div>
                <p className={styles.small}>{data.due.text}</p>
              </div>

              {error && <Alert tone="danger">{errorMessage(error)}</Alert>}
              <LessonPlanBanner data={data} />

              {data.lines.length === 0 ? (
                <EmptyState icon={CalendarOff} title={data.reason ?? data.readOnlyReason ?? 'There is no lesson plan to write for this week.'} />
              ) : (
                <LessonPlanForm key={data.week} schoolId={schoolId} data={data} onSaved={onSaved} onReload={() => void refetch()} />
              )}
            </div>
          )}
        </QueryState>
      )}
      {data && <LessonPlanHistoryDrawer open={versions} onClose={() => setVersions(false)} history={data.history} />}
    </div>
  );
}
