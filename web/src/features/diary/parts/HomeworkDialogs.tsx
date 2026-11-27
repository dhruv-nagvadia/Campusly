import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { HomeworkDetailDto } from '@/api/dto/diary';
import {
  useReviewAllSubmissionsMutation,
  useWithdrawHomeworkMutation,
} from '@/api/endpoints/diary';
import { Alert, Button, Modal, TextArea, TextField, useToast } from '@/components/ui';
import { checkReason, checkRemark, REASON_MAX, REMARK_MAX } from '@/domain/diary';
import { serverFields } from '../../students/forms';
import styles from '../diary.module.css';

interface Props {
  schoolId: string;
  homework: HomeworkDetailDto;
  onClose: () => void;
}

/** Withdraw a homework: a reason of 5 to 300 characters; it stays on the school record as Withdrawn (HW10). */
export function WithdrawHomeworkDialog({ schoolId, homework, onClose }: Props) {
  const toast = useToast();
  const [withdraw, { isLoading }] = useWithdrawHomeworkMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async () => {
    setFormError(null);
    const trimmed = reason.trim();
    const problem = trimmed ? checkReason(reason) : 'Write a reason.';
    setError(problem ?? undefined);
    if (problem) return;
    try {
      const r = await withdraw({
        schoolId,
        homeworkId: homework.id,
        body: { reason: trimmed },
      }).unwrap();
      toast(
        r.notified > 0
          ? `${r.message} ${r.notified} ${r.notified === 1 ? 'family was' : 'families were'} told.`
          : r.message,
      );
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
      title="Withdraw this homework?"
      description="It disappears from every Diary and stays on the school record as Withdrawn. Families that had opened it are told."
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
        <TextArea
          label="Reason"
          required
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={error}
          helper={`${reason.trim().length} of ${REASON_MAX}. Write 5 to ${REASON_MAX} characters.`}
        />
      </div>
    </Modal>
  );
}

/** Mark every Submitted row as reviewed with one remark (default "Checked"); children asked to redo are not included (HW13). */
export function ReviewAllDialog({ schoolId, homework, onClose }: Props) {
  const toast = useToast();
  const [reviewAll, { isLoading }] = useReviewAllSubmissionsMutation();
  const [remark, setRemark] = useState('Checked');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const n = homework.reviewAllCount;

  const submit = async () => {
    setFormError(null);
    const problem = checkRemark(remark, false);
    setError(problem ?? undefined);
    if (problem) return;
    try {
      const r = await reviewAll({
        schoolId,
        homeworkId: homework.id,
        body: remark.trim() ? { remark: remark.trim() } : {},
      }).unwrap();
      toast(r.message);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.remark) setError(fields.remark);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={`Mark ${n} ${n === 1 ? 'submission' : 'submissions'} as reviewed?`}
      description="Children who were asked to redo are not included. Parents see your remark."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Not now
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Mark reviewed
          </Button>
        </>
      }
    >
      <div className={styles.dialog}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField
          label="Remark"
          value={remark}
          onChange={(e) => setRemark(e.target.value)}
          error={error}
          helper={`${remark.trim().length} of ${REMARK_MAX}. Optional.`}
          autoComplete="off"
        />
      </div>
    </Modal>
  );
}
