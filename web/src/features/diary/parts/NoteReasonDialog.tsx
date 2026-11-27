import { useState, type ReactNode } from 'react';
import { errorMessage } from '@/api/dto/common';
import { Alert, Button, Modal, TextArea } from '@/components/ui';
import { checkReason, REASON_MAX } from '@/domain/communication';
import { serverFields } from '../../students/forms';
import styles from './note.module.css';

interface Props {
  title: string;
  description: ReactNode;
  /** Label of the main button ("Withdraw", "Return note"). */
  confirmLabel: string;
  cancelLabel: string;
  /** The main button is a danger button (withdraw). */
  danger?: boolean;
  /** Runs the call; throws when the server refuses. The dialog shows the field message or the words of the refusal and stays open. */
  submit: (reason: string) => Promise<void>;
  onClose: () => void;
}

/** A reason of 5 to 300 characters before an action that tells somebody why (return a note, withdraw a note). */
export function NoteReasonDialog({
  title,
  description,
  confirmLabel,
  cancelLabel,
  danger = false,
  submit,
  onClose,
}: Props) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setFormError(null);
    const problem = checkReason(reason);
    setError(problem ?? undefined);
    if (problem || busy) return;
    setBusy(true);
    try {
      await submit(reason.trim());
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.reason) setError(fields.reason);
      else setFormError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={busy}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={() => void run()}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className={styles.dialog}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextArea
          label="Reason"
          required
          rows={3}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setError(undefined);
          }}
          error={error}
          helper={`${reason.trim().length} of ${REASON_MAX}. Write 5 to ${REASON_MAX} characters.`}
          disabled={busy}
        />
      </div>
    </Modal>
  );
}
