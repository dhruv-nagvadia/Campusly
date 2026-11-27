import { useRef, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { MarksLockClassDto, MarksLockPreviewDto } from '@/api/dto/marks';
import { useGetMarksLockPreviewQuery, useLockMarksMutation, useUnlockMarksMutation } from '@/api/endpoints/marks';
import { Alert, Badge, Button, Checkbox, Modal, Skeleton, TextArea, useToast } from '@/components/ui';
import { MARK_UNLOCK_REASON_MAX, MARK_UNLOCK_REASON_MIN, MARKS_TEXTS } from '@/domain/marks';
import { cn } from '@/lib/cn';
import { newRequestId, stamp } from '../marksGridUi';
import page from '../marks.module.css';
import styles from '../marksLock.module.css';

interface LockProps {
  schoolId: string;
  examId: string;
  /** Classes ticked first (the class the board is filtered to); every class that can lock when null. */
  firstClassId?: string | null;
  onClose: () => void;
  onDone: () => void;
  /** "Unlock" on a locked class: the page opens the unlock dialog. Null when the caller is not the Principal. */
  onUnlock: ((classId: string) => void) | null;
}

function ClassRow({ c, checked, byClass, canPick, onToggle, onUnlock }: { c: MarksLockClassDto; checked: boolean; byClass: boolean; canPick: boolean; onToggle: (on: boolean) => void; onUnlock: (() => void) | null }) {
  const locked = c.state === 'locked';
  const label = `${c.label}, ${c.submitted} of ${c.sheets} sheets submitted`;
  return (
    <li className={cn(styles.classItem, locked && styles.classItemLocked)}>
      <div className={styles.classHead}>
        {byClass && !locked ? (
          <Checkbox label={<strong>{label}</strong>} checked={checked} disabled={!c.canLock || !canPick} onChange={(e) => onToggle(e.target.checked)} />
        ) : (
          <strong>{label}</strong>
        )}
        {locked ? <Badge tone="info">Locked</Badge> : c.state === 'not_open' ? <Badge tone="neutral">Not open</Badge> : c.canLock ? <Badge tone="success">Ready</Badge> : <Badge tone="warning">Not ready</Badge>}
      </div>
      {locked && c.lockedAt !== null && <span className={page.small}>{`Locked by ${c.lockedByName ?? 'staff'}, ${stamp(c.lockedAt)}.`}</span>}
      {locked && onUnlock && (
        <div className={page.buttons}>
          <Button size="sm" variant="secondary" disabled={!c.canUnlock} title={c.canUnlock ? undefined : (c.unlockReason ?? undefined)} onClick={onUnlock}>
            {`Unlock ${c.label}`}
          </Button>
        </div>
      )}
      {locked && !c.canUnlock && c.unlockReason && <span className={page.small}>{c.unlockReason}</span>}
      {!locked && !c.canLock && c.blockedReason && <span className={page.danger}>{c.blockedReason}</span>}
      {!locked && c.blockers.length > 0 && (
        <ul className={styles.blockerList} aria-label={`What blocks ${c.label}`}>
          {c.blockers.map((b) => (
            <li key={b.sheetId}>{`${b.label}: ${b.reason}`}</li>
          ))}
        </ul>
      )}
      {!locked && c.canLock && c.warnings.length > 0 && (
        <ul className={styles.warnList} aria-label={`Notes for ${c.label}`}>
          {c.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** b8, dialog 1: lock marks. Per class when the school allows it, otherwise the whole exam at once. A class that is not ready says what blocks it. The person confirms that teachers can no longer edit. */
export function MarksLockDialog({ schoolId, examId, firstClassId = null, onClose, onDone, onUnlock }: LockProps) {
  const toast = useToast();
  const { data, isLoading, error, refetch } = useGetMarksLockPreviewQuery({ schoolId, examId });
  const [lock, { isLoading: locking }] = useLockMarksMutation();
  const [picked, setPicked] = useState<string[] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const requestId = useRef(newRequestId());

  const close = () => {
    if (!locking) onClose();
  };

  return (
    <Modal
      open
      onClose={close}
      title={data ? `Lock marks for ${data.exam.name}?` : 'Lock marks'}
      description={data && !data.lockClassByClass ? MARKS_TEXTS.lockClassByClassOff : 'Choose the classes to lock. A class locks only when every sheet is submitted.'}
      size="md"
      locked={locking}
      footer={data ? <LockFooter data={data} picked={picked ?? defaultPick(data, firstClassId)} confirm={confirm} locking={locking} onClose={close} onSubmit={() => void submit(data)} /> : undefined}
    >
      <div className={page.stack}>
        {isLoading && <Skeleton lines={4} />}
        {!data && error && (
          <Alert tone="danger" action={<Button size="sm" variant="secondary" onClick={() => void refetch()}>Try again</Button>}>
            {errorMessage(error)}
          </Alert>
        )}
        {failure && <Alert tone="danger">{failure}</Alert>}
        {data && (
          <Body
            data={data}
            picked={picked ?? defaultPick(data, firstClassId)}
            onPick={setPicked}
            confirm={confirm}
            onConfirm={setConfirm}
            onUnlock={data.can.unlock || data.classes.some((c) => c.state === 'locked') ? onUnlock : null}
          />
        )}
      </div>
    </Modal>
  );

  async function submit(preview: MarksLockPreviewDto) {
    setFailure(null);
    const chosen = picked ?? defaultPick(preview, firstClassId);
    try {
      const res = await lock({ schoolId, examId, body: { ...(preview.lockClassByClass ? { classIds: chosen } : {}), confirm: true, clientRequestId: requestId.current } }).unwrap();
      toast(res.message);
      onDone();
    } catch (e) {
      setFailure(errorMessage(e));
      void refetch();
    }
  }
}

/** The classes ticked at first: the one the board shows if it can lock, else every class that can. */
function defaultPick(data: MarksLockPreviewDto, firstClassId: string | null): string[] {
  const ready = data.classes.filter((c) => c.canLock);
  const first = firstClassId ? ready.filter((c) => c.classId === firstClassId) : [];
  return (first.length > 0 ? first : ready).map((c) => c.classId);
}

function Body({ data, picked, onPick, confirm, onConfirm, onUnlock }: { data: MarksLockPreviewDto; picked: string[]; onPick: (ids: string[]) => void; confirm: boolean; onConfirm: (on: boolean) => void; onUnlock: ((classId: string) => void) | null }) {
  const byClass = data.lockClassByClass;
  const canPick = data.can.lock;
  return (
    <>
      {!canPick && data.can.lockReason && <Alert tone="info">{data.can.lockReason}</Alert>}
      <ul className={styles.classList} aria-label="Classes of the exam">
        {data.classes.map((c) => (
          <ClassRow
            key={c.classId}
            c={c}
            checked={picked.includes(c.classId)}
            byClass={byClass}
            canPick={canPick}
            onToggle={(on) => onPick(on ? [...picked, c.classId] : picked.filter((id) => id !== c.classId))}
            onUnlock={onUnlock ? () => onUnlock(c.classId) : null}
          />
        ))}
      </ul>
      <div className={styles.confirmBox}>
        <Checkbox label={data.confirmText} checked={confirm} disabled={!canPick} onChange={(e) => onConfirm(e.target.checked)} />
      </div>
    </>
  );
}

function LockFooter({ data, picked, confirm, locking, onClose, onSubmit }: { data: MarksLockPreviewDto; picked: string[]; confirm: boolean; locking: boolean; onClose: () => void; onSubmit: () => void }) {
  const open = data.classes.filter((c) => c.state !== 'locked' && c.state !== 'not_open');
  const allReady = open.length > 0 && open.every((c) => c.canLock);
  const byClass = data.lockClassByClass;
  const count = byClass ? picked.length : open.length;
  const ok = data.can.lock && confirm && (byClass ? picked.length > 0 : allReady);
  const hint = !data.can.lock ? null : byClass ? (picked.length === 0 ? MARKS_TEXTS.lockNothingReady : null) : allReady ? null : MARKS_TEXTS.lockWholeNeedsAll;
  return (
    <div className={page.stack}>
      {hint && <p className={page.small}>{hint}</p>}
      <div className={page.footerButtons}>
        <Button variant="secondary" onClick={onClose} disabled={locking}>
          Cancel
        </Button>
        <Button loading={locking} disabled={!ok} onClick={onSubmit}>
          {byClass ? `Lock ${count} ${count === 1 ? 'class' : 'classes'}` : 'Lock the whole exam'}
        </Button>
      </div>
    </div>
  );
}

interface UnlockProps {
  schoolId: string;
  examId: string;
  classId: string;
  /** "Class 9" */
  classLabel: string;
  onClose: () => void;
  onDone: () => void;
}

/** b8, dialog 2: unlock one class with a reason (10 to 200 characters). Teachers can edit again and are told. The Principal only, before a result is published. */
export function MarksUnlockDialog({ schoolId, examId, classId, classLabel, onClose, onDone }: UnlockProps) {
  const toast = useToast();
  const [unlock, { isLoading }] = useUnlockMarksMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(newRequestId());
  const trimmed = reason.trim();
  const valid = trimmed.length >= MARK_UNLOCK_REASON_MIN && trimmed.length <= MARK_UNLOCK_REASON_MAX;

  const submit = async () => {
    setError(null);
    try {
      const res = await unlock({ schoolId, examId, body: { classId, reason: trimmed, clientRequestId: requestId.current } }).unwrap();
      toast(res.message || MARKS_TEXTS.unlocked(classLabel));
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={() => !isLoading && onClose()}
      title={`Unlock ${classLabel}?`}
      description="Teachers can edit the marks again and are told why. Lock again when the corrections are done."
      locked={isLoading}
      footer={
        <div className={page.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="danger" loading={isLoading} disabled={!valid} onClick={() => void submit()}>
            Unlock
          </Button>
        </div>
      }
    >
      <div className={page.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <TextArea
          label="Why are you unlocking?"
          required
          rows={3}
          value={reason}
          maxLength={MARK_UNLOCK_REASON_MAX}
          onChange={(e) => setReason(e.target.value)}
          helper={`${MARK_UNLOCK_REASON_MIN} to ${MARK_UNLOCK_REASON_MAX} characters.`}
          error={trimmed.length > 0 && trimmed.length < MARK_UNLOCK_REASON_MIN ? MARKS_TEXTS.unlockReasonNeeded : undefined}
          autoFocus
        />
        <p className={page.counter} aria-live="polite">{`${trimmed.length} of ${MARK_UNLOCK_REASON_MAX}`}</p>
      </div>
    </Modal>
  );
}
