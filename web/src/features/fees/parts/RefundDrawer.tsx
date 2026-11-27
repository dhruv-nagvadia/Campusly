import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { RefundOptionsDto } from '@/api/dto/collection';
import { useGetRefundOptionsQuery, usePayRefundMutation, useRequestRefundMutation } from '@/api/endpoints/collection';
import { Alert, Button, Drawer, Select, Skeleton, TextArea, TextField, useToast } from '@/components/ui';
import { REASON_MAX, REFUND_MODES, refundOverError, type RefundMode } from '@/domain/collection';
import { toPaise } from '@/domain/fees';
import { formatPaise } from '@/lib/format';
import { refundSchema } from '@/lib/validationCollection';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import { istDay } from './today';
import styles from '../fees.module.css';

interface Props {
  schoolId: string;
  studentId: string;
  /** Opened from a receipt line or the credit: the source is chosen already. */
  sourceKey?: string;
  onClose: () => void;
}

/** Screen 8: ask a Trustee to approve giving money back (a refundable paid fee, or credit), then record the payment out. */
export function RefundDrawer({ schoolId, studentId, sourceKey, onClose }: Props) {
  const { data, isLoading, error } = useGetRefundOptionsQuery({ schoolId, studentId });
  return (
    <Drawer open onClose={onClose} size="lg" title="Refund request" subtitle={data?.studentName}>
      {isLoading ? <Skeleton lines={8} /> : error || !data ? <Alert tone="danger">{errorMessage(error)}</Alert> : <Body schoolId={schoolId} studentId={studentId} data={data} {...(sourceKey ? { sourceKey } : {})} onClose={onClose} />}
    </Drawer>
  );
}

function Body({ schoolId, studentId, data, sourceKey, onClose }: { schoolId: string; studentId: string; data: RefundOptionsDto; sourceKey?: string; onClose: () => void }) {
  return (
    <div className={styles.stack}>
      {data.awaiting.map((a) => (
        <RecordPayment key={a.id} schoolId={schoolId} refund={a} onDone={onClose} />
      ))}
      {data.reason && <Alert tone="info">{data.reason}</Alert>}
      {data.can && data.sources.length === 0 && data.awaiting.length === 0 && <Alert tone="info">Nothing can be refunded for this student.</Alert>}
      {data.can && data.sources.length > 0 && <RequestForm schoolId={schoolId} studentId={studentId} data={data} {...(sourceKey ? { sourceKey } : {})} onClose={onClose} />}
    </div>
  );
}

/* ---------- step 1: request ---------- */

function RequestForm({ schoolId, studentId, data, sourceKey, onClose }: { schoolId: string; studentId: string; data: RefundOptionsDto; sourceKey?: string; onClose: () => void }) {
  const toast = useToast();
  const [request, { isLoading }] = useRequestRefundMutation();
  const first = data.sources.find((s) => s.key === sourceKey) ?? data.sources[0];
  const [key, setKey] = useState(first?.key ?? '');
  const [amount, setAmount] = useState(first ? String(first.max / 100) : '');
  const [reason, setReason] = useState('');
  const [mode, setMode] = useState<RefundMode>('Cash');
  const [holder, setHolder] = useState('');
  const [accountNo, setAccountNo] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [payee, setPayee] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const source = data.sources.find((s) => s.key === key);
  const locked = !!sourceKey;

  const pick = (k: string) => {
    setKey(k);
    const s = data.sources.find((x) => x.key === k);
    setAmount(s ? String(s.max / 100) : '');
    setErrors({});
  };

  const submit = async () => {
    setFormError(null);
    if (!source) return;
    const paise = toPaise(Number(amount));
    const body = {
      kind: source.kind,
      ...(source.itemId ? { itemId: source.itemId } : {}),
      amount: Number.isFinite(paise) ? paise : 0,
      reason: reason.trim(),
      mode,
      ...(mode === 'Bank transfer' ? { holder: holder.trim(), accountNo: accountNo.trim(), ifsc: ifsc.trim().toUpperCase() } : {}),
      ...(mode === 'Cheque' && payee.trim() ? { payee: payee.trim() } : {}),
    };
    const parsed = refundSchema.safeParse(body);
    const next: FormErrors = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (!next.amount && body.amount > source.max) next.amount = refundOverError(source.max);
    if (Object.keys(next).length > 0) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      const r = await request({ schoolId, studentId, body }).unwrap();
      toast(`Refund request ${r.requestNo} sent.`);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <div className={styles.stack}>
      {formError && <Alert tone="danger">{formError}</Alert>}
      <Select label="Refund from" required value={key} disabled={locked || data.sources.length === 1} onChange={(e) => pick(e.target.value)} options={data.sources.map((s) => ({ value: s.key, label: s.label }))} error={errors.kind ?? errors.itemId} helper={locked ? 'The source is fixed because you opened this from it.' : undefined} />
      <TextField label="Amount" required inputMode="decimal" prefixNode="₹" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} error={errors.amount} helper={source ? `Up to ${formatPaise(source.max)}` : undefined} />
      <TextArea label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} helper={`10 to ${REASON_MAX} characters · ${reason.trim().length}/${REASON_MAX}`} />
      <Select label="Pay by" required value={mode} onChange={(e) => setMode(e.target.value as RefundMode)} options={REFUND_MODES.map((m) => ({ value: m, label: m }))} error={errors.mode} />
      {mode === 'Bank transfer' && (
        <div className={styles.stack}>
          <TextField label="Account holder" required value={holder} onChange={(e) => setHolder(e.target.value)} error={errors.holder} />
          <div className={styles.pair}>
            <TextField label="Account number" required inputMode="numeric" value={accountNo} onChange={(e) => setAccountNo(e.target.value.replace(/\D/g, ''))} error={errors.accountNo} helper="9 to 18 digits" />
            <TextField label="IFSC" required value={ifsc} onChange={(e) => setIfsc(e.target.value.toUpperCase())} error={errors.ifsc} helper="11 characters" maxLength={11} />
          </div>
        </div>
      )}
      {mode === 'Cheque' && <TextField label="Payee name" value={payee} onChange={(e) => setPayee(e.target.value)} error={errors.payee} helper="Optional. Defaults to the parent's name." />}
      <p className={styles.small}>A Trustee must approve every refund. You cannot approve it yourself.</p>
      <div className={styles.footerButtons}>
        <Button variant="secondary" onClick={onClose} disabled={isLoading}>
          Cancel
        </Button>
        <Button loading={isLoading} onClick={() => void submit()}>
          Send request
        </Button>
      </div>
    </div>
  );
}

/* ---------- step 2: record the payment of an approved refund ---------- */

function RecordPayment({ schoolId, refund, onDone }: { schoolId: string; refund: RefundOptionsDto['awaiting'][number]; onDone: () => void }) {
  const toast = useToast();
  const [pay, { isLoading }] = usePayRefundMutation();
  const [paidOn, setPaidOn] = useState(istDay());
  const [reference, setReference] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const needsRef = refund.mode !== 'Cash';

  const submit = async () => {
    setFormError(null);
    const next: FormErrors = {};
    if (!paidOn) next.paidOn = 'Required';
    else if (paidOn > istDay()) next.paidOn = 'Choose today or an earlier date.';
    if (needsRef && !reference.trim()) next.reference = 'Enter the reference.';
    if (Object.keys(next).length > 0) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      await pay({ schoolId, id: refund.id, body: { paidOn, ...(reference.trim() ? { reference: reference.trim() } : {}) } }).unwrap();
      toast('Refund recorded.');
      onDone();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors({ ...fields, ...(fields.date ? { paidOn: fields.date } : {}) });
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <Alert tone="success" title={`${refund.requestNo} approved · ${formatPaise(refund.amount)} · ${refund.mode}`}>
      <div className={styles.stack}>
        <span>{`${refund.label}. Pay the parent now, then record the payment.`}</span>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <div className={styles.pair}>
          <TextField label="Paid on" type="date" required value={paidOn} max={istDay()} onChange={(e) => setPaidOn(e.target.value)} error={errors.paidOn} />
          <TextField label="Reference" required={needsRef} value={reference} onChange={(e) => setReference(e.target.value)} error={errors.reference} helper={refund.mode === 'Cheque' ? 'Cheque number' : refund.mode === 'Bank transfer' ? 'Transfer reference' : 'Optional for cash'} />
        </div>
        <div>
          <Button loading={isLoading} onClick={() => void submit()}>
            Record payment
          </Button>
        </div>
      </div>
    </Alert>
  );
}
