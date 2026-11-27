import { Bell, Download, Printer } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { ResultTrackerRowDto, ResultsTrackerDto, TrackerState } from '@/api/dto/results';
import { useExportResultsReportMutation, useGetResultsTrackerQuery } from '@/api/endpoints/results';
import { useAppSelector } from '@/app/hooks';
import { Alert, Button, ButtonLink, EmptyState, PageHeader, Select, useToast } from '@/components/ui';
import { ACK_METHOD_LABELS, RESULTS_TEXTS, TRACKER_STATES, TRACKER_STATE_LABELS } from '@/domain/results';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { downloadText } from '@/features/staff/importFile';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { examLabel } from '../../marks/marksGridUi';
import { newRequestId } from '../../examsUi';
import { ResultInformedDialog, ResultRemindDialog } from '../parts/ResultTrackerDialogs';
import { TrackerChip } from '../parts/ResultChips';
import { isRefused, ResultsQueryState } from '../parts/ResultsQueryState';
import { ResultsTabs } from '../parts/ResultsTabs';
import { shortDate, stamp } from '../resultsFormat';
import { resultsRechecksPath, resultsRemarksPath, resultsTrackerPath } from '../resultsUi';
import page from '../../marks/marks.module.css';
import common from '../results.module.css';
import styles from '../resultsTracker.module.css';

type Filter = 'all' | 'not_acknowledged' | TrackerState;
const isFilter = (v: string | null): v is Filter => v === 'not_acknowledged' || (TRACKER_STATES as readonly string[]).includes(v ?? '');

/** The day of a `yyyy-mm-dd` as "14 Dec"; any other text comes back as it is. */
const dayText = (s: string | null): string => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? shortDate(s) : (s ?? ''));

/** Flow 15c-1, screen c6 (routes `/schools/:schoolId/exams/results/tracker` and `/tracker/:divisionId`): who has seen and acknowledged the result, Remind, Informed in person, Printed copy given, print. */
export function ResultsTrackerPage() {
  const { schoolId } = useSchoolArea();
  const { divisionId } = useParams();
  useDocumentTitle('Acknowledgement tracker');
  const workspace = useAppSelector(selectActiveWorkspace);
  const [params] = useSearchParams();
  const examId = params.get('exam') ?? undefined;
  const { data, isLoading, isFetching, error, refetch } = useGetResultsTrackerQuery({ schoolId, examId, divisionId });
  const bare = !data || isRefused(error);

  return (
    <div className={page.page}>
      {bare && <PageHeader title="Result tracker" subtitle="Who has seen and acknowledged the result." />}
      {bare && <ResultsTabs schoolId={schoolId} current="tracker" examId={examId} />}
      <ResultsQueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && <TrackerView schoolId={schoolId} data={data} busy={isFetching} schoolName={workspace?.school?.name ?? ''} />}
      </ResultsQueryState>
    </div>
  );
}

function matches(row: ResultTrackerRowDto, f: Filter): boolean {
  if (f === 'all') return true;
  if (f === 'not_acknowledged') return row.state !== 'acknowledged';
  return row.state === f;
}

function AckText({ row }: { row: ResultTrackerRowDto }) {
  if (row.acknowledgedByName) {
    return <span>{`${row.acknowledgedByName}${row.acknowledgedOn ? `, ${dayText(row.acknowledgedOn)}` : ''}${row.method ? ` (${ACK_METHOD_LABELS[row.method]})` : ''}`}</span>;
  }
  return <span className={page.small}>–</span>;
}

function TrackerView({ schoolId, data, busy, schoolName }: { schoolId: string; data: ResultsTrackerDto; busy: boolean; schoolName: string }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [exportReport, { isLoading: exporting }] = useExportResultsReportMutation();
  const [remindOpen, setRemindOpen] = useState(false);
  const [informedRow, setInformedRow] = useState<ResultTrackerRowDto | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const filterParam = params.get('filter');
  const filter: Filter = isFilter(filterParam) ? filterParam : 'all';
  const { exam, counts, reminder, can, publication } = data;
  const rows = data.rows.filter((r) => matches(r, filter));
  const notAck = counts.students - counts.acknowledged;

  const setFilter = (f: Filter) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (f === 'all') next.delete('filter');
        else next.set('filter', f);
        return next;
      },
      { replace: true },
    );
  const goTo = (changes: { exam?: string; division?: string }) => {
    const query = new URLSearchParams();
    const ex = changes.exam ?? exam?.id;
    if (ex) query.set('exam', ex);
    navigate(resultsTrackerPath(schoolId, changes.division ?? data.divisionId ?? undefined, query.toString()), { replace: true });
  };

  const doExport = async (format: 'csv' | 'print') => {
    if (!exam || !data.divisionId) return;
    setNotice(null);
    try {
      const res = await exportReport({ schoolId, body: { kind: 'tracker', examId: exam.id, divisionId: data.divisionId, format, clientRequestId: newRequestId() } }).unwrap();
      if (format === 'csv' && res.csv !== null) {
        downloadText(res.fileName, res.csv);
        toast(res.message || 'Tracker exported.');
      } else if (format === 'print') {
        window.print();
      }
    } catch (e) {
      setNotice({ tone: 'danger', text: errorMessage(e) });
    }
  };

  const remindReason = can.remind ? null : (can.remindReason ?? (reminder.startsOn ? `Reminders start on ${dayText(reminder.startsOn)}.` : RESULTS_TEXTS.remindNothing));
  const informedReason = can.informed ? null : (data.readOnlyReason ?? 'You cannot mark students as informed now.');
  const published = publication !== null && data.state === 'ok';

  const header = (
    <PageHeader
      title="Result tracker"
      subtitle={data.divisionLabel && exam ? `${data.divisionLabel}, ${exam.name}` : 'Who has seen and acknowledged the result.'}
      actions={
        published ? (
          <div className={page.headActions}>
            {can.export && (
              <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting} onClick={() => void doExport('csv')}>
                Export (CSV)
              </Button>
            )}
            <Button variant="secondary" iconLeft={<Printer size={16} aria-hidden="true" />} onClick={() => void doExport('print')}>
              Print
            </Button>
            <Button iconLeft={<Bell size={16} aria-hidden="true" />} disabled={!can.remind} title={remindReason ?? undefined} onClick={() => setRemindOpen(true)}>
              Remind
            </Button>
          </div>
        ) : undefined
      }
    />
  );

  return (
    <>
      <div className={cn(page.screenPart, busy && page.busy)} aria-busy={busy || undefined}>
        {header}
        <ResultsTabs schoolId={schoolId} current="tracker" examId={exam?.id} />
        {data.readOnlyReason && <Alert tone={data.readOnlyReason === RESULTS_TEXTS.yearClosed ? 'warning' : 'info'}>{data.readOnlyReason}</Alert>}
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

        {!exam || data.state === 'no_exam' ? (
          <EmptyState title={data.stateText ?? 'No exam has a result to track yet.'} />
        ) : (
          <>
            <div className={styles.pickGrid}>
              <Select label="Exam" value={exam.id} onChange={(e) => goTo({ exam: e.target.value })} options={data.exams.map((x) => ({ value: x.id, label: examLabel(x) }))} />
              <Select
                label="Division"
                value={data.divisionId ?? ''}
                onChange={(e) => goTo({ division: e.target.value })}
                options={data.divisions.map((d) => ({ value: d.id, label: d.label }))}
                disabled={data.divisions.length === 0}
                placeholder={data.divisions.length === 0 ? 'No division' : undefined}
              />
            </div>

            {data.divisions.length === 0 ? (
              <EmptyState
                title="You are not the class teacher of a division."
                actions={
                  <div className={page.buttons}>
                    <ButtonLink variant="secondary" to={resultsRemarksPath(schoolId, `exam=${exam.id}`)}>
                      Remarks
                    </ButtonLink>
                    <ButtonLink variant="secondary" to={resultsRechecksPath(schoolId, `exam=${exam.id}`)}>
                      Re-checks
                    </ButtonLink>
                  </div>
                }
              >
                The tracker is for the class teacher of a division. You can still write remarks and answer re-checks.
              </EmptyState>
            ) : !published ? (
              <EmptyState title={data.stateText ?? RESULTS_TEXTS.trackerEmpty}>
                {publication ? `${publication.statusLabel}. ${RESULTS_TEXTS.trackerNotPublished}` : RESULTS_TEXTS.trackerNotPublished}
              </EmptyState>
            ) : (
              <>
                {publication && <p className={page.small}>{publication.text}</p>}
                <ul className={common.counts6} aria-label="Students by state">
                  <FilterCard label="Not acknowledged" n={notAck} on={filter === 'not_acknowledged'} onClick={() => setFilter(filter === 'not_acknowledged' ? 'all' : 'not_acknowledged')} />
                  <FilterCard label={TRACKER_STATE_LABELS.not_opened} n={counts.notOpened} on={filter === 'not_opened'} onClick={() => setFilter(filter === 'not_opened' ? 'all' : 'not_opened')} />
                  <FilterCard label={TRACKER_STATE_LABELS.seen} n={counts.seen} on={filter === 'seen'} onClick={() => setFilter(filter === 'seen' ? 'all' : 'seen')} />
                  <FilterCard label={TRACKER_STATE_LABELS.acknowledged} n={counts.acknowledged} on={filter === 'acknowledged'} onClick={() => setFilter(filter === 'acknowledged' ? 'all' : 'acknowledged')} />
                  <FilterCard label={TRACKER_STATE_LABELS.informed} n={counts.informed} on={filter === 'informed'} onClick={() => setFilter(filter === 'informed' ? 'all' : 'informed')} />
                  <FilterCard label={TRACKER_STATE_LABELS.printed} n={counts.printed} on={filter === 'printed'} onClick={() => setFilter(filter === 'printed' ? 'all' : 'printed')} />
                </ul>

                <section className={common.strip} aria-label="Reminders">
                  <span className={page.small}>
                    {reminder.families > 0 ? `A reminder would reach ${reminder.families} ${reminder.families === 1 ? 'family' : 'families'}.` : RESULTS_TEXTS.remindNothing}
                  </span>
                  {reminder.lastOn && <span className={page.small}>{`Last reminder on ${dayText(reminder.lastOn)}.`}</span>}
                  {remindReason && <span className={page.small}>{remindReason}</span>}
                </section>
                {informedReason && !can.informed && <p className={page.small}>{informedReason}</p>}

                {counts.students > 0 && notAck === 0 && <p className={page.ok}>Everyone has acknowledged.</p>}
                {filter !== 'all' && (
                  <div className={styles.filterNote}>
                    <span className={page.small}>{`Showing ${rows.length} of ${counts.students} students.`}</span>
                    <Button size="sm" variant="ghost" onClick={() => setFilter('all')}>
                      Show everyone
                    </Button>
                  </div>
                )}
                {rows.length === 0 ? (
                  <EmptyState title={counts.students === 0 ? RESULTS_TEXTS.noStudents : 'No student matches.'} />
                ) : (
                  <Rows rows={rows} data={data} informedReason={informedReason} onInformed={setInformedRow} />
                )}
              </>
            )}
          </>
        )}
      </div>

      {published && exam && <TrackerPrint data={data} rows={rows} schoolName={schoolName} />}

      {remindOpen && publication && (
        <ResultRemindDialog
          schoolId={schoolId}
          data={data}
          publicationId={publication.id}
          onClose={() => setRemindOpen(false)}
          onDone={(message) => {
            setRemindOpen(false);
            setNotice({ tone: 'success', text: message });
          }}
        />
      )}
      {informedRow && publication && (
        <ResultInformedDialog
          schoolId={schoolId}
          publicationId={publication.id}
          publishedAt={publication.publishedAt}
          row={informedRow}
          onClose={() => setInformedRow(null)}
          onDone={(message) => {
            setInformedRow(null);
            setNotice({ tone: 'success', text: message });
          }}
        />
      )}
    </>
  );
}

function FilterCard({ label, n, on, onClick }: { label: string; n: number; on: boolean; onClick: () => void }) {
  return (
    <li>
      <button type="button" className={cn(common.count, on && common.countOn)} aria-pressed={on} aria-label={`${label}, ${n}`} onClick={onClick}>
        <span className={common.countNumber}>{n}</span>
        <span className={common.countLabel}>{label}</span>
      </button>
    </li>
  );
}

function InformedText({ row }: { row: ResultTrackerRowDto }) {
  if (!row.informedOn) return <span className={page.small}>–</span>;
  return <span>{`${dayText(row.informedOn)}${row.informedByName ? ` by ${row.informedByName}` : ''}`}</span>;
}

function Rows({ rows, data, informedReason, onInformed }: { rows: ResultTrackerRowDto[]; data: ResultsTrackerDto; informedReason: string | null; onInformed: (r: ResultTrackerRowDto) => void }) {
  const markButton = (r: ResultTrackerRowDto) => (
    <Button size="sm" variant="secondary" aria-label={`Mark ${r.name} informed`} disabled={!r.can.informed} title={r.can.informed ? undefined : (informedReason ?? undefined)} onClick={() => onInformed(r)}>
      Mark informed
    </Button>
  );
  return (
    <>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <caption className="sr-only">{`Result tracker of ${data.divisionLabel ?? 'the division'}`}</caption>
          <thead>
            <tr>
              <th scope="col">Roll</th>
              <th scope="col">Student</th>
              <th scope="col">State</th>
              <th scope="col">First seen</th>
              <th scope="col">Acknowledged by</th>
              <th scope="col">Informed</th>
              <th scope="col">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.studentId}>
                <td className={styles.roll}>{r.roll ?? '–'}</td>
                <th scope="row">
                  <span className={styles.cell}>
                    <strong>{r.name}</strong>
                    {r.note && <span className={page.small}>{r.note}</span>}
                    {r.noReceiver && <span className={page.small}>No guardian can receive this result.</span>}
                  </span>
                </th>
                <td>
                  <TrackerChip state={r.state} label={r.stateLabel} />
                </td>
                <td>{r.firstSeenOn ? dayText(r.firstSeenOn) : <span className={page.small}>–</span>}</td>
                <td>
                  <AckText row={r} />
                </td>
                <td>
                  <InformedText row={r} />
                </td>
                <td>{markButton(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className={styles.cards} aria-label="Result tracker by student">
        {rows.map((r) => (
          <li key={r.studentId} className={styles.card}>
            <div className={styles.cardHead}>
              <strong>{`${r.roll !== null ? `${r.roll}. ` : ''}${r.name}`}</strong>
              <TrackerChip state={r.state} label={r.stateLabel} />
            </div>
            <div className={styles.facts}>
              {r.firstSeenOn && <p>{`First seen ${dayText(r.firstSeenOn)}`}</p>}
              {r.acknowledgedByName && (
                <p>
                  <AckText row={r} />
                </p>
              )}
              {r.informedOn && (
                <p>
                  <InformedText row={r} />
                </p>
              )}
              {r.note && <p>{r.note}</p>}
              {r.noReceiver && <p>No guardian can receive this result.</p>}
            </div>
            {markButton(r)}
          </li>
        ))}
      </ul>
    </>
  );
}

/** The A4 list for the parent-teacher meeting: hidden on screen, the only thing printed. */
function TrackerPrint({ data, rows, schoolName }: { data: ResultsTrackerDto; rows: ResultTrackerRowDto[]; schoolName: string }) {
  return (
    <section className={page.printOnly} aria-hidden="true">
      <header className={styles.printHead}>
        <span>{schoolName}</span>
        <h1 className={styles.printTitle}>{`${data.divisionLabel ?? ''} result tracker${data.exam ? `: ${data.exam.name}, ${data.exam.termName}` : ''}`}</h1>
        <span>{`Printed ${stamp(Date.now())}.`}</span>
      </header>
      <table className={styles.printTable}>
        <thead>
          <tr>
            <th scope="col">Roll</th>
            <th scope="col">Student</th>
            <th scope="col">State</th>
            <th scope="col">Acknowledged by</th>
            <th scope="col">Informed</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.studentId}>
              <td>{r.roll ?? ''}</td>
              <td>{r.note ? `${r.name} (${r.note})` : r.name}</td>
              <td>{r.stateLabel}</td>
              <td>{r.acknowledgedByName ? `${r.acknowledgedByName}${r.acknowledgedOn ? `, ${dayText(r.acknowledgedOn)}` : ''}` : ''}</td>
              <td>{r.informedOn ? `${dayText(r.informedOn)}${r.informedByName ? ` by ${r.informedByName}` : ''}` : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
