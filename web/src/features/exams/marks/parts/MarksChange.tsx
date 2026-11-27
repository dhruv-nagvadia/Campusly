import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { MarkSheetChangeDto, MarkSheetDto } from '@/api/dto/marks';
import { useRequestMarksChangeMutation } from '@/api/endpoints/marks';
import { Alert, Badge, Button, Modal, Select, TextArea, TextField, useToast, type BadgeTone } from '@/components/ui';
import { MARK_CHANGE_REASON_MAX, MARK_CHANGE_REASON_MIN, MARK_VALUE_MAX_CHARS, MARKS_TEXTS, parseMarkValue, type MarkValue } from '@/domain/marks';
import { newRequestId, stamp, valueText } from '../marksGridUi';
import page from '../marks.module.css';
import styles from '../marksLock.module.css';

const show = (v: MarkValue): string => (v === null ? 'empty' : String(v));

interface DialogProps {
  schoolId: string;
  sheet: MarkSheetDto;
  /** The student to start with (a link from a cell), or null. */
  studentId?: string | null;
  /** Flow 15c-1: the re-check this request answers (link from the Re-checks page); sent so the server links the two. */
  recheckId?: string | null;
  onClose: () => void;
  onDone: () => void;
}

/**
 * b9: request a change to a locked mark. The current mark is shown and cannot be typed over; the new mark is checked like any mark (whole numbers, half marks
 * when the school allows them, AB, ML, EX); the reason is 10 to 300 characters. The request goes to the Principal (a Trustee when the Principal asks).
 */
export function MarksChangeDialog({ schoolId, sheet, studentId = null, recheckId = null, onClose, onDone }: DialogProps) {
  const toast = useToast();
  const [request, { isLoading }] = useRequestMarksChangeMutation();
  const students = useMemo(() => sheet.students.filter((s) => !s.left), [sheet.students]);
  const [student, setStudent] = useState(studentId && students.some((s) => s.studentId === studentId) ? studentId : '');
  const [componentId, setComponentId] = useState(sheet.components[0]?.id ?? '');
  const [newValue, setNewValue] = useState('');
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const requestId = useRef(newRequestId());

  const row = students.find((s) => s.studentId === student);
  const compIndex = Math.max(0, sheet.components.findIndex((c) => c.id === componentId));
  const comp = sheet.components[compIndex];
  const current = row?.cells[compIndex]?.value ?? null;
  const parsed = comp ? parseMarkValue(newValue, comp.max, { halfMarks: sheet.halfMarks, short: comp.short }) : null;
  const trimmed = reason.trim();
  const valueError = !touched ? undefined : newValue.trim() === '' ? 'Type the new mark.' : parsed && !parsed.ok ? parsed.message : parsed && parsed.ok && parsed.value === current ? MARKS_TEXTS.changeSame : undefined;
  const reasonError = trimmed.length > 0 && trimmed.length < MARK_CHANGE_REASON_MIN ? MARKS_TEXTS.changeReasonNeeded : undefined;
  const valid = !!row && !!comp && newValue.trim() !== '' && !!parsed && parsed.ok && parsed.value !== current && trimmed.length >= MARK_CHANGE_REASON_MIN && trimmed.length <= MARK_CHANGE_REASON_MAX;

  const submit = async () => {
    setError(null);
    setFields({});
    if (!valid || !row || !comp) {
      setTouched(true);
      return;
    }
    try {
      const res = await request({ schoolId, sheetId: sheet.id, body: { studentId: row.studentId, componentId: comp.id, newValue: newValue.trim(), reason: trimmed, ...(recheckId ? { recheckId } : {}), clientRequestId: requestId.current } }).unwrap();
      toast(res.message);
      onDone();
    } catch (e) {
      if (isApiError(e) && e.data.fields) setFields(e.data.fields);
      setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={() => !isLoading && onClose()}
      title="Request a change to a locked mark"
      description={MARKS_TEXTS.changeHint}
      size="md"
      locked={isLoading}
      footer={
        <div className={page.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} disabled={!valid} onClick={() => void submit()}>
            Send request
          </Button>
        </div>
      }
    >
      <div className={page.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <Select
          label="Student"
          required
          value={student}
          placeholder="Choose a student"
          onChange={(e) => {
            setStudent(e.target.value);
            setTouched(false);
          }}
          options={students.map((s) => ({ value: s.studentId, label: `${s.roll !== null ? `${s.roll}. ` : ''}${s.name}` }))}
          error={fields.studentId}
        />
        {sheet.components.length > 1 && (
          <Select label="Part" required value={componentId} onChange={(e) => setComponentId(e.target.value)} options={sheet.components.map((c) => ({ value: c.id, label: `${c.name} (out of ${c.max})` }))} error={fields.componentId} />
        )}
        <div className={styles.currentValue}>
          <TextField label="Current mark" value={row ? valueText(current) || 'Empty' : ''} disabled readOnly helper="Locked. A locked mark changes only through a request the Principal approves." />
        </div>
        <TextField
          label={comp ? `New mark (0 to ${comp.max}, AB, ML or EX)` : 'New mark'}
          required
          value={newValue}
          maxLength={MARK_VALUE_MAX_CHARS}
          inputMode={sheet.halfMarks ? 'decimal' : 'numeric'}
          autoComplete="off"
          onChange={(e) => setNewValue(e.target.value.toUpperCase())}
          onBlur={() => setTouched(true)}
          error={valueError ?? fields.newValue}
          disabled={!row}
        />
        <TextArea
          label="Why is the mark changing?"
          required
          rows={3}
          value={reason}
          maxLength={MARK_CHANGE_REASON_MAX}
          onChange={(e) => setReason(e.target.value)}
          helper={`${MARK_CHANGE_REASON_MIN} to ${MARK_CHANGE_REASON_MAX} characters.`}
          error={reasonError ?? fields.reason}
        />
        <p className={page.counter} aria-live="polite">{`${trimmed.length} of ${MARK_CHANGE_REASON_MAX}`}</p>
      </div>
    </Modal>
  );
}

const TONE: Record<string, BadgeTone> = { Pending: 'warning', 'Info requested': 'info', Approved: 'success', Rejected: 'danger', Withdrawn: 'neutral' };

/** b9, b10: the change requests of this sheet, waiting ones first. Each says who asked, the old and the new mark and what was decided. */
export function MarksChangesList({ changes, approvalsTo }: { changes: MarkSheetChangeDto[]; approvalsTo: string | null }) {
  if (changes.length === 0) return null;
  return (
    <section className={page.stack} aria-label="Marks changes of this sheet">
      <h2 className={styles.sectionTitle}>Changes after the lock</h2>
      <ul className={styles.changeList}>
        {changes.map((c) => (
          <li key={c.requestId} className={styles.changeRow}>
            <div className={page.row}>
              <strong>{`${c.studentName}, ${c.componentName}: ${show(c.oldValue)} to ${show(c.newValue)}`}</strong>
              <Badge tone={TONE[c.status] ?? 'neutral'}>{c.status}</Badge>
            </div>
            <span className={page.small}>{`${c.no}. Asked by ${c.askedByName}, ${stamp(c.at)}. ${c.status === 'Pending' ? c.stateLabel : ''}`.trim()}</span>
            <span className={page.small}>{c.reason}</span>
            {c.decidedByName && c.decidedAt !== null && <span className={page.small}>{`${c.status} by ${c.decidedByName}, ${stamp(c.decidedAt)}${c.note ? `. ${c.note}` : ''}`}</span>}
            {approvalsTo && c.status === 'Pending' && (
              <Link className={page.link} to={`${approvalsTo}?type=marks&request=${c.requestId}`}>
                {`Open ${c.no} in Approvals`}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
