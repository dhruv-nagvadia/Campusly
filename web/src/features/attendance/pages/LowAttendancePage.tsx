import { Download, ThumbsUp } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import type { LowDto, LowRowDto } from '@/api/dto/attendanceLeave';
import { errorMessage } from '@/api/dto/common';
import {
  useExportLowAttendanceMutation,
  useGetLowAttendanceQuery,
} from '@/api/endpoints/attendanceLeave';
import { QueryState } from '@/components/layout/QueryState';
import {
  Button,
  Card,
  DataTable,
  EmptyState,
  PageHeader,
  Select,
  useToast,
  type Column,
} from '@/components/ui';
import { ATT_STATE_LABELS } from '@/domain/attendance';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { downloadText } from '../../staff/importFile';
import { AttStateBadge } from '../attendanceUi';
import { LowExplained } from '../parts/LowExplained';
import { lowCsv } from '../parts/lowCsv';
import styles from '../low.module.css';

type StateFilter = '' | 'below' | 'watch';
const isState = (v: string | null): v is 'below' | 'watch' => v === 'below' || v === 'watch';

const num = (n: number): string => String(n);

/** Flow 13c, screen C6: the children who are Below or on Watch, with what the school needs for a shortage case. */
export function LowAttendancePage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Low attendance');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const classId = params.get('classId') ?? '';
  const divisionId = params.get('divisionId') ?? '';
  const stateParam = params.get('state');
  const state: StateFilter = isState(stateParam) ? stateParam : '';
  const { data, isLoading, isFetching, error, refetch } = useGetLowAttendanceQuery({
    schoolId,
    ...(classId ? { classId } : {}),
    ...(divisionId ? { divisionId } : {}),
  });
  const [exportRows, { isLoading: exporting }] = useExportLowAttendanceMutation();

  const go = (patch: { classId?: string; divisionId?: string; state?: string }) =>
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

  const matches = (r: LowRowDto) => state === '' || r.state === state;
  const rows = (data?.rows ?? []).filter(matches);

  const exportCsv = async () => {
    try {
      const r = await exportRows({
        schoolId,
        ...(classId ? { classId } : {}),
        ...(divisionId ? { divisionId } : {}),
      }).unwrap();
      const out = r.rows.filter(matches);
      downloadText(r.fileName, lowCsv(out));
      toast(`Exported ${out.length} ${out.length === 1 ? 'child' : 'children'}.`);
    } catch (err) {
      toast(errorMessage(err), 'danger');
    }
  };

  return (
    <div className={styles.page}>
      <PageHeader
        title="Low attendance"
        subtitle="Children who are Below the school minimum or on Watch, with what is needed for a shortage case."
        actions={
          data?.canExport ? (
            <Button
              variant="secondary"
              iconLeft={<Download size={16} aria-hidden="true" />}
              loading={exporting}
              disabled={rows.length === 0}
              onClick={() => void exportCsv()}
            >
              Export shortage worksheet
            </Button>
          ) : undefined
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <div className={cn(styles.stack, isFetching && styles.busy)} aria-busy={isFetching}>
            <Filters
              data={data}
              classId={classId}
              divisionId={divisionId}
              state={state}
              onChange={go}
            />
            <p className={styles.note}>
              {`Below means under ${data.minPercent} percent. Watch means under ${data.warnPercent} percent. A state shows after ${data.minDays} marked days. Explained days stay Absent and count in the percent.`}
            </p>
            {rows.length === 0 ? (
              <EmptyState icon={ThumbsUp} title="No child is below the limit.">
                {classId || divisionId || state
                  ? 'Change or clear the filters to see more children.'
                  : 'Children appear here when their attendance falls under the limit.'}
              </EmptyState>
            ) : (
              <List data={data} rows={rows} />
            )}
          </div>
        )}
      </QueryState>
    </div>
  );
}

/* ---------- filters ---------- */

function Filters({
  data,
  classId,
  divisionId,
  state,
  onChange,
}: {
  data: LowDto;
  classId: string;
  divisionId: string;
  state: StateFilter;
  onChange: (p: { classId?: string; divisionId?: string; state?: string }) => void;
}) {
  const divisions = data.divisions.filter((d) => !classId || d.classId === classId);
  return (
    <Card padded={false}>
      <div className={styles.filters}>
        <Select
          label="Class"
          value={classId}
          onChange={(e) => onChange({ classId: e.target.value, divisionId: '' })}
          options={[
            { value: '', label: 'All classes' },
            ...data.classes.map((c) => ({ value: c.id, label: c.label })),
          ]}
        />
        <Select
          label="Division"
          value={divisionId}
          onChange={(e) => onChange({ divisionId: e.target.value })}
          options={[
            { value: '', label: 'All divisions' },
            ...divisions.map((d) => ({ value: d.id, label: d.label })),
          ]}
        />
        <Select
          label="State"
          value={state}
          onChange={(e) => onChange({ state: e.target.value })}
          options={[
            { value: '', label: 'Below and Watch' },
            { value: 'below', label: ATT_STATE_LABELS.below },
            { value: 'watch', label: ATT_STATE_LABELS.watch },
          ]}
        />
        <div className={styles.asOf}>
          <span className={styles.asOfLabel}>As of</span>
          <span className={styles.asOfValue}>{data.asOfText}</span>
        </div>
      </div>
    </Card>
  );
}

/* ---------- table from a wide container, cards below ---------- */

function List({ data, rows }: { data: LowDto; rows: LowRowDto[] }) {
  const columns: Column<LowRowDto>[] = [
    {
      key: 'student',
      header: 'Student',
      cell: (r) => (
        <span className={styles.cellName}>
          <strong>{r.name}</strong>
          <span className={styles.small}>{r.admissionNo}</span>
        </span>
      ),
    },
    { key: 'division', header: 'Division', cell: (r) => r.divisionLabel },
    {
      key: 'marked',
      header: 'Marked days',
      align: 'right',
      cell: (r) => <span className={styles.num}>{num(r.marked)}</span>,
    },
    {
      key: 'present',
      header: 'Present equivalent',
      align: 'right',
      cell: (r) => <span className={styles.num}>{num(r.presentEquivalent)}</span>,
    },
    {
      key: 'percent',
      header: 'Percent',
      align: 'right',
      cell: (r) => <strong className={styles.num}>{r.percent}</strong>,
    },
    { key: 'state', header: 'State', cell: (r) => <AttStateBadge state={r.state} /> },
    { key: 'miss', header: 'Days that can still be missed', cell: (r) => r.missText },
    {
      key: 'absent',
      header: 'Absent days',
      align: 'right',
      cell: (r) => <span className={styles.num}>{num(r.absent)}</span>,
    },
    { key: 'explained', header: 'Explained days', cell: (r) => <LowExplained row={r} /> },
  ];

  return (
    <Card
      padded={false}
      title={`${rows.length} ${rows.length === 1 ? 'child' : 'children'}, as of ${data.asOfText}`}
    >
      <div className={styles.switcher}>
        <div className={styles.tableWide}>
          <DataTable
            caption={`Low attendance as of ${data.asOfText}`}
            columns={columns}
            rows={rows}
            rowKey={(r) => r.studentId}
          />
        </div>
        <ul className={styles.cardsNarrow} aria-label={`Low attendance as of ${data.asOfText}`}>
          {rows.map((r) => (
            <li key={r.studentId} className={styles.itemCard}>
              <div className={styles.itemHead}>
                <span className={styles.cellName}>
                  <strong>{r.name}</strong>
                  <span className={styles.small}>{`${r.divisionLabel} · ${r.admissionNo}`}</span>
                </span>
                <AttStateBadge state={r.state} />
              </div>
              <ul className={styles.countGrid}>
                {(
                  [
                    ['Percent', r.percent],
                    ['Marked days', num(r.marked)],
                    ['Absent days', num(r.absent)],
                  ] as const
                ).map(([label, value]) => (
                  <li key={label} className={styles.countTile}>
                    <span className={styles.small}>{label}</span>
                    <span className={styles.countValue}>{value}</span>
                  </li>
                ))}
              </ul>
              <span className={styles.note}>{r.missText}</span>
              <LowExplained row={r} />
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
