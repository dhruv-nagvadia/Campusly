import { useState } from 'react';
import type { StaffDto } from '@/api/dto/staff';
import { errorMessage, isApiError } from '@/api/dto/common';
import { useChangeStaffAccessMutation } from '@/api/endpoints/staff';
import { Alert, Button, Modal, TextField, useToast } from '@/components/ui';
import { accessChangeSchema } from '@/lib/validationStaff';
import styles from '../staff.module.css';

interface BlockAccessModalProps {
  staff: StaffDto;
  /** "block" asks for a reason; "unblock" only confirms. */
  action: 'block' | 'unblock';
  onClose: () => void;
}

/** Stops (or restores) the app access of one person without touching their staff record. */
export function BlockAccessModal({ staff, action, onClose }: BlockAccessModalProps) {
  const toast = useToast();
  const [change, { isLoading }] = useChangeStaffAccessMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const blocking = action === 'block';

  const run = async () => {
    setFormError(null);
    const parsed = accessChangeSchema.safeParse({ action, reason });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    try {
      await change({ schoolId: staff.schoolId, staffId: staff.id, body: { action, reason: parsed.data.reason } }).unwrap();
      toast(blocking ? `${staff.name} is blocked` : `${staff.name} can sign in again`);
      onClose();
    } catch (e) {
      const field = isApiError(e) ? e.data.fields?.reason : undefined;
      if (field) setError(field);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={blocking ? 'Block app access?' : 'Unblock app access?'}
      description={
        blocking
          ? `${staff.name} is signed out now and cannot sign in until someone with authority unblocks them. Their staff record, documents and history stay as they are.`
          : `${staff.name} will be able to sign in again.`
      }
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant={blocking ? 'danger' : 'primary'} onClick={() => void run()} loading={isLoading}>
            {blocking ? 'Block access' : 'Unblock access'}
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {blocking && <TextField label="Reason" required maxLength={200} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: phone lost, or under review" helper="Kept in the log with your name." error={error} />}
      </div>
    </Modal>
  );
}
