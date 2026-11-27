import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import { useDiscardImportDraftMutation } from '@/api/endpoints/studentImport';
import { Alert, Button, Modal, useToast } from '@/components/ui';
import styles from '../studentImport.module.css';

/** Throws away the open draft. Nothing was saved, so only the uploaded file and the fixes made so far are lost. */
export function DiscardModal({ schoolId, jobId, fileName, onClose, onDone }: { schoolId: string; jobId: string; fileName: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [discard, { isLoading }] = useDiscardImportDraftMutation();
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setError(null);
    try {
      await discard({ schoolId, jobId }).unwrap();
      toast('Draft discarded');
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Discard this draft?"
      description={`${fileName} and the fixes made so far are removed. No students were saved, so no student is affected.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Keep draft
          </Button>
          <Button variant="danger" onClick={() => void run()} loading={isLoading}>
            Discard draft
          </Button>
        </div>
      }
    >
      {error && <Alert tone="danger">{error}</Alert>}
    </Modal>
  );
}
