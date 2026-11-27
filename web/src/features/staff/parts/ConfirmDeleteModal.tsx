import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import { Alert, Button, Modal, useToast } from '@/components/ui';
import styles from '../staff.module.css';

interface ConfirmDeleteModalProps {
  title: string;
  /** What will happen, in plain words. */
  body: string;
  /** The label on the red button, for example "Delete department". */
  action: string;
  /** Runs the delete; throws when the server refuses. */
  onConfirm: () => Promise<unknown>;
  done: string;
  onClose: () => void;
}

/** Delete confirmation for a department or a designation. The server still refuses when staff hold it. */
export function ConfirmDeleteModal({ title, body, action, onConfirm, done, onClose }: ConfirmDeleteModalProps) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      toast(done);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={busy}
      title={title}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void run()} loading={busy}>
            {action}
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <p>{body}</p>
      </div>
    </Modal>
  );
}
