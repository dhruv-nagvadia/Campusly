import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ApplicationDto } from '@/api/dto/admissions';
import { useExtendOfferMutation, useRecordAdmissionFeeMutation, useWithdrawApplicationMutation } from '@/api/endpoints/admissions';
import { Alert, Button, Modal, Select, TextArea, TextField, useToast } from '@/components/ui';
import { payNeedsReference, PAY_MODES, type PayMode } from '@/domain/admissions';
import { istDay } from '@/domain/billing';
import { formatDate, formatINR } from '@/lib/format';
import { extendOfferSchema, feeSchema, OFFER_DAYS_ERROR, REFERENCE_NEEDED, withdrawSchema } from '@/lib/validationAdmissions';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import styles from '../admissions.module.css';

interface ModalProps {
  app: ApplicationDto;
  schoolId: string;
  open: boolean;
  onClose: () => void;
}

/* ---------- extend offer ---------- */

export function ExtendOfferModal({ open, ...rest }: ModalProps) {
  return open ? <ExtendOfferBody {...rest} /> : null;
}

function ExtendOfferBody({ app, schoolId, onClose }: Omit<ModalProps, 'open'>) {
  const toast = useToast();
  const [extend, { isLoading }] = useExtendOfferMutation();
  const [days, setDays] = useState('3');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const expired = app.offer?.status === 'expired' || app.stage === 'expired';

  const submit = async () => {
    setFormError(null);
    const parsed = extendOfferSchema.safeParse({ days: days.trim() === '' ? Number.NaN : Number(days) });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? OFFER_DAYS_ERROR);
      return;
    }
    setError(undefined);
    try {
      const r = await extend({ schoolId, applicationId: app.id, body: parsed.data }).unwrap();
      toast(`Offer extended until ${r.offer ? formatDate(r.offer.validUntil) : 'the new date'}.`);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.days) setError(fields.days);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Extend offer"
      description={app.offer ? `${expired ? 'The offer ended' : 'The offer is valid'} until ${formatDate(app.offer.validUntil)}. An offer can be extended only while a seat is available.` : undefined}
      locked={isLoading}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Extend offer
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField label={expired ? 'Valid for (days from today)' : 'Extend by (days)'} required type="number" inputMode="numeric" min={1} max={60} value={days} onChange={(e) => setDays(e.target.value)} error={error} helper="1 to 60 days" />
      </div>
    </Modal>
  );
}

/* ---------- record admission fee at the desk ---------- */

export function RecordFeeModal({ open, ...rest }: ModalProps) {
  return open ? <RecordFeeBody {...rest} /> : null;
}

function RecordFeeBody({ app, schoolId, onClose }: Omit<ModalProps, 'open'>) {
  const toast = useToast();
  const [record, { isLoading }] = useRecordAdmissionFeeMutation();
  const today = istDay(Date.now());
  const [mode, setMode] = useState<PayMode>('Cash');
  const [reference, setReference] = useState('');
  const [date, setDate] = useState(today);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async () => {
    setFormError(null);
    const parsed = feeSchema.safeParse({ mode, reference: reference.trim() || undefined, date });
    const next: FormErrors = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (payNeedsReference(mode) && !reference.trim()) next.reference = REFERENCE_NEEDED;
    if (Object.keys(next).length > 0) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      await record({ schoolId, applicationId: app.id, body: { mode, date, ...(reference.trim() ? { reference: reference.trim() } : {}) } }).unwrap();
      toast('Admission fee recorded');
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
      title="Record admission fee"
      description={`${formatINR(app.offer?.amount ?? 0)} for ${app.child.name}. Record it when the parent pays at the school.`}
      locked={isLoading}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Record fee
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <Select label="Paid by" required value={mode} onChange={(e) => setMode(e.target.value as PayMode)} error={errors.mode} options={PAY_MODES.map((m) => ({ value: m, label: m }))} />
        <TextField
          label="Payment reference"
          required={payNeedsReference(mode)}
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          error={errors.reference}
          disabled={!payNeedsReference(mode)}
          helper={payNeedsReference(mode) ? 'The transaction ID, cheque number or slip number' : 'Not needed for cash'}
        />
        <TextField label="Date received" type="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} error={errors.date} />
      </div>
    </Modal>
  );
}

/* ---------- withdraw ---------- */

export function WithdrawModal({ open, ...rest }: ModalProps) {
  return open ? <WithdrawBody {...rest} /> : null;
}

function WithdrawBody({ app, schoolId, onClose }: Omit<ModalProps, 'open'>) {
  const toast = useToast();
  const [withdraw, { isLoading }] = useWithdrawApplicationMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const holdsSeat = app.stage === 'offer_sent';

  const submit = async () => {
    setFormError(null);
    const parsed = withdrawSchema.safeParse({ reason });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    try {
      await withdraw({ schoolId, applicationId: app.id, body: parsed.data }).unwrap();
      toast(`${app.child.name}'s application is withdrawn.`);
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
      title="Withdraw application"
      description={`Withdraw ${app.number} for ${app.child.name}? The record is kept in the Closed tab.${holdsSeat ? ' The seat held by the offer goes to the next child.' : ''}`}
      locked={isLoading}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void submit()}>
            Withdraw application
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextArea label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={error} helper="For example: the parent joined another school" />
      </div>
    </Modal>
  );
}
