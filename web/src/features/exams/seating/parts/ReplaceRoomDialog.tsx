import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { SeatingPlanDto, SeatingRoomChoicesDto } from '@/api/dto/examSeating';
import { useGetSeatingRoomChoicesQuery, useReplaceSeatingRoomMutation } from '@/api/endpoints/examSeating';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Modal, Select, useToast } from '@/components/ui';
import { confirmAsk, newKey, plural, type ConfirmAsk } from '../seatingUi';
import styles from '../seating.module.css';

interface Props {
  schoolId: string;
  examId: string;
  sittingKey: string;
  open: boolean;
  data: SeatingPlanDto;
  /** The room to replace, from the "Replace this room" button of a room card. */
  fromRoomId: string | null;
  onClose: () => void;
}

/** a15 "Replace a room": everyone of one room moves to another room (a room that closed, or is needed elsewhere). */
export function ReplaceRoomDialog({ schoolId, examId, sittingKey, open, data, fromRoomId, onClose }: Props) {
  const { data: choices, isLoading, error, refetch } = useGetSeatingRoomChoicesQuery({ schoolId, examId, sittingKey }, { skip: !open });
  return (
    <Modal open={open} onClose={onClose} title="Replace a room" size="md">
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={4}>
        {choices && data.plan && <ReplaceBody schoolId={schoolId} examId={examId} sittingKey={sittingKey} data={data} choices={choices} fromRoomId={fromRoomId} onClose={onClose} />}
      </QueryState>
    </Modal>
  );
}

function ReplaceBody({ schoolId, examId, sittingKey, data, choices, fromRoomId, onClose }: Omit<Props, 'open'> & { choices: SeatingRoomChoicesDto }) {
  const plan = data.plan!;
  const toast = useToast();
  const [replace, state] = useReplaceSeatingRoomMutation();
  const [from, setFrom] = useState(fromRoomId ?? '');
  const [to, setTo] = useState('');
  const [ask, setAsk] = useState<ConfirmAsk | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(newKey);
  const fromRoom = plan.rooms.find((r) => r.roomId === from);
  const toRoom = choices.rooms.find((r) => r.id === to);
  const why = !data.can.replaceRoom
    ? (data.readOnlyReason ?? 'You cannot change this plan.')
    : !from
      ? 'Choose the room to replace.'
      : !to
        ? 'Choose the new room.'
        : from === to
          ? 'Choose a different room.'
          : fromRoom && toRoom && toRoom.capacity < fromRoom.used
            ? `${toRoom.name} has ${plural(toRoom.capacity, 'seat')} and ${fromRoom.name} has ${plural(fromRoom.used, 'student')}.`
            : null;

  const send = async (confirm: boolean) => {
    setProblem(null);
    try {
      const res = await replace({ schoolId, examId, sittingKey, body: { fromRoomId: from, toRoomId: to, ...(confirm ? { confirm: true } : {}), clientRequestId: requestId } }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      setRequestId(newKey());
      const c = confirmAsk(e);
      if (c) {
        setAsk(c);
        return;
      }
      setAsk(null);
      setProblem(isApiError(e) ? e.data.message : errorMessage(e));
    }
  };

  return (
    <div className={styles.dialog}>
      {plan.status === 'final' && <Alert tone="info">This plan is final. The students of the room get a new hall ticket and the families are told.</Alert>}
      <Select
        label="Room to replace"
        value={from}
        placeholder="Choose the room"
        options={plan.rooms.map((r) => ({ value: r.roomId, label: `${r.name}, ${plural(r.used, 'student')}${r.status !== 'ok' ? ` (${r.statusText ?? 'not available'})` : ''}` }))}
        onChange={(e) => {
          setFrom(e.target.value);
          setAsk(null);
        }}
      />
      <Select
        label="New room"
        value={to}
        placeholder="Choose the new room"
        options={choices.rooms
          .filter((r) => r.id !== from)
          .map((r) => ({ value: r.id, label: `${r.name}, ${r.capacity} seats${r.inPlan ? ' (already in the plan)' : ''}${r.busy ? ` (${r.busy})` : ''}`, disabled: !!r.busy }))}
        onChange={(e) => {
          setTo(e.target.value);
          setAsk(null);
        }}
        helper="Seat numbers are kept where they are free in the new room."
      />
      {ask && <Alert tone="warning">{ask.text}</Alert>}
      {problem && <Alert tone="danger">{problem}</Alert>}
      {why && !problem && !ask && <p className={styles.small}>{why}</p>}
      <div className={styles.saveButtons}>
        <Button variant="secondary" onClick={onClose} disabled={state.isLoading}>
          Cancel
        </Button>
        <Button loading={state.isLoading} disabled={!!why} title={why ?? undefined} onClick={() => void send(!!ask)}>
          {ask ? 'Replace and tell the families' : 'Replace the room'}
        </Button>
      </div>
    </div>
  );
}
