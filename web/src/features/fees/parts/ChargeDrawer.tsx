import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import { useGetChargeOptionsQuery, useRequestChargeMutation } from '@/api/endpoints/collection';
import type { ChargeOptionsDto } from '@/api/dto/collection';
import { Alert, Button, Drawer, Select, Skeleton, TextArea, TextField, useToast } from '@/components/ui';
import { REASON_MAX } from '@/domain/collection';
import { toPaise } from '@/domain/fees';
import { chargeSchema } from '@/lib/validationCollection';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import { AttachmentsField, type AttachedFile } from './AttachmentsField';
import styles from '../fees.module.css';

interface Props {
  schoolId: string;
  studentId: string;
  onClose: () => void;
}

const DUE_ERROR = 'Choose a date from today to the end of the year.';

/** Screen 9: ask the Principal to add a charge that is not in the fee structure (a duplicate ID card, a trip). Nothing is billed until approved. */
export function ChargeDrawer({ schoolId, studentId, onClose }: Props) {
  const { data, isLoading, error } = useGetChargeOptionsQuery({ schoolId, studentId });
  return (
    <Drawer open onClose={onClose} size="lg" title="Add a charge" subtitle={data?.studentName}>
      {isLoading ? <Skeleton lines={7} /> : error || !data ? <Alert tone="danger">{errorMessage(error)}</Alert> : <Body schoolId={schoolId} studentId={studentId} data={data} onClose={onClose} />}
    </Drawer>
  );
}

function Body({ schoolId, studentId, data, onClose }: { schoolId: string; studentId: string; data: ChargeOptionsDto; onClose: () => void }) {
  const toast = useToast();
  const [request, { isLoading }] = useRequestChargeMutation();
  const [headId, setHeadId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [due, setDue] = useState(data.defaultDue);
  const [files, setFiles] = useState<AttachedFile[]>([]);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const head = data.heads.find((h) => h.id === headId);

  const submit = async () => {
    setFormError(null);
    const paise = toPaise(Number(amount));
    const body = { headId, amount: Number.isFinite(paise) ? paise : 0, reason: reason.trim(), due, ...(files.length > 0 ? { attachments: files } : {}) };
    const parsed = chargeSchema.safeParse(body);
    const next: FormErrors = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (!next.due && (due < data.firstDay || due > data.lastDay)) next.due = DUE_ERROR;
    if (Object.keys(next).length > 0) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      const r = await request({ schoolId, studentId, body }).unwrap();
      toast(`Charge request ${r.no} sent.`);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  if (!data.can) return <Alert tone="info">{data.reason ?? 'You cannot add a charge for this student.'}</Alert>;
  if (data.heads.length === 0) {
    return (
      <Alert tone="info">
        No ad-hoc fee head is active. <Link to={`/schools/${schoolId}/fees/heads`}>Add heads in Fee heads</Link>.
      </Alert>
    );
  }

  return (
    <div className={styles.stack}>
      {formError && <Alert tone="danger">{formError}</Alert>}
      <TextField label="Student" value={data.studentName} readOnly disabled />
      <Select label="Fee head" required value={headId} onChange={(e) => setHeadId(e.target.value)} placeholder="Pick a fee head" options={data.heads.map((h) => ({ value: h.id, label: h.name }))} error={errors.headId} helper={head ? `Received in ${head.account}` : undefined} />
      <TextField label="Amount" required inputMode="decimal" prefixNode="₹" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} error={errors.amount} helper="Whole rupees, 1 to 99,99,999" />
      <TextArea label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} helper={`10 to ${REASON_MAX} characters, for example "Duplicate ID card" · ${reason.trim().length}/${REASON_MAX}`} />
      <TextField label="Due date" type="date" required value={due} min={data.firstDay} max={data.lastDay} onChange={(e) => setDue(e.target.value)} error={errors.due} />
      <AttachmentsField files={files} onChange={setFiles} />
      <p className={styles.small}>The Principal approves every charge. You cannot approve it yourself.</p>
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
