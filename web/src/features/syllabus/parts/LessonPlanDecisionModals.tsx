import { useState } from 'react';
import { Alert, Button, Modal, TextArea } from '@/components/ui';
import { REMARK_MAX, REMARK_MIN, remarkProblem, weekStart } from './lessonPlanReviewUi';
import styles from '../lessonPlanReview.module.css';

/** What the dialog is about. `version` is the version the reviewer read; a newer one is refused by the server. */
export interface DecisionTarget {
  mode: 'return' | 'reopen';
  planId: string;
  version: number;
  teacherName: string;
  weekLabel: string;
  limits?: { remarkMin: number; remarkMax: number };
}

interface Props {
  target: DecisionTarget;
  /** The text typed so far; kept by the page so an error or a newer version never loses it. */
  draft: string;
  onDraft: (text: string) => void;
  saving: boolean;
  /** The server's answer to the last press, shown as one danger alert inside the dialog. */
  error: string | null;
  /** The teacher saved a newer version: the remark can no longer be sent for the version read. */
  stale: boolean;
  /** Message of the server for the remark box itself. */
  fieldError: string | null;
  onSubmit: (remark: string) => void;
  onClose: () => void;
  /** Close and open the plan so the newer version can be read. */
  onRead: () => void;
}

/** Return (and Reopen) need a remark of 10 to 500 characters, checked before sending. Escape closes unless a call is running. */
export function DecisionDialog({ target, draft, onDraft, saving, error, stale, fieldError, onSubmit, onClose, onRead }: Props) {
  const [tried, setTried] = useState(false);
  const min = target.limits?.remarkMin ?? REMARK_MIN;
  const max = target.limits?.remarkMax ?? REMARK_MAX;
  const reopen = target.mode === 'reopen';
  const problem = (tried ? remarkProblem(draft, min, max) : null) ?? fieldError ?? undefined;

  return (
    <Modal
      open
      onClose={onClose}
      locked={saving}
      size="md"
      title={reopen ? 'Reopen this plan?' : `Return ${target.teacherName}'s plan?`}
      description={reopen ? `It goes back to ${target.teacherName} as Returned.` : `The plan for the week of ${weekStart(target.weekLabel)} goes back to ${target.teacherName}.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          {stale ? (
            <Button onClick={onRead}>Read the new version</Button>
          ) : (
            <Button
              variant={reopen ? 'primary' : 'danger'}
              loading={saving}
              onClick={() => {
                setTried(true);
                if (remarkProblem(draft, min, max) === null) onSubmit(draft.trim());
              }}
            >
              {reopen ? 'Reopen plan' : 'Return plan'}
            </Button>
          )}
        </div>
      }
    >
      <div className={styles.dialogStack}>
        {error && <Alert tone={stale ? 'warning' : 'danger'}>{error}</Alert>}
        <TextArea
          label="Remark"
          required
          rows={4}
          value={draft}
          onChange={(e) => onDraft(e.target.value)}
          disabled={saving}
          error={problem}
          helper={`The teacher sees this at the top of the plan. ${draft.trim().length} of ${max} characters. Write ${min} to ${max}.`}
        />
      </div>
    </Modal>
  );
}
