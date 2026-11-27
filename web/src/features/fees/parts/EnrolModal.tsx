import { useEffect, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ServicePreviewDto } from '@/api/dto/services';
import { useEnrolStudentMutation, useGetServicesQuery, usePreviewEnrolmentMutation, useSearchServiceStudentsQuery } from '@/api/endpoints/services';
import { Alert, Button, Modal, Select, Skeleton, TextField, useToast } from '@/components/ui';
import { formatPaise } from '@/lib/format';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import styles from '../fees.module.css';
import { monthOptions, optionText } from './serviceBits';

interface Props {
  schoolId: string;
  /** Opened from a service card: the service is fixed. */
  serviceId?: string;
  /** Opened from the child's Fees tab: the student is fixed. */
  student?: { id: string; name: string };
  onClose: () => void;
}

/** Screen 24, Enrol a student: put a child on a service from a month, with a preview of what it bills. */
export function EnrolModal({ schoolId, serviceId: fixedService, student: preset, onClose }: Props) {
  const toast = useToast();
  const { data, isLoading: loading, error } = useGetServicesQuery({ schoolId });
  const [enrol, { isLoading }] = useEnrolStudentMutation();
  const [preview] = usePreviewEnrolmentMutation();
  const [serviceId, setServiceId] = useState(fixedService ?? '');
  const [optionId, setOptionId] = useState('');
  const [from, setFrom] = useState('');
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(preset ?? null);
  const [q, setQ] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [live, setLive] = useState<ServicePreviewDto | null>(null);
  const search = useSearchServiceStudentsQuery({ schoolId, q, serviceId }, { skip: !!picked });

  const offered = (data?.services ?? []).filter((s) => s.offered && s.can.enrol);
  const service = offered.find((s) => s.id === serviceId) ?? (fixedService ? data?.services.find((s) => s.id === fixedService) : undefined);
  const option = service?.options.find((o) => o.id === optionId) ?? (service?.options.length === 1 ? service.options[0] : undefined);
  const month = from || data?.firstMonth || '';
  const months = monthOptions(data?.firstMonth ?? null, data?.lastMonth ?? null);

  // The preview line: months, total and the new instalment amounts
  useEffect(() => {
    setLive(null);
    if (!service || !option || !picked || !month) return;
    const t = setTimeout(() => {
      void preview({ schoolId, body: { serviceId: service.id, optionId: option.id, studentId: picked.id, from: month } })
        .unwrap()
        .then(setLive)
        .catch(() => setLive(null));
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId, service?.id, option?.id, picked?.id, month, preview]);

  const submit = async () => {
    setFormError(null);
    const next: FormErrors = {};
    if (!service) next.serviceId = 'Required';
    if (!picked) next.studentId = 'Pick a student';
    if (!option) next.optionId = 'Pick an option';
    if (!month) next.from = 'Pick a month';
    if (Object.keys(next).length > 0 || !service || !picked || !option) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      await enrol({ schoolId, body: { serviceId: service.id, studentId: picked.id, optionId: option.id, from: month } }).unwrap();
      toast(`${picked.name.split(' · ')[0]} is enrolled in ${service.name}`);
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
      size="md"
      title="Enrol a student"
      description="The child is billed for whole months from the month you pick. Nothing is billed for earlier months."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} disabled={!data} onClick={() => void submit()}>
            Enrol
          </Button>
        </>
      }
    >
      {loading ? (
        <Skeleton lines={5} />
      ) : error || !data ? (
        <Alert tone="danger">{errorMessage(error)}</Alert>
      ) : (
        <div className={styles.stack}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Select
            label="Service"
            required
            value={service?.id ?? ''}
            disabled={!!fixedService}
            onChange={(e) => {
              setServiceId(e.target.value);
              setOptionId('');
            }}
            placeholder="Pick a service"
            error={errors.serviceId}
            options={(fixedService && service && !offered.some((s) => s.id === service.id) ? [service, ...offered] : offered).map((s) => ({ value: s.id, label: s.name }))}
          />
          {picked ? (
            <div className={styles.stackTight}>
              <TextField label="Student" value={picked.name} readOnly disabled />
              {!preset && (
                <div>
                  <Button size="sm" variant="ghost" onClick={() => setPicked(null)}>
                    Choose another student
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className={styles.stackTight}>
              <TextField label="Student" required value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or admission number" error={errors.studentId} />
              {q.trim().length < 2 ? (
                <p className={styles.small}>Type at least 2 letters of the name or admission number.</p>
              ) : search.isFetching && (search.data ?? []).length === 0 ? (
                <Skeleton lines={2} />
              ) : (search.data ?? []).length === 0 ? (
                <p className={styles.small}>No active student matches.</p>
              ) : (
                <ul className={styles.pickList} aria-label="Matching students">
                  {(search.data ?? []).map((s) => (
                    <li key={s.id}>
                      <button type="button" className={styles.pickItem} disabled={!!s.disabled} onClick={() => setPicked({ id: s.id, name: `${s.name} · ${s.className}` })}>
                        <span className={styles.cellName}>
                          <strong>{s.name}</strong>
                          <span className={styles.small}>{`${s.admissionNo} · ${s.className}${s.disabled ? ` · ${s.disabled}` : ''}`}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <Select
            label="Option"
            required
            value={option?.id ?? ''}
            onChange={(e) => setOptionId(e.target.value)}
            disabled={!service}
            placeholder={service ? 'Pick an option' : 'Pick a service first'}
            error={errors.optionId}
            options={(service?.options ?? []).map((o) => ({ value: o.id, label: optionText(o, service?.billing ?? 'monthly') }))}
          />
          <Select label="From month" required value={month} onChange={(e) => setFrom(e.target.value)} error={errors.from} options={months} />
          {live && live.lines.length > 0 && (
            <Alert tone="info">
              <span className={styles.stackTight}>
                <strong>{live.text}</strong>
                <ul className={styles.previewLines} aria-label="What each instalment bills">
                  {live.lines.map((l) => (
                    <li key={l.instalment} className={styles.small}>{`${l.label}: ${formatPaise(l.amount)}${l.months > 1 ? ` for ${l.months} months` : ''}`}</li>
                  ))}
                </ul>
              </span>
            </Alert>
          )}
          {service?.boarding && <p className={styles.small}>This service makes the child a boarder. Unpaid fees recalculate with the Boarder amounts.</p>}
        </div>
      )}
    </Modal>
  );
}
