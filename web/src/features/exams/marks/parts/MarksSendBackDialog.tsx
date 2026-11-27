import { useRef, useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import { marksApi, useSendBackMarkSheetMutation } from '@/api/endpoints/marks';
import { useAppDispatch } from '@/app/hooks';
import { Alert, Button, Modal, TextArea, useToast } from '@/components/ui';
import { MARK_SEND_BACK_NOTE_MAX, MARK_SEND_BACK_NOTE_MIN, MARKS_TEXTS } from '@/domain/marks';
import { newRequestId } from '../marksGridUi';
import styles from '../marks.module.css';

export interface MarksSendBackDialogProps {
  schoolId: string;
  sheetId: string;
  /** "7-B Mathematics" for the heading. */
  sheetLabel: string;
  /** The teacher who will be told, or null when nobody is allocated. */
  teacherName?: string | null;
  onDone: () => void;
  onClose: () => void;
}

/** Screen b6, dialog 1: send a Submitted sheet back to Draft with a note the teacher is told. Every mark stays; the exam cell and the Principal only. */
export function MarksSendBackDialog({ schoolId, sheetId, sheetLabel, teacherName = null, onDone, onClose }: MarksSendBackDialogProps) {
  const toast = useToast();
  const dispatch = useAppDispatch();
  const [sendBack, { isLoading }] = useSendBackMarkSheetMutation();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const requestId = useRef(newRequestId());
  const trimmed = note.trim();
  const valid = trimmed.length >= MARK_SEND_BACK_NOTE_MIN && trimmed.length <= MARK_SEND_BACK_NOTE_MAX;

  const close = () => {
    if (isLoading) return;
    if (note.trim() !== '' && !confirmDiscard) setConfirmDiscard(true);
    else onClose();
  };

  const submit = async () => {
    setError(null);
    try {
      const res = await sendBack({ schoolId, sheetId, body: { note: trimmed, clientRequestId: requestId.current } }).unwrap();
      toast(res.message || MARKS_TEXTS.sentBack);
      onDone();
    } catch (e) {
      setError(errorMessage(e));
      // The sheet may have changed under the person (NOT_SUBMITTED): read it again.
      if (isApiError(e) && (e.data.code === 'NOT_SUBMITTED' || e.data.code === 'EXAM_LOCKED' || e.data.code === 'YEAR_CLOSED')) dispatch(marksApi.util.invalidateTags(['MarksSheets', 'MarksProgress']));
    }
  };

  const description = teacherName ? `The sheet returns to Draft. Every mark stays. ${teacherName} will be told.` : 'The sheet returns to Draft. Every mark stays. No teacher is allocated, so nobody will be told.';

  return (
    <Modal
      open
      onClose={close}
      title={`Send ${sheetLabel} back to the teacher?`}
      description={description}
      locked={isLoading}
      footer={
        confirmDiscard ? (
          <div className={styles.footerButtons}>
            <Button variant="secondary" onClick={() => setConfirmDiscard(false)}>
              Keep writing
            </Button>
            <Button variant="danger" onClick={onClose}>
              Discard this note?
            </Button>
          </div>
        ) : (
          <div className={styles.footerButtons}>
            <Button variant="secondary" onClick={close} disabled={isLoading}>
              Cancel
            </Button>
            <Button loading={isLoading} disabled={!valid} onClick={() => void submit()}>
              Send back
            </Button>
          </div>
        )
      }
    >
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <TextArea
          label="What should the teacher correct?"
          required
          rows={4}
          value={note}
          maxLength={MARK_SEND_BACK_NOTE_MAX}
          onChange={(e) => setNote(e.target.value)}
          helper={`${MARK_SEND_BACK_NOTE_MIN} to ${MARK_SEND_BACK_NOTE_MAX} characters.`}
          error={trimmed.length > 0 && trimmed.length < MARK_SEND_BACK_NOTE_MIN ? `Write at least ${MARK_SEND_BACK_NOTE_MIN} characters.` : undefined}
          autoFocus
        />
        <p className={styles.counter} aria-live="polite">{`${trimmed.length} of ${MARK_SEND_BACK_NOTE_MAX}`}</p>
      </div>
    </Modal>
  );
}
