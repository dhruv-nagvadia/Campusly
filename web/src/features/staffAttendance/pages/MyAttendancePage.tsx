import { ChevronLeft, ChevronRight, UserX } from 'lucide-react';
import { useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { MyAttendanceDto, MyDayDto, MyTotalsDto, RegRowDto } from '@/api/dto/staffAttendance';
import { useGetMyAttendanceQuery } from '@/api/endpoints/staffAttendance';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, EmptyState, IconButton, PageHeader } from '@/components/ui';
import { dateLabel } from '@/domain/attendance';
import { MONTH_LOCKED_TEXT, monthOf, regProblem, type DayStatus } from '@/domain/staffAttendance';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { DayDetailDrawer } from '../parts/DayDetailDrawer';
import { MissedPunchDrawer } from '../parts/MissedPunchDrawer';
import { PunchCardBody } from '../parts/PunchCardBody';
import { RegStatusChip, countText, timeText } from '../myAttendanceUi';
import styles from '../myAttendance.module.css';

const MONTH_RE = /^\d{4}-\d{2}$/;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The colour class of a day (the code and the word are always there too). */
const STATUS_CLASS: Record<DayStatus, string | undefined> = {
  Present: styles.stP,
  Late: styles.stL,
  'Half day': styles.stL,
  'Not punched': styles.stA,
  Absent: styles.stA,
  'On leave': styles.stLV,
  'Leave pending': styles.stLV,
  'On duty': styles.stLV,
  'Not yet': undefined,
  'No shift': undefined,
};

const LEGEND: { code: string; word: string; cls: string | undefined }[] = [
  { code: 'P', word: 'Present', cls: styles.stP },
  { code: 'L', word: 'Late', cls: styles.stL },
  { code: 'H', word: 'Half day', cls: styles.stL },
  { code: 'A', word: 'Absent', cls: styles.stA },
  { code: 'NP', word: 'Not punched', cls: styles.stA },
  { code: 'LV', word: 'On leave', cls: styles.stLV },
  { code: 'LP', word: 'Leave pending', cls: styles.stLV },
  { code: 'OD', word: 'On duty', cls: styles.stLV },
  { code: 'WO', word: 'Weekly off', cls: styles.kindOff },
  { code: 'HO', word: 'Holiday', cls: styles.kindHoliday },
];

/** Flow 13d, screen D1: my punch card, my month, my totals and my missed punch requests. */
export function MyAttendancePage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('My attendance');
  const [params, setParams] = useSearchParams();
  const raw = params.get('month');
  const month = raw && MONTH_RE.test(raw) ? raw : undefined;
  const [openDate, setOpenDate] = useState<string | null>(null);
  const [missed, setMissed] = useState<{ date: string | null } | null>(null);

  const { data, isLoading, isFetching, error, refetch } = useGetMyAttendanceQuery({ schoolId, ...(month ? { month } : {}) });

  const goMonth = (m: string) =>
    setParams(
      (p) => {
        const out = new URLSearchParams(p);
        out.set('month', m);
        return out;
      },
      { replace: false },
    );

  const today = data?.today?.date ?? '';
  // The page button can only be asked when nothing in the running month stops a request; a day shows its own reason.
  const headerReason = data?.staff && today && monthOf(today) === data.month ? regProblem({ date: today, today, windowDays: data.regs.windowDays, usedThisMonth: data.regs.used, limit: data.regs.limit, locked: false, inTime: '09:00', outTime: null, working: true }) : null;
  const headerBlock = headerReason?.code === 'REG_LIMIT' ? headerReason.message : null;
  const day = data && openDate ? (data.days.find((d) => d.date === openDate) ?? null) : null;

  return (
    <div className={styles.page}>
      <PageHeader
        title="My attendance"
        subtitle="Punch in and out, see your month and send a missed punch."
        actions={
          data?.staff && (
            <Button variant="secondary" disabled={!!headerBlock} onClick={() => setMissed({ date: null })}>
              Missed punch
            </Button>
          )
        }
      />
      {headerBlock && <p className={styles.reasonLine}>{headerBlock}</p>}

      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={8}>
        {data &&
          (data.staff ? (
            <div className={cn(styles.page, isFetching && styles.busy)} aria-busy={isFetching}>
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
              {data.locked && <Alert tone="warning">{MONTH_LOCKED_TEXT(data.month)}</Alert>}
              {!data.campusSet && <Alert tone="info">The school has not set its campus location yet. Your punch cannot be checked until it does. Ask the Administrative Officer.</Alert>}
              {data.today && (
                <Card title="Today" actions={<span className={styles.small}>{data.today.dateText}</span>}>
                  <PunchCardBody schoolId={schoolId} card={data.today} />
                </Card>
              )}
              <MonthCard data={data} onMonth={goMonth} onOpenDay={setOpenDate} />
              <Totals totals={data.totals} />
              <Requests requests={data.requests} />
            </div>
          ) : (
            <EmptyState
              icon={UserX}
              title="You have no staff record in this school."
              actions={
                <ButtonLink to="/home" variant="secondary">
                  Back to Home
                </ButtonLink>
              }
            >
              My attendance is for people on the staff list. Ask HR if this looks wrong.
            </EmptyState>
          ))}
      </QueryState>

      {data && day && (
        <DayDetailDrawer
          day={day}
          my={data}
          onClose={() => setOpenDate(null)}
          onMissedPunch={(date) => {
            setOpenDate(null);
            setMissed({ date });
          }}
        />
      )}
      {data && missed && <MissedPunchDrawer schoolId={schoolId} my={data} date={missed.date} onClose={() => setMissed(null)} />}
    </div>
  );
}

/* ---------- the month ---------- */

function speak(d: MyDayDto, isToday: boolean): string {
  const parts = [`${dateLabel(d.date)}${isToday ? ' (today)' : ''}`];
  if (d.statusText) parts.push(d.statusText);
  else if (d.note) parts.push(d.note);
  if (d.inTime) parts.push(`In ${d.inTime}`);
  if (d.outTime) parts.push(`Out ${d.outTime}`);
  for (const f of d.flags) parts.push(f);
  if (d.regularisation) parts.push(`Missed punch ${d.regularisation.toLowerCase()}`);
  return parts.join(', ');
}

function dayClass(d: MyDayDto): string | undefined {
  if (d.kind === 'off') return styles.kindOff;
  if (d.kind === 'holiday') return styles.kindHoliday;
  return d.status ? STATUS_CLASS[d.status] : undefined;
}

function MonthCard({ data, onMonth, onOpenDay }: { data: MyAttendanceDto; onMonth: (m: string) => void; onOpenDay: (date: string) => void }) {
  const prevId = useId();
  const nextId = useId();
  const cells: (MyDayDto | null)[] = [...Array.from({ length: data.firstWeekday }, () => null), ...data.days];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  const today = data.today?.date ?? '';
  return (
    <Card padded={false} aria-label={`Attendance in ${data.monthText}`}>
      <div className={cn(styles.stack, styles.pad)}>
        <div className={styles.monthNav}>
          <IconButton variant="secondary" label="Previous month" icon={<ChevronLeft size={20} />} disabled={!data.prev} aria-describedby={data.prev ? undefined : prevId} onClick={() => data.prev && onMonth(data.prev)} />
          <h2 className={styles.monthTitle} aria-live="polite" aria-atomic="true">
            {data.monthText}
          </h2>
          <IconButton variant="secondary" label="Next month" icon={<ChevronRight size={20} />} disabled={!data.next} aria-describedby={data.next ? undefined : nextId} onClick={() => data.next && onMonth(data.next)} />
        </div>
        {!data.prev && (
          <p id={prevId} className={styles.small}>
            {`Attendance is kept from ${dateLabel(data.startsOn)}.`}
          </p>
        )}
        {!data.next && (
          <span id={nextId} className="sr-only">
            This is the current month.
          </span>
        )}
        <ul className={styles.legend} aria-label="Legend">
          {LEGEND.map((l) => (
            <li key={l.code}>
              <span className={cn(styles.swatch, l.cls)} aria-hidden="true">
                {l.code}
              </span>
              {l.word}
            </li>
          ))}
        </ul>
      </div>
      <div className={styles.gridScroll}>
        <table className={styles.table}>
          <caption className="sr-only">{`Attendance in ${data.monthText}`}</caption>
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
                {week.map((d, i) => (d ? <DayCell key={d.date} day={d} isToday={d.date === today} onOpen={onOpenDay} /> : <td key={`blank-${w}-${i}`} className={cn(styles.cell, styles.cellEmpty)} aria-hidden="true" />))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function DayCell({ day, isToday, onOpen }: { day: MyDayDto; isToday: boolean; onOpen: (date: string) => void }) {
  const pressable = day.kind === 'working' || day.kind === 'off' || day.kind === 'holiday';
  const marks = (
    <>
      <span className={styles.dayNum} aria-hidden="true">
        {day.day}
      </span>
      <span className={styles.code} aria-hidden="true">
        {day.code}
      </span>
      {day.leaveCode && (
        <span className={styles.sub} aria-hidden="true">
          {day.leaveCode}
        </span>
      )}
      {day.inTime && (
        <span className={styles.time} aria-hidden="true">
          {timeText(day.inTime)}
        </span>
      )}
      {(day.flags.length > 0 || day.regularisation) && (
        <span className={styles.marks} aria-hidden="true">
          {day.flags.length > 0 && <span>!</span>}
          {day.regularisation && <span>MP</span>}
        </span>
      )}
    </>
  );
  return (
    <td className={styles.cell}>
      {pressable ? (
        <button type="button" className={cn(styles.inner, styles.press, dayClass(day), isToday && styles.today)} aria-label={speak(day, isToday)} onClick={() => onOpen(day.date)}>
          {marks}
        </button>
      ) : (
        <div className={cn(styles.inner, styles.plain, isToday && styles.today)} role="group" aria-label={`${dateLabel(day.date)}${isToday ? ' (today)' : ''}, ${day.kind === 'future' ? 'not yet' : 'attendance not kept'}`}>
          <span className={styles.dayNum} aria-hidden="true">
            {day.day}
          </span>
        </div>
      )}
    </td>
  );
}

/* ---------- totals ---------- */

function Totals({ totals }: { totals: MyTotalsDto }) {
  const tiles: { label: string; value: string; note?: string }[] = [
    { label: 'Present', value: countText(totals.present) },
    { label: 'Late', value: countText(totals.late) },
    { label: 'Half day', value: countText(totals.halfDay) },
    { label: 'Absent', value: countText(totals.absent) },
    { label: 'Not punched', value: countText(totals.notPunched) },
    { label: 'On duty', value: countText(totals.onDuty) },
    ...totals.leave.map((l) => ({ label: `${l.code} leave`, value: countText(l.days), note: l.days === 1 ? 'day' : 'days' })),
    { label: 'Without pay', value: countText(totals.lwp), note: 'days' },
    { label: 'Late marks', value: countText(totals.lateMarks) },
    { label: 'Late deductions', value: countText(totals.lateDeductions), note: 'each is half a day' },
  ];
  return (
    <Card title="This month in numbers">
      <ul className={styles.tiles} aria-label="Totals for the month">
        {tiles.map((t) => (
          <li key={t.label} className={styles.tile}>
            <span className={styles.tileLabel}>{t.label}</span>
            <span className={styles.tileValue}>{t.value}</span>
            {t.note && <span className={styles.tileNote}>{t.note}</span>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ---------- my missed punch requests ---------- */

function Requests({ requests }: { requests: RegRowDto[] }) {
  return (
    <Card title="My missed punch requests">
      {requests.length === 0 ? (
        <p className={styles.muted}>You have not sent a missed punch.</p>
      ) : (
        <ul className={styles.requests}>
          {requests.map((r) => (
            <li key={r.id} className={styles.request}>
              <div className={styles.requestTop}>
                <span className={styles.requestTitle}>{r.dateText}</span>
                <RegStatusChip status={r.status} />
              </div>
              <p className={styles.requestLine}>{`In ${timeText(r.inTime)} · Out ${timeText(r.outTime)}`}</p>
              <p className={styles.requestLine}>{r.reason}</p>
              {r.requestNo && <span className={styles.small}>{r.requestNo}</span>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
