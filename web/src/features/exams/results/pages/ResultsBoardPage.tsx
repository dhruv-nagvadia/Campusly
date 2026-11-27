import { Download, PlayCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { ResultSkippedDto, ResultsBoardDto, ResultsDivisionRowDto } from '@/api/dto/results';
import { useExportResultsReportMutation, useGetResultsBoardQuery, useRunResultsJobsMutation } from '@/api/endpoints/results';
import { useAppSelector } from '@/app/hooks';
import { Alert, Button, EmptyState, PageHeader, Select, useToast } from '@/components/ui';
import { RESULTS_TEXTS } from '@/domain/results';
import { marksApprovalsQuery } from '../../marksUi';
import { newRequestId } from '../../examsUi';
import { MarksMenu } from '../../marks/parts/MarksMenu';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { downloadText } from '@/features/staff/importFile';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { ResultCancelScheduleDialog, ResultPublishDialog, ResultScheduleDialog, ResultSendDialog, type ResultActionDone } from '../parts/ResultPublishDialogs';
import { ResultCorrectionsDrawer } from '../parts/ResultCorrectionsDrawer';
import { ResultPreviewDialog } from '../parts/ResultPreviewDialog';
import { ResultWithdrawDialog } from '../parts/ResultWithdrawDialog';
import { isRefused, ResultsQueryState } from '../parts/ResultsQueryState';
import { ResultsCards, ResultsTable, type RowHandlers } from '../parts/ResultsBoardRows';
import { ResultsTabs } from '../parts/ResultsTabs';
import { pct, stamp } from '../resultsFormat';
import { resultsRechecksPath } from '../resultsUi';
import page from '../../marks/marks.module.css';
import common from '../results.module.css';
import styles from '../resultsBoard.module.css';

/** Flow 15c-1, screen c1 (route `/schools/:schoolId/exams/results`): which classes have their results published to families, with the dialogs of c2, c4 and c8 as `?panel=` states. */
export function ResultsBoardPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Results to parents');
  const workspace = useAppSelector(selectActiveWorkspace);
  const [params] = useSearchParams();
  const examId = params.get('exam') ?? undefined;
  const { data, isLoading, isFetching, error, refetch } = useGetResultsBoardQuery({ schoolId, examId });
  const bare = !data || isRefused(error);

  return (
    <div className={page.page}>
      {bare && <PageHeader title="Results to parents" subtitle="Which classes have their results published to families." />}
      {bare && <ResultsTabs schoolId={schoolId} current="classes" examId={examId} />}
      <ResultsQueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && <BoardView schoolId={schoolId} data={data} busy={isFetching} schoolName={workspace?.school?.name ?? ''} />}
      </ResultsQueryState>
    </div>
  );
}

const changeNosOf = (data: ResultsBoardDto): string[] => [...new Set(data.classes.flatMap((c) => c.divisions.flatMap((d) => d.pendingChangeNos)))];

function BoardView({ schoolId, data, busy, schoolName }: { schoolId: string; data: ResultsBoardDto; busy: boolean; schoolName: string }) {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [runJobs, { isLoading: running }] = useRunResultsJobsMutation();
  const [exportReport, { isLoading: exporting }] = useExportResultsReportMutation();
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const [notice, setNotice] = useState<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(null);
  const [skipped, setSkipped] = useState<ResultSkippedDto[]>([]);
  const [cancelRow, setCancelRow] = useState<ResultsDivisionRowDto | null>(null);
  const { exam, can } = data;
  const panel = params.get('panel');
  const classParam = params.get('class');
  const divisionParam = params.get('division');
  const studentParam = params.get('student');
  const allParam = params.get('all') === '1';
  const classRow = data.classes.find((c) => c.classId === classParam) ?? data.classes.find((c) => c.divisions.some((d) => d.divisionId === divisionParam)) ?? null;
  const divisionRow = classRow?.divisions.find((d) => d.divisionId === divisionParam) ?? null;
  const changeNos = changeNosOf(data);
  const closed = data.readOnlyReason === RESULTS_TEXTS.yearClosed;

  const setParam = (changes: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(changes)) {
          if (v === null || v === '') next.delete(k);
          else next.set(k, v);
        }
        return next;
      },
      { replace: true },
    );
  const closePanel = () => setParam({ panel: null, class: null, division: null, student: null, all: null });
  const openPanel = (name: string, classId: string | null, divisionId: string | null) => setParam({ panel: name, class: classId, division: divisionId, student: null, all: null });

  const done = (r: ResultActionDone) => {
    closePanel();
    setSkipped(r.skipped);
    setNotice({ tone: r.skipped.length > 0 ? 'warning' : 'success', text: r.message });
  };

  const handlers: RowHandlers = {
    onPreview: (c, d) => openPanel('preview', c, d),
    onSend: (c, d) => openPanel('send', c, d),
    onPublish: (c, d) => openPanel('publish', c, d),
    onSchedule: (c, d) => openPanel('schedule', c, d),
    onCancel: setCancelRow,
    onWithdraw: (c, d) => openPanel('withdraw', c, d),
    onCorrections: (c, d) => openPanel('corrections', c, d),
    onClassSheet: (d) => void doExport('class_sheet', 'csv', d.divisionId),
  };

  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const doJobs = async () => {
    setNotice(null);
    try {
      const res = await runJobs({ schoolId }).unwrap();
      toast(res.message);
    } catch (e) {
      setNotice({ tone: 'danger', text: errorMessage(e) });
    }
  };

  async function doExport(kind: 'summary' | 'class_sheet', format: 'csv' | 'print', divisionId?: string) {
    if (!exam) return;
    setNotice(null);
    try {
      const res = await exportReport({ schoolId, body: { kind, examId: exam.id, ...(divisionId ? { divisionId } : {}), format, clientRequestId: newRequestId() } }).unwrap();
      if (format === 'csv' && res.csv !== null) {
        downloadText(res.fileName, res.csv);
        toast(res.message || 'Exported.');
      } else if (format === 'print') {
        window.print();
      }
    } catch (e) {
      setNotice({ tone: 'danger', text: errorMessage(e) });
    }
  }

  const noExam = !exam || data.state === 'no_exam';
  const publishAllShown = can.publishAll || !!can.publishAllReason;
  const scheduleAllOk = data.classes.some((c) => c.can.schedule);
  const scheduleAllReason = data.classes.map((c) => c.reasons.schedule).find((r) => !!r) ?? null;

  const header = (
    <PageHeader
      title="Results to parents"
      subtitle="Which classes have their results published to families."
      actions={
        <div className={page.headActions}>
          {can.export && exam && (
            <MarksMenu
              label="Export"
              icon={<Download size={16} aria-hidden="true" />}
              loading={exporting}
              items={[
                { key: 'summary', label: 'Summary (CSV)', onSelect: () => void doExport('summary', 'csv') },
                { key: 'print', label: 'Summary (print)', onSelect: () => void doExport('summary', 'print') },
              ]}
            />
          )}
          {can.settings && (
            <Button variant="secondary" iconLeft={<PlayCircle size={16} aria-hidden="true" />} loading={running} onClick={() => void doJobs()}>
              Run results jobs now
            </Button>
          )}
          {publishAllShown && exam && (
            <Button disabled={!can.publishAll} title={can.publishAll ? undefined : (can.publishAllReason ?? undefined)} onClick={() => setParam({ panel: 'publish', all: '1', class: null, division: null, student: null })}>
              {`Publish all ${data.can.publishAllCount} ${data.can.publishAllCount === 1 ? 'class' : 'classes'}`}
            </Button>
          )}
        </div>
      }
    />
  );

  const publishTarget = classRow ? { classRow, division: divisionRow } : null;
  const withdrawRow = divisionRow ?? (classRow && classRow.divisions.length === 1 ? (classRow.divisions[0] ?? null) : null);

  return (
    <>
      <div className={cn(page.screenPart, busy && page.busy)} aria-busy={busy || undefined}>
        {header}
        <ResultsTabs schoolId={schoolId} current="classes" examId={exam?.id} />
        {!can.publishAll && can.publishAllReason && publishAllShown && (
          <ul className={common.reasonList} aria-label="Why some buttons are off">
            <li>{can.publishAllReason}</li>
          </ul>
        )}
        {data.readOnlyReason && <Alert tone={closed ? 'warning' : 'info'}>{data.readOnlyReason}</Alert>}
        {notice && (
          <Alert tone={notice.tone}>
            {notice.text}
            {skipped.length > 0 && (
              <ul className={common.skipList} aria-label="Left out">
                {skipped.map((s) => (
                  <li key={`${s.classId}-${s.divisionId ?? ''}-${s.code}`}>{RESULTS_TEXTS.skippedLine(s.label, s.text)}</li>
                ))}
              </ul>
            )}
          </Alert>
        )}

        {noExam ? (
          <EmptyState title={data.stateText ?? 'No exam has results to publish yet.'}>Results are published for an exam after its marks are locked. Internal assessments count in the term result only.</EmptyState>
        ) : (
          <>
            <div className={styles.pickRow}>
              <Select
                label="Exam"
                value={exam.id}
                onChange={(e) => setParam({ exam: e.target.value, panel: null, class: null, division: null, student: null, all: null })}
                options={data.exams.map((x) => ({ value: x.id, label: `${x.name}, ${x.termName}${x.classLabels.length > 0 ? `, ${x.classLabels.length <= 2 ? x.classLabels.join(' and ') : `${x.classLabels[0]} to ${x.classLabels[x.classLabels.length - 1]}`}` : ''}` }))}
                helper={exam.statusText}
              />
            </div>

            {data.state === 'none_locked' && <Alert tone="info">{data.stateText ?? RESULTS_TEXTS.noExamLocked}</Alert>}
            {data.state === 'ok' && exam.lockedClasses === 0 && <Alert tone="info">{RESULTS_TEXTS.notLocked}</Alert>}
            {changeNos.length > 0 && (
              <Alert
                tone="warning"
                action={
                  <Link className={page.link} to={`/school/approvals?${marksApprovalsQuery}`}>
                    Open marks changes
                  </Link>
                }
              >
                {`${changeNos.length === 1 ? 'A marks change is' : `${changeNos.length} marks changes are`} waiting (${changeNos.join(', ')}). Decide ${changeNos.length === 1 ? 'it' : 'them'} before publishing those divisions.`}
              </Alert>
            )}

            <ul className={common.counts} aria-label="Classes by status">
              <CountCard n={data.counts.published} label="Published" />
              <CountCard n={data.counts.scheduled} label="Scheduled" />
              <CountCard n={data.counts.awaiting} label="Awaiting Principal" />
              <CountCard n={data.counts.notPublished} label="Not published" />
              <CountCard n={data.counts.withdrawn} label="Withdrawn" />
            </ul>
            <section className={common.strip} aria-label="How publishing works here">
              <span className={page.small}>{data.approvalRequired ? 'The Principal approves every publish.' : 'The exam cell publishes directly.'}</span>
              {can.rechecks && data.rechecks.open > 0 && (
                <Link className={page.link} to={resultsRechecksPath(schoolId, `exam=${exam.id}`)}>
                  {`${data.rechecks.open} re-check ${data.rechecks.open === 1 ? 'request is' : 'requests are'} open${data.rechecks.overdue > 0 ? `, ${data.rechecks.overdue} overdue` : ''}`}
                </Link>
              )}
            </section>

            {data.classes.length === 0 ? (
              <EmptyState title="No class of this exam has students yet." />
            ) : (
              <>
                <ResultsTable schoolId={schoolId} examId={exam.id} classes={data.classes} open={open} onToggle={toggle} handlers={handlers} />
                <ResultsCards schoolId={schoolId} examId={exam.id} classes={data.classes} open={open} onToggle={toggle} handlers={handlers} />
              </>
            )}
            <p className={page.small}>Averages and figures are for staff. A parent sees only the columns chosen in What parents see.</p>
          </>
        )}
      </div>

      {exam && <SummaryPrint data={data} schoolName={schoolName} />}

      {exam && panel === 'preview' && classRow && (
        <ResultPreviewDialog
          schoolId={schoolId}
          examId={exam.id}
          classId={classRow.classId}
          {...(divisionParam ? { divisionId: divisionParam } : {})}
          {...(studentParam ? { studentId: studentParam } : {})}
          onClose={closePanel}
          onChange={(c) => setParam({ ...(c.divisionId !== undefined ? { division: c.divisionId, student: null } : {}), ...(c.studentId !== undefined ? { student: c.studentId } : {}) })}
        />
      )}
      {exam && panel === 'send' && publishTarget && <ResultSendDialog schoolId={schoolId} examId={exam.id} examName={exam.name} {...publishTarget} onClose={closePanel} onDone={done} />}
      {exam && panel === 'publish' && (allParam || publishTarget) && (
        <ResultPublishDialog
          schoolId={schoolId}
          examId={exam.id}
          examName={exam.name}
          mode={allParam ? { kind: 'all', classes: data.classes.filter((c) => c.can.publish) } : { kind: 'target', target: publishTarget as NonNullable<typeof publishTarget> }}
          canSchedule={allParam ? scheduleAllOk : (divisionRow ?? classRow)?.can.schedule === true}
          scheduleReason={allParam ? scheduleAllReason : ((divisionRow ?? classRow)?.reasons.schedule ?? null)}
          onSchedule={() => setParam({ panel: 'schedule' })}
          onClose={closePanel}
          onDone={done}
        />
      )}
      {exam && panel === 'schedule' && (allParam || publishTarget) && (
        <ResultScheduleDialog
          schoolId={schoolId}
          examId={exam.id}
          examName={exam.name}
          mode={allParam ? { kind: 'all', classes: data.classes.filter((c) => c.can.schedule) } : { kind: 'target', target: publishTarget as NonNullable<typeof publishTarget> }}
          onClose={closePanel}
          onDone={done}
        />
      )}
      {cancelRow && (
        <ResultCancelScheduleDialog
          schoolId={schoolId}
          division={cancelRow}
          onClose={() => setCancelRow(null)}
          onDone={(r) => {
            setCancelRow(null);
            done(r);
          }}
        />
      )}
      {exam && panel === 'withdraw' && classRow && withdrawRow && withdrawRow.can.withdraw && (
        <ResultWithdrawDialog
          schoolId={schoolId}
          division={withdrawRow}
          classLabel={classRow.label}
          onClose={closePanel}
          onDone={(message, warning) => {
            closePanel();
            setSkipped([]);
            setNotice({ tone: warning ? 'warning' : 'success', text: warning ? `${message} ${warning}` : message });
          }}
        />
      )}
      {exam && panel === 'corrections' && classRow && withdrawRow && withdrawRow.can.corrections && (
        <ResultCorrectionsDrawer schoolId={schoolId} examId={exam.id} division={withdrawRow} classLabel={classRow.label} onClose={closePanel} />
      )}
    </>
  );
}

function CountCard({ n, label }: { n: number; label: string }) {
  return (
    <li className={common.count}>
      <span className={common.countNumber}>{n}</span>
      <span className={common.countLabel}>{label}</span>
    </li>
  );
}

/** The A4 summary: hidden on screen, the only thing printed after "Summary (print)". */
function SummaryPrint({ data, schoolName }: { data: ResultsBoardDto; schoolName: string }) {
  const { exam } = data;
  if (!exam) return null;
  return (
    <section className={page.printOnly} aria-hidden="true">
      <header className={styles.printHead}>
        <span>{schoolName}</span>
        <h1 className={styles.printTitle}>{`${exam.name}, ${exam.termName}: results to parents`}</h1>
        <span>{`Printed ${stamp(Date.now())}.`}</span>
      </header>
      <table className={styles.printTable}>
        <thead>
          <tr>
            <th scope="col">Class</th>
            <th scope="col">Status</th>
            <th scope="col" className={styles.printNum}>
              Students
            </th>
            <th scope="col" className={styles.printNum}>
              Average
            </th>
            <th scope="col" className={styles.printNum}>
              Below pass
            </th>
            <th scope="col" className={styles.printNum}>
              Seen by parents
            </th>
            <th scope="col" className={styles.printNum}>
              Acknowledged
            </th>
          </tr>
        </thead>
        <tbody>
          {data.classes.map((c) => (
            <tr key={c.classId}>
              <td>{c.label}</td>
              <td>{c.statusLabel}</td>
              <td className={styles.printNum}>{c.students}</td>
              <td className={styles.printNum}>{pct(c.averagePercent)}</td>
              <td className={styles.printNum}>{c.belowPass}</td>
              <td className={styles.printNum}>{pct(c.seenPercent)}</td>
              <td className={styles.printNum}>{c.acknowledged}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
