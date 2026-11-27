import { useEffect, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { LeavePreviewDto, LeaveStudentDto } from '@/api/dto/attendanceLeave';
import { usePreviewNewLeaveMutation, useRecordLeaveMutation, useSearchLeaveStudentsQuery } from '@/api/endpoints/attendanceLeave';
import { Alert, Button, Drawer, FileField, Radio, RadioGroup, Select, Skeleton, TextArea, TextField, useToast, type FileInfo } from '@/components/ui';
import {
  CHANNEL_LABELS,
  FILE_MAX_BYTES,
  fileProblem,
  LEAVE_MAX_FILES,
  LEAVE_REASON_MAX,
  LEAVE_REASON_MIN,
  LEAVE_TEXT,
  REASON_TYPE_LABELS,
  REASON_TYPES,
  RECORD_CHANNELS,
  type LeaveChannel,
  type ReasonType,
} from '@/domain/attendanceLeave';
import { formatFileSize } from '@/lib/format';
import { recordLeaveSchema } from '@/lib/validationLeaveStudent';
import { istDay } from '../../fees/parts/today';
import { focusFirstError, serverFields, zodErrors } from '../../students/forms';
import styles from '../leave.module.css';
import { LeavePreviewList } from './DecideLeaveDialog';

interface Props {
  schoolId: string;
  onClose: () => void;
}

type Errors = Record<string, string>;
type Chosen = Pick<LeaveStudentDto, 'id' | 'name' | 'admissionNo' | 'divisionLabel'>;
const MAX_RESULTS = 8;
const MIN_SEARCH = 2;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CHANNEL_DATE_LABEL: Record<string, string> = { phone: 'Date of the call', letter: 'Date of the letter', in_person: 'Date of the visit' };

/** Flow 13c, screen C3: write down a leave a parent gave by phone, letter or in person. */
export function RecordLeaveDrawer({ schoolId, onClose }: Props) {
  const toast = useToast();
  const today = istDay();
  const [record, { isLoading: saving }] = useRecordLeaveMutation();
  const [previewNew] = usePreviewNewLeaveMutation();

  const [student, setStudent] = useState<Chosen | null>(null);
  const [find, setFind] = useState('');
  const [q, setQ] = useState('');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [reasonType, setReasonType] = useState<ReasonType | ''>('');
  const [reason, setReason] = useState('');
  const [channel, setChannel] = useState<LeaveChannel | ''>('');
  const [receivedOn, setReceivedOn] = useState(today);
  const [files, setFiles] = useState<{ name: string; size: number }[]>([]);
  const [fileError, setFileError] = useState<string | undefined>();
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ sig: string; data?: LeavePreviewDto; error?: string } | null>(null);

  /* ---------- student search (after a short pause) ---------- */

  useEffect(() => {
    const t = setTimeout(() => setQ(find.trim()), 250);
    return () => clearTimeout(t);
  }, [find]);
  const search = useSearchLeaveStudentsQuery({ schoolId, q }, { skip: student !== null || q.length < MIN_SEARCH });
  const typed = find.trim();
  const waiting = typed.length >= MIN_SEARCH && typed !== q;
  const results = search.currentData?.items ?? [];

  /* ---------- what the leave would change (after a short pause) ---------- */

  const datesOk = DATE_RE.test(from) && DATE_RE.test(to) && to >= from;
  const sig = student && datesOk ? `${student.id}|${from}|${to}` : '';
  useEffect(() => {
    if (!sig || !student) return;
    let live = true;
    const t = setTimeout(() => {
      previewNew({ schoolId, body: { studentId: student.id, from, to } })
        .unwrap()
        .then((data) => live && setPreview({ sig, data }))
        .catch((e: unknown) => live && setPreview({ sig, error: errorMessage(e) }));
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  const previewNow = preview && preview.sig === sig ? preview : null;

  /* ---------- edits ---------- */

  const clear = (...keys: string[]) => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))));

  const pick = (s: LeaveStudentDto) => {
    setStudent({ id: s.id, name: s.name, admissionNo: s.admissionNo, divisionLabel: s.divisionLabel });
    setFind('');
    setQ('');
    clear('studentId');
  };

  const changeFrom = (v: string) => {
    setFrom(v);
    // A leave of one day is the same date twice: moving the first date past the second moves the second too.
    if (DATE_RE.test(v) && DATE_RE.test(to) && v > to) setTo(v);
    clear('from', 'to');
  };

  const addFile = (f: File | null) => {
    if (!f) return;
    if (files.length >= LEAVE_MAX_FILES) return setFileError(`Up to ${LEAVE_MAX_FILES} files`);
    const problem = fileProblem(f.name, f.size);
    if (problem) return setFileError(problem);
    setFileError(undefined);
    setFiles((list) => [...list, { name: f.name, size: f.size }]);
  };

  /* ---------- save ---------- */

  const validate = (): Errors => {
    const e: Errors = {};
    const parsed = recordLeaveSchema.safeParse({ studentId: student?.id ?? '', from, to, reasonType, reason, channel, receivedOn, files });
    if (!parsed.success) Object.assign(e, zodErrors(parsed.error.issues));
    if (!student) e.studentId = 'Choose a student';
    if (!e.from && !e.to && to < from) e.to = LEAVE_TEXT.dates;
    if (!e.receivedOn && receivedOn > today) e.receivedOn = 'The date cannot be in the future.';
    // Messages of nested files are shown under the file field.
    for (const k of Object.keys(e)) if (k.startsWith('files.')) e.files ??= e[k] ?? '';
    return e;
  };

  const send = async () => {
    setFormError(null);
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) {
      focusFirstError();
      return;
    }
    if (!student || !reasonType || !channel) return;
    try {
      const res = await record({
        schoolId,
        body: { studentId: student.id, from, to, reasonType, reason: reason.trim(), channel, receivedOn, files },
      }).unwrap();
      toast(res.message);
      onClose();
    } catch (err) {
      const fields = serverFields(err);
      if (fields) {
        const next: Errors = {};
        const rest: string[] = [];
        for (const [k, v] of Object.entries(fields)) {
          const key = k.startsWith('files') ? 'files' : k;
          if (['studentId', 'from', 'to', 'reasonType', 'reason', 'channel', 'receivedOn', 'files'].includes(key)) next[key] ??= v;
          else rest.push(v);
        }
        setErrors(next);
        if (rest.length > 0) setFormError(rest.join(' '));
        focusFirstError();
      } else {
        setFormError(errorMessage(err));
      }
    }
  };

  const reasonLength = reason.trim().length;

  return (
    <Drawer
      open
      onClose={onClose}
      size="lg"
      locked={saving}
      title="Record leave"
      subtitle="Write down a leave the parent gave by phone, letter or in person."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button loading={saving} onClick={() => void send()}>
            Save leave
          </Button>
        </>
      }
    >
      <form
        noValidate
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {formError && (
          <Alert
            tone="danger"
            action={
              <Button size="sm" variant="secondary" disabled={saving} onClick={() => void send()}>
                Try again
              </Button>
            }
          >
            {formError}
          </Alert>
        )}

        {/* ---------- student ---------- */}
        {student ? (
          <div className={styles.stackTight}>
            <span className={styles.strong}>Student</span>
            <div className={styles.chosen}>
              <div className={styles.chosenText}>
                <span className={styles.strong}>{student.name}</span>
                <span className={styles.small}>{`${student.admissionNo} · ${student.divisionLabel}`}</span>
              </div>
              <Button variant="ghost" size="sm" disabled={saving} onClick={() => setStudent(null)}>
                Change
              </Button>
            </div>
          </div>
        ) : (
          <div className={styles.picker}>
            <TextField
              label="Student"
              required
              type="search"
              value={find}
              onChange={(e) => setFind(e.target.value)}
              placeholder="Name or admission number"
              error={errors.studentId}
              helper={errors.studentId ? undefined : `Type at least ${MIN_SEARCH} letters. Your own divisions are searched.`}
              autoComplete="off"
            />
            {typed.length >= MIN_SEARCH &&
              (waiting || search.isFetching ? (
                <Skeleton lines={2} />
              ) : search.error ? (
                <Alert
                  tone="danger"
                  action={
                    <Button size="sm" variant="secondary" onClick={() => void search.refetch()}>
                      Try again
                    </Button>
                  }
                >
                  {errorMessage(search.error)}
                </Alert>
              ) : results.length === 0 ? (
                <p className={styles.small}>No student found.</p>
              ) : (
                <ul className={styles.results} aria-label="Students found">
                  {results.slice(0, MAX_RESULTS).map((s) => (
                    <li key={s.id}>
                      <button type="button" className={styles.result} onClick={() => pick(s)}>
                        <span className={styles.strong}>{s.name}</span>
                        <span className={styles.small}>{`${s.admissionNo} · ${s.divisionLabel}`}</span>
                      </button>
                    </li>
                  ))}
                  {results.length > MAX_RESULTS && <li className={styles.small}>{`${results.length - MAX_RESULTS} more. Type to narrow the list.`}</li>}
                </ul>
              ))}
          </div>
        )}

        {/* ---------- dates ---------- */}
        <div className={styles.twoCols}>
          <TextField label="From" required type="date" value={from} onChange={(e) => changeFrom(e.target.value)} error={errors.from} disabled={saving} />
          <TextField
            label="To"
            required
            type="date"
            value={to}
            min={DATE_RE.test(from) ? from : undefined}
            onChange={(e) => {
              setTo(e.target.value);
              clear('from', 'to');
            }}
            error={errors.to}
            helper={errors.to ? undefined : 'For one day, use the same date.'}
            disabled={saving}
          />
        </div>

        {student && datesOk && (
          <div aria-live="polite">
            {!previewNow ? <Skeleton lines={2} /> : previewNow.error ? <Alert tone="warning">{previewNow.error}</Alert> : previewNow.data && <LeavePreviewList preview={previewNow.data} />}
          </div>
        )}

        {/* ---------- reason ---------- */}
        <Select
          label="Reason type"
          required
          placeholder="Choose a reason type"
          value={reasonType}
          options={REASON_TYPES.map((r) => ({ value: r, label: REASON_TYPE_LABELS[r] }))}
          onChange={(e) => {
            setReasonType(e.target.value as ReasonType);
            clear('reasonType');
          }}
          error={errors.reasonType}
          disabled={saving}
        />
        <TextArea
          label="Reason"
          required
          rows={3}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            clear('reason');
          }}
          error={errors.reason}
          helper={`${LEAVE_REASON_MIN} to ${LEAVE_REASON_MAX} characters (${reasonLength} written)`}
          disabled={saving}
        />

        {/* ---------- how it came ---------- */}
        <RadioGroup legend="Received by" error={errors.channel} inline>
          {RECORD_CHANNELS.map((c) => (
            <Radio
              key={c}
              name="channel"
              value={c}
              label={CHANNEL_LABELS[c]}
              checked={channel === c}
              disabled={saving}
              onChange={() => {
                setChannel(c);
                clear('channel');
              }}
            />
          ))}
        </RadioGroup>
        <TextField
          label={CHANNEL_DATE_LABEL[channel] ?? 'Date of the call or letter'}
          required
          type="date"
          value={receivedOn}
          max={today}
          onChange={(e) => {
            setReceivedOn(e.target.value);
            clear('receivedOn');
          }}
          error={errors.receivedOn}
          disabled={saving}
        />

        {/* ---------- attachments ---------- */}
        <div className={styles.stackTight}>
          {files.map((f, i) => (
            <FileField
              key={`${f.name}-${i}`}
              label={`Attachment ${i + 1}`}
              file={{ name: f.name, size: f.size } satisfies FileInfo}
              disabled={saving}
              onFile={() => {
                setFiles((list) => list.filter((_, n) => n !== i));
                setFileError(undefined);
                clear('files');
              }}
            />
          ))}
          {files.length < LEAVE_MAX_FILES && (
            <FileField
              label={files.length === 0 ? 'Attachments (optional)' : 'Add another file'}
              hideLabel={files.length > 0}
              file={null}
              onFile={addFile}
              accept=".pdf,.jpg,.jpeg,.png"
              disabled={saving}
              error={fileError ?? errors.files}
              helper={`PDF, JPG or PNG, up to ${LEAVE_MAX_FILES} files of ${formatFileSize(FILE_MAX_BYTES)} each.`}
            />
          )}
        </div>
      </form>
    </Drawer>
  );
}
