import { useState } from 'react';
import { baseApi } from '@/api/baseApi';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import { useReleaseSubstitutionsMutation, useRemoveSubstitutionMutation } from '@/api/endpoints/substitutions';
import { useAppDispatch } from '@/app/hooks';
import { Alert, Button, Modal, TextArea, useToast } from '@/components/ui';
import { REMOVE_REASON_MAX, REMOVE_REASON_MIN } from '@/domain/substitution';
import { releaseSchema, removeSchema } from '@/lib/validationSubstitution';
import { serverFields } from '../../students/forms';
import styles from '../board.module.css';

/** Flow 13e, screen E1: the two confirmations of the board. */

export interface RemoveTarget {
  substitutionId: string;
  /** "7-A Mathematics, P3". */
  label: string;
  /** Who is told: the substitute, or a fallback supervisor, or null. */
  who: string | null;
}

interface RemoveProps {
  schoolId: string;
  target: RemoveTarget;
  onClose: () => void;
  /** The server refused with MONTH_LOCKED. */
  onLocked: () => void;
}

export function RemoveDialog({ schoolId, target, onClose, onLocked }: RemoveProps) {
  const toast = useToast();
  const dispatch = useAppDispatch();
  const [remove, { isLoading: sending }] = useRemoveSubstitutionMutation();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const send = async () => {
    setFormError(null);
    const parsed = removeSchema.safeParse({ reason });
    if (!parsed.success) {
      setReasonError(parsed.error.issues[0]?.message);
      return;
    }
    setReasonError(undefined);
    try {
      const res = await remove({ schoolId, substitutionId: target.substitutionId, body: { reason: parsed.data.reason } }).unwrap();
      toast(res.message);
      onClose();
    } catch (err) {
      const fields = serverFields(err);
      if (fields?.reason) {
        setReasonError(fields.reason);
        return;
      }
      if (errorCode(err) === 'MONTH_LOCKED') {
        onLocked();
        toast(errorMessage(err), 'warning');
        onClose();
        return;
      }
      if (isApiError(err) && err.status === 404) {
        dispatch(baseApi.util.invalidateTags(['Substitutions']));
        toast(errorMessage(err), 'warning');
        onClose();
        return;
      }
      setFormError(errorMessage(err));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      locked={sending}
      title={`Remove the proxy for ${target.label}?`}
      description={`${target.who ? `${target.who} is told.` : 'Nobody is told.'} The period becomes open again.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button variant="danger" loading={sending} onClick={() => void send()}>
            Remove proxy
          </Button>
        </>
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
        {formError && (
          <Alert
            tone="danger"
            action={
              <Button size="sm" variant="secondary" disabled={sending} onClick={() => void send()}>
                Try again
              </Button>
            }
          >
            {formError}
          </Alert>
        )}
        <TextArea
          label="Reason"
          required
          rows={3}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setReasonError(undefined);
          }}
          error={reasonError}
          helper={`${REMOVE_REASON_MIN} to ${REMOVE_REASON_MAX} characters (${reason.trim().length} written)`}
          disabled={sending}
          autoFocus
        />
      </form>
    </Modal>
  );
}

interface ReleaseProps {
  schoolId: string;
  date: string;
  teacher: { staffId: string; name: string; note: string | null };
  count: number;
  onClose: () => void;
  onLocked: () => void;
}

export function ReleaseDialog({ schoolId, date, teacher, count, onClose, onLocked }: ReleaseProps) {
  const toast = useToast();
  const dispatch = useAppDispatch();
  const [release, { isLoading: sending }] = useReleaseSubstitutionsMutation();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const send = async () => {
    setFormError(null);
    const parsed = releaseSchema.safeParse({ date, staffId: teacher.staffId, reason });
    if (!parsed.success) {
      setReasonError(parsed.error.issues.find((i) => i.path[0] === 'reason')?.message ?? parsed.error.issues[0]?.message);
      return;
    }
    setReasonError(undefined);
    try {
      const note = parsed.data.reason;
      const res = await release({ schoolId, body: { date, staffId: teacher.staffId, ...(note ? { reason: note } : {}) } }).unwrap();
      toast(res.message);
      onClose();
    } catch (err) {
      const code = errorCode(err);
      const fieldError = serverFields(err)?.reason;
      if (fieldError) {
        setReasonError(fieldError);
        return;
      }
      if (code === 'MONTH_LOCKED') {
        onLocked();
        toast(errorMessage(err), 'warning');
        onClose();
        return;
      }
      if (code === 'NOTHING_TO_RELEASE') {
        dispatch(baseApi.util.invalidateTags(['Substitutions']));
        toast(errorMessage(err), 'warning');
        onClose();
        return;
      }
      setFormError(errorMessage(err));
    }
  };

  const proxies = `${count} ${count === 1 ? 'proxy' : 'proxies'}`;
  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      locked={sending}
      title={`Release all proxies for ${teacher.name}?`}
      description={`${teacher.note ? `${teacher.note.replace(/: the proxies can be released\.$/, '')}. ` : ''}${proxies} will be removed and the substitutes told. The periods become open again.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button variant="danger" loading={sending} onClick={() => void send()}>
            Release all proxies
          </Button>
        </>
      }
    >
      {formError && (
        <Alert
          tone="danger"
          action={
            <Button size="sm" variant="secondary" disabled={sending} onClick={() => void send()}>
              Try again
            </Button>
          }
        >
          {formError}
        </Alert>
      )}
      <TextArea
        label="Note for the substitutes (optional)"
        rows={3}
        value={reason}
        onChange={(e) => {
          setReason(e.target.value);
          setReasonError(undefined);
        }}
        error={reasonError}
        helper={`Told to the substitutes with the message. ${REMOVE_REASON_MIN} to ${REMOVE_REASON_MAX} characters if you write one (${reason.trim().length} written).`}
        disabled={sending}
      />
    </Modal>
  );
}
