import { Plus } from 'lucide-react';
import type { DutyDto, DutyRoomDto, DutyRosterDto, DutySittingDto } from '@/api/dto/examSeating';
import { Badge, Button, Card } from '@/components/ui';
import { SEATING_TEXTS, SITTING_PLAN_STATE_LABELS } from '@/domain/examSeating';
import { dayText } from '../../sheet/sheetUi';
import { PLAN_STATE_TONE, plural } from '../seatingUi';
import { DutyRow } from './DutyRow';
import styles from '../duties.module.css';

interface Props {
  sitting: DutySittingDto;
  roster: DutyRosterDto;
  onAssign: (duty: DutyDto) => void;
  onRemove: (duty: DutyDto) => void;
  onAdd: (sitting: DutySittingDto, room: DutyRoomDto | null) => void;
}

/** One sitting: its rooms with their invigilators, the reserves, and Add buttons. */
export function DutySittingCard({ sitting, roster, onAssign, onRemove, onAdd }: Props) {
  const { limits } = roster;
  // A reader gets no buttons; a person who can change duties but is blocked (closed year, sitting over) sees them disabled with the reason.
  const can = { assign: roster.readOnlyReason !== SEATING_TEXTS.roleRead };
  const lockedWhy = sitting.over ? SEATING_TEXTS.dutyOver : roster.can.assign ? null : (roster.readOnlyReason ?? 'You cannot change duties.');
  const s = sitting.summary;
  const reserveWhy = lockedWhy ?? (sitting.reserves.length >= limits.reservesMax ? `A sitting has at most ${limits.reservesMax} reserves.` : null);
  return (
    <Card
      aria-label={`${dayText(sitting.date)}, ${sitting.timeText}`}
      title={`${dayText(sitting.date)}, ${sitting.timeText}`}
      actions={
        <div className={styles.tags}>
          {sitting.over && <Badge tone="neutral">Over</Badge>}
          <Badge tone={PLAN_STATE_TONE[sitting.planState]}>{`Seating: ${SITTING_PLAN_STATE_LABELS[sitting.planState]}`}</Badge>
          <Badge tone={s.unfilled > 0 ? 'danger' : 'success'}>{s.unfilled > 0 ? `${s.unfilled} unfilled` : `${s.assigned} of ${s.needed} assigned`}</Badge>
        </div>
      }
    >
      <div className={styles.stack}>
        <p className={styles.small}>{sitting.classes.join(', ')}</p>
        <p className={styles.small}>{sitting.source === 'plan' ? 'Rooms come from the seating plan.' : 'No seating plan yet: rooms are the own classrooms of the divisions.'}</p>
        {sitting.rooms.length === 0 && <p className={styles.muted}>{SEATING_TEXTS.noDutyRoom}. Make the seating plan, or press Make duties after the divisions have a room.</p>}
        <ul className={styles.rooms} aria-label={`Rooms of ${dayText(sitting.date)}, ${sitting.timeText}`}>
          {sitting.rooms.map((r) => {
            const invigilators = r.duties.filter((d) => d.role === 'invigilator' && d.status !== 'replaced');
            const droppedRoom = r.duties.some((d) => d.conflicts.some((c) => c.code === 'room_dropped'));
            const addWhy = lockedWhy ?? (invigilators.length >= limits.invigilatorsMax ? `A room has at most ${limits.invigilatorsMax} invigilators.` : null);
            return (
              <li key={r.roomId} className={styles.room}>
                <div className={styles.roomHead}>
                  <div className={styles.stack}>
                    <h3 className={styles.roomName}>{r.roomName}</h3>
                    <p className={styles.small}>{`${r.classesText}. ${plural(r.students, 'student')}.`}</p>
                  </div>
                  {r.status !== 'ok' && <Badge tone="danger">{SEATING_TEXTS.roomClosed}</Badge>}
                </div>
                {r.duties.length === 0 ? (
                  <p className={styles.small}>No invigilator yet.</p>
                ) : (
                  <ul className={styles.dutyList} aria-label={`Invigilators of ${r.roomName}`}>
                    {r.duties
                      .filter((d) => d.status !== 'replaced')
                      .map((d) => (
                        <DutyRow
                          key={d.id}
                          duty={d}
                          canAssign={can.assign}
                          lockedWhy={lockedWhy}
                          removeWhy={d.role === 'invigilator' && invigilators.length <= 1 && !droppedRoom ? 'A room keeps at least one invigilator.' : null}
                          onAssign={onAssign}
                          onRemove={onRemove}
                        />
                      ))}
                  </ul>
                )}
                {can.assign && (
                  <div>
                    <Button size="sm" variant="secondary" iconLeft={<Plus size={14} aria-hidden="true" />} disabled={!!addWhy} title={addWhy ?? undefined} onClick={() => onAdd(sitting, r)} aria-label={`Add an invigilator to ${r.roomName}`}>
                      Add invigilator
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <div className={styles.room}>
          <h3 className={styles.roomName}>Reserves</h3>
          {sitting.reserves.length === 0 ? (
            <p className={styles.small}>No reserve for this sitting.</p>
          ) : (
            <ul className={styles.dutyList} aria-label="Reserves">
              {sitting.reserves.map((d) => (
                <DutyRow key={d.id} duty={d} canAssign={can.assign} lockedWhy={lockedWhy} removeWhy={null} onAssign={onAssign} onRemove={onRemove} />
              ))}
            </ul>
          )}
          {can.assign && (
            <div>
              <Button size="sm" variant="secondary" iconLeft={<Plus size={14} aria-hidden="true" />} disabled={!!reserveWhy} title={reserveWhy ?? undefined} onClick={() => onAdd(sitting, null)}>
                Add reserve
              </Button>
            </div>
          )}
        </div>
        <p className={styles.small}>{`${s.assigned} assigned, ${s.unfilled} unfilled, ${s.unpublished} not published.`}</p>
      </div>
    </Card>
  );
}
