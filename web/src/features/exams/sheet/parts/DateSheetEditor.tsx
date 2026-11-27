import { AlertTriangle, BookOpen, CheckCircle2, XCircle } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { DatePaperRowDto, DateSheetDto } from '@/api/dto/examSheet';
import { useSaveDateSheetMutation } from '@/api/endpoints/examSheet';
import { Alert, Badge, Button, Switch, TextArea, TextField, useToast } from '@/components/ui';
import { useLeaveGuard } from '../../parts/LeaveGuard';
import { toMin } from '@/domain/examSchedule';
import { CHECK_TONE, newKey } from '../sheetUi';
import styles from '../sheet.module.css';

export interface RowDraft {
  date: string;
  start: string;
  end: string;
  reporting: string;
  room: string;
}

const draftOf = (r: DatePaperRowDto): RowDraft => ({ date: r.date ?? '', start: r.start ?? '', end: r.end ?? '', reporting: r.reporting ?? '', room: r.room });
const same = (a: RowDraft, b: RowDraft): boolean => a.date === b.date && a.start === b.start && a.end === b.end && a.reporting === b.reporting && a.room === b.room;

const CHECK_ICON = { ok: CheckCircle2, warn: AlertTriangle, fail: XCircle } as const;

interface EditorProps {
  schoolId: string;
  examId: string;
  data: DateSheetDto;
  /** Dates and times from "Suggest dates" put into the form (not saved). */
  applied?: { rows: { paperId: string; date: string; start: string; end: string }[]; allowTwo: boolean } | null;
  onSyllabus: (paperId: string) => void;
  /** Called after a save so the page can close its own state. */
  onSaved?: () => void;
}

/** The paper rows of one class (a7): a card per paper on a phone, one line of fields from 1024. Checks come from the server after every save. */
export function DateSheetEditor({ schoolId, examId, data, applied, onSyllabus, onSaved }: EditorProps) {
  const toast = useToast();
  const [save, saving] = useSaveDateSheetMutation();
  const base = useMemo(() => new Map(data.rows.map((r) => [r.paperId, draftOf(r)])), [data.rows]);
  const [drafts, setDrafts] = useState<Map<string, RowDraft>>(() => {
    const m = new Map(base);
    for (const a of applied?.rows ?? []) {
      const b = m.get(a.paperId);
      if (b) m.set(a.paperId, { ...b, date: a.date, start: a.start, end: a.end, reporting: '' });
    }
    return m;
  });
  const [allowTwo, setAllowTwo] = useState(applied ? applied.allowTwo : data.publication.allowTwo);
  const rebase = useRef(false);
  /** After a save the server fills in what the form left empty (the report time), so the form starts again from what was saved. */
  useEffect(() => {
    if (!rebase.current) return;
    rebase.current = false;
    setDrafts(new Map(base));
    setAllowTwo(data.publication.allowTwo);
  }, [base, data.publication.allowTwo]);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [failedRows, setFailedRows] = useState<{ paperId: string; subject: string; text: string }[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const edit = data.can.edit;
  const sent = data.publication.status === 'sent';
  const dirtyRows = data.rows.filter((r) => !same(drafts.get(r.paperId) ?? draftOf(r), base.get(r.paperId) as RowDraft));
  const dirty = dirtyRows.length > 0 || allowTwo !== data.publication.allowTwo;
  const guard = useLeaveGuard(dirty, saving.isLoading);

  const set = (paperId: string, patch: Partial<RowDraft>) => {
    setProblem(null);
    setFailedRows([]);
    setFieldErrors({});
    setDrafts((prev) => new Map(prev).set(paperId, { ...(prev.get(paperId) as RowDraft), ...patch }));
  };

  const localError = (r: DatePaperRowDto): string | null => {
    const d = drafts.get(r.paperId) as RowDraft;
    if (d.start && d.end && toMin(d.end) <= toMin(d.start)) return 'The end time must be after the start time.';
    return null;
  };
  const blocked = data.rows.some((r) => !!localError(r));
  const whyNot = !edit ? (data.readOnlyReason ?? 'You cannot change this date sheet.') : !dirty ? 'Nothing has changed yet.' : blocked ? 'Fix the times marked in red first.' : null;

  const submit = async () => {
    setProblem(null);
    setFailedRows([]);
    setFieldErrors({});
    const rows = data.rows.map((r) => {
      const d = drafts.get(r.paperId) as RowDraft;
      return { paperId: r.paperId, date: d.date || null, start: d.start || null, end: d.end || null, reporting: d.reporting || null, room: d.room.trim() };
    });
    try {
      const res = await save({ schoolId, examId, classId: data.classId, body: { rows, allowTwo, ...(sent && reason.trim() ? { reason: reason.trim() } : {}), clientRequestId: newKey() } }).unwrap();
      rebase.current = true;
      guard.allow();
      toast(res.message);
      setReason('');
      onSaved?.();
    } catch (e) {
      if (isApiError(e)) {
        const rowsFailed = (e.data.details as { rows?: { paperId: string; subject: string; text: string }[] } | undefined)?.rows;
        if (rowsFailed) setFailedRows(rowsFailed);
        if (e.data.fields) setFieldErrors(e.data.fields);
        setProblem(e.data.message);
      } else setProblem(errorMessage(e));
    }
  };

  const reasonMax = data.limits.reasonMax;
  return (
    <div className={styles.stack}>
      <Switch
        label="Two papers a day for this class"
        helper={edit ? 'A class may have two papers on one day when their times do not overlap.' : (data.readOnlyReason ?? undefined)}
        checked={allowTwo}
        disabled={!edit}
        onChange={(e) => setAllowTwo(e.target.checked)}
      />
      <ul className={styles.papers} aria-label={`Papers of ${data.classLabel}`}>
        {data.rows.map((r, i) => {
          const d = drafts.get(r.paperId) as RowDraft;
          const changed = !same(d, base.get(r.paperId) as RowDraft);
          const Icon = CHECK_ICON[r.check.state];
          const err = (f: string): string | undefined => fieldErrors[`rows.${i}.${f}`] ?? (f === 'end' ? (localError(r) ?? undefined) : undefined);
          const failed = r.check.state === 'fail' || failedRows.some((v) => v.paperId === r.paperId);
          return (
            <li key={r.paperId} className={`${styles.paper} ${failed ? styles.paperFailed : ''}`}>
              <div className={styles.paperHead}>
                <div className={styles.paperName}>
                  <h3 className={styles.paperTitle}>{r.subjectName}</h3>
                  <p className={styles.small}>{[r.streamName, r.teacherText].filter(Boolean).join(' · ')}</p>
                </div>
                <div className={styles.tags}>
                  {r.changedTag && <Badge tone="info">{r.changedTag}</Badge>}
                  {changed && <Badge tone="neutral">Not saved</Badge>}
                  <Badge tone={CHECK_TONE[r.check.state]}>
                    <span className={styles.iconWord}>
                      <Icon size={14} aria-hidden="true" />
                      {r.check.text}
                    </span>
                  </Badge>
                </div>
              </div>
              <div className={styles.fields}>
                <TextField label="Date" type="date" aria-label={`${r.subjectName} date`} value={d.date} disabled={!edit} title={edit ? undefined : (data.readOnlyReason ?? undefined)} error={err('date')} onChange={(e) => set(r.paperId, { date: e.target.value })} />
                <TextField label="Start" type="time" aria-label={`${r.subjectName} start time`} value={d.start} disabled={!edit} error={err('start')} onChange={(e) => set(r.paperId, { start: e.target.value, reporting: '' })} />
                <TextField label="End" type="time" aria-label={`${r.subjectName} end time`} value={d.end} disabled={!edit} error={err('end')} onChange={(e) => set(r.paperId, { end: e.target.value })} />
                <TextField
                  label="Report by"
                  type="time"
                  aria-label={`${r.subjectName} reporting time`}
                  value={d.reporting}
                  disabled={!edit}
                  helper={d.reporting === '' && d.start ? `${data.settings.reportingMinutes} minutes before the start` : undefined}
                  error={err('reporting')}
                  onChange={(e) => set(r.paperId, { reporting: e.target.value })}
                />
                <TextField label="Room" aria-label={`${r.subjectName} room`} value={d.room} maxLength={data.limits.roomMax} disabled={!edit} placeholder="Own classroom" error={err('room')} onChange={(e) => set(r.paperId, { room: e.target.value })} />
              </div>
              <div className={styles.syllabusLine}>
                <p className={styles.syllabusText}>{r.syllabusText ? `Syllabus: ${r.syllabusText}` : 'No syllabus yet.'}</p>
                <div className={styles.tags}>
                  {r.suggestion && <Badge tone="accent">Suggestion waiting</Badge>}
                  <Button size="sm" variant="secondary" iconLeft={<BookOpen size={14} aria-hidden="true" />} aria-label={`Syllabus of ${r.subjectName}`} onClick={() => onSyllabus(r.paperId)}>
                    Syllabus
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {problem && (
        <Alert tone="danger" title={problem}>
          {failedRows.length > 0 && (
            <ul className={styles.list}>
              {failedRows.map((f) => (
                <li key={f.paperId}>{`${f.subject}: ${f.text}`}</li>
              ))}
            </ul>
          )}
        </Alert>
      )}

      {edit && (
        <div className={styles.saveBar}>
          {sent && dirty && (
            <>
              <TextArea label="Reason for the change (kept for staff, optional)" value={reason} rows={2} maxLength={reasonMax} onChange={(e) => setReason(e.target.value)} />
              <p className={styles.small}>{`Saving sends one message to the families of ${data.classLabel} and gives the students a new hall ticket.`}</p>
            </>
          )}
          <div className={styles.saveButtons}>
            <Button loading={saving.isLoading} disabled={!!whyNot} title={whyNot ?? undefined} onClick={() => void submit()}>
              {sent ? 'Save and tell the families' : 'Save draft'}
            </Button>
            <Button
              variant="secondary"
              disabled={!dirty || saving.isLoading}
              onClick={() => {
                setDrafts(new Map(base));
                setAllowTwo(data.publication.allowTwo);
                setProblem(null);
                setFailedRows([]);
                setFieldErrors({});
              }}
            >
              Discard changes
            </Button>
            {whyNot && <p className={styles.small}>{whyNot}</p>}
          </div>
        </div>
      )}
      {guard.modal}
    </div>
  );
}
