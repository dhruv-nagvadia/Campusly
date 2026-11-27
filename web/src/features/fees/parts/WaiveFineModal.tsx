import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { PlanFineDto } from '@/api/dto/fees';
import { useGetApprovalRulesQuery } from '@/api/endpoints/approvals';
import { useWaiveFineMutation } from '@/api/endpoints/dues';
import { Alert, Button, ButtonLink, KeyValueList, Modal, TextArea, TextField, useToast } from '@/components/ui';
import { APPROVER_LABELS, DEFAULT_MATRIX, type Band } from '@/domain/approvals';
import { REASON_MAX } from '@/domain/collection';
import { rupeeText, toPaise } from '@/domain/fees';
import { formatPaise } from '@/lib/format';
import { waiveSchema } from '@/lib/validationDues';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import styles from '../fees.module.css';

interface Props {
  schoolId: string;
  fine: PlanFineDto;
  studentName: string;
  className?: string;
  onClose: () => void;
}

export const FINE_PAID_TEXT = 'This fine is paid. Use a refund if money must go back.';

/** "Up to Rs 2,000 the Principal decides. Above that a Trustee decides. A code is needed above Rs 5,000." from the Trust's own rules. */
function approvalLine(bands: readonly Band[], otpAbove: number): string {
  const parts = bands.map((b) => {
    const who = APPROVER_LABELS[b.role];
    if (b.upTo === null) return bands.length === 1 ? `The ${who} decides.` : `Above that a ${who} decides.`;
    return `Up to ${rupeeText(b.upTo)} the ${who} decides.`;
  });
  parts.push(otpAbove === 0 ? 'A code is always needed.' : `A code is needed above ${rupeeText(otpAbove)}.`);
  return parts.join(' ');
}

/** Screen 14: ask for a late fine to be reduced or removed. The Principal or a Trustee decides in Approvals; the maker never approves. */
export function WaiveFineModal({ schoolId, fine, studentName, className, onClose }: Props) {
  const toast = useToast();
  const rules = useGetApprovalRulesQuery();
  const [waive, { isLoading: sending }] = useWaiveFineMutation();
  const [amount, setAmount] = useState(String(Math.floor(fine.balance / 100)));
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  const row = rules.data?.rows.find((r) => r.action === 'fine_waiver') ?? DEFAULT_MATRIX.find((r) => r.action === 'fine_waiver');
  const paid = fine.balance <= 0;
  const maxRupees = Math.floor(fine.balance / 100);
  const amountError = `Enter an amount from 1 to ${maxRupees.toLocaleString('en-IN')}.`;

  const submit = async () => {
    setFormError(null);
    const clean = amount.replace(/[,\s]/g, '');
    const paise = /^\d+$/.test(clean) ? toPaise(Number(clean)) : 0;
    const body = { amount: paise, reason: reason.trim() };
    const parsed = waiveSchema.safeParse(body);
    const next: FormErrors = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (paise < 100 || paise > fine.balance) next.amount = amountError;
    else delete next.amount;
    if (Object.keys(next).length > 0) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      const r = await waive({ schoolId, fineId: fine.id, body }).unwrap();
      toast(`Waiver request ${r.no} sent for approval.`);
      setSent(r.no);
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  if (sent) {
    return (
      <Modal
        open
        onClose={onClose}
        title="Waive late fine"
        footer={
          <>
            <ButtonLink variant="secondary" to={`/schools/${schoolId}/approvals?request=${sent}`}>
              Open request
            </ButtonLink>
            <Button onClick={onClose}>Close</Button>
          </>
        }
      >
        <Alert tone="success" title={`Waiver request ${sent} sent for approval.`}>
          Nothing changes until it is approved. <Link to={`/schools/${schoolId}/approvals?request=${sent}`}>See it in Approvals</Link>.
        </Alert>
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      locked={sending}
      title="Waive late fine"
      description={`${studentName} · ${fine.period}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button loading={sending} disabled={paid} onClick={() => void submit()}>
            Send for approval
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {paid && <Alert tone="warning">{FINE_PAID_TEXT}</Alert>}
        <KeyValueList
          items={[
            { label: 'Child', value: studentName },
            { label: 'Class', value: className ?? '' },
            { label: 'Period', value: fine.period },
            { label: 'Fine charged', value: formatPaise(fine.amount) },
            { label: 'Paid', value: formatPaise(fine.paid) },
            { label: 'Waived already', value: formatPaise(fine.concession) },
            { label: 'Still due', value: formatPaise(fine.balance) },
          ]}
        />
        <TextField
          label="Amount to waive"
          required
          inputMode="numeric"
          autoComplete="off"
          prefixNode="₹"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d,\s]/g, ''))}
          error={errors.amount}
          helper={paid ? undefined : `Whole rupees, 1 to ${maxRupees.toLocaleString('en-IN')}`}
          disabled={paid || sending}
        />
        <TextArea
          label="Reason"
          required
          value={reason}
          maxLength={REASON_MAX}
          onChange={(e) => setReason(e.target.value)}
          error={errors.reason}
          helper={`10 to ${REASON_MAX} characters · ${reason.trim().length}/${REASON_MAX}`}
          disabled={paid || sending}
        />
        {row && <p className={styles.small}>{approvalLine(row.bands, row.otpAbove)}</p>}
        <p className={styles.small}>You cannot approve your own request.</p>
      </div>
    </Modal>
  );
}
