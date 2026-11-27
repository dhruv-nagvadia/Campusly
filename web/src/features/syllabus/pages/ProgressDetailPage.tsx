import { CalendarRange, Download, FileX, Printer, ShieldX } from 'lucide-react';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { ProgressChapterDto, ProgressTopicDto } from '@/api/dto/syllabusProgress';
import { useExportProgressDetailMutation, useGetProgressDetailQuery } from '@/api/endpoints/syllabusProgress';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader, Tabs, useToast } from '@/components/ui';
import { id } from '@/lib/ids';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { downloadText } from '../../staff/importFile';
import { ChangeLog } from '../parts/ChangeLog';
import { ProgressActivity } from '../parts/ProgressActivity';
import { ProgressChapterRow } from '../parts/ProgressChapterRow';
import { ProgressDetailSheet } from '../parts/ProgressDetailSheet';
import { ProgressSummary } from '../parts/ProgressSummary';
import { TickCorrectModal } from '../parts/TickCorrectModal';
import { TickOptions } from '../parts/TickOptions';
import { TickUndoModal, type UndoTarget } from '../parts/TickUndoModal';
import { dateProblem, minePath, planDay, progressPath, tickRange } from '../parts/progressUi';
import { useTickCalls, type TickChoice } from '../parts/tickCalls';
import { datesPath } from '../syllabusUi';
import styles from '../parts/progress.module.css';

const DENIED_CODES = ['NOT_ALLOWED', 'OUT_OF_SCOPE', 'READ_ONLY', 'NOT_ALLOTTED'];
const DATE_CODES = ['FUTURE_DATE', 'BEFORE_YEAR_START'];
const OFF_REASON = 'Show today’s figures to tick.';

/** Flow 14c-2, screen c9: one division-subject in full: chapters, planned against actual, who ticked, tick and undo, office correction, export. */
export function ProgressDetailPage() {
  const { schoolId } = useSchoolArea();
  const { divisionId = '', subjectId = '' } = useParams();
  useDocumentTitle('Syllabus detail');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const from = params.get('from');
  const asOfParam = params.get('asOf') ?? undefined;
  const { data, isLoading, isFetching, error, refetch } = useGetProgressDetailQuery({ schoolId, divisionId, subjectId, ...(asOfParam ? { asOf: asOfParam } : {}) });
  const [exporter, { isLoading: exporting }] = useExportProgressDetailMutation();
  const scope = { schoolId, divisionId, subjectId };
  const calls = useTickCalls(scope);

  const [choice, setChoice] = useState<TickChoice>({ date: '', bySub: false });
  const [tab, setTab] = useState('chapters');
  const [undo, setUndo] = useState<UndoTarget | null>(null);
  const [correct, setCorrect] = useState<ProgressChapterDto | null>(null);
  const [asOfLocal, setAsOfLocal] = useState<string | undefined>();
  const [actionError, setActionError] = useState<string | null>(null);

  const setParam = (key: string, value: string | null) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const code = isApiError(error) ? error.data.code : '';
  if (error && !data) {
    const missing = code === 'NO_SYLLABUS';
    const denied = isApiError(error) && (error.status === 403 || error.status === 404 || DENIED_CODES.includes(code));
    const dateProblemCode = DATE_CODES.includes(code);
    return (
      <div className={styles.page}>
        <PageHeader title="Syllabus detail" />
        {dateProblemCode ? (
          <Alert tone="danger" action={<Button size="sm" variant="secondary" onClick={() => setParam('asOf', null)}>Show today</Button>}>
            {errorMessage(error)}
          </Alert>
        ) : missing || denied ? (
          <EmptyState icon={missing ? FileX : ShieldX} tone={missing ? 'neutral' : 'warning'} title={missing ? 'There is no syllabus to show yet.' : 'You cannot see this page.'}>
            {errorMessage(error)}
          </EmptyState>
        ) : (
          <QueryState loading={false} error={error} retry={() => void refetch()}>
            {null}
          </QueryState>
        )}
      </div>
    );
  }
  if (isLoading || !data) {
    return (
      <div className={styles.page}>
        <PageHeader title="Syllabus detail" />
        <QueryState loading error={null} retry={() => void refetch()} lines={8}>
          {null}
        </QueryState>
      </div>
    );
  }

  const d = data;
  const title = `${d.divisionLabel} ${d.subjectName}${d.streamLabel ? ` (${d.streamLabel})` : ''}`;
  const asOf = asOfParam ?? d.today;
  const earlier = asOf !== d.today;
  const published = d.syllabusState === 'published';
  const range = tickRange(d.today, d.limits.backDateDays, d.yearStart);
  const date = choice.date || d.today;
  const badDate = dateProblem(date, range);
  const tickOff = calls.busy || earlier || !!badDate;
  const asOfError = asOfLocal ?? (isApiError(error) && DATE_CODES.includes(code) ? errorMessage(error) : undefined);

  const crumb =
    from === 'mine'
      ? { label: 'My syllabus', to: minePath(schoolId) }
      : from === 'class'
        ? { label: 'My syllabus: my class', to: minePath(schoolId, 'class') }
        : { label: 'Progress by class and subject', to: progressPath(schoolId) };

  const changeAsOf = (value: string) => {
    if (!value || value === d.today) {
      setAsOfLocal(undefined);
      setParam('asOf', null);
    } else if (value < d.yearStart || value > d.today) {
      setAsOfLocal(`Choose a date from ${planDay(d.yearStart)} to ${planDay(d.today)}.`);
    } else {
      setAsOfLocal(undefined);
      setParam('asOf', value);
    }
  };

  const doTick = async (c: ProgressChapterDto, t: ProgressTopicDto | null) => {
    const ok = await calls.tick(c.chapterId, t?.topicId ?? null, { ...choice, date }, d.today);
    if (ok) setChoice({ date: '', bySub: false });
  };
  const askUndo = (c: ProgressChapterDto, t: ProgressTopicDto | null) =>
    setUndo({ chapterId: c.chapterId, chapterName: `Chapter ${c.number} ${c.name}`, topicId: t?.topicId ?? null, topicName: t?.name ?? null, needsReason: t ? t.undoNeedsReason : c.undoNeedsReason });

  const exportCsv = async () => {
    setActionError(null);
    try {
      const r = await exporter({ ...scope, body: { format: 'csv', clientRequestId: id('exp') } }).unwrap();
      if (r.csv) downloadText(r.fileName, r.csv);
      toast('Downloaded.');
    } catch (e) {
      setActionError(errorMessage(e));
    }
  };
  const print = async () => {
    setActionError(null);
    try {
      await exporter({ ...scope, body: { format: 'print', clientRequestId: id('exp') } }).unwrap();
    } catch (e) {
      setActionError(errorMessage(e));
      return;
    }
    window.print();
  };

  const canEditDates = d.can.tick || d.can.correct;
  const unpublishedText = `The syllabus for ${d.classLabel} ${d.subjectName} is not published yet.`;

  return (
    <>
      <div className={`${styles.page} no-print`}>
        <PageHeader
          title={title}
          subtitle={`${d.classLabel} · ${d.teacher ? `Teacher: ${d.teacher.name}` : 'No teacher allotted'} · ${d.yearLabel}`}
          breadcrumb={[crumb, { label: title }]}
          actions={
            <div className={styles.headerActions}>
              {canEditDates && published && (
                <ButtonLink to={datesPath(schoolId, divisionId, subjectId)} variant="secondary" iconLeft={<CalendarRange size={16} aria-hidden="true" />}>
                  Planned dates
                </ButtonLink>
              )}
              {d.can.export && published && (
                <>
                  <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting} onClick={() => void exportCsv()}>
                    Export CSV
                  </Button>
                  <Button variant="secondary" iconLeft={<Printer size={16} aria-hidden="true" />} disabled={exporting} onClick={() => void print()}>
                    Print
                  </Button>
                </>
              )}
            </div>
          }
        />

        <div className={styles.stack} aria-busy={isFetching}>
          {d.readOnlyReason && <Alert tone="info">{d.readOnlyReason}</Alert>}
          {actionError && <Alert tone="danger">{actionError}</Alert>}

          {!published ? (
            <EmptyState icon={FileX} title={unpublishedText}>
              It appears here when the Coordinator publishes it.
            </EmptyState>
          ) : (
            <>
              <ProgressSummary detail={d} asOf={asOf} onAsOf={changeAsOf} asOfError={asOfError} />

              {d.can.tick && !earlier && (
                <Card title="Date for the next tick">
                  <TickOptions
                    choice={{ ...choice, date }}
                    onChange={(p) => {
                      calls.clearError();
                      setChoice((c) => ({ ...c, date, ...p }));
                    }}
                    range={range}
                    backDateDays={d.limits.backDateDays}
                    substituteDays={d.substituteDays}
                    disabled={calls.busy}
                    error={calls.dateError ?? badDate}
                  />
                </Card>
              )}
              {calls.error && <Alert tone="danger">{calls.error}</Alert>}

              <Tabs
                label="Division-subject detail"
                value={tab}
                onChange={setTab}
                items={[
                  { id: 'chapters', label: 'Chapters', count: d.chapters.length },
                  { id: 'activity', label: 'Activity', count: d.activity.length },
                  { id: 'log', label: 'Change log', count: d.changes.length },
                ]}
              />
              <div role="tabpanel" aria-label={tab === 'chapters' ? 'Chapters' : tab === 'activity' ? 'Activity' : 'Change log'}>
                {tab === 'chapters' &&
                  (d.chapters.length === 0 ? (
                    <EmptyState icon={FileX} title="This syllabus has no active chapters." />
                  ) : (
                    <ol className={styles.chapterList}>
                      {d.chapters.map((c) => (
                        <ProgressChapterRow
                          key={c.chapterId}
                          chapter={c}
                          teacher={d.can.tick}
                          office={d.can.correct}
                          disabled={tickOff}
                          disabledReason={earlier ? OFF_REASON : undefined}
                          busyKey={calls.busyKey}
                          onTick={(ch, t) => void doTick(ch, t)}
                          onUndo={askUndo}
                          onCorrect={setCorrect}
                        />
                      ))}
                    </ol>
                  ))}
                {tab === 'activity' && <ProgressActivity events={d.activity} />}
                {tab === 'log' && <ChangeLog changes={d.changes} />}
              </div>
            </>
          )}
        </div>

        <TickUndoModal scope={scope} target={undo} onClose={() => setUndo(null)} />
        <TickCorrectModal scope={scope} chapter={correct} yearStart={d.yearStart} today={d.today} onClose={() => setCorrect(null)} />
      </div>
      {published && <ProgressDetailSheet detail={d} />}
    </>
  );
}
