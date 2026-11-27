import { Download } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { RecheckFilter, RechecksDto, RecheckRowDto } from '@/api/dto/results';
import { useExportResultsReportMutation, useGetRechecksQuery } from '@/api/endpoints/results';
import { Alert, Button, ButtonLink, EmptyState, PageHeader, Select, Tabs, useToast } from '@/components/ui';
import { RECHECK_FILTERS, RESULTS_TEXTS } from '@/domain/results';
import { downloadText } from '@/features/staff/importFile';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { markSheetPath } from '../../marksUi';
import { examLabel } from '../../marks/marksGridUi';
import { newRequestId } from '../../examsUi';
import { RecheckReassignDialog, RecheckReplyDialog } from '../parts/RecheckDialogs';
import { RecheckChip } from '../parts/ResultChips';
import { isRefused, ResultsQueryState } from '../parts/ResultsQueryState';
import { ResultsTabs } from '../parts/ResultsTabs';
import { shortDate, stamp } from '../resultsFormat';
import page from '../../marks/marks.module.css';
import styles from '../results.module.css';

const FILTER_LABEL: Record<RecheckFilter, string> = { open: 'Open', overdue: 'Overdue', answered: 'Answered', all: 'All' };
const isFilter = (v: string | null): v is RecheckFilter => (RECHECK_FILTERS as readonly string[]).includes(v ?? '');

/** The day of a `yyyy-mm-dd` as "14 Dec"; any other text comes back as it is. */
const dayText = (s: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? shortDate(s) : s);

/** Flow 15c-1, screen c7 (route `/schools/:schoolId/exams/results/rechecks`): the re-check requests a teacher answers, and the exam cell and Principal oversee. */
export function RechecksPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Re-check requests');
  const [params] = useSearchParams();
  const examId = params.get('exam') ?? undefined;
  const statusParam = params.get('status');
  const status = isFilter(statusParam) ? statusParam : undefined;
  const pageNo = Number(params.get('page')) || 1;
  const { data, isLoading, isFetching, error, refetch } = useGetRechecksQuery({ schoolId, examId, status, page: pageNo });
  const bare = !data || isRefused(error);

  return (
    <div className={page.page}>
      {bare && <PageHeader title="Re-check requests" subtitle="Parents ask for a check of the adding up and entry of a subject." />}
      {bare && <ResultsTabs schoolId={schoolId} current="rechecks" examId={examId} />}
      <ResultsQueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && <RechecksView schoolId={schoolId} data={data} busy={isFetching} />}
      </ResultsQueryState>
    </div>
  );
}

function RechecksView({ schoolId, data, busy }: { schoolId: string; data: RechecksDto; busy: boolean }) {
  const toast = useToast();
  const [, setParams] = useSearchParams();
  const [exportReport, { isLoading: exporting }] = useExportResultsReportMutation();
  const [replyRow, setReplyRow] = useState<RecheckRowDto | null>(null);
  const [reassignRow, setReassignRow] = useState<RecheckRowDto | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));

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

  const doExport = async () => {
    setNotice(null);
    try {
      const res = await exportReport({ schoolId, body: { kind: 'rechecks', ...(data.examId ? { examId: data.examId } : {}), format: 'csv', clientRequestId: newRequestId() } }).unwrap();
      if (res.csv !== null) downloadText(res.fileName, res.csv);
      toast(res.message || 'Re-checks exported.');
    } catch (e) {
      setNotice({ tone: 'danger', text: errorMessage(e) });
    }
  };

  const reasons = [...new Set(data.items.filter((r) => r.canReason && !(r.can.reply && r.can.reassign && r.can.requestChange)).map((r) => r.canReason as string))];

  return (
    <>
      <div className={cn(page.screenPart, busy && page.busy)} aria-busy={busy || undefined}>
        <PageHeader
          title="Re-check requests"
          subtitle="Parents ask for a check of the adding up and entry of a subject."
          actions={
            data.can.export ? (
              <div className={page.headActions}>
                <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting} onClick={() => void doExport()}>
                  Export (CSV)
                </Button>
              </div>
            ) : undefined
          }
        />
        <ResultsTabs schoolId={schoolId} current="rechecks" examId={data.examId} />
        {data.readOnlyReason && <Alert tone={data.readOnlyReason === RESULTS_TEXTS.yearClosed ? 'warning' : 'info'}>{data.readOnlyReason}</Alert>}
        {data.recheckOff && <Alert tone="info">Re-check is switched off in What parents see. Requests already open can still be answered.</Alert>}
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

        <p className={page.small}>{`${RESULTS_TEXTS.recheckWhat} Replies are due in ${data.replyDays} working ${data.replyDays === 1 ? 'day' : 'days'}.`}</p>

        <div className={styles.pickGrid}>
          <Select
            label="Exam"
            value={data.examId ?? ''}
            onChange={(e) => setParam({ exam: e.target.value || null, page: null })}
            options={[{ value: '', label: 'Every exam' }, ...data.exams.map((x) => ({ value: x.id, label: examLabel(x) }))]}
          />
        </div>

        <div className={styles.tabsWrap}>
          <Tabs
            label="Re-check status"
            value={data.filter}
            onChange={(id) => setParam({ status: id, page: null })}
            items={RECHECK_FILTERS.map((f) => ({ id: f, label: FILTER_LABEL[f], count: data.counts[f] }))}
          />
        </div>

        {reasons.length > 0 && (
          <ul className={styles.reasonList} aria-label="Why some buttons are off">
            {reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        )}

        {data.items.length === 0 ? (
          <EmptyState title="No re-check requests.">{data.filter === 'all' ? 'A request appears here when a parent asks for a re-check.' : `No ${FILTER_LABEL[data.filter].toLowerCase()} requests.`}</EmptyState>
        ) : (
          <>
            <div className={styles.rcTableWrap}>
              <table className={styles.rcTable}>
                <caption className="sr-only">Re-check requests</caption>
                <thead>
                  <tr>
                    <th scope="col">Request</th>
                    <th scope="col">Student</th>
                    <th scope="col">Subject</th>
                    <th scope="col">Parent&apos;s reason</th>
                    <th scope="col">Dates</th>
                    <th scope="col">Teacher</th>
                    <th scope="col">Reply</th>
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((r) => (
                    <tr key={r.id} className={cn(r.overdue && r.status === 'open' && styles.rcOverdue)}>
                      <th scope="row">
                        <span className={styles.rcCell}>
                          <strong>{r.no}</strong>
                          <RecheckChip status={r.status} overdue={r.overdue} />
                        </span>
                      </th>
                      <td>
                        <span className={styles.rcCell}>
                          <strong>{r.studentName}</strong>
                          <span className={page.small}>{`${r.divisionLabel}${r.roll !== null ? `, roll ${r.roll}` : ''}`}</span>
                        </span>
                      </td>
                      <td>
                        <span className={styles.rcCell}>
                          <strong>{r.subjectName}</strong>
                          <span className={page.small}>{r.examName}</span>
                        </span>
                      </td>
                      <td>
                        <span className={styles.rcCell}>
                          <p className={styles.rcReason}>{r.reason}</p>
                          <span className={page.small}>{`Asked by ${r.raisedByName}`}</span>
                        </span>
                      </td>
                      <td>
                        <DatesText r={r} />
                      </td>
                      <td>{r.assignedTo ? r.assignedTo.name : <span className={page.small}>Not assigned</span>}</td>
                      <td>
                        <ReplyText r={r} />
                      </td>
                      <td>
                        <RowActions schoolId={schoolId} r={r} canReassign={data.can.reassign} onReply={setReplyRow} onReassign={setReassignRow} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className={styles.rcCards} aria-label="Re-check requests">
              {data.items.map((r) => (
                <li key={r.id} className={cn(styles.rcCard, r.overdue && r.status === 'open' && styles.rcCardOverdue)}>
                  <div className={styles.rcHead}>
                    <span className={styles.rcCell}>
                      <strong>{`${r.no}, ${r.studentName}`}</strong>
                      <span className={page.small}>{`${r.divisionLabel}, ${r.subjectName}, ${r.examName}`}</span>
                    </span>
                    <RecheckChip status={r.status} overdue={r.overdue} />
                  </div>
                  <p className={styles.rcReason}>{r.reason}</p>
                  <DatesText r={r} />
                  <span className={page.small}>{r.assignedTo ? `With ${r.assignedTo.name}` : 'Not assigned'}</span>
                  <ReplyText r={r} />
                  <RowActions schoolId={schoolId} r={r} canReassign={data.can.reassign} onReply={setReplyRow} onReassign={setReassignRow} />
                </li>
              ))}
            </ul>
            {data.total > data.pageSize && (
              <nav className={styles.pager} aria-label="Pages of re-check requests">
                <span className={page.small}>{`Page ${data.page} of ${pages}, ${data.total} requests`}</span>
                <div className={page.buttons}>
                  <Button variant="secondary" disabled={data.page <= 1} onClick={() => setParam({ page: String(data.page - 1) })}>
                    Previous
                  </Button>
                  <Button variant="secondary" disabled={data.page >= pages} onClick={() => setParam({ page: String(data.page + 1) })}>
                    Next
                  </Button>
                </div>
              </nav>
            )}
          </>
        )}
      </div>

      {replyRow && (
        <RecheckReplyDialog
          schoolId={schoolId}
          row={replyRow}
          onClose={() => setReplyRow(null)}
          onDone={(message) => {
            setReplyRow(null);
            setNotice({ tone: 'success', text: message });
          }}
        />
      )}
      {reassignRow && (
        <RecheckReassignDialog
          schoolId={schoolId}
          row={reassignRow}
          teachers={data.teacherChoices}
          onClose={() => setReassignRow(null)}
          onDone={(message) => {
            setReassignRow(null);
            setNotice({ tone: 'success', text: message });
          }}
        />
      )}
    </>
  );
}

function DatesText({ r }: { r: RecheckRowDto }) {
  return (
    <span className={styles.rcCell}>
      <span>{`Raised ${stamp(r.raisedAt)}`}</span>
      {r.status === 'open' && <span className={r.overdue ? page.danger : page.small}>{r.overdue ? `Overdue since ${dayText(r.dueOn)}` : `Due ${dayText(r.dueOn)}`}</span>}
    </span>
  );
}

function ReplyText({ r }: { r: RecheckRowDto }) {
  if (r.status === 'open' || !r.reply) return <span className={page.small}>{r.status === 'open' ? 'Waiting for a reply' : '–'}</span>;
  return (
    <span className={styles.rcCell}>
      <p className={styles.rcReason}>{r.reply}</p>
      <span className={page.small}>{`${r.answeredBy ? `Answered by ${r.answeredBy.name}` : 'Answered'}${r.answeredAt !== null ? `, ${stamp(r.answeredAt)}` : ''}${r.onBehalf ? ' (on behalf)' : ''}`}</span>
    </span>
  );
}

function RowActions({ schoolId, r, canReassign, onReply, onReassign }: { schoolId: string; r: RecheckRowDto; canReassign: boolean; onReply: (r: RecheckRowDto) => void; onReassign: (r: RecheckRowDto) => void }) {
  const open = r.status === 'open';
  const hold = r.canReason ?? undefined;
  return (
    <div className={styles.rcActions}>
      {open && (
        <Button size="sm" aria-label={`Reply to ${r.no}`} disabled={!r.can.reply} title={r.can.reply ? undefined : hold} onClick={() => onReply(r)}>
          Reply
        </Button>
      )}
      {open && canReassign && (
        <Button size="sm" variant="secondary" aria-label={`Reassign ${r.no}`} disabled={!r.can.reassign} title={r.can.reassign ? undefined : hold} onClick={() => onReassign(r)}>
          Reassign
        </Button>
      )}
      {r.change ? (
        <Link className={page.link} to={`/school/approvals?type=marks&request=${r.change.requestId}`} aria-label={`Marks change ${r.change.no} for ${r.no}`}>
          {`Marks change ${r.change.no}: ${r.change.stateLabel}`}
        </Link>
      ) : (
        (open || r.can.requestChange) &&
        (r.can.requestChange && r.sheets.length > 0 ? (
          r.sheets.map((s) => (
            <ButtonLink
              key={s.sheetId}
              size="sm"
              variant="secondary"
              to={markSheetPath(schoolId, s.sheetId, `panel=change&student=${r.studentId}&recheck=${r.id}`)}
              aria-label={`Request a marks change for ${r.no}${r.sheets.length > 1 ? `, ${s.partLabel}` : ''}`}
            >
              {r.sheets.length > 1 ? `Request a marks change, ${s.partLabel}` : 'Request a marks change'}
            </ButtonLink>
          ))
        ) : (
          <Button size="sm" variant="secondary" aria-label={`Request a marks change for ${r.no}`} disabled title={hold}>
            Request a marks change
          </Button>
        ))
      )}
    </div>
  );
}
