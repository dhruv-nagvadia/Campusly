import { Printer } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useAppSelector } from '@/app/hooks';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { DayCloseDto, ReceiptMode } from '@/api/dto/collection';
import { useCloseDayMutation, useGetDayCloseQuery, useReopenDayMutation } from '@/api/endpoints/collection';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, DataTable, KeyValueList, Modal, PageHeader, TextArea, TextField, useToast, type Column } from '@/components/ui';
import { COUNT_REQUIRED, dayDifference, DIFFERENCE_REMARK, PAY_MODES, REASON_MAX, REMARK_MAX } from '@/domain/collection';
import { MAX_RUPEES, toPaise } from '@/domain/fees';
import { cn } from '@/lib/cn';
import { formatDate, formatDateTime, formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import { todayIso } from '../../schools/parts/PrincipalDrawer';
import cs from '../collection.module.css';
import styles from '../fees.module.css';

const NOTHING = 'There is nothing to close for this date.';
const WHOLE = 'Enter whole rupees, for example 12500.';
const TOO_BIG = 'Cash counted can be up to Rs 99,99,999.';
const REASON_SHORT = 'Write at least 10 characters.';
const REASON_LONG = `Use ${REASON_MAX} characters or fewer.`;

/** The typed rupees as paise, or a message. Commas and spaces are allowed while typing. */
function readCounted(text: string): { paise: number } | { error: string } {
  const clean = text.replace(/[,\s]/g, '');
  if (clean === '') return { error: COUNT_REQUIRED };
  if (!/^\d+$/.test(clean)) return { error: WHOLE };
  if (Number(clean) > MAX_RUPEES) return { error: TOO_BIG };
  return { paise: toPaise(Number(clean)) };
}

const diffLabel = (cashSystem: number, counted: number | null): string => (counted === null ? '-' : dayDifference(cashSystem, counted).label);

/** Flow 12a, screen 6: match the cash in the drawer with the system, then lock the day. */
export function DayClosePage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Day close');
  const workspace = useAppSelector(selectActiveWorkspace);
  const [picked, setPicked] = useState<string | undefined>();
  const { data, isLoading, isFetching, error, refetch } = useGetDayCloseQuery({ schoolId, ...(picked ? { date: picked } : {}) });
  const [reopening, setReopening] = useState(false);

  return (
    <div className={styles.page}>
      <PageHeader
        title="Day close"
        subtitle="Match the cash in the drawer with what the system recorded, then lock the day."
        actions={
          <div className={cn(styles.pageActions, 'no-print')}>
            {data?.can.reopen && (
              <Button variant="secondary" onClick={() => setReopening(true)}>
                Reopen day
              </Button>
            )}
            <Button variant="secondary" iconLeft={<Printer size={16} aria-hidden="true" />} disabled={!data} onClick={() => window.print()}>
              Print day sheet
            </Button>
          </div>
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <div className={cn(styles.page, cs.sheet, isFetching && styles.dim)}>
            <div className={cs.printOnly}>
              <div className={cs.printHeader}>
                <h1 className={cs.printTitle}>Day sheet</h1>
                <span>{workspace?.school?.name ?? ''}</span>
                <span>{`Date: ${formatDate(data.date)}`}</span>
                <span>{data.status === 'Closed' && data.closedBy && data.closedAt ? `Closed by ${data.closedBy} on ${formatDateTime(data.closedAt)}` : 'Status: Open'}</span>
              </div>
            </div>
            {data.can.pickDate && (
              <div className="no-print">
                <Card>
                  <TextField label="Date" type="date" value={data.date} max={todayIso()} onChange={(e) => e.target.value && setPicked(e.target.value)} helper="Pick an earlier day to close it or to look at it." />
                </Card>
              </div>
            )}
            <div className="no-print">
              <StatusBanner data={data} />
            </div>
            {data.reason && (
              <div className="no-print">
                <Alert tone="info">{data.reason}</Alert>
              </div>
            )}
            <div className={cs.dayGrid}>
              <Totals data={data} />
              <CashCount key={`${data.date}-${data.status}-${data.closedAt ?? 0}`} schoolId={schoolId} data={data} />
            </div>
            <div className="no-print">
              <RecentDays data={data} onPick={setPicked} />
            </div>
            <div className={cs.printOnly}>
              <div className={cs.signLines}>
                <span className={cs.signLine}>Counted by</span>
                <span className={cs.signLine}>Checked by</span>
              </div>
            </div>
          </div>
        )}
      </QueryState>
      {reopening && data && <ReopenModal schoolId={schoolId} date={data.date} onClose={() => setReopening(false)} />}
    </div>
  );
}


/* ---------- status banner ---------- */

function StatusBanner({ data }: { data: DayCloseDto }) {
  if (data.status === 'Closed' && data.closedBy && data.closedAt !== null) {
    return (
      <Alert tone="success" title={`Closed by ${data.closedBy} on ${formatDateTime(data.closedAt)}`}>
        {`Cash counted ${formatPaise(data.counted ?? 0)}. Difference: ${data.differenceLabel ?? diffLabel(data.cashSystem, data.counted)}.`}
      </Alert>
    );
  }
  return (
    <Alert tone="info" title="Open">
      {data.reopened ? `${formatDate(data.date)}. Reopened by ${data.reopened.by} on ${formatDateTime(data.reopened.at)}. Reason: ${data.reopened.reason}` : `${formatDate(data.date)}. Receipts can still be collected for this day.`}
    </Alert>
  );
}

/* ---------- system totals ---------- */

interface TotalRow {
  key: string;
  label: string;
  count: number;
  amount: number;
  total?: boolean;
}

function Totals({ data }: { data: DayCloseDto }) {
  const modes: ReceiptMode[] = [...PAY_MODES, ...(data.byMode.some((m) => m.mode === 'Online') ? (['Online'] as const) : [])];
  const rows: TotalRow[] = modes.map((mode) => {
    const found = data.byMode.find((m) => m.mode === mode);
    return { key: mode, label: mode, count: found?.count ?? 0, amount: found?.amount ?? 0 };
  });
  rows.push({ key: 'total', label: 'Total', count: rows.reduce((s, r) => s + r.count, 0), amount: data.total, total: true });
  const bold = (r: TotalRow, node: ReactNode) => (r.total ? <span className={cs.totalRow}>{node}</span> : node);
  const columns: Column<TotalRow>[] = [
    { key: 'mode', header: 'Mode', cell: (r) => bold(r, r.label) },
    { key: 'count', header: 'Receipts', align: 'right', cell: (r) => bold(r, <span className={styles.num}>{r.count}</span>) },
    { key: 'amount', header: 'Amount', align: 'right', cell: (r) => bold(r, <span className={styles.num}>{formatPaise(r.amount)}</span>) },
  ];
  return (
    <Card title="System totals" padded={false}>
      <div className={styles.tableScroll}>
        <DataTable caption={`System totals for ${formatDate(data.date)}`} columns={columns} rows={rows} rowKey={(r) => r.key} />
      </div>
      <div className={cs.sideLines}>
        <span className={cs.sideLine}>
          <span>Cancelled today</span>
          <span className={styles.num}>{`${data.cancelled.count} ${data.cancelled.count === 1 ? 'receipt' : 'receipts'} · ${formatPaise(data.cancelled.amount)}`}</span>
        </span>
        <span className={cs.sideLine}>
          <span>Bounced today</span>
          <span className={styles.num}>{`${data.bounced.count} ${data.bounced.count === 1 ? 'cheque' : 'cheques'} · ${formatPaise(data.bounced.amount)}`}</span>
        </span>
        <span className={styles.small}>Cancelled receipts and bounced cheques are not in the totals.</span>
      </div>
    </Card>
  );
}

/* ---------- cash count ---------- */

function CashCount({ schoolId, data }: { schoolId: string; data: DayCloseDto }) {
  const toast = useToast();
  const [close, { isLoading: closing }] = useCloseDayMutation();
  const [counted, setCounted] = useState('');
  const [remark, setRemark] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  // The difference follows the typing; the server checks it again when the day is closed.
  const read = readCounted(counted);
  const live = 'paise' in read ? dayDifference(data.cashSystem, read.paise) : null;
  const remarkNeeded = !!live && live.amount !== 0;

  if (data.status === 'Closed') {
    return (
      <Card title="Cash count">
        <KeyValueList
          items={[
            { label: 'Cash in the system', value: formatPaise(data.cashSystem) },
            { label: 'Cash counted', value: formatPaise(data.counted ?? 0) },
            { label: 'Difference', value: <span className={cs.differenceText}>{data.differenceLabel ?? diffLabel(data.cashSystem, data.counted)}</span> },
            { label: 'Remark', value: data.remark },
            { label: 'Closed by', value: data.closedBy },
            { label: 'Closed on', value: data.closedAt !== null ? formatDateTime(data.closedAt) : '' },
          ]}
        />
      </Card>
    );
  }

  if (!data.can.close) {
    return (
      <Card title="Cash count">
        <div className={styles.stack}>
          <Alert tone="info">{data.reason ?? 'You can look at this day. Only the Cashier and the Accountant can close it.'}</Alert>
          <KeyValueList items={[{ label: 'Cash in the system', value: formatPaise(data.cashSystem) }]} />
        </div>
      </Card>
    );
  }

  const submit = async () => {
    setFormError(null);
    const next: FormErrors = {};
    if (!('paise' in read)) next.counted = read.error;
    else if (live && live.amount !== 0 && !remark.trim()) next.remark = DIFFERENCE_REMARK;
    else if (remark.trim().length > REMARK_MAX) next.remark = `Use ${REMARK_MAX} characters or fewer.`;
    setErrors(next);
    if (!('paise' in read) || Object.keys(next).length > 0) return focusFirstError();
    try {
      await close({ schoolId, body: { date: data.date, counted: read.paise, ...(remark.trim() ? { remark: remark.trim() } : {}) } }).unwrap();
      toast('Day closed.');
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      }
      if (errorCode(e) === 'NOTHING_TO_CLOSE') setFormError(NOTHING);
      else if (!fields) setFormError(errorMessage(e));
    }
  };

  const nothing = data.nothingToClose;
  return (
    <Card title="Cash count">
      <form
        noValidate
        className={styles.stack}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {nothing && <Alert tone="info">{NOTHING}</Alert>}
        {formError && !nothing && <Alert tone="danger">{formError}</Alert>}
        <KeyValueList items={[{ label: 'Cash in the system', value: formatPaise(data.cashSystem) }]} />
        <TextField
          label="Cash counted"
          required
          inputMode="numeric"
          autoComplete="off"
          prefixNode="₹"
          value={counted}
          onChange={(e) => setCounted(e.target.value)}
          error={errors.counted}
          helper="Whole rupees, counted from the drawer."
          disabled={closing}
        />
        <TextField label="Difference" value={live ? live.label : '-'} readOnly disabled helper="Calculated: cash counted minus cash in the system." />
        <TextArea
          label="Remark"
          required={remarkNeeded}
          value={remark}
          maxLength={REMARK_MAX}
          onChange={(e) => setRemark(e.target.value)}
          error={errors.remark}
          helper={remarkNeeded ? `Say why the cash does not match · ${remark.length}/${REMARK_MAX}` : `Optional when the cash matches · ${remark.length}/${REMARK_MAX}`}
          disabled={closing}
        />
        <div className={cn(styles.footerButtons, 'no-print')}>
          <Button type="submit" loading={closing} disabled={nothing}>
            Close and lock day
          </Button>
        </div>
      </form>
    </Card>
  );
}

/* ---------- recent days ---------- */

type Recent = DayCloseDto['recent'][number];

function RecentDays({ data, onPick }: { data: DayCloseDto; onPick: (date: string) => void }) {
  const canPick = data.can.pickDate;
  const state = (r: Recent) => <Badge tone={r.status === 'Closed' ? 'success' : 'warning'}>{r.status}</Badge>;
  const columns: Column<Recent>[] = [
    { key: 'date', header: 'Date', cell: (r) => <span className={styles.num}>{formatDate(r.date)}</span> },
    { key: 'status', header: 'Status', cell: state },
    { key: 'system', header: 'Cash in the system', align: 'right', cell: (r) => <span className={styles.num}>{formatPaise(r.cashSystem)}</span> },
    { key: 'counted', header: 'Cash counted', align: 'right', cell: (r) => <span className={styles.num}>{r.counted === null ? '-' : formatPaise(r.counted)}</span> },
    { key: 'diff', header: 'Difference', cell: (r) => diffLabel(r.cashSystem, r.counted) },
    { key: 'by', header: 'Closed by', cell: (r) => r.closedBy ?? '-' },
  ];
  return (
    <Card title="Recent days" padded={false}>
      {data.recent.length === 0 ? (
        <p className={cs.emptyText}>No days yet.</p>
      ) : (
        <>
          <div className={cs.tableFrom640}>
            <DataTable caption="Recent days" columns={columns} rows={data.recent} rowKey={(r) => r.date} {...(canPick ? { onRowClick: (r: Recent) => onPick(r.date) } : {})} />
          </div>
          <div className={cs.cardsBelow640}>
            {data.recent.map((r) => (
              <button key={r.date} type="button" className={cs.pickCard} disabled={!canPick} onClick={() => onPick(r.date)}>
                <span className={cs.cardLink}>
                  <span className={cs.cardRow}>
                    <strong>{formatDate(r.date)}</strong>
                    {state(r)}
                  </span>
                  <span className={styles.small}>{`System ${formatPaise(r.cashSystem)} · Counted ${r.counted === null ? '-' : formatPaise(r.counted)}`}</span>
                  <span className={styles.small}>{`${diffLabel(r.cashSystem, r.counted)}${r.closedBy ? ` · ${r.closedBy}` : ''}`}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

/* ---------- reopen ---------- */

function ReopenModal({ schoolId, date, onClose }: { schoolId: string; date: string; onClose: () => void }) {
  const toast = useToast();
  const [reopen, { isLoading }] = useReopenDayMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async () => {
    setFormError(null);
    const text = reason.trim();
    if (text.length < 10) return setError(REASON_SHORT);
    if (text.length > REASON_MAX) return setError(REASON_LONG);
    setError(undefined);
    try {
      await reopen({ schoolId, date, body: { reason: text } }).unwrap();
      toast('Day reopened.');
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.reason) setError(fields.reason);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Reopen day"
      description={`${formatDate(date)} opens again for receipts and changes. The reason is kept in the log.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Reopen day
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextArea label="Reason" required value={reason} maxLength={REASON_MAX} onChange={(e) => setReason(e.target.value)} error={error} helper={`10 to ${REASON_MAX} characters · ${reason.trim().length}/${REASON_MAX}`} />
      </div>
    </Modal>
  );
}
