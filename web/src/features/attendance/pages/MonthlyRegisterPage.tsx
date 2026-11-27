import { CalendarOff, ChevronLeft, ChevronRight, Download, Printer, Users } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import type { MonthlyDto, MonthlyRowDto } from '@/api/dto/attendance';
import { useGetMonthlyQuery } from '@/api/endpoints/attendance';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, EmptyState, IconButton, PageHeader, Select, useToast } from '@/components/ui';
import { ATT_STATE_LABELS } from '@/domain/attendance';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { downloadText } from '../../staff/importFile';
import { AttStateBadge, registerPath } from '../attendanceUi';
import styles from '../monthly.module.css';

const MONTH_RE = /^\d{4}-\d{2}$/;

/** What a cell letter means, in words (the grid never relies on colour alone). */
const CELL_WORDS: Record<string, string> = { '': 'Present', A: 'Absent', L: 'Late', H: 'Half day', LV: 'Leave', '·': 'Not marked', '-': 'Not enrolled' };
const CELL_CLASS: Record<string, string | undefined> = { A: styles.absent, L: styles.late, H: styles.half, LV: styles.leave, '·': styles.unmarked };
/** The same states as plain words in the file. */
const CSV_WORDS: Record<string, string> = { '': 'P', A: 'A', L: 'L', H: 'H', LV: 'LV', '·': 'Not marked', '-': 'Not enrolled' };

const csvCell = (value: string): string => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
/** A name that starts like a formula is kept as text when the file opens in a spreadsheet. */
const csvText = (value: string): string => csvCell(/^[=+\-@]/.test(value) ? `'${value}` : value);

const sum = (rows: MonthlyRowDto[], pick: (r: MonthlyRowDto) => number): number => rows.reduce((n, r) => n + pick(r), 0);

function csvOf(data: MonthlyDto): string {
  const head = ['Roll', 'Name', ...data.days.map((d) => d.date), 'Absent in month', 'Late', 'Half', 'Leave', 'Year %', 'State'];
  const lines = data.rows.map((r) =>
    [
      r.roll === null ? '' : String(r.roll),
      csvText(r.name),
      ...data.days.map((_, i) => csvCell(CSV_WORDS[r.cells[i] ?? ''] ?? r.cells[i] ?? '')),
      String(r.absent),
      String(r.late),
      String(r.half),
      String(r.leave),
      csvCell(r.yearPercent),
      r.state ? ATT_STATE_LABELS[r.state] : '',
    ].join(','),
  );
  // The byte order mark lets a spreadsheet read the dash of an empty percent as text, not as garbled characters.
  return `${String.fromCharCode(0xfeff)}${[head.map(csvCell).join(','), ...lines].join('\n')}\n`;
}

/** Flow 13b, screen B6: the paper-register view of a month for one division, with each child's percent for the year; prints on A4 landscape. */
export function MonthlyRegisterPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Monthly register');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const divisionId = params.get('divisionId') ?? '';
  const asked = params.get('month') ?? '';
  const month = MONTH_RE.test(asked) ? asked : '';
  const { data, isLoading, isFetching, error, refetch } = useGetMonthlyQuery({ schoolId, ...(divisionId ? { divisionId } : {}), ...(month ? { month } : {}) });

  const go = (patch: { divisionId?: string; month?: string }) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (patch.divisionId) next.set('divisionId', patch.divisionId);
        if (patch.month) next.set('month', patch.month);
        return next;
      },
      { replace: true },
    );

  const showGrid = !!data && !!data.divisionId && data.rows.length > 0 && data.markedDays > 0;

  const exportCsv = () => {
    if (!data) return;
    downloadText(`attendance-${data.label}-${data.month}.csv`, csvOf(data));
    toast(`Exported ${data.rows.length} ${data.rows.length === 1 ? 'student' : 'students'}.`);
  };

  return (
    <div className={styles.page}>
      <div className="no-print">
        <PageHeader
          title="Monthly register"
          subtitle="The month of one division as on paper, with each child's attendance for the year."
          actions={
            <>
              <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} disabled={!showGrid} onClick={exportCsv}>
                Export CSV
              </Button>
              <Button iconLeft={<Printer size={16} aria-hidden="true" />} disabled={!showGrid} onClick={() => window.print()}>
                Print
              </Button>
            </>
          }
        />
      </div>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && (
          <>
            <div className="no-print">
              <Card>
                <div className={styles.toolbar}>
                  <Select
                    className={styles.divisionField}
                    label="Division"
                    value={data.divisionId}
                    onChange={(e) => go({ divisionId: e.target.value, month: data.month })}
                    disabled={data.divisions.length === 0}
                    options={[...(data.divisionId ? [] : [{ value: '', label: 'Choose a division' }]), ...data.divisions.map((d) => ({ value: d.id, label: d.label }))]}
                  />
                  <div className={styles.monthNav}>
                    <IconButton variant="secondary" label="Previous month" icon={<ChevronLeft size={20} />} disabled={!data.prevMonth} onClick={() => data.prevMonth && go({ divisionId: data.divisionId, month: data.prevMonth })} />
                    <h2 className={styles.monthTitle} aria-live="polite" aria-atomic="true">
                      {data.monthText}
                    </h2>
                    <IconButton variant="secondary" label="Next month" icon={<ChevronRight size={20} />} disabled={!data.nextMonth} onClick={() => data.nextMonth && go({ divisionId: data.divisionId, month: data.nextMonth })} />
                  </div>
                </div>
              </Card>
            </div>
            <div className={cn(styles.stack, isFetching && styles.busy)} aria-busy={isFetching}>
              {data.divisions.length === 0 ? (
                <EmptyState icon={Users} title="No divisions are set up for this year.">
                  Divisions appear here once classes and divisions are created for the Current year.
                </EmptyState>
              ) : !data.divisionId ? (
                <EmptyState icon={Users} title="Choose a division.">
                  Pick a division above to see its register for the month.
                </EmptyState>
              ) : data.rows.length === 0 ? (
                <EmptyState icon={Users} title="This division has no students.">
                  Students appear here once they are placed in {data.label}.
                </EmptyState>
              ) : data.markedDays === 0 ? (
                <EmptyState icon={CalendarOff} title={`Attendance was not taken in ${data.monthText}.`}>
                  Use the arrows above to look at another month.
                </EmptyState>
              ) : null}
              {showGrid && <Sheet schoolId={schoolId} data={data} />}
            </div>
          </>
        )}
      </QueryState>
    </div>
  );
}

/* ---------- the sheet: what is printed ---------- */

function Sheet({ schoolId, data }: { schoolId: string; data: MonthlyDto }) {
  const { days, rows } = data;
  return (
    <div className={styles.sheet}>
      <div className={styles.printOnly}>
        <div className={styles.printHeader}>
          <h1 className={styles.printTitle}>{`${data.schoolName}: Monthly register`}</h1>
          <div className={styles.printMeta}>
            <span>{`Class and division: ${data.classLabel}, ${data.label}`}</span>
            <span>{`Month: ${data.monthText}`}</span>
            <span>{`Days marked: ${data.markedDays} of ${days.length}`}</span>
          </div>
        </div>
      </div>
      {rows.some((r) => r.state === 'below') && (
        <div className={cn('no-print', styles.alertGap)}>
          <Alert tone="warning">{`Some children are below the minimum of ${data.minPercent} percent for the year. They are marked Below.`}</Alert>
        </div>
      )}
      <Card padded={false} title={`${data.label}: ${data.monthText}`}>
        <div className={styles.scroll} tabIndex={0} role="region" aria-label={`Attendance of ${data.label} in ${data.monthText}. Scroll sideways to see every day.`}>
          <table className={styles.table}>
            <caption className="sr-only">{`Monthly register of ${data.label}, ${data.monthText}`}</caption>
            <thead>
              <tr>
                <th scope="col" className={styles.stickyCol}>
                  Student
                </th>
                {days.map((d) => (
                  <th key={d.date} scope="col" className={styles.dayHead} title={d.half ? 'Half day' : undefined}>
                    <span className={styles.dayNum}>{d.day}</span>
                    <span className={styles.weekday}>
                      {d.weekday}
                      {d.half && (
                        <>
                          <span aria-hidden="true"> ½</span>
                          <span className="sr-only">, half day</span>
                        </>
                      )}
                    </span>
                  </th>
                ))}
                <th scope="col" className={cn(styles.totalHead, styles.totalFirst)}>
                  Absent in month
                </th>
                <th scope="col" className={styles.totalHead}>
                  Late
                </th>
                <th scope="col" className={styles.totalHead}>
                  Half
                </th>
                <th scope="col" className={styles.totalHead}>
                  Leave
                </th>
                <th scope="col" className={styles.totalHead}>
                  Year %
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.studentId}>
                  <th scope="row" className={styles.stickyCol}>
                    <span className={styles.studentCell}>
                      <span className={styles.roll}>{r.roll ?? ''}</span>
                      <span className={styles.studentName}>{r.name}</span>
                    </span>
                  </th>
                  {days.map((d, i) => {
                    const code = r.cells[i] ?? '';
                    const word = CELL_WORDS[code] ?? code;
                    const text = `${r.name}, ${d.weekday} ${d.day}: ${word}`;
                    return (
                      <td key={d.date} className={styles.cell}>
                        {code === '-' ? (
                          <span className={styles.notEnrolled} role="img" aria-label={text}>
                            –
                          </span>
                        ) : (
                          <Link to={registerPath(schoolId, data.divisionId, d.date)} className={cn(styles.cellLink, CELL_CLASS[code])} aria-label={text}>
                            {code}
                          </Link>
                        )}
                      </td>
                    );
                  })}
                  <td className={cn(styles.total, styles.totalFirst)}>{r.absent}</td>
                  <td className={styles.total}>{r.late}</td>
                  <td className={styles.total}>{r.half}</td>
                  <td className={styles.total}>{r.leave}</td>
                  <td className={styles.total}>
                    <span className={styles.yearCell}>
                      <span className={cn(styles.year, r.state === 'below' && styles.below)}>{r.yearPercent}</span>
                      {(r.state === 'below' || r.state === 'watch') && (
                        <>
                          <span className={styles.screenOnly}>
                            <AttStateBadge state={r.state} />
                          </span>
                          <span className={styles.printWord}>{ATT_STATE_LABELS[r.state]}</span>
                        </>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className={styles.foot}>
              <tr>
                <th scope="row" className={styles.stickyCol}>
                  Class total
                </th>
                <td colSpan={days.length} />
                <td className={cn(styles.total, styles.totalFirst)}>{sum(rows, (r) => r.absent)}</td>
                <td className={styles.total}>{sum(rows, (r) => r.late)}</td>
                <td className={styles.total}>{sum(rows, (r) => r.half)}</td>
                <td className={styles.total}>{sum(rows, (r) => r.leave)}</td>
                <td className={styles.total} />
              </tr>
            </tfoot>
          </table>
        </div>
        <div className={styles.summary}>
          <p className={styles.summaryMain}>{`Days marked in ${data.monthText}: ${data.markedDays} of ${days.length}`}</p>
          <ul className={styles.legend} aria-label="Letters in the grid">
            <li>
              <strong>A</strong> Absent
            </li>
            <li>
              <strong>L</strong> Late
            </li>
            <li>
              <strong>H</strong> Half day
            </li>
            <li>
              <strong>LV</strong> Leave
            </li>
            <li>
              <strong>·</strong> Not marked
            </li>
            <li>Blank: Present</li>
          </ul>
        </div>
      </Card>
      <div className={styles.printOnly}>
        <div className={styles.signLines}>
          <span className={styles.signLine}>
            <span>Class teacher signature</span>
            <span>{data.classTeacher ?? ''}</span>
          </span>
          <span className={styles.signLine}>
            <span>Principal signature</span>
            <span>{data.principal ?? ''}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
