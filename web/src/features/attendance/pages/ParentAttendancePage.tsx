import { ChevronLeft, ChevronRight, Users } from 'lucide-react';
import { useState } from 'react';
import { Alert, Badge, ButtonLink, Card, EmptyState, IconButton, PageHeader, Tabs } from '@/components/ui';
import type { ParentCalendarDayDto, ParentCalendarDto, ParentCalendarStatus, ParentChildAttendanceDto } from '@/api/dto/attendanceLeave';
import { useGetParentAttendanceQuery, useGetParentCalendarQuery } from '@/api/endpoints/attendanceLeave';
import { QueryState } from '@/components/layout/QueryState';
import { dateLabel, monthLabel, STATUS_LABELS, type AttState } from '@/domain/attendance';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { AttStateBadge, StatusBadge } from '../attendanceUi';
import styles from '../parent.module.css';

const LEAVE_PATH = '/parent/leave';
const NO_CHILD = 'No child is linked to this mobile number. Ask the school office.';
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const NONE = '–';

/** The Absent day a parent explained (the server names it in `note`): it stays Absent. */
const EXPLAINED = 'Absent (explained)';

const countText = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1));

const stateWords = (state: AttState, minPercent: number): string => {
  if (state === 'ok') return 'Good: at or above the level the school asks for.';
  if (state === 'watch') return `Watch: close to the school minimum of ${minPercent} percent.`;
  return `Below the school minimum of ${minPercent} percent.`;
};

/** Flow 13c, screen C7: how much each child attended, today's mark and a month calendar. Read only. */
export function ParentAttendancePage() {
  useDocumentTitle('Attendance');
  const { data, isLoading, isFetching, error, refetch } = useGetParentAttendanceQuery();
  const [picked, setPicked] = useState<string | null>(null);
  const children = data?.children ?? [];
  const child = children.find((c) => c.id === picked) ?? children[0];

  return (
    <div className={styles.page}>
      <PageHeader
        title="Attendance"
        subtitle={data ? `${data.schoolName}${data.yearName ? ` · Academic year ${data.yearName}` : ''}` : 'How much each child attended, and what happened today.'}
        actions={
          <ButtonLink to={LEAVE_PATH} variant="secondary">
            Apply for leave
          </ButtonLink>
        }
      />

      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data &&
          (children.length === 0 || !child ? (
            <EmptyState icon={Users} title={NO_CHILD} actions={<ButtonLink to="/home" variant="secondary">Back to Home</ButtonLink>} />
          ) : (
            <div className={cn(styles.stack, isFetching && styles.busy)} aria-busy={isFetching}>
              {!data.yearName && <Alert tone="info">No academic year is open yet. Attendance shows once the school opens one.</Alert>}
              {children.length > 1 && <Tabs label="Choose a child" items={children.map((c) => ({ id: c.id, label: c.name }))} value={child.id} onChange={setPicked} />}
              <div role={children.length > 1 ? 'tabpanel' : undefined} aria-label={children.length > 1 ? child.name : undefined} className={styles.stack}>
                <ChildSummary child={child} todayText={data.todayText} />
                <ChildCalendar key={child.id} child={child} />
              </div>
            </div>
          ))}
      </QueryState>
    </div>
  );
}

/* ---------- today, year percent, counts ---------- */

function TodayBadge({ child }: { child: ParentChildAttendanceDto }) {
  if (child.today === 'none') return <Badge tone="neutral">Not marked yet</Badge>;
  if (child.today === 'holiday') return <Badge tone="neutral">{child.todayText}</Badge>;
  return <StatusBadge status={child.today} />;
}

function ChildSummary({ child, todayText }: { child: ParentChildAttendanceDto; todayText: string }) {
  const none = child.markedDays === 0;
  const cell = (n: number): string => (none ? NONE : countText(n));
  const counts: { label: string; value: string }[] = [
    { label: 'Marked days', value: String(child.markedDays) },
    { label: 'Absent', value: cell(child.absent) },
    { label: 'Late', value: cell(child.late) },
    { label: 'Half day', value: cell(child.half) },
    { label: 'Leave', value: cell(child.leave) },
  ];
  return (
    <Card aria-label={`Attendance of ${child.name}`}>
      <div className={styles.stack}>
        <div className={styles.childHead}>
          <h2 className={styles.childName}>{child.name}</h2>
          <span className={styles.small}>{`Class ${child.divisionLabel} · Admission no. ${child.admissionNo}`}</span>
        </div>

        {child.left && <Alert tone="info">This child has left the school. You can read the record, but nothing here can change.</Alert>}

        <div className={styles.todayLine}>
          <span className={styles.todayLabel}>Today</span>
          <TodayBadge child={child} />
          <span className="sr-only">{todayText}</span>
        </div>

        <div className={styles.percentRow}>
          <span className={styles.percent} aria-label={`Attendance this year ${child.percent}`}>
            {child.percent}
          </span>
          {child.state ? <AttStateBadge state={child.state} /> : <span className={styles.small}>{child.stateNote ?? 'Not enough days yet'}</span>}
        </div>
        {child.state && <p className={styles.muted}>{stateWords(child.state, child.minPercent)}</p>}

        <ul className={styles.counts} aria-label="Counts for the year">
          {counts.map((c) => (
            <li key={c.label} className={styles.count}>
              <span className={styles.countLabel}>{c.label}</span>
              <span className={cn(styles.countValue, styles.num)}>{c.value}</span>
            </li>
          ))}
        </ul>

        {child.missText && <p className={styles.missText}>{child.missText}</p>}

        <div className={styles.pendingRow}>
          <span className={styles.muted}>{child.pendingLeave > 0 ? `${child.pendingLeave} leave ${child.pendingLeave === 1 ? 'request is' : 'requests are'} waiting for an answer.` : 'No leave requests are waiting.'}</span>
          <ButtonLink to={LEAVE_PATH} variant="secondary" size="sm">
            {child.pendingLeave > 0 ? 'See leave requests' : 'Apply for leave'}
            <span className="sr-only">{` for ${child.name}`}</span>
          </ButtonLink>
        </div>
      </div>
    </Card>
  );
}

/* ---------- month calendar ---------- */

const STATE_CLASS: Record<ParentCalendarStatus, string | undefined> = {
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

interface Visual {
  letter: string | null;
  word: string;
  short: string | null;
  speak: string;
  className: string | undefined;
}

function visualOf(d: ParentCalendarDayDto): Visual {
  const className = STATE_CLASS[d.status];
  switch (d.status) {
    case 'A':
      if (d.note) return { letter: 'A', word: 'Explained', short: 'Exp.', speak: EXPLAINED, className: cn(className, styles.stateExplained) };
      return { letter: 'A', word: STATUS_LABELS.A, short: null, speak: STATUS_LABELS.A, className };
    case 'P':
    case 'L':
    case 'H':
    case 'LV':
      return { letter: d.status, word: STATUS_LABELS[d.status], short: null, speak: STATUS_LABELS[d.status], className };
    case 'unmarked':
      return { letter: '·', word: 'Not marked yet', short: null, speak: 'Not marked yet', className };
    case 'holiday':
      return { letter: null, word: d.note ?? 'Holiday', short: 'Hol', speak: `Holiday: ${d.note ?? 'Holiday'}`, className };
    case 'off':
      return { letter: null, word: d.note ?? 'Weekly off', short: 'Off', speak: d.note ?? 'Weekly off', className };
    default:
      return { letter: null, word: '', short: null, speak: 'No attendance for this day', className };
  }
}

function ChildCalendar({ child }: { child: ParentChildAttendanceDto }) {
  const [month, setMonth] = useState<string | undefined>(undefined);
  const { data, isLoading, isFetching, error, refetch } = useGetParentCalendarQuery({ studentId: child.id, ...(month ? { month } : {}) });
  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
      {data && <CalendarCard child={child} cal={data} busy={isFetching} onMonth={setMonth} />}
    </QueryState>
  );
}

function CalendarCard({ child, cal, busy, onMonth }: { child: ParentChildAttendanceDto; cal: ParentCalendarDto; busy: boolean; onMonth: (m: string) => void }) {
  const cells: (ParentCalendarDayDto | null)[] = [...Array.from({ length: cal.firstWeekday }, () => null), ...cal.days];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  const holidays = cal.days.filter((d) => d.status === 'holiday');
  const title = cal.month ? monthLabel(cal.month) : cal.label;
  return (
    <Card padded={false} aria-label={`Attendance of ${child.name} in ${title}`} className={cn(busy && styles.busy)}>
      <div className={cn(styles.stack, styles.calPad)}>
        <div className={styles.monthNav}>
          <IconButton variant="secondary" label="Previous month" icon={<ChevronLeft size={20} />} disabled={!cal.prev} onClick={() => cal.prev && onMonth(cal.prev)} />
          <h2 className={styles.monthTitle} aria-live="polite" aria-atomic="true">
            {title}
          </h2>
          <IconButton variant="secondary" label="Next month" icon={<ChevronRight size={20} />} disabled={!cal.next} onClick={() => cal.next && onMonth(cal.next)} />
        </div>
        <ul className={styles.legend} aria-label="Legend">
          {(['P', 'A', 'L', 'H', 'LV'] as const).map((s) => (
            <li key={s}>
              <span className={cn(styles.swatch, STATE_CLASS[s])} aria-hidden="true">
                {s}
              </span>
              {STATUS_LABELS[s]}
            </li>
          ))}
          <li>
            <span className={cn(styles.swatch, styles.stateA, styles.stateExplained)} aria-hidden="true">
              A
            </span>
            Absent (explained)
          </li>
          <li>
            <span className={cn(styles.swatch, STATE_CLASS.unmarked)} aria-hidden="true">
              ·
            </span>
            Not marked yet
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
          <caption className="sr-only">{`Attendance of ${child.name} in ${title}`}</caption>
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
                {week.map((d, i) => (d ? <DayCell key={d.date} day={d} /> : <td key={`blank-${w}-${i}`} className={cn(styles.cell, styles.cellEmpty)} aria-hidden="true" />))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {holidays.length > 0 && (
        <div className={cn(styles.stack, styles.calPad)}>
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

function DayCell({ day }: { day: ParentCalendarDayDto }) {
  const v = visualOf(day);
  return (
    <td className={styles.cell} title={day.note ?? undefined}>
      <div className={cn(styles.inner, v.className)}>
        <span className={styles.dayNum} aria-hidden="true">
          {day.day}
        </span>
        {v.letter && (
          <span className={styles.letter} aria-hidden="true">
            {v.letter}
          </span>
        )}
        {v.short && (
          <span className={styles.short} aria-hidden="true">
            {v.short}
          </span>
        )}
        {v.word && (
          <span className={styles.word} aria-hidden="true">
            {v.word}
          </span>
        )}
        <span className="sr-only">{`${dateLabel(day.date)}: ${v.speak}`}</span>
      </div>
    </td>
  );
}
