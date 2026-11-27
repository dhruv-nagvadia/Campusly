import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { GuardianDto } from '@/api/dto/students';
import { useSetNotesBlockMutation } from '@/api/endpoints/diaryNotes';
import { Alert, Badge, Button, Drawer, Form, Modal, Switch, TextArea, TextField, useToast } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import styles from '../noteExtras.module.css';
import { BLOCK_REASON_MAX, checkBlockReason, checkLetterRef, LETTER_MAX } from './noteExtraHelpers';

const EFFECT = 'This parent will not receive or see any note about this child.';

interface Props {
  schoolId: string;
  studentId: string;
  studentName: string;
  guardian: GuardianDto;
  /** The Administrative Officer or the Principal: the switch is drawn. Others get only the chip, and the server sends them no flag at all. */
  canBlock: boolean;
}

/**
 * Flow 14b-II, screen b19: "Do not send notes" on one guardian row of the Family tab. A chip when the flag is set, and for the two roles
 * that may change it a switch that opens the reason drawer (switch on) or a confirmation (switch off).
 */
export function NotesBlockControl({ schoolId, studentId, studentName, guardian, canBlock }: Props) {
  const [dialog, setDialog] = useState<'on' | 'off' | null>(null);
  const block = guardian.notesBlock ?? null;
  if (!block && !canBlock) return null;
  const letter = block?.letterRef ? ` Letter: ${block.letterRef}.` : '';

  return (
    <div className={styles.block}>
      {block && (
        <>
          <ul className={styles.tags} aria-label="Notes">
            <li>
              <Badge tone="warning">Do not send notes</Badge>
            </li>
          </ul>
          <p className={styles.small}>{`${block.reason}. Set by ${block.by}, ${formatDate(block.at)}.${letter}`}</p>
        </>
      )}
      {canBlock && <Switch label="Do not send notes" checked={Boolean(block)} onChange={() => setDialog(block ? 'off' : 'on')} helper={block ? undefined : EFFECT} />}
      {dialog === 'on' && <BlockDrawer schoolId={schoolId} studentId={studentId} studentName={studentName} guardian={guardian} onClose={() => setDialog(null)} />}
      {dialog === 'off' && <UnblockModal schoolId={schoolId} studentId={studentId} guardian={guardian} onClose={() => setDialog(null)} />}
    </div>
  );
}

interface DialogProps {
  schoolId: string;
  studentId: string;
  guardian: GuardianDto;
  onClose: () => void;
}

function BlockDrawer({ schoolId, studentId, studentName, guardian, onClose }: DialogProps & { studentName: string }) {
  const toast = useToast();
  const [save, { isLoading }] = useSetNotesBlockMutation();
  const [reason, setReason] = useState('');
  const [letterRef, setLetterRef] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async () => {
    setFormError(null);
    const found: FormErrors = {};
    const r = checkBlockReason(reason);
    const l = checkLetterRef(letterRef);
    if (r) found.reason = r;
    if (l) found.letterRef = l;
    if (Object.keys(found).length > 0) {
      setErrors(found);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      const res = await save({ schoolId, studentId, guardianId: guardian.id, body: { blocked: true, reason: reason.trim(), ...(letterRef.trim() ? { letterRef: letterRef.trim() } : {}) } }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      title="Do not send notes"
      subtitle={`${guardian.name} · ${studentName}`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="danger" type="submit" form={`notes-block-form-${guardian.id}`} loading={isLoading}>
            Block notes
          </Button>
        </div>
      }
    >
      <Form
        id={`notes-block-form-${guardian.id}`}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className={styles.stack}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Alert tone="warning">{`${EFFECT} They are not told.`}</Alert>
          <TextArea
            label="Reason"
            required
            rows={4}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setErrors((cur) => ({ ...cur, reason: '' }));
            }}
            error={errors.reason || undefined}
            helper={`Only the Administrative Officer and the Principal can read this. ${reason.trim().length} of ${BLOCK_REASON_MAX} used.`}
          />
          <TextField
            label="Letter or order reference"
            value={letterRef}
            autoComplete="off"
            onChange={(e) => {
              setLetterRef(e.target.value);
              setErrors((cur) => ({ ...cur, letterRef: '' }));
            }}
            error={errors.letterRef || undefined}
            helper={`Optional, up to ${LETTER_MAX} characters. For example the court order number or the date of the parent's letter.`}
          />
        </div>
      </Form>
    </Drawer>
  );
}

function UnblockModal({ schoolId, studentId, guardian, onClose }: DialogProps) {
  const toast = useToast();
  const [save, { isLoading }] = useSetNotesBlockMutation();
  const [formError, setFormError] = useState<string | null>(null);

  const run = async () => {
    setFormError(null);
    try {
      const res = await save({ schoolId, studentId, guardianId: guardian.id, body: { blocked: false } }).unwrap();
      toast(res.message);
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
      title={`Send notes to ${guardian.name} again?`}
      description="Notes to this parent are switched on again. They see the notes sent from now on."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={() => void run()} loading={isLoading}>
            Switch on notes
          </Button>
        </div>
      }
    >
      {formError && <Alert tone="danger">{formError}</Alert>}
    </Modal>
  );
}
