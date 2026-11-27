import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { DateSheetSuggestClassDto } from '@/api/dto/examSheet';
import { usePostponeDateSheetMutation, useSuggestDateSheetMutation } from '@/api/endpoints/examSheet';
import { Alert, Button, Modal, Switch, TextArea, TextField, useToast } from '@/components/ui';
import { CHANGE_REASON_MAX } from '@/domain/examSchedule';
import { dayText, timeRange } from '../sheetUi';
import styles from '../sheet.module.css';

interface PostponeProps {
  schoolId: string;
  examId: string;
  open: boolean;
  onClose: () => void;
}

/** "Postpone all papers of a date": every class's paper of that day moves; nothing is saved if any moved paper fails a check (R23). */
export function PostponeDialog({ schoolId, examId, open, onClose }: PostponeProps) {
  const toast = useToast();
  const [postpone, state] = usePostponeDateSheetMutation();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [rows, setRows] = useState<{ subject: string; text: string }[]>([]);
  const ready = fromDate !== '' && toDate !== '' && fromDate !== toDate;

  const close = () => {
    setProblem(null);
    setRows([]);
    onClose();
  };
  const submit = async () => {
    setProblem(null);
    setRows([]);
    try {
      const res = await postpone({ schoolId, examId, body: { fromDate, toDate, ...(reason.trim() ? { reason: reason.trim() } : {}) } }).unwrap();
      toast(res.message);
      setFromDate('');
      setToDate('');
      setReason('');
      close();
    } catch (e) {
      if (isApiError(e)) {
        const failed = (e.data.details as { rows?: { subject: string; text: string }[] } | undefined)?.rows;
        if (failed) setRows(failed);
        setProblem(e.data.fields ? (Object.values(e.data.fields)[0] ?? e.data.message) : e.data.message);
      } else setProblem(errorMessage(e));
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Postpone all papers of a date"
      description="Every class's paper of that day moves to the new date. Classes with a Sent date sheet get one message."
      footer={
        <div className={styles.saveButtons}>
          <Button variant="secondary" onClick={close} disabled={state.isLoading}>
            Cancel
          </Button>
          <Button loading={state.isLoading} disabled={!ready} title={ready ? undefined : 'Choose the date to move and a different new date.'} onClick={() => void submit()}>
            Move the papers
          </Button>
        </div>
      }
    >
      <div className={styles.dialog}>
        <TextField label="Papers of this date" type="date" value={fromDate} required onChange={(e) => setFromDate(e.target.value)} />
        <TextField label="Move them to" type="date" value={toDate} required onChange={(e) => setToDate(e.target.value)} />
        <div>
          <TextArea label="Reason (kept for staff, optional)" value={reason} rows={2} maxLength={CHANGE_REASON_MAX} onChange={(e) => setReason(e.target.value)} />
          <p className={styles.counter}>{`${reason.length} of ${CHANGE_REASON_MAX}`}</p>
        </div>
        {problem && (
          <Alert tone="danger" title={problem}>
            {rows.length > 0 && (
              <ul className={styles.list}>
                {rows.map((r, i) => (
                  <li key={`${r.subject}-${i}`}>{`${r.subject}: ${r.text}`}</li>
                ))}
              </ul>
            )}
          </Alert>
        )}
      </div>
    </Modal>
  );
}

interface SuggestProps {
  schoolId: string;
  examId: string;
  classId: string;
  open: boolean;
  onClose: () => void;
  /** The page puts these rows into its form; Save writes them. */
  onUse: (rows: DateSheetSuggestClassDto['rows'], allowTwo: boolean) => void;
}

/** "Suggest dates": one paper a day (or two with the switch) on the teaching days of the exam, in the order of the class. Nothing is saved here (R18). */
export function SuggestDialog({ schoolId, examId, classId, open, onClose, onUse }: SuggestProps) {
  const [suggest, state] = useSuggestDateSheetMutation();
  const [two, setTwo] = useState(false);
  const [result, setResult] = useState<DateSheetSuggestClassDto | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const close = () => {
    setResult(null);
    setProblem(null);
    onClose();
  };
  const run = async () => {
    setProblem(null);
    try {
      const res = await suggest({ schoolId, examId, body: { classIds: [classId], twoPapersADay: two } }).unwrap();
      setResult(res.classes[0] ?? null);
    } catch (e) {
      setResult(null);
      setProblem(errorMessage(e));
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Suggest dates"
      description="Papers are placed on the teaching days of the exam, skipping weekly offs, holidays and no-teaching days. You can change every row before you save."
      size="md"
      footer={
        <div className={styles.saveButtons}>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button variant="secondary" loading={state.isLoading} onClick={() => void run()}>
            {result ? 'Suggest again' : 'Show suggestion'}
          </Button>
          <Button
            disabled={!result || result.rows.length === 0}
            title={result && result.rows.length > 0 ? undefined : 'Show a suggestion first.'}
            onClick={() => {
              if (result) onUse(result.rows, two);
              close();
            }}
          >
            Use these dates
          </Button>
        </div>
      }
    >
      <div className={styles.dialog}>
        <Switch label="Two papers a day" helper="A second paper starts at 13:00 on the same day." checked={two} onChange={(e) => setTwo(e.target.checked)} />
        {problem && <Alert tone="danger">{problem}</Alert>}
        {result && (
          <>
            {result.text && <Alert tone="warning">{result.text}</Alert>}
            <ul className={styles.suggestRows} aria-label="Suggested dates">
              {result.rows.map((r) => (
                <li key={r.paperId} className={styles.suggestRow}>
                  <span className={styles.strong}>{r.subjectName}</span>
                  <span>{`${dayText(r.date)}, ${timeRange(r.start, r.end)}`}</span>
                </li>
              ))}
              {result.unplaced.map((u) => (
                <li key={u.paperId} className={styles.suggestRow}>
                  <span className={styles.strong}>{u.subjectName}</span>
                  <span className={styles.danger}>No day left</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Modal>
  );
}
