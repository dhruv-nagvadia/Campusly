import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { MonthRowDto } from '@/api/dto/staffAttendance';
import { useCloseMonthMutation, useReopenMonthMutation } from '@/api/endpoints/staffAttendance';
import { Alert, Button, Modal, TextArea, useToast } from '@/components/ui';
import { REOPEN_REASON_MAX, REOPEN_REASON_MIN } from '@/domain/staffAttendance';
import { reopenSchema } from '@/lib/validationStaffAtt';
import { focusFirstError, serverFields } from '../../students/forms';
import styles from '../months.module.css';

interface Props {
  schoolId: string;
  month: MonthRowDto;
  onClose: () => void;
}

/** Flow 13d, screen D9: closing a month locks it for everyone, so the dialog says what that means. */
export function CloseMonthDialog({ schoolId, month, onClose }: Props) {
  const toast = useToast();
  const [close, { isLoading }] = useCloseMonthMutation();
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    setError(null);
    try {
      const res = await close({ schoolId, month: month.month }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Modal
      open
      onClose={() => !isLoading && onClose()}
      locked={isLoading}
      title={`Close ${month.label}?`}
      description={`After closing, nobody can change punches, leave or marks for ${month.label} without a reopen that the Principal approves. Payroll uses these figures.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" disabled={isLoading} onClick={onClose}>
            Not now
          </Button>
          <Button loading={isLoading} onClick={() => void send()}>
            {`Close ${month.label}`}
          </Button>
        </div>
      }
    >
      {error && <Alert tone="danger">{error}</Alert>}
    </Modal>
  );
}

/** Flow 13d, screen D9: a request to the Principal to reopen a month HR closed. */
export function ReopenMonthDialog({ schoolId, month, onClose }: Props) {
  const toast = useToast();
  const [reopen, { isLoading }] = useReopenMonthMutation();
  const [reason, setReason] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setError(null);
    const parsed = reopenSchema.safeParse({ reason });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? `Write at least ${REOPEN_REASON_MIN} characters`);
      focusFirstError();
      return;
    }
    setFieldError(undefined);
    try {
      const res = await reopen({ schoolId, month: month.month, body: parsed.data }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.reason) {
        setFieldError(fields.reason);
        focusFirstError();
      } else setError(errorMessage(e));
    }
  };

  const used = reason.trim().length;
  return (
    <Modal
      open
      onClose={() => !isLoading && onClose()}
      locked={isLoading}
      title={`Request to reopen ${month.label}`}
      description={`The Principal decides. ${month.label} stays closed until the request is approved.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" disabled={isLoading} onClick={onClose}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void send()}>
            Send request
          </Button>
        </div>
      }
    >
      <form
        noValidate
        className={styles.stack}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {error && <Alert tone="danger">{error}</Alert>}
        <TextArea
          label="Reason"
          required
          rows={4}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setFieldError(undefined);
          }}
          disabled={isLoading}
          error={fieldError}
          helper={`${REOPEN_REASON_MIN} to ${REOPEN_REASON_MAX} characters. ${used} used.`}
        />
      </form>
    </Modal>
  );
}
