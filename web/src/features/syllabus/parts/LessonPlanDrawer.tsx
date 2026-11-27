import { Check, Download, Printer, RotateCw, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { LessonPlanAction, LessonPlanDetailDto, LessonPlanHistoryRowDto, LessonPlanLineDto, LessonPlanReviewLineDto } from '@/api/dto/lessonPlans';
import { useExportLessonPlanMutation, useGetLessonPlanQuery } from '@/api/endpoints/lessonPlans';
import { Alert, Badge, Button, Drawer, Skeleton, useToast, type BadgeTone } from '@/components/ui';
import { downloadText } from '@/features/staff/importFile';
import { id } from '@/lib/ids';
import { NO_CLASS_REASON_LABEL } from '../lessonPlanUi';
import { CSV_BOM } from '../progressUi';
import { type BusyDecision } from './lessonPlanReviewUi';
import { shortStamp, StateChip } from './LessonPlanRows';
import { ProgressStatusChip } from './ProgressStatusChip';
import { CHAPTER_STATUS, planRange } from './progressUi';
import styles from '../lessonPlanReview.module.css';

const ACTION_LABEL: Record<LessonPlanAction, string> = { submitted: 'Sent', edited: 'Edited', returned: 'Returned', approved: 'Approved', reopened: 'Reopened' };
const MATCH_TONE: Record<LessonPlanReviewLineDto['beside']['match'], BadgeTone> = { now: 'success', later: 'warning', earlier: 'warning', done: 'warning', none: 'neutral' };
const MATCH_WORD: Record<LessonPlanReviewLineDto['beside']['match'], string> = { now: 'Matches the progress', later: 'Ahead of the progress', earlier: 'Behind the progress', done: 'Chapter already done', none: 'Not compared' };

const chapterText = (l: LessonPlanLineDto): string => (l.chapterName ? `${l.chapterNumber !== null ? `Chapter ${l.chapterNumber} ` : ''}${l.chapterName}` : 'No chapter chosen');

function Field({ label, children }: { label: string; children: string }) {
  if (children.trim() === '') return null;
  return (
    <div className={styles.field}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Beside({ beside }: { beside: LessonPlanReviewLineDto['beside'] }) {
  const { planned, now, progress } = beside;
  return (
    <div className={styles.beside}>
      <p className={styles.besideTitle}>Beside the syllabus progress</p>
      <div className={styles.chips}>
        <Badge tone={MATCH_TONE[beside.match]}>{MATCH_WORD[beside.match]}</Badge>
        {progress && <ProgressStatusChip status={progress.status} label={progress.statusLabel} />}
      </div>
      <p className={styles.small}>{beside.matchText}</p>
      {planned && (
        <div className={styles.chips}>
          <span className={styles.small}>{`Planned chapter ${planned.number} ${planned.name}: ${planRange(planned.plannedStart, planned.plannedEnd)}.`}</span>
          <Badge tone={CHAPTER_STATUS[planned.status].tone}>{CHAPTER_STATUS[planned.status].label}</Badge>
        </div>
      )}
      {now && <span className={styles.small}>{`Being taught now: chapter ${now.number} ${now.name} (${planRange(now.plannedStart, now.plannedEnd)}).`}</span>}
      {progress && <span className={styles.small}>{`${progress.chaptersDone} of ${progress.chaptersActive} chapters done, ${progress.percent}%.`}</span>}
    </div>
  );
}

function Block({ line }: { line: LessonPlanReviewLineDto }) {
  return (
    <li className={styles.block}>
      <div className={styles.blockHead}>
        <h4 className={styles.blockTitle}>{`${line.divisionLabel} ${line.subjectName}${line.streamLabel ? ` (${line.streamLabel})` : ''}`}</h4>
        <span className={styles.small}>{`${line.periods} ${line.periods === 1 ? 'period' : 'periods'} this week`}</span>
      </div>
      {line.noClass ? (
        <p>{`No class this week${line.noClassReason ? `: ${NO_CLASS_REASON_LABEL[line.noClassReason]}` : ''}`}</p>
      ) : (
        <dl className={styles.fields}>
          <Field label="Chapter">{chapterText(line)}</Field>
          <Field label="Topic">{line.topic}</Field>
          <Field label="Method">{line.method}</Field>
          <Field label="Activity or teaching aid">{line.activity}</Field>
          <Field label="Homework planned">{line.homework}</Field>
        </dl>
      )}
      <Beside beside={line.beside} />
    </li>
  );
}

function HistoryRow({ row }: { row: LessonPlanHistoryRowDto }) {
  return (
    <li className={styles.historyRow}>
      <strong>{`${row.version !== null ? `Version ${row.version}: ` : ''}${ACTION_LABEL[row.action]}`}</strong>
      <span className={styles.small}>{`${row.by} (${row.byRole}), ${shortStamp(row.at)}`}</span>
      {row.remark && <span>{`Remark: ${row.remark}`}</span>}
      {row.lines.length > 0 && (
        <details>
          <summary className={styles.summary}>{`Show the ${row.lines.length === 1 ? 'block' : 'blocks'} of this version`}</summary>
          <ul className={styles.versionLines}>
            {row.lines.map((l) => (
              <li key={l.key}>{l.noClass ? `${l.divisionLabel} ${l.subjectName}: no class${l.noClassReason ? ` (${NO_CLASS_REASON_LABEL[l.noClassReason]})` : ''}` : `${l.divisionLabel} ${l.subjectName}: ${chapterText(l)}, ${l.topic}. Method: ${l.method}`}</li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

interface Props {
  schoolId: string;
  planId: string;
  onClose: () => void;
  /** A dialog is open on top: Escape and the scrim close the dialog, not this panel. */
  locked: boolean;
  busy: BusyDecision | null;
  /** The answer of the last decision tried here (a newer version, already decided, not allowed), as one alert. */
  notice: { tone: 'warning' | 'danger'; text: string } | null;
  onApprove: (d: LessonPlanDetailDto) => void;
  onReturn: (d: LessonPlanDetailDto) => void;
  onReopen: (d: LessonPlanDetailDto) => void;
  /** The audit event is written; the page draws the sheet and opens the print dialog. */
  onPrint: (d: LessonPlanDetailDto) => void;
}

/** c12 detail: the last sent version beside the syllabus progress, its versions, and Approve, Return, Reopen, Print sheet and Download CSV by what the server allows. */
export function LessonPlanDrawer({ schoolId, planId, onClose, locked, busy, notice, onApprove, onReturn, onReopen, onPrint }: Props) {
  const toast = useToast();
  const { data, isLoading, isFetching, error, refetch } = useGetLessonPlanQuery({ schoolId, planId });
  const [exportPlan] = useExportLessonPlanMutation();
  const [action, setAction] = useState<'csv' | 'print' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const csv = async (d: LessonPlanDetailDto) => {
    setExportError(null);
    setAction('csv');
    try {
      const res = await exportPlan({ schoolId, planId: d.id, body: { format: 'csv', clientRequestId: id('lpe') } }).unwrap();
      if (res.csv !== null) downloadText(res.fileName, CSV_BOM + res.csv);
      toast(res.message);
    } catch (e) {
      setExportError(errorMessage(e));
    } finally {
      setAction(null);
    }
  };

  const print = async (d: LessonPlanDetailDto) => {
    setExportError(null);
    setAction('print');
    try {
      await exportPlan({ schoolId, planId: d.id, body: { format: 'print', clientRequestId: id('lpe') } }).unwrap();
    } catch (e) {
      // The sheet is still printed; the person is told it was not logged.
      setExportError(`${errorMessage(e)} The print was not logged.`);
    } finally {
      setAction(null);
    }
    onPrint(d);
  };

  const d = data;
  const deciding = d?.state === 'submitted';
  const anyBusy = busy !== null;
  const mine = d !== undefined && busy?.planId === d.id;
  const decideReason = d && !(d.can.approve && d.can.return) ? d.readOnlyReason : null;

  const footer = d && (
    <div className={styles.drawerFooter}>
      {deciding && decideReason && <p className={styles.small}>{decideReason}</p>}
      {d.state === 'approved' && !d.can.reopen && d.readOnlyReason && <p className={styles.small}>{d.readOnlyReason}</p>}
      {!d.can.export && <p className={styles.small}>{d.readOnlyReason ?? 'Your role cannot print or download this plan.'}</p>}
      <div className={styles.actionRow}>
        {deciding && (
          <>
            <Button iconLeft={<Check size={16} aria-hidden="true" />} loading={mine && busy?.decision === 'approve'} disabled={!d.can.approve || anyBusy} onClick={() => onApprove(d)}>
              Approve
            </Button>
            <Button variant="dangerSoft" iconLeft={<Undo2 size={16} aria-hidden="true" />} disabled={!d.can.return || anyBusy} onClick={() => onReturn(d)}>
              Return
            </Button>
          </>
        )}
        {d.state === 'approved' && (
          <Button variant="secondary" iconLeft={<RotateCw size={16} aria-hidden="true" />} disabled={!d.can.reopen || anyBusy} onClick={() => onReopen(d)}>
            Reopen
          </Button>
        )}
        <Button variant="secondary" iconLeft={<Printer size={16} aria-hidden="true" />} loading={action === 'print'} disabled={!d.can.export || action !== null} onClick={() => void print(d)}>
          Print sheet
        </Button>
        <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={action === 'csv'} disabled={!d.can.export || action !== null} onClick={() => void csv(d)}>
          Download CSV
        </Button>
      </div>
    </div>
  );

  return (
    <Drawer open onClose={onClose} locked={locked} size="lg" title={d ? `Lesson plan: ${d.teacher.name}` : 'Lesson plan'} subtitle={d ? `Week of ${d.weekLabel.replace(/^Week of /, '')}, ${d.number}` : undefined} footer={footer}>
      {isLoading ? (
        <Skeleton lines={8} />
      ) : !d ? (
        <Alert
          tone="danger"
          title="We could not load this plan"
          action={
            <Button size="sm" variant="secondary" onClick={() => void refetch()}>
              Try again
            </Button>
          }
        >
          {errorMessage(error)}
        </Alert>
      ) : (
        <div className={styles.stack} aria-busy={isFetching || undefined}>
          {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
          {exportError && <Alert tone="danger">{exportError}</Alert>}
          <dl className={styles.facts}>
            <div className={styles.fact}>
              <dt>Status</dt>
              <dd>
                <span className={styles.chips}>
                  <StateChip state={d.state} />
                  {d.plan.late && <Badge tone="warning">Late</Badge>}
                </span>
              </dd>
            </div>
            <div className={styles.fact}>
              <dt>Version</dt>
              <dd>{d.plan.version !== null ? `Version ${d.plan.version}` : '-'}</dd>
            </div>
            <div className={styles.fact}>
              <dt>Sent</dt>
              <dd>{d.plan.submittedAt !== null ? shortStamp(d.plan.submittedAt) : '-'}</dd>
            </div>
            <div className={styles.fact}>
              <dt>{d.due.passed ? 'Was due' : 'Due'}</dt>
              <dd>{d.due.text.replace(/^(Was due|Due) /, '')}</dd>
            </div>
            {d.plan.reviewedBy && d.plan.reviewedAt !== null && (
              <div className={styles.fact}>
                <dt>Decided by</dt>
                <dd>{`${d.plan.reviewedBy}${d.plan.reviewerRole ? ` (${d.plan.reviewerRole})` : ''}, ${shortStamp(d.plan.reviewedAt)}`}</dd>
              </div>
            )}
          </dl>
          {d.state === 'returned' && d.plan.remark && <Alert tone="warning" title="Returned with this remark">{d.plan.remark}</Alert>}
          {d.state === 'approved' && d.plan.remark && <Alert tone="info" title="Remark with the approval">{d.plan.remark}</Alert>}
          <h3 className={styles.sectionTitle}>Blocks</h3>
          <ul className={styles.blockList} aria-label="Blocks of the plan">
            {d.lines.map((l) => (
              <Block key={l.key} line={l} />
            ))}
          </ul>
          {d.history.length > 0 && (
            <>
              <h3 className={styles.sectionTitle}>Versions</h3>
              <ul className={styles.history} aria-label="Versions and decisions, newest first">
                {d.history.map((h) => (
                  <HistoryRow key={h.id} row={h} />
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </Drawer>
  );
}
