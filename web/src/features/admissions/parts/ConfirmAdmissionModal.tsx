import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ApplicationDto, ConfirmResultDto } from '@/api/dto/admissions';
import { useConfirmAdmissionMutation } from '@/api/endpoints/admissions';
import { Alert, Button, ButtonLink, Modal, Select, TextField } from '@/components/ui';
import { payNeedsReference, PAY_MODES, type PayMode } from '@/domain/admissions';
import { istDay } from '@/domain/billing';
import { formatDate, formatINR } from '@/lib/format';
import { confirmSchema, REFERENCE_NEEDED } from '@/lib/validationAdmissions';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import styles from '../admissions.module.css';

interface Props {
  app: ApplicationDto;
  schoolId: string;
  open: boolean;
  onClose: () => void;
}

/** Screen 13: creates the student, family, enrolment and admission number in one step. All of it is created, or none of it. */
export function ConfirmAdmissionModal({ open, ...rest }: Props) {
  return open ? <ConfirmBody {...rest} /> : null;
}

function ConfirmBody({ app, schoolId, onClose }: Omit<Props, 'open'>) {
  const [confirm, { isLoading }] = useConfirmAdmissionMutation();
  const preview = app.confirm;
  const today = istDay(Date.now());
  const firstOpen = preview?.divisions.find((d) => d.seatsLeft > 0);
  const [divisionId, setDivisionId] = useState(firstOpen?.id ?? '');
  const [mode, setMode] = useState<PayMode>('Cash');
  const [reference, setReference] = useState('');
  const [date, setDate] = useState(today);
  const [errors, setErrors] = useState<FormErrors>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState<ConfirmResultDto | null>(null);

  if (done) {
    return (
      <Modal
        open
        onClose={onClose}
        title="Confirm admission"
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <ButtonLink to={`/schools/${schoolId}/students/${done.studentId}`}>Open student profile</ButtonLink>
          </>
        }
      >
        <div className={styles.stack}>
          <Alert tone="success">
            {done.name} admitted to {done.divisionLabel}. Admission no. {done.admissionNo}.
          </Alert>
          {done.linkedFamily && <Alert tone="info">Linked to existing family {done.linkedFamily}.</Alert>}
          <p className={styles.muted}>
            {done.documentsCopied} {done.documentsCopied === 1 ? 'paper was' : 'papers were'} copied to the student&apos;s file. The parent was told on WhatsApp and SMS.
          </p>
        </div>
      </Modal>
    );
  }

  if (!preview) return null;
  const chosen = preview.divisions.find((d) => d.id === divisionId);

  const submit = async () => {
    setFailed(null);
    const fee = preview.feeRequired ? { mode, date, ...(reference.trim() ? { reference: reference.trim() } : {}) } : undefined;
    const parsed = confirmSchema.safeParse({ divisionId, ...(fee ? { fee } : {}) });
    const next: FormErrors = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (fee && payNeedsReference(mode) && !reference.trim()) next['fee.reference'] = REFERENCE_NEEDED;
    if (chosen && chosen.seatsLeft <= 0) next.divisionId = `${chosen.label} is full (${chosen.capacity})`;
    if (Object.keys(next).length > 0) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      setDone(await confirm({ schoolId, applicationId: app.id, body: { divisionId, ...(fee ? { fee } : {}) } }).unwrap());
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFailed(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title="Confirm admission"
      description={`${app.child.name} · ${app.child.classLabel} · ${app.number}`}
      locked={isLoading}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Confirm admission
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {failed && (
          <Alert tone="danger" title="Nothing was created. Try again.">
            {failed}
          </Alert>
        )}

        {preview.feeRequired ? (
          <div className={styles.stack}>
            <strong>Admission fee received</strong>
            <div className={styles.triple}>
              <Select label="Paid by" required value={mode} onChange={(e) => setMode(e.target.value as PayMode)} error={errors['fee.mode']} options={PAY_MODES.map((m) => ({ value: m, label: m }))} />
              <TextField
                label="Payment reference"
                required={payNeedsReference(mode)}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                error={errors['fee.reference']}
                disabled={!payNeedsReference(mode)}
                helper={payNeedsReference(mode) ? undefined : 'Not needed for cash'}
              />
              <TextField label="Date received" type="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} error={errors['fee.date']} />
            </div>
            <span className={styles.small}>{formatINR(preview.amount)} was asked in the offer.</span>
          </div>
        ) : preview.paid ? (
          <Alert tone="success">
            Admission fee {formatINR(preview.amount)} received by {preview.paid.mode} ({preview.paid.reference}) on {formatDate(preview.paid.at)}.
          </Alert>
        ) : (
          <Alert tone="info">No admission fee is due for this child.</Alert>
        )}

        <Select
          label="Division"
          required
          value={divisionId}
          onChange={(e) => setDivisionId(e.target.value)}
          error={errors.divisionId}
          placeholder="Choose a division"
          options={preview.divisions.map((d) => ({ value: d.id, label: d.seatsLeft > 0 ? `${d.label} (${d.seatsLeft} of ${d.capacity} seats free)` : `${d.label} (full)`, disabled: d.seatsLeft <= 0 }))}
          helper={preview.divisions.length === 0 ? 'No division of this class exists in the year yet.' : 'The roll number is the next one in the division.'}
        />

        <TextField label="Admission number" value={preview.nextAdmissionNo} disabled readOnly helper="Created on confirmation" />

        <div className={styles.previewBox}>
          <span className={styles.small}>Family</span>
          <span className={styles.previewValue}>{preview.familyName ? `Linked to existing family ${preview.familyName}.` : 'A new family will be created.'}</span>
          <span className={styles.small}>
            {preview.docsToCopy} verified {preview.docsToCopy === 1 ? 'paper' : 'papers'} will be copied to the student&apos;s file.
          </span>
        </div>
      </div>
    </Modal>
  );
}
