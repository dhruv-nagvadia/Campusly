import { useEffect, useRef, useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { OtpChallengeDto } from '@/api/dto/auth';
import type { RequestActionKind, RequestRowDto } from '@/api/dto/approvals';
import { useActOnRequestMutation, useSendApprovalOtpMutation } from '@/api/endpoints/approvals';
import { Alert, Button, Checkbox, FileField, Modal, OtpField, TextArea, TextField, useToast, type FileInfo } from '@/components/ui';
import { NOTE_ERROR, NOTE_MIN } from '@/domain/approvals';
import { REASON_MAX, REASON_MIN, checkReason } from '@/domain/communication';
import { formatCountdown, formatFileSize, formatPaise } from '@/lib/format';
import { useCountdown } from '@/lib/hooks';
import { noteSchema } from '@/lib/validationFees';
import { serverFields } from '../../students/forms';
import { addDaysIso, todayIso } from '../../exams/results/resultsFormat';
import { approvedToast, isMarksChange, isReviewStep, isShortNoteAction, isTwoButton } from './helpers';
import styles from '../approvals.module.css';

export interface Decision {
  kind: RequestActionKind;
  row: Pick<RequestRowDto, 'id' | 'no' | 'action' | 'title' | 'amount' | 'makerName' | 'approverRole' | 'can'>;
}

interface Props {
  decision: Decision | null;
  onClose: () => void;
  /** Called after the server accepted the action. */
  onDone?: () => void;
}

/** Screen 3: every dialog that decides or answers a request. Renders nothing while `decision` is null. */
export function DecisionModals({ decision, onClose, onDone }: Props) {
  if (!decision) return null;
  if (decision.kind === 'approve' && decision.row.can.needsOtp) return <OtpApproveModal key={decision.row.id} row={decision.row} onClose={onClose} {...(onDone ? { onDone } : {})} />;
  return <NoteModal key={`${decision.row.id}-${decision.kind}`} decision={decision} onClose={onClose} {...(onDone ? { onDone } : {})} />;
}

/* ---------- note dialogs: approve (no OTP), reject, ask info, reply, withdraw ---------- */

const MAX_FILES = 5;
const MAX_FILE = 5 * 1024 * 1024;
const FILE_OK = /\.(pdf|jpe?g|png)$/i;

interface CopyOf {
  title: string;
  description: string;
  label?: string;
  confirm: string;
  tone: 'primary' | 'danger';
  toast: (maker: string) => string;
}

const structure = (r: Pick<RequestRowDto, 'action'>): boolean => r.action === 'fee_structure' || r.action === 'structure_revision';

const isCircular = (r: Pick<RequestRowDto, 'action'>): boolean => r.action === 'circular';
const isNote = (r: Pick<RequestRowDto, 'action'>): boolean => r.action === 'student_note';

function copyOf(d: Decision): CopyOf {
  const { row } = d;
  if (isCircular(row) && d.kind === 'approve') return { title: `Approve & send ${row.no}`, description: `${row.title}. Parents get it at once.`, confirm: 'Approve & send', tone: 'primary', toast: () => 'Approved. Circular sent to parents.' };
  if (isNote(row) && d.kind === 'approve') return { title: `Approve ${row.no}`, description: `${row.title}. The parent sees the note at once.`, confirm: 'Approve', tone: 'primary', toast: () => 'Approved. Note sent to the parent.' };
  if (row.action === 'result_publish' && d.kind === 'approve') return { title: `Approve ${row.no}`, description: `${row.title}. Every parent gets the result, now or at the time you choose.`, confirm: 'Approve', tone: 'primary', toast: () => 'Approved. The result is published.' };
  if (row.action === 'guardian_result_limit' && d.kind === 'approve') return { title: `Approve ${row.no}`, description: `${row.title}. The change starts at once. The other guardian is not told.`, confirm: 'Approve', tone: 'primary', toast: () => 'Approved. The change to results access is in effect.' };
  if ((row.action === 'result_publish' || row.action === 'guardian_result_limit') && d.kind === 'reject') return { title: `Reject ${row.no}`, description: row.title, label: `Reason (sent to ${row.makerName})`, confirm: 'Reject', tone: 'danger', toast: (m) => `Rejected. ${m} is told.` };
  if (isMarksChange(row.action) && d.kind === 'approve') return { title: `Approve ${row.no}`, description: `${row.title}. The mark changes at once and both values are logged.`, confirm: 'Approve', tone: 'primary', toast: () => 'Approved. The mark is changed and both values are logged.' };
  if (isMarksChange(row.action) && d.kind === 'reject') return { title: `Reject ${row.no}`, description: row.title, label: `Reason (sent to ${row.makerName})`, confirm: 'Reject', tone: 'danger', toast: (m) => `Rejected. ${m} is told.` };
  if (isTwoButton(row.action) && d.kind === 'reject') return { title: `Return ${row.no}`, description: row.title, label: `Reason (sent to ${row.makerName})`, confirm: 'Return', tone: 'danger', toast: (m) => `Returned to ${m}.` };
  switch (d.kind) {
    case 'approve':
      return isReviewStep(row)
        ? { title: 'Review fee structure', description: `${row.no} · ${row.title}. Reviewing sends it to the Trustee for approval.`, confirm: 'Send to Trustee', tone: 'primary', toast: () => 'Reviewed. Sent to the Trustee for approval.' }
        : { title: `Approve ${row.no}${row.amount > 0 ? ` · ${formatPaise(row.amount)}` : ''}`, description: row.title, confirm: structure(row) ? 'Approve & lock' : 'Approve', tone: 'primary', toast: () => 'Approved' };
    case 'reject':
      return isReviewStep(row)
        ? { title: `Return ${row.no}`, description: row.title, label: `Reason (sent to ${row.makerName})`, confirm: 'Return', tone: 'danger', toast: () => 'Rejected' }
        : { title: `Reject ${row.no}`, description: row.title, label: `Reason (sent to ${row.makerName})`, confirm: 'Reject', tone: 'danger', toast: () => 'Rejected' };
    case 'ask-info':
      return { title: `Ask for information on ${row.no}`, description: row.title, label: `What do you need from ${row.makerName}?`, confirm: 'Send question', tone: 'primary', toast: (m) => `Sent to ${m}` };
    case 'reply':
      return { title: `Reply on ${row.no}`, description: row.title, label: 'Your reply', confirm: 'Send reply', tone: 'primary', toast: () => 'Sent back for decision' };
    default:
      return { title: `Withdraw ${row.no}`, description: `${row.title}. The record goes back to how it was before you raised this.`, label: 'Reason', confirm: 'Withdraw', tone: 'danger', toast: () => 'Withdrawn' };
  }
}

function NoteModal({ decision, onClose, onDone }: { decision: Decision; onClose: () => void; onDone?: () => void }) {
  const toast = useToast();
  const [act, { isLoading }] = useActOnRequestMutation();
  const copy = copyOf(decision);
  const needsNote = decision.kind !== 'approve';
  const [note, setNote] = useState('');
  const [files, setFiles] = useState<{ name: string; size: number }[]>([]);
  const [fileError, setFileError] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const choosesTime = decision.kind === 'approve' && decision.row.action === 'result_publish';
  const [later, setLater] = useState(false);
  const [publishDate, setPublishDate] = useState(() => addDaysIso(todayIso(), 1));
  const [publishTime, setPublishTime] = useState('16:00');
  const [timeError, setTimeError] = useState<string | undefined>();

  const addFile = (f: File | null) => {
    if (!f) return;
    if (!FILE_OK.test(f.name)) return setFileError('Attach a PDF, JPG or PNG file.');
    if (f.size > MAX_FILE) return setFileError('Each file can be up to 5 MB.');
    if (files.length >= MAX_FILES) return setFileError('Attach up to 5 files.');
    setFileError(undefined);
    setFiles((list) => [...list, { name: f.name, size: f.size }]);
  };

  const submit = async () => {
    setFormError(null);
    if (needsNote) {
      // A circular is returned with a reason of 5 to 300 characters; every other note keeps the engine's rule.
      const problem = isShortNoteAction(decision.row.action) ? (note.trim().length >= 3 && note.trim().length <= 200 ? null : 'Write 3 to 200 characters.') : isTwoButton(decision.row.action) ? checkReason(note) : noteSchema.safeParse({ note }).success ? null : NOTE_ERROR;
      if (problem) {
        setError(problem);
        return;
      }
    }
    setError(undefined);
    setTimeError(undefined);
    const chosen = choosesTime && later;
    if (chosen && (!publishDate || !publishTime)) {
      setTimeError('Choose a date and a time.');
      return;
    }
    try {
      const r = await act({
        id: decision.row.id,
        kind: decision.kind,
        body: {
          ...(needsNote ? { note: note.trim() } : {}),
          ...(decision.kind === 'reply' && files.length > 0 ? { attachments: files } : {}),
          ...(chosen ? { publishAt: { date: publishDate, time: publishTime } } : {}),
        },
      }).unwrap();
      toast(decision.kind === 'approve' ? approvedToast(r, chosen) : copy.toast(decision.row.makerName));
      onDone?.();
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.note) setError(fields.note);
      else if (chosen && (fields?.publishAt || fields?.at)) setTimeError(fields.publishAt ?? fields.at);
      else if (chosen && errorCode(e) === 'TIME_IN_PAST') setTimeError(errorMessage(e));
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={copy.title}
      description={copy.description}
      locked={isLoading}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant={copy.tone} loading={isLoading} onClick={() => void submit()}>
            {copy.confirm}
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {choosesTime && (
          <>
            <Checkbox label="Publish at a chosen time" checked={later} onChange={(e) => setLater(e.target.checked)} helper="Off: the result is published now. On: families see nothing before the time." />
            {later && (
              <div className={styles.stack}>
                <TextField label="Publish on" type="date" required value={publishDate} min={todayIso()} onChange={(e) => setPublishDate(e.target.value)} error={timeError} />
                <TextField label="Publish at (school time)" type="time" required value={publishTime} onChange={(e) => setPublishTime(e.target.value)} />
              </div>
            )}
          </>
        )}
        {needsNote && <TextArea label={copy.label ?? 'Note'} required value={note} onChange={(e) => setNote(e.target.value)} error={error} helper={isCircular(decision.row) ? `${note.trim().length} of ${REASON_MAX}. Write ${REASON_MIN} to ${REASON_MAX} characters.` : `At least ${NOTE_MIN} characters`} />}
        {decision.kind === 'reply' && (
          <div className={styles.stackTight}>
            {files.map((f, i) => (
              <FileField key={`${f.name}-${i}`} label={i === 0 ? 'Attachments (optional)' : `Attachment ${i + 1}`} file={{ name: f.name, size: f.size } satisfies FileInfo} onFile={() => setFiles((list) => list.filter((_, n) => n !== i))} />
            ))}
            {files.length < MAX_FILES && <FileField label={files.length === 0 ? 'Attachments (optional)' : 'Add another file'} hideLabel={files.length > 0} file={null} onFile={addFile} accept=".pdf,.jpg,.jpeg,.png" error={fileError} helper={`PDF, JPG or PNG, up to ${MAX_FILES} files of ${formatFileSize(MAX_FILE)}`} />}
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ---------- approve with OTP ---------- */

function OtpApproveModal({ row, onClose, onDone }: { row: Decision['row']; onClose: () => void; onDone?: () => void }) {
  const toast = useToast();
  const [send, { isLoading: sending }] = useSendApprovalOtpMutation();
  const [act, { isLoading: verifying }] = useActOnRequestMutation();
  const [challenge, setChallenge] = useState<OtpChallengeDto | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<{ message: string; cells: boolean; blocked?: boolean; expired?: boolean } | null>(null);
  const wait = useCountdown(challenge ? startedAt + challenge.resendAfterSec * 1000 : null);
  const busy = sending || verifying;
  const review = isReviewStep(row);

  // The code goes out as soon as the dialog opens. The ref keeps React's double effect from sending two.
  const sent = useRef(false);
  const requestId = row.id;
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    send(requestId)
      .unwrap()
      .then((c) => {
        setChallenge(c);
        setStartedAt(Date.now());
      })
      .catch((e: unknown) => setError({ message: errorMessage(e), cells: false, blocked: errorCode(e) === 'OTP_BLOCKED' }));
  }, [requestId, send]);

  const onResend = async () => {
    setError(null);
    try {
      setChallenge(await send(requestId).unwrap());
      setStartedAt(Date.now());
      setOtp('');
      toast('A new code was sent');
    } catch (e) {
      setError({ message: errorMessage(e), cells: false, blocked: errorCode(e) === 'OTP_BLOCKED' });
    }
  };

  const onVerify = async (code: string) => {
    if (!challenge || code.length !== 6 || verifying) return;
    setError(null);
    try {
      const r = await act({ id: requestId, kind: 'approve', body: { challengeId: challenge.challengeId, otp: code } }).unwrap();
      toast(approvedToast(r));
      onDone?.();
      onClose();
    } catch (e) {
      const c = errorCode(e);
      setOtp('');
      setError({ message: errorMessage(e), cells: c === 'OTP_INVALID', blocked: c === 'OTP_BLOCKED', expired: c === 'OTP_EXPIRED' });
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={busy}
      title={`Approve ${row.no}${row.amount > 0 ? ` · ${formatPaise(row.amount)}` : ''}`}
      description={`${row.title}. ${review ? 'Enter' : 'Approving needs'} the code sent to your own registered mobile.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void onVerify(otp)} loading={verifying} disabled={!challenge || otp.length !== 6 || error?.blocked}>
            Confirm with OTP
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error.message}</Alert>}
        {sending && <p className={styles.muted}>Sending the code...</p>}
        {challenge && (
          <>
            <p>OTP sent to {challenge.maskedMobile}</p>
            <OtpField value={otp} onChange={setOtp} onComplete={(v) => void onVerify(v)} error={error?.cells} disabled={verifying || error?.blocked} autoFocus />
            {wait > 0 ? (
              <p className={styles.muted}>Resend code in {formatCountdown(wait)}</p>
            ) : (
              <div>
                <Button variant="ghost" onClick={() => void onResend()} loading={sending} disabled={error?.blocked}>
                  {error?.expired ? 'Send a new code' : 'Resend code'}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
