import { useEffect, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ServicePreviewDto } from '@/api/dto/services';
import { useChangeServiceOptionMutation, useGetServicesQuery, usePreviewEnrolmentMutation } from '@/api/endpoints/services';
import { Alert, Button, Modal, Select, Skeleton, useToast } from '@/components/ui';
import { addMonths, monthLabel } from '@/domain/services';
import { formatPaise } from '@/lib/format';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import styles from '../fees.module.css';
import { monthOptions, optionText } from './serviceBits';

export interface EnrolmentRef {
  id: string;
  studentId: string;
  studentName: string;
  serviceId: string;
  serviceName: string;
  optionId: string;
  optionLabel: string;
  from: string;
  to: string;
}

interface Props {
  schoolId: string;
  row: EnrolmentRef;
  onClose: () => void;
}

/** Screen 24, Change option: the old option ends the month before, the new one starts. Both stay in the history. */
export function ChangeOptionModal({ schoolId, row, onClose }: Props) {
  const toast = useToast();
  const { data, isLoading: loading, error } = useGetServicesQuery({ schoolId });
  const [change, { isLoading }] = useChangeServiceOptionMutation();
  const [preview] = usePreviewEnrolmentMutation();
  const [optionId, setOptionId] = useState('');
  const [from, setFrom] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [live, setLive] = useState<ServicePreviewDto | null>(null);
  const service = data?.services.find((s) => s.id === row.serviceId);
  const others = (service?.options ?? []).filter((o) => o.id !== row.optionId);
  const first = data?.firstMonth && data.firstMonth > row.from ? data.firstMonth : row.from;
  const months = monthOptions(data ? first : null, data?.lastMonth ?? null);
  const month = from || first;
  const pick = optionId || others[0]?.id || '';

  useEffect(() => {
    setLive(null);
    if (!pick || !month || !data) return;
    const t = setTimeout(() => {
      void preview({ schoolId, body: { serviceId: row.serviceId, optionId: pick, studentId: row.studentId, from: month } })
        .unwrap()
        .then(setLive)
        .catch(() => setLive(null));
    }, 250);
    return () => clearTimeout(t);
  }, [schoolId, row.serviceId, row.studentId, pick, month, data, preview]);

  const submit = async () => {
    setFormError(null);
    if (!pick) {
      setErrors({ optionId: 'Pick an option' });
      return focusFirstError();
    }
    setErrors({});
    try {
      await change({ schoolId, enrolmentId: row.id, body: { optionId: pick, from: month } }).unwrap();
      toast('Option changed');
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const oldFee = service?.options.find((o) => o.id === row.optionId)?.fee ?? 0;

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      size="md"
      title="Change option"
      description={`${row.studentName}: ${row.serviceName}, ${row.optionLabel} from ${monthLabel(row.from)}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} disabled={!data || others.length === 0} onClick={() => void submit()}>
            Change option
          </Button>
        </>
      }
    >
      {loading ? (
        <Skeleton lines={4} />
      ) : error || !data || !service ? (
        <Alert tone="danger">{errorMessage(error)}</Alert>
      ) : (
        <div className={styles.stack}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          {others.length === 0 && <Alert tone="info">This service has no other option.</Alert>}
          <Select label="New option" required value={pick} onChange={(e) => setOptionId(e.target.value)} error={errors.optionId} options={others.map((o) => ({ value: o.id, label: optionText(o, service.billing) }))} />
          {service.billing === 'monthly' ? <Select label="From month" required value={month} onChange={(e) => setFrom(e.target.value)} error={errors.from} options={months} /> : <p className={styles.small}>This fee is charged once, so the option is replaced.</p>}
          {live && live.lines.length > 0 && (
            <Alert tone="info">
              <span className={styles.stackTight}>
                <strong>{live.text}</strong>
                {service.billing === 'monthly' && month > row.from && <span className={styles.small}>{`${row.optionLabel} ends in ${monthLabel(addMonths(month, -1))} (${formatPaise(oldFee)} per month).`}</span>}
                {service.billing === 'monthly' && month <= row.from && <span className={styles.small}>{`Changing in the month it started replaces ${row.optionLabel}.`}</span>}
              </span>
            </Alert>
          )}
        </div>
      )}
    </Modal>
  );
}
