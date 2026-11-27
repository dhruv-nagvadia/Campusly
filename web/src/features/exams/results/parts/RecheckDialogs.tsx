import { useRef, useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { RecheckRowDto, ResultsPersonDto } from '@/api/dto/results';
import { useReassignRecheckMutation, useReplyRecheckMutation } from '@/api/endpoints/results';
import { Alert, Button, Modal, Select, TextArea, useToast } from '@/components/ui';
import { RECHECK_REPLY_MAX, RECHECK_REPLY_MIN, RESULTS_ERRORS } from '@/domain/results';
import { newRequestId } from '../../examsUi';
import page from '../../marks/marks.module.css';
import styles from '../results.module.css';

function Context({ row }: { row: RecheckRowDto }) {
  return (
    <div className={page.tight}>
      <strong>{`${row.studentName}, ${row.divisionLabel}, ${row.subjectName}`}</strong>
      <p className={styles.rcReason}>{row.reason}</p>
      <span className={page.small}>{`Asked by ${row.raisedByName}.`}</span>
    </div>
  );
}

interface ReplyProps {
  schoolId: string;
  row: RecheckRowDto;
  onClose: () => void;
  onDone: (message: string) => void;
}

/** c7: answer a request with 1 to 500 characters. The parent is told and reads the reply under the subject. The exam cell and the Principal may reply on behalf. */
export function RecheckReplyDialog({ schoolId, row, onClose, onDone }: ReplyProps) {
  const toast = useToast();
  const [reply, { isLoading }] = useReplyRecheckMutation();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const requestId = useRef(newRequestId());
  const trimmed = text.trim();
  const valid = trimmed.length >= RECHECK_REPLY_MIN && trimmed.length <= RECHECK_REPLY_MAX;

  const submit = async () => {
    setError(null);
    setFieldError(undefined);
    try {
      const res = await reply({ schoolId, recheckId: row.id, body: { reply: trimmed, clientRequestId: requestId.current } }).unwrap();
      toast(res.message);
      onDone(res.message);
    } catch (e) {
      if (isApiError(e) && e.data.code === 'REPLY_REQUIRED') setFieldError(e.data.message);
      else setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={() => !isLoading && onClose()}
      title={`Reply to re-check ${row.no}`}
      description="The parent is told. They read your reply under the subject."
      size="md"
      locked={isLoading}
      footer={
        <div className={page.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} disabled={!valid} onClick={() => void submit()}>
            Send reply
          </Button>
        </div>
      }
    >
      <div className={page.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <Context row={row} />
        <TextArea
          label="Your reply"
          required
          rows={4}
          value={text}
          maxLength={RECHECK_REPLY_MAX}
          onChange={(e) => setText(e.target.value)}
          helper={`${RECHECK_REPLY_MIN} to ${RECHECK_REPLY_MAX} characters.`}
          error={fieldError ?? (text.length > 0 && !valid ? RESULTS_ERRORS.REPLY_REQUIRED.message : undefined)}
          autoFocus
        />
        <p className={page.counter} aria-live="polite">{`${trimmed.length} of ${RECHECK_REPLY_MAX}`}</p>
      </div>
    </Modal>
  );
}

interface ReassignProps {
  schoolId: string;
  row: RecheckRowDto;
  teachers: ResultsPersonDto[];
  onClose: () => void;
  onDone: (message: string) => void;
}

/** c7: hand an Open request to another teacher of the subject (exam cell, Principal). */
export function RecheckReassignDialog({ schoolId, row, teachers, onClose, onDone }: ReassignProps) {
  const toast = useToast();
  const [reassign, { isLoading }] = useReassignRecheckMutation();
  const [teacherId, setTeacherId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(newRequestId());

  const submit = async () => {
    setError(null);
    try {
      const res = await reassign({ schoolId, recheckId: row.id, body: { teacherId, clientRequestId: requestId.current } }).unwrap();
      toast(res.message);
      onDone(res.message);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={() => !isLoading && onClose()}
      title={`Reassign re-check ${row.no}`}
      description="The new teacher is told. Only a teacher allotted to this subject can take it."
      locked={isLoading}
      footer={
        <div className={page.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} disabled={!teacherId} onClick={() => void submit()}>
            Reassign
          </Button>
        </div>
      }
    >
      <div className={page.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <Context row={row} />
        <p className={page.small}>{row.assignedTo ? `Now with ${row.assignedTo.name}.` : 'Not assigned to a teacher yet.'}</p>
        <Select
          label="Teacher"
          required
          value={teacherId}
          placeholder="Choose a teacher"
          onChange={(e) => setTeacherId(e.target.value)}
          options={teachers.map((t) => ({ value: t.id, label: t.name, disabled: t.id === row.assignedTo?.id }))}
        />
      </div>
    </Modal>
  );
}
