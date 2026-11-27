import { CalendarCheck, Download, Lock } from 'lucide-react';
import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { MonthRowDto, MonthStatusDto, MonthsDto } from '@/api/dto/staffAttendance';
import { useExportMonthMutation, useGetAttendanceMonthsQuery, useKeepMonthOpenMutation } from '@/api/endpoints/staffAttendance';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, EmptyState, PageHeader, useToast, type BadgeTone } from '@/components/ui';
import { dateText } from '@/domain/leave';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { downloadText } from '../../staff/importFile';
import styles from '../months.module.css';
import { BlockersDrawer } from '../parts/BlockersDrawer';
import { CloseMonthDialog, ReopenMonthDialog } from '../parts/MonthDialogs';
import { StaffAttNav } from '../parts/StaffAttNav';

const NO_MANAGE = 'Only the HR Executive closes, reopens and exports months.';
const STATUS_TONE: Record<MonthStatusDto, BadgeTone> = { Open: 'info', Closing: 'warning', Locked: 'neutral' };

const ordinal = (n: number): string => {
  const rest = n % 100;
  if (rest >= 11 && rest <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
};
const fixText = (n: number): string => `${n} ${n === 1 ? 'thing needs' : 'things need'} fixing first.`;

/** Flow 13d, screen D9: the months of staff attendance, what stops each from closing, and close, reopen, keep open and export. */
export function MonthsPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Attendance months');
  const { data, isLoading, error, refetch } = useGetAttendanceMonthsQuery({ schoolId });
  const [blockers, setBlockers] = useState<{ month: string; kind: string } | null>(null);
  const [closing, setClosing] = useState<string | null>(null);
  const [reopening, setReopening] = useState<string | null>(null);

  const denied = isApiError(error) && error.status === 403;
  const header = <PageHeader title="Attendance months" subtitle="Close a month when everything is settled so payroll can rely on it." />;

  if (denied) {
    return (
      <div className={styles.page}>
        {header}
        <StaffAttNav schoolId={schoolId} />
        <EmptyState icon={Lock} title="You do not have access to staff attendance.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  // The dialogs read the month from the latest list, so a refetch after an action never leaves them on old facts.
  const find = (m: string | null): MonthRowDto | undefined => (m && data ? data.months.find((v) => v.month === m) : undefined);
  const blockerMonth = find(blockers?.month ?? null);
  const closeMonth = find(closing);
  const reopenMonth = find(reopening);

  return (
    <div className={styles.page}>
      {header}
      <StaffAttNav schoolId={schoolId} />
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && (
          <>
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
            <p className={styles.muted}>{`Attendance is kept from ${dateText(data.startsOn)}. A month closes by itself on day ${data.cutoffDay} of the next month unless HR keeps it open.`}</p>
            {!data.can.manage && <p className={styles.muted}>{NO_MANAGE}</p>}
            {data.months.length === 0 ? (
              <EmptyState icon={CalendarCheck} title="No months to show yet.">
                Months appear here once staff attendance starts.
              </EmptyState>
            ) : (
              <ul className={styles.list} aria-label="Months">
                {data.months.map((m) => (
                  <li key={m.month}>
                    <MonthCard
                      schoolId={schoolId}
                      data={data}
                      month={m}
                      onBlockers={(kind) => setBlockers({ month: m.month, kind })}
                      onClose={() => setClosing(m.month)}
                      onReopen={() => setReopening(m.month)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </QueryState>

      {blockers && blockerMonth && <BlockersDrawer schoolId={schoolId} month={blockerMonth} kind={blockers.kind} onClose={() => setBlockers(null)} />}
      {closing && closeMonth && <CloseMonthDialog schoolId={schoolId} month={closeMonth} onClose={() => setClosing(null)} />}
      {reopening && reopenMonth && <ReopenMonthDialog schoolId={schoolId} month={reopenMonth} onClose={() => setReopening(null)} />}
    </div>
  );
}

interface CardProps {
  schoolId: string;
  data: MonthsDto;
  month: MonthRowDto;
  onBlockers: (kind: string) => void;
  onClose: () => void;
  onReopen: () => void;
}

function MonthCard({ schoolId, data, month: m, onBlockers, onClose, onReopen }: CardProps) {
  const toast = useToast();
  const [keepOpen, { isLoading: keeping }] = useKeepMonthOpenMutation();
  const [exportMonth, { isLoading: exporting }] = useExportMonthMutation();
  const [exportingKind, setExportingKind] = useState<'payroll' | 'register' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const manage = data.can.manage;
  const locked = m.status === 'Locked';
  const closedByHr = locked && !m.autoLocked;
  const total = m.blockers.reduce((n, b) => n + b.count, 0);

  const closeReason = m.running ? 'This month is running. It can be closed after it ends.' : total > 0 ? fixText(total) : null;
  // A month HR closed needs the Principal to reopen it; one that closed by itself is opened again with Keep open.
  const showKeep = !m.running && (!locked || m.autoLocked);
  const keepText = m.keepOpen
    ? `Kept open. It will not close by itself on day ${data.cutoffDay} of the next month.`
    : m.autoLocked
      ? 'This month closed by itself. Keep it open to change its punches, leave or marks again.'
      : `Without this, the month closes by itself on the ${ordinal(data.cutoffDay)} of the next month.`;

  const toggleKeep = async () => {
    setError(null);
    try {
      const res = await keepOpen({ schoolId, month: m.month, body: { on: !m.keepOpen } }).unwrap();
      toast(res.message);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const runExport = async (kind: 'payroll' | 'register') => {
    setError(null);
    setExportingKind(kind);
    try {
      const res = await exportMonth({ schoolId, month: m.month, body: { kind } }).unwrap();
      downloadText(res.fileName, res.csv);
      toast(`${res.rows.toLocaleString('en-IN')} ${res.rows === 1 ? 'row' : 'rows'} exported`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setExportingKind(null);
    }
  };

  const busy = keeping || exporting;

  return (
    <article className={styles.month} aria-labelledby={`month-${m.month}`}>
      <div className={styles.monthHead}>
        <h2 id={`month-${m.month}`} className={styles.monthTitle}>
          {m.label}
        </h2>
        <ul className={styles.badges} aria-label="Status">
          <li>
            <Badge tone={STATUS_TONE[m.status]}>
              <span className={styles.badgeInner}>
                {locked && <Lock size={12} aria-hidden="true" />}
                {m.status}
              </span>
            </Badge>
          </li>
          {m.running && (
            <li>
              <Badge tone="accent">This month is running</Badge>
            </li>
          )}
        </ul>
      </div>

      {(m.lockedByText || m.reopenedCount > 0 || m.keepOpen) && (
        <div className={styles.stackTight}>
          {m.lockedByText && <p className={styles.muted}>{m.autoLocked ? m.lockedByText : `Closed by ${m.lockedByText}`}</p>}
          {m.reopenedCount > 0 && <p className={styles.small}>{`Reopened ${m.reopenedCount} ${m.reopenedCount === 1 ? 'time' : 'times'}.`}</p>}
          {m.keepOpen && <p className={styles.small}>Kept open past the cut-off day.</p>}
        </div>
      )}

      <div className={styles.stackTight}>
        <h3 className={styles.blockerTitle}>Things to fix</h3>
        {m.blockers.length === 0 ? (
          <p className={styles.muted}>Nothing to fix.</p>
        ) : (
          <ul className={styles.chips} aria-label="Things to fix">
            {m.blockers.map((b) => (
              <li key={b.kind}>
                <button type="button" className={styles.chip} onClick={() => onBlockers(b.kind)}>
                  <span>{b.label}</span>
                  <span className={styles.chipCount}>{b.count}</span>
                  <span className="sr-only">{`, open the list for ${m.label}`}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {error && <Alert tone="danger">{error}</Alert>}

      {manage && (
        <div className={styles.actions}>
          <div className={styles.buttons}>
            {!locked && (
              <Button disabled={!m.canClose || busy} onClick={onClose}>
                Close month
                <span className="sr-only">{` ${m.label}`}</span>
              </Button>
            )}
            {closedByHr &&
              (m.reopenRequestNo ? (
                <Badge tone="info">{`Reopen requested (${m.reopenRequestNo})`}</Badge>
              ) : (
                <Button variant="secondary" disabled={busy} onClick={onReopen}>
                  Request reopen
                  <span className="sr-only">{` of ${m.label}`}</span>
                </Button>
              ))}
            {showKeep && (
              <Button variant="secondary" loading={keeping} disabled={exporting} onClick={() => void toggleKeep()}>
                {m.keepOpen ? 'Stop keeping open' : 'Keep open'}
                <span className="sr-only">{` ${m.label}`}</span>
              </Button>
            )}
            <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting && exportingKind === 'payroll'} disabled={busy} onClick={() => void runExport('payroll')}>
              Export payroll summary
              <span className="sr-only">{` for ${m.label}`}</span>
            </Button>
            <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting && exportingKind === 'register'} disabled={busy} onClick={() => void runExport('register')}>
              Export register
              <span className="sr-only">{` for ${m.label}`}</span>
            </Button>
          </div>
          {!locked && closeReason && <p className={styles.small}>{closeReason}</p>}
          {showKeep && <p className={styles.small}>{keepText}</p>}
          {closedByHr && !m.reopenRequestNo && <p className={styles.small}>Only the Principal can approve a reopen.</p>}
        </div>
      )}
    </article>
  );
}
