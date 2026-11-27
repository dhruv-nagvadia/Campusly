import { CalendarOff, ChevronLeft, ChevronRight, Clock, Download } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { CalendarAwayDto, LeaveCalendarDto } from '@/api/dto/leave';
import { useGetLeaveCalendarQuery } from '@/api/endpoints/leave';
import { QueryState } from '@/components/layout/QueryState';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  IconButton,
  Modal,
  PageHeader,
  Select,
} from '@/components/ui';
import { addDaysIso, addMonthsIso, daysBetween, weekdayOf } from '@/domain/academic';
import { dateText, daysText } from '@/domain/leave';
import { MONTH_NAMES } from '@/domain/school';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { downloadText } from '@/features/staff/importFile';
import { istDay } from '@/features/fees/parts/today';
import { LeaveDetailDrawer } from '../parts/LeaveDetailDrawer';
import { daysLabel, LeaveStatusBadge, rangeText } from '../leaveUi';
import shared from '../leave.module.css';
import styles from '../calendar.module.css';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const EMPTY_MONTH = 'Nobody is on leave this month.';
const MAX_CHIPS = 3;

const monthLabel = (month: string): string =>
  `${MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? ''} ${month.slice(0, 4)}`;
const dayLabel = (date: string): string =>
  `${WEEKDAYS[weekdayOf(date)] ?? ''} ${Number(date.slice(8, 10))} ${(MONTH_NAMES[Number(date.slice(5, 7)) - 1] ?? '').slice(0, 3)}`;
const partText = (a: CalendarAwayDto): string =>
  a.half === 'first' ? 'First half' : a.half === 'second' ? 'Second half' : 'Full day';
/** The server labels a plain weekly off "Weekly off" or "2nd Saturday"; anything else is a holiday name. */
const isWeeklyOff = (label: string): boolean =>
  label === 'Weekly off' || /^\d(st|nd|rd|th) Saturday$/.test(label);

interface Day {
  date: string;
  num: number;
  off: string | null;
  holiday: boolean;
  away: CalendarAwayDto[];
}

function buildDays(data: LeaveCalendarDto): Day[] {
  const first = `${data.month}-01`;
  const count = daysBetween(first, addMonthsIso(first, 1));
  const off = new Map(data.offDays.map((o) => [o.date, o.label]));
  return Array.from({ length: count }, (_, i) => {
    const date = addDaysIso(first, i);
    const label = off.get(date) ?? null;
    return {
      date,
      num: i + 1,
      off: label,
      holiday: label !== null && !isWeeklyOff(label),
      away: data.away.filter((a) => a.from <= date && a.to >= date),
    };
  });
}

const csvCell = (v: string | number): string =>
  /[",\r\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
function awayCsv(data: LeaveCalendarDto): string {
  const lines = [['Name', 'Designation', 'From', 'To', 'Days', 'Part', 'Status', 'Type'].join(',')];
  for (const a of data.away)
    lines.push(
      [
        a.name,
        a.designation,
        a.from,
        a.to,
        a.days,
        partText(a),
        a.pending ? 'Pending' : 'Approved',
        a.typeCode ?? '',
      ]
        .map(csvCell)
        .join(','),
    );
  return `${lines.join('\n')}\n`;
}

/** Flow 13a, screen 5: who is away this month, with holidays and weekly offs. Reasons and pending leave only for approvers and HR. */
export function LeaveCalendarPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Leave calendar');
  const [params, setParams] = useSearchParams();
  const month = params.get('month') ?? '';
  const department = params.get('department') ?? '';
  const open = params.get('open');
  const { data, isLoading, isFetching, error, refetch } = useGetLeaveCalendarQuery({
    schoolId,
    ...(/^\d{4}-\d{2}$/.test(month) ? { month } : {}),
    ...(department ? { departmentId: department } : {}),
  });

  const change = (key: string, value: string | null) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  const goMonth = (m: string) => change('month', m === istDay().slice(0, 7) ? null : m);

  return (
    <div className={shared.page}>
      <PageHeader
        title="Leave calendar"
        subtitle="See who is away and which days are holidays or weekly offs."
        actions={
          <>
            {data?.can.reasons && (
              <Button
                variant="secondary"
                iconLeft={<Download size={16} aria-hidden="true" />}
                disabled={data.away.length === 0}
                onClick={() => downloadText(`leave-calendar-${data.month}.csv`, awayCsv(data))}
              >
                Export CSV
              </Button>
            )}
            <ButtonLink variant="secondary" to={`/schools/${schoolId}/leave`}>
              My leave
            </ButtonLink>
          </>
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && (
          <div className={cn(shared.page, isFetching && styles.busy)} aria-busy={isFetching}>
            <Card>
              <div className={styles.toolbar}>
                <div className={styles.monthNav}>
                  <IconButton
                    variant="secondary"
                    label="Previous month"
                    icon={<ChevronLeft size={20} />}
                    onClick={() => goMonth(addMonthsIso(`${data.month}-01`, -1).slice(0, 7))}
                  />
                  <h2 className={styles.monthTitle} aria-live="polite" aria-atomic="true">
                    {monthLabel(data.month)}
                  </h2>
                  <IconButton
                    variant="secondary"
                    label="Next month"
                    icon={<ChevronRight size={20} />}
                    onClick={() => goMonth(addMonthsIso(`${data.month}-01`, 1).slice(0, 7))}
                  />
                  <Button
                    variant="secondary"
                    disabled={data.month === istDay().slice(0, 7)}
                    onClick={() => goMonth(istDay().slice(0, 7))}
                  >
                    This month
                  </Button>
                </div>
                {data.can.reasons && (
                  <Select
                    className={styles.filter}
                    label="Department"
                    value={data.departmentId ?? ''}
                    onChange={(e) => change('department', e.target.value || null)}
                    options={[
                      { value: '', label: 'All departments' },
                      ...data.departments.map((d) => ({ value: d.id, label: d.name })),
                    ]}
                  />
                )}
              </div>
            </Card>
            {!data.can.reasons && (
              <p className={styles.note}>
                You see the names and dates of people in your own department. The type of leave and
                pending requests are shown to approvers and HR only.
              </p>
            )}
            <ul className={styles.legend} aria-label="Legend">
              <li>
                <span className={cn(styles.swatch, styles.swatchOff)} aria-hidden="true" />
                Weekly off
              </li>
              <li>
                <span className={cn(styles.swatch, styles.swatchHoliday)} aria-hidden="true" />
                Holiday
              </li>
              <li>
                <span className={cn(styles.swatch, styles.swatchAway)} aria-hidden="true" />
                Away (approved)
              </li>
              {data.can.reasons && (
                <li>
                  <span className={cn(styles.swatch, styles.swatchPending)} aria-hidden="true" />
                  Pending (dashed)
                </li>
              )}
              <li>
                <span className={cn(styles.swatch, styles.swatchToday)} aria-hidden="true" />
                Today
              </li>
            </ul>
            <MonthView data={data} />
            <AwayList data={data} onOpen={(id) => change('open', id)} />
          </div>
        )}
      </QueryState>
      <LeaveDetailDrawer schoolId={schoolId} id={open} onClose={() => change('open', null)} />
    </div>
  );
}

/* ---------- the month: grid from 640, list by date on phones ---------- */

function MonthView({ data }: { data: LeaveCalendarDto }) {
  const days = buildDays(data);
  const today = istDay();
  const [more, setMore] = useState<Day | null>(null);
  const lead = weekdayOf(`${data.month}-01`);
  const cells: (Day | null)[] = [...Array.from({ length: lead }, () => null), ...days];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  const agenda = days.filter((d) => d.away.length > 0 || d.holiday);

  return (
    <Card padded={false} aria-label={`Leave in ${monthLabel(data.month)}`}>
      <div className={styles.gridOnly}>
        <div className={styles.gridScroll}>
          <table className={styles.table}>
            <caption className="sr-only">{`Staff away in ${monthLabel(data.month)}`}</caption>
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
                    d ? (
                      <td
                        key={d.date}
                        aria-current={d.date === today ? 'date' : undefined}
                        className={cn(
                          styles.cell,
                          d.holiday ? styles.cellHoliday : d.off && styles.cellOff,
                          d.date === today && styles.cellToday,
                        )}
                      >
                        <div className={styles.dayHead}>
                          <span className={styles.dayNum} aria-hidden="true">
                            {d.num}
                          </span>
                          <span className="sr-only">{`${WEEKDAYS_LONG[weekdayOf(d.date)] ?? ''} ${d.num} ${MONTH_NAMES[Number(d.date.slice(5, 7)) - 1] ?? ''}${d.date === today ? ', today' : ''}${d.off ? `, ${d.holiday ? 'holiday: ' : ''}${d.off}` : ''}`}</span>
                          {d.off && (
                            <span className={styles.offLabel} aria-hidden="true">
                              {d.off}
                            </span>
                          )}
                        </div>
                        {d.away.length > 0 && (
                          <ul className={styles.chipList}>
                            {d.away
                              .slice(0, d.away.length > MAX_CHIPS ? MAX_CHIPS - 1 : MAX_CHIPS)
                              .map((a) => (
                                <li
                                  key={`${a.staffId}-${a.from}`}
                                  className={cn(styles.chip, a.pending && styles.chipPending)}
                                  title={`${a.name}, ${partText(a)}${a.pending ? ', Pending' : ''}`}
                                >
                                  <span className={styles.chipName}>{a.name}</span>
                                  <span className={styles.chipMeta}>
                                    {a.pending ? `${partText(a)}, Pending` : partText(a)}
                                  </span>
                                </li>
                              ))}
                            {d.away.length > MAX_CHIPS && (
                              <li>
                                <button
                                  type="button"
                                  className={styles.more}
                                  onClick={() => setMore(d)}
                                >
                                  {`+${d.away.length - (MAX_CHIPS - 1)} more`}
                                  <span className="sr-only">{` on ${dateText(d.date)}`}</span>
                                </button>
                              </li>
                            )}
                          </ul>
                        )}
                      </td>
                    ) : (
                      <td
                        key={`blank-${w}-${i}`}
                        className={cn(styles.cell, styles.cellEmpty)}
                        aria-hidden="true"
                      />
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className={styles.listOnly}>
        {agenda.length === 0 ? (
          <p className={cn(styles.note, shared.toolbar)}>{EMPTY_MONTH}</p>
        ) : (
          <ol className={styles.agenda} aria-label={`Leave by date in ${monthLabel(data.month)}`}>
            {agenda.map((d) => (
              <li key={d.date} className={styles.agendaDay}>
                <h3 className={styles.agendaHead}>
                  {dayLabel(d.date)}
                  {d.date === today && <Badge tone="accent">Today</Badge>}
                  {d.off && <Badge tone={d.holiday ? 'danger' : 'neutral'}>{d.off}</Badge>}
                </h3>
                {d.away.length > 0 && <PeopleList people={d.away} className={styles.people} />}
              </li>
            ))}
          </ol>
        )}
      </div>

      <Modal
        open={more !== null}
        onClose={() => setMore(null)}
        title={more ? `Away on ${dateText(more.date)}` : 'Away'}
        description={more ? `${more.away.length} people are away.` : undefined}
        footer={
          <Button variant="secondary" onClick={() => setMore(null)}>
            Close
          </Button>
        }
      >
        {more && <PeopleList people={more.away} className={styles.modalList} />}
      </Modal>
    </Card>
  );
}

function PeopleList({ people, className }: { people: CalendarAwayDto[]; className?: string | undefined }) {
  return (
    <ul className={className}>
      {people.map((a) => (
        <li
          key={`${a.staffId}-${a.from}`}
          className={cn(styles.person, a.pending && styles.personPending)}
        >
          <span className={styles.personName}>{a.name}</span>
          <span className={styles.personMeta}>
            <span>{a.designation}</span>
            <span>{partText(a)}</span>
            {a.pending && (
              <Badge tone="info">
                <Clock size={12} aria-hidden="true" /> Pending
              </Badge>
            )}
            {a.typeCode && <Badge>{a.typeCode}</Badge>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ---------- away this month ---------- */

function AwayList({ data, onOpen }: { data: LeaveCalendarDto; onOpen: (id: string) => void }) {
  return (
    <Card title="Away this month" padded={false}>
      {data.away.length === 0 ? (
        <EmptyState icon={CalendarOff} title={EMPTY_MONTH}>
          {data.can.reasons
            ? 'Approved and pending leave in the month you picked shows here.'
            : 'Approved leave of your department shows here.'}
        </EmptyState>
      ) : (
        <ul className={shared.list}>
          {data.away.map((a) => (
            <li key={`${a.staffId}-${a.from}`} className={shared.row}>
              <div className={shared.rowInfo}>
                <p className={shared.rowTitle}>{a.name}</p>
                <span className={shared.small}>{a.designation}</span>
                <span className={shared.muted}>
                  {rangeText(a.from, a.to)} (
                  {a.half === 'none'
                    ? daysText(a.days)
                    : `${daysLabel(a.days)}, ${partText(a).toLowerCase()}`}
                  )
                </span>
              </div>
              <div className={shared.rowSide}>
                {data.can.reasons && (
                  <LeaveStatusBadge status={a.pending ? 'Pending' : 'Approved'} />
                )}
                {a.typeCode && <Badge>{a.typeCode}</Badge>}
                {a.applicationId && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => onOpen(a.applicationId as string)}
                  >
                    View
                    <span className="sr-only">{` leave of ${a.name}`}</span>
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
