import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { WebhookRowDto } from '@/api/dto/online';
import { useResolveWebhookMutation } from '@/api/endpoints/online';
import { Alert, Button, Modal, TextArea, useToast } from '@/components/ui';
import { EVENT_LABELS, RESOLVE_NOTE_MAX, RESOLVE_NOTE_MIN, resolveNoteError } from '@/domain/onlinePay';
import { formatPaise } from '@/lib/format';
import { serverFields } from '../../../students/forms';
import feeStyles from '../../fees.module.css';

interface Props {
  schoolId: string;
  row: WebhookRowDto;
  onClose: () => void;
}

/** "Mark resolved": a parked payment is closed with a note (for example "Refunded on the gateway dashboard"). Nothing is changed or deleted; the note is added. */
export function ResolveModal({ schoolId, row, onClose }: Props) {
  const toast = useToast();
  const [resolve, { isLoading }] = useResolveWebhookMutation();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async () => {
    setFormError(null);
    const problem = resolveNoteError(note);
    if (problem) return setError(problem);
    setError(undefined);
    try {
      await resolve({ schoolId, id: row.id, body: { note: note.trim() } }).unwrap();
      toast('Marked resolved.');
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.note) setError(fields.note);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Mark resolved"
      description={`${EVENT_LABELS[row.event]} · ${row.orderNo || 'No order'} · ${formatPaise(row.amount)}. ${row.note}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Mark resolved
          </Button>
        </>
      }
    >
      <div className={feeStyles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextArea
          label="Note"
          required
          value={note}
          onChange={(e) => setNote(e.target.value)}
          error={error}
          helper={`${RESOLVE_NOTE_MIN} to ${RESOLVE_NOTE_MAX} characters, for example "Refunded on the gateway dashboard" · ${note.trim().length}/${RESOLVE_NOTE_MAX}`}
        />
        <p className={feeStyles.small}>The event stays in the log with your name and this note. The payment is not posted to the fees.</p>
      </div>
    </Modal>
  );
}
