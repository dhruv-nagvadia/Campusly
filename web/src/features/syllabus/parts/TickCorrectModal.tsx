import { useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { ProgressChapterDto } from '@/api/dto/syllabusProgress';
import { useCorrectTickMutation } from '@/api/endpoints/syllabusProgress';
import { Alert, Button, Checkbox, Modal, Radio, RadioGroup, Select, TextArea, TextField, useToast } from '@/components/ui';
import { id } from '@/lib/ids';
import { serverFields } from '../../students/forms';
import { dateProblem, REASON_MAX, REASON_MIN, shortDay, STALE_CODES } from './progressUi';
import { useStaleRefresh, type TickScope } from './tickCalls';
import styles from './progress.module.css';

interface Props {
  scope: TickScope;
  chapter: ProgressChapterDto | null;
  yearStart: string;
  today: string;
  onClose: () => void;
}

/** The office adds or undoes a tick for the teacher, always with a reason (R17). Renders nothing while `chapter` is null. */
export function TickCorrectModal({ scope, chapter, yearStart, today, onClose }: Props) {
  if (!chapter) return null;
  return <CorrectDialog key={chapter.chapterId} scope={scope} chapter={chapter} yearStart={yearStart} today={today} onClose={onClose} />;
}

type Action = 'add' | 'undo';

function CorrectDialog({ scope, chapter, yearStart, today, onClose }: Omit<Props, 'chapter'> & { chapter: ProgressChapterDto }) {
  const toast = useToast();
  const refresh = useStaleRefresh();
  const [correct, { isLoading }] = useCorrectTickMutation();

  const hasTopics = chapter.topics.length > 0;
  const open = chapter.topics.filter((t) => !t.ticked);
  const ticked = chapter.topics.filter((t) => t.ticked);
  const canAdd = hasTopics ? open.length > 0 : chapter.status !== 'done';
  const canUndo = hasTopics ? ticked.length > 0 : chapter.status === 'done';

  const [action, setAction] = useState<Action>(canAdd ? 'add' : 'undo');
  const [part, setPart] = useState('');
  const [date, setDate] = useState(today);
  const [bySub, setBySub] = useState(false);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{ date?: string; reason?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);

  const topics = action === 'add' ? open : ticked;
  const partOptions = [{ value: '', label: 'Whole chapter' }, ...topics.map((t) => ({ value: t.topicId, label: t.name }))];
  const name = `${chapter.number}. ${chapter.name}`;

  const pickAction = (next: Action) => {
    setAction(next);
    setPart('');
  };

  const submit = async () => {
    setFormError(null);
    const found: { date?: string; reason?: string } = {};
    const text = reason.trim();
    if (text.length < REASON_MIN) found.reason = 'Write at least 10 characters so the history explains the change.';
    else if (text.length > REASON_MAX) found.reason = `Write up to ${REASON_MAX} characters.`;
    if (action === 'add') {
      const problem = dateProblem(date, { min: yearStart, max: today });
      if (problem) found.date = problem;
    }
    setErrors(found);
    if (found.date || found.reason) return;
    try {
      const r = await correct({
        ...scope,
        body: {
          chapterId: chapter.chapterId,
          ...(part ? { topicId: part } : {}),
          action,
          ...(action === 'add' ? { completedOn: date, ...(bySub ? { bySubstitute: true } : {}) } : {}),
          reason: text,
          clientRequestId: id('cor'),
        },
      }).unwrap();
      toast(r.message);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.reason || fields?.completedOn) setErrors({ ...(fields.reason ? { reason: fields.reason } : {}), ...(fields.completedOn ? { date: fields.completedOn } : {}) });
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
      size="md"
      title={`Correct ${name}`}
      description="The correction is stored as marked by the office and shown in the chapter history."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Save correction
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <RadioGroup legend="What do you want to do?">
          <Radio name="correct-action" label="Add a tick" checked={action === 'add'} disabled={!canAdd} helper={canAdd ? undefined : 'Every topic is already ticked.'} onChange={() => pickAction('add')} />
          <Radio name="correct-action" label="Undo a tick" checked={action === 'undo'} disabled={!canUndo} helper={canUndo ? undefined : 'Nothing is ticked yet.'} onChange={() => pickAction('undo')} />
        </RadioGroup>
        {hasTopics && <Select label="Which part" options={partOptions} value={part} onChange={(e) => setPart(e.target.value)} />}
        {action === 'add' && (
          <>
            <TextField
              type="date"
              label="Completed on"
              value={date}
              min={yearStart}
              max={today}
              error={errors.date}
              helper={`The office can use any date from ${shortDay(yearStart)} to today.`}
              onChange={(e) => setDate(e.target.value)}
            />
            <Checkbox label="Taught by a substitute" checked={bySub} onChange={(e) => setBySub(e.target.checked)} />
          </>
        )}
        <TextArea
          label="Reason"
          required
          value={reason}
          maxLength={REASON_MAX}
          error={errors.reason}
          helper={`${reason.trim().length} of ${REASON_MAX}. Write ${REASON_MIN} to ${REASON_MAX} characters.`}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
    </Modal>
  );
}
