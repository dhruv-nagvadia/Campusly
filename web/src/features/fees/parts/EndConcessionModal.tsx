import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import { useEndConcessionMutation, useGetEndConcessionFormQuery } from '@/api/endpoints/fees';
import { Alert, Button, Modal, Select, Skeleton, TextArea, useToast } from '@/components/ui';
import { APPROVER_LABELS } from '@/domain/approvals';
import { REASON_ERROR, REASON_MIN } from '@/domain/fees';
import { formatPaise } from '@/lib/format';
import { serverFields } from '../../students/forms';
import styles from '../fees.module.css';

interface Props {
  schoolId: string;
  concessionId: string;
  onClose: () => void;
}

/** Screen 18: stop a discount when the reason no longer holds. Sent for approval; the concession stays in force until then. */
export function EndConcessionModal({ schoolId, concessionId, onClose }: Props) {
  const toast = useToast();
  const { data, isLoading: loading, error } = useGetEndConcessionFormQuery({ schoolId, concessionId });
  const [end, { isLoading }] = useEndConcessionMutation();
  const [from, setFrom] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{ from?: string; reason?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const pick = from || String(data?.instalments[0]?.no ?? '');

  const submit = async () => {
    setFormError(null);
    const text = reason.trim();
    const next: typeof errors = {};
    if (!pick) next.from = 'Required';
    if (text.length < REASON_MIN) next.reason = text ? REASON_ERROR : 'Required';
    if (next.from || next.reason) return setErrors(next);
    setErrors({});
    try {
      const r = await end({ schoolId, concessionId, body: { fromInstalment: Number(pick), reason: text } }).unwrap();
      toast(`Sent to the ${APPROVER_LABELS[r.role]} (${r.requestNo})`);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) setErrors({ ...(fields.fromInstalment ? { from: fields.fromInstalment } : {}), ...(fields.reason ? { reason: fields.reason } : {}) });
      if (!fields) setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="End concession"
      description={data ? `${data.studentName}: ${data.type}. Remaining value ${formatPaise(data.remaining)} of ${formatPaise(data.value)}.` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} disabled={!data} onClick={() => void submit()}>
            Send for approval
          </Button>
        </>
      }
    >
      {loading ? (
        <Skeleton lines={4} />
      ) : error || !data ? (
        <Alert tone="danger">{errorMessage(error)}</Alert>
      ) : (
        <div className={styles.stack}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Select label="Ends from instalment" required value={pick} onChange={(e) => setFrom(e.target.value)} error={errors.from} options={data.instalments.map((i) => ({ value: String(i.no), label: i.label }))} />
          <TextArea label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} helper={`At least ${REASON_MIN} characters. For example: the staff member left`} />
          <p className={styles.small}>The concession stays in force until this is approved.</p>
        </div>
      )}
    </Modal>
  );
}
