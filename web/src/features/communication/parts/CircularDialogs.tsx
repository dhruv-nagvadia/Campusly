import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { CircularDetailDto } from '@/api/dto/communication';
import { useCancelCircularMutation, useRemindCircularMutation, useWithdrawCircularMutation } from '@/api/endpoints/communication';
import { Alert, Button, Modal, TextArea, useToast } from '@/components/ui';
import { REASON_MAX, checkReason } from '@/domain/communication';
import { serverFields } from '../../students/forms';
import styles from '../circularDetail.module.css';

interface Props {
  schoolId: string;
  circular: CircularDetailDto;
  onClose: () => void;
}

/** Withdraw a sent circular: a reason of 5 to 300 characters; it stays on record with the tag Withdrawn (R8). */
export function WithdrawDialog({ schoolId, circular, onClose }: Props) {
  const toast = useToast();
  const [withdraw, { isLoading }] = useWithdrawCircularMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async () => {
    setFormError(null);
    const problem = checkReason(reason);
    setError(problem ?? undefined);
    if (problem) return;
    try {
      const r = await withdraw({ schoolId, circularId: circular.id, reason: reason.trim() }).unwrap();
      toast(r.message);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.reason) setError(fields.reason);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={`Withdraw ${circular.number}?`}
      description="It stays on record with the tag Withdrawn. Parents see the tag and your reason. Nothing is sent by this."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Keep it
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void submit()}>
            Withdraw
          </Button>
        </>
      }
    >
      <div className={styles.dialog}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextArea label="Reason" required rows={3} value={reason} onChange={(e) => setReason(e.target.value)} error={error} helper={`${reason.trim().length} of ${REASON_MAX}. Write 5 to ${REASON_MAX} characters.`} />
      </div>
    </Modal>
  );
}

/** The writer draws back a circular that is still waiting for approval. */
export function CancelDialog({ schoolId, circular, onClose }: Props) {
  const toast = useToast();
  const [cancel, { isLoading }] = useCancelCircularMutation();
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async () => {
    setFormError(null);
    try {
      const r = await cancel({ schoolId, circularId: circular.id }).unwrap();
      toast(r.message);
      onClose();
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={`Cancel ${circular.number}?`}
      description="It is not sent and the approval request is withdrawn. You can write a new circular later."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Keep it
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void submit()}>
            Cancel circular
          </Button>
        </>
      }
    >
      {formError && <Alert tone="danger">{formError}</Alert>}
    </Modal>
  );
}

/** Remind the families who have not read it: a paid reminder on WhatsApp and SMS, so it is confirmed first. */
export function RemindDialog({ schoolId, circular, unread, onClose }: Props & { unread: number }) {
  const toast = useToast();
  const [remind, { isLoading }] = useRemindCircularMutation();
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async () => {
    setFormError(null);
    try {
      const r = await remind({ schoolId, circularId: circular.id }).unwrap();
      toast(r.message);
      if (r.creditsShort) toast('Message credits ran out. Some reminders were not sent.', 'warning');
      onClose();
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={`Remind ${unread} ${unread === 1 ? 'family' : 'families'}?`}
      description={`${unread === 1 ? 'This family has' : `These ${unread} families have`} not read ${circular.number}. A reminder goes on WhatsApp and SMS and uses message credits.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Not now
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Remind
          </Button>
        </>
      }
    >
      {formError && <Alert tone="danger">{formError}</Alert>}
    </Modal>
  );
}
