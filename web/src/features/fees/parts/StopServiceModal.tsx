import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import { useGetServicesQuery, useStopServiceMutation } from '@/api/endpoints/services';
import { Alert, Button, Modal, Select, Skeleton, TextArea, useToast } from '@/components/ui';
import { monthLabel, SERVICE_STOP_REASON_MIN } from '@/domain/services';
import { formatPaise } from '@/lib/format';
import { STOP_REASON_ERROR } from '@/lib/validationFees';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import styles from '../fees.module.css';
import type { EnrolmentRef } from './ChangeOptionModal';
import { monthOptions } from './serviceBits';

interface Props {
  schoolId: string;
  row: EnrolmentRef;
  onClose: () => void;
}

/** Screen 24, Stop service: no fee is billed after the last month picked; unpaid dues after it are removed, paid money becomes credit. */
export function StopServiceModal({ schoolId, row, onClose }: Props) {
  const toast = useToast();
  const { data, isLoading: loading, error } = useGetServicesQuery({ schoolId });
  const [stop, { isLoading }] = useStopServiceMutation();
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const service = data?.services.find((s) => s.id === row.serviceId);
  const oneTime = service?.billing === 'one-time';
  const first = data?.firstMonth && data.firstMonth > row.from ? data.firstMonth : row.from;
  const months = monthOptions(data ? first : null, data ? row.to : null);
  const month = to || first;

  const submit = async () => {
    setFormError(null);
    const text = reason.trim();
    const next: FormErrors = {};
    if (!month) next.to = 'Required';
    if (text.length < SERVICE_STOP_REASON_MIN) next.reason = text ? STOP_REASON_ERROR : 'Required';
    if (Object.keys(next).length > 0) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      const r = await stop({ schoolId, enrolmentId: row.id, body: { to: month, reason: text } }).unwrap();
      toast(r.credit > 0 ? `Service stopped. ${formatPaise(r.credit)} is held as credit.` : 'Service stopped');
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
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Stop service"
      description={`${row.studentName}: ${row.serviceName}, ${row.optionLabel}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="danger" loading={isLoading} disabled={!data} onClick={() => void submit()}>
            Stop service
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
          {oneTime ? (
            <p className={styles.small}>This fee is charged once. Stopping removes it if it is unpaid; money already paid becomes credit.</p>
          ) : (
            <Select label="Last month billed" required value={month} onChange={(e) => setTo(e.target.value)} error={errors.to} options={months} helper="The current month counts in full." />
          )}
          <TextArea label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} helper={`At least ${SERVICE_STOP_REASON_MIN} characters. For example: the family moved`} />
          {!oneTime && <p className={styles.small}>{`No fee is billed after ${monthLabel(month)}. Unpaid dues for later months are removed.`}</p>}
        </div>
      )}
    </Modal>
  );
}
