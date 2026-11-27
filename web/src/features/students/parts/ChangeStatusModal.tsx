import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { StatusRequest, StudentDto } from '@/api/dto/students';
import { useChangeStudentStatusMutation } from '@/api/endpoints/students';
import { Alert, Button, Form, Modal, Select, TextField, useToast } from '@/components/ui';
import { istDay } from '@/domain/billing';
import { MANUAL_STATUSES, STUDENT_STATUS_LABELS } from '@/domain/students';
import { statusSchema } from '@/lib/validationStudents';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../forms';
import { StudentStatusBadge } from './StudentBadges';
import styles from '../students.module.css';

const FORM_ID = 'student-status-form';

interface ChangeStatusModalProps {
  schoolId: string;
  student: StudentDto;
  onClose: () => void;
}

/** Flow 9, screen 10: mark a student Active, Left or Detained from a date, with a reason. */
export function ChangeStatusModal({ schoolId, student, onClose }: ChangeStatusModalProps) {
  const toast = useToast();
  const [change, { isLoading }] = useChangeStudentStatusMutation();
  const [status, setStatus] = useState('');
  const [date, setDate] = useState(istDay(Date.now()));
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const onSubmit = async () => {
    setFormError(null);
    const body = { status, date, reason: reason.trim() };
    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      await change({ schoolId, studentId: student.id, body: parsed.data as StatusRequest }).unwrap();
      toast('Status updated');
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
      title="Change status"
      description={`${student.name} · ${student.admissionNo}`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={isLoading}>
            Save status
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
          <p className={styles.inline}>
            <span className={styles.muted}>Current status</span>
            <StudentStatusBadge status={student.status} />
          </p>
          <Select
            label="New status"
            required
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            error={errors.status}
            placeholder="Choose a status"
            options={[
              ...MANUAL_STATUSES.map((s) => ({ value: s, label: STUDENT_STATUS_LABELS[s], disabled: s === student.status })),
              { value: 'tc_issued', label: 'TC issued (set by the Transfer Certificate flow)', disabled: true },
              { value: 'alumni', label: 'Alumni (set at the end of the year)', disabled: true },
            ]}
          />
          <TextField label="Effective date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} error={errors.date} helper="Inside the academic year" />
          <TextField label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} maxLength={200} />
          {status === 'left' && <Alert tone="info">Students who leave normally go through the Transfer Certificate flow. The student leaves the active lists from this date.</Alert>}
          {status === 'detained' && <Alert tone="info">A detained student stays in the same class when the year is promoted.</Alert>}
          {status === 'active' && student.status !== 'active' && <Alert tone="info">The enrolment is restored if a seat is free in the division.</Alert>}
        </div>
      </Form>
    </Modal>
  );
}
