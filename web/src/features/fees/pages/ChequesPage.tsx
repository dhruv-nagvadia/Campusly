import { Landmark } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { ChequeRowDto, ChequesDto } from '@/api/dto/collection';
import { useBounceChequeMutation, useClearChequeMutation, useDepositChequeMutation, useDepositChequesMutation, useGetChequesQuery } from '@/api/endpoints/collection';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, Checkbox, DataTable, EmptyState, Modal, PageHeader, Select, Switch, Tabs, TextArea, TextField, useToast, type BadgeTone, type Column } from '@/components/ui';
import { BOUNCE_REASONS, CHEQUE_FILTERS, REMARK_MAX, type BounceReason, type ChequeStatus } from '@/domain/collection';
import { formatDate, formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import { receiptPath } from '../parts/ReceiptBits';
import { istDay } from '../parts/today';
import styles from '../fees.module.css';

const TONE: Record<ChequeStatus, BadgeTone> = { Received: 'info', Deposited: 'warning', Cleared: 'success', Bounced: 'danger' };
const ONLY_ACCOUNTANT = 'Only the Accountant can do this.';

type Step = { kind: 'deposit' | 'clear' | 'bounce'; row: ChequeRowDto } | { kind: 'bulk'; ids: string[] };

/** Flow 12, screen 5: every cheque taken at the counter, from received to cleared. A bounce reverses the receipt. */
export function ChequesPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Cheques');
  const [filter, setFilter] = useState<(typeof CHEQUE_FILTERS)[number]>('All');
  const [picked, setPicked] = useState<string[]>([]);
  const [step, setStep] = useState<Step | null>(null);
  const { data, isLoading, error, refetch } = useGetChequesQuery({ schoolId, filter });

  const counts = data?.counts;
  const countOf = (f: (typeof CHEQUE_FILTERS)[number]) => (!counts ? undefined : f === 'All' ? counts.all : f === 'To deposit' ? counts.toDeposit : f === 'At bank' ? counts.atBank : f === 'Cleared' ? counts.cleared : counts.bounced);

  return (
    <div className={styles.page}>
      <PageHeader title="Cheques" subtitle="Follow every cheque from received to cleared. A bounced cheque makes the fees due again." />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <Card
            padded={false}
            actions={
              data.can.act && picked.length > 0 ? (
                <Button size="sm" onClick={() => setStep({ kind: 'bulk', ids: picked })}>{`Deposit selected (${picked.length})`}</Button>
              ) : undefined
            }
          >
            <div className={styles.stack} style={{ padding: 'var(--space-16)' }}>
              <div className={styles.tabsWrap}>
                <Tabs
                  label="Cheque status"
                  value={filter}
                  onChange={(id) => {
                    setFilter(id as typeof filter);
                    setPicked([]);
                  }}
                  items={CHEQUE_FILTERS.map((f) => ({ id: f, label: f, ...(countOf(f) !== undefined ? { count: countOf(f) as number } : {}) }))}
                />
              </div>
              {!data.can.act && <Alert tone="info">{data.reason ?? ONLY_ACCOUNTANT}</Alert>}
              <List data={data} schoolId={schoolId} picked={picked} onPick={setPicked} onStep={setStep} />
            </div>
          </Card>
        )}
      </QueryState>
      {step && <StepModal schoolId={schoolId} step={step} bounceCharge={data?.bounceCharge ?? 0} onClose={() => setStep(null)} onDone={() => setPicked([])} />}
    </div>
  );
}

function actionsOf(row: ChequeRowDto): ('deposit' | 'clear' | 'bounce')[] {
  return row.status === 'Received' ? ['deposit'] : row.status === 'Deposited' ? ['clear', 'bounce'] : [];
}
const LABEL = { deposit: 'Mark deposited', clear: 'Mark cleared', bounce: 'Mark bounced' } as const;

function List({ data, schoolId, picked, onPick, onStep }: { data: ChequesDto; schoolId: string; picked: string[]; onPick: (ids: string[]) => void; onStep: (s: Step) => void }) {
  const act = data.can.act;
  const toggle = (id: string, on: boolean) => onPick(on ? [...picked, id] : picked.filter((x) => x !== id));
  const buttons = (r: ChequeRowDto) =>
    actionsOf(r).map((a) => (
      <Button key={a} size="sm" variant={a === 'bounce' ? 'danger' : 'secondary'} disabled={!act} title={act ? undefined : ONLY_ACCOUNTANT} onClick={() => onStep({ kind: a, row: r })}>
        {LABEL[a]}
      </Button>
    ));
  const columns: Column<ChequeRowDto>[] = [
    ...(act
      ? [
          {
            key: 'pick',
            header: '',
            width: '48px',
            cell: (r: ChequeRowDto) => (r.status === 'Received' ? <Checkbox label={<span className="sr-only">{`Select cheque ${r.number}`}</span>} checked={picked.includes(r.id)} onChange={(e) => toggle(r.id, e.target.checked)} /> : null),
          },
        ]
      : []),
    { key: 'on', header: 'Received on', cell: (r) => formatDate(r.receivedAt) },
    { key: 'student', header: 'Student', cell: (r) => r.studentName },
    { key: 'rcp', header: 'Receipt no.', cell: (r) => <Link to={receiptPath(schoolId, r.receiptId)}>{r.receiptNo}</Link> },
    { key: 'no', header: 'Cheque no.', cell: (r) => <span className={styles.num}>{r.number}</span> },
    { key: 'bank', header: 'Bank', cell: (r) => r.bank },
    { key: 'date', header: 'Cheque date', cell: (r) => formatDate(r.date) },
    { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <span className={styles.num}>{formatPaise(r.amount)}</span> },
    { key: 'status', header: 'Status', cell: (r) => <StatusCell r={r} /> },
    { key: 'act', header: '', align: 'right', cell: (r) => <span className={styles.inline}>{buttons(r)}</span> },
  ];
  if (data.rows.length === 0)
    return (
      <EmptyState icon={Landmark} title="No cheques yet.">
        Cheques taken at the counter appear here.
      </EmptyState>
    );
  return (
    <>
      <div className={styles.wideTableOnly}>
        <DataTable caption="Cheques" columns={columns} rows={data.rows} rowKey={(r) => r.id} />
      </div>
      <div className={styles.wideCardsOnly}>
        {data.rows.map((r) => (
          <div key={r.id} className={styles.itemCard}>
            <div className={styles.itemHead}>
              <strong>{r.studentName}</strong>
              <StatusCell r={r} />
            </div>
            <span className={styles.small}>{`Cheque ${r.number} · ${r.bank} · dated ${formatDate(r.date)}`}</span>
            <span className={styles.small}>
              <Link to={receiptPath(schoolId, r.receiptId)}>{r.receiptNo}</Link>
              {` · ${formatPaise(r.amount)} · received ${formatDate(r.receivedAt)}`}
            </span>
            {act && r.status === 'Received' && (
              <Checkbox label="Select to deposit" checked={picked.includes(r.id)} onChange={(e) => toggle(r.id, e.target.checked)} />
            )}
            {actionsOf(r).length > 0 && <div className={styles.cardActions}>{buttons(r)}</div>}
          </div>
        ))}
      </div>
    </>
  );
}

function StatusCell({ r }: { r: ChequeRowDto }) {
  const more = r.status === 'Bounced' ? [r.bouncedOn && formatDate(r.bouncedOn), r.bounceReason].filter(Boolean).join(' · ') : r.status === 'Cleared' ? (r.clearedOn ? formatDate(r.clearedOn) : '') : r.status === 'Deposited' && r.depositedOn ? formatDate(r.depositedOn) : '';
  return (
    <span className={styles.stackTight}>
      <Badge tone={TONE[r.status]}>{r.status === 'Received' ? 'To deposit' : r.status === 'Deposited' ? 'At bank' : r.status}</Badge>
      {more && <span className={styles.small}>{more}</span>}
    </span>
  );
}

/* ---------- the three small modals and the bulk deposit ---------- */

function StepModal({ schoolId, step, bounceCharge, onClose, onDone }: { schoolId: string; step: Step; bounceCharge: number; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [deposit, { isLoading: a }] = useDepositChequeMutation();
  const [clear, { isLoading: b }] = useClearChequeMutation();
  const [bounce, { isLoading: c }] = useBounceChequeMutation();
  const [bulk, { isLoading: d }] = useDepositChequesMutation();
  const busy = a || b || c || d;
  const [date, setDate] = useState(istDay());
  const [reason, setReason] = useState<BounceReason | ''>('');
  const [note, setNote] = useState('');
  const [charge, setCharge] = useState(bounceCharge > 0);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const kind = step.kind;

  const title = kind === 'bulk' ? 'Deposit selected' : LABEL[kind];
  const dateLabel = kind === 'deposit' || kind === 'bulk' ? 'Deposit date' : kind === 'clear' ? 'Cleared on' : 'Bounce date';

  const submit = async () => {
    setFormError(null);
    const next: FormErrors = {};
    if (!date) next.date = 'Required';
    else if (date > istDay()) next.date = 'Choose today or an earlier date.';
    if (kind === 'bounce') {
      if (!reason) next.reason = 'Required';
      if (reason === 'Other' && !note.trim()) next.note = 'Write the reason.';
    }
    if (Object.keys(next).length > 0) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      if (kind === 'bulk') {
        await bulk({ schoolId, body: { ids: step.ids, date } }).unwrap();
        toast('Cheque marked deposited.');
      } else if (kind === 'deposit') {
        await deposit({ schoolId, id: step.row.id, body: { date } }).unwrap();
        toast('Cheque marked deposited.');
      } else if (kind === 'clear') {
        await clear({ schoolId, id: step.row.id, body: { date } }).unwrap();
        toast('Cheque cleared.');
      } else {
        await bounce({ schoolId, id: step.row.id, body: { date, reason: reason as BounceReason, ...(note.trim() ? { note: note.trim() } : {}), charge: charge && bounceCharge > 0 } }).unwrap();
        toast('Cheque marked bounced. Fees are due again.');
      }
      onDone();
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const row = kind === 'bulk' ? null : step.row;
  return (
    <Modal
      open
      onClose={onClose}
      locked={busy}
      title={title}
      description={row ? `Cheque ${row.number} · ${row.studentName} · ${formatPaise(row.amount)}` : `${step.kind === 'bulk' ? step.ids.length : 0} cheques, all with one deposit date.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={kind === 'bounce' ? 'danger' : 'primary'} loading={busy} onClick={() => void submit()}>
            {title}
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField label={dateLabel} type="date" required value={date} max={istDay()} onChange={(e) => setDate(e.target.value)} error={errors.date} />
        {kind === 'bounce' && (
          <>
            <Select label="Reason" required value={reason} placeholder="Pick a reason" onChange={(e) => setReason(e.target.value as BounceReason)} options={BOUNCE_REASONS.map((r) => ({ value: r, label: r }))} error={errors.reason} />
            <TextArea label="Note" required={reason === 'Other'} value={note} maxLength={REMARK_MAX} onChange={(e) => setNote(e.target.value)} error={errors.note} helper={`Up to ${REMARK_MAX} characters`} />
            <p className={styles.small}>
              {`The receipt will show Cheque bounced and the fees will become due again.${bounceCharge > 0 ? ` A bounce charge of ${formatPaise(bounceCharge)} will be added.` : ''}`}
            </p>
            {bounceCharge > 0 && <Switch label="Add bounce charge" checked={charge} onChange={(e) => setCharge(e.target.checked)} />}
          </>
        )}
      </div>
    </Modal>
  );
}
