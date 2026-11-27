import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { DutyDto } from '@/api/dto/examSeating';
import { useRemoveDutyMutation } from '@/api/endpoints/examSeating';
import { Alert, Button, Modal, TextField, useToast } from '@/components/ui';
import { DUTY_REASON_MAX } from '@/domain/examSeating';
import { dayText } from '../../sheet/sheetUi';
import { newKey } from '../seatingUi';
import styles from '../duties.module.css';

interface Props {
  schoolId: string;
  examId: string;
  duty: DutyDto | null;
  onClose: () => void;
}

/** a16 "Remove": a destructive confirmation that names the duty and says what the teacher is told. */
export function RemoveDutyDialog({ schoolId, examId, duty, onClose }: Props) {
  return (
    <Modal open={!!duty} onClose={onClose} title="Remove this duty?" size="sm">
      {duty && <RemoveBody key={duty.id} schoolId={schoolId} examId={examId} duty={duty} onClose={onClose} />}
    </Modal>
  );
}

function RemoveBody({ schoolId, examId, duty, onClose }: { schoolId: string; examId: string; duty: DutyDto; onClose: () => void }) {
  const toast = useToast();
  const [remove, state] = useRemoveDutyMutation();
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(newKey);
  const where = duty.roomName ?? 'the reserve list';
  const bad = reason.length > DUTY_REASON_MAX;

  const send = async () => {
    setProblem(null);
    try {
      const res = await remove({ schoolId, examId, dutyId: duty.id, body: { ...(reason.trim() ? { reason: reason.trim() } : {}), clientRequestId: requestId } }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      setRequestId(newKey());
      setProblem(isApiError(e) ? e.data.message : errorMessage(e));
    }
  };

  return (
    <div className={styles.dialog}>
      <p className={styles.muted}>
        {`Remove the duty of ${duty.staffName ?? 'nobody (unfilled)'} in ${where} on ${dayText(duty.date)}, ${duty.start} to ${duty.end}?`}
        {duty.published ? ` ${duty.staffName ?? 'The teacher'} is told that it is cancelled.` : ' It is a draft, so nobody is told.'}
      </p>
      <TextField label="Reason (optional)" value={reason} maxLength={DUTY_REASON_MAX + 20} onChange={(e) => setReason(e.target.value)} error={bad ? `Use at most ${DUTY_REASON_MAX} characters.` : undefined} />
      {problem && <Alert tone="danger">{problem}</Alert>}
      <div className={styles.saveButtons}>
        <Button variant="secondary" onClick={onClose} disabled={state.isLoading}>
          Cancel
        </Button>
        <Button variant="danger" loading={state.isLoading} disabled={bad} onClick={() => void send()}>
          Remove the duty
        </Button>
      </div>
    </div>
  );
}
