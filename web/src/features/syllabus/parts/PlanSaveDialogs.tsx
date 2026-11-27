import { AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import type { PlanWarningDto } from '@/api/dto/syllabus';
import { Alert, Button, Modal, TextArea } from '@/components/ui';
import { PLAN_REASON_MAX, PLAN_REASON_MIN, plural } from './planDraft';
import styles from './planDates.module.css';

interface ExcludeProps {
  /** "3. Linear equations" */
  chapterName: string;
  divisionLabel: string;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

/** Reason for "Not for this division" (10 to 200 characters). It only changes the draft; the dates page saves it. */
export function PlanExcludeModal({ chapterName, divisionLabel, onClose, onConfirm }: ExcludeProps) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const submit = () => {
    const text = reason.trim();
    if (text.length < PLAN_REASON_MIN || text.length > PLAN_REASON_MAX) {
      setError(`Write ${PLAN_REASON_MIN} to ${PLAN_REASON_MAX} characters.`);
      return;
    }
    onConfirm(text);
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Not for this division"
      description={`${chapterName} will not count for ${divisionLabel} and takes no dates. The class syllabus does not change. The change is saved with the dates.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit}>Mark not for this division</Button>
        </>
      }
    >
      <TextArea
        label="Reason"
        required
        value={reason}
        maxLength={PLAN_REASON_MAX}
        onChange={(e) => setReason(e.target.value)}
        error={error}
        helper={`${reason.trim().length} of ${PLAN_REASON_MAX}. Write ${PLAN_REASON_MIN} to ${PLAN_REASON_MAX} characters.`}
      />
    </Modal>
  );
}

interface WarningsProps {
  warnings: PlanWarningDto[];
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

/** Warnings never block a save, but the person confirms them once; the keys go to the server as `acknowledged`. */
export function PlanWarningsModal({ warnings, saving, error, onClose, onConfirm }: WarningsProps) {
  return (
    <Modal
      open
      onClose={onClose}
      locked={saving}
      title={`Save with ${plural(warnings.length, 'warning')}?`}
      description="You can save these dates as they are. The warnings stay on the plan."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Go back
          </Button>
          <Button loading={saving} onClick={onConfirm}>
            Save anyway
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <ul className={styles.warningList}>
          {warnings.map((w) => (
            <li key={w.key} className={styles.warningLine}>
              <AlertTriangle size={14} aria-hidden="true" />
              <span>{w.message}</span>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
