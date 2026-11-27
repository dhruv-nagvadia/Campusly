import { Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { RegisterDto, RegisterStudentDto } from '@/api/dto/attendance';
import { useRaiseCorrectionMutation } from '@/api/endpoints/attendance';
import { Alert, Badge, Button, Drawer, IconButton, Select, TextArea, TextField, useToast } from '@/components/ui';
import {
  CORRECTION_KIND_LABELS,
  CORRECTION_NO_LINES,
  dateLabel,
  MARKABLE,
  MAX_CORRECTION_LINES,
  REASON_MAX,
  REASON_MIN,
  REMARK_MAX,
  SAME_STATUS_TEXT,
  STATUS_LABELS,
  type DayStatus,
} from '@/domain/attendance';
import styles from '../register.module.css';

interface Props {
  schoolId: string;
  register: RegisterDto;
  onClose: () => void;
}

interface Line {
  studentId: string;
  newStatus: DayStatus;
  remark: string;
}

type Errors = Record<string, string>;

const OPEN_STATUSES = ['Pending', 'Info requested'];
const MAX_RESULTS = 8;
const reasonProblem = (v: string): string | undefined => {
  const n = v.trim().length;
  if (n < REASON_MIN) return `Write at least ${REASON_MIN} characters.`;
  if (n > REASON_MAX) return `Use ${REASON_MAX} characters or fewer.`;
  return undefined;
};

/** Flow 13b, screen B3: ask the Principal to change a locked register, or to record a day nobody marked. */
export function CorrectionDrawer({ schoolId, register, onClose }: Props) {
  const toast = useToast();
  const [run, { isLoading: sending }] = useRaiseCorrectionMutation();
  const missed = register.state === 'not_marked';
  const kind = missed ? 'missed_day' : 'change';
  const statuses: readonly DayStatus[] = missed ? MARKABLE.filter((s) => s !== 'P') : MARKABLE;

  const [lines, setLines] = useState<Line[]>([]);
  const [reason, setReason] = useState('');
  const [adding, setAdding] = useState(false);
  const [find, setFind] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [blockedBy, setBlockedBy] = useState<string | null>(null);

  const byId = useMemo(() => new Map(register.students.map((s) => [s.studentId, s])), [register.students]);
  const open = register.correction && OPEN_STATUSES.includes(register.correction.status);
  const blocked =
    blockedBy ??
    (register.window === 'frozen' ? (register.freezeText ?? register.windowText) : null) ??
    (open ? (register.correctReason ?? `Correction ${register.correction?.requestNo} is waiting for ${register.correction?.waitingFor ?? 'a decision'}.`) : null) ??
    (!register.can.correct ? register.correctReason : null);

  const nowText = (s: RegisterStudentDto): string => (missed ? 'Not marked' : STATUS_LABELS[s.status]);
  const label = (s: RegisterStudentDto): string => `${s.name}${s.roll !== null ? ` · Roll ${s.roll}` : ''}`;

  const picked = new Set(lines.map((l) => l.studentId));
  const q = find.trim().toLowerCase();
  const matches = register.students
    .filter((s) => !picked.has(s.studentId))
    .filter((s) => !q || s.name.toLowerCase().includes(q) || s.admissionNo.toLowerCase().includes(q) || String(s.roll ?? '') === q);
  const full = lines.length >= MAX_CORRECTION_LINES;

  const addStudent = (s: RegisterStudentDto) => {
    const first = statuses.find((x) => missed || x !== s.status) ?? 'A';
    setLines((ls) => [...ls, { studentId: s.studentId, newStatus: first, remark: s.remark }].slice(0, MAX_CORRECTION_LINES));
    setErrors((e) => ({ ...e, lines: '' }));
    setAdding(false);
    setFind('');
  };
  const patch = (studentId: string, p: Partial<Line>) => {
    setLines((ls) => ls.map((l) => (l.studentId === studentId ? { ...l, ...p } : l)));
    setErrors((e) => ({ ...e, [studentId]: '' }));
  };
  const remove = (studentId: string) => setLines((ls) => ls.filter((l) => l.studentId !== studentId));

  const validate = (): Errors => {
    const e: Errors = {};
    if (lines.length === 0) e.lines = CORRECTION_NO_LINES;
    for (const l of lines) {
      const s = byId.get(l.studentId);
      if (s && !missed && s.status === l.newStatus) e[l.studentId] = SAME_STATUS_TEXT;
    }
    const r = reasonProblem(reason);
    if (r) e.reason = r;
    return e;
  };

  const send = async () => {
    setFormError(null);
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) {
      setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    try {
      const r = await run({
        schoolId,
        body: {
          divisionId: register.divisionId,
          date: register.date,
          lines: lines.map((l) => ({ studentId: l.studentId, newStatus: l.newStatus, ...(l.remark.trim() ? { remark: l.remark.trim() } : {}) })),
          reason: reason.trim(),
        },
      }).unwrap();
      toast(`Correction ${r.requestNo} sent to ${r.to}.`);
      onClose();
    } catch (err) {
      const code = errorCode(err);
      const message = errorMessage(err);
      if (code === 'CORRECTION_PENDING' || code === 'ATTENDANCE_FROZEN' || code === 'YEAR_NOT_CURRENT' || code === 'NO_SCHOOL_DAY' || code === 'FUTURE_DATE') {
        setBlockedBy(message);
      } else if (code === 'SAME_STATUS') {
        const fields = (isApiError(err) ? err.data.fields : undefined) ?? {};
        const next: Errors = {};
        for (const [k, v] of Object.entries(fields)) {
          const index = /^lines\.(\d+)/.exec(k)?.[1];
          const id = index === undefined ? undefined : lines[Number(index)]?.studentId;
          if (id) next[id] = SAME_STATUS_TEXT;
          else if (v) next.lines = v;
        }
        if (Object.keys(next).length === 0) setFormError(SAME_STATUS_TEXT);
        else setErrors(next);
      } else {
        const fields = isApiError(err) ? err.data.fields : undefined;
        if (fields && Object.keys(fields).length > 0) {
          const next: Errors = {};
          const rest: string[] = [];
          for (const [k, v] of Object.entries(fields)) {
            const index = /^lines\.(\d+)/.exec(k)?.[1];
            const id = index === undefined ? undefined : lines[Number(index)]?.studentId;
            if (id) next[id] = v;
            else if (k === 'reason') next.reason = v;
            else rest.push(v);
          }
          setErrors(next);
          if (rest.length > 0) setFormError(rest.join(' '));
        } else setFormError(message);
      }
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      size="lg"
      locked={sending}
      title="Request correction"
      subtitle={`${register.label} · ${dateLabel(register.date)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button loading={sending} disabled={!!blocked} title={blocked ?? undefined} onClick={() => void send()}>
            Send for approval
          </Button>
        </>
      }
    >
      <form
        noValidate
        className={styles.formStack}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {blocked && <Alert tone="warning">{blocked}</Alert>}
        {formError && (
          <Alert
            tone="danger"
            action={
              <Button size="sm" variant="secondary" onClick={() => void send()} disabled={sending}>
                Try again
              </Button>
            }
          >
            {formError}
          </Alert>
        )}

        <div className={styles.kindRow}>
          <span className={styles.small}>Kind</span>
          <Badge tone={missed ? 'warning' : 'info'}>{CORRECTION_KIND_LABELS[kind]}</Badge>
        </div>
        <p className={styles.small}>
          {missed
            ? 'Nobody marked this day. List only the students who were not present. Everyone else is Present.'
            : 'Until the Principal decides, the register keeps its old statuses.'}
        </p>

        <section className={styles.formStack} aria-label="Students to change">
          {lines.length === 0 ? (
            <p className={styles.empty} role={errors.lines ? 'alert' : undefined}>
              {errors.lines || 'No student added yet.'}
            </p>
          ) : (
            <ul className={styles.lines}>
              {lines.map((l) => {
                const s = byId.get(l.studentId);
                if (!s) return null;
                const err = errors[l.studentId];
                return (
                  <li key={l.studentId} className={styles.line}>
                    <div className={styles.lineHead}>
                      <div className={styles.lineWho}>
                        <strong className={styles.name}>{label(s)}</strong>
                        <span className={styles.small}>{`Now: ${nowText(s)}`}</span>
                      </div>
                      <IconButton label={`Remove ${s.name}`} icon={<X size={18} />} onClick={() => remove(l.studentId)} disabled={sending} />
                    </div>
                    <div className={styles.lineFields}>
                      <Select
                        label="Change to"
                        value={l.newStatus}
                        options={statuses.map((x) => ({ value: x, label: STATUS_LABELS[x] }))}
                        onChange={(e) => patch(l.studentId, { newStatus: e.target.value as DayStatus })}
                        error={err}
                        aria-label={`Change to, ${s.name}`}
                      />
                      <TextField
                        label="Remark (optional)"
                        value={l.remark}
                        maxLength={REMARK_MAX}
                        onChange={(e) => patch(l.studentId, { remark: e.target.value })}
                        aria-label={`Remark (optional), ${s.name}`}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {adding ? (
            <div className={styles.picker}>
              <TextField label="Find a student" type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Name, roll or admission number" autoFocus />
              {matches.length === 0 ? (
                <p className={styles.small}>{register.students.length === 0 ? 'No students in this division yet.' : 'No student found.'}</p>
              ) : (
                <ul className={styles.results} aria-label="Students in this division">
                  {matches.slice(0, MAX_RESULTS).map((s) => (
                    <li key={s.studentId}>
                      <button type="button" className={styles.result} onClick={() => addStudent(s)}>
                        <span className={styles.name}>{label(s)}</span>
                        <span className={styles.small}>{`Now: ${nowText(s)}`}</span>
                      </button>
                    </li>
                  ))}
                  {matches.length > MAX_RESULTS && <li className={styles.small}>{`${matches.length - MAX_RESULTS} more. Type to narrow the list.`}</li>}
                </ul>
              )}
              <div>
                <Button variant="ghost" size="sm" onClick={() => { setAdding(false); setFind(''); }}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div>
              <Button variant="secondary" iconLeft={<Plus size={16} aria-hidden="true" />} disabled={full || sending} onClick={() => setAdding(true)}>
                Add student
              </Button>
              {full && <p className={styles.small}>{`Up to ${MAX_CORRECTION_LINES} students in one request.`}</p>}
            </div>
          )}
        </section>

        <TextArea
          label="Reason for the change"
          required
          rows={3}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setErrors((er) => ({ ...er, reason: '' }));
          }}
          error={errors.reason || undefined}
          helper={`${REASON_MIN} to ${REASON_MAX} characters (${reason.trim().length} written)`}
        />
      </form>
    </Drawer>
  );
}
