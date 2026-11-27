import { Bell, CalendarClock, Download, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { MarksProgressDto, MarksSheetRowDto } from '@/api/dto/marks';
import { useExportMarksReportMutation, useGetMarksProgressQuery, useRunMarksRemindersMutation } from '@/api/endpoints/marks';
import { useAppSelector } from '@/app/hooks';
import { Alert, Button, ButtonLink, EmptyState, PageHeader, Select, useToast } from '@/components/ui';
import { MARKS_TEXTS, MARK_SHEET_STATUSES, type MarkSheetStatus } from '@/domain/marks';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { downloadText } from '@/features/staff/importFile';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { examSetupPath, examsPath } from '../../examsUi';
import { myMarksPath } from '../../marksUi';
import { examLabel, newRequestId, shortDate } from '../marksGridUi';
import { EntryChip } from '../parts/MarksChips';
import { MarksLockDialog, MarksUnlockDialog } from '../parts/MarksLockDialog';
import { MarksHistoryDrawer } from '../parts/MarksHistoryDrawer';
import { MarksMenu } from '../parts/MarksMenu';
import { MarksTabs } from '../parts/MarksTabs';
import { PendingPrint } from '../parts/MarksPrintSheets';
import { isRefused, MarksQueryState } from '../parts/MarksQueryState';
import { MarksSendBackDialog } from '../parts/MarksSendBackDialog';
import { OpenMarksEntryDialog } from '../parts/OpenMarksEntryDialog';
import { ClassButtons, CountCards } from '../parts/ProgressControls';
import { ProgressRows } from '../parts/ProgressRows';
import page from '../marks.module.css';
import styles from '../marksBoard.module.css';

const BOM = '﻿';

/** Flow 15b-1, screen b1 (route `/schools/:schoolId/exams/marks`): who has entered and submitted marks, open marks entry (b2), extend a deadline, run reminders, export, and a way into every sheet. */
export function MarksProgressPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Marks entry');
  const workspace = useAppSelector(selectActiveWorkspace);
  const [params] = useSearchParams();
  const examId = params.get('exam') ?? undefined;
  const classId = params.get('class') ?? undefined;
  const pageNo = Number(params.get('page')) || 1;
  const statusParam = params.get('status');
  const status = MARK_SHEET_STATUSES.find((s) => s === statusParam);
  const { data, isLoading, isFetching, error, refetch } = useGetMarksProgressQuery({ schoolId, examId, classId, page: pageNo, status });
  const isTeacher = workspace?.kind === 'school' && workspace.roleKey === 'teacher';

  return (
    <div className={page.page}>
      {(!data || isRefused(error)) && <PageHeader title="Marks entry" subtitle="Who has entered and submitted marks for each exam." />}
      {(!data || isRefused(error)) && !isTeacher && <MarksTabs schoolId={schoolId} current="progress" />}
      <MarksQueryState
        loading={isLoading}
        error={data ? undefined : error}
        retry={() => void refetch()}
        lines={10}
        deniedActions={isTeacher ? <ButtonLink to={myMarksPath(schoolId)}>My marks entry</ButtonLink> : undefined}
      >
        {data && <ProgressView schoolId={schoolId} data={data} busy={isFetching} schoolName={workspace?.school?.name ?? ''} status={status} />}
      </MarksQueryState>
    </div>
  );
}

function ProgressView({ schoolId, data, busy, schoolName, status }: { schoolId: string; data: MarksProgressDto; busy: boolean; schoolName: string; status: MarkSheetStatus | undefined }) {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [runReminders, { isLoading: reminding }] = useRunMarksRemindersMutation();
  const [exportReport, { isLoading: exporting }] = useExportMarksReportMutation();
  const [actionsOpen, setActionsOpen] = useState(false);
  const [sendBackRow, setSendBackRow] = useState<MarksSheetRowDto | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(null);
  const { can, exam, counts } = data;
  const panel = params.get('panel');
  const history = params.get('history');
  const unlockClass = params.get('unlock');
  const [wantPending, setWantPending] = useState(false);
  // The pending print covers every page, so it asks the server for all pending rows (15b-2).
  const pendingQuery = useGetMarksProgressQuery({ schoolId, examId: exam?.id, classId: data.classId ?? undefined, all: true, status: 'pending' }, { skip: !wantPending || !exam });
  const pendingRows = pendingQuery.data?.rows ?? [];

  useEffect(() => {
    if (wantPending && pendingQuery.data && !pendingQuery.isFetching) {
      window.print();
      setWantPending(false);
    }
  }, [wantPending, pendingQuery.data, pendingQuery.isFetching]);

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

  const rows = data.rows;
  const closed = data.readOnlyReason === MARKS_TEXTS.closedYear;
  const reasons = [...new Set([can.openReason, can.extendDeadlineReason, can.runRemindersReason, exam && exam.entryState !== 'not_open' ? can.lockReason : null].filter((r): r is string => !!r))];
  const notOpenClasses = data.classes.filter((c) => c.state === 'not_open').map((c) => c.label);
  const pendingNow = counts.draft + counts.notStarted;
  const anyOverdue = pendingNow > 0 && data.rows.some((r) => r.overdue);

  const doReminders = async () => {
    setNotice(null);
    try {
      const res = await runReminders({ schoolId }).unwrap();
      toast(res.message);
    } catch (e) {
      setNotice({ tone: 'danger', text: errorMessage(e) });
    }
  };

  const doExport = async (kind: 'progress' | 'pending') => {
    if (!exam) return;
    setNotice(null);
    try {
      const res = await exportReport({ schoolId, body: { kind, examId: exam.id, classId: data.classId ?? undefined, format: kind === 'progress' ? 'csv' : 'print', clientRequestId: newRequestId() } }).unwrap();
      if (kind === 'progress' && res.csv !== null) {
        downloadText(res.fileName, BOM + res.csv);
        toast(res.message || 'Progress list exported.');
      } else if (kind === 'pending') {
        setWantPending(true);
      }
    } catch (e) {
      setNotice({ tone: 'danger', text: errorMessage(e) });
    }
  };

  const noExams = data.exams.length === 0 || !exam;

  const header = (
    <PageHeader
      title="Marks entry"
      subtitle="Who has entered and submitted marks for each exam."
      actions={
        <>
          <Button variant="secondary" className={styles.actionsToggle} aria-expanded={actionsOpen} aria-controls="marks-board-actions" onClick={() => setActionsOpen((o) => !o)}>
            Actions
          </Button>
          <div id="marks-board-actions" className={cn(styles.actions, actionsOpen && styles.actionsOpen)}>
            {can.mySheets && <ButtonLink variant="secondary" to={myMarksPath(schoolId)}>My sheets</ButtonLink>}
            {can.export && exam && (
              <MarksMenu
                label="Export"
                icon={<Download size={16} aria-hidden="true" />}
                loading={exporting}
                items={[
                  { key: 'csv', label: 'Progress list (CSV)', onSelect: () => void doExport('progress') },
                  { key: 'print', label: 'Pending list (print)', disabled: pendingNow === 0, onSelect: () => void doExport('pending') },
                ]}
              />
            )}
            <Button variant="secondary" iconLeft={<Bell size={16} aria-hidden="true" />} disabled={!can.runReminders} loading={reminding} title={can.runReminders ? undefined : (can.runRemindersReason ?? undefined)} onClick={() => void doReminders()}>
              Run reminders now
            </Button>
            <Button variant="secondary" iconLeft={<CalendarClock size={16} aria-hidden="true" />} disabled={!can.extendDeadline || !exam} title={can.extendDeadline ? undefined : (can.extendDeadlineReason ?? undefined)} onClick={() => setParam({ panel: 'extend' })}>
              Extend deadline
            </Button>
            {can.lock !== undefined && exam && exam.entryState !== 'not_open' && (
              <Button variant="secondary" iconLeft={<Lock size={16} aria-hidden="true" />} disabled={!can.lock} title={can.lock ? undefined : (can.lockReason ?? undefined)} onClick={() => setParam({ panel: 'lock', unlock: null })}>
                Lock marks
              </Button>
            )}
            <Button disabled={!can.open || !exam} title={can.open ? undefined : (can.openReason ?? undefined)} onClick={() => setParam({ panel: 'open' })}>
              Open marks entry
            </Button>
          </div>
        </>
      }
    />
  );

  return (
    <>
      <div className={cn(page.screenPart, busy && page.busy)} aria-busy={busy || undefined}>
        {header}
        <MarksTabs schoolId={schoolId} current="progress" />
        {reasons.length > 0 && (
          <ul className={page.list} aria-label="Why some buttons are off">
            {reasons.map((r) => (
              <li key={r} className={page.small}>
                {r}
              </li>
            ))}
          </ul>
        )}
        {data.readOnlyReason && <Alert tone={closed ? 'warning' : 'info'}>{data.readOnlyReason}</Alert>}
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

        {noExams ? (
          <EmptyState
            title="No exams yet. Set up an exam first."
            actions={can.open ? <ButtonLink to={examsPath(schoolId)}>Exams</ButtonLink> : undefined}
          >
            Marks entry starts from an exam with papers, a scale and a formula.
          </EmptyState>
        ) : (
          <>
            <div className={styles.pickRow}>
              <Select
                label="Exam"
                value={exam.id}
                onChange={(e) => setParam({ exam: e.target.value, class: null, page: null, status: null })}
                options={data.exams.map((x) => ({ value: x.id, label: examLabel(x) }))}
                helper={exam.openBlockedReason ?? undefined}
              />
            </div>

            <section className={styles.strip} aria-label="State of marks entry">
              <EntryChip state={exam.entryState} />
              {exam.deadline && (
                <span className={anyOverdue ? page.danger : page.small}>{anyOverdue ? `Deadline passed on ${shortDate(exam.deadline)}` : `Deadline ${shortDate(exam.deadline)}`}</span>
              )}
              {exam.entryState !== 'not_open' && <span className={page.small}>{`Reminders go out at ${data.reminderTime} on school days`}</span>}
              {data.remindersText && <span className={page.small}>{data.remindersText}</span>}
            </section>

            {exam.entryState === 'not_open' ? (
              <EmptyState
                title={MARKS_TEXTS.notOpen}
                actions={
                  <div className={page.buttons}>
                    {exam.openBlockedReason && (
                      <ButtonLink variant="secondary" to={examSetupPath(schoolId, exam.id)}>
                        Open the exam setup
                      </ButtonLink>
                    )}
                    {can.open && (
                      <Button disabled={!!exam.openBlockedReason} title={exam.openBlockedReason ?? undefined} onClick={() => setParam({ panel: 'open' })}>
                        Open marks entry
                      </Button>
                    )}
                  </div>
                }
              >
                {exam.openBlockedReason ?? (can.open ? 'Choose the classes and a deadline to create the sheets.' : (can.openReason ?? MARKS_TEXTS.roleCannotOpen))}
              </EmptyState>
            ) : (
              <>
                {exam.entryState === 'partly_open' && notOpenClasses.length > 0 && <Alert tone="info">{`Marks entry is not open yet for ${notOpenClasses.join(', ')}.`}</Alert>}
                {exam.reopened && <Alert tone="warning">The setup of this exam was reopened. Open marks entry again to resume it. Every mark entered is kept.</Alert>}
                <CountCards counts={counts} active={status} showLock={can.lock !== undefined} onPick={(s: MarkSheetStatus | undefined) => setParam({ status: s ?? null })} />
                <ClassButtons classes={data.classes} classId={data.classId} onPick={(id) => setParam({ class: id, page: null, status: null })} />

                {counts.sheets > 0 && pendingNow === 0 && <p className={page.ok}>{`${MARKS_TEXTS.allSubmitted}.`}</p>}
                {rows.length > 0 ? (
                  <ProgressRows
                    schoolId={schoolId}
                    examId={exam.id}
                    rows={rows}
                    can={can}
                    locked={data.readOnlyReason !== null}
                    onHistory={(id) => setParam({ history: id })}
                    onSendBack={setSendBackRow}
                  />
                ) : (
                  <EmptyState
                    title={data.rows.length === 0 && !status ? MARKS_TEXTS.noSheets : 'No sheets match.'}
                    actions={
                      status ? (
                        <Button variant="secondary" onClick={() => setParam({ status: null })}>
                          Show every sheet
                        </Button>
                      ) : undefined
                    }
                  />
                )}
                {data.classId === null && data.total > data.pageSize && (
                  <nav className={styles.pager} aria-label="Pages of sheets">
                    <span className={page.small}>{`Page ${data.page} of ${Math.ceil(data.total / data.pageSize)}, ${data.total} sheets`}</span>
                    <div className={page.buttons}>
                      <Button variant="secondary" disabled={data.page <= 1} onClick={() => setParam({ page: String(data.page - 1) })}>
                        Previous
                      </Button>
                      <Button variant="secondary" disabled={data.page * data.pageSize >= data.total} onClick={() => setParam({ page: String(data.page + 1) })}>
                        Next
                      </Button>
                    </div>
                  </nav>
                )}
              </>
            )}
            <p className={page.small}>Averages and Check flags are for staff only. Nothing here is shown to parents.</p>
          </>
        )}
      </div>

      {exam && <PendingPrint rows={pendingRows} examName={exam.name} schoolName={schoolName} />}

      {exam && panel === 'open' && can.open && (
        <OpenMarksEntryDialog schoolId={schoolId} examId={exam.id} mode="open" onClose={() => setParam({ panel: null })} onDone={() => setParam({ panel: null })} />
      )}
      {exam && panel === 'extend' && can.extendDeadline && (
        <OpenMarksEntryDialog schoolId={schoolId} examId={exam.id} mode="extend" onClose={() => setParam({ panel: null })} onDone={() => setParam({ panel: null })} />
      )}
      {exam && panel === 'lock' && can.lock !== undefined && (
        <MarksLockDialog
          schoolId={schoolId}
          examId={exam.id}
          firstClassId={data.classId}
          onClose={() => setParam({ panel: null })}
          onDone={() => setParam({ panel: null })}
          onUnlock={can.unlock ? (id) => setParam({ panel: 'unlock', unlock: id }) : null}
        />
      )}
      {exam && panel === 'unlock' && can.unlock && unlockClass && (
        <MarksUnlockDialog
          schoolId={schoolId}
          examId={exam.id}
          classId={unlockClass}
          classLabel={data.classes.find((c) => c.classId === unlockClass)?.label ?? 'this class'}
          onClose={() => setParam({ panel: 'lock', unlock: null })}
          onDone={() => setParam({ panel: null, unlock: null })}
        />
      )}
      {history && <MarksHistoryDrawer schoolId={schoolId} sheetId={history} onClose={() => setParam({ history: null })} />}
      {sendBackRow && (
        <MarksSendBackDialog
          schoolId={schoolId}
          sheetId={sendBackRow.sheetId}
          sheetLabel={`${sendBackRow.divisionLabel} ${sendBackRow.subjectName}`}
          teacherName={sendBackRow.teacher?.name ?? null}
          onClose={() => setSendBackRow(null)}
          onDone={() => setSendBackRow(null)}
        />
      )}
    </>
  );
}
