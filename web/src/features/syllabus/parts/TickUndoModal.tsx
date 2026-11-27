import { useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import { useUndoTickMutation } from '@/api/endpoints/syllabusProgress';
import { Alert, Button, Modal, TextArea, useToast } from '@/components/ui';
import { id } from '@/lib/ids';
import { serverFields } from '../../students/forms';
import { REASON_MAX, REASON_MIN, STALE_CODES } from './progressUi';
import { useStaleRefresh, type TickScope } from './tickCalls';
import styles from './progress.module.css';

export interface UndoTarget {
  chapterId: string;
  chapterName: string;
  /** Null undoes every tick of the chapter. */
  topicId: string | null;
  topicName: string | null;
  /** The tick was recorded on an earlier day: a reason is required (R19). */
  needsReason: boolean;
}

interface Props {
  scope: TickScope;
  target: UndoTarget | null;
  onClose: () => void;
}

/** Undo of a topic tick or of a whole chapter. Same day: a confirmation. A later day: a reason of 10 to 200 characters. */
export function TickUndoModal({ scope, target, onClose }: Props) {
  if (!target) return null;
  return <UndoDialog key={`${target.chapterId}-${target.topicId ?? ''}`} scope={scope} target={target} onClose={onClose} />;
}

function UndoDialog({ scope, target, onClose }: { scope: TickScope; target: UndoTarget; onClose: () => void }) {
  const toast = useToast();
  const refresh = useStaleRefresh();
  const [undo, { isLoading }] = useUndoTickMutation();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const what = target.topicName ? `${target.topicName} (${target.chapterName})` : target.chapterName;

  const submit = async () => {
    setFormError(null);
    const text = reason.trim();
    if (target.needsReason && text.length < REASON_MIN) {
      setReasonError('Write at least 10 characters so the Coordinator knows why.');
      return;
    }
    if (text.length > REASON_MAX) {
      setReasonError(`Write up to ${REASON_MAX} characters.`);
      return;
    }
    setReasonError(undefined);
    try {
      const r = await undo({
        ...scope,
        body: { chapterId: target.chapterId, ...(target.topicId ? { topicId: target.topicId } : {}), ...(text ? { reason: text } : {}), clientRequestId: id('und') },
      }).unwrap();
      toast(r.message);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.reason) setReasonError(fields.reason);
      else if (errorCode(e) === 'REASON_REQUIRED') setReasonError(errorMessage(e));
      else {
        setFormError(errorMessage(e));
        const code = errorCode(e);
        if (code && STALE_CODES.includes(code)) refresh();
      }
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={target.topicName ? 'Undo this tick?' : `Undo ${target.chapterName}?`}
      description={
        target.topicName
          ? `${what}. The tick is removed and nothing else changes.`
          : `Every tick of ${target.chapterName} is removed, so it is no longer done.`
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void submit()}>
            Undo tick
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {target.needsReason && (
          <>
            <p className={styles.small}>This tick was saved on an earlier day. The Coordinator is told why you undo it.</p>
            <TextArea
              label="Reason"
              required
              value={reason}
              maxLength={REASON_MAX}
              error={reasonError}
              helper={`${reason.trim().length} of ${REASON_MAX}. Write ${REASON_MIN} to ${REASON_MAX} characters.`}
              onChange={(e) => setReason(e.target.value)}
            />
          </>
        )}
      </div>
    </Modal>
  );
}
