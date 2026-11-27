import { useRef, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import { useGiveMarksGraceMutation, useRemoveMarksGraceMutation } from '@/api/endpoints/marks';
import { Alert, Button, Modal, TextArea, useToast } from '@/components/ui';
import { MARK_GRACE_REASON_MAX, MARKS_TEXTS } from '@/domain/marks';
import { newRequestId } from '../marksGridUi';
import page from '../marks.module.css';

interface GiveProps {
  schoolId: string;
  examId: string;
  classId: string;
  /** The rows chosen, or null for "every listed paper within the limits". */
  lines: { studentId: string; subjectId: string; marks: number }[] | null;
  /** Papers the person sees in the heading. */
  count: number;
  onClose: () => void;
  onDone: () => void;
}

/** b11, dialog 1: give grace to the chosen papers, or to every listed paper. The reason is optional. Each paper is flagged on its mark sheet. */
export function GiveGraceDialog({ schoolId, examId, classId, lines, count, onClose, onDone }: GiveProps) {
  const toast = useToast();
  const [give, { isLoading }] = useGiveMarksGraceMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(newRequestId());
  const all = lines === null;

  const submit = async () => {
    setError(null);
    try {
      const res = await give({
        schoolId,
        body: { examId, classId, ...(all ? { all: true } : { lines }), ...(reason.trim() ? { reason: reason.trim() } : {}), clientRequestId: requestId.current },
      }).unwrap();
      toast(res.skipped.length > 0 ? `${res.message} ${res.skipped.length} skipped: ${res.skipped[0]?.reason ?? ''}` : res.message);
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={() => !isLoading && onClose()}
      title={all ? 'Give grace to every listed paper?' : `Give grace to ${count} ${count === 1 ? 'paper' : 'papers'}?`}
      description={all ? 'Each paper gets the most grace the limit allows. A student over the subject limit is skipped.' : 'Each paper is flagged on its mark sheet. The entered marks stay as they are.'}
      locked={isLoading}
      footer={
        <div className={page.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} disabled={!all && count === 0} onClick={() => void submit()}>
            {all ? 'Give grace to all' : 'Give grace'}
          </Button>
        </div>
      }
    >
      <div className={page.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <TextArea label="Note (optional)" rows={3} value={reason} maxLength={MARK_GRACE_REASON_MAX} onChange={(e) => setReason(e.target.value)} helper={`Up to ${MARK_GRACE_REASON_MAX} characters. It is kept in the grace record.`} />
        <p className={page.counter} aria-live="polite">{`${reason.trim().length} of ${MARK_GRACE_REASON_MAX}`}</p>
      </div>
    </Modal>
  );
}

interface RemoveProps {
  schoolId: string;
  graceId: string;
  /** "Aarav Patel, Mathematics, +1 grace" */
  label: string;
  onClose: () => void;
  onDone: () => void;
}

/** b11, dialog 2: remove one grace. The record stays in the history, the total goes back to the entered marks. */
export function RemoveGraceDialog({ schoolId, graceId, label, onClose, onDone }: RemoveProps) {
  const toast = useToast();
  const [remove, { isLoading }] = useRemoveMarksGraceMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(newRequestId());

  const submit = async () => {
    setError(null);
    try {
      const res = await remove({ schoolId, graceId, body: { ...(reason.trim() ? { reason: reason.trim() } : {}), clientRequestId: requestId.current } }).unwrap();
      toast(res.message || MARKS_TEXTS.graceRemoved);
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={() => !isLoading && onClose()}
      title="Remove this grace?"
      description={`${label}. The total goes back to the entered marks. The record stays in the history.`}
      locked={isLoading}
      footer={
        <div className={page.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Keep grace
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void submit()}>
            Remove grace
          </Button>
        </div>
      }
    >
      <div className={page.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <TextArea label="Note (optional)" rows={3} value={reason} maxLength={MARK_GRACE_REASON_MAX} onChange={(e) => setReason(e.target.value)} helper={`Up to ${MARK_GRACE_REASON_MAX} characters.`} />
      </div>
    </Modal>
  );
}
