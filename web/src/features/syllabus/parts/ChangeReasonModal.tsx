import { useState } from 'react';
import type { DropWarningDto } from '@/api/dto/syllabus';
import { Alert, Button, Modal, TextArea } from '@/components/ui';
import { reasonError, SYLLABUS_LIMITS } from '@/domain/syllabus';
import type { DropNote, PlannedChange } from '../tree';
import { plural } from '../syllabusUi';
import styles from '../syllabusTree.module.css';

interface Props {
  changes: PlannedChange[];
  /** Dropped chapters that divisions have progress in, known from the page. */
  drops: DropNote[];
  /** The same warning when the server asked for a confirmation. */
  serverWarnings: DropWarningDto[] | null;
  saving: boolean;
  error: string | null;
  /** A message from the server about the reason box. */
  reasonServerError: string | null;
  onSubmit: (reason: string, confirm: boolean) => void;
  onClose: () => void;
}

/** Flow 14c-1, screen c2: one reason (10 to 200 characters) for the whole batch of changes to a Published syllabus. */
export function ChangeReasonModal({ changes, drops, serverWarnings, saving, error, reasonServerError, onSubmit, onClose }: Props) {
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const warnings: DropWarningDto[] = serverWarnings ?? drops.map((d) => ({ chapterId: d.chapterId, chapterName: d.chapterName, divisions: d.divisions }));
  const needsConfirm = warnings.length > 0;
  const problem = (tried ? reasonError(reason) : null) ?? reasonServerError ?? undefined;
  const { reasonMin, reasonMax } = SYLLABUS_LIMITS;

  return (
    <Modal
      open
      onClose={onClose}
      locked={saving}
      size="md"
      title="Save changes to the published syllabus"
      description="One reason covers all the changes below. It is kept in the change log, and the teachers of this subject are told."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Keep editing
          </Button>
          <Button
            loading={saving}
            onClick={() => {
              setTried(true);
              if (reasonError(reason) === null) onSubmit(reason.trim(), needsConfirm);
            }}
          >
            {needsConfirm ? 'Confirm and save changes' : 'Save changes'}
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <ul className={styles.changeList} aria-label="Changes to save">
          {changes.map((c) => (
            <li key={c.text}>{c.text}</li>
          ))}
        </ul>
        {warnings.length > 0 && (
          <Alert tone="warning" title="Chapters with progress">
            <ul className={styles.changeList}>
              {warnings.map((w) => (
                <li key={w.chapterId}>{`${plural(w.divisions, 'division has', 'divisions have')} completed ${w.chapterName}. It will be marked Dropped and kept in the history.`}</li>
              ))}
            </ul>
          </Alert>
        )}
        <TextArea
          label="Reason for this change"
          required
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={problem}
          helper={`${reason.trim().length} of ${reasonMax} characters. Write ${reasonMin} to ${reasonMax}.`}
        />
      </div>
    </Modal>
  );
}
