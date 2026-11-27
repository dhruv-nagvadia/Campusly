import type {
  SeatMoveDto,
  SeatingFinalInputDto,
  SeatingGenerateInputDto,
  SeatingMoveInputDto,
  SeatingReplaceRoomInputDto,
  SeatingResultDto,
  SeatingShortDetailsDto,
} from '@/api/dto/examSeating';
import type { ExamProblemDto } from '@/api/dto/exams';
import { MIX_MODES, type MixMode } from '@/domain/exams';
import {
  buildPlan,
  mixLimitOf,
  orderStudents,
  ROOMS_PER_PLAN_MAX,
  SEAT_MOVES_MAX,
  SEATING_TEXTS,
  seatTextOf,
} from '@/domain/examSeating';
import { id } from '@/lib/ids';
import type { ExamRecord, ExamSeatingPlanRecord, MockDb, RoomRecord } from './db';
import { settingsOf, type ExamX } from './examCore';
import {
  addLog,
  applySeatTexts,
  audit,
  busyOf,
  currentTicketOf,
  defaultRooms,
  homeDivisionsOf,
  invalidField,
  livePlan,
  markRequest,
  mixBroken,
  needWrite,
  peopleOf,
  planFacts,
  roomOf,
  roomStatusOf,
  seatFail,
  seenRequest,
  sittingOrThrow,
  sittingWarnings,
  usableRoom,
  divisionLabel,
  type Sitting,
  type SittingPeople,
} from './examSeatingCore';
import { openExam } from './examSeatingReconcile';

/**
 * Writes on seating plans (Flow 15a-3, SE4 to SE10, SE14): make a plan, move or swap students, replace a room, make the plan Final. Every write carries a
 * `clientRequestId` that is kept on the plan, so a repeat does nothing and answers `duplicate: true`.
 */

const rec = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {});
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/* ---------- gates and answers ---------- */

interface Open {
  e: ExamRecord;
  s: Sitting;
  ppl: SittingPeople;
}

function openSitting(x: ExamX, examId: string | undefined, key: string | undefined): Open {
  const e = openExam(x, examId);
  const s = sittingOrThrow(e, x.now, key);
  needWrite(x, e, s);
  return { e, s, ppl: peopleOf(x.db, e, s) };
}

function resultOf(db: MockDb, o: Open, plan: ExamSeatingPlanRecord, message: string, extra: { tickets?: number; families?: number; warnings?: ExamProblemDto[]; duplicate?: boolean } = {}): SeatingResultDto {
  const f = planFacts(db, o.e, o.s, plan, o.ppl);
  return {
    message,
    status: plan.status,
    version: plan.version,
    rooms: plan.rooms.length,
    seated: f.seated,
    unseated: f.unseated.length,
    ticketsUpdated: extra.tickets ?? 0,
    families: extra.families ?? 0,
    warnings: extra.warnings ?? [],
    duplicate: extra.duplicate ?? false,
  };
}

const duplicateResult = (db: MockDb, o: Open, plan: ExamSeatingPlanRecord): SeatingResultDto => resultOf(db, o, plan, 'Saved.', { duplicate: true });

function requireRoom(x: ExamX, e: ExamRecord, s: Sitting, roomId: string): RoomRecord {
  const r = roomOf(x.db, x.school.id, roomId);
  if (!r) throw seatFail('ROOM_NOT_FOUND', undefined, { roomId });
  if (!usableRoom(r)) throw seatFail('ROOM_CLOSED', `${r.name} is not available.`, { roomId });
  const busy = busyOf(x.db, x.school.id, r.id, s.date, s.start, s.end, { examId: e.id, key: s.key });
  if (busy) throw seatFail('ROOM_BUSY', `${r.name} is used by ${busy} at the same time.`, { roomId, byName: busy });
  return r;
}

/* ---------- generate (SE4 to SE7, SE10) ---------- */

export function generateSeating(x: ExamX, examId: string | undefined, key: string | undefined, input: SeatingGenerateInputDto): SeatingResultDto {
  const { db } = x;
  const o = openSitting(x, examId, key);
  const { e, s, ppl } = o;
  const body = rec(input);
  const settings = settingsOf(db, x.school.id);
  const old = livePlan(db, e.id, s.key);
  if (old && seenRequest(old, body.clientRequestId)) return duplicateResult(db, o, old);
  let roomIds: string[] | undefined;
  if (body.roomIds !== undefined) {
    if (!Array.isArray(body.roomIds) || body.roomIds.some((r) => typeof r !== 'string' || !r) || new Set(body.roomIds).size !== body.roomIds.length || body.roomIds.length < 1 || body.roomIds.length > ROOMS_PER_PLAN_MAX) {
      throw invalidField('roomIds', `Choose 1 to ${ROOMS_PER_PLAN_MAX} different rooms.`);
    }
    roomIds = body.roomIds as string[];
  }
  let mix: MixMode = settings.mixMode;
  if (body.mixMode !== undefined) {
    if (typeof body.mixMode !== 'string' || !(MIX_MODES as readonly string[]).includes(body.mixMode)) throw invalidField('mixMode', 'Choose a rule for mixing classes.');
    mix = body.mixMode as MixMode;
  }
  if (ppl.people.length === 0) throw seatFail('NO_STUDENTS');
  if (old && body.confirm !== true) throw seatFail('CONFIRM_REQUIRED', SEATING_TEXTS.regenerateConfirm, { text: SEATING_TEXTS.regenerateConfirm });
  const chosen: RoomRecord[] = roomIds ? roomIds.map((rid) => requireRoom(x, e, s, rid)) : defaultRooms(db, e, s);
  const built = buildPlan({
    students: ppl.people,
    rooms: chosen.map((r) => ({ id: r.id, capacity: r.capacity, homeOf: homeDivisionsOf(db, e, r.id) })),
    mixMode: mix,
    seatMode: settings.seatMode,
  });
  if (built.unplaced.length > 0) {
    const chosenIds = new Set(chosen.map((r) => r.id));
    const spare = defaultRooms(db, e, s).filter((r) => !chosenIds.has(r.id));
    const seats = chosen.reduce((n, r) => n + r.capacity, 0);
    const details: SeatingShortDetailsDto = {
      short: built.unplaced.length,
      seats,
      students: ppl.people.length,
      mixMode: mix,
      offerThree: mix !== 'three_classes' && s.classIds.length > 1,
      spareRooms: spare.length,
      spareSeats: spare.reduce((n, r) => n + r.capacity, 0),
    };
    throw seatFail('NOT_ENOUGH_SEATS', `${SEATING_TEXTS.shortBy(built.unplaced.length)} ${SEATING_TEXTS.shortOffer}`, details as unknown as Record<string, unknown>);
  }
  const roomMap = new Map(chosen.map((r) => [r.id, r]));
  const rooms = built.rooms.map((br) => {
    const r = roomMap.get(br.roomId) as RoomRecord;
    return { roomId: r.id, name: r.name, capacity: r.capacity, seats: br.seats };
  });
  const warnings: ExamProblemDto[] = sittingWarnings(db, e, s, ppl);
  for (const ov of built.overflow) {
    const r = roomMap.get(ov.roomId);
    warnings.push({ code: 'overflow', message: `The extra ${ov.count} of ${divisionLabel(db, ov.divisionId)} go to ${r?.name ?? 'another room'}.`, ref: ov.roomId });
  }
  const summary = `${plural(rooms.length, 'room', 'rooms')}, ${plural(ppl.people.length, 'student', 'students')}`;
  let plan: ExamSeatingPlanRecord;
  if (old) {
    plan = old;
    addLog(plan, x.now, x.person.name, 'regenerated', `Made a new plan: ${summary} (replaced version ${old.version})`);
    plan.version += 1;
    plan.status = 'draft';
    delete plan.finalBy;
    delete plan.finalAt;
  } else {
    plan = { id: id('esp'), schoolId: x.school.id, examId: e.id, sittingKey: s.key, date: s.date, start: s.start, end: s.end, classIds: [], paperIds: [], status: 'draft', version: 1, mixMode: mix, seatMode: settings.seatMode, rooms: [], madeBy: x.person.name, madeAt: x.now, log: [] };
    db.examSeatingPlans.push(plan);
    addLog(plan, x.now, x.person.name, 'generated', `Made a plan: ${summary}`);
  }
  plan.date = s.date;
  plan.start = s.start;
  plan.end = s.end;
  plan.classIds = [...s.classIds];
  plan.paperIds = [...s.paperIds];
  plan.mixMode = mix;
  plan.seatMode = settings.seatMode;
  plan.rooms = rooms;
  plan.madeBy = x.person.name;
  plan.madeAt = x.now;
  markRequest(plan, body.clientRequestId);
  audit(x, old ? 'seating_regenerated' : 'seating_generated', `${e.name} ${s.key}: ${summary}, ${mix}, version ${plan.version}`);
  return resultOf(db, o, plan, old ? `New plan made: ${summary}. It is a draft.` : `Plan made: ${summary}. It is a draft.`, { warnings });
}

/* ---------- moves (SE8) ---------- */

interface MoveReq {
  studentId: string;
  roomId: string;
  seatNo: number | null | undefined;
}

function readMoves(input: unknown): MoveReq[] {
  const list = rec(input).moves;
  if (!Array.isArray(list) || list.length < 1 || list.length > SEAT_MOVES_MAX) throw invalidField('moves', `Send 1 to ${SEAT_MOVES_MAX} moves.`);
  const seen = new Set<string>();
  return list.map((raw, i) => {
    const m = rec(raw) as Partial<SeatMoveDto>;
    if (typeof m.studentId !== 'string' || !m.studentId) throw invalidField(`moves.${i}.studentId`, 'Choose a student.');
    if (typeof m.roomId !== 'string' || !m.roomId) throw invalidField(`moves.${i}.roomId`, 'Choose a room.');
    if (seen.has(m.studentId)) throw invalidField(`moves.${i}.studentId`, 'This student is listed twice.');
    seen.add(m.studentId);
    if (m.seatNo !== undefined && m.seatNo !== null && (typeof m.seatNo !== 'number' || !Number.isInteger(m.seatNo))) throw invalidField(`moves.${i}.seatNo`, 'Enter a seat number.');
    return { studentId: m.studentId, roomId: m.roomId, seatNo: m.seatNo };
  });
}

interface WorkRoom {
  roomId: string;
  name: string;
  capacity: number;
  seats: Map<string, number | null>;
}

interface MoveOutcome {
  rooms: ExamSeatingPlanRecord['rooms'];
  touched: Set<string>;
  mixRoom: string | null;
}

/** Applies the moves to a copy of the rooms; refuses as a whole (SE8). A seat counts as free when its student moves in the same request. */
function applyMoves(x: ExamX, e: ExamRecord, s: Sitting, plan: ExamSeatingPlanRecord, ppl: SittingPeople, moves: readonly MoveReq[]): MoveOutcome {
  const work = new Map<string, WorkRoom>();
  for (const r of plan.rooms) {
    const seats = new Map<string, number | null>();
    for (const [sid, no] of r.seats) if (ppl.byId.has(sid)) seats.set(sid, no);
    work.set(r.roomId, { roomId: r.roomId, name: r.name, capacity: r.capacity, seats });
  }
  const touched = new Set<string>();
  const targets = new Map<string, RoomRecord>();
  for (const m of moves) {
    if (!ppl.byId.has(m.studentId)) throw seatFail('NOT_IN_SITTING', undefined, { studentId: m.studentId });
    if (!targets.has(m.roomId)) targets.set(m.roomId, requireRoom(x, e, s, m.roomId));
  }
  for (const m of moves) {
    for (const w of work.values()) if (w.seats.delete(m.studentId)) touched.add(w.roomId);
  }
  const roomOfMove = (m: MoveReq): WorkRoom => {
    let w = work.get(m.roomId);
    const r = targets.get(m.roomId) as RoomRecord;
    if (!w) {
      w = { roomId: r.id, name: r.name, capacity: r.capacity, seats: new Map() };
      work.set(r.id, w);
    }
    w.name = r.name;
    w.capacity = r.capacity;
    touched.add(r.id);
    return w;
  };
  const numbered = plan.seatMode === 'seat_number';
  const takenBy = (w: WorkRoom, no: number): string | undefined => [...w.seats].find(([, n]) => n === no)?.[0];
  for (const m of moves) {
    const w = roomOfMove(m);
    if (!numbered || m.seatNo === undefined || m.seatNo === null) continue;
    if (m.seatNo < 1 || m.seatNo > w.capacity) throw seatFail('SEAT_RANGE', undefined, { roomId: w.roomId, seatNo: m.seatNo });
    const other = takenBy(w, m.seatNo);
    if (other) throw seatFail('SEAT_TAKEN', `Seat ${m.seatNo} in ${w.name} is taken by ${ppl.byId.get(other)?.name ?? 'another student'}.`, { roomId: w.roomId, seatNo: m.seatNo, studentId: other, byName: ppl.byId.get(other)?.name ?? '' });
    w.seats.set(m.studentId, m.seatNo);
  }
  for (const m of moves) {
    const w = roomOfMove(m);
    if (w.seats.has(m.studentId)) continue;
    if (w.seats.size >= w.capacity) throw seatFail('ROOM_FULL', `${w.name} is full.`, { roomId: w.roomId });
    if (!numbered) {
      w.seats.set(m.studentId, null);
      continue;
    }
    let no = 1;
    while (takenBy(w, no) !== undefined) no += 1;
    w.seats.set(m.studentId, no);
  }
  let mixRoom: string | null = null;
  for (const rid of touched) {
    const w = work.get(rid);
    if (!w || w.seats.size === 0) continue;
    const members = [...w.seats.keys()].map((sid) => ppl.byId.get(sid)).filter((p): p is NonNullable<typeof p> => !!p);
    if (!mixRoom && mixBroken(plan, members)) mixRoom = rid;
  }
  const order = new Map(orderStudents(ppl.people).map((p, i) => [p.id, i]));
  const rooms: ExamSeatingPlanRecord['rooms'] = [];
  for (const w of work.values()) {
    if (w.seats.size === 0) continue;
    const seats = [...w.seats].sort((a, b) => (a[1] !== null && b[1] !== null ? a[1] - b[1] : (order.get(a[0]) ?? 0) - (order.get(b[0]) ?? 0)));
    rooms.push({ roomId: w.roomId, name: w.name, capacity: w.capacity, seats });
  }
  return { rooms, touched, mixRoom };
}

/** The common end of a move and a replace: the mix rule, the confirmation for hall tickets, the save and the ticket sync. */
function commitMoves(x: ExamX, o: Open, plan: ExamSeatingPlanRecord, moves: readonly MoveReq[], confirm: boolean, kind: 'moved' | 'room_replaced', logText: string, rid: unknown): SeatingResultDto {
  const { db, school } = x;
  const out = applyMoves(x, o.e, o.s, plan, o.ppl, moves);
  if (out.mixRoom && !confirm) {
    const w = out.rooms.find((r) => r.roomId === out.mixRoom);
    throw seatFail('MIX_LIMIT', `${w?.name ?? 'This room'} would hold more than ${mixLimitOf(plan.mixMode) === 1 ? 'one class' : `${mixLimitOf(plan.mixMode)} classes`}. Confirm to continue.`, { roomId: out.mixRoom });
  }
  const ids = moves.map((m) => m.studentId);
  const ticketed = ids.filter((sid) => currentTicketOf(db, o.e.id, sid)).length;
  if (plan.status === 'final' && ticketed > 0 && !confirm) {
    const text = SEATING_TEXTS.finalEditConfirm(ticketed);
    throw seatFail('CONFIRM_REQUIRED', text, { text, tickets: ticketed });
  }
  plan.rooms = out.rooms;
  addLog(plan, x.now, x.person.name, kind, logText);
  markRequest(plan, rid);
  const sync = plan.status === 'final' ? applySeatTexts(db, school, o.e, ids, x.now, x.person.name) : { tickets: 0, families: 0 };
  audit(x, kind === 'moved' ? 'seating_moved' : 'seating_room_replaced', `${o.e.name} ${o.s.key}: ${logText}, ${sync.tickets} tickets replaced`);
  const msg = sync.tickets > 0 ? `Saved. ${plural(sync.tickets, 'hall ticket was', 'hall tickets were')} updated and ${plural(sync.families, 'family is', 'families are')} told.` : 'Saved.';
  return resultOf(db, o, plan, msg, { tickets: sync.tickets, families: sync.families });
}

export function moveSeats(x: ExamX, examId: string | undefined, key: string | undefined, input: SeatingMoveInputDto): SeatingResultDto {
  const { db } = x;
  const o = openSitting(x, examId, key);
  const plan = livePlan(db, o.e.id, o.s.key);
  if (!plan) throw seatFail('NO_PLAN');
  const body = rec(input);
  if (seenRequest(plan, body.clientRequestId)) return duplicateResult(db, o, plan);
  const moves = readMoves(input);
  const first = moves[0] as MoveReq;
  const names = moves.map((m) => o.ppl.byId.get(m.studentId)?.name ?? '');
  const targetName = roomOf(db, x.school.id, first.roomId)?.name ?? 'another room';
  const text = moves.length === 1 ? `Moved ${names[0]} to ${seatTextOf(targetName, plan.seatMode === 'seat_number' ? first.seatNo ?? null : null)}` : `Moved ${plural(moves.length, 'student', 'students')}`;
  return commitMoves(x, o, plan, moves, body.confirm === true, 'moved', text, body.clientRequestId);
}

export function replaceSeatingRoom(x: ExamX, examId: string | undefined, key: string | undefined, input: SeatingReplaceRoomInputDto): SeatingResultDto {
  const { db } = x;
  const o = openSitting(x, examId, key);
  const plan = livePlan(db, o.e.id, o.s.key);
  if (!plan) throw seatFail('NO_PLAN');
  const body = rec(input);
  if (seenRequest(plan, body.clientRequestId)) return duplicateResult(db, o, plan);
  if (typeof body.fromRoomId !== 'string' || !body.fromRoomId) throw invalidField('fromRoomId', 'Choose the room to replace.');
  if (typeof body.toRoomId !== 'string' || !body.toRoomId) throw invalidField('toRoomId', 'Choose the new room.');
  if (body.fromRoomId === body.toRoomId) throw invalidField('toRoomId', 'Choose a different room.');
  const from = plan.rooms.find((r) => r.roomId === body.fromRoomId);
  if (!from) throw seatFail('ROOM_NOT_FOUND', undefined, { roomId: body.fromRoomId });
  const to = requireRoom(x, o.e, o.s, body.toRoomId);
  const target = plan.rooms.find((r) => r.roomId === to.id);
  const used = new Set((target?.seats ?? []).filter(([sid]) => o.ppl.byId.has(sid)).map(([, no]) => no).filter((n): n is number => n !== null));
  const mine = from.seats.filter(([sid]) => o.ppl.byId.has(sid));
  const free = to.capacity - (target?.seats.filter(([sid]) => o.ppl.byId.has(sid)).length ?? 0);
  if (mine.length > free) {
    const details: SeatingShortDetailsDto = { short: mine.length - free, seats: free, students: mine.length, mixMode: plan.mixMode, offerThree: false, spareRooms: 0, spareSeats: 0 };
    throw seatFail('NOT_ENOUGH_SEATS', `${to.name} has ${plural(free, 'free seat', 'free seats')} for ${plural(mine.length, 'student', 'students')}.`, details as unknown as Record<string, unknown>);
  }
  const numbered = plan.seatMode === 'seat_number';
  const moves: MoveReq[] = [...mine]
    .sort((a, b) => (a[1] ?? 0) - (b[1] ?? 0))
    .map(([sid, no]) => {
      if (numbered && no !== null && no <= to.capacity && !used.has(no)) {
        used.add(no);
        return { studentId: sid, roomId: to.id, seatNo: no };
      }
      return { studentId: sid, roomId: to.id, seatNo: undefined };
    });
  if (moves.length === 0) {
    plan.rooms = plan.rooms.filter((r) => r.roomId !== from.roomId);
    markRequest(plan, body.clientRequestId);
    return resultOf(db, o, plan, 'Saved.');
  }
  return commitMoves(x, o, plan, moves, body.confirm === true, 'room_replaced', `Moved everyone from ${from.name} to ${to.name}`, body.clientRequestId);
}

/* ---------- final (SE9) ---------- */

export function finalizeSeating(x: ExamX, examId: string | undefined, key: string | undefined, input: SeatingFinalInputDto): SeatingResultDto {
  const { db, school } = x;
  const o = openSitting(x, examId, key);
  const plan = livePlan(db, o.e.id, o.s.key);
  if (!plan) throw seatFail('NO_PLAN');
  const body = rec(input);
  if (seenRequest(plan, body.clientRequestId)) return duplicateResult(db, o, plan);
  if (plan.status === 'final') throw seatFail('ALREADY_FINAL');
  const f = planFacts(db, o.e, o.s, plan, o.ppl);
  if (f.stale.length > 0) throw seatFail('PLAN_STALE', `${f.stale.join(' ')} Make a new plan first.`, { stale: f.stale });
  if (f.unseated.length > 0) throw seatFail('UNSEATED', SEATING_TEXTS.unseated(f.unseated.length), { unseated: f.unseated.length });
  const bad = plan.rooms.find((r) => roomStatusOf(db, x.school.id, r.roomId) !== 'ok');
  if (bad) throw seatFail('ROOM_CLOSED', `${bad.name} is not available. Replace the room first.`, { roomId: bad.roomId });
  plan.rooms = plan.rooms.map((r) => ({ ...r, seats: r.seats.filter(([sid]) => o.ppl.byId.has(sid)) })).filter((r) => r.seats.length > 0);
  plan.status = 'final';
  plan.finalBy = x.person.name;
  plan.finalAt = x.now;
  addLog(plan, x.now, x.person.name, 'final', `Plan made final: ${plural(plan.rooms.length, 'room', 'rooms')}, ${plural(o.ppl.people.length, 'student', 'students')}`);
  markRequest(plan, body.clientRequestId);
  const sync = applySeatTexts(db, school, o.e, o.ppl.people.map((p) => p.id), x.now, x.person.name);
  audit(x, 'seating_final', `${o.e.name} ${o.s.key}: version ${plan.version}, ${sync.tickets} tickets replaced, ${sync.families} families told`);
  return resultOf(db, o, plan, SEATING_TEXTS.finalDone(plan.rooms.length, o.ppl.people.length), { tickets: sync.tickets, families: sync.families });
}
