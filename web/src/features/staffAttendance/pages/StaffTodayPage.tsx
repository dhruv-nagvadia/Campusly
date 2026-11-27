import { CalendarOff, ChevronLeft, ChevronRight, Clock, Lock, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import { PUNCH_SOURCE_LABELS, type TodayDto, type TodayRowDto } from '@/api/dto/staffAttendance';
import { useGetStaffTodayQuery } from '@/api/endpoints/staffAttendance';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, DataTable, EmptyState, IconButton, PageHeader, Select, TextField, type BadgeTone, type Column } from '@/components/ui';
import { DAY_STATUSES, MONTH_LOCKED_TEXT, monthOf, type DayFlag, type DayStatus } from '@/domain/staffAttendance';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { addDays, istDay } from '../../fees/parts/today';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { ManualPunchDrawer, type PunchPerson } from '../parts/ManualPunchDrawer';
import { MarkAbsentDialog } from '../parts/MarkAbsentDialog';
import { PunchReviewDrawer } from '../parts/PunchReviewDrawer';
import { StaffAttNav } from '../parts/StaffAttNav';
import { WaiveLateDialog } from '../parts/WaiveLateDialog';
import styles from '../today.module.css';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SEARCH_PAUSE_MS = 300;
const PAGE_SIZE = 25;
/** A person with none of these has a punch or leave on the day: Mark absent is not offered. */
const MARKABLE: readonly DayStatus[] = ['Not punched', 'Leave pending', 'Not yet'];

const STATUS_TONE: Record<DayStatus, BadgeTone> = {
  Present: 'success',
  Late: 'warning',
  'Half day': 'warning',
  Absent: 'danger',
  'Not punched': 'danger',
  'On leave': 'info',
  'Leave pending': 'info',
  'On duty': 'info',
  'Not yet': 'neutral',
  'No shift': 'neutral',
};
const FLAG_TONE: Record<DayFlag, BadgeTone> = {
  'Out missing': 'warning',
  'Needs review': 'warning',
  'Worked on holiday': 'info',
  'Punched on leave': 'warning',
  Unmapped: 'warning',
};

const peopleText = (n: number): string => `${n} ${n === 1 ? 'person' : 'people'}`;
const flagsOf = (r: TodayRowDto): DayFlag[] => (r.reviewCount > 0 && !r.flags.includes('Needs review') ? [...r.flags, 'Needs review'] : r.flags);

type Absent = { mode: 'mark' | 'undo'; row: TodayRowDto };

/** Flow 13d, screen D4: who is in school on a day, who has not punched, who is on leave, and what HR can fix. */
export function StaffTodayPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Staff attendance');
  const today = istDay();
  const [params, setParams] = useSearchParams();
  const asked = params.get('date') ?? '';
  const date = DATE_RE.test(asked) && asked <= today ? asked : undefined;
  const q = params.get('q') ?? '';
  const askedStatus = params.get('status') ?? '';
  const status = (DAY_STATUSES as readonly string[]).includes(askedStatus) ? askedStatus : '';
  const departmentId = params.get('department') ?? '';
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);

  const [search, setSearch] = useState(q);
  const [reviewing, setReviewing] = useState(params.get('review') === '1');
  const [waiving, setWaiving] = useState(false);
  const [punching, setPunching] = useState<PunchPerson | null>(null);
  const [absent, setAbsent] = useState<Absent | null>(null);

  const { data, isLoading, isFetching, error, refetch } = useGetStaffTodayQuery({
    schoolId,
    ...(date ? { date } : {}),
    ...(q ? { q } : {}),
    ...(status ? { status } : {}),
    ...(departmentId ? { departmentId } : {}),
    ...(page > 1 ? { page } : {}),
  });

  /** Changes the address bar; a new filter goes back to the first page. */
  const patch = (changes: Record<string, string | null>) =>
    setParams(
      (p) => {
        const out = new URLSearchParams(p);
        for (const [k, v] of Object.entries(changes)) {
          if (v === null || v === '') out.delete(k);
          else out.set(k, v);
        }
        if (!('page' in changes)) out.delete('page');
        return out;
      },
      { replace: true },
    );

  // The search box waits for a short pause before it changes the list.
  useEffect(() => {
    if (search.trim() === q) return;
    const t = setTimeout(() => patch({ q: search.trim() }), SEARCH_PAUSE_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const clearFilters = () => {
    setSearch('');
    patch({ q: null, status: null, department: null });
  };

  const denied = isApiError(error) && error.status === 403;
  const base = `/schools/${schoolId}/staff-attendance`;

  const header = (
    <PageHeader
      title="Staff attendance"
      subtitle="See who is in school, who has not punched and who is on leave, and fix a day."
      actions={
        data && (
          <>
            {data.can.settings && (
              <ButtonLink variant="secondary" to={`${base}/devices`}>
                Import biometric punches
              </ButtonLink>
            )}
            {data.can.readAll && (
              <Button variant="secondary" onClick={() => setReviewing(true)}>
                {`Punches for review (${data.reviewCount})`}
              </Button>
            )}
            {data.unmappedCount > 0 && (
              <ButtonLink variant="secondary" to={`${base}/devices`}>
                {`Unmapped punches (${data.unmappedCount})`}
              </ButtonLink>
            )}
            {data.can.manage && (
              <Button iconLeft={<Clock size={16} aria-hidden="true" />} onClick={() => setWaiving(true)}>
                Waive late marks
              </Button>
            )}
          </>
        )
      }
    />
  );

  if (denied) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={Lock} title="You do not have access to staff attendance.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div>
        {header}
        <StaffAttNav schoolId={schoolId} />
      </div>
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && (
          <div className={cn(styles.stack, isFetching && styles.busy)} aria-busy={isFetching}>
            {error && (
              <Alert
                tone="danger"
                title="We could not refresh this"
                action={
                  <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                    Try again
                  </Button>
                }
              >
                {errorMessage(error)}
              </Alert>
            )}
            <DateBar data={data} today={today} picked={date !== undefined} onDate={(d) => patch({ date: d })} />
            <DayView
              data={data}
              schoolId={schoolId}
              status={status}
              departmentId={departmentId}
              search={search}
              onSearch={setSearch}
              onStatus={(s) => patch({ status: s })}
              onDepartment={(d) => patch({ department: d })}
              onClear={clearFilters}
              onPage={(n) => patch({ page: n > 1 ? String(n) : null })}
              onPunch={(r) => setPunching({ id: r.staffId, name: r.name, code: r.code })}
              onAbsent={(mode, row) => setAbsent({ mode, row })}
            />
          </div>
        )}
      </QueryState>

      {reviewing && data && <PunchReviewDrawer schoolId={schoolId} canDecide={data.can.manage} onClose={() => setReviewing(false)} />}
      {waiving && data && <WaiveLateDialog schoolId={schoolId} date={data.date} onClose={() => setWaiving(false)} />}
      {punching && data && <ManualPunchDrawer schoolId={schoolId} person={punching} date={data.date} startsOn={data.startsOn} onClose={() => setPunching(null)} />}
      {absent && data && (
        <MarkAbsentDialog
          schoolId={schoolId}
          mode={absent.mode}
          person={{ id: absent.row.staffId, name: absent.row.name }}
          date={data.date}
          dateText={data.dateText}
          onClose={() => setAbsent(null)}
        />
      )}
    </div>
  );
}

/* ---------- date ---------- */

function DateBar({ data, today, picked, onDate }: { data: TodayDto; today: string; picked: boolean; onDate: (d: string | null) => void }) {
  return (
    <Card>
      <div className={styles.dateRow}>
        <IconButton variant="secondary" label="Previous day" icon={<ChevronLeft size={20} />} disabled={data.date <= data.startsOn} onClick={() => onDate(addDays(data.date, -1))} />
        <TextField
          className={styles.dateField}
          label="Date"
          type="date"
          value={data.date}
          min={data.startsOn}
          max={today}
          onChange={(e) => {
            const v = e.target.value;
            if (DATE_RE.test(v) && v <= today && v >= data.startsOn) onDate(v);
          }}
          helper={data.dateText}
        />
        <IconButton variant="secondary" label="Next day" icon={<ChevronRight size={20} />} disabled={data.date >= today} onClick={() => onDate(addDays(data.date, 1))} />
        <Button variant="secondary" disabled={!picked && data.date === today} onClick={() => onDate(null)}>
          Today
        </Button>
      </div>
    </Card>
  );
}

/* ---------- the day: note, tiles, filters, list ---------- */

interface DayProps {
  data: TodayDto;
  schoolId: string;
  status: string;
  departmentId: string;
  search: string;
  onSearch: (v: string) => void;
  onStatus: (s: string | null) => void;
  onDepartment: (d: string | null) => void;
  onClear: () => void;
  onPage: (n: number) => void;
  onPunch: (r: TodayRowDto) => void;
  onAbsent: (mode: 'mark' | 'undo', row: TodayRowDto) => void;
}

function DayView({ data, schoolId, status, departmentId, search, onSearch, onStatus, onDepartment, onClear, onPage, onPunch, onAbsent }: DayProps) {
  const closed = data.kind === 'before' || data.kind === 'future';
  const nonWorking = data.kind === 'off' || data.kind === 'holiday';
  const someonePunched = data.rows.some((r) => r.inTime !== null || r.outTime !== null);
  const note =
    data.kind === 'before' ? 'Attendance is not kept for this date.' : data.kind === 'future' ? 'This day has not come yet.' : data.kind === 'off' ? `${data.note ?? 'Weekly off'}: staff are not expected on this day.` : data.kind === 'holiday' ? `${data.note ?? 'Holiday'}: staff are not expected on this day.` : null;
  const filtered = search.trim() !== '' || status !== '' || departmentId !== '';
  const showList = !closed && (!nonWorking || someonePunched || filtered);

  return (
    <>
      {data.locked && (
        <Alert tone="warning" title="This month is closed">
          No punch or mark can change on this day. Ask HR to reopen the month.
        </Alert>
      )}
      {note && (
        <EmptyState icon={CalendarOff} title={note}>
          {closed ? 'Pick another day above.' : someonePunched ? 'People who punched are listed below.' : 'Pick another day above.'}
        </EmptyState>
      )}
      {data.kind === 'working' && <Tiles data={data} status={status} onStatus={onStatus} schoolId={schoolId} />}
      {showList && (
        <>
          <Card padded={false}>
            <div className={styles.filters}>
              <TextField label="Search" type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Name or staff code" />
              <Select
                label="Status"
                value={status}
                onChange={(e) => onStatus(e.target.value || null)}
                options={[{ value: '', label: 'All statuses' }, ...DAY_STATUSES.map((s) => ({ value: s, label: s }))]}
              />
              <Select
                label="Department"
                value={departmentId}
                onChange={(e) => onDepartment(e.target.value || null)}
                options={[{ value: '', label: 'All departments' }, ...data.departments.map((d) => ({ value: d.id, label: d.name }))]}
              />
            </div>
          </Card>
          <StaffList data={data} filtered={filtered} onClear={onClear} onPage={onPage} onPunch={onPunch} onAbsent={onAbsent} />
        </>
      )}
    </>
  );
}

function Tiles({ data, status, onStatus, schoolId }: { data: TodayDto; status: string; onStatus: (s: string | null) => void; schoolId: string }) {
  const t = data.tiles;
  const tiles: { label: string; value: number; hint?: string; filter?: DayStatus }[] = [
    { label: 'Present', value: t.present, hint: `${t.late} late, of ${t.total}` },
    { label: 'On leave', value: t.onLeave, hint: `${t.leavePending} pending`, filter: 'On leave' },
    { label: 'Not punched', value: t.notPunched, filter: 'Not punched' },
    { label: 'Half day', value: t.halfDay, filter: 'Half day' },
    { label: 'Absent', value: t.absent, filter: 'Absent' },
    { label: 'On duty', value: t.onDuty, filter: 'On duty' },
    { label: 'Not yet', value: t.notYet, hint: 'Before the cut-off', filter: 'Not yet' },
  ];
  return (
    <div className={styles.stack}>
      {t.noShift > 0 && (
        <Alert
          tone="info"
          action={
            <ButtonLink size="sm" variant="secondary" to={`/schools/${schoolId}/staff-attendance/shifts`}>
              Shifts and settings
            </ButtonLink>
          }
        >
          {`${peopleText(t.noShift)} ${t.noShift === 1 ? 'has' : 'have'} no shift, so no late or absent status is worked out for them.`}
        </Alert>
      )}
      <ul className={styles.tiles} aria-label={`Staff on ${data.dateText}`}>
        {tiles.map((tile) => {
          const body = (
            <>
              <span className={styles.tileLabel}>{tile.label}</span>
              <span className={styles.tileValue}>{tile.value}</span>
              {tile.hint && <span className={styles.small}>{tile.hint}</span>}
            </>
          );
          const filter = tile.filter;
          const on = filter !== undefined && status === filter;
          return (
            <li key={tile.label}>
              {filter ? (
                <button type="button" className={cn(styles.tile, on && styles.tileOn)} aria-pressed={on} onClick={() => onStatus(on ? null : filter)}>
                  {body}
                </button>
              ) : (
                <div className={styles.tile}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- the list: table from a wide container, cards below ---------- */

interface ListProps {
  data: TodayDto;
  filtered: boolean;
  onClear: () => void;
  onPage: (n: number) => void;
  onPunch: (r: TodayRowDto) => void;
  onAbsent: (mode: 'mark' | 'undo', row: TodayRowDto) => void;
}

function StaffList({ data, filtered, onClear, onPage, onPunch, onAbsent }: ListProps) {
  const rows = data.rows;
  const canAct = data.can.manage;
  const lockedReason = data.locked ? MONTH_LOCKED_TEXT(monthOf(data.date)) : undefined;

  const actions = (r: TodayRowDto) => {
    if (!canAct) return null;
    const off = data.locked;
    const canMark = data.kind === 'working' && !r.absentMarked && r.inTime === null && r.status !== null && MARKABLE.includes(r.status);
    return (
      <>
        <Button size="sm" variant="secondary" disabled={off} title={lockedReason} onClick={() => onPunch(r)}>
          Add punch
          <span className="sr-only">{` for ${r.name}`}</span>
        </Button>
        {canMark && (
          <Button size="sm" variant="dangerSoft" disabled={off} title={lockedReason} onClick={() => onAbsent('mark', r)}>
            Mark absent
            <span className="sr-only">{` for ${r.name}`}</span>
          </Button>
        )}
        {r.absentMarked && (
          <Button size="sm" variant="secondary" disabled={off} title={lockedReason} onClick={() => onAbsent('undo', r)}>
            Undo absent
            <span className="sr-only">{` for ${r.name}`}</span>
          </Button>
        )}
      </>
    );
  };

  const statusCell = (r: TodayRowDto) => (
    <span className={styles.statusCell}>
      {r.status ? <Badge tone={STATUS_TONE[r.status]}>{r.statusText || r.status}</Badge> : <span className={styles.small}>-</span>}
      {flagsOf(r).length > 0 && (
        <ul className={styles.chips} aria-label="Flags">
          {flagsOf(r).map((f) => (
            <li key={f}>
              <Badge tone={FLAG_TONE[f]}>{f}</Badge>
            </li>
          ))}
        </ul>
      )}
      {r.absentMarked && <span className={styles.small}>Marked absent by HR</span>}
    </span>
  );

  const columns: Column<TodayRowDto>[] = [
    {
      key: 'name',
      header: 'Name',
      cell: (r) => (
        <span className={styles.cell}>
          <strong>{r.name}</strong>
          <span className={styles.small}>{r.code}</span>
        </span>
      ),
    },
    {
      key: 'designation',
      header: 'Designation',
      cell: (r) => (
        <span className={styles.cell}>
          <span>{r.designation || '-'}</span>
          {r.department && <span className={styles.small}>{r.department}</span>}
        </span>
      ),
    },
    { key: 'shift', header: 'Shift', cell: (r) => r.shiftName ?? '-' },
    { key: 'in', header: 'In', cell: (r) => <span className={styles.num}>{r.inTime ?? '-'}</span> },
    { key: 'out', header: 'Out', cell: (r) => <span className={styles.num}>{r.outTime ?? '-'}</span> },
    { key: 'source', header: 'Source', cell: (r) => (r.source ? PUNCH_SOURCE_LABELS[r.source] : '-') },
    { key: 'status', header: 'Status', cell: statusCell },
    ...(canAct ? [{ key: 'act', header: 'Action', align: 'right' as const, cell: (r: TodayRowDto) => <span className={styles.actions}>{actions(r)}</span> }] : []),
  ];

  if (rows.length === 0) {
    return (
      <Card padded={false}>
        <EmptyState icon={Users} title={filtered ? 'No staff match.' : 'No staff are on the list for this day.'}>
          {filtered ? 'Change or clear the filters to see more people.' : 'People appear here once they are on the staff list.'}
          {filtered && (
            <div className={styles.cardActions}>
              <Button variant="secondary" size="sm" onClick={onClear}>
                Clear filters
              </Button>
            </div>
          )}
        </EmptyState>
      </Card>
    );
  }

  const from = (data.page - 1) * PAGE_SIZE + 1;
  const to = from + rows.length - 1;

  return (
    <Card padded={false} title="People">
      <div className={styles.switcher}>
        <div className={styles.tableWide}>
          <DataTable caption={`Staff attendance on ${data.dateText}`} columns={columns} rows={rows} rowKey={(r) => r.staffId} />
        </div>
        <ul className={styles.cardsNarrow} aria-label={`Staff attendance on ${data.dateText}`}>
          {rows.map((r) => (
            <li key={r.staffId} className={styles.itemCard}>
              <div className={styles.itemHead}>
                <span className={styles.cell}>
                  <strong>{r.name}</strong>
                  <span className={styles.small}>{`${r.code} · ${r.designation}${r.department ? `, ${r.department}` : ''}`}</span>
                </span>
              </div>
              {statusCell(r)}
              <ul className={styles.facts}>
                {(
                  [
                    ['Shift', r.shiftName ?? '-'],
                    ['In', r.inTime ?? '-'],
                    ['Out', r.outTime ?? '-'],
                  ] as const
                ).map(([label, value]) => (
                  <li key={label} className={styles.fact}>
                    <span className={styles.small}>{label}</span>
                    <span className={styles.factValue}>{value}</span>
                  </li>
                ))}
              </ul>
              {r.source && <span className={styles.small}>{`Source: ${PUNCH_SOURCE_LABELS[r.source]}`}</span>}
              {canAct && <div className={styles.cardActions}>{actions(r)}</div>}
            </li>
          ))}
        </ul>
      </div>
      <nav className={styles.pager} aria-label="Pages">
        <span>{`Showing ${from} to ${to} of ${data.total} people`}</span>
        {data.pages > 1 && (
          <span className={styles.pagerButtons}>
            <Button variant="secondary" size="sm" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>
              Previous
            </Button>
            <Button variant="secondary" size="sm" disabled={data.page >= data.pages} onClick={() => onPage(data.page + 1)}>
              Next
            </Button>
          </span>
        )}
      </nav>
    </Card>
  );
}
