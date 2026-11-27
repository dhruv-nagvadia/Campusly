import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import { useAskCorrectionMutation } from '@/api/endpoints/staff';
import { Alert, Button, Modal, TextField, useToast } from '@/components/ui';
import { correctionSchema } from '@/lib/validationStaff';
import styles from '../staff.module.css';

interface CorrectionModalProps {
  schoolId: string;
  onClose: () => void;
}

/** Flow 5, screen 12: A person cannot edit their own record, so they tell HR what is wrong. */
export function CorrectionModal({ schoolId, onClose }: CorrectionModalProps) {
  const toast = useToast();
  const [ask, { isLoading }] = useAskCorrectionMutation();
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const send = async () => {
    setFormError(null);
    const parsed = correctionSchema.safeParse({ message });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    try {
      await ask({ schoolId, body: { message: parsed.data.message } }).unwrap();
      toast('Sent to HR. They will update your record.');
      onClose();
    } catch (e) {
      const field = isApiError(e) ? e.data.fields?.message : undefined;
      if (field) setError(field);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Ask for a correction"
      description="You cannot change your own record. Tell HR what is wrong and they will fix it."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={() => void send()} loading={isLoading}>
            Send to HR
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField label="What should change" required maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="For example: my qualification should read M.Sc., B.Ed." error={error} />
      </div>
    </Modal>
  );
}
