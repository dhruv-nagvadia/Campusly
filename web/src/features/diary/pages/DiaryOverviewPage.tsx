import { Download, Lock, NotebookPen, SearchX } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { HomeworkOverviewDto } from '@/api/dto/diary';
import { useExportHomeworkRegisterMutation, useGetDiaryRulesQuery, useGetHomeworkOverviewQuery } from '@/api/endpoints/diary';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader, Select, Skeleton, TextField, useToast } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { downloadText } from '../../staff/importFile';
import styles from '../diary.module.css';
import { HomeworkPager, istToday, pageCount } from '../parts/HomeworkUi';
import { DivisionTable, LatestTable } from '../parts/OverviewTables';
import { DiaryTabStrip } from '../parts/DiaryTabStrip';
import { BehaviourLogTab } from '../parts/BehaviourLogTab';
import { NoteCheckTab } from '../parts/NoteCheckTab';
import { NotesOverviewTab } from '../parts/NotesOverviewTab';

/**
 * Flow 14b-I and 14b-II, one route `/schools/:schoolId/diary`: `?tab=` picks the screen, Homework (b5, default), `notes` (b13) or `check` (b14);
 * and `behaviour` (b20, 14b-III). Each tab draws its own header and then the shared tab strip (`DiaryTabStrip`: Homework, Notes, Check before sending, Behaviour log,
 * each shown only when the server lets the person read it).
 */
export function DiaryOverviewPage() {
  const [params] = useSearchParams();
  const tab = params.get('tab');
  if (tab === 'notes') return <NotesOverviewTab />;
  if (tab === 'check') return <NoteCheckTab />;
  if (tab === 'behaviour') return <BehaviourLogTab />;
  return <HomeworkOverview />;
}

/** Flow 14b-I, screen B5: how homework is going across the school (the Homework tab). */
function HomeworkOverview() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Diary');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const today = istToday();
  const date = params.get('date') ?? '';
  const classId = params.get('classId') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [exportRegister, { isLoading: exporting }] = useExportHomeworkRegisterMutation();

  const go = (patch: Record<string, string>) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v);
          else next.delete(k);
        }
        return next;
      },
      { replace: true },
    );

  const { data, isLoading, isFetching, error, refetch } = useGetHomeworkOverviewQuery({ schoolId, ...(date ? { date } : {}), ...(classId ? { classId } : {}), ...(page > 1 ? { page } : {}) });
  const rules = useGetDiaryRulesQuery({ schoolId });
  const filtered = date !== '' || classId !== '';
  const clear = () => go({ date: '', classId: '', page: '' });
  const futureDate = errorCode(error) === 'FUTURE_DATE';

  const download = async () => {
    try {
      const r = await exportRegister({ schoolId, ...(date ? { date } : {}), ...(classId ? { classId } : {}) }).unwrap();
      downloadText(r.fileName, r.csv);
      toast('The register was downloaded.');
    } catch (e) {
      toast(errorMessage(e), 'danger');
    }
  };

  const header = (
    <PageHeader
      title="Diary"
      subtitle={data?.scopeLine ? `Homework of the last five working days. ${data.scopeLine}` : 'Homework of the last five working days.'}
      actions={
        data && (
          <>
            {data.can.openRules && (
              <ButtonLink to={`/schools/${schoolId}/diary/rules`} variant="secondary">
                Diary rules
              </ButtonLink>
            )}
            {data.can.export && (
              <Button iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting} onClick={() => void download()}>
                Download homework register
              </Button>
            )}
          </>
        )
      }
    />
  );

  if (isApiError(error) && error.status === 403 && !data) {
    return (
      <div className={styles.page}>
        {header}
        <DiaryTabStrip active="homework" />
        <EmptyState icon={Lock} title="You cannot open this page.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}
      <DiaryTabStrip active="homework" />
      {data?.readOnlyReason && <p className={styles.reasonLine}>{data.readOnlyReason}</p>}
      <QueryState loading={isLoading} error={data || futureDate ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && (
          <>
            {error && !futureDate && (
              <Alert
                tone="danger"
                title="We could not refresh this"
                action={
                  <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                    Try again
                  </Button>
                }
              >
                {errorMessage(error)}
              </Alert>
            )}
            <Card padded={false}>
              <form className={styles.filtersTwo} role="search" aria-label="Filter the overview" onSubmit={(e) => e.preventDefault()}>
                <TextField
                  label="Week ending"
                  type="date"
                  value={date || data.date}
                  max={today}
                  onChange={(e) => go({ date: e.target.value, page: '' })}
                  error={futureDate ? errorMessage(error) : undefined}
                  helper="The last working day of the five shown."
                />
                {data.classes.length > 0 && (
                  <Select label="Class" value={classId} onChange={(e) => go({ classId: e.target.value, page: '' })} options={[{ value: '', label: 'All classes' }, ...data.classes.map((c) => ({ value: c.id, label: c.label }))]} />
                )}
              </form>
              {filtered && (
                <div className={styles.filterActions}>
                  <Button size="sm" variant="secondary" onClick={clear}>
                    Clear filters
                  </Button>
                </div>
              )}
            </Card>
            <Tiles data={data} noHomeworkDays={rules.data?.rules.noHomeworkDays ?? 3} />
            <div className={cn(styles.stack, isFetching && styles.busy)} aria-busy={isFetching || undefined}>
              <Card title="Homework by division and day" padded={false}>
                {data.byDivision.length === 0 ? (
                  <EmptyState icon={SearchX} title="No division matches." />
                ) : (
                  <DivisionTable data={data} />
                )}
              </Card>
              <Card title="Latest homework" padded={false}>
                {data.latest.length === 0 ? (
                  isFetching ? (
                    <div className={styles.cardList}>
                      <Skeleton lines={5} />
                    </div>
                  ) : filtered ? (
                    <EmptyState icon={SearchX} title="No homework matches these filters.">
                      <Button variant="secondary" size="sm" onClick={clear}>
                        Clear filters
                      </Button>
                    </EmptyState>
                  ) : (
                    <EmptyState icon={NotebookPen} title="Nothing was posted in these five days." />
                  )
                ) : (
                  <>
                    <LatestTable schoolId={schoolId} rows={data.latest} caption="Latest homework" />
                    <HomeworkPager
                      page={data.page}
                      pages={pageCount(data.total, data.pageSize)}
                      total={data.total}
                      noun={data.total === 1 ? 'item' : 'items'}
                      previous="Newer"
                      next="Older"
                      onPage={(n) => go({ page: n > 1 ? String(n) : '' })}
                    />
                  </>
                )}
              </Card>
            </div>
          </>
        )}
      </QueryState>
    </div>
  );
}

function Tiles({ data, noHomeworkDays }: { data: HomeworkOverviewDto; noHomeworkDays: number }) {
  const { tiles } = data;
  const named = tiles.noHomework.divisions.length;
  return (
    <ul className={`${styles.tiles} ${styles.tilesFour}`} aria-label="The last five working days">
      <li className={styles.tile}>
        <span className={styles.tileLabel}>Posted in 5 days</span>
        <span className={styles.tileValue}>{tiles.postedIn5Days}</span>
      </li>
      <li className={styles.tile}>
        <span className={styles.tileLabel}>Seen by parents</span>
        <span className={styles.tileValue}>{tiles.seenAveragePercent === null ? '-' : `${tiles.seenAveragePercent}%`}</span>
        {tiles.seenAveragePercent === null && <span className={styles.small}>Nothing to measure yet</span>}
      </li>
      <li className={styles.tile}>
        <span className={styles.tileLabel}>{`No homework in ${noHomeworkDays} days`}</span>
        <span className={styles.tileValue}>{tiles.noHomework.count}</span>
        <span className={styles.names}>{named > 0 ? tiles.noHomework.divisions.join(', ') : 'Every division has posted'}</span>
      </li>
      {tiles.online && (
        <li className={styles.tile}>
          <span className={styles.tileLabel}>Online submissions</span>
          <span className={styles.tileValue}>{`${tiles.online.submitted} of ${tiles.online.expected}`}</span>
          <span className={styles.small}>submitted</span>
        </li>
      )}
    </ul>
  );
}
