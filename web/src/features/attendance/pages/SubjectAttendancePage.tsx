import { CalendarOff, Download, Lock, Users } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import type { SubjectReportDto } from '@/api/dto/attendancePeriod';
import { errorMessage, isApiError } from '@/api/dto/common';
import { useGetSubjectReportQuery } from '@/api/endpoints/attendancePeriod';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, EmptyState, PageHeader, Select, TextField, useToast } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { istDay } from '@/features/fees/parts/today';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { downloadText } from '../../staff/importFile';
import { SubjectReportList } from '../parts/SubjectReportList';
import { subjectCsv } from '../parts/subjectCsv';
import { UnmarkedPeriods } from '../parts/UnmarkedPeriods';
import styles from '../subject.module.css';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const asDate = (v: string | null): string => (v !== null && DATE_RE.test(v) ? v : '');

/** Flow 13f, screen F4: how each child attends each subject in one period-wise division, and the periods nobody marked. */
export function SubjectAttendancePage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Subject-wise attendance');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const divisionId = params.get('divisionId') ?? '';
  const from = asDate(params.get('from'));
  const to = asDate(params.get('to'));
  const { data, isLoading, isFetching, error, refetch } = useGetSubjectReportQuery({
    schoolId,
    ...(divisionId ? { divisionId } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  });

  const go = (patch: { divisionId?: string; from?: string; to?: string }) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v);
          else next.delete(k);
        }
        return next;
      },
      { replace: true },
    );

  const showTable = !!data && !!data.divisionId && data.rows.length > 0 && data.subjects.length > 0;

  const exportCsv = () => {
    if (!data || !showTable) return;
    downloadText(`subject-attendance-${data.label ?? 'division'}-${data.from}-to-${data.to}.csv`, subjectCsv(data));
    toast(`Exported ${data.rows.length} ${data.rows.length === 1 ? 'student' : 'students'}.`);
  };

  const header = (
    <PageHeader
      title="Subject-wise attendance"
      subtitle="How each child attends each subject, in the days that have period registers."
      actions={
        <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} disabled={!showTable} onClick={exportCsv}>
          Export CSV
        </Button>
      }
    />
  );

  if (isApiError(error) && error.status === 403) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={Lock} title="You do not have access to subject-wise attendance.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={8}>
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
            {data.divisions.length === 0 ? (
              <EmptyState icon={Users} title="No class takes attendance period by period.">
                {data.note ?? 'Divisions appear here once the school switches a class group to period-wise attendance.'}
              </EmptyState>
            ) : (
              <>
                <Filters data={data} from={from} to={to} onChange={go} />
                <Body data={data} />
              </>
            )}
          </div>
        )}
      </QueryState>
    </div>
  );
}

/* ---------- filters ---------- */

function Filters({ data, from, to, onChange }: { data: SubjectReportDto; from: string; to: string; onChange: (p: { divisionId?: string; from?: string; to?: string }) => void }) {
  const today = istDay();
  // The boxes show what the user picked, else the dates the server chose.
  const fromValue = from || data.from;
  const toValue = to || data.to;
  return (
    <Card padded={false}>
      <div className={styles.filters}>
        <Select
          label="Division"
          value={data.divisionId ?? ''}
          onChange={(e) => onChange({ divisionId: e.target.value, from: fromValue, to: toValue })}
          options={[...(data.divisionId ? [] : [{ value: '', label: 'Choose a division' }]), ...data.divisions.map((d) => ({ value: d.id, label: d.label }))]}
        />
        <TextField
          label="From"
          type="date"
          value={fromValue}
          max={toValue < today ? toValue : today}
          onChange={(e) => {
            const v = e.target.value;
            if (DATE_RE.test(v) && v <= toValue && v <= today) onChange({ divisionId: data.divisionId ?? '', from: v, to: toValue });
          }}
          helper="The first day to count."
        />
        <TextField
          label="To"
          type="date"
          value={toValue}
          min={fromValue}
          max={today}
          onChange={(e) => {
            const v = e.target.value;
            if (DATE_RE.test(v) && v >= fromValue && v <= today) onChange({ divisionId: data.divisionId ?? '', from: fromValue, to: v });
          }}
          helper="The last day to count. Not in the future."
        />
      </div>
    </Card>
  );
}

/* ---------- the report, or the reason there is none ---------- */

function Body({ data }: { data: SubjectReportDto }) {
  const range = `${data.fromText} to ${data.toText}`;
  if (!data.divisionId) {
    return (
      <EmptyState icon={Users} title="Choose a division.">
        Pick a division above to see its subject-wise attendance.
      </EmptyState>
    );
  }
  if (data.note && (data.rows.length === 0 || data.subjects.length === 0)) {
    return (
      <EmptyState icon={CalendarOff} title="Nothing to show yet.">
        {data.note}
      </EmptyState>
    );
  }
  if (data.rows.length === 0) {
    return (
      <EmptyState icon={Users} title="This division has no students.">
        {`Students appear here once they are placed in ${data.label ?? 'the division'}.`}
      </EmptyState>
    );
  }
  if (data.subjects.length === 0) {
    return (
      <EmptyState icon={CalendarOff} title={`No period was marked between ${data.fromText} and ${data.toText}.`}>
        Change the dates above to look at other days.
      </EmptyState>
    );
  }
  return (
    <>
      <p className={styles.note}>
        {`${data.label ?? ''}: ${range}. ${data.periodDays} school ${data.periodDays === 1 ? 'day has' : 'days have'} period registers; only ${data.periodDays === 1 ? 'this day is' : 'these days are'} counted. Below means under ${data.minPercent} percent.`}
      </p>
      {data.note && <p className={styles.note}>{data.note}</p>}
      <SubjectReportList data={data} />
      <UnmarkedPeriods data={data} />
    </>
  );
}
