import { CalendarClock, CalendarDays, CalendarOff, ChevronLeft, ChevronRight, ClipboardX, FilePenLine, HeartPulse, History, Layers, Printer, Undo2, Users } from 'lucide-react';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { EntryInput, RegisterDto, RegisterStudentDto } from '@/api/dto/attendance';
import { useGetRegisterQuery, useSaveRegisterMutation } from '@/api/endpoints/attendance';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, IconButton, PageHeader, TextField, useToast } from '@/components/ui';
import {
  countsOf,
  dateLabel,
  HOLIDAY_TEXT,
  monthOf,
  nextStatus,
  NO_MARK_TEXT,
  REMARK_MAX,
  STATUS_LABELS,
  submitLabel,
  type DayStatus,
  type EntryStatus,
} from '@/domain/attendance';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { StatusBadge } from '../attendanceUi';
import { periodsPath } from '../periodUi';
import { CorrectionDrawer } from '../parts/CorrectionDrawer';
import { DailySheet } from '../parts/DailySheet';
import { DecideLeaveDialog } from '../parts/DecideLeaveDialog';
import { HistoryDrawer } from '../parts/HistoryDrawer';
import lv from '../leave.module.css';
import ls from '../register.module.css';

type Filter = 'All' | 'Absent' | 'Late' | 'Half day';
const FILTERS: Filter[] = ['All', 'Absent', 'Late', 'Half day'];
const FILTER_STATUS: Record<Exclude<Filter, 'All'>, DayStatus> = { Absent: 'A', Late: 'L', 'Half day': 'H' };
const FILTER_EMPTY: Record<Exclude<Filter, 'All'>, string> = { Absent: 'Nobody is absent.', Late: 'Nobody is late.', 'Half day': 'Nobody has a half day.' };
const OPEN_CORRECTION = ['Pending', 'Info requested'];
/** Server errors after which the register on screen is out of date (the window or the freeze changed). */
const STALE_CODES = ['REGISTER_LOCKED', 'ATTENDANCE_FROZEN', 'YEAR_NOT_CURRENT', 'NO_SCHOOL_DAY', 'FUTURE_DATE', 'NOT_MARKER'];

interface RowEdit {
  status: DayStatus;
  remark: string;
  arrivedAt: string;
}

/** Which children are pre-filled as Leave: an approved or cancelled leave changes it, so local edits start again from the server. */
const leaveSignature = (students: RegisterStudentDto[]): string => students.filter((s) => s.status === 'LV').map((s) => s.studentId).join(',');

const toRows = (students: RegisterStudentDto[]): Record<string, RowEdit> =>
  Object.fromEntries(students.map((s) => [s.studentId, { status: s.status, remark: s.remark, arrivedAt: s.arrivedAt }]));

/** Flow 13b, screens B1 and B2: the register of one division on one day. The marker edits it; everyone else reads it. */
export function RegisterPage() {
  const { schoolId } = useSchoolArea();
  const { divisionId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') ?? undefined;
  useDocumentTitle('Attendance');
  const { currentData, isFetching, error, refetch } = useGetRegisterQuery({ schoolId, divisionId, ...(date ? { date } : {}) });

  if (!currentData) {
    return (
      <div className={ls.page}>
        <PageHeader title="Attendance" breadcrumb={[{ label: 'Attendance', to: `/schools/${schoolId}/attendance/mark` }, { label: 'Register' }]} />
        <QueryState loading={isFetching} error={error} retry={() => void refetch()} lines={8}>
          {null}
        </QueryState>
      </div>
    );
  }
  return (
    <RegisterView
      // Local edits start from the server register again whenever another register, version or state arrives.
      key={`${currentData.id}|${currentData.marked?.version ?? 0}|${currentData.state}|${leaveSignature(currentData.students)}`}
      schoolId={schoolId}
      register={currentData}
      fetching={isFetching}
      onDate={(d) => setParams({ date: d })}
      onReload={() => void refetch()}
    />
  );
}

interface ViewProps {
  schoolId: string;
  register: RegisterDto;
  fetching: boolean;
  onDate: (date: string) => void;
  onReload: () => void;
}

function RegisterView({ schoolId, register, fetching, onDate, onReload }: ViewProps) {
  const toast = useToast();
  const [save, { isLoading: saving }] = useSaveRegisterMutation();
  const [initial] = useState(() => toRows(register.students));
  const [rows, setRows] = useState(initial);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const [filter, setFilter] = useState<Filter>('All');
  const [panel, setPanel] = useState<'history' | 'correction' | null>(null);
  const [deciding, setDeciding] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ code: string | undefined; message: string } | null>(null);
  const [announce, setAnnounce] = useState('');
  const requestId = useRef<{ key: string; id: string } | null>(null);

  // A period-wise division is filled from its first period: the server refuses a save here (409 PERIOD_WISE), so nothing is editable.
  const periodWise = register.periodWise;
  const editable = register.can.mark && !periodWise;
  const students = register.students;
  const noStudents = students.length === 0;
  const notTaken = register.state === 'not_marked' && !editable;
  const hasRegister = !register.noSchool && !register.future && !noStudents && !notTaken;
  const corr = register.correction;
  const corrOpen = !!corr && OPEN_CORRECTION.includes(corr.status);

  /* ---------- who may ask for a correction ---------- */

  const isMarker = register.readOnlyReason !== NO_MARK_TEXT(register.label);
  const lockedWindow = register.window === 'locked' || register.window === 'frozen';
  const canAsk = isMarker && !register.noSchool && !register.future && (lockedWindow || notTaken);
  const myPeriods = (
    <ButtonLink to={periodsPath(schoolId, register.date)} variant="primary" iconLeft={<Layers size={16} aria-hidden="true" />}>
      My periods
    </ButtonLink>
  );
  const correctOff = register.can.correct ? null : (register.correctReason ?? register.freezeText ?? 'A correction cannot be requested for this register now.');

  /* ---------- edits ---------- */

  const byId = useMemo(() => new Map(students.map((s) => [s.studentId, s])), [students]);

  const cycle = useCallback(
    (id: string) => {
      const cur = rowsRef.current[id];
      const s = byId.get(id);
      if (!cur || !s || cur.status === 'LV') return;
      const status = nextStatus(cur.status);
      setRows((prev) => ({ ...prev, [id]: { status, remark: status === 'P' ? '' : cur.remark, arrivedAt: status === 'L' ? cur.arrivedAt : '' } }));
      setAnnounce(`${s.name}: ${STATUS_LABELS[status]}`);
      setSaveError(null);
    },
    [byId],
  );
  /** A child pre-filled as Leave who came to school: Present is saved and the leave stays on record. */
  const cameToSchool = useCallback(
    (id: string) => {
      const s = byId.get(id);
      if (!s || s.status !== 'LV') return;
      setRows((prev) => ({ ...prev, [id]: { status: 'P', remark: '', arrivedAt: '' } }));
      setAnnounce(`${s.name}: ${STATUS_LABELS.P}`);
      setSaveError(null);
    },
    [byId],
  );
  const backToLeave = useCallback(
    (id: string) => {
      const s = byId.get(id);
      if (!s || s.status !== 'LV') return;
      setRows((prev) => ({ ...prev, [id]: { status: 'LV', remark: '', arrivedAt: '' } }));
      setAnnounce(`${s.name}: ${STATUS_LABELS.LV}`);
      setSaveError(null);
    },
    [byId],
  );
  const patch = useCallback((id: string, p: Partial<RowEdit>) => setRows((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id], ...p } } : prev)), []);

  const markAllPresent = () => {
    setRows((prev) => Object.fromEntries(Object.entries(prev).map(([id, r]) => [id, r.status === 'LV' ? r : { status: 'P' as const, remark: '', arrivedAt: '' }])));
    setAnnounce('Everyone is marked present.');
    setSaveError(null);
  };

  const counts = useMemo(() => {
    if (!editable) return register.counts;
    const entries = Object.values(rows).flatMap((r) => (r.status === 'P' ? [] : [{ status: r.status as EntryStatus }]));
    return countsOf(students.length, entries);
  }, [editable, register.counts, rows, students.length]);

  const dirty = useMemo(
    () =>
      students.some((s) => {
        const a = rows[s.studentId];
        const b = initial[s.studentId];
        return !!a && !!b && (a.status !== b.status || a.remark.trim() !== b.remark.trim() || a.arrivedAt !== b.arrivedAt);
      }),
    [students, rows, initial],
  );
  const anyException = Object.values(rows).some((r) => r.status !== 'P' && r.status !== 'LV');

  /* ---------- save ---------- */

  const submit = async () => {
    setSaveError(null);
    const entries: EntryInput[] = [];
    for (const s of students) {
      const r = rows[s.studentId];
      if (!r) continue;
      const status = r.status;
      // A Leave row is not sent. One switched to Present is: the leave row goes and the leave stays on record.
      if (status === 'P' && s.status === 'LV') {
        entries.push({ studentId: s.studentId, status: 'P' });
        continue;
      }
      if (status !== 'A' && status !== 'L' && status !== 'H') continue;
      const remark = r.remark.trim();
      entries.push({ studentId: s.studentId, status, ...(remark ? { remark } : {}), ...(status === 'L' && r.arrivedAt ? { arrivedAt: r.arrivedAt } : {}) });
    }
    // The same request keeps its id (a retry changes nothing twice); a changed register gets a new one.
    const key = JSON.stringify(entries);
    if (requestId.current?.key !== key) requestId.current = { key, id: crypto.randomUUID() };
    try {
      const res = await save({ schoolId, divisionId: register.divisionId, body: { date: register.date, entries, clientRequestId: requestId.current.id } }).unwrap();
      requestId.current = null;
      toast(res.message);
    } catch (err) {
      const code = errorCode(err);
      setSaveError({ code, message: errorMessage(err) });
      if (code && STALE_CODES.includes(code)) onReload();
    }
  };

  /* ---------- pieces ---------- */

  const shownStudents = filter === 'All' ? students : students.filter((s) => rows[s.studentId]?.status === FILTER_STATUS[filter]);
  const m = register.marked;
  const sameDay = register.window === 'same_day';
  const frozen = register.window === 'frozen';
  const windowAlert =
    register.window === 'locked' || register.window === 'direct' || sameDay || frozen
      ? { tone: (sameDay || frozen ? 'warning' : 'info') as 'warning' | 'info', text: frozen ? (register.freezeText ?? register.windowText) : register.windowText }
      : null;
  const holidayText = register.noSchool ? (register.date === localToday() ? HOLIDAY_TEXT(register.noSchool) : `No school on ${dateLabel(register.date)}: ${register.noSchool}.`) : '';
  /** Leaving a date with edits that were not submitted asks first. */
  const goDate = (d: string) => {
    if (dirty && !window.confirm('You have changes that are not submitted. Leave this date without saving them?')) return;
    onDate(d);
  };
  const requestCorrection = (
    <Button variant="secondary" iconLeft={<FilePenLine size={16} aria-hidden="true" />} disabled={!!correctOff} title={correctOff ?? undefined} onClick={() => setPanel('correction')}>
      Request correction
    </Button>
  );

  return (
    <>
      <div className={cn(ls.page, 'no-print')} aria-busy={fetching || undefined}>
        <PageHeader
          title={`${register.label} · ${dateLabel(register.date)}`}
          subtitle={`${register.classLabel}${register.classTeacher ? ` · Class teacher: ${register.classTeacher}` : ''} · ${register.yearName}`}
          breadcrumb={[{ label: 'Attendance', to: `/schools/${schoolId}/attendance/mark` }, { label: register.label }]}
        />

        <div className={ls.toolbar}>
          <div className={ls.dateNav}>
            <IconButton label="Previous working day" variant="secondary" icon={<ChevronLeft size={20} />} disabled={!register.prev || fetching} onClick={() => register.prev && goDate(register.prev)} />
            <span className={ls.dateText}>{dateLabel(register.date)}</span>
            <IconButton label="Next working day" variant="secondary" icon={<ChevronRight size={20} />} disabled={!register.next || fetching} onClick={() => register.next && goDate(register.next)} />
          </div>
          <div className={ls.actions}>
            <ButtonLink
              to={`/schools/${schoolId}/attendance/register?divisionId=${register.divisionId}&month=${monthOf(register.date)}`}
              variant="ghost"
              iconLeft={<CalendarDays size={16} aria-hidden="true" />}
            >
              Monthly register
            </ButtonLink>
            {register.hasHistory && (
              <Button variant="secondary" iconLeft={<History size={16} aria-hidden="true" />} onClick={() => setPanel('history')}>
                History
              </Button>
            )}
            {canAsk && !notTaken && requestCorrection}
            {hasRegister && (
              <Button variant="secondary" iconLeft={<Printer size={16} aria-hidden="true" />} disabled={register.state === 'not_marked'} title={register.state === 'not_marked' ? 'Nothing is saved to print yet.' : undefined} onClick={() => window.print()}>
                Print daily sheet
              </Button>
            )}
          </div>
        </div>
        {canAsk && !notTaken && correctOff && <p className={ls.windowLine}>{correctOff}</p>}

        {hasRegister && windowAlert && windowAlert.text && <Alert tone={windowAlert.tone}>{windowAlert.text}</Alert>}
        {hasRegister && !windowAlert && register.windowText && <p className={ls.windowLine}>{register.windowText}</p>}
        {periodWise && !register.noSchool && !register.future && (
          <Alert tone="info" title="Period-wise attendance" action={myPeriods}>
            {register.readOnlyReason ?? `${register.label} takes attendance period by period. Open My periods and mark your period.`}
          </Alert>
        )}
        {!editable && !periodWise && hasRegister && register.readOnlyReason && register.readOnlyReason !== register.windowText && register.readOnlyReason !== register.freezeText && (
          <Alert tone="info">{register.readOnlyReason}</Alert>
        )}

        {m && hasRegister && (
          <div>
            <div className={ls.markedBy}>
              <span>{m.kind === 'office' ? `Marked by ${m.byName} for the office` : `Marked by ${m.byName} (${m.kindLabel}) at ${m.at}`}</span>
              <ul className={ls.chips} aria-label="Register flags">
                {m.late && (
                  <li>
                    <Badge tone="warning">Marked late</Badge>
                  </li>
                )}
                {m.changedAfterCutoff && (
                  <li>
                    <Badge tone="warning">Changed after cut-off</Badge>
                  </li>
                )}
                {m.corrected && (
                  <li>
                    <Badge tone="info">Corrected</Badge>
                  </li>
                )}
                {corrOpen && corr && (
                  <li>
                    <Badge tone="accent">{`Correction requested (${corr.requestNo})`}</Badge>
                  </li>
                )}
                {corr?.status === 'Rejected' && (
                  <li>
                    <Badge tone="danger">{`Correction rejected (${corr.requestNo})`}</Badge>
                  </li>
                )}
                <li>
                  <Badge tone="neutral">{`Version ${m.version}`}</Badge>
                </li>
              </ul>
            </div>
            {corr?.status === 'Rejected' && corr.note && <p className={ls.small}>{`Reason given: ${corr.note}`}</p>}
          </div>
        )}

        {register.noSchool && (
          <Card>
            <EmptyState icon={CalendarOff} title={holidayText}>
              No register is kept for a day without school.
            </EmptyState>
          </Card>
        )}
        {!register.noSchool && register.future && (
          <Card>
            <EmptyState icon={CalendarClock} title="This date has not come yet.">
              Attendance can be taken only up to today.
            </EmptyState>
          </Card>
        )}
        {!register.noSchool && !register.future && noStudents && (
          <Card>
            <EmptyState icon={Users} title="No students in this division yet.">
              Students appear here once they are placed in {register.label}.
            </EmptyState>
          </Card>
        )}
        {!register.noSchool && !register.future && !noStudents && notTaken && periodWise && (
          <Card>
            <EmptyState icon={Layers} title="Not filled yet." actions={canAsk ? requestCorrection : undefined}>
              The day is filled when the first period is saved.
            </EmptyState>
          </Card>
        )}
        {!register.noSchool && !register.future && !noStudents && notTaken && !periodWise && (
          <Card>
            <EmptyState icon={ClipboardX} title={`Attendance was not taken on ${dateLabel(register.date)}.`} actions={canAsk ? requestCorrection : undefined}>
              {canAsk ? (correctOff ?? 'Send a correction (Missed day) with a reason to the Principal to record this day.') : (register.readOnlyReason ?? register.windowText)}
            </EmptyState>
          </Card>
        )}

        {hasRegister && (
          <>
            {!register.rollsApplied && <Alert tone="info">Roll numbers are not applied yet.</Alert>}

            {register.leaves.length > 0 && (
              <Card title="Leave waiting for a decision">
                <ul className={lv.regCards}>
                  {register.leaves.map((l) => (
                    <li key={l.id} className={lv.regCard}>
                      <div className={lv.regCardText}>
                        <span className={lv.strong}>{l.studentName}</span>
                        <span className={lv.small}>{`${l.rangeText} · ${l.workingDays} working ${l.workingDays === 1 ? 'day' : 'days'} · ${l.reasonTypeLabel}`}</span>
                        <span className={lv.small}>{`${l.no} · ${l.stepLabel}`}</span>
                      </div>
                      {l.canDecide ? (
                        <Button size="sm" onClick={() => setDeciding(l.id)}>
                          Decide
                          <span className="sr-only">{` ${l.no}`}</span>
                        </Button>
                      ) : (
                        <ButtonLink size="sm" variant="secondary" to={`/schools/${schoolId}/attendance/leave?leave=${l.id}`}>
                          Open
                          <span className="sr-only">{` ${l.no}`}</span>
                        </ButtonLink>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <ul className={ls.counters} aria-label="Counts">
              <Counter label="Present" value={counts.present} />
              <Counter label="Absent" value={counts.absent} />
              <Counter label="Late" value={counts.late} />
              <Counter label="Half day" value={counts.half} />
              <Counter label="Leave" value={counts.leave} />
            </ul>

            {saveError && (
              <Alert
                tone="danger"
                title="The register was not saved"
                action={
                  saveError.code === 'REGISTER_LOCKED' ? (
                    <Button size="sm" variant="secondary" onClick={() => setPanel('correction')}>
                      Request correction
                    </Button>
                  ) : saveError.code ? undefined : (
                    <Button size="sm" variant="secondary" onClick={() => void submit()} disabled={saving}>
                      Try again
                    </Button>
                  )
                }
              >
                {saveError.message}
              </Alert>
            )}

            <Card padded={false}>
              <div className={ls.rollWrap}>
                <div className={ls.rollHead}>
                  <h2 className={ls.rollTitle}>{`Roll list (${students.length})`}</h2>
                  {editable ? (
                    <Button variant="secondary" size="sm" onClick={markAllPresent} disabled={saving || !anyException}>
                      Mark all present
                    </Button>
                  ) : (
                    <ul className={ls.chips} aria-label="Filter the roll list">
                      {FILTERS.map((f) => (
                        <li key={f}>
                          <button type="button" className={cn(ls.chip, filter === f && ls.chipOn)} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                            {f}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {shownStudents.length === 0 && filter !== 'All' ? (
                  <EmptyState title={FILTER_EMPTY[filter]}>
                    <Button variant="secondary" onClick={() => setFilter('All')}>
                      Show all
                    </Button>
                  </EmptyState>
                ) : (
                  <ul className={ls.list} aria-label={editable ? 'Students: press a status to change it' : 'Students'}>
                    {shownStudents.map((s) => {
                      const r = rows[s.studentId];
                      return r ? <Row key={s.studentId} s={s} edit={r} editable={editable} busy={saving} showRoll={register.rollsApplied} onCycle={cycle} onPatch={patch} onCame={cameToSchool} onBack={backToLeave} /> : null;
                    })}
                  </ul>
                )}
              </div>
            </Card>
            <span className="sr-only" role="status" aria-live="polite">
              {announce}
            </span>

            {editable && (
              <div className={ls.submitBar}>
                {register.state !== 'not_marked' && !dirty && <span className={ls.small}>No changes to save.</span>}
                <Button size="lg" loading={saving} disabled={register.state !== 'not_marked' && !dirty} onClick={() => void submit()}>
                  {submitLabel(counts)}
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      <DailySheet register={register} />
      {panel === 'history' && <HistoryDrawer schoolId={schoolId} divisionId={register.divisionId} date={register.date} label={register.label} onClose={() => setPanel(null)} />}
      {panel === 'correction' && <CorrectionDrawer schoolId={schoolId} register={register} onClose={() => setPanel(null)} />}
      {deciding && <DecideLeaveDialog schoolId={schoolId} leaveId={deciding} onClose={() => setDeciding(null)} />}
    </>
  );
}

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function Counter({ label, value }: { label: string; value: number }) {
  return (
    <li className={ls.counter}>
      <span className={ls.counterNumber}>{value}</span>
      <span className={ls.counterLabel}>{label}</span>
    </li>
  );
}

interface RowProps {
  s: RegisterStudentDto;
  edit: RowEdit;
  editable: boolean;
  /** Saving: the button stays but cannot be pressed. */
  busy: boolean;
  showRoll: boolean;
  onCycle: (id: string) => void;
  onPatch: (id: string, p: Partial<RowEdit>) => void;
  /** A Leave row: the child came to school. */
  onCame: (id: string) => void;
  /** Undo "Came to school". */
  onBack: (id: string) => void;
}

/** One student: roll, name, tags and a single status button that cycles Present, Absent, Late, Half day. */
const Row = memo(function Row({ s, edit, editable, busy, showRoll, onCycle, onPatch, onCame, onBack }: RowProps) {
  const status = edit.status;
  const isLeave = status === 'LV';
  const label = isLeave
    ? `${s.name}, Leave. Set from approved leave. Use Came to school to change it.`
    : `${s.name}, ${STATUS_LABELS[status]}. Press to change to ${STATUS_LABELS[nextStatus(status)]}.`;
  const explained = s.explained && status === 'A';
  const wasLeave = s.status === 'LV';
  const showTime = status === 'L';
  const showNote = status === 'A' || status === 'L' || status === 'H';
  return (
    <li className={ls.row}>
      <div className={cn(ls.rowMain, !showRoll && ls.noRoll)}>
        {showRoll && <span className={ls.roll}>{s.roll ?? '-'}</span>}
        <div className={ls.who}>
          <span className={ls.name}>{s.name}</span>
          {(s.medical || s.joined || explained) && (
            <span className={ls.tags}>
              {s.medical && (
                <Badge tone="warning">
                  <HeartPulse size={12} aria-hidden="true" /> Medical
                </Badge>
              )}
              {s.joined && <Badge tone="info">{s.joined}</Badge>}
              {explained && <Badge tone="info">Explained</Badge>}
            </span>
          )}
        </div>
        {editable ? (
          <button type="button" className={cn(ls.status, ls[`s${status}`])} aria-label={label} disabled={isLeave || busy} onClick={() => onCycle(s.studentId)}>
            <span className={ls.statusLetter} aria-hidden="true">
              {status}
            </span>
            {STATUS_LABELS[status]}
          </button>
        ) : (
          <StatusBadge status={status} />
        )}
      </div>
      {wasLeave && (isLeave || editable) && (
        <div className={lv.leaveLine}>
          <span className={ls.detail}>{isLeave ? `${s.leaveNo ? `Leave ${s.leaveNo}` : 'Approved leave'}${s.leaveReason ? ` · ${s.leaveReason}` : ''}` : 'The leave stays on record.'}</span>
          {editable && isLeave && (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => onCame(s.studentId)}>
              Came to school
              <span className="sr-only">{`, ${s.name}`}</span>
            </Button>
          )}
          {editable && !isLeave && (
            <Button size="sm" variant="ghost" iconLeft={<Undo2 size={14} aria-hidden="true" />} disabled={busy} onClick={() => onBack(s.studentId)}>
              Back to Leave
              <span className="sr-only">{`, ${s.name}`}</span>
            </Button>
          )}
        </div>
      )}
      {editable && !isLeave && showNote && (
        <div className={cn(ls.extras, !showTime && ls.single)}>
          {showTime && <TextField label="Came at" type="time" value={edit.arrivedAt} onChange={(e) => onPatch(s.studentId, { arrivedAt: e.target.value })} aria-label={`Came at, ${s.name}`} />}
          <TextField label="Note (optional)" value={edit.remark} maxLength={REMARK_MAX} onChange={(e) => onPatch(s.studentId, { remark: e.target.value })} aria-label={`Note (optional), ${s.name}`} />
        </div>
      )}
      {(!editable || isLeave) && (status === 'L' && edit.arrivedAt ? true : !!edit.remark) && (
        <p className={ls.detail}>
          {status === 'L' && edit.arrivedAt ? `Came at ${edit.arrivedAt}` : ''}
          {status === 'L' && edit.arrivedAt && edit.remark ? '. ' : ''}
          {edit.remark ? `Note: ${edit.remark}` : ''}
        </p>
      )}
    </li>
  );
});
