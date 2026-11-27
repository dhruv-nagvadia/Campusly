import {
  CalendarClock,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  HeartPulse,
  Lock,
  Undo2,
  Users,
} from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import type {
  PeriodEntryInput,
  PeriodRegisterDto,
  PeriodStudentDto,
} from '@/api/dto/attendancePeriod';
import {
  useGetPeriodRegisterQuery,
  useSavePeriodRegisterMutation,
} from '@/api/endpoints/attendancePeriod';
import { QueryState } from '@/components/layout/QueryState';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  TextField,
  useToast,
} from '@/components/ui';
import { dateLabel } from '@/domain/attendance';
import {
  nextPeriodStatus,
  PERIOD_STATUS_LABELS,
  type PeriodDayStatus,
} from '@/domain/attendancePeriod';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { StatusBadge } from '../attendanceUi';
import { periodPath, periodsPath } from '../periodUi';
import lv from '../leave.module.css';
import pr from '../periodRegister.module.css';
import ls from '../register.module.css';

/** Server errors after which the register on screen is out of date (the day passed, the cover changed, the freeze changed). */
const STALE_CODES = [
  'PERIOD_LOCKED',
  'NOT_MARKER',
  'NOT_COVERING',
  'NO_SCHOOL_DAY',
  'FUTURE_DATE',
  'ATTENDANCE_FROZEN',
  'YEAR_NOT_CURRENT',
];
const LEAVE_GUARD =
  'You have changes that are not submitted. Leave this period without saving them?';

interface RowEdit {
  status: PeriodDayStatus;
  arrivedAt: string;
}

/** Which children are pre-filled as Leave: an approved or cancelled leave changes it, so local edits start again from the server. */
const leaveSignature = (students: PeriodStudentDto[]): string =>
  students
    .filter((s) => s.status === 'LV')
    .map((s) => s.studentId)
    .join(',');

const toRows = (students: PeriodStudentDto[]): Record<string, RowEdit> =>
  Object.fromEntries(
    students.map((s) => [s.studentId, { status: s.status, arrivedAt: s.arrivedAt }]),
  );

/** Late counts as present (a late child is in the room), so present = total - absent - leave, like the daily register. */
const presentOf = (total: number, absent: number, leave: number): number =>
  Math.max(0, total - absent - leave);

/** Flow 13f, screen F3: the register of one period. The marker edits it; everyone else reads it. */
export function PeriodRegisterPage() {
  const { schoolId } = useSchoolArea();
  const { divisionId = '', slot = '' } = useParams();
  const [params] = useSearchParams();
  const date = params.get('date') ?? undefined;
  useDocumentTitle('Period attendance');
  const { currentData, isFetching, error, refetch } = useGetPeriodRegisterQuery({
    schoolId,
    divisionId,
    slot,
    ...(date ? { date } : {}),
  });

  if (!currentData) {
    return (
      <div className={ls.page}>
        <PageHeader
          title="Period register"
          breadcrumb={[
            { label: 'My periods', to: periodsPath(schoolId, date) },
            { label: slot || 'Period' },
          ]}
        />
        <QueryState loading={isFetching} error={error} retry={() => void refetch()} lines={8}>
          {null}
        </QueryState>
      </div>
    );
  }
  return (
    <PeriodView
      // Local edits start from the server register again whenever another period, version or leave arrives.
      key={`${currentData.id}|${currentData.marked?.version ?? 0}|${currentData.can.mark}|${leaveSignature(currentData.students)}`}
      schoolId={schoolId}
      register={currentData}
      fetching={isFetching}
      onReload={() => void refetch()}
    />
  );
}

interface ViewProps {
  schoolId: string;
  register: PeriodRegisterDto;
  fetching: boolean;
  onReload: () => void;
}

function PeriodView({ schoolId, register, fetching, onReload }: ViewProps) {
  const toast = useToast();
  const navigate = useNavigate();
  const [save, { isLoading: saving }] = useSavePeriodRegisterMutation();
  const [initial] = useState(() => toRows(register.students));
  const [rows, setRows] = useState(initial);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const [saveError, setSaveError] = useState<{ code: string | undefined; message: string } | null>(
    null,
  );
  const [announce, setAnnounce] = useState('');
  const requestId = useRef<{ key: string; id: string } | null>(null);

  const students = register.students;
  const noStudents = students.length === 0;
  const editable = register.can.mark;
  const denied = !register.can.read && !editable;
  const hasRegister = !denied && !register.noSchool && !register.future && !noStudents;
  const m = register.marked;
  const periodName = `${register.label} ${register.slot}`;

  const byId = useMemo(() => new Map(students.map((s) => [s.studentId, s])), [students]);

  /* ---------- edits ---------- */

  const cycle = useCallback(
    (id: string) => {
      const cur = rowsRef.current[id];
      const s = byId.get(id);
      if (!cur || !s) return;
      const status = nextPeriodStatus(cur.status);
      setRows((prev) => ({
        ...prev,
        [id]: { status, arrivedAt: status === 'L' ? cur.arrivedAt : '' },
      }));
      setAnnounce(`${s.name}: ${PERIOD_STATUS_LABELS[status]}`);
      setSaveError(null);
    },
    [byId],
  );
  /** A child pre-filled as Leave who was switched to Present or another status: back to the leave. */
  const backToLeave = useCallback(
    (id: string) => {
      const s = byId.get(id);
      if (!s || s.status !== 'LV') return;
      setRows((prev) => ({ ...prev, [id]: { status: 'LV', arrivedAt: '' } }));
      setAnnounce(`${s.name}: ${PERIOD_STATUS_LABELS.LV}`);
      setSaveError(null);
    },
    [byId],
  );
  const setArrived = useCallback(
    (id: string, arrivedAt: string) =>
      setRows((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id], arrivedAt } } : prev)),
    [],
  );

  const markAllPresent = () => {
    setRows((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([id, r]) => [
          id,
          r.status === 'LV' ? r : { status: 'P' as const, arrivedAt: '' },
        ]),
      ),
    );
    setAnnounce('Everyone is marked present.');
    setSaveError(null);
  };

  const counts = useMemo(() => {
    if (!editable) {
      const c = register.counts;
      return {
        present: presentOf(c.total, c.absent, c.leave),
        absent: c.absent,
        late: c.late,
        leave: c.leave,
      };
    }
    let absent = 0;
    let late = 0;
    let leave = 0;
    for (const r of Object.values(rows)) {
      if (r.status === 'A') absent++;
      else if (r.status === 'L') late++;
      else if (r.status === 'LV') leave++;
    }
    return { present: presentOf(students.length, absent, leave), absent, late, leave };
  }, [editable, register.counts, rows, students.length]);

  const dirty = useMemo(
    () =>
      students.some((s) => {
        const a = rows[s.studentId];
        const b = initial[s.studentId];
        return !!a && !!b && (a.status !== b.status || a.arrivedAt !== b.arrivedAt);
      }),
    [students, rows, initial],
  );
  const anyException = Object.values(rows).some((r) => r.status !== 'P' && r.status !== 'LV');

  // Closing or reloading the tab with edits that were not submitted asks first.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  /** Leaving this period with edits that were not submitted asks first. */
  const go = (to: string) => {
    if (dirty && !window.confirm(LEAVE_GUARD)) return;
    navigate(to);
  };

  /* ---------- save ---------- */

  const submit = async () => {
    setSaveError(null);
    const entries: PeriodEntryInput[] = [];
    for (const s of students) {
      const r = rows[s.studentId];
      if (!r) continue;
      // A Leave row is not sent. One switched to Present is: the leave row goes and the leave stays on record.
      if (r.status === 'P' && s.status === 'LV')
        entries.push({ studentId: s.studentId, status: 'P' });
      else if (r.status === 'A') entries.push({ studentId: s.studentId, status: 'A' });
      else if (r.status === 'L')
        entries.push({
          studentId: s.studentId,
          status: 'L',
          ...(r.arrivedAt ? { arrivedAt: r.arrivedAt } : {}),
        });
    }
    // The same request keeps its id (a retry changes nothing twice); a changed register gets a new one.
    const key = JSON.stringify(entries);
    if (requestId.current?.key !== key) requestId.current = { key, id: crypto.randomUUID() };
    try {
      const res = await save({
        schoolId,
        divisionId: register.divisionId,
        slot: register.slot,
        body: { date: register.date, entries, clientRequestId: requestId.current.id },
      }).unwrap();
      requestId.current = null;
      toast(res.message);
    } catch (err) {
      const code = errorCode(err);
      setSaveError({ code, message: errorMessage(err) });
      if (code && STALE_CODES.includes(code)) onReload();
    }
  };

  const prevTo = register.prevSlot
    ? periodPath(schoolId, register.divisionId, register.prevSlot, register.date)
    : null;
  const nextTo = register.nextSlot
    ? periodPath(schoolId, register.divisionId, register.nextSlot, register.date)
    : null;

  return (
    <div className={ls.page} aria-busy={fetching || undefined}>
      <PageHeader
        title={periodName}
        subtitle={`${register.subjectName} · ${register.start} to ${register.end} · ${dateLabel(register.date)} · ${register.yearName}`}
        breadcrumb={[
          { label: 'Attendance', to: `/schools/${schoolId}/attendance/mark` },
          { label: 'My periods', to: periodsPath(schoolId, register.date) },
          { label: periodName },
        ]}
      />

      <ul className={pr.facts} aria-label="Period">
        <li>
          <strong>Class:</strong> {register.classLabel}
        </li>
        <li>
          <strong>Teacher:</strong> {register.teacherName ?? 'No teacher in the timetable'}
        </li>
        {register.coveredBy && (
          <li>
            <strong>Covered by:</strong> {register.coveredBy}
          </li>
        )}
      </ul>

      <div className={pr.stepper}>
        <Button
          variant="secondary"
          iconLeft={<ChevronLeft size={16} aria-hidden="true" />}
          disabled={!prevTo || fetching || saving}
          onClick={() => prevTo && go(prevTo)}
        >
          Previous period
          {register.prevSlot && <span className="sr-only">{`, ${register.prevSlot}`}</span>}
        </Button>
        <Button
          variant="secondary"
          iconRight={<ChevronRight size={16} aria-hidden="true" />}
          disabled={!nextTo || fetching || saving}
          onClick={() => nextTo && go(nextTo)}
        >
          Next period
          {register.nextSlot && <span className="sr-only">{`, ${register.nextSlot}`}</span>}
        </Button>
        <Button variant="ghost" onClick={() => go(periodsPath(schoolId, register.date))}>
          Back to My periods
        </Button>
      </div>

      {hasRegister && register.firstNote && <Alert tone="info">{register.firstNote}</Alert>}
      {hasRegister && !editable && register.readOnlyReason && (
        <Alert tone="info">{register.readOnlyReason}</Alert>
      )}
      {hasRegister && m && (
        <div className={ls.markedBy}>
          <span>{`Marked by ${m.byName} (${m.kindLabel}) at ${m.at}`}</span>
          <Badge tone="neutral">{`Version ${m.version}`}</Badge>
        </div>
      )}

      {denied && (
        <Card>
          <EmptyState icon={Lock} tone="warning" title="You cannot open this period.">
            {register.readOnlyReason ??
              `Only the teacher of ${periodName}, the teacher covering it, or the office opens this period.`}
          </EmptyState>
        </Card>
      )}
      {!denied && register.noSchool && (
        <Card>
          <EmptyState
            icon={CalendarOff}
            title={`No school on ${dateLabel(register.date)}: ${register.noSchool}.`}
          >
            No register is kept for a day without school.
          </EmptyState>
        </Card>
      )}
      {!denied && !register.noSchool && register.future && (
        <Card>
          <EmptyState icon={CalendarClock} title="This date has not come yet.">
            A period can be marked only on its own day.
          </EmptyState>
        </Card>
      )}
      {!denied && !register.noSchool && !register.future && noStudents && (
        <Card>
          <EmptyState icon={Users} title="No students in this division yet.">
            Students appear here once they are placed in {register.label}.
          </EmptyState>
        </Card>
      )}

      {hasRegister && (
        <>
          {!register.rollsApplied && <Alert tone="info">Roll numbers are not applied yet.</Alert>}

          <ul className={pr.counters} aria-label="Counts">
            <Counter label="Present" value={counts.present} />
            <Counter label="Absent" value={counts.absent} />
            <Counter label="Late" value={counts.late} />
            <Counter label="Leave" value={counts.leave} />
          </ul>

          {saveError && (
            <Alert
              tone="danger"
              title="The period was not saved"
              action={
                saveError.code ? undefined : (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void submit()}
                    disabled={saving}
                  >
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
                {editable && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={markAllPresent}
                    disabled={saving || !anyException}
                  >
                    Mark all present
                  </Button>
                )}
              </div>
              <ul
                className={ls.list}
                aria-label={editable ? 'Students: press a status to change it' : 'Students'}
              >
                {students.map((s) => {
                  const r = rows[s.studentId];
                  return r ? (
                    <Row
                      key={s.studentId}
                      s={s}
                      edit={r}
                      editable={editable}
                      busy={saving}
                      showRoll={register.rollsApplied}
                      showFirstHint={!register.first}
                      onCycle={cycle}
                      onArrived={setArrived}
                      onBack={backToLeave}
                    />
                  ) : null;
                })}
              </ul>
            </div>
          </Card>
          <span className="sr-only" role="status" aria-live="polite">
            {announce}
          </span>

          {editable && (
            <div className={ls.submitBar}>
              {m && !dirty && <span className={ls.small}>No changes to save.</span>}
              <Button
                size="lg"
                loading={saving}
                disabled={!!m && !dirty}
                onClick={() => void submit()}
              >
                {`Submit · ${counts.present} present, ${counts.absent} absent`}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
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
  s: PeriodStudentDto;
  edit: RowEdit;
  editable: boolean;
  /** Saving: the button stays but cannot be pressed. */
  busy: boolean;
  showRoll: boolean;
  /** Later periods only: the "Absent in period 1" hint. */
  showFirstHint: boolean;
  onCycle: (id: string) => void;
  onArrived: (id: string, arrivedAt: string) => void;
  /** Undo a change on a child who was pre-filled as Leave. */
  onBack: (id: string) => void;
}

/** One student: roll, name, tags and a single status button that cycles Present, Absent, Late. */
const Row = memo(function Row({
  s,
  edit,
  editable,
  busy,
  showRoll,
  showFirstHint,
  onCycle,
  onArrived,
  onBack,
}: RowProps) {
  const status = edit.status;
  const isLeave = status === 'LV';
  const wasLeave = s.status === 'LV';
  const next = nextPeriodStatus(status);
  const label = isLeave
    ? `${s.name}, Leave. Press to mark present: the child is in the room.`
    : `${s.name}, ${PERIOD_STATUS_LABELS[status]}. Press to change to ${PERIOD_STATUS_LABELS[next]}.`;
  const leaveText = `${s.leaveNo ? `Leave ${s.leaveNo}` : 'Approved leave'}${s.leaveReason ? ` · ${s.leaveReason}` : ''}`;
  return (
    <li className={ls.row}>
      <div className={cn(ls.rowMain, !showRoll && ls.noRoll)}>
        {showRoll && <span className={ls.roll}>{s.roll ?? '-'}</span>}
        <div className={ls.who}>
          <span className={ls.name}>{s.name}</span>
          {(s.medical || (showFirstHint && s.absentInFirst)) && (
            <span className={ls.tags}>
              {s.medical && (
                <Badge tone="warning">
                  <HeartPulse size={12} aria-hidden="true" /> Medical
                </Badge>
              )}
              {showFirstHint && s.absentInFirst && <Badge tone="warning">Absent in period 1</Badge>}
            </span>
          )}
        </div>
        {editable ? (
          <button
            type="button"
            className={cn(ls.status, ls[`s${status}`])}
            aria-label={label}
            disabled={busy}
            onClick={() => onCycle(s.studentId)}
          >
            <span className={ls.statusLetter} aria-hidden="true">
              {status}
            </span>
            {PERIOD_STATUS_LABELS[status]}
          </button>
        ) : (
          <StatusBadge status={status} />
        )}
      </div>
      {wasLeave && (
        <div className={pr.leaveLine}>
          <span className={lv.small}>{isLeave ? leaveText : 'The leave stays on record.'}</span>
          {editable && !isLeave && (
            <Button
              size="sm"
              variant="ghost"
              iconLeft={<Undo2 size={14} aria-hidden="true" />}
              disabled={busy}
              onClick={() => onBack(s.studentId)}
            >
              Back to Leave
              <span className="sr-only">{`, ${s.name}`}</span>
            </Button>
          )}
        </div>
      )}
      {editable && status === 'L' && (
        <div className={cn(ls.extras, ls.single)}>
          <TextField
            label="Came at"
            type="time"
            value={edit.arrivedAt}
            onChange={(e) => onArrived(s.studentId, e.target.value)}
            aria-label={`Came at, ${s.name}`}
          />
        </div>
      )}
      {!editable && status === 'L' && edit.arrivedAt && (
        <p className={ls.detail}>{`Came at ${edit.arrivedAt}`}</p>
      )}
    </li>
  );
});
