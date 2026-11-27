import { useState } from 'react';
import { baseApi } from '@/api/baseApi';
import { errorCode, errorMessage } from '@/api/dto/common';
import { useMarkStaffAbsentMutation, useUndoStaffAbsentMutation } from '@/api/endpoints/staffAttendance';
import { useAppDispatch } from '@/app/hooks';
import { Alert, Button, Modal, TextArea, useToast } from '@/components/ui';
import { MANUAL_REASON_MAX, MANUAL_REASON_MIN } from '@/domain/staffAttendance';
import { markAbsentSchema, undoAbsentSchema } from '@/lib/validationStaffAtt';
import { serverFields, zodErrors } from '../../students/forms';
import styles from '../actions.module.css';

interface Props {
  schoolId: string;
  mode: 'mark' | 'undo';
  person: { id: string; name: string };
  /** yyyy-mm-dd and its long form ("14 Oct 2026"). */
  date: string;
  dateText: string;
  onClose: () => void;
}

/** Answers that mean the row changed under HR's hands: the list is refreshed so it shows the true state. */
const STATE_CODES = ['NOT_WORKING', 'HAS_PUNCH', 'ON_LEAVE', 'ALREADY_MARKED', 'NOT_MARKED'];

/** Flow 13d, screen D5b: mark a person Absent for a day (with a reason) or undo that mark. */
export function MarkAbsentDialog({ schoolId, mode, person, date, dateText, onClose }: Props) {
  const toast = useToast();
  const dispatch = useAppDispatch();
  const [mark, { isLoading: marking }] = useMarkStaffAbsentMutation();
  const [undo, { isLoading: undoing }] = useUndoStaffAbsentMutation();
  const sending = marking || undoing;
  const marks = mode === 'mark';

  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);

  const send = async () => {
    setFormError(null);
    const schema = marks ? markAbsentSchema : undoAbsentSchema;
    const parsed = schema.safeParse({ staffId: person.id, date, ...(marks || reason.trim() !== '' ? { reason } : {}) });
    if (!parsed.success) {
      setReasonError(zodErrors(parsed.error.issues).reason ?? parsed.error.issues[0]?.message);
      return;
    }
    setReasonError(undefined);
    try {
      const res = marks
        ? await mark({ schoolId, body: { staffId: person.id, date, reason: reason.trim() } }).unwrap()
        : await undo({ schoolId, body: { staffId: person.id, date, ...(reason.trim() !== '' ? { reason: reason.trim() } : {}) } }).unwrap();
      toast(res.message);
      onClose();
    } catch (err) {
      const fields = serverFields(err);
      if (fields?.reason) {
        setReasonError(fields.reason);
        return;
      }
      setFormError(errorMessage(err));
      const code = errorCode(err);
      if (code && STATE_CODES.includes(code)) {
        setStale(true);
        dispatch(baseApi.util.invalidateTags(['StaffAttendance']));
      }
    }
  };

  const title = marks ? `Mark ${person.name} absent for ${dateText}?` : `Undo the Absent mark of ${person.name} for ${dateText}?`;

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      locked={sending}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            {stale ? 'Close' : 'Cancel'}
          </Button>
          {!stale && (
            <Button variant={marks ? 'danger' : 'primary'} loading={sending} onClick={() => void send()}>
              {marks ? 'Mark absent' : 'Undo absent'}
            </Button>
          )}
        </>
      }
    >
      <form
        noValidate
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          if (!stale) void send();
        }}
      >
        {formError && (
          <Alert
            tone="danger"
            action={
              stale ? undefined : (
                <Button size="sm" variant="secondary" disabled={sending} onClick={() => void send()}>
                  Try again
                </Button>
              )
            }
          >
            {formError}
          </Alert>
        )}

        {marks ? (
          <ul className={styles.points}>
            <li>An Absent mark holds only while {person.name} has no punch and no approved leave for this day. A punch or an approved leave overrides it.</li>
            <li>A leave that is only waiting for a decision does not override it.</li>
            <li>Absent counts as loss of pay unless an approved leave later covers the day. You can undo the mark while the month is open.</li>
          </ul>
        ) : (
          <p className={styles.body}>The day goes back to what the punches and leave say, for example Not punched.</p>
        )}

        <TextArea
          label={marks ? 'Reason' : 'Reason (optional)'}
          required={marks}
          rows={3}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setReasonError(undefined);
          }}
          error={reasonError}
          helper={marks ? `${MANUAL_REASON_MIN} to ${MANUAL_REASON_MAX} characters (${reason.trim().length} written)` : `Up to ${MANUAL_REASON_MAX} characters`}
          disabled={sending || stale}
          autoFocus
        />
      </form>
    </Modal>
  );
}
