import { Download, Lock, SearchX } from 'lucide-react';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { HomeworkDetailDto, HomeworkHistoryDto, HomeworkStudentRowDto } from '@/api/dto/diary';
import { useExportSubmissionsMutation, useGetHomeworkQuery } from '@/api/endpoints/diary';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader, Select, useToast } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { downloadText } from '../../staff/importFile';
import styles from '../diary.module.css';
import { ReviewAllDialog, WithdrawHomeworkDialog } from '../parts/HomeworkDialogs';
import { HomeworkRoll } from '../parts/HomeworkRoll';
import { AttachmentList, DueChip, fullDate, HomeworkChips, istToday, seenText, whenText } from '../parts/HomeworkUi';
import { SubmissionDrawer } from '../parts/SubmissionDrawer';

type Dialog = 'withdraw' | 'reviewAll' | null;
type Show = '' | 'notSeen' | 'notSubmitted' | 'toReview' | 'redo';

const SHOW_OPTIONS = [
  { value: '', label: 'All students' },
  { value: 'notSeen', label: 'Not seen' },
  { value: 'notSubmitted', label: 'Not submitted' },
  { value: 'toReview', label: 'Waiting for review' },
  { value: 'redo', label: 'Redo asked' },
];

const matches = (r: HomeworkStudentRowDto, show: Show): boolean =>
  show === '' ||
  (show === 'notSeen' && !r.seen) ||
  (show === 'notSubmitted' && !r.submission) ||
  (show === 'toReview' && r.submission?.status === 'submitted') ||
  (show === 'redo' && r.submission?.status === 'redo');

/** Flow 14b-I, screen B3: one homework, who has seen it, who has sent work, and what the person may do next. The review drawer (B4) opens on it. */
export function HomeworkDetailPage() {
  const { schoolId } = useSchoolArea();
  const { homeworkId = '' } = useParams();
  const { data, isLoading, isFetching, error, refetch } = useGetHomeworkQuery({ schoolId, homeworkId });
  useDocumentTitle(data ? data.title : 'Homework');
  const back = `/schools/${schoolId}/diary/homework`;
  const status = isApiError(error) ? error.status : 0;
  const crumbs = [{ label: 'Homework', to: back }, { label: 'Homework detail' }];

  if (status === 404 && !data) {
    return (
      <div className={styles.page}>
        <PageHeader title="Homework" breadcrumb={crumbs} />
        <EmptyState
          icon={SearchX}
          title="This homework was not found."
          actions={
            <ButtonLink to={back} variant="secondary" size="sm">
              Back to homework
            </ButtonLink>
          }
        />
      </div>
    );
  }
  if (status === 403 && !data) {
    return (
      <div className={styles.page}>
        <PageHeader title="Homework" breadcrumb={crumbs} />
        <EmptyState icon={Lock} title="You cannot open this page.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && <Body schoolId={schoolId} data={data} refreshError={error ? errorMessage(error) : null} refresh={() => void refetch()} fetching={isFetching} />}
      </QueryState>
    </div>
  );
}

interface BodyProps {
  schoolId: string;
  data: HomeworkDetailDto;
  refreshError: string | null;
  refresh: () => void;
  fetching: boolean;
}

function Body({ schoolId, data, refreshError, refresh, fetching }: BodyProps) {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [show, setShow] = useState<Show>('');
  const [exportList, { isLoading: exporting }] = useExportSubmissionsMutation();
  const base = `/schools/${schoolId}/diary/homework`;
  const studentId = params.get('student');
  const online = data.online && data.type === 'homework';
  const withdrawn = data.status === 'withdrawn';
  const blocked = !data.can.edit && !data.can.withdraw && data.readOnlyReason !== null && (withdrawn || /closed/i.test(data.readOnlyReason));
  const rows = data.studentRows.filter((r) => matches(r, show));
  const count = (f: (r: HomeworkStudentRowDto) => boolean) => data.studentRows.filter(f).length;

  const openStudent = (id: string | null) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (id) next.set('student', id);
        else next.delete('student');
        return next;
      },
      { replace: true },
    );

  const download = async () => {
    try {
      const r = await exportList({ schoolId, homeworkId: data.id }).unwrap();
      downloadText(r.fileName, r.csv);
      toast('The list was downloaded.');
    } catch (e) {
      toast(errorMessage(e), 'danger');
    }
  };

  const seenCount = count((r) => r.seen);
  const total = data.studentRows.length;

  return (
    <>
      <PageHeader
        title={data.title}
        subtitle={`${data.divisionLabel} · ${data.subjectName} · Posted by ${data.postedBy.name}, ${whenText(data.postedAt)}`}
        breadcrumb={[{ label: 'Homework', to: base }, { label: data.title }]}
      />
      <div className={styles.meta}>
        <div className={styles.chipRow}>
          <HomeworkChips row={data} detail />
          <DueChip row={data} today={istToday()} />
        </div>
        <div className={`${styles.actionRow} no-print`}>
          {data.can.edit && <ButtonLink to={`${base}/${data.id}/edit`}>Edit</ButtonLink>}
          {data.can.reviewAll && data.reviewAllCount > 0 && (
            <Button variant="secondary" onClick={() => setDialog('reviewAll')}>
              {`Mark all as reviewed (${data.reviewAllCount})`}
            </Button>
          )}
          {online && data.can.review && (
            <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting} onClick={() => void download()}>
              Download submissions
            </Button>
          )}
          {data.can.withdraw && (
            <Button variant="dangerSoft" onClick={() => setDialog('withdraw')}>
              Withdraw
            </Button>
          )}
          {blocked && (
            <Button disabled title={data.readOnlyReason ?? undefined}>
              Edit
            </Button>
          )}
        </div>
        {data.readOnlyReason && <p className={styles.reasonLine}>{data.readOnlyReason}</p>}
      </div>

      {refreshError && (
        <Alert tone="danger" title="We could not refresh this" action={<Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>}>
          {refreshError}
        </Alert>
      )}
      {withdrawn && (
        <Alert tone="warning" title="Withdrawn">
          {`Withdrawn${data.withdrawnBy ? ` by ${data.withdrawnBy}` : ''}${data.withdrawnReason ? `: ${data.withdrawnReason}` : ''}.`}
        </Alert>
      )}

      <Card title="Details">
        <div className={styles.stack} aria-busy={fetching || undefined}>
          <p className={styles.small}>
            {data.type === 'classwork' ? `Taught on ${data.taughtOn ? fullDate(data.taughtOn) : ''}${data.slotLabel ? `, ${data.slotLabel}` : ''}` : data.dueDate ? `Due ${fullDate(data.dueDate)}` : ''}
          </p>
          {data.instructions ? <p className={styles.text}>{data.instructions}</p> : <p className={styles.small}>No instructions were written.</p>}
          {data.attachments.length > 0 && (
            <>
              <h3 className={styles.sectionTitle}>Attachments</h3>
              <AttachmentList files={data.attachments} />
              <p className={styles.small}>Files open in the real app.</p>
            </>
          )}
          <p className={styles.small}>{online ? `Parents send a photo or PDF. ${data.submitted}/${data.students} submitted` : (data.notebookNote ?? 'Done in the notebook; no online submission.')}</p>
        </div>
      </Card>

      <ul className={`${styles.tiles} ${online ? styles.tilesSix : styles.tilesFour}`} aria-label="Figures">
        <li className={styles.tile}>
          <span className={styles.tileLabel}>Seen by parents</span>
          <span className={styles.tileValue}>{data.seenPercent === null ? '-' : `${data.seenPercent}%`}</span>
          <span className={styles.small}>{data.seenPercent === null ? seenText(null) : `${seenCount} of ${total}`}</span>
        </li>
        {online && (
          <>
            <Tile label="Submitted" value={data.submitted} hint={`of ${data.students}`} />
            <Tile label="To review" value={data.toReview} />
            <Tile label="Reviewed" value={data.reviewed} />
            <Tile label="Redo asked" value={data.redo} />
            <Tile label="Late" value={data.late} />
          </>
        )}
      </ul>

      <Card title="Students">
        {total === 0 ? (
          <p className={styles.small}>Nobody could see this homework.</p>
        ) : (
          <div className={styles.stack}>
            <div className={styles.rollTools}>
              <Select label="Show" value={show} onChange={(e) => setShow(e.target.value as Show)} options={online ? SHOW_OPTIONS : SHOW_OPTIONS.slice(0, 2)} />
            </div>
            {rows.length === 0 ? <EmptyState icon={SearchX} title="No student matches." /> : <HomeworkRoll data={data} rows={rows} onOpen={openStudent} />}
          </div>
        )}
      </Card>

      <Card>
        <details className={styles.history}>
          <summary>{`History (${data.history.length})`}</summary>
          {data.history.length === 0 ? (
            <p className={styles.small}>Nothing has changed since it was posted.</p>
          ) : (
            <ol className={styles.timeline} aria-label="History">
              {data.history.map((h) => (
                <HistoryEvent key={`${h.at}-${h.kind}`} h={h} />
              ))}
            </ol>
          )}
        </details>
      </Card>

      {dialog === 'withdraw' && <WithdrawHomeworkDialog schoolId={schoolId} homework={data} onClose={() => setDialog(null)} />}
      {dialog === 'reviewAll' && <ReviewAllDialog schoolId={schoolId} homework={data} onClose={() => setDialog(null)} />}
      {studentId && <SubmissionDrawer schoolId={schoolId} homework={data} studentId={studentId} onStudent={openStudent} />}
    </>
  );
}

function Tile({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <li className={styles.tile}>
      <span className={styles.tileLabel}>{label}</span>
      <span className={styles.tileValue}>{value}</span>
      {hint && <span className={styles.small}>{hint}</span>}
    </li>
  );
}

function HistoryEvent({ h }: { h: HomeworkHistoryDto }) {
  return (
    <li className={styles.event}>
      <span>{h.kind === 'withdraw' ? `Withdrawn by ${h.by}, ${whenText(h.at)}${h.reason ? `: ${h.reason}` : ''}` : `Edited by ${h.by}, ${whenText(h.at)}`}</span>
      {h.kind === 'edit' && (
        <div className={styles.before}>
          <span className={styles.small}>Before the change</span>
          <strong>{h.before.title}</strong>
          {h.before.instructions && <span className={styles.text}>{h.before.instructions}</span>}
          {h.before.dueDate && <span className={styles.small}>{`Due ${fullDate(h.before.dueDate)}`}</span>}
          <AttachmentList files={h.before.attachments} label="Earlier attachments" />
        </div>
      )}
    </li>
  );
}
