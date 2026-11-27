import { useState } from 'react';
import { Button, Modal, TextArea } from '@/components/ui';
import { MARK_ON_BEHALF_REASON_MAX, MARK_ON_BEHALF_REASON_MIN } from '@/domain/marks';
import styles from '../marks.module.css';

export interface MarksBehalfDialogProps {
  /** "7-B Mathematics" for the heading. */
  sheetLabel: string;
  /** The teacher the sheet belongs to, or null when nobody is allocated. */
  ownerName: string | null;
  /** The reason typed (5 to 200 characters); the page then repeats the save with `onBehalfReason`. */
  onConfirm: (reason: string) => void;
  onClose: () => void;
}

const SUGGESTIONS = ['Teacher on leave', 'Teacher has left', 'Late entry', 'Teacher asked the exam cell'] as const;

/** Screen b6, dialog 2: the reason for entering marks on behalf of a teacher, asked once before the first save, submit or import. Nothing is saved until Continue. */
export function MarksBehalfDialog({ sheetLabel, ownerName, onConfirm, onClose }: MarksBehalfDialogProps) {
  const [reason, setReason] = useState('');
  const trimmed = reason.trim();
  const valid = trimmed.length >= MARK_ON_BEHALF_REASON_MIN && trimmed.length <= MARK_ON_BEHALF_REASON_MAX;
  return (
    <Modal
      open
      onClose={onClose}
      title={ownerName ? `Entering marks for ${ownerName}` : `Entering marks for ${sheetLabel}`}
      description={ownerName ? sheetLabel : `${sheetLabel} has no teacher allocated.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!valid} onClick={() => onConfirm(trimmed)}>
            Continue
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        <TextArea
          label="Reason"
          required
          rows={3}
          value={reason}
          maxLength={MARK_ON_BEHALF_REASON_MAX}
          onChange={(e) => setReason(e.target.value)}
          helper={`${MARK_ON_BEHALF_REASON_MIN} to ${MARK_ON_BEHALF_REASON_MAX} characters.`}
          error={trimmed.length > 0 && trimmed.length < MARK_ON_BEHALF_REASON_MIN ? `Write at least ${MARK_ON_BEHALF_REASON_MIN} characters.` : undefined}
          autoFocus
        />
        <div className={styles.chips} role="group" aria-label="Suggested reasons">
          {SUGGESTIONS.map((s) => (
            <Button key={s} variant="secondary" size="sm" onClick={() => setReason(s)}>
              {s}
            </Button>
          ))}
        </div>
        <p className={styles.counter} aria-live="polite">{`${trimmed.length} of ${MARK_ON_BEHALF_REASON_MAX}`}</p>
        <p className={styles.small}>The reason is recorded once on this sheet. The history shows your name and the teacher&apos;s name for every change. The teacher is told.</p>
      </div>
    </Modal>
  );
}
