import { CalendarOff, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { CalendarDayStatus, StudentAttendanceDto, StudentCalendarDayDto, StudentMonthDto } from '@/api/dto/attendance';
import { useGetStudentAttendanceQuery } from '@/api/endpoints/attendance';
import { QueryState } from '@/components/layout/QueryState';
import { Badge, Card, DataTable, EmptyState, IconButton, type BadgeTone, type Column } from '@/components/ui';
import { STATUS_LABELS, dateLabel, monthLabel } from '@/domain/attendance';
import { cn } from '@/lib/cn';
import { AttStateBadge, registerPath } from '../attendanceUi';
import styles from '../studentTab.module.css';
import { StudentSubjects } from './StudentSubjects';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const NONE = '–';
const NO_YEAR = 'No attendance for this year.';

const STATE_CLASS: Record<CalendarDayStatus, string | undefined> = {
  P: styles.stateP,
  A: styles.stateA,
  L: styles.stateL,
  H: styles.stateH,
  LV: styles.stateLV,
  unmarked: styles.stateUnmarked,
  holiday: styles.stateHoliday,
  off: styles.stateOff,
  none: styles.stateNone,
};

/** The number of present days can end in a half (a half day counts as half). */
const countText = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** Flow 13b, screen B7: one child's attendance for the year, a tab on the student profile. Read only. */
export function StudentAttendanceTab({ schoolId, studentId }: { schoolId: string; studentId: string }) {
  const [month, setMonth] = useState<string | undefined>(undefined);
  const { data, isLoading, isFetching, error, refetch } = useGetStudentAttendanceQuery({ schoolId, studentId, ...(month ? { month } : {}) });
  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
      {data &&
        (!data.yearName ? (
          <Card>
            <EmptyState icon={CalendarOff} title={NO_YEAR} />
          </Card>
        ) : (
          <div className={cn(styles.stack, isFetching && styles.busy)} aria-busy={isFetching}>
            <Summary data={data} />
            <LeaveAndFollowup data={data} />
            {!data.countsOnly && <MonthCalendar data={data} schoolId={schoolId} onMonth={setMonth} />}
            <ByMonth rows={data.byMonth} />
            {!data.countsOnly && <StudentSubjects schoolId={schoolId} studentId={studentId} />}
          </div>
        ))}
    </QueryState>
  );
}

/* ---------- header, counts, days that can still be missed ---------- */

function Summary({ data }: { data: StudentAttendanceDto }) {
  const none = data.markedDays === 0;
  const cell = (n: number): string => (none ? NONE : countText(n));
  const counts: { label: string; value: string }[] = [
    { label: 'Present equivalent', value: cell(data.presentEquivalent) },
    { label: 'Absent', value: cell(data.absent) },
    { label: 'Late', value: cell(data.late) },
    { label: 'Half day', value: cell(data.half) },
    { label: 'Leave', value: cell(data.leave) },
  ];
  return (
    <Card>
      <div className={styles.stack}>
        <div className={styles.head}>
          <div className={styles.headTop}>
            <h2 className={styles.headLabel}>Attendance</h2>
            <span className={styles.percent}>{data.percent}</span>
            {data.state ? <AttStateBadge state={data.state} /> : data.stateNote && <span className={styles.small}>{data.stateNote}</span>}
          </div>
          <p className={styles.muted}>
            {none ? `No marked days yet in ${data.yearName}.` : `${data.markedDays} marked ${data.markedDays === 1 ? 'day' : 'days'} in ${data.yearName}`}
          </p>
        </div>
        <ul className={styles.counts} aria-label="Counts for the year">
          {counts.map((c) => (
            <li key={c.label} className={styles.count}>
              <span className={styles.countLabel}>{c.label}</span>
              <span className={styles.countValue}>{c.value}</span>
            </li>
          ))}
        </ul>
        {data.missText && (
          <div className={styles.miss}>
            <span className={styles.small}>Days that can still be missed</span>
            <p className={styles.missText}>{data.missText}</p>
          </div>
        )}
      </div>
    </Card>
  );
}

/* ---------- leave, follow-up, explained days (13c) ---------- */

const LEAVE_TONE: Record<string, BadgeTone> = { Pending: 'warning', Approved: 'success', Rejected: 'danger', Cancelled: 'neutral' };

/** The child's leave, the open follow-up and the explained absences. Shown only for the roles that may read them (the lists come back empty for others). */
function LeaveAndFollowup({ data }: { data: StudentAttendanceDto }) {
  const { leaves, followup, explainedDays } = data;
  if (leaves.length === 0 && !followup && explainedDays.length === 0) return null;
  return (
    <Card title="Leave and follow-up">
      <div className={styles.stack}>
        {followup && (
          <div className={styles.block}>
            <span className={styles.small}>Open follow-up</span>
            <p className={styles.lineText}>{`${followup.levelLabel}: absent for ${followup.days} ${followup.days === 1 ? 'day' : 'days'} since ${followup.sinceText}. ${followup.statusLabel}.`}</p>
          </div>
        )}
        {leaves.length > 0 && (
          <div className={styles.block}>
            <span className={styles.small}>Leave</span>
            <ul className={styles.lines} aria-label="Leave of this child">
              {leaves.map((l) => (
                <li key={l.id} className={styles.lineItem}>
                  <span className={styles.lineText}>{`${l.no} · ${l.rangeText} · ${l.workingDays} ${l.workingDays === 1 ? 'working day' : 'working days'} · ${l.reasonTypeLabel}`}</span>
                  <Badge tone={LEAVE_TONE[l.status] ?? 'neutral'}>{l.statusText}</Badge>
                </li>
              ))}
            </ul>
          </div>
        )}
        {explainedDays.length > 0 && (
          <div className={styles.block}>
            <span className={styles.small}>Explained absences</span>
            <ul className={styles.lines} aria-label="Explained absences">
              {explainedDays.map((d) => (
                <li key={`${d.leaveNo}-${d.date}`} className={styles.lineItem}>
                  <span className={styles.lineText}>{`${d.dateText} · ${d.reasonTypeLabel} · ${d.documentLabel} (${d.leaveNo})`}</span>
                  <Badge tone="info">Explained</Badge>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}

/* ---------- month calendar ---------- */

interface Visual {
  /** Big letter (phone and up). */
  letter: string | null;
  /** Word shown from 640 (a holiday shows its name). */
  word: string;
  /** Short text on phones for days that have no letter. */
  short: string | null;
  /** Full text for screen readers. */
  speak: string;
  /** Working day: may link to the register. */
  working: boolean;
}

function visualOf(d: StudentCalendarDayDto): Visual {
  switch (d.status) {
    case 'P':
    case 'A':
    case 'L':
    case 'H':
    case 'LV':
      return { letter: d.status, word: STATUS_LABELS[d.status], short: null, speak: STATUS_LABELS[d.status], working: true };
    case 'unmarked':
      return { letter: '·', word: 'Not marked', short: null, speak: 'Not marked', working: true };
    case 'holiday':
      return { letter: null, word: d.note ?? 'Holiday', short: 'Hol', speak: `Holiday: ${d.note ?? 'Holiday'}`, working: false };
    case 'off':
      return { letter: null, word: d.note ?? 'Weekly off', short: 'Off', speak: d.note ?? 'Weekly off', working: false };
    default:
      return { letter: null, word: '', short: null, speak: 'Not enrolled', working: false };
  }
}

function MonthCalendar({ data, schoolId, onMonth }: { data: StudentAttendanceDto; schoolId: string; onMonth: (m: string) => void }) {
  const cal = data.calendar;
  const cells: (StudentCalendarDayDto | null)[] = [...Array.from({ length: cal.firstWeekday }, () => null), ...cal.days];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  const holidays = cal.days.filter((d) => d.status === 'holiday');
  const title = cal.month ? monthLabel(cal.month) : cal.label;
  return (
    <Card padded={false} aria-label={`Attendance in ${title}`}>
      <div className={styles.stack} style={{ padding: 'var(--space-16)' }}>
        <div className={styles.monthNav}>
          <IconButton variant="secondary" label="Previous month" icon={<ChevronLeft size={20} />} disabled={!cal.prev} onClick={() => cal.prev && onMonth(cal.prev)} />
          <h2 className={styles.monthTitle} aria-live="polite" aria-atomic="true">
            {title}
          </h2>
          <IconButton variant="secondary" label="Next month" icon={<ChevronRight size={20} />} disabled={!cal.next} onClick={() => cal.next && onMonth(cal.next)} />
        </div>
        <ul className={styles.legend} aria-label="Legend">
          {(['P', 'A', 'L', 'H'] as const).map((s) => (
            <li key={s}>
              <span className={cn(styles.swatch, STATE_CLASS[s])} aria-hidden="true">
                {s}
              </span>
              {STATUS_LABELS[s]}
            </li>
          ))}
          <li>
            <span className={cn(styles.swatch, STATE_CLASS.unmarked)} aria-hidden="true">
              ·
            </span>
            Not marked
          </li>
          <li>
            <span className={cn(styles.swatch, STATE_CLASS.holiday)} aria-hidden="true" />
            Holiday
          </li>
          <li>
            <span className={cn(styles.swatch, STATE_CLASS.off)} aria-hidden="true" />
            Weekly off
          </li>
        </ul>
      </div>
      <div className={styles.gridScroll}>
        <table className={styles.table}>
          <caption className="sr-only">{`Attendance of ${data.studentName} in ${title}`}</caption>
          <thead>
            <tr>
              {WEEKDAYS.map((d, i) => (
                <th key={d} scope="col" className={styles.weekday} abbr={WEEKDAYS_LONG[i]}>
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week, w) => (
              <tr key={w}>
                {week.map((d, i) =>
                  d ? <DayCell key={d.date} day={d} schoolId={schoolId} divisionId={data.canOpenRegister ? data.divisionId : null} /> : <td key={`blank-${w}-${i}`} className={cn(styles.cell, styles.cellEmpty)} aria-hidden="true" />,
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {holidays.length > 0 && (
        <div className={styles.stack} style={{ padding: 'var(--space-16)' }}>
          <span className={styles.small}>Holidays this month</span>
          <ul className={styles.holidays}>
            {holidays.map((h) => (
              <li key={h.date}>{`${dateLabel(h.date)}: ${h.note ?? 'Holiday'}`}</li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function DayCell({ day, schoolId, divisionId }: { day: StudentCalendarDayDto; schoolId: string; divisionId: string | null }) {
  const v = visualOf(day);
  const inner = (
    <>
      <span className={styles.dayNum} aria-hidden="true">
        {day.day}
      </span>
      {v.letter && (
        <span className={styles.letter} aria-hidden="true">
          {v.letter}
        </span>
      )}
      {v.letter === null && v.short && (
        <span className={styles.short} aria-hidden="true">
          {v.short}
        </span>
      )}
      {v.word && (
        <span className={styles.word} aria-hidden="true">
          {v.word}
        </span>
      )}
      <span className="sr-only">{`${dateLabel(day.date)}: ${v.speak}${divisionId && v.working ? '. Open the register' : ''}`}</span>
    </>
  );
  const cls = cn(styles.inner, STATE_CLASS[day.status]);
  return (
    <td className={styles.cell} title={day.note ?? undefined}>
      {divisionId && v.working ? (
        <Link to={registerPath(schoolId, divisionId, day.date)} className={cls}>
          {inner}
        </Link>
      ) : (
        <div className={cls}>{inner}</div>
      )}
    </td>
  );
}

/* ---------- by month ---------- */

const MONTH_COLUMNS: Column<StudentMonthDto>[] = [
  { key: 'month', header: 'Month', cell: (m) => m.label },
  { key: 'marked', header: 'Marked days', align: 'right', cell: (m) => <span className={styles.num}>{m.marked === 0 ? NONE : m.marked}</span> },
  { key: 'absent', header: 'Absent', align: 'right', cell: (m) => <span className={styles.num}>{m.marked === 0 ? NONE : m.absent}</span> },
  { key: 'percent', header: 'Percent', align: 'right', cell: (m) => <span className={styles.num}>{m.percent}</span> },
];

function ByMonth({ rows }: { rows: StudentMonthDto[] }) {
  return (
    <Card title="By month" padded={false}>
      <DataTable caption="Attendance by month" columns={MONTH_COLUMNS} rows={rows} rowKey={(m) => m.month} empty={<EmptyState icon={CalendarOff} title="No marked days yet." />} />
    </Card>
  );
}
