import { useEffect, useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { BalancePreviewDto, DivisionCardDto, RosterStudentDto, UnplacedStudentDto } from '@/api/dto/placement';
import {
  useApplyBalanceMutation,
  useBulkMoveStudentsMutation,
  useMoveStudentMutation,
  usePreviewBalanceMutation,
  useUnlockDivisionMutation,
} from '@/api/endpoints/placement';
import { Alert, Button, Checkbox, Modal, Select, Spinner, TextField, useToast } from '@/components/ui';
import { istDay } from '@/domain/billing';
import { BULK_REASON_MIN, UNLOCK_REASON_MIN } from '@/domain/students';
import { PLACEMENT_REASON_MAX } from '@/lib/validationPlacement';
import styles from '../placement.module.css';

interface Scope {
  schoolId: string;
  yearId: string;
}

/* ---------- Place one / Move one ---------- */

export type MoveTarget =
  | { kind: 'unplaced'; student: UnplacedStudentDto }
  | { kind: 'placed'; student: RosterStudentDto; from: DivisionCardDto };

/** Place one student who has no division, or move a student to another division (the move is kept in the history). */
export function MoveModal({ scope, target, divisions, onClose }: { scope: Scope; target: MoveTarget; divisions: DivisionCardDto[]; onClose: () => void }) {
  const toast = useToast();
  const [move, { isLoading }] = useMoveStudentMutation();
  const placed = target.kind === 'placed';
  const options = divisions
    .filter((d) => !placed || d.id !== target.from.id)
    .map((d) => ({ value: d.id, label: `${d.label} (${d.strength} of ${d.capacity})${d.seatsLeft === 0 ? ', full' : ''}`, disabled: d.seatsLeft === 0 }));
  const [divisionId, setDivisionId] = useState('');
  const [reason, setReason] = useState('');
  const [pin, setPin] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<'divisionId' | 'reason', string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const run = async () => {
    setErrors({});
    setFormError(null);
    if (!divisionId) return setErrors({ divisionId: 'Choose a division' });
    if (placed && reason.trim().length < BULK_REASON_MIN) return setErrors({ reason: `Say why, in at least ${BULK_REASON_MIN} characters` });
    try {
      const res = await move({ ...scope, body: { enrolmentId: target.student.enrolmentId, divisionId, reason: placed ? reason.trim() : undefined, pin: pin || undefined } }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      const fields = isApiError(e) ? e.data.fields : undefined;
      if (fields && Object.keys(fields).length > 0) setErrors(fields);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={placed ? `Move ${target.student.name}` : `Place ${target.student.name}`}
      description={placed ? `Now in ${target.from.label}. The move is kept in the enrolment history.` : 'Choose the division this student joins. A full division cannot be chosen.'}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={() => void run()} loading={isLoading}>
            {placed ? 'Move student' : 'Place student'}
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <Select label="Division" required value={divisionId} onChange={(e) => setDivisionId(e.target.value)} options={options} placeholder="Choose a division" error={errors.divisionId} />
        {placed && <TextField label="Reason" required value={reason} maxLength={PLACEMENT_REASON_MAX} onChange={(e) => setReason(e.target.value)} error={errors.reason} helper="For example, parents asked to keep siblings together." />}
        <Checkbox label="Keep in this division when divisions are balanced" checked={pin} onChange={(e) => setPin(e.target.checked)} />
      </div>
    </Modal>
  );
}

/* ---------- Bulk division change ---------- */

/** Bulk division change: source division, students, target division, effective date and reason (screen 16). */
export function BulkModal({ scope, divisions, yearStart, yearEnd, initialFrom, onClose }: { scope: Scope; divisions: DivisionCardDto[]; yearStart: string | null; yearEnd: string | null; initialFrom: string; onClose: () => void }) {
  const toast = useToast();
  const [run, { isLoading }] = useBulkMoveStudentsMutation();
  const today = istDay(Date.now());
  const [from, setFrom] = useState(initialFrom);
  const [picked, setPicked] = useState<string[]>([]);
  const [target, setTarget] = useState('');
  const [effective, setEffective] = useState(today);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Partial<Record<'fromDivisionId' | 'enrolmentIds' | 'divisionId' | 'effective' | 'reason', string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const source = divisions.find((d) => d.id === from);
  const movable = source?.students.filter((s) => s.status === 'active' || s.status === 'detained') ?? [];
  const toPick = divisions.filter((d) => d.id !== from);
  const seats = divisions.find((d) => d.id === target)?.seatsLeft;

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const submit = async () => {
    setErrors({});
    setFormError(null);
    const found: typeof errors = {};
    if (!from) found.fromDivisionId = 'Choose the division the students are in now';
    if (picked.length === 0) found.enrolmentIds = 'Choose at least one student';
    if (!target) found.divisionId = 'Choose the new division';
    if (!effective) found.effective = 'Enter the date';
    if (reason.trim().length < BULK_REASON_MIN) found.reason = `Say why, in at least ${BULK_REASON_MIN} characters`;
    if (Object.keys(found).length > 0) return setErrors(found);
    try {
      const res = await run({ ...scope, body: { fromDivisionId: from, enrolmentIds: picked, divisionId: target, effective, reason: reason.trim() } }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      const fields = isApiError(e) ? e.data.fields : undefined;
      if (fields && Object.keys(fields).length > 0) setErrors(fields);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      size="md"
      onClose={onClose}
      locked={isLoading}
      title="Bulk division change"
      description="Move several students of one class from one division to another. Each move is kept in the enrolment history with the date and reason."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={isLoading}>
            {picked.length > 0 ? `Move ${picked.length} ${picked.length === 1 ? 'student' : 'students'}` : 'Move students'}
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <Select
          label="Move from"
          required
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            setPicked([]);
            setTarget('');
          }}
          options={divisions.map((d) => ({ value: d.id, label: `${d.label} (${d.strength} students)` }))}
          error={errors.fromDivisionId}
        />
        <fieldset className={styles.fieldset}>
          <legend className={styles.muted}>Students</legend>
          {movable.length === 0 ? (
            <p className={styles.muted}>{source?.label ?? 'This division'} has no students to move.</p>
          ) : (
            <>
              <div>
                <Button variant="ghost" size="sm" onClick={() => setPicked(picked.length === movable.length ? [] : movable.map((s) => s.enrolmentId))}>
                  {picked.length === movable.length ? 'Clear all' : 'Select all'}
                </Button>
              </div>
              <div className={styles.pickList}>
                {movable.map((s) => (
                  <Checkbox key={s.enrolmentId} label={`${s.roll ? `${s.roll}. ` : ''}${s.name}`} checked={picked.includes(s.enrolmentId)} onChange={() => toggle(s.enrolmentId)} />
                ))}
              </div>
            </>
          )}
          {errors.enrolmentIds && (
            <p role="alert" className={styles.alertText}>
              {errors.enrolmentIds}
            </p>
          )}
        </fieldset>
        <Select
          label="Move to"
          required
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          placeholder="Choose a division"
          options={toPick.map((d) => ({ value: d.id, label: `${d.label} (${d.seatsLeft} seats left)`, disabled: d.seatsLeft === 0 }))}
          helper={seats !== undefined && picked.length > seats ? `Only ${seats} seats are left. Choose fewer students.` : undefined}
          error={errors.divisionId}
        />
        <TextField label="Effective date" type="date" required value={effective} min={yearStart ?? undefined} max={today < (yearEnd ?? today) ? today : (yearEnd ?? today)} onChange={(e) => setEffective(e.target.value)} error={errors.effective} helper="Inside the academic year and not in the future." />
        <TextField label="Reason" required value={reason} maxLength={PLACEMENT_REASON_MAX} onChange={(e) => setReason(e.target.value)} error={errors.reason} />
      </div>
    </Modal>
  );
}

/* ---------- Unlock ---------- */

export function UnlockModal({ scope, division, onClose }: { scope: Scope; division: DivisionCardDto; onClose: () => void }) {
  const toast = useToast();
  const [unlock, { isLoading }] = useUnlockDivisionMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const run = async () => {
    setError(undefined);
    setFormError(null);
    if (reason.trim().length < UNLOCK_REASON_MIN) return setError(`Say why, in at least ${UNLOCK_REASON_MIN} characters`);
    try {
      const res = await unlock({ ...scope, divisionId: division.id, body: { reason: reason.trim() } }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      const fields = isApiError(e) ? e.data.fields : undefined;
      if (fields?.reason) setError(fields.reason);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={`Unlock ${division.label}`}
      description="Roll numbers of this division can change again. The reason is kept in the history."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={() => void run()} loading={isLoading}>
            Unlock
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField label="Reason" required value={reason} maxLength={PLACEMENT_REASON_MAX} onChange={(e) => setReason(e.target.value)} error={error} />
      </div>
    </Modal>
  );
}

/* ---------- Balance preview ---------- */

const split = (b: { total: number; boys: number; girls: number; other: number }) => `${b.total} (${b.boys} boys, ${b.girls} girls${b.other > 0 ? `, ${b.other} other` : ''})`;

/** Shows what Balance divisions would do, then applies it. Nothing changes until Apply. */
export function BalanceModal({ scope, classId, onClose }: { scope: Scope; classId: string; onClose: () => void }) {
  const toast = useToast();
  const [preview, previewState] = usePreviewBalanceMutation();
  const [apply, applyState] = useApplyBalanceMutation();
  const [data, setData] = useState<BalancePreviewDto | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    preview({ ...scope, body: { classId } })
      .unwrap()
      .then((d) => live && setData(d))
      .catch((e: unknown) => live && setLoadError(errorMessage(e)));
    return () => {
      live = false;
    };
    // The preview is asked once when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async () => {
    setFormError(null);
    try {
      const res = await apply({ ...scope, body: { classId } }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      size="md"
      onClose={onClose}
      locked={applyState.isLoading}
      title={data ? `Balance ${data.className}` : 'Balance divisions'}
      description="Students are moved so every division has about the same number of students and the same mix of boys and girls. Pinned students stay where they are."
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={applyState.isLoading}>
            Cancel
          </Button>
          <Button onClick={() => void run()} loading={applyState.isLoading} disabled={!data || data.moves.length === 0}>
            {data && data.moves.length > 0 ? `Move ${data.moves.length} ${data.moves.length === 1 ? 'student' : 'students'}` : 'Apply'}
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {loadError && <Alert tone="danger">{loadError}</Alert>}
        {previewState.isLoading && !data && (
          <div className={styles.inline}>
            <Spinner /> <span className={styles.muted}>Working out the moves...</span>
          </div>
        )}
        {data && (
          <>
            <Alert tone="info">{data.note}</Alert>
            <div className={styles.previewGrid}>
              {data.divisions.map((d) => (
                <div key={d.id} className={styles.previewRow}>
                  <strong>{d.label}</strong>
                  <span>
                    {split(d.before)} to {split(d.after)}
                  </span>
                </div>
              ))}
            </div>
            {data.pinned > 0 && <p className={styles.small}>{data.pinned} pinned {data.pinned === 1 ? 'student stays' : 'students stay'} where they are.</p>}
            {data.moves.length === 0 ? (
              <p className={styles.muted}>Nothing to move.</p>
            ) : (
              <div className={styles.tight}>
                <strong>{data.moves.length} {data.moves.length === 1 ? 'student moves' : 'students move'}</strong>
                <ul className={styles.moveList}>
                  {data.moves.map((m) => (
                    <li key={m.enrolmentId}>
                      {m.name}: {m.from} to {m.to}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
