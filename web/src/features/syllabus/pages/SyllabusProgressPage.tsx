import { BookOpen, ClipboardList, FileBarChart, SearchX, Settings, ShieldX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { ProgressBoardDto } from '@/api/dto/syllabusProgress';
import { useGetPlanRequestsQuery } from '@/api/endpoints/syllabus';
import { useGetProgressBoardQuery } from '@/api/endpoints/syllabusProgress';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, PageHeader } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { formatDate } from '@/lib/format';
import { asOfProblem, DATE_RE, dayText, reportPath, stamp, TRUST_SYLLABUS_PATH } from '../progressUi';
import { lessonPlanReviewPath } from '../lessonPlanUi';
import { plannerPath, requestsPath, settingsPath } from '../syllabusUi';
import { BoardAlerts } from '../parts/BoardAlerts';
import { BoardFilterBar } from '../parts/BoardFilterBar';
import { filterArgs, useBoardFilters } from '../parts/boardFilters';
import { BoardNoTeacher } from '../parts/BoardNoTeacher';
import { BoardRows, sortRows } from '../parts/BoardRows';
import { BoardClassChips, BoardTiles } from '../parts/BoardTiles';
import styles from '../board.module.css';

const YEAR_TONE = { upcoming: 'info', current: 'accent', closed: 'neutral' } as const;
const YEAR_LABEL = { upcoming: 'Upcoming', current: 'Current', closed: 'Closed' } as const;

const lastCheckLine = (b: ProgressBoardDto): string => (b.lastCheck ? `Last check ${stamp(b.lastCheck.runAt)}: ${b.lastCheck.behind} behind.` : 'No check has run yet.');
const serverAsOfError = (e: unknown): string | null => (isApiError(e) ? (e.data.fields?.asOf ?? null) : null);

/** Flow 14c-2, screen c8: progress by class and subject against the plan, the subjects with no teacher, the alerts and the daily check. */
export function SyllabusProgressPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Syllabus progress');
  const { filters, go, clear, filtered } = useBoardFilters();

  // A date the server refuses keeps the last good answer on screen (RTK Query keeps its data through an error) and the message goes under the box.
  const { data, isLoading, isFetching, error, refetch } = useGetProgressBoardQuery(filterArgs(schoolId, filters, true), { skip: schoolId === '' });
  const board = data;
  const problem = board ? asOfProblem(filters.asOf, board.today, board.yearStart) : null;
  const asOfError = problem ?? serverAsOfError(error);

  const requests = useGetPlanRequestsQuery({ schoolId, status: 'pending' }, { skip: schoolId === '' || !data });
  const waiting = requests.data?.counts.pending ?? 0;

  const lessonPlansToReview = board?.tiles.lessonPlans?.toReview ?? 0;

  const denied = isApiError(error) && error.status === 403 && !data;
  const header = (
    <PageHeader
      title="Syllabus progress"
      subtitle="Chapters covered against the plan, by class and subject."
      {...(isTrust ? { breadcrumb: [{ label: 'Syllabus', to: TRUST_SYLLABUS_PATH }, { label: 'Progress' }] } : {})}
      actions={
        data && (
          <div className={styles.headerActions}>
            <ButtonLink variant="secondary" to={plannerPath(schoolId)} iconLeft={<BookOpen size={16} aria-hidden="true" />}>
              Syllabus planner
            </ButtonLink>
            <ButtonLink variant="secondary" to={requestsPath(schoolId)}>
              {waiting > 0 ? `Date-change requests (${waiting})` : 'Date-change requests'}
            </ButtonLink>
            <ButtonLink variant="secondary" to={lessonPlanReviewPath(schoolId)} iconLeft={<ClipboardList size={16} aria-hidden="true" />}>
              {lessonPlansToReview > 0 ? `Lesson plans (${lessonPlansToReview})` : 'Lesson plans'}
            </ButtonLink>
            <ButtonLink variant="secondary" to={settingsPath(schoolId)} iconLeft={<Settings size={16} aria-hidden="true" />}>
              Syllabus settings
            </ButtonLink>
            {data.can.export && (
              <ButtonLink to={reportPath(schoolId)} iconLeft={<FileBarChart size={16} aria-hidden="true" />}>
                Coverage report
              </ButtonLink>
            )}
          </div>
        )
      }
    />
  );

  if (denied) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={ShieldX} tone="warning" title="You cannot see this page.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  // A date in the address that the server refused before any answer came: say so, and offer the way out.
  if (!data && serverAsOfError(error)) {
    return (
      <div className={styles.page}>
        {header}
        <Alert tone="danger" title="We could not use that date" action={<Button size="sm" variant="secondary" onClick={clear}>Clear filters</Button>}>
          {serverAsOfError(error)}
        </Alert>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}
      <QueryState loading={isLoading} error={board ? undefined : error} retry={() => void refetch()} lines={8}>
        {board && (
          <>
            {error && !serverAsOfError(error) && (
              <Alert tone="danger" title="We could not refresh this" action={<Button size="sm" variant="secondary" onClick={() => void refetch()}>Try again</Button>}>
                {errorMessage(error)}
              </Alert>
            )}
            <div className={styles.yearLine}>
              <Badge tone={YEAR_TONE[board.yearStatus]}>{YEAR_LABEL[board.yearStatus]}</Badge>
              <span className={styles.muted}>{`Academic year ${board.yearLabel}`}</span>
              <span className={styles.muted}>{board.asOf === board.today ? `Figures as of today, ${dayText(board.asOf)}` : `Figures as of ${dayText(board.asOf)}`}</span>
              {board.scopeLine && <span className={styles.muted}>{board.scopeLine}</span>}
              <span className={styles.muted}>{lastCheckLine(board)}</span>
            </div>
            {board.readOnlyReason && <Alert tone="info">{board.readOnlyReason}</Alert>}
            <BoardTiles schoolId={schoolId} tiles={board.tiles} status={filters.status} onStatus={(s) => go({ status: s })} />
            <BoardClassChips chips={board.classChips} classId={filters.classId} onClass={(c) => go({ classId: c })} />
            <Card padded={false}>
              <BoardFilterBar
                label="Filter the progress board"
                options={board.filters}
                filters={filters}
                onChange={go}
                onClear={clear}
                filtered={filtered}
                today={board.today}
                yearStart={board.yearStart}
                asOfError={asOfError}
                withSort
              />
            </Card>
            <Rows schoolId={schoolId} board={board} sort={filters.sort} filtered={filtered} busy={isFetching} onClear={clear} />
            <BoardNoTeacher schoolId={schoolId} rows={board.noTeacher} />
            <BoardAlerts schoolId={schoolId} classId={filters.classId} today={board.today} />
          </>
        )}
      </QueryState>
    </div>
  );
}

function Rows({ schoolId, board, sort, filtered, busy, onClear }: { schoolId: string; board: ProgressBoardDto; sort: Parameters<typeof sortRows>[1]; filtered: boolean; busy: boolean; onClear: () => void }) {
  if (board.rows.length === 0) {
    return (
      <Card>
        {filtered ? (
          <EmptyState icon={SearchX} title="No subject matches.">
            <Button variant="secondary" size="sm" onClick={onClear}>
              Clear filters
            </Button>
          </EmptyState>
        ) : (
          <EmptyState
            icon={BookOpen}
            title="No class has a published syllabus yet."
            actions={
              <ButtonLink variant="secondary" size="sm" to={plannerPath(schoolId)}>
                Open the syllabus planner
              </ButtonLink>
            }
          >
            Progress appears here when a syllabus is published and a teacher is allotted. Rows with no teacher are listed below.
          </EmptyState>
        )}
      </Card>
    );
  }
  return (
    <section className={styles.rowsSection} aria-label="Progress by division and subject">
      <p className={styles.muted}>
        {`${board.rows.length.toLocaleString('en-IN')} ${board.rows.length === 1 ? 'division-subject' : 'division-subjects'}`}
        {board.asOf !== board.today && DATE_RE.test(board.asOf) ? `, as of ${formatDate(`${board.asOf}T00:00:00`)}` : ''}
        {'. '}
        <Link className={styles.link} to={reportPath(schoolId)}>
          Open as a report
        </Link>
      </p>
      <BoardRows schoolId={schoolId} rows={sortRows(board.rows, sort)} busy={busy} />
    </section>
  );
}
