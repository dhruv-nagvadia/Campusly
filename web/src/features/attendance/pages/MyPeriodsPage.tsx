import { CalendarOff, ChevronLeft, ChevronRight, Layers, RotateCw } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import type { PeriodRole, PeriodRowDto, PeriodState, PeriodsDto } from '@/api/dto/attendancePeriod';
import { useGetMyPeriodsQuery } from '@/api/endpoints/attendancePeriod';
import { QueryState } from '@/components/layout/QueryState';
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  IconButton,
  PageHeader,
  Select,
  type BadgeTone,
} from '@/components/ui';
import { dateLabel } from '@/domain/attendance';
import { cn } from '@/lib/cn';
import { errorMessage } from '@/api/dto/common';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { periodPath } from '../periodUi';
import styles from '../periods.module.css';

const ROLE_TEXT: Record<PeriodRole, string> = {
  mine: 'Your period',
  cover: 'You are covering',
  office: 'Office',
};
const ROLE_TONE: Record<PeriodRole, BadgeTone> = {
  mine: 'accent',
  cover: 'info',
  office: 'neutral',
};
const STATE_TEXT: Record<PeriodState, string> = {
  upcoming: 'Upcoming',
  open: 'Open',
  marked: 'Marked',
  missed: 'Missed',
};
const STATE_TONE: Record<PeriodState, BadgeTone> = {
  upcoming: 'neutral',
  open: 'warning',
  marked: 'success',
  missed: 'danger',
};
const NOTHING_TEXT = 'No periods to mark on this day.';

/** Flow 13f, screen F2: the periods of a day that take attendance, in time order, each with one link to its register. */
export function MyPeriodsPage() {
  const { schoolId } = useSchoolArea();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') ?? undefined;
  const divisionId = params.get('divisionId') ?? undefined;
  useDocumentTitle('My periods');
  const { data, isFetching, error, refetch } = useGetMyPeriodsQuery({
    schoolId,
    ...(date ? { date } : {}),
    ...(divisionId ? { divisionId } : {}),
  });

  if (!data) {
    return (
      <div className={styles.page}>
        <PageHeader title="My periods" subtitle="Periods to mark today." />
        <QueryState loading={isFetching} error={error} retry={() => void refetch()} lines={6}>
          {null}
        </QueryState>
      </div>
    );
  }

  const setDate = (d: string) => setParams({ date: d, ...(divisionId ? { divisionId } : {}) });
  const setDivision = (id: string) =>
    setParams({ date: data.date, ...(id ? { divisionId: id } : {}) });

  return (
    <div className={styles.page}>
      <PageHeader
        title={data.office ? 'Period attendance' : 'My periods'}
        subtitle={`${data.dateText}${data.yearName ? ` · ${data.yearName}` : ''}`}
      />

      <div className={styles.toolbar}>
        <div className={styles.dateNav}>
          <IconButton
            label="Previous day"
            variant="secondary"
            icon={<ChevronLeft size={20} />}
            disabled={!data.prev || isFetching}
            onClick={() => data.prev && setDate(data.prev)}
          />
          <span className={styles.dateText}>{dateLabel(data.date)}</span>
          <IconButton
            label="Next day"
            variant="secondary"
            icon={<ChevronRight size={20} />}
            disabled={!data.next || isFetching}
            onClick={() => data.next && setDate(data.next)}
          />
        </div>
        {data.office && (
          <Select
            className={styles.filter}
            label="Division"
            value={data.divisionId ?? divisionId ?? ''}
            options={[
              { value: '', label: 'All divisions' },
              ...data.divisions.map((d) => ({ value: d.id, label: d.label })),
            ]}
            onChange={(e) => setDivision(e.target.value)}
          />
        )}
      </div>

      {error && (
        <Alert
          tone="danger"
          title="We could not refresh this"
          action={
            <Button
              variant="secondary"
              size="sm"
              iconLeft={<RotateCw size={14} aria-hidden="true" />}
              onClick={() => void refetch()}
            >
              Try again
            </Button>
          }
        >
          {errorMessage(error)}
        </Alert>
      )}

      <Body schoolId={schoolId} data={data} fetching={isFetching} />
    </div>
  );
}

function Body({
  schoolId,
  data,
  fetching,
}: {
  schoolId: string;
  data: PeriodsDto;
  fetching: boolean;
}) {
  if (data.noSchool) {
    return (
      <Card>
        <EmptyState
          icon={CalendarOff}
          title={`No school on ${dateLabel(data.date)}: ${data.noSchool}.`}
        >
          Attendance is not taken on a day without school.
        </EmptyState>
      </Card>
    );
  }
  if (data.periods.length === 0) {
    const filtered = data.office && !!data.divisionId;
    return (
      <Card>
        <EmptyState
          icon={Layers}
          title={data.note ?? (filtered ? 'No period of this division on this day.' : NOTHING_TEXT)}
        >
          {data.note
            ? undefined
            : 'Periods appear here when the school takes attendance period by period.'}
        </EmptyState>
      </Card>
    );
  }
  return (
    <>
      {data.note && <Alert tone="info">{data.note}</Alert>}
      <ul
        className={cn(styles.list, fetching && styles.dim)}
        aria-label="Periods"
        aria-busy={fetching || undefined}
      >
        {data.periods.map((p) => (
          <PeriodRow key={`${p.divisionId}|${p.slot}`} schoolId={schoolId} date={data.date} p={p} />
        ))}
      </ul>
    </>
  );
}

/** "37 present, 2 absent, 1 late, 1 on leave": late counts as present, zero parts are left out. */
function countsText(c: NonNullable<PeriodRowDto['counts']>): string {
  const parts = [`${c.total - c.absent - c.leave} present`, `${c.absent} absent`];
  if (c.late > 0) parts.push(`${c.late} late`);
  if (c.leave > 0) parts.push(`${c.leave} on leave`);
  return parts.join(', ');
}

function teacherText(p: PeriodRowDto): string {
  if (p.coveredBy)
    return `Covered by ${p.coveredBy}${p.teacherName ? `, for ${p.teacherName}` : ''}`;
  return p.teacherName ? `Teacher: ${p.teacherName}` : 'No teacher in the timetable';
}

function PeriodRow({ schoolId, date, p }: { schoolId: string; date: string; p: PeriodRowDto }) {
  const marked = p.state === 'marked';
  const action = p.canMark ? (marked ? 'Open' : 'Mark') : 'View';
  const what = `${p.label} ${p.slot}`;
  return (
    <li className={styles.row} aria-label={`${what}, ${p.subjectName}, ${p.start} to ${p.end}`}>
      <div className={styles.time}>
        <span>{`${p.start} to ${p.end}`}</span>
        <span className={styles.slot}>{p.slot}</span>
      </div>
      <div className={styles.main}>
        <h2 className={styles.title}>{`${p.label} · ${p.subjectName}`}</h2>
        <p className={styles.line}>{teacherText(p)}</p>
        <ul className={styles.chips} aria-label="Period status">
          <li>
            <Badge tone={ROLE_TONE[p.role]}>{ROLE_TEXT[p.role]}</Badge>
          </li>
          <li>
            <Badge tone={STATE_TONE[p.state]}>{STATE_TEXT[p.state]}</Badge>
          </li>
        </ul>
        {marked && p.counts && <p className={styles.counts}>{countsText(p.counts)}</p>}
        {marked && p.markedBy && (
          <p
            className={styles.line}
          >{`Marked by ${p.markedBy}${p.markedAt ? ` at ${p.markedAt}` : ''}`}</p>
        )}
        {p.first && <p className={styles.line}>First period: also marks the day.</p>}
        {p.reason && !p.canMark && <p className={styles.reason}>{p.reason}</p>}
      </div>
      <div className={styles.action}>
        <ButtonLink
          to={periodPath(schoolId, p.divisionId, p.slot, date)}
          variant={action === 'Mark' ? 'primary' : 'secondary'}
        >
          {action}
          <span className="sr-only">{` ${what}`}</span>
        </ButtonLink>
      </div>
    </li>
  );
}
