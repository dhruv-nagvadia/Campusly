import { useState } from 'react';
import type { PlanRequestDto } from '@/api/dto/syllabus';
import { errorMessage } from '@/api/dto/common';
import { useDecidePlanRequestMutation, useWithdrawPlanRequestMutation } from '@/api/endpoints/syllabus';
import { Alert, Button, Modal, TextArea, useToast } from '@/components/ui';
import { serverFields } from '../../students/forms';
import { PLAN_REASON_MAX, PLAN_NOTE_MIN, planRange } from './planDraft';
import styles from './planDates.module.css';

export type RequestDialog = { kind: 'approve' | 'reject' | 'withdraw'; request: PlanRequestDto };

interface Props {
  schoolId: string;
  dialog: RequestDialog | null;
  onClose: () => void;
}

/** Approve, reject (with a note) and withdraw of a date-change request. Renders nothing while `dialog` is null. */
export function PlanRequestDialogs({ schoolId, dialog, onClose }: Props) {
  if (!dialog) return null;
  if (dialog.kind === 'withdraw') return <WithdrawDialog key={dialog.request.id} schoolId={schoolId} request={dialog.request} onClose={onClose} />;
  return <DecideDialog key={`${dialog.request.id}-${dialog.kind}`} schoolId={schoolId} request={dialog.request} reject={dialog.kind === 'reject'} onClose={onClose} />;
}

function DecideDialog({ schoolId, request, reject, onClose }: { schoolId: string; request: PlanRequestDto; reject: boolean; onClose: () => void }) {
  const toast = useToast();
  const [decide, { isLoading }] = useDecidePlanRequestMutation();
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const raiser = request.raisedBy.name;

  const submit = async () => {
    setFormError(null);
    const text = note.trim();
    if (reject && text.length < PLAN_NOTE_MIN) {
      setNoteError(`Write at least ${PLAN_NOTE_MIN} characters so ${raiser} knows why.`);
      return;
    }
    if (text.length > PLAN_REASON_MAX) {
      setNoteError(`Write up to ${PLAN_REASON_MAX} characters.`);
      return;
    }
    setNoteError(undefined);
    try {
      const r = await decide({ schoolId, requestId: request.id, body: reject ? { decision: 'reject', note: text } : { decision: 'approve' } }).unwrap();
      toast(r.message);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.note) setNoteError(fields.note);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={reject ? `Reject ${request.number}` : `Approve ${request.number}`}
      description={
        reject
          ? `${request.chapterName}, ${request.divisionLabel} ${request.subjectName}. The dates stay as they are.`
          : `The dates of ${request.chapterName} for ${request.divisionLabel} ${request.subjectName} change to ${planRange(request.newStart, request.newEnd)} at once, and ${raiser} is told.`
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant={reject ? 'danger' : 'primary'} loading={isLoading} onClick={() => void submit()}>
            {reject ? 'Reject' : 'Approve'}
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {reject && (
          <TextArea
            label={`Note (sent to ${raiser})`}
            required
            value={note}
            maxLength={PLAN_REASON_MAX}
            onChange={(e) => setNote(e.target.value)}
            error={noteError}
            helper={`${note.trim().length} of ${PLAN_REASON_MAX}. Write ${PLAN_NOTE_MIN} to ${PLAN_REASON_MAX} characters.`}
          />
        )}
      </div>
    </Modal>
  );
}

function WithdrawDialog({ schoolId, request, onClose }: { schoolId: string; request: PlanRequestDto; onClose: () => void }) {
  const toast = useToast();
  const [withdraw, { isLoading }] = useWithdrawPlanRequestMutation();
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async () => {
    setFormError(null);
    try {
      const r = await withdraw({ schoolId, requestId: request.id }).unwrap();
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
      title={`Withdraw ${request.number}`}
      description={`${request.chapterName} keeps its current dates. You can send a new request later.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Keep request
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void submit()}>
            Withdraw request
          </Button>
        </>
      }
    >
      {formError && <Alert tone="danger">{formError}</Alert>}
    </Modal>
  );
}
