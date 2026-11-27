import { CalendarOff, ChevronLeft, ChevronRight, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { DailyDto, DailyRowDto, DivisionState } from '@/api/dto/attendance';
import { useGetDailyQuery } from '@/api/endpoints/attendance';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, DataTable, EmptyState, IconButton, PageHeader, Select, TextField, type Column } from '@/components/ui';
import { ATTENDANCE_GROUP_LABELS, ATTENDANCE_GROUPS, dateLabel, HOLIDAY_TEXT, type AttendanceGroup } from '@/domain/attendance';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { istDay } from '@/features/fees/parts/today';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { DivisionStateBadge, divisionStateText, registerPath } from '../attendanceUi';
import styles from '../daily.module.css';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATE_FILTERS: Exclude<DivisionState, 'no_school'>[] = ['marked', 'marked_late', 'not_marked', 'no_one'];

const num = (n: number): string => String(n);

/** Flow 13b, screen B4: how many children are in school on a day, which divisions are not marked, and every register of the day. */
export function DailyAttendancePage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Student attendance');
  const [params, setParams] = useSearchParams();
  const asked = params.get('date') ?? '';
  const date = DATE_RE.test(asked) ? asked : undefined;
  const { data, isLoading, isFetching, error, refetch } = useGetDailyQuery({ schoolId, ...(date ? { date } : {}) });

  const goDate = (next: string | null) =>
    setParams(
      (p) => {
        const out = new URLSearchParams(p);
        if (next) out.set('date', next);
        else out.delete('date');
        return out;
      },
      { replace: true },
    );

  const month = (data?.date ?? date ?? istDay()).slice(0, 7);

  return (
    <div className={styles.page}>
      <PageHeader
        title="Student attendance"
        subtitle="See how many children are in school, which divisions are not marked yet, and open any register."
        actions={
          <>
            <ButtonLink variant="secondary" to={`/schools/${schoolId}/attendance/rules`}>
              Attendance rules
            </ButtonLink>
            <ButtonLink variant="secondary" to={`/schools/${schoolId}/attendance/register?month=${month}`}>
              Monthly register
            </ButtonLink>
          </>
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && (
          <div className={cn(styles.page, isFetching && styles.busy)} aria-busy={isFetching}>
            <DateBar data={data} picked={date !== undefined} onDate={goDate} />
            <DayView schoolId={schoolId} data={data} />
          </div>
        )}
      </QueryState>
    </div>
  );
}

/* ---------- date picker, arrows, last six working days ---------- */

function DateBar({ data, picked, onDate }: { data: DailyDto; picked: boolean; onDate: (d: string | null) => void }) {
  const today = istDay();
  return (
    <Card>
      <div className={styles.dateBar}>
        <div className={styles.dateRow}>
          <IconButton variant="secondary" label="Previous working day" icon={<ChevronLeft size={20} />} disabled={!data.prev} onClick={() => data.prev && onDate(data.prev)} />
          <TextField
            className={styles.dateField}
            label="Date"
            type="date"
            value={data.date}
            max={today}
            onChange={(e) => {
              const v = e.target.value;
              if (DATE_RE.test(v) && v <= today) onDate(v);
            }}
            helper={data.dateText}
          />
          <IconButton variant="secondary" label="Next working day" icon={<ChevronRight size={20} />} disabled={!data.next} onClick={() => data.next && onDate(data.next)} />
          <Button variant="secondary" disabled={!picked && data.date === today} onClick={() => onDate(null)}>
            Today
          </Button>
        </div>
        {data.recent.length > 0 && (
          <div>
            <p className={styles.recentLabel} id="recent-days">
              Last six working days
            </p>
            <ul className={styles.chips} aria-labelledby="recent-days">
              {data.recent.map((d) => (
                <li key={d.date}>
                  <button type="button" aria-pressed={d.date === data.date} className={cn(styles.chip, d.date === data.date && styles.chipOn)} onClick={() => onDate(d.date)}>
                    {d.label}
                    {!d.allMarked && (
                      <>
                        <span className={styles.dot} aria-hidden="true" />
                        <span className="sr-only">, some divisions not marked</span>
                      </>
                    )}
                  </button>
                </li>
              ))}
            </ul>
            <p className={styles.small}>A dot means a division was not marked that day.</p>
          </div>
        )}
      </div>
    </Card>
  );
}

/* ---------- the day ---------- */

function DayView({ schoolId, data }: { schoolId: string; data: DailyDto }) {
  const today = istDay();
  if (data.noSchool) {
    return (
      <EmptyState icon={CalendarOff} title={data.date === today ? HOLIDAY_TEXT(data.noSchool) : `No school on ${dateLabel(data.date)}: ${data.noSchool}.`}>
        There is no register to mark on this day. Pick another working day above.
      </EmptyState>
    );
  }
  if (data.rows.length === 0 && (!data.tiles || data.tiles.divisions === 0)) {
    return (
      <>
        {data.scopeNote && <Alert tone="info">{data.scopeNote}</Alert>}
        <EmptyState icon={Users} title="No divisions are set up for this year.">
          Divisions appear here once classes and divisions are created for the Current year.
        </EmptyState>
      </>
    );
  }
  return (
    <>
      {data.scopeNote && <Alert tone="info">{data.scopeNote}</Alert>}
      {data.countsOnly && <Alert tone="info">You see counts only. The names of the people who marked are not shown to your role.</Alert>}
      {data.tiles && <Tiles schoolId={schoolId} data={data} />}
      <DivisionList schoolId={schoolId} data={data} />
    </>
  );
}

function Tiles({ schoolId, data }: { schoolId: string; data: DailyDto }) {
  const t = data.tiles;
  if (!t) return null;
  const none = t.marked === 0;
  const all = t.divisions > 0 && t.marked >= t.divisions && t.notMarked.length === 0;
  return (
    <div className={styles.stack}>
      {none && <Alert tone="info">Nothing is marked yet for this day.</Alert>}
      {all && <Alert tone="success">Every division is marked.</Alert>}
      <ul className={styles.tiles} aria-label="Summary of the day">
        <li className={styles.tile}>
          <span className={styles.tileLabel}>Present</span>
          <span className={styles.tileValue}>{t.presentPercent}</span>
          <span className={styles.small}>{none ? 'Shown once a division is marked.' : `${num(t.present)} of ${num(t.studentsMarked)} students in marked divisions`}</span>
        </li>
        <li className={styles.tile}>
          <span className={styles.tileLabel}>Absent</span>
          <span className={styles.tileValue}>{num(t.absent)}</span>
          <span className={styles.small}>{`${num(t.late)} late, ${num(t.half)} half ${t.half === 1 ? 'day' : 'days'}`}</span>
        </li>
        <li className={styles.tile}>
          <span className={styles.tileLabel}>Divisions not marked</span>
          <span className={styles.tileValue}>{num(t.notMarked.length)}</span>
          <span className={styles.small}>{`Cut-off ${t.cutoff}`}</span>
          {t.notMarked.length > 0 && (
            <ul className={styles.names} aria-label="Divisions not marked">
              {t.notMarked.map((d) => (
                <li key={d.divisionId}>{data.countsOnly ? d.label : <Link to={registerPath(schoolId, d.divisionId, data.date)}>{d.label}</Link>}</li>
              ))}
            </ul>
          )}
        </li>
        <li className={styles.tile}>
          <span className={styles.tileLabel}>Marked</span>
          <span className={styles.tileValue}>{`${num(t.marked)} of ${num(t.divisions)}`}</span>
          <span className={styles.small}>divisions</span>
        </li>
      </ul>
    </div>
  );
}

/* ---------- division table (cards on narrow widths) ---------- */

function DivisionList({ schoolId, data }: { schoolId: string; data: DailyDto }) {
  const navigate = useNavigate();
  const [group, setGroup] = useState<'' | AttendanceGroup>('');
  const [state, setState] = useState<'' | DivisionState>('');
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const filtered = group !== '' || state !== '' || q !== '';
  const rows = data.rows.filter((r) => (group === '' || r.group === group) && (state === '' || r.state === state) && (q === '' || `${r.label} ${r.classLabel}`.toLowerCase().includes(q)));
  const open = (r: DailyRowDto) => void navigate(registerPath(schoolId, r.divisionId, data.date));
  const canOpen = !data.countsOnly;
  const clear = () => {
    setGroup('');
    setState('');
    setSearch('');
  };

  const who = (r: DailyRowDto) => (!data.countsOnly && r.markedBy ? <span className={styles.small}>{`by ${r.markedBy}`}</span> : null);
  const actionOf = (r: DailyRowDto) => (r.state === 'not_marked' || r.state === 'no_one' ? 'Mark' : 'Open');
  const markButton = (r: DailyRowDto) =>
    r.canMark && !data.countsOnly ? (
      // The row also opens the register: keep a click on the button from running both.
      <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        <ButtonLink size="sm" to={registerPath(schoolId, r.divisionId, data.date)}>
          {actionOf(r)}
          <span className="sr-only">{` ${r.label}`}</span>
        </ButtonLink>
      </span>
    ) : null;

  const columns: Column<DailyRowDto>[] = [
    {
      key: 'division',
      header: 'Division',
      cell: (r) => (
        <span className={styles.cellName}>
          <strong>{r.label}</strong>
          <span className={styles.small}>{r.classLabel}</span>
        </span>
      ),
    },
    { key: 'teacher', header: 'Class teacher', cell: (r) => r.classTeacher ?? '-' },
    {
      key: 'state',
      header: 'State',
      cell: (r) => (
        <span className={styles.cellState}>
          <DivisionStateBadge state={r.state} markedAt={r.markedAt} />
          {who(r)}
        </span>
      ),
    },
    { key: 'students', header: 'Students', align: 'right', cell: (r) => <span className={styles.num}>{num(r.counts.total)}</span> },
    { key: 'present', header: 'Present', align: 'right', cell: (r) => <span className={styles.num}>{num(r.counts.present)}</span> },
    { key: 'absent', header: 'Absent', align: 'right', cell: (r) => <span className={styles.num}>{num(r.counts.absent)}</span> },
    { key: 'late', header: 'Late', align: 'right', cell: (r) => <span className={styles.num}>{num(r.counts.late)}</span> },
    { key: 'half', header: 'Half day', align: 'right', cell: (r) => <span className={styles.num}>{num(r.counts.half)}</span> },
    { key: 'leave', header: 'Leave', align: 'right', cell: (r) => <span className={styles.num}>{num(r.counts.leave)}</span> },
    { key: 'act', header: 'Action', align: 'right', cell: (r) => markButton(r) },
  ];

  return (
    <div className={styles.stack}>
      <Card padded={false}>
        <div className={styles.filters}>
          <Select
            label="Class group"
            value={group}
            onChange={(e) => setGroup(e.target.value as '' | AttendanceGroup)}
            options={[{ value: '', label: 'All class groups' }, ...ATTENDANCE_GROUPS.map((g) => ({ value: g, label: ATTENDANCE_GROUP_LABELS[g] }))]}
          />
          <Select
            label="State"
            value={state}
            onChange={(e) => setState(e.target.value as '' | DivisionState)}
            options={[{ value: '', label: 'All states' }, ...STATE_FILTERS.map((s) => ({ value: s, label: divisionStateText(s, null) }))]}
          />
          <TextField label="Search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Division, for example 5-A" />
        </div>
      </Card>
      <Card padded={false} title="Divisions">
        {rows.length === 0 ? (
          <EmptyState icon={Users} title="No divisions match.">
            {filtered ? 'Change or clear the filters to see more divisions.' : 'No divisions to show.'}
            {filtered && (
              <div className={styles.emptyActions}>
                <Button variant="secondary" size="sm" onClick={clear}>
                  Clear filters
                </Button>
              </div>
            )}
          </EmptyState>
        ) : (
          <div className={styles.switcher}>
            <div className={styles.tableWide}>
              <DataTable caption={`Divisions on ${data.dateText}`} columns={columns} rows={rows} rowKey={(r) => r.divisionId} {...(canOpen ? { onRowClick: open } : {})} />
            </div>
            <div className={styles.cardsNarrow}>
              {rows.map((r) => (
                <div key={r.divisionId} className={styles.itemCard}>
                  <div className={styles.itemHead}>
                    <span className={styles.cellName}>
                      {canOpen ? (
                        <Link className={styles.openLink} to={registerPath(schoolId, r.divisionId, data.date)}>
                          {r.label}
                        </Link>
                      ) : (
                        <strong>{r.label}</strong>
                      )}
                      <span className={styles.small}>{r.classLabel}</span>
                    </span>
                    <span className={styles.cellState}>
                      <DivisionStateBadge state={r.state} markedAt={r.markedAt} />
                      {who(r)}
                    </span>
                  </div>
                  {r.classTeacher && <span className={styles.small}>{`Class teacher: ${r.classTeacher}`}</span>}
                  <ul className={styles.countGrid}>
                    {(
                      [
                        ['Students', r.counts.total],
                        ['Present', r.counts.present],
                        ['Absent', r.counts.absent],
                        ['Late', r.counts.late],
                        ['Half day', r.counts.half],
                        ['Leave', r.counts.leave],
                      ] as const
                    ).map(([label, n]) => (
                      <li key={label} className={styles.countTile}>
                        <span className={styles.small}>{label}</span>
                        <span className={styles.countValue}>{num(n)}</span>
                      </li>
                    ))}
                  </ul>
                  {r.canMark && !data.countsOnly && (
                    <div className={styles.cardActions}>
                      <ButtonLink size="sm" to={registerPath(schoolId, r.divisionId, data.date)}>
                        {actionOf(r)}
                        <span className="sr-only">{` ${r.label}`}</span>
                      </ButtonLink>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
