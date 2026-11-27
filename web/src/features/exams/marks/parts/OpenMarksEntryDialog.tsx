import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { MarksNoTeacherDto, MarksOpenPreviewDto, MarksOpenResultDto } from '@/api/dto/marks';
import { useExtendMarksDeadlineMutation, useGetMarksOpenPreviewQuery, useOpenMarksEntryMutation } from '@/api/endpoints/marks';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Checkbox, EmptyState, Modal, Radio, RadioGroup, Select, TextArea, TextField } from '@/components/ui';
import { MARK_DEADLINE_REASON_MAX, MARK_OPEN_EARLY_REASON_MAX, MARK_OPEN_EARLY_REASON_MIN, MARKS_TEXTS } from '@/domain/marks';
import { examSetupPath } from '../../examsUi';
import { countOf, newRequestId, shortDate } from '../marksGridUi';
import page from '../marks.module.css';
import styles from '../marksOpen.module.css';

export interface OpenMarksEntryDialogProps {
  schoolId: string;
  examId: string;
  /** `open`: Open marks entry (classes, deadline, early reason). `extend`: Extend the deadline of one class or of all open classes. */
  mode: 'open' | 'extend';
  onDone: (result: MarksOpenResultDto | null) => void;
  onClose: () => void;
}

function NoTeacherList({ items }: { items: MarksNoTeacherDto[] }) {
  if (items.length === 0) return null;
  return (
    <details className={styles.details}>
      <summary className={styles.summary}>{MARKS_TEXTS.noTeacherList(items.length)}</summary>
      <ul className={page.list}>
        {items.map((n) => (
          <li key={`${n.divisionId}-${n.subjectId}-${n.part}`} className={page.listItem}>
            {`${n.divisionLabel} ${n.subjectName}${n.part !== 'whole' ? ` (${n.partLabel})` : ''}`}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Screen b2: open marks entry for chosen classes with a deadline, or move the deadline later. One dialog, two modes; the server checks every rule (MC18). */
export function OpenMarksEntryDialog({ schoolId, examId, mode, onDone, onClose }: OpenMarksEntryDialogProps) {
  const preview = useGetMarksOpenPreviewQuery({ schoolId, examId });
  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={mode === 'open' ? `Open marks entry for ${preview.data?.exam.name ?? 'the exam'}` : 'Extend the deadline'}
      description={preview.data ? (mode === 'open' ? preview.data.exam.termName + (preview.data.exam.classLabels.length ? `, ${preview.data.exam.classLabels.join(', ')}` : '') : `${preview.data.exam.name}, ${preview.data.exam.termName}`) : undefined}
    >
      <QueryState loading={preview.isLoading} error={preview.error} retry={() => void preview.refetch()} lines={5}>
        {preview.data && (mode === 'open' ? <OpenForm schoolId={schoolId} examId={examId} data={preview.data} onDone={onDone} onClose={onClose} /> : <ExtendForm schoolId={schoolId} examId={examId} data={preview.data} onDone={onDone} onClose={onClose} />)}
      </QueryState>
    </Modal>
  );
}

interface FormProps {
  schoolId: string;
  examId: string;
  data: MarksOpenPreviewDto;
  onDone: (result: MarksOpenResultDto | null) => void;
  onClose: () => void;
}

/* ---------- open ---------- */

function OpenForm({ schoolId, examId, data, onDone, onClose }: FormProps) {
  const [open, { isLoading }] = useOpenMarksEntryMutation();
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [deadline, setDeadline] = useState(data.suggestedDeadline);
  const [early, setEarly] = useState('');
  const [needsEarly, setNeedsEarly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<MarksOpenResultDto | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const requestId = useRef(newRequestId());

  const classes = data.classes;
  const choosable = classes.filter((c) => c.canOpen && (c.state !== 'open' || c.resume));
  const picked = classes.filter((c) => ticked.has(c.classId));
  const earlyNeeded = needsEarly || picked.some((c) => c.papersToCome && c.state !== 'open');
  const resumeOnly = picked.length > 0 && picked.every((c) => c.resume);
  const sheets = picked.reduce((n, c) => n + c.sheetsToCreate, 0);
  const noTeacher = picked.flatMap((c) => c.noTeacher);
  const earlyTrim = early.trim();
  const deadlineError = deadline === '' ? 'Choose a deadline.' : deadline < data.today ? MARKS_TEXTS.deadlinePast : undefined;
  const earlyError = earlyNeeded && earlyTrim.length < MARK_OPEN_EARLY_REASON_MIN ? MARKS_TEXTS.openEarlyReason : undefined;
  const canSubmit = picked.length > 0 && !deadlineError && !earlyError && data.setup.ok && data.can.open;
  const dirty = ticked.size > 0 || early !== '';

  const toggle = (id: string) =>
    setTicked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const close = () => {
    if (isLoading) return;
    if (dirty && !result && !confirmClose) setConfirmClose(true);
    else onClose();
  };

  const submit = async () => {
    setError(null);
    setFieldErrors({});
    try {
      const res = await open({
        schoolId,
        examId,
        body: { classIds: picked.map((c) => c.classId), deadline, openEarlyReason: earlyNeeded ? earlyTrim : undefined, clientRequestId: requestId.current },
      }).unwrap();
      setResult(res);
    } catch (e) {
      requestId.current = newRequestId();
      if (isApiError(e) && e.data.code === 'PAPERS_NOT_OVER') {
        setNeedsEarly(true);
        const names = Array.isArray(e.data.details?.classes) ? (e.data.details.classes as unknown[]).map(String).join(', ') : '';
        setError(`${MARKS_TEXTS.openEarlyNeeded}${names ? ` (${names})` : ''}`);
      } else {
        if (isApiError(e) && e.data.fields) setFieldErrors(e.data.fields);
        setError(errorMessage(e));
      }
    }
  };

  if (result) {
    return (
      <div className={page.stack} role="status">
        <Alert tone="success">{result.message || (result.sheetsCreated > 0 ? MARKS_TEXTS.opened(result.sheetsCreated, result.openedClassIds.length) : MARKS_TEXTS.openedNoNew)}</Alert>
        {result.teachersTold > 0 && <p className={page.muted}>{`${countOf(result.teachersTold, 'teacher')} ${result.teachersTold === 1 ? 'was' : 'were'} told.`}</p>}
        <NoTeacherList items={result.noTeacher} />
        <div className={page.footerButtons}>
          <Button onClick={() => onDone(result)}>Done</Button>
        </div>
      </div>
    );
  }

  if (!data.can.open && data.classes.length === 0) {
    return <EmptyState title="Nothing can open for this exam yet.">{data.can.reason ?? undefined}</EmptyState>;
  }

  return (
    <form
      className={page.stack}
      onSubmit={(e) => {
        e.preventDefault();
        if (canSubmit) void submit();
      }}
    >
      {error && <Alert tone="danger">{error}</Alert>}
      {!data.setup.ok && (
        <Alert tone="warning" title="Marks entry cannot open yet." action={<Link className={page.link} to={examSetupPath(schoolId, examId)}>Open the exam setup</Link>}>
          <ul className={page.list}>
            {data.setup.reasons.map((r) => (
              <li key={r} className={page.listItem}>
                {r}
              </li>
            ))}
          </ul>
        </Alert>
      )}
      {data.setup.ok && !data.can.open && data.can.reason && <Alert tone="warning">{data.can.reason}</Alert>}
      {data.setup.ok && classes.length > 0 && choosable.length === 0 && (
        <Alert tone="info">{classes.some((c) => c.state === 'open') ? 'Every class that can open is already open.' : 'Nothing can open for this exam yet. The reasons are under each class.'}</Alert>
      )}

      <fieldset className={styles.group}>
        <legend className={styles.legend}>Classes</legend>
        <ul className={styles.classes}>
          {classes.map((c) => {
            const isOpen = c.state === 'open' && !c.resume;
            const disabled = isOpen || !c.canOpen || !data.setup.ok;
            const line = c.blockedReason ? null : isOpen ? `Already open. Deadline ${shortDate(c.deadline)}.` : c.resume ? `Marks entry stopped when the setup was reopened. Resume to add ${countOf(c.sheetsToCreate, 'new sheet')}. Every mark entered is kept.` : data.internal ? 'Can open at any time.' : c.papersToCome ? `A paper is still to come${c.lastPaperDate ? ` on ${shortDate(c.lastPaperDate)}` : ''}. You will be asked why.` : `${c.lastPaperDate ? `Last paper ${shortDate(c.lastPaperDate)}. ` : ''}${countOf(c.sheetsToCreate, 'sheet')} will be created.`;
            return (
              <li key={c.classId} className={styles.classRow}>
                <Checkbox
                  label={c.label}
                  checked={isOpen || ticked.has(c.classId)}
                  disabled={disabled}
                  aria-label={`${c.label}${c.lastPaperDate ? `, last paper ${shortDate(c.lastPaperDate)}` : ''}`}
                  onChange={() => toggle(c.classId)}
                  helper={line ?? undefined}
                />
                {c.blockedReason && <p className={page.danger}>{c.blockedReason}</p>}
              </li>
            );
          })}
        </ul>
        {choosable.length > 1 && (
          <div>
            <Button variant="ghost" size="sm" onClick={() => setTicked(new Set(choosable.map((c) => c.classId)))}>
              Select all that can open
            </Button>
          </div>
        )}
      </fieldset>

      <TextField
        label="Deadline"
        required
        type="date"
        min={data.today}
        value={deadline}
        onChange={(e) => setDeadline(e.target.value)}
        error={deadlineError ?? fieldErrors.deadline}
        helper="Teachers are reminded each school day until their sheets are submitted. Entry stays possible after the deadline."
      />

      {earlyNeeded && (
        <div className={page.stack}>
          <TextArea
            label="Why are you opening before the last paper?"
            required
            rows={3}
            maxLength={MARK_OPEN_EARLY_REASON_MAX}
            value={early}
            onChange={(e) => setEarly(e.target.value)}
            error={(early !== '' || needsEarly ? earlyError : undefined) ?? fieldErrors.openEarlyReason}
          />
          <p className={page.counter} aria-live="polite">{`${earlyTrim.length} of ${MARK_OPEN_EARLY_REASON_MAX}`}</p>
        </div>
      )}

      {noTeacher.length > 0 && (
        <div className={page.stack}>
          <NoTeacherList items={noTeacher} />
          <p className={page.small}>
            Enter the marks on their behalf or fix the allocation first.{' '}
            <Link className={page.link} to={`/schools/${schoolId}/allocation`}>
              Teacher allocation
            </Link>
          </p>
        </div>
      )}
      {picked.length > 0 && <p className={page.small}>{`${countOf(sheets, 'sheet')} will be created for ${countOf(picked.length, 'class', 'classes')}.`}</p>}

      <div className={page.footerButtons}>
        {confirmClose ? (
          <>
            <Button variant="secondary" onClick={() => setConfirmClose(false)}>
              Keep editing
            </Button>
            <Button variant="danger" onClick={onClose}>
              Close without opening?
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={close} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" loading={isLoading} disabled={!canSubmit} title={!data.setup.ok ? 'Finish the setup first.' : undefined}>
              {resumeOnly ? 'Resume marks entry' : 'Open marks entry'}
            </Button>
          </>
        )}
      </div>
    </form>
  );
}

/* ---------- extend ---------- */

function ExtendForm({ schoolId, examId, data, onDone, onClose }: FormProps) {
  const [extend, { isLoading }] = useExtendMarksDeadlineMutation();
  const openClasses = data.classes.filter((c) => c.state === 'open');
  const [scope, setScope] = useState<'all' | 'one'>('all');
  const [classId, setClassId] = useState(openClasses[0]?.classId ?? '');
  const earliest = openClasses.map((c) => c.deadline).filter((d): d is string => !!d).sort()[0] ?? null;
  const current = scope === 'one' ? (openClasses.find((c) => c.classId === classId)?.deadline ?? null) : earliest;
  const [deadline, setDeadline] = useState(current && current > data.today ? current : data.today);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const requestId = useRef(newRequestId());
  const deadlineError = deadline === '' ? 'Choose a deadline.' : deadline < data.today ? MARKS_TEXTS.deadlinePast : undefined;

  if (openClasses.length === 0) return <EmptyState title="No class is open for marks entry.">Open marks entry first.</EmptyState>;

  const submit = async () => {
    setError(null);
    try {
      const res = await extend({ schoolId, examId, body: { classId: scope === 'one' ? classId : undefined, deadline, reason: reason.trim() || undefined, clientRequestId: requestId.current } }).unwrap();
      setDone(res.message || (res.teachersTold > 0 ? `${MARKS_TEXTS.deadlineExtended(shortDate(res.deadline))} ${countOf(res.teachersTold, 'teacher')} ${res.teachersTold === 1 ? 'was' : 'were'} told.` : MARKS_TEXTS.deadlineNothingPending));
    } catch (e) {
      requestId.current = newRequestId();
      setError(errorMessage(e));
    }
  };

  if (done) {
    return (
      <div className={page.stack} role="status">
        <Alert tone="success">{done}</Alert>
        <div className={page.footerButtons}>
          <Button onClick={() => onDone(null)}>Done</Button>
        </div>
      </div>
    );
  }

  return (
    <form
      className={page.stack}
      onSubmit={(e) => {
        e.preventDefault();
        if (!deadlineError) void submit();
      }}
    >
      {error && <Alert tone="danger">{error}</Alert>}
      <RadioGroup legend="Which classes?">
        <Radio name="extend-scope" label="All open classes" checked={scope === 'all'} onChange={() => setScope('all')} />
        <Radio name="extend-scope" label="One open class" checked={scope === 'one'} onChange={() => setScope('one')} disabled={openClasses.length < 2} helper={openClasses.length < 2 ? 'Only one class is open.' : undefined} />
      </RadioGroup>
      {scope === 'one' && <Select label="Class" value={classId} onChange={(e) => setClassId(e.target.value)} options={openClasses.map((c) => ({ value: c.classId, label: c.label }))} />}
      <TextField label="New deadline" required type="date" min={data.today} value={deadline} onChange={(e) => setDeadline(e.target.value)} error={deadlineError} helper={current ? `Now ${shortDate(current)}.` : undefined} />
      <div className={page.stack}>
        <TextArea label="Reason (optional)" rows={2} maxLength={MARK_DEADLINE_REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} />
        <p className={page.counter} aria-live="polite">{`${reason.trim().length} of ${MARK_DEADLINE_REASON_MAX}`}</p>
      </div>
      <p className={page.small}>Teachers with sheets that are not submitted will be told the new date.</p>
      <div className={page.footerButtons}>
        <Button variant="secondary" onClick={onClose} disabled={isLoading}>
          Cancel
        </Button>
        <Button type="submit" loading={isLoading} disabled={!!deadlineError || (scope === 'one' && classId === '')}>
          Extend deadline
        </Button>
      </div>
    </form>
  );
}
