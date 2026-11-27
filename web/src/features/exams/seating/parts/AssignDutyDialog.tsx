import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { DutyCandidatesDto, DutyConflictDto, DutyDto, DutyRole, DutyRosterDto, DutySittingDto } from '@/api/dto/examSeating';
import { useAddDutyMutation, useAssignDutyMutation, useGetDutyCandidatesQuery } from '@/api/endpoints/examSeating';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Modal, TextField, useToast } from '@/components/ui';
import { DUTY_REASON_MAX, DUTY_ROLE_LABELS } from '@/domain/examSeating';
import { dayText } from '../../sheet/sheetUi';
import { dutyWarningsOf, newKey } from '../seatingUi';
import { CandidatePicker, LEAVE_UNFILLED } from './CandidatePicker';
import styles from '../duties.module.css';

/** What the dialog works on: an existing duty (Assign or Change), or a new slot in a room or a reserve (Add). */
export type DutyTarget = { kind: 'assign'; duty: DutyDto; sitting: DutySittingDto } | { kind: 'add'; sitting: DutySittingDto; roomId: string | null; roomName: string | null };

interface Props {
  schoolId: string;
  examId: string;
  roster: DutyRosterDto;
  target: DutyTarget | null;
  onClose: () => void;
}

/** a16 "Assign" and "Add": the people for the slot with their count and every conflict; a warning asks for a confirmation ("Assign anyway"). */
export function AssignDutyDialog({ schoolId, examId, roster, target, onClose }: Props) {
  const role: DutyRole = target ? (target.kind === 'assign' ? target.duty.role : target.roomId ? 'invigilator' : 'reserve') : 'invigilator';
  const roomId = target ? (target.kind === 'assign' ? target.duty.roomId : target.roomId) : null;
  const sittingKey = target?.sitting.key ?? '';
  const { data, isLoading, error, refetch } = useGetDutyCandidatesQuery(
    { schoolId, examId, sittingKey, role, ...(roomId ? { roomId } : {}), ...(target?.kind === 'assign' ? { dutyId: target.duty.id } : {}) },
    { skip: !target },
  );
  const title = !target ? 'Assign' : target.kind === 'add' ? (target.roomName ? `Add an invigilator to ${target.roomName}` : 'Add a reserve') : target.duty.staffName ? 'Change the person on this duty' : 'Assign a person to this duty';
  return (
    <Modal open={!!target} onClose={onClose} title={title} size="md">
      {target && (
        <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
          {data && <AssignBody key={`${target.kind}-${target.kind === 'assign' ? target.duty.id : `${target.sitting.key}-${target.roomId}`}`} schoolId={schoolId} examId={examId} roster={roster} target={target} data={data} onClose={onClose} />}
        </QueryState>
      )}
    </Modal>
  );
}

function AssignBody({ schoolId, examId, roster, target, data, onClose }: { schoolId: string; examId: string; roster: DutyRosterDto; target: DutyTarget; data: DutyCandidatesDto; onClose: () => void }) {
  const toast = useToast();
  const [assign, assigning] = useAssignDutyMutation();
  const [add, adding] = useAddDutyMutation();
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [serverWarnings, setServerWarnings] = useState<DutyConflictDto[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(newKey);
  const busy = assigning.isLoading || adding.isLoading;
  const sitting = target.sitting;
  const current = target.kind === 'assign' ? target.duty.staffId : null;
  const picked = data.items.find((c) => c.staffId === value);
  const warnings: DutyConflictDto[] = serverWarnings ?? (picked?.state === 'warning' ? picked.conflicts : []);
  const needsConfirm = warnings.length > 0;
  const locked = sitting.over ? 'This sitting is over. Duties cannot change.' : !roster.can.assign ? (roster.readOnlyReason ?? 'You cannot change duties.') : null;
  const why =
    locked ??
    (value === ''
      ? 'Choose a person, or Leave unfilled.'
      : value === current
        ? 'This person already has this duty.'
        : value === LEAVE_UNFILLED && target.kind === 'assign' && !current
          ? 'This duty is already unfilled.'
          : null);
  const reasonBad = reason.length > DUTY_REASON_MAX;
  const published = target.kind === 'assign' && target.duty.published;

  const send = async () => {
    setProblem(null);
    const staffId = value === LEAVE_UNFILLED ? null : value;
    const confirm = needsConfirm ? { confirm: true } : {};
    const note = reason.trim() ? { reason: reason.trim() } : {};
    try {
      const res =
        target.kind === 'assign'
          ? await assign({ schoolId, examId, dutyId: target.duty.id, body: { staffId, ...confirm, ...note, clientRequestId: requestId } }).unwrap()
          : await add({ schoolId, examId, body: { sittingKey: target.sitting.key, roomId: target.roomId, role: target.roomId ? 'invigilator' : 'reserve', staffId, ...confirm, ...note, clientRequestId: requestId } }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      setRequestId(newKey());
      const w = dutyWarningsOf(e);
      if (w) {
        setServerWarnings(w);
        return;
      }
      setServerWarnings(null);
      setProblem(isApiError(e) ? e.data.message : errorMessage(e));
    }
  };

  return (
    <div className={styles.dialog}>
      <p className={styles.small}>{`${dayText(sitting.date)}, ${sitting.timeText}. ${data.roomName ?? DUTY_ROLE_LABELS.reserve}. ${sitting.classes.join(', ')}.`}</p>
      {!data.nonTeachingAllowed && <p className={styles.small}>Only teachers are listed as free. Exam settings can allow non-teaching staff.</p>}
      {published && <Alert tone="info">This duty is published. The teacher is told of the change at once, and the person replaced is told it is cancelled.</Alert>}
      <CandidatePicker items={data.items} value={value} onChange={(v) => { setValue(v); setServerWarnings(null); setProblem(null); }} disabled={busy} currentStaffId={current} name="duty-person" />
      {needsConfirm && (
        <Alert tone="warning" title="Check this duty before you confirm">
          <ul className={styles.plainList}>
            {warnings.map((w) => (
              <li key={`${w.code}-${w.text}`}>{w.text}</li>
            ))}
          </ul>
        </Alert>
      )}
      <TextField label="Reason (optional)" value={reason} maxLength={DUTY_REASON_MAX + 20} onChange={(e) => setReason(e.target.value)} error={reasonBad ? `Use at most ${DUTY_REASON_MAX} characters.` : undefined} helper="Shown in the history." />
      {problem && <Alert tone="danger">{problem}</Alert>}
      {why && !problem && <p className={styles.small}>{why}</p>}
      <div className={styles.saveButtons}>
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button loading={busy} disabled={!!why || reasonBad} title={why ?? undefined} onClick={() => void send()}>
          {needsConfirm ? 'Assign anyway' : value === LEAVE_UNFILLED ? (target.kind === 'add' ? 'Add and leave unfilled' : 'Leave unfilled') : target.kind === 'add' ? 'Add' : 'Assign'}
        </Button>
      </div>
    </div>
  );
}
