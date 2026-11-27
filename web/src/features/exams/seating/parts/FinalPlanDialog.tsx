import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { SeatingPlanDto } from '@/api/dto/examSeating';
import { useFinalizeSeatingMutation } from '@/api/endpoints/examSeating';
import { Alert, Button, KeyValueList, Modal, useToast } from '@/components/ui';
import { newKey, plural } from '../seatingUi';
import styles from '../seating.module.css';

interface Props {
  schoolId: string;
  examId: string;
  sittingKey: string;
  open: boolean;
  data: SeatingPlanDto;
  onClose: () => void;
}

/** a15 "Make plan final": the counts, what happens to the hall tickets, and the refusals in words. */
export function FinalPlanDialog({ schoolId, examId, sittingKey, open, data, onClose }: Props) {
  return (
    <Modal open={open} onClose={onClose} title="Make plan final" size="sm">
      {data.plan && <FinalBody schoolId={schoolId} examId={examId} sittingKey={sittingKey} data={data} onClose={onClose} />}
    </Modal>
  );
}

function FinalBody({ schoolId, examId, sittingKey, data, onClose }: Omit<Props, 'open'>) {
  const plan = data.plan!;
  const toast = useToast();
  const [finalize, state] = useFinalizeSeatingMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(newKey);
  const closedRooms = plan.rooms.filter((r) => r.status !== 'ok');
  const why = !data.can.final ? (data.readOnlyReason ?? 'You cannot change this plan.') : data.finalReason;

  const send = async () => {
    setProblem(null);
    try {
      const res = await finalize({ schoolId, examId, sittingKey, body: { clientRequestId: requestId } }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      setRequestId(newKey());
      setProblem(isApiError(e) ? e.data.message : errorMessage(e));
    }
  };

  return (
    <div className={styles.dialog}>
      <KeyValueList
        items={[
          { label: 'Students seated', value: String(plan.seated) },
          { label: 'Rooms', value: String(plan.rooms.length) },
          { label: 'Students without a seat', value: String(plan.unseated.length) },
          { label: 'Hall tickets with a seat now', value: String(plan.ticketsWithSeat) },
        ]}
      />
      <p className={styles.muted}>The room and seat go on the hall tickets and the family Exams tab. A hall ticket that is already made gets a new version and the family is told once.</p>
      {closedRooms.length > 0 && <Alert tone="warning">{`${closedRooms.map((r) => r.name).join(', ')} ${closedRooms.length === 1 ? 'is' : 'are'} not available. Replace ${closedRooms.length === 1 ? 'it' : 'them'} first.`}</Alert>}
      {plan.unseated.length > 0 && <Alert tone="warning">{`${plural(plan.unseated.length, 'student')} ${plan.unseated.length === 1 ? 'has' : 'have'} no seat. Seat ${plan.unseated.length === 1 ? 'them' : 'each'} first.`}</Alert>}
      {problem && <Alert tone="danger">{problem}</Alert>}
      {why && !problem && <p className={styles.small}>{why}</p>}
      <div className={styles.saveButtons}>
        <Button variant="secondary" onClick={onClose} disabled={state.isLoading}>
          Cancel
        </Button>
        <Button loading={state.isLoading} disabled={!!why} title={why ?? undefined} onClick={() => void send()}>
          Make plan final
        </Button>
      </div>
    </div>
  );
}
