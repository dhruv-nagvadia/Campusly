import { useMemo, useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { SeatDto, SeatMoveDto, SeatingPlanDto, SeatingRoomChoicesDto } from '@/api/dto/examSeating';
import { useGetSeatingRoomChoicesQuery, useMoveSeatsMutation } from '@/api/endpoints/examSeating';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Checkbox, Modal, Select, TextField, useToast } from '@/components/ui';
import { confirmAsk, newKey, type ConfirmAsk } from '../seatingUi';
import styles from '../seating.module.css';

interface Props {
  schoolId: string;
  examId: string;
  sittingKey: string;
  open: boolean;
  data: SeatingPlanDto;
  /** Set by tapping a seat or a student's Move button. */
  preset: { studentId: string | null; roomId: string | null; seatNo: number | null };
  onClose: () => void;
}

/** a15 "Move a student": the student, the room and the seat (blank: the first free seat). Two students swap in one step. */
export function MoveSeatDialog({ schoolId, examId, sittingKey, open, data, preset, onClose }: Props) {
  const { data: choices, isLoading, error, refetch } = useGetSeatingRoomChoicesQuery({ schoolId, examId, sittingKey }, { skip: !open });
  return (
    <Modal open={open} onClose={onClose} title="Move a student" size="md">
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={5}>
        {choices && data.plan && <MoveBody schoolId={schoolId} examId={examId} sittingKey={sittingKey} data={data} choices={choices} preset={preset} onClose={onClose} />}
      </QueryState>
    </Modal>
  );
}

interface Placed {
  seat: SeatDto;
  roomId: string | null;
  roomName: string | null;
}

function MoveBody({ schoolId, examId, sittingKey, data, choices, preset, onClose }: Omit<Props, 'open'> & { choices: SeatingRoomChoicesDto }) {
  const plan = data.plan!;
  const toast = useToast();
  const [move, state] = useMoveSeatsMutation();
  const everyone = useMemo<Placed[]>(
    () => [
      ...plan.rooms.flatMap((r) => r.seats.filter((s) => !s.left).map((seat) => ({ seat, roomId: r.roomId, roomName: r.name }))),
      ...plan.unseated.map((seat) => ({ seat, roomId: null, roomName: null })),
    ],
    [plan],
  );
  const [find, setFind] = useState('');
  const [studentId, setStudentId] = useState(preset.studentId ?? '');
  const [roomId, setRoomId] = useState(preset.roomId ?? '');
  const [seatText, setSeatText] = useState(preset.seatNo !== null ? String(preset.seatNo) : '');
  const [swap, setSwap] = useState(true);
  const [ask, setAsk] = useState<ConfirmAsk | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(newKey);

  const who = everyone.find((p) => p.seat.studentId === studentId);
  const shown = everyone.filter((p) => !find.trim() || p.seat.name.toLowerCase().includes(find.trim().toLowerCase()) || p.seat.admissionNo.toLowerCase().includes(find.trim().toLowerCase()) || p.seat.studentId === studentId);
  const room = choices.rooms.find((r) => r.id === roomId);
  const roomPlan = plan.rooms.find((r) => r.roomId === roomId);
  const useSeat = plan.seatMode === 'seat_number';
  const seatNo = seatText.trim() === '' ? null : Number(seatText.trim());
  const seatBad = useSeat && seatText.trim() !== '' && (!/^\d+$/.test(seatText.trim()) || seatNo === null || seatNo < 1 || (room ? seatNo > room.capacity : false));
  const occupant = useSeat && seatNo !== null && !seatBad ? roomPlan?.seats.find((s) => s.seatNo === seatNo && !s.left && s.studentId !== studentId) : undefined;
  const canSwap = !!occupant && !!who && who.roomId !== null && who.seat.seatNo !== null;

  const why = !data.can.move
    ? (data.readOnlyReason ?? 'You cannot change this plan.')
    : !studentId
      ? 'Choose the student.'
      : !roomId
        ? 'Choose the room.'
        : seatBad
          ? `Type a seat number from 1 to ${room?.capacity ?? 'the capacity'}, or leave it blank.`
          : occupant && !canSwap
            ? `${occupant.name} sits there. Choose another seat.`
            : occupant && !swap
              ? `${occupant.name} sits there. Tick swap, or choose another seat.`
              : null;

  const send = async (confirm: boolean) => {
    setProblem(null);
    const moves: SeatMoveDto[] = [{ studentId, roomId, seatNo: useSeat ? seatNo : null }];
    if (occupant && canSwap && swap && who && who.roomId && who.seat.seatNo !== null) moves.push({ studentId: occupant.studentId, roomId: who.roomId, seatNo: who.seat.seatNo });
    try {
      const res = await move({ schoolId, examId, sittingKey, body: { moves, ...(confirm ? { confirm: true } : {}), clientRequestId: requestId } }).unwrap();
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
      setProblem(isApiError(e) ? `${e.data.message}${typeof e.data.details?.byName === 'string' ? ` (${e.data.details.byName})` : ''}` : errorMessage(e));
    }
  };

  return (
    <div className={styles.dialog}>
      {plan.status === 'final' && <Alert tone="info">This plan is final. A moved student gets a new hall ticket and the family is told.</Alert>}
      {everyone.length > 12 && <TextField label="Find a student" type="search" value={find} autoComplete="off" onChange={(e) => setFind(e.target.value)} helper="Type a name or an admission number." />}
      <Select
        label="Student"
        value={studentId}
        placeholder="Choose the student"
        options={shown.map((p) => ({ value: p.seat.studentId, label: `${p.seat.name || 'Student'} (${p.seat.divisionLabel}${p.seat.roll !== null ? `, roll ${p.seat.roll}` : ''}), ${p.roomName ? `${p.roomName}${p.seat.seatNo !== null ? `, seat ${p.seat.seatNo}` : ''}` : 'no seat'}` }))}
        onChange={(e) => {
          setStudentId(e.target.value);
          setAsk(null);
        }}
      />
      <Select
        label="Room"
        value={roomId}
        placeholder="Choose the room"
        options={choices.rooms.map((r) => ({
          value: r.id,
          label: `${r.name}, ${r.capacity} seats${r.inPlan ? '' : ' (not in the plan yet)'}${r.busy ? ` (${r.busy})` : ''}`,
          disabled: !!r.busy,
        }))}
        onChange={(e) => {
          setRoomId(e.target.value);
          setAsk(null);
        }}
      />
      {useSeat && (
        <TextField
          label="Seat number"
          inputMode="numeric"
          value={seatText}
          onChange={(e) => {
            setSeatText(e.target.value.replace(/[^\d]/g, ''));
            setAsk(null);
          }}
          helper="Leave blank for the first free seat."
          error={seatBad ? `Type a seat number from 1 to ${room?.capacity ?? 'the capacity'}.` : undefined}
        />
      )}
      {occupant && canSwap && who && <Checkbox label={`Swap: ${occupant.name} goes to seat ${who.seat.seatNo} of ${who.roomName}`} checked={swap} onChange={(e) => setSwap(e.target.checked)} />}
      {ask && <Alert tone="warning">{ask.text}</Alert>}
      {problem && <Alert tone="danger">{problem}</Alert>}
      {why && !problem && !ask && <p className={styles.small}>{why}</p>}
      <div className={styles.saveButtons}>
        <Button variant="secondary" onClick={onClose} disabled={state.isLoading}>
          Cancel
        </Button>
        <Button loading={state.isLoading} disabled={!!why} title={why ?? undefined} onClick={() => void send(!!ask)}>
          {ask ? (ask.code === 'MIX_LIMIT' ? 'Move anyway' : 'Move and tell the families') : occupant && swap && canSwap ? 'Swap the two students' : 'Move the student'}
        </Button>
      </div>
    </div>
  );
}
