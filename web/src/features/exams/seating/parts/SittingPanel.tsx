import { ArrowLeft, ArrowRightLeft, Check, Grid3x3, Repeat } from 'lucide-react';
import { useMemo } from 'react';
import type { SeatDto, SeatingBoardDto, SeatingPlanDto, SittingDto } from '@/api/dto/examSeating';
import { useGetSeatingPlanQuery } from '@/api/endpoints/examSeating';
import { Alert, Badge, Button, Card, EmptyState } from '@/components/ui';
import { SEATING_TEXTS, SITTING_PLAN_STATE_LABELS } from '@/domain/examSeating';
import { dayText, stampText } from '../../sheet/sheetUi';
import { PLAN_STATE_TONE, PLAN_STATUS_TONE, plural } from '../seatingUi';
import { FinalPlanDialog } from './FinalPlanDialog';
import { GenerateSeatingDialog } from './GenerateSeatingDialog';
import { MoveSeatDialog } from './MoveSeatDialog';
import { PlanRoomCard } from './PlanRoomCard';
import { ReplaceRoomDialog } from './ReplaceRoomDialog';
import { SeatingQueryState } from './SeatingQueryState';
import { sittingClassesText } from './SittingList';
import styles from '../seating.module.css';

interface Props {
  schoolId: string;
  examId: string;
  board: SeatingBoardDto;
  sitting: SittingDto;
  params: URLSearchParams;
  setParam: (changes: Record<string, string | null>, replace?: boolean) => void;
  /** Below 1024 the panel is hidden until a sitting is opened. */
  hideNarrow: boolean;
  onBack: () => void;
}

/** The plan of the open sitting: banners, the four counts, the actions, a card per room, the students without a seat and the log. */
export function SittingPanel({ schoolId, examId, board, sitting, params, setParam, hideNarrow, onBack }: Props) {
  const { data, isLoading, error, refetch } = useGetSeatingPlanQuery({ schoolId, examId, sittingKey: sitting.key });
  return (
    <section className={hideNarrow ? `${styles.panel} ${styles.hideNarrow}` : styles.panel} aria-label={`Seating plan of ${dayText(sitting.date)}, ${sitting.timeText}`}>
      <div className={styles.backRow}>
        <Button variant="secondary" size="sm" iconLeft={<ArrowLeft size={16} aria-hidden="true" />} onClick={onBack}>
          All sittings
        </Button>
      </div>
      <SeatingQueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && <PlanView schoolId={schoolId} examId={examId} board={board} sitting={sitting} data={data} params={params} setParam={setParam} />}
      </SeatingQueryState>
    </section>
  );
}

function Tile({ value, label }: { value: number; label: string }) {
  return (
    <li className={styles.tile}>
      <span className={styles.tileValue}>{value}</span>
      <span className={styles.small}>{label}</span>
    </li>
  );
}

function PlanView({ schoolId, examId, board, sitting, data, params, setParam }: { schoolId: string; examId: string; board: SeatingBoardDto; sitting: SittingDto; data: SeatingPlanDto; params: URLSearchParams; setParam: Props['setParam'] }) {
  const plan = data.plan;
  const dialog = params.get('dialog');
  const moveStudent = params.get('student');
  const moveRoom = params.get('room');
  const moveSeat = params.get('seat');
  const sittingKey = sitting.key;
  const tints = useMemo(() => {
    const ids = [...new Set((plan?.rooms ?? []).flatMap((r) => r.classes.map((c) => c.classId)))].sort();
    return new Map(ids.map((id, i) => [id, i]));
  }, [plan]);
  const tintOf = (classId: string) => tints.get(classId) ?? 0;
  const close = () => setParam({ dialog: null, student: null, room: null, seat: null });

  const noPlanWhy = SEATING_TEXTS.noPlan;
  const needsPlanWhy = data.can.move ? null : (data.readOnlyReason ?? noPlanWhy);
  const makeWhy = data.can.generate ? null : (data.readOnlyReason ?? 'You cannot make plans.');
  const moveWhy = !plan ? noPlanWhy : needsPlanWhy;
  const replaceWhy = !plan ? noPlanWhy : data.can.replaceRoom ? null : (data.readOnlyReason ?? 'You cannot change this plan.');
  const finalWhy = !plan ? noPlanWhy : plan.status === 'final' ? 'This plan is already final.' : !data.can.final ? (data.readOnlyReason ?? 'You cannot change this plan.') : data.finalReason;
  // A reader (Coordinator, Section Head, the office, a class teacher) gets no action row; a person who can change plans but is blocked (closed year, sitting over) sees the buttons disabled with the reason.
  const showActions = data.scope === 'all' && data.readOnlyReason !== SEATING_TEXTS.roleRead && (board.can.generate || board.can.move || board.can.final || !!data.readOnlyReason);
  const stale = sitting.plan.state === 'stale' ? (plan?.stale ?? []) : [];
  const unseated: SeatDto[] = plan?.unseated ?? [];
  const openMove = (studentId: string | null, roomId: string | null, seatNo: number | null) => {
    if (!data.can.move) return;
    setParam({ dialog: 'move', student: studentId, room: roomId, seat: seatNo !== null ? String(seatNo) : null });
  };

  return (
    <div className={styles.stack}>
      <div className={styles.panelHead}>
        <div className={styles.stack}>
          <h2 className={styles.panelTitle}>{`${dayText(sitting.date)}, ${sitting.timeText}`}</h2>
          <p className={styles.small}>{sittingClassesText(sitting)}</p>
        </div>
        <div className={styles.tags}>
          <Badge tone={PLAN_STATE_TONE[sitting.plan.state]}>{SITTING_PLAN_STATE_LABELS[sitting.plan.state]}</Badge>
          {plan && <Badge tone={PLAN_STATUS_TONE[plan.status]}>{`Plan version ${plan.version}`}</Badge>}
        </div>
      </div>

      {data.scope === 'own_division' && <Alert tone="info">{`${SEATING_TEXTS.classTeacherOwn}${board.ownDivisions.length > 0 ? ` (${board.ownDivisions.join(', ')})` : ''}`}</Alert>}
      {sitting.over && <Alert tone="info">{SEATING_TEXTS.sittingOver}</Alert>}
      {data.readOnlyReason && !sitting.over && <Alert tone="info">{data.readOnlyReason}</Alert>}
      {data.note && <Alert tone={plan?.status === 'final' ? 'success' : 'warning'}>{data.note}</Alert>}
      {stale.length > 0 && (
        <Alert tone="danger" title="This plan needs a new one">
          <ul className={styles.plainList}>
            {stale.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </Alert>
      )}
      {data.warnings.map((w) => (
        <Alert key={`${w.code}-${w.ref ?? w.message}`} tone="warning">
          {w.message}
        </Alert>
      ))}

      <ul className={styles.tiles} aria-label="Seating counts">
        <Tile value={sitting.students} label="Students" />
        <Tile value={plan?.seated ?? 0} label="Seated" />
        <Tile value={plan?.rooms.length ?? 0} label="Rooms" />
        <Tile value={plan?.unseated.length ?? sitting.plan.unseated} label="Without a seat" />
      </ul>

      {showActions && (
        <div className={styles.buttons}>
          <Button iconLeft={<Grid3x3 size={16} aria-hidden="true" />} disabled={!data.can.generate} title={makeWhy ?? undefined} onClick={() => setParam({ dialog: 'generate' })}>
            {plan ? 'Make a new plan' : 'Make plan'}
          </Button>
          <Button variant="secondary" iconLeft={<ArrowRightLeft size={16} aria-hidden="true" />} disabled={!plan || !data.can.move} title={moveWhy ?? undefined} onClick={() => openMove(null, null, null)}>
            Move a student
          </Button>
          <Button variant="secondary" iconLeft={<Repeat size={16} aria-hidden="true" />} disabled={!plan || !data.can.replaceRoom} title={replaceWhy ?? undefined} onClick={() => setParam({ dialog: 'replace', room: null })}>
            Replace a room
          </Button>
          <Button iconLeft={<Check size={16} aria-hidden="true" />} disabled={!plan || !!finalWhy} title={finalWhy ?? undefined} onClick={() => setParam({ dialog: 'final' })}>
            Make plan final
          </Button>
        </div>
      )}
      {showActions && (makeWhy || (plan && finalWhy)) && <p className={styles.small}>{[makeWhy, plan ? finalWhy : null].filter(Boolean).join(' ')}</p>}

      {!plan ? (
        <EmptyState icon={Grid3x3} title={SEATING_TEXTS.noPlan}>
          {data.can.generate ? 'Press Make plan to put the students in rooms.' : (data.readOnlyReason ?? 'The exam cell makes the plan.')}
        </EmptyState>
      ) : (
        <>
          <ul className={styles.rooms} aria-label="Rooms of the plan">
            {plan.rooms.map((r) => (
              <li key={r.roomId}>
                <PlanRoomCard
                  room={r}
                  plan={plan}
                  scope={data.scope}
                  canMove={data.can.move}
                  canReplace={data.can.replaceRoom}
                  viewNames={data.can.viewNames}
                  tintOf={tintOf}
                  seatsPerRow={data.settings.seatsPerRow}
                  onMove={openMove}
                  onReplace={(roomId) => setParam({ dialog: 'replace', room: roomId })}
                />
              </li>
            ))}
          </ul>

          {unseated.length > 0 && (
            <Card title="Without a seat" aria-label="Students without a seat">
              <p className={styles.small}>These students joined after the plan was made. Seat each one, or make a new plan.</p>
              <ul className={styles.seatList}>
                {unseated.map((s) => (
                  <li key={s.studentId} className={styles.seatRow}>
                    <span className={styles.seatRowName}>
                      <span className={styles.strong}>{s.name || 'Student'}</span>
                      <span className={styles.small}>{`${s.divisionLabel}${s.roll !== null ? `, roll ${s.roll}` : ''}`}</span>
                    </span>
                    <Button size="sm" variant="secondary" disabled={!data.can.move} title={data.can.move ? undefined : (data.readOnlyReason ?? 'You cannot change this plan.')} onClick={() => openMove(s.studentId, null, null)} aria-label={`Seat ${s.name || 'the student'}`}>
                      Seat
                    </Button>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card title="Log" aria-label="Plan log">
            {plan.log.length === 0 ? (
              <p className={styles.muted}>Nothing has happened to this plan yet.</p>
            ) : (
              <ul className={styles.log}>
                {plan.log.map((l) => (
                  <li key={l.id} className={styles.logLine}>
                    <p className={styles.strong}>{l.text}</p>
                    <p className={styles.small}>{`${l.by}, ${stampText(l.at)}`}</p>
                  </li>
                ))}
              </ul>
            )}
            <p className={styles.small}>{`Made by ${plan.madeBy}, ${stampText(plan.madeAt)}. ${plural(plan.rooms.length, 'room')}, ${plural(plan.seated, 'student')} seated.`}</p>
          </Card>
        </>
      )}

      <GenerateSeatingDialog schoolId={schoolId} examId={examId} sittingKey={sittingKey} open={dialog === 'generate' || dialog === 'rooms'} data={data} onClose={close} />
      <MoveSeatDialog schoolId={schoolId} examId={examId} sittingKey={sittingKey} open={dialog === 'move'} data={data} preset={{ studentId: moveStudent, roomId: moveRoom, seatNo: moveSeat && /^\d+$/.test(moveSeat) ? Number(moveSeat) : null }} onClose={close} />
      <ReplaceRoomDialog schoolId={schoolId} examId={examId} sittingKey={sittingKey} open={dialog === 'replace'} data={data} fromRoomId={moveRoom} onClose={close} />
      <FinalPlanDialog schoolId={schoolId} examId={examId} sittingKey={sittingKey} open={dialog === 'final'} data={data} onClose={close} />
    </div>
  );
}
