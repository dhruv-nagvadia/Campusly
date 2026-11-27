import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { CorrectionRequest, StudentDto } from '@/api/dto/students';
import { useRequestCorrectionMutation } from '@/api/endpoints/students';
import { Alert, Button, FileField, Form, Modal, Select, TextField, useToast } from '@/components/ui';
import {
  checkStudentDoc,
  CORRECTION_FIELD_LABELS,
  CORRECTION_FIELDS,
  CORRECTION_REASON_MAX,
  STUDENT_DOC_ACCEPT,
  STUDENT_GENDER_LABELS,
  STUDENT_GENDERS,
  type CorrectionField,
} from '@/domain/students';
import { formatDate } from '@/lib/format';
import { correctionSchema } from '@/lib/validationStudents';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../forms';
import styles from '../students.module.css';

const FORM_ID = 'student-correction-form';

/** The value as it is stored now, written for people. */
export function currentCorrectionValue(s: StudentDto, field: CorrectionField): string {
  switch (field) {
    case 'firstName':
      return s.firstName;
    case 'middleName':
      return s.middleName ?? '';
    case 'lastName':
      return s.lastName;
    case 'dob':
      return formatDate(s.dob);
    case 'gender':
      return STUDENT_GENDER_LABELS[s.gender];
  }
}

interface CorrectionModalProps {
  schoolId: string;
  student: StudentDto;
  field?: CorrectionField;
  onClose: () => void;
}

/** Flow 9, screen 8: ask for a change of name, date of birth or gender. It needs a document and the Principal's approval. */
export function CorrectionModal({ schoolId, student, field: initial, onClose }: CorrectionModalProps) {
  const toast = useToast();
  const [request, { isLoading }] = useRequestCorrectionMutation();
  const [field, setField] = useState<CorrectionField | ''>(initial ?? '');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const pending = new Set<CorrectionField>(student.pendingCorrections);

  const onFile = (next: File | null) => {
    const problem = next ? checkStudentDoc(next.name, next.size) : null;
    setErrors((e) => ({ ...e, documentName: problem ?? '' }));
    setFile(problem ? null : next);
  };

  const onSubmit = async () => {
    setFormError(null);
    const body = { field, newValue: value.trim(), reason: reason.trim(), documentName: file?.name ?? '', documentSize: file?.size ?? 0 };
    const parsed = correctionSchema.safeParse(body);
    const next: FormErrors = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (field && pending.has(field)) next.field = 'A request for this field is already pending';
    if (Object.keys(next).length > 0) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      await request({ schoolId, studentId: student.id, body: body as CorrectionRequest }).unwrap();
      toast('Sent to the Principal for approval');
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
      title="Request correction"
      description={`${student.name} · ${student.admissionNo}`}
      size="md"
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={isLoading}>
            Send for approval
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
          <Select
            label="What needs correcting"
            required
            value={field}
            onChange={(e) => {
              setField(e.target.value as CorrectionField);
              setValue('');
            }}
            error={errors.field}
            placeholder="Choose a field"
            options={CORRECTION_FIELDS.map((f) => ({ value: f, label: pending.has(f) ? `${CORRECTION_FIELD_LABELS[f]} (request pending)` : CORRECTION_FIELD_LABELS[f], disabled: pending.has(f) }))}
          />
          {field && <TextField label="Current value" value={currentCorrectionValue(student, field) || 'Empty'} disabled readOnly helper="Changes need a correction request" />}
          {field === 'gender' ? (
            <Select
              label="Correct value"
              required
              value={value}
              onChange={(e) => setValue(e.target.value)}
              error={errors.newValue}
              placeholder="Choose gender"
              options={STUDENT_GENDERS.map((g) => ({ value: g, label: STUDENT_GENDER_LABELS[g] }))}
            />
          ) : (
            <TextField
              label="Correct value"
              required
              type={field === 'dob' ? 'date' : 'text'}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              error={errors.newValue}
              disabled={!field}
              helper={field ? undefined : 'Choose the field first'}
            />
          )}
          <TextField
            label="Reason"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            error={errors.reason}
            maxLength={CORRECTION_REASON_MAX}
            helper="For example: the birth certificate spells the name differently"
          />
          <FileField
            label="Supporting document"
            required
            accept={STUDENT_DOC_ACCEPT}
            file={file ? { name: file.name, size: file.size } : null}
            onFile={onFile}
            error={errors.documentName}
            helper="Birth certificate or another proof. PDF, JPG or PNG, up to 5 MB."
          />
        </div>
      </Form>
    </Modal>
  );
}
