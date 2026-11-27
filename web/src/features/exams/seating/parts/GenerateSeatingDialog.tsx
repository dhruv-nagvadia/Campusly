import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { SeatingPlanDto, SeatingRoomChoicesDto, SeatingShortDetailsDto } from '@/api/dto/examSeating';
import { useGenerateSeatingMutation, useGetSeatingRoomChoicesQuery } from '@/api/endpoints/examSeating';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Modal, Select, useToast } from '@/components/ui';
import { SEATING_TEXTS } from '@/domain/examSeating';
import { MIX_MODES, MIX_MODE_LABELS, type MixMode } from '@/domain/exams';
import { newKey, plural, shortageOf } from '../seatingUi';
import { RoomChoiceList } from './RoomChoiceList';
import styles from '../seating.module.css';

interface Props {
  schoolId: string;
  examId: string;
  sittingKey: string;
  open: boolean;
  data: SeatingPlanDto;
  onClose: () => void;
}

/** a15 "Make plan" (and "Rooms"): the rooms in the order they fill, the mix rule, and the shortage answer. Nothing is saved when seats are short. */
export function GenerateSeatingDialog({ schoolId, examId, sittingKey, open, data, onClose }: Props) {
  const { data: choices, isLoading, error, refetch } = useGetSeatingRoomChoicesQuery({ schoolId, examId, sittingKey }, { skip: !open });
  const hasPlan = !!data.plan;
  return (
    <Modal open={open} onClose={onClose} title={hasPlan ? 'Make a new plan' : 'Make plan'} size="md">
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {choices && <GenerateBody key={sittingKey} schoolId={schoolId} examId={examId} sittingKey={sittingKey} data={data} choices={choices} onClose={onClose} />}
      </QueryState>
    </Modal>
  );
}

function GenerateBody({ schoolId, examId, sittingKey, data, choices, onClose }: Omit<Props, 'open'> & { choices: SeatingRoomChoicesDto }) {
  const toast = useToast();
  const [generate, state] = useGenerateSeatingMutation();
  const [chosen, setChosen] = useState<string[]>(() => choices.rooms.filter((r) => r.usedByDefault && !r.busy).map((r) => r.id));
  const [mixMode, setMixMode] = useState<MixMode>(choices.mixMode);
  const [short, setShort] = useState<SeatingShortDetailsDto | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(newKey);

  const seats = choices.rooms.filter((r) => chosen.includes(r.id)).reduce((n, r) => n + r.capacity, 0);
  const students = choices.students;
  const hasPlan = !!data.plan;
  const blockedWhy = !data.can.generate ? (data.readOnlyReason ?? 'You cannot change this plan.') : chosen.length === 0 ? 'Tick at least one room.' : null;

  const run = async (mix: MixMode, rooms: string[]) => {
    setProblem(null);
    setShort(null);
    setAdded(null);
    try {
      const res = await generate({ schoolId, examId, sittingKey, body: { roomIds: rooms, mixMode: mix, ...(hasPlan ? { confirm: true } : {}), clientRequestId: requestId } }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      setRequestId(newKey());
      const s = shortageOf(e);
      if (s) setShort(s);
      else setProblem(isApiError(e) ? e.data.message : errorMessage(e));
    }
  };

  /** "Add rooms": tick the free rooms that are not ticked yet, in the order of the list, until the seats are enough. */
  const addRooms = () => {
    const next = [...chosen];
    let have = seats;
    for (const r of choices.rooms) {
      if (have >= students) break;
      if (next.includes(r.id) || r.busy) continue;
      next.push(r.id);
      have += r.capacity;
    }
    const n = next.length - chosen.length;
    setChosen(next);
    setShort(null);
    setAdded(have >= students ? `${plural(n, 'room')} added. Press Make plan to try again.` : `${plural(n, 'room')} added, and the seats are still too few. Allow three classes in a room, or free a room.`);
  };

  const allowThree = () => {
    setMixMode('three_classes');
    void run('three_classes', chosen);
  };

  return (
    <div className={styles.dialog}>
      {hasPlan && <Alert tone="warning">{SEATING_TEXTS.regenerateConfirm}</Alert>}
      {data.plan?.status === 'final' && <Alert tone="info">The hall tickets keep their seats until the new plan is final.</Alert>}
      <p className={styles.small}>Tick the rooms to use. They fill in this order. A classroom is ticked for you; a lab or the hall is not.</p>
      <RoomChoiceList
        rooms={choices.rooms}
        chosen={chosen}
        onChange={(c) => {
          setChosen(c);
          setShort(null);
          setAdded(null);
        }}
        disabled={state.isLoading}
      />
      <Select label="Mix rule" value={mixMode} options={MIX_MODES.map((m) => ({ value: m, label: MIX_MODE_LABELS[m] }))} onChange={(e) => setMixMode(e.target.value as MixMode)} disabled={state.isLoading} helper="The default comes from Exam settings." />
      <p className={styles.strong} aria-live="polite">{`${plural(students, 'student')}, ${plural(seats, 'seat')} chosen`}</p>
      {seats < students && chosen.length > 0 && !short && <p className={styles.danger}>{SEATING_TEXTS.shortBy(students - seats)}</p>}
      {short && (
        <Alert tone="danger" title={SEATING_TEXTS.shortBy(short.short)}>
          <p>{SEATING_TEXTS.shortOffer}</p>
          <div className={styles.buttons}>
            <Button size="sm" variant="secondary" disabled={short.spareRooms === 0} title={short.spareRooms === 0 ? 'No other free room is left.' : undefined} onClick={addRooms}>
              Add rooms
            </Button>
            <Button size="sm" variant="secondary" disabled={!short.offerThree} title={short.offerThree ? undefined : 'Three classes in a room is already allowed, or only one class sits.'} onClick={allowThree}>
              Allow three classes in a room
            </Button>
          </div>
        </Alert>
      )}
      {added && <Alert tone="info">{added}</Alert>}
      {problem && <Alert tone="danger">{problem}</Alert>}
      {blockedWhy && !problem && <p className={styles.small}>{blockedWhy}</p>}
      <div className={styles.saveButtons}>
        <Button variant="secondary" onClick={onClose} disabled={state.isLoading}>
          Cancel
        </Button>
        <Button loading={state.isLoading} disabled={!!blockedWhy} title={blockedWhy ?? undefined} onClick={() => void run(mixMode, chosen)}>
          {hasPlan ? 'Make a new plan' : 'Make plan'}
        </Button>
      </div>
    </div>
  );
}
