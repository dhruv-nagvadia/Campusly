import { CalendarOff, Users } from 'lucide-react';
import { useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { ParentLeaveDto, ParentLeavesDto } from '@/api/dto/attendanceLeave';
import { useApplyParentLeaveMutation, useCancelParentLeaveMutation, useGetParentLeavesQuery } from '@/api/endpoints/attendanceLeave';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, FileField, Modal, PageHeader, Select, TextArea, TextField, useToast, type BadgeTone } from '@/components/ui';
import {
  DOCUMENT_AFTER_DAYS,
  fileProblem,
  LEAVE_MAX_FILES,
  LEAVE_REASON_MAX,
  LEAVE_REASON_MIN,
  LEAVE_TEXT,
  leaveDateProblem,
  REASON_TYPE_LABELS,
  REASON_TYPES,
  type LeaveStatus,
  type ReasonType,
} from '@/domain/attendanceLeave';
import { addDays, istDay } from '@/features/fees/parts/today';
import { formatFileSize } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { parentLeaveSchema } from '@/lib/validationLeaveStudent';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import styles from '../parent.module.css';

const ATTENDANCE_PATH = '/parent/attendance';
const NO_CHILD = 'No child is linked to this mobile number. Ask the school office.';
const NO_REQUESTS = 'You have not asked for leave yet.';
const ONE_CHILD = 'Only one child is linked to this mobile number.';
const FILE_ACCEPT = '.pdf,.jpg,.jpeg,.png';
const FIELDS = ['studentId', 'from', 'to', 'reasonType', 'reason'] as const;
/** Errors after which what is on screen is out of date: the page reads the requests again. */
const RELOAD_CODES = new Set(['NOT_FOUND', 'YEAR_CLOSED', 'LEAVE_STARTED', 'LEAVE_NOT_CANCELLABLE']);
/** Server answers that belong under one date field. */
const DATE_CODES: Record<string, 'from' | 'to'> = { LEAVE_OVERLAP: 'from', LEAVE_PAST: 'from', LEAVE_NO_WORKING_DAY: 'to', LEAVE_TOO_LONG: 'to' };

const STATUS_TONE: Record<LeaveStatus, BadgeTone> = { Pending: 'warning', Approved: 'success', Rejected: 'danger', Cancelled: 'neutral' };

type Child = ParentLeavesDto['children'][number];

/** Flow 13c, screen C8: ask for leave in advance or explain an absence afterwards, and follow the answer. */
export function ParentLeavePage() {
  useDocumentTitle('Leave');
  const { data, isLoading, error, refetch } = useGetParentLeavesQuery();
  return (
    <div className={styles.page}>
      <PageHeader
        title="Leave"
        subtitle="Ask for leave before it starts, or explain an absence afterwards."
        actions={
          <ButtonLink to={ATTENDANCE_PATH} variant="secondary">
            Attendance
          </ButtonLink>
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data &&
          (data.children.length === 0 ? (
            <EmptyState icon={Users} title={NO_CHILD} actions={<ButtonLink to="/home" variant="secondary">Back to Home</ButtonLink>} />
          ) : (
            <>
              <ApplyCard data={data} onReload={() => void refetch()} />
              <RequestsCard data={data} />
            </>
          ))}
      </QueryState>
    </div>
  );
}

/* ---------- the form ---------- */

interface FormState {
  studentId: string;
  from: string;
  to: string;
  reasonType: ReasonType | '';
  reason: string;
  files: { name: string; size: number }[];
}

const calendarDaysOf = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
const isDate = (v: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(v);

function ApplyCard({ data, onReload }: { data: ParentLeavesDto; onReload: () => void }) {
  const toast = useToast();
  const [apply, { isLoading: sending }] = useApplyParentLeaveMutation();
  const first = data.children.find((c) => !c.left) ?? data.children[0];
  const startDate = data.nextWorkingDay ?? '';
  const blank = (studentId: string): FormState => ({ studentId, from: startDate, to: startDate, reasonType: '', reason: '', files: [] });
  const [f, setF] = useState<FormState>(blank(first?.id ?? ''));
  const [toTouched, setToTouched] = useState(false);
  const [tried, setTried] = useState(false);
  const [serverErrors, setServerErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();

  const child: Child | undefined = data.children.find((c) => c.id === f.studentId);
  const today = data.today || istDay();
  const oneChild = data.children.length === 1;
  const lockReason = data.yearClosed ? LEAVE_TEXT.closed : child?.left ? LEAVE_TEXT.left : null;
  const locked = lockReason !== null || sending;
  const explaining = isDate(f.from) && f.from < today;
  const earliest = data.explainDays > 0 ? addDays(today, -data.explainDays) : data.leaveToday ? today : addDays(today, 1);

  const problems = (): FormErrors => {
    const parsed = parentLeaveSchema.safeParse({ ...f, reasonType: f.reasonType || undefined });
    const out: FormErrors = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (!out.from && !out.to) {
      const p = leaveDateProblem({ from: f.from, to: f.to, today, workingDays: 1, calendarDays: calendarDaysOf(f.from, f.to), rules: { explainDays: data.explainDays, leaveToday: data.leaveToday } });
      if (p) out[p.field] = p.message;
    }
    return out;
  };
  const errors: FormErrors = { ...serverErrors, ...(tried ? problems() : {}) };

  const change = (patch: Partial<FormState>) => {
    setF((s) => ({ ...s, ...patch }));
    setServerErrors({});
    setFormError(null);
  };
  const changeFrom = (from: string) => change({ from, ...(!toTouched || f.to < from ? { to: from } : {}) });

  const addFile = (file: File | null) => {
    if (!file) return;
    const bad = fileProblem(file.name, file.size);
    if (bad) return setFileError(bad);
    if (f.files.length >= LEAVE_MAX_FILES) return setFileError(`Attach up to ${LEAVE_MAX_FILES} files.`);
    setFileError(undefined);
    change({ files: [...f.files, { name: file.name, size: file.size }] });
  };

  const submit = async () => {
    setTried(true);
    setFormError(null);
    if (Object.keys(problems()).length > 0 || !f.reasonType) return focusFirstError();
    try {
      const result = await apply({ studentId: f.studentId, from: f.from, to: f.to, reasonType: f.reasonType, reason: f.reason.trim(), files: f.files }).unwrap();
      toast(result.message);
      setF(blank(f.studentId));
      setToTouched(false);
      setTried(false);
      setServerErrors({});
      setFileError(undefined);
    } catch (e) {
      const code = errorCode(e);
      const fields = serverFields(e);
      if (fields) {
        const mapped: FormErrors = {};
        const rest: string[] = [];
        for (const [k, msg] of Object.entries(fields)) {
          if ((FIELDS as readonly string[]).includes(k)) mapped[k] = msg;
          else if (k.startsWith('files')) mapped.files = msg;
          else rest.push(msg);
        }
        setServerErrors(mapped);
        setFormError(rest.length > 0 ? rest.join(' ') : null);
        focusFirstError();
      } else if (code && DATE_CODES[code]) {
        setServerErrors({ [DATE_CODES[code]]: errorMessage(e) });
        focusFirstError();
      } else setFormError(errorMessage(e));
      if (code && RELOAD_CODES.has(code)) onReload();
    }
  };

  return (
    <Card title="Apply for leave">
      <form
        noValidate
        className={styles.stack}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {lockReason && <Alert tone={data.yearClosed ? 'warning' : 'info'}>{lockReason}</Alert>}
        {formError && <Alert tone="danger">{formError}</Alert>}
        {explaining && !lockReason && (
          <Alert tone="info" title="This is an explanation of an absence">
            {`The dates are before today. The school accepts an explanation up to ${data.explainDays} ${data.explainDays === 1 ? 'day' : 'days'} afterwards. The days stay marked Absent and show as explained.`}
          </Alert>
        )}

        <div className={styles.fields}>
          <div className={styles.span}>
            <Select
              label="Child"
              required
              value={f.studentId}
              onChange={(e) => change({ studentId: e.target.value })}
              disabled={oneChild || sending}
              error={errors.studentId}
              helper={oneChild ? `${ONE_CHILD} The child cannot be changed.` : undefined}
              options={data.children.map((c) => ({ value: c.id, label: `${c.name} · Class ${c.divisionLabel}${c.left ? ' (left school)' : ''}` }))}
            />
          </div>
          <TextField
            label="From"
            type="date"
            required
            min={earliest}
            value={f.from}
            onChange={(e) => changeFrom(e.target.value)}
            disabled={locked}
            error={errors.from}
            helper={data.nextWorkingDay ? (data.leaveToday ? 'The next school day is filled in.' : 'Leave cannot start today. The next school day is filled in.') : 'No school day is coming up. Pick the date.'}
          />
          <TextField
            label="To"
            type="date"
            required
            min={isDate(f.from) ? f.from : undefined}
            value={f.to}
            onChange={(e) => {
              setToTouched(true);
              change({ to: e.target.value });
            }}
            disabled={locked}
            error={errors.to}
            helper="The last day of leave. Weekly offs and holidays are not counted."
          />
          <div className={styles.span}>
            <Select
              label="Reason type"
              required
              placeholder="Choose a reason type"
              value={f.reasonType}
              onChange={(e) => change({ reasonType: e.target.value as ReasonType })}
              disabled={locked}
              error={errors.reasonType ?? (tried && !f.reasonType ? 'Choose a reason type' : undefined)}
              helper={f.reasonType === 'medical' ? `A medical leave of ${DOCUMENT_AFTER_DAYS} or more school days needs the doctor's certificate within 3 days of return.` : undefined}
              options={REASON_TYPES.map((r) => ({ value: r, label: REASON_TYPE_LABELS[r] }))}
            />
          </div>
          <div className={styles.span}>
            <TextArea
              label="Reason"
              required
              rows={3}
              value={f.reason}
              onChange={(e) => change({ reason: e.target.value })}
              disabled={locked}
              error={errors.reason}
              helper={`${LEAVE_REASON_MIN} to ${LEAVE_REASON_MAX} characters. ${f.reason.trim().length} used.`}
            />
          </div>
          <div className={styles.span}>
            <div className={styles.files}>
              {f.files.map((file, i) => (
                <FileField key={`${file.name}-${i}`} label={`Attachment ${i + 1}`} file={file} disabled={locked} onFile={() => change({ files: f.files.filter((_, n) => n !== i) })} />
              ))}
              {f.files.length < LEAVE_MAX_FILES && (
                <FileField
                  label={f.files.length === 0 ? 'Attachment (optional)' : 'Add another file'}
                  hideLabel={f.files.length > 0}
                  file={null}
                  onFile={addFile}
                  accept={FILE_ACCEPT}
                  disabled={locked}
                  error={fileError ?? errors.files}
                  helper={`PDF, JPG or PNG, up to ${LEAVE_MAX_FILES} files of ${formatFileSize(5 * 1024 * 1024)}. Only the file names are kept in this demo.`}
                />
              )}
            </div>
          </div>
        </div>

        <div className={styles.actions}>
          <Button type="submit" loading={sending} disabled={lockReason !== null}>
            Send request
          </Button>
        </div>
      </form>
    </Card>
  );
}

/* ---------- the list ---------- */

function RequestsCard({ data }: { data: ParentLeavesDto }) {
  const toast = useToast();
  const [cancel, { isLoading: cancelling }] = useCancelParentLeaveMutation();
  const [target, setTarget] = useState<ParentLeaveDto | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const close = () => {
    if (cancelling) return;
    setTarget(null);
    setProblem(null);
  };
  const confirm = async () => {
    if (!target) return;
    setProblem(null);
    try {
      const result = await cancel({ leaveId: target.id }).unwrap();
      toast(result.message);
      setTarget(null);
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  return (
    <Card title="Your requests">
      {data.items.length === 0 ? (
        <EmptyState icon={CalendarOff} title={NO_REQUESTS} />
      ) : (
        <ul className={styles.requests} aria-label="Leave requests">
          {data.items.map((l) => (
            <li key={l.id} className={styles.request}>
              <div className={styles.requestTop}>
                <p className={styles.requestNo}>{`${l.no} · ${l.studentName}`}</p>
                <span className={styles.actions}>
                  {l.explanation && <Badge tone="info">Explanation</Badge>}
                  <Badge tone={STATUS_TONE[l.status]}>{l.statusText}</Badge>
                </span>
              </div>
              <p className={styles.requestLine}>{`${l.rangeText} · ${l.workingDays} ${l.workingDays === 1 ? 'working day' : 'working days'} · ${l.reasonTypeLabel}`}</p>
              {l.status === 'Rejected' && l.note && <Alert tone="danger">{`Not approved: ${l.note}`}</Alert>}
              {l.documentHint && l.status !== 'Rejected' && l.status !== 'Cancelled' && <p className={styles.muted}>{l.documentHint}</p>}
              <p className={styles.requestMeta}>{l.createdText}</p>
              {l.canCancel && (
                <div>
                  <Button variant="secondary" size="sm" onClick={() => setTarget(l)}>
                    Cancel leave
                    <span className="sr-only">{` ${l.no}`}</span>
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={target !== null}
        onClose={close}
        locked={cancelling}
        title="Cancel this leave?"
        description={target ? `${target.no} for ${target.studentName}, ${target.rangeText}. The class teacher is told and the leave is removed from the register.` : undefined}
        footer={
          <div className={styles.footerButtons}>
            <Button variant="secondary" disabled={cancelling} onClick={close}>
              Keep leave
            </Button>
            <Button variant="danger" loading={cancelling} onClick={() => void confirm()}>
              Cancel leave
            </Button>
          </div>
        }
      >
        {problem && <Alert tone="danger">{problem}</Alert>}
      </Modal>
    </Card>
  );
}
