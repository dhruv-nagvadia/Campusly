import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ExamLimitsDto } from '@/api/dto/exams';
import { useDeleteExamMutation, useReopenExamSetupMutation } from '@/api/endpoints/exams';
import { Alert, Button, Modal, TextArea, useToast } from '@/components/ui';
import { serverFields } from '@/features/students/forms';
import styles from '../exams.module.css';

/** a2: "Delete {exam}?" names the exam and the effect; the server refuses an exam that is not Planned, has a dated paper or is in a formula. */
export function DeleteExamDialog({ schoolId, examId, name, onClose, onDeleted }: { schoolId: string; examId: string; name: string; onClose: () => void; onDeleted: () => void }) {
  const [remove, { isLoading }] = useDeleteExamMutation();
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setError(null);
    try {
      await remove({ schoolId, examId }).unwrap();
      onDeleted();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={`Delete ${name}?`}
      description="The exam and all its papers and components are removed. This cannot be undone."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Keep exam
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void run()}>
            Delete exam
          </Button>
        </div>
      }
    >
      {error && <Alert tone="danger">{error}</Alert>}
    </Modal>
  );
}

/** a2: the Principal reopens the setup of an exam after marks entry started. A reason of 10 to 200 characters is required. */
export function ReopenDialog({ schoolId, examId, name, limits, onClose }: { schoolId: string; examId: string; name: string; limits: Pick<ExamLimitsDto, 'reopenReasonMin' | 'reopenReasonMax'>; onClose: () => void }) {
  const toast = useToast();
  const [reopen, { isLoading }] = useReopenExamSetupMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const len = reason.trim().length;
  const run = async () => {
    setFormError(null);
    if (len < limits.reopenReasonMin || len > limits.reopenReasonMax) {
      setError(`Give a reason of ${limits.reopenReasonMin} to ${limits.reopenReasonMax} characters.`);
      return;
    }
    setError(null);
    try {
      const res = await reopen({ schoolId, examId, body: { reason: reason.trim() } }).unwrap();
      toast(res.message || 'Setup reopened.');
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
      title={`Reopen the setup of ${name}?`}
      description="The exam cell is told and the exam is marked Reopened. Marks already entered are not changed."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void run()}>
            Reopen setup
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextArea
          label="Reason"
          required
          value={reason}
          maxLength={limits.reopenReasonMax}
          onChange={(e) => {
            setReason(e.target.value);
            setError(null);
          }}
          error={error ?? undefined}
          helper={`${len} of ${limits.reopenReasonMax} characters. At least ${limits.reopenReasonMin}.`}
        />
      </div>
    </Modal>
  );
}

/** a2: unticking a class that already has papers asks first; the papers go when the exam is saved. */
export function RemoveClassDialog({ label, papers, onCancel, onConfirm }: { label: string; papers: number; onCancel: () => void; onConfirm: () => void }) {
  return (
    <Modal
      open
      onClose={onCancel}
      title={`Remove ${label} and its ${papers} ${papers === 1 ? 'paper' : 'papers'}?`}
      description="The papers go when you save the exam. Until then you can tick the class again."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onCancel}>
            Keep class
          </Button>
          <Button variant="danger" onClick={onConfirm}>
            Remove class
          </Button>
        </div>
      }
    />
  );
}
