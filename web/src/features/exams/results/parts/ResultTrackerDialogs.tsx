import { useRef, useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { ResultTrackerRowDto, ResultsTrackerDto } from '@/api/dto/results';
import { useMarkResultInformedMutation, useRemindResultFamiliesMutation } from '@/api/endpoints/results';
import { Alert, Button, Modal, Radio, RadioGroup, TextField, useToast } from '@/components/ui';
import { ACK_METHOD_LABELS, type InformedMethod } from '@/domain/results';
import { newRequestId } from '../../examsUi';
import { dayOfMoment, shortDate, todayIso } from '../resultsFormat';
import page from '../../marks/marks.module.css';
import styles from '../resultsTracker.module.css';

const INFORMED: InformedMethod[] = ['in_person', 'printed'];
const METHOD_WORDS: Record<InformedMethod, string> = { in_person: 'Informed in person', printed: 'Printed copy given' };

interface InformedProps {
  schoolId: string;
  publicationId: string;
  publishedAt: number | null;
  row: ResultTrackerRowDto;
  onClose: () => void;
  onDone: (message: string) => void;
}

/** c6: "Informed in person" or "Printed copy given" with a date from the day of publishing up to today. The student then counts as informed (no more reminders). Marking again changes the date. */
export function ResultInformedDialog({ schoolId, publicationId, publishedAt, row, onClose, onDone }: InformedProps) {
  const toast = useToast();
  const [mark, { isLoading }] = useMarkResultInformedMutation();
  const [method, setMethod] = useState<InformedMethod>('in_person');
  const [date, setDate] = useState(todayIso());
  const [error, setError] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | undefined>();
  const requestId = useRef(newRequestId());
  const min = publishedAt === null ? undefined : dayOfMoment(publishedAt);

  const submit = async () => {
    setError(null);
    setDateError(undefined);
    try {
      const res = await mark({ schoolId, publicationId, body: { studentId: row.studentId, method, date, clientRequestId: requestId.current } }).unwrap();
      toast(res.message);
      onDone(res.message);
    } catch (e) {
      if (isApiError(e) && e.data.fields?.date) setDateError(e.data.fields.date);
      else setError(errorMessage(e));
      if (isApiError(e) && e.data.code === 'INFORMED_DATE') setDateError(e.data.message);
    }
  };

  return (
    <Modal
      open
      onClose={() => !isLoading && onClose()}
      title={`Mark ${row.name} as informed`}
      description="Use this when the parent was told in person or was given a printed copy. They will not get a reminder."
      locked={isLoading}
      footer={
        <div className={page.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} disabled={!date} onClick={() => void submit()}>
            Save
          </Button>
        </div>
      }
    >
      <div className={page.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <RadioGroup legend="How was the parent told?">
          {INFORMED.map((m) => (
            <Radio key={m} name="informed-method" value={m} label={METHOD_WORDS[m]} checked={method === m} onChange={() => setMethod(m)} />
          ))}
        </RadioGroup>
        <TextField className={styles.dateField} label="Date" type="date" required value={date} min={min} max={todayIso()} onChange={(e) => setDate(e.target.value)} error={dateError} helper="From the day the result was published up to today." />
        {row.method && row.method !== 'app' && row.informedOn && <p className={page.small}>{`Marked before: ${ACK_METHOD_LABELS[row.method]} on ${shortDate(row.informedOn)}. Saving again changes the date.`}</p>}
      </div>
    </Modal>
  );
}

interface RemindProps {
  schoolId: string;
  data: ResultsTrackerDto;
  publicationId: string;
  onClose: () => void;
  onDone: (message: string) => void;
}

/** c6: one reminder to the families that have not acknowledged and were not informed. No marks in the message; at most one per family per day. */
export function ResultRemindDialog({ schoolId, data, publicationId, onClose, onDone }: RemindProps) {
  const toast = useToast();
  const [remind, { isLoading }] = useRemindResultFamiliesMutation();
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(newRequestId());
  const n = data.reminder.families;

  const submit = async () => {
    setError(null);
    try {
      const res = await remind({ schoolId, publicationId, body: { clientRequestId: requestId.current } }).unwrap();
      const message = res.skipped > 0 ? `${res.message} ${res.skipped} already got one today.` : res.message;
      toast(message);
      onDone(message);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={() => !isLoading && onClose()}
      title={`Remind ${n} ${n === 1 ? 'family' : 'families'}?`}
      description="Each family gets one reminder to open and acknowledge the result. The message has no marks in it."
      locked={isLoading}
      footer={
        <div className={page.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Send reminder
          </Button>
        </div>
      }
    >
      <div className={page.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <p className={page.small}>A family that already got a reminder today is skipped. Families already told in person are left out.</p>
      </div>
    </Modal>
  );
}
