import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ConsentDto, ConsentRequest, StudentDto } from '@/api/dto/students';
import { useRecordConsentMutation, useWithdrawConsentMutation } from '@/api/endpoints/students';
import { Alert, Button, Checkbox, FileField, Form, Modal, Select, TextField, useToast } from '@/components/ui';
import { istDay } from '@/domain/billing';
import { CONSENT_METHOD_LABELS, CONSENT_PURPOSE_LABELS, CONSENT_PURPOSES, CONSENT_WORDING_VERSION, type ConsentPurpose } from '@/domain/students';
import { consentSchema } from '@/lib/validationStudents';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../forms';
import styles from '../students.module.css';

const FORM_ID = 'student-consent-form';

interface RecordConsentModalProps {
  schoolId: string;
  student: StudentDto;
  /** Tick these first, for example the field that said "Consent needed" */
  purposes?: ConsentPurpose[];
  onClose: () => void;
}

/** Flow 9, screen 11: record the consent of a parent before Aadhaar, category, religion or APAAR ID is stored. */
export function RecordConsentModal({ schoolId, student, purposes: initial, onClose }: RecordConsentModalProps) {
  const toast = useToast();
  const [record, { isLoading }] = useRecordConsentMutation();
  const done = new Set(student.consents.filter((c) => c.active).map((c) => c.purpose));
  const open = CONSENT_PURPOSES.filter((p) => !done.has(p));
  const primary = student.guardians.find((g) => g.primary) ?? student.guardians[0];
  const [purposes, setPurposes] = useState<ConsentPurpose[]>((initial ?? []).filter((p) => open.includes(p)));
  const [guardianId, setGuardianId] = useState(primary?.id ?? '');
  const [method, setMethod] = useState('signed_form');
  const [date, setDate] = useState(istDay(Date.now()));
  const [scan, setScan] = useState<File | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const toggle = (p: ConsentPurpose, on: boolean) => setPurposes((list) => (on ? [...list, p] : list.filter((x) => x !== p)));

  const onSubmit = async () => {
    setFormError(null);
    const body = { purposes, guardianId, method, date, scanName: scan?.name };
    const parsed = consentSchema.safeParse(body);
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      await record({ schoolId, studentId: student.id, body: parsed.data as ConsentRequest }).unwrap();
      toast('Consent recorded');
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
      title="Record consent"
      description={`${student.name} · ${student.admissionNo}`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={isLoading} disabled={open.length === 0}>
            Record consent
          </Button>
        </div>
      }
    >
      <Form
        id={FORM_ID}
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit();
        }}
      >
        <div className={styles.stack}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          {open.length === 0 && <Alert tone="info">Consent is already recorded for every purpose. Withdraw one first to record it again.</Alert>}
          <fieldset className={styles.fieldset}>
            <legend className={styles.formTitle}>What the parent agrees to</legend>
            <div className={styles.checkGrid}>
              {CONSENT_PURPOSES.map((p) => (
                <Checkbox
                  key={p}
                  label={CONSENT_PURPOSE_LABELS[p]}
                  checked={purposes.includes(p)}
                  disabled={done.has(p)}
                  helper={done.has(p) ? 'Already recorded' : undefined}
                  onChange={(e) => toggle(p, e.target.checked)}
                />
              ))}
            </div>
            {errors.purposes && (
              <p role="alert" className={styles.small}>
                {errors.purposes}
              </p>
            )}
          </fieldset>
          <Select
            label="Guardian"
            required
            value={guardianId}
            onChange={(e) => setGuardianId(e.target.value)}
            error={errors.guardianId}
            placeholder="Choose a guardian"
            options={student.guardians.map((g) => ({ value: g.id, label: `${g.name} (${g.relation})` }))}
          />
          <Select
            label="Method"
            required
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            error={errors.method}
            helper="The Parent app is not live yet."
            options={[
              { value: 'signed_form', label: CONSENT_METHOD_LABELS.signed_form },
              { value: 'app', label: CONSENT_METHOD_LABELS.app, disabled: true },
            ]}
          />
          <TextField label="Date of consent" type="date" required value={date} onChange={(e) => setDate(e.target.value)} error={errors.date} />
          <TextField label="Wording version" value={CONSENT_WORDING_VERSION} disabled readOnly helper="Set by the Trust. It is stored with the consent." />
          {method === 'signed_form' && (
            <FileField label="Scan of the signed form" required accept=".pdf,.jpg,.jpeg,.png" file={scan ? { name: scan.name, size: scan.size } : null} onFile={setScan} error={errors.scanName} />
          )}
        </div>
      </Form>
    </Modal>
  );
}

interface WithdrawConsentModalProps {
  schoolId: string;
  student: StudentDto;
  consent: ConsentDto;
  onClose: () => void;
}

/** Withdraw one consent. The stored value is removed and the withdrawal is logged. */
export function WithdrawConsentModal({ schoolId, student, consent, onClose }: WithdrawConsentModalProps) {
  const toast = useToast();
  const [withdraw, { isLoading }] = useWithdrawConsentMutation();
  const [formError, setFormError] = useState<string | null>(null);

  const run = async () => {
    setFormError(null);
    try {
      await withdraw({ schoolId, studentId: student.id, consentId: consent.id }).unwrap();
      toast('Consent withdrawn');
      onClose();
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Withdraw consent"
      description={`${consent.purposeLabel} for ${student.name}`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void run()} loading={isLoading}>
            Withdraw consent
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <p>The stored value will be removed. The withdrawal is logged without the number.</p>
      </div>
    </Modal>
  );
}
