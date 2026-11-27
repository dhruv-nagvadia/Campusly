import { ArrowRightLeft, Repeat } from 'lucide-react';
import type { PlanRoomDto, SeatDto, SeatingPlanBodyDto, SeatingScope } from '@/api/dto/examSeating';
import { Badge, Button, Card } from '@/components/ui';
import { DUTY_ROLE_LABELS } from '@/domain/examSeating';
import { DUTY_STATUS_TONE, plural } from '../seatingUi';
import { SeatGrid } from './SeatGrid';
import styles from '../seating.module.css';

interface Props {
  room: PlanRoomDto;
  plan: SeatingPlanBodyDto;
  scope: SeatingScope;
  canMove: boolean;
  canReplace: boolean;
  viewNames: boolean;
  tintOf: (classId: string) => number;
  seatsPerRow: number;
  onMove: (studentId: string | null, roomId: string | null, seatNo: number | null) => void;
  onReplace: (roomId: string) => void;
}

/** One room of the plan: name, type and floor, "34 of 40 seats", the classes with roll ranges, the invigilators, and the seats. */
export function PlanRoomCard({ room, plan, scope, canMove, canReplace, viewNames, tintOf, seatsPerRow, onMove, onReplace }: Props) {
  const closed = room.status !== 'ok';
  const showGrid = plan.seatMode === 'seat_number' && scope === 'all' && viewNames;
  const seatList = room.seats.filter((s) => !s.left);
  const replaceWhy = canReplace ? undefined : 'Only the exam cell can replace a room.';
  return (
    <Card
      className={styles.roomCard}
      aria-label={room.name}
      title={room.name}
      actions={
        <div className={styles.tags}>
          {closed && <Badge tone="danger">{room.statusText ?? 'Room not available'}</Badge>}
          <Badge tone="neutral">{`${room.used} of ${room.capacity} seats`}</Badge>
        </div>
      }
    >
      <div className={styles.stack}>
        <p className={styles.small}>{[room.typeText, room.floor].filter(Boolean).join(', ')}</p>
        {room.classes.length > 0 && (
          <ul className={styles.plainList} aria-label={`Classes in ${room.name}`}>
            {room.classes.map((c) => (
              <li key={c.classId} className={`${styles.classChip} ${styles[`tint${tintOf(c.classId) % 3}`] ?? ''}`}>
                <span className={styles.strong}>{`${c.label}: `}</span>
                <span>{c.rollRanges || plural(c.students, 'student')}</span>
              </li>
            ))}
          </ul>
        )}
        <p className={styles.small}>
          {room.invigilators.length === 0
            ? 'No invigilators yet.'
            : `Invigilators: ${room.invigilators
                .filter((d) => d.status !== 'replaced')
                .map((d) => `${d.staffName ?? 'Unfilled'}${d.role === 'reserve' ? ` (${DUTY_ROLE_LABELS.reserve})` : ''}`)
                .join(', ')}.`}
        </p>
        {room.invigilators.some((d) => d.status === 'unfilled') && <Badge tone={DUTY_STATUS_TONE.unfilled}>Unfilled duty</Badge>}
        {scope === 'own_division' && room.hiddenSeats > 0 && <p className={styles.small}>{`${plural(room.hiddenSeats, 'other seat')} in this room ${room.hiddenSeats === 1 ? 'is' : 'are'} not shown.`}</p>}

        {showGrid && (
          <div className={styles.gridOnly}>
            <SeatGrid room={room} tintOf={tintOf} seatsPerRow={seatsPerRow} interactive={canMove} onSeat={(s, n) => (s ? onMove(s.studentId, null, null) : onMove(null, room.roomId, n))} />
          </div>
        )}
        <ol className={showGrid ? `${styles.seatList} ${styles.listOnlyNarrow}` : styles.seatList} aria-label={`Seat list of ${room.name}`}>
          {seatList.length === 0 && <li className={styles.small}>No student in this room.</li>}
          {seatList.map((s) => (
            <SeatRow key={s.studentId} s={s} canMove={canMove} seatMode={plan.seatMode} onMove={() => onMove(s.studentId, null, null)} />
          ))}
        </ol>

        {canReplace || closed ? (
          <div>
            <Button size="sm" variant="secondary" iconLeft={<Repeat size={14} aria-hidden="true" />} disabled={!canReplace} title={replaceWhy} onClick={() => onReplace(room.roomId)} aria-label={`Replace ${room.name}`}>
              Replace this room
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

function SeatRow({ s, canMove, seatMode, onMove }: { s: SeatDto; canMove: boolean; seatMode: 'seat_number' | 'room_only'; onMove: () => void }) {
  return (
    <li className={`${styles.seatRow} ${s.own ? styles.seatOwn : ''}`}>
      {seatMode === 'seat_number' && <span className={styles.seatRowNo}>{s.seatNo ?? ''}</span>}
      <span className={styles.seatRowName}>
        <span className={styles.strong}>{s.name || 'Student'}</span>
        <span className={styles.small}>{`${s.divisionLabel}${s.roll !== null ? `, roll ${s.roll}` : ''}`}</span>
      </span>
      {canMove && (
        <Button size="sm" variant="ghost" iconLeft={<ArrowRightLeft size={14} aria-hidden="true" />} onClick={onMove} aria-label={`Move ${s.name || 'the student'}`}>
          Move
        </Button>
      )}
    </li>
  );
}
