import type {
  DutyAddInputDto,
  DutyAssignInputDto,
  DutyChangeResultDto,
  DutyConflictDto,
  DutyGenerateInputDto,
  DutyGenerateResultDto,
  DutyPublishInputDto,
  DutyPublishResultDto,
  DutyRemoveInputDto,
} from '@/api/dto/examSeating';
import type { ExamProblemDto } from '@/api/dto/exams';
import { calAddDays, shortDate } from '@/domain/calendar';
import { reminderWindow } from '@/domain/examSchedule';
import {
  DUTIES_PER_ROOM_MAX,
  DUTY_GENERATE_MODES,
  DUTY_REASON_MAX,
  pickFairest,
  RESERVES_DEFAULT,
  RESERVES_MAX,
  RESERVES_MIN,
  SEATING_TEXTS,
  spreadOf,
  timesOverlap,
  type DutyPickFacts,
  type DutyRole,
} from '@/domain/examSeating';
import type { ExamDutyRecord, ExamRecord, MockDb, SchoolRecord, StaffRecord } from './db';
import { holdUntilFor } from './communicationDelivery';
import { settingsOf, type ExamX } from './examCore';
import {
  autoEligible,
  awayReason,
  conflictsOf,
  dutyNoticeText,
  dutyRoomsOf,
  dutyTimeText,
  liveDuties,
  loadOf,
  newDuty,
  orderOfDuty,
  pushEvent,
  retireDuty,
  roomClassIds,
  seenDutyRequest,
  staffOf,
  syncOnDuty,
  taughtClassIds,
  tellDutyPerson,
  type DutySlot,
  type SittingRooms,
} from './examDutyCore';
import { audit, invalidField, needWrite, peopleOf, seatFail, sittingOrThrow, sittingsOf, type Sitting, type SittingPeople } from './examSeatingCore';
import { openExam } from './examSeatingReconcile';
import { staffName } from './leaveService';
import { yearOfExam } from './examSheetCore';
import { logEvent } from './services';

/**
 * Writes on invigilation duties (Flow 15a-3, DU1 to DU14): make the duties with the fair spread, assign by hand, add, remove, publish, and the evening
 * reminder. A duty is a draft until Publish; a change to a published duty tells at once (DU11). Every write carries a `clientRequestId` that is kept on the
 * history line it writes, so a repeat does nothing and answers `duplicate: true`.
 */

const rec = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {});
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

interface SittingCtx {
  s: Sitting;
  ppl: SittingPeople;
  rooms: SittingRooms;
}

const ctxOf = (db: MockDb, e: ExamRecord, s: Sitting): SittingCtx => {
  const ppl = peopleOf(db, e, s);
  return { s, ppl, rooms: dutyRoomsOf(db, e, s, ppl) };
};

const slotOf = (d: Pick<ExamDutyRecord, 'sittingKey' | 'date' | 'start' | 'end' | 'role' | 'roomId' | 'roomName'>, rooms: SittingRooms | undefined): DutySlot => ({
  sittingKey: d.sittingKey,
  date: d.date,
  start: d.start,
  end: d.end,
  role: d.role,
  roomId: d.roomId,
  roomName: d.roomName,
  classIds: roomClassIds(rooms, d),
});

const roomText = (d: Pick<ExamDutyRecord, 'role' | 'roomName'>): string => (d.role === 'reserve' ? 'reserve' : d.roomName ?? 'the room');

const problems = (list: readonly DutyConflictDto[], ref: string): ExamProblemDto[] => list.map((c) => ({ code: c.code, message: c.text, ref }));

function reasonOf(body: Record<string, unknown>): string {
  if (body.reason === undefined || body.reason === null || body.reason === '') return '';
  if (typeof body.reason !== 'string') throw invalidField('reason', 'Write the reason as text.');
  const r = body.reason.trim();
  if (r.length > DUTY_REASON_MAX) throw invalidField('reason', `The reason can be up to ${DUTY_REASON_MAX} characters.`);
  return r;
}

/** The person of a hand assignment: known, active, and free of the errors; the warnings need a confirmation (DU7). */
function checkPerson(x: ExamX, e: ExamRecord, staffId: string, slot: DutySlot, confirm: boolean, exceptDutyId?: string): { st: StaffRecord; warnings: DutyConflictDto[] } {
  const { db, school } = x;
  const st = staffOf(db, staffId);
  if (!st || st.schoolId !== school.id || st.status !== 'active') throw seatFail('NOT_FOUND', 'We could not find this person.');
  const cs = conflictsOf(db, school, e, st, slot, { nonTeaching: settingsOf(db, school.id).nonTeachingInvigilate, ...(exceptDutyId ? { exceptDutyId } : {}) });
  if (cs.some((c) => c.code === 'not_teacher')) throw seatFail('NOT_A_TEACHER', cs.find((c) => c.code === 'not_teacher')?.text);
  const away = cs.find((c) => c.code === 'on_leave');
  if (away) throw seatFail('STAFF_AWAY', away.text);
  const closed = cs.find((c) => c.code === 'room_closed');
  if (closed) throw seatFail('ROOM_CLOSED', closed.text);
  const warnings = cs.filter((c) => c.severity === 'warning');
  if (warnings.length > 0 && !confirm) throw seatFail('DUTY_WARNINGS', undefined, { warnings });
  return { st, warnings };
}

const liveDutyOrThrow = (db: MockDb, e: ExamRecord, dutyId: string | undefined): ExamDutyRecord => {
  const d = db.examDuties.find((v) => v.id === dutyId && v.examId === e.id && v.status !== 'replaced');
  if (!d) throw seatFail('DUTY_NOT_FOUND');
  return d;
};

const sittingPublished = (db: MockDb, e: ExamRecord, key: string): boolean => liveDuties(db, e.id).some((d) => d.sittingKey === key && d.publishedAt);

function change(message: string, dutyId: string | null, told: boolean, warnings: ExamProblemDto[], duplicate = false): DutyChangeResultDto {
  return { message, dutyId, told, warnings, duplicate };
}

/* ---------- generate (DU1 to DU6, DU8, SD12) ---------- */

function pickFor(db: MockDb, school: SchoolRecord, e: ExamRecord, slot: DutySlot, nonTeaching: boolean, today: string): StaffRecord | null {
  const facts: (DutyPickFacts & { st: StaffRecord })[] = [];
  for (const st of db.staff) {
    if (!autoEligible(db, school, st, nonTeaching, today)) continue;
    if (awayReason(db, st, slot.date)) continue;
    if (db.examDuties.some((d) => d.status === 'assigned' && d.staffId === st.id && d.date === slot.date && timesOverlap(d.start, d.end, slot.start, slot.end))) continue;
    if (slot.role === 'invigilator' && taughtClassIds(db, e, st.id, slot.classIds, slot.date).length > 0) continue;
    const load = loadOf(db, e.id, st.id, slot.date);
    facts.push({ staffId: st.id, name: staffName(db, st), inExam: load.inExam, thatDay: load.thatDay, st });
  }
  return pickFairest(facts)?.st ?? null;
}

function spreadOfExam(db: MockDb, e: ExamRecord): { teachers: number; min: number; max: number } {
  const counts = new Map<string, number>();
  for (const d of liveDuties(db, e.id)) if (d.status === 'assigned' && d.staffId) counts.set(d.staffId, (counts.get(d.staffId) ?? 0) + 1);
  return { teachers: counts.size, ...spreadOf([...counts.values()]) };
}

export function generateDuties(x: ExamX, examId: string | undefined, input: DutyGenerateInputDto): DutyGenerateResultDto {
  const { db, school } = x;
  const e = openExam(x, examId, true);
  const body = rec(input);
  const settings = settingsOf(db, school.id);
  if (typeof body.mode !== 'string' || !(DUTY_GENERATE_MODES as readonly string[]).includes(body.mode)) throw invalidField('mode', 'Choose Fill the empty duties or Make them all again.');
  let reserves = RESERVES_DEFAULT;
  if (body.reserves !== undefined) {
    if (typeof body.reserves !== 'number' || !Number.isInteger(body.reserves) || body.reserves < RESERVES_MIN || body.reserves > RESERVES_MAX) throw invalidField('reserves', `Reserves can be ${RESERVES_MIN} to ${RESERVES_MAX}.`);
    reserves = body.reserves;
  }
  const all = sittingsOf(e, x.now);
  if (all.length === 0) throw seatFail('NO_SITTINGS');
  let chosen: Sitting[];
  if (body.sittingKeys === undefined) chosen = all.filter((s) => !s.over);
  else {
    if (!Array.isArray(body.sittingKeys) || body.sittingKeys.some((k) => typeof k !== 'string')) throw invalidField('sittingKeys', 'Choose sittings of this exam.');
    chosen = (body.sittingKeys as string[]).map((k) => sittingOrThrow(e, x.now, k));
  }
  if (chosen.length === 0) throw seatFail('SITTING_OVER', SEATING_TEXTS.dutyOver);
  for (const s of chosen) needWrite(x, e, s);
  const rid = body.clientRequestId;
  if (seenDutyRequest(db, e.id, rid)) {
    const sp = spreadOfExam(db, e);
    return { message: 'Saved.', created: 0, filled: 0, kept: 0, unfilled: liveDuties(db, e.id).filter((d) => d.status === 'unfilled').length, teachers: sp.teachers, spread: { min: sp.min, max: sp.max }, warnings: [], duplicate: true };
  }
  const keys = new Set(chosen.map((s) => s.key));
  const redo = body.mode === 'redo';
  if (redo && body.confirm !== true && liveDuties(db, e.id).some((d) => keys.has(d.sittingKey) && d.publishedAt)) {
    const text = 'Some of these duties are published. Making them all again cancels them for the teachers. Continue?';
    throw seatFail('CONFIRM_REQUIRED', text, { text });
  }
  const ctxs = chosen.map((s) => ctxOf(db, e, s));
  if (ctxs.every((c) => c.rooms.rooms.length === 0)) throw seatFail('NO_ROOMS');
  const warnings: ExamProblemDto[] = [];
  const touched = new Map<string, { staffId: string; date: string }>();
  let created = 0;
  let filled = 0;
  let kept = 0;
  if (redo) {
    for (const d of liveDuties(db, e.id).filter((v) => keys.has(v.sittingKey))) {
      if (d.staffId && d.publishedAt) {
        const text = SEATING_TEXTS.dutyCancelledMessage(dutyTimeText(d), roomText(d));
        tellDutyPerson(db, d.staffId, text);
        pushEvent(db, e, x.person.name, text, 'notice', x.now, { staffId: d.staffId });
        touched.set(`${d.staffId}:${d.date}`, { staffId: d.staffId, date: d.date });
      }
      retireDuty(d, x.now, 'Made again');
    }
  } else kept = liveDuties(db, e.id).filter((d) => keys.has(d.sittingKey) && d.status === 'assigned').length;
  for (const c of ctxs) {
    const { s, rooms } = c;
    for (const label of rooms.noRoom) warnings.push({ code: 'no_room', message: `${label} has no room of its own. Make the seating plan first.`, ref: s.key });
    for (const r of rooms.rooms) {
      if (r.status !== 'ok') {
        warnings.push({ code: 'room_closed', message: `${r.roomName} on ${shortDate(s.date)}: ${SEATING_TEXTS.roomClosed}.`, ref: r.roomId });
        continue;
      }
      const have = liveDuties(db, e.id).filter((d) => d.sittingKey === s.key && d.role === 'invigilator' && d.roomId === r.roomId).length;
      for (let i = have; i < Math.min(settings.invigilators, DUTIES_PER_ROOM_MAX); i++) {
        newDuty(db, e, s, { role: 'invigilator', roomId: r.roomId, roomName: r.roomName, by: x.person.name, now: x.now });
        created += 1;
      }
    }
    const haveReserves = liveDuties(db, e.id).filter((d) => d.sittingKey === s.key && d.role === 'reserve').length;
    for (let i = haveReserves; i < reserves; i++) {
      newDuty(db, e, s, { role: 'reserve', roomId: null, roomName: null, by: x.person.name, now: x.now });
      created += 1;
    }
    const open = liveDuties(db, e.id)
      .filter((d) => d.sittingKey === s.key && d.status === 'unfilled' && (d.role === 'reserve' || rooms.rooms.some((r) => r.roomId === d.roomId && r.status === 'ok')))
      .sort(orderOfDuty);
    for (const d of open) {
      const st = pickFor(db, school, e, slotOf(d, rooms), settings.nonTeachingInvigilate, x.today);
      if (!st) continue;
      d.staffId = st.id;
      d.status = 'assigned';
      d.updatedAt = x.now;
      filled += 1;
    }
    for (const d of open) {
      if (d.status !== 'unfilled') continue;
      warnings.push({ code: 'unfilled', message: d.role === 'reserve' ? `Reserve on ${shortDate(s.date)}: no teacher is free.` : `${d.roomName ?? 'A room'} on ${shortDate(s.date)}: no teacher is free.`, ref: d.id });
    }
  }
  for (const t of touched.values()) syncOnDuty(db, school, e, t.staffId, t.date, x.now, x.person.name);
  const unfilled = liveDuties(db, e.id).filter((d) => keys.has(d.sittingKey) && d.status === 'unfilled').length;
  const sp = spreadOfExam(db, e);
  pushEvent(db, e, x.person.name, `${redo ? 'Made all duties again' : 'Made duties'}: ${plural(created, 'new slot', 'new slots')}, ${filled} filled, ${unfilled} unfilled`, 'history', x.now, typeof rid === 'string' && rid ? { requestId: rid } : {});
  audit(x, 'duties_generated', `${e.name}: ${body.mode}, ${chosen.length} sittings, ${created} new, ${filled} filled, ${unfilled} unfilled`);
  return {
    message: unfilled > 0 ? `Duties made. ${plural(unfilled, 'duty is', 'duties are')} still unfilled.` : 'Duties made. Every duty has a person.',
    created,
    filled,
    kept,
    unfilled,
    teachers: sp.teachers,
    spread: { min: sp.min, max: sp.max },
    warnings,
    duplicate: false,
  };
}

/* ---------- assign, add, remove (DU7, DU8, DU11) ---------- */

/** Tells the persons of a changed published duty (the replaced person is cancelled, the new person gets the duty) and returns whether anybody was told. */
function tellChange(db: MockDb, e: ExamRecord, by: string, now: number, oldRow: ExamDutyRecord | null, newRow: ExamDutyRecord | null, rooms: SittingRooms): boolean {
  let told = false;
  if (oldRow?.staffId && oldRow.publishedAt) {
    const text = SEATING_TEXTS.dutyCancelledMessage(dutyTimeText(oldRow), roomText(oldRow));
    tellDutyPerson(db, oldRow.staffId, text);
    pushEvent(db, e, by, text, 'notice', now, { staffId: oldRow.staffId });
    told = true;
  }
  if (newRow?.staffId && newRow.publishedAt) {
    const text = dutyNoticeText(db, e, newRow, roomClassIds(rooms, newRow));
    tellDutyPerson(db, newRow.staffId, text);
    pushEvent(db, e, by, text, 'notice', now, { staffId: newRow.staffId });
    told = true;
  }
  return told;
}

export function assignDuty(x: ExamX, examId: string | undefined, dutyId: string | undefined, input: DutyAssignInputDto): DutyChangeResultDto {
  const { db, school } = x;
  const e = openExam(x, examId, true);
  const d = liveDutyOrThrow(db, e, dutyId);
  const s = sittingOrThrow(e, x.now, d.sittingKey);
  needWrite(x, e, s);
  const body = rec(input);
  const rid = body.clientRequestId;
  if (seenDutyRequest(db, e.id, rid)) return change('Saved.', d.id, false, [], true);
  if (body.staffId !== null && (typeof body.staffId !== 'string' || !body.staffId)) throw invalidField('staffId', 'Choose a person, or leave the duty unfilled.');
  const staffId = body.staffId as string | null;
  const reason = reasonOf(body);
  if (staffId === d.staffId) throw seatFail('SAME_STAFF');
  const c = ctxOf(db, e, s);
  let warnings: DutyConflictDto[] = [];
  let st: StaffRecord | undefined;
  if (staffId) {
    const r = checkPerson(x, e, staffId, slotOf(d, c.rooms), body.confirm === true, d.id);
    st = r.st;
    warnings = r.warnings;
  }
  const oldStaff = d.staffId;
  const oldName = oldStaff ? staffName(db, staffOf(db, oldStaff) as StaffRecord) : '';
  const where = `${roomText(d) === 'reserve' ? 'the reserve duty' : roomText(d)} on ${shortDate(d.date)}`;
  const tail = reason ? ` (${reason})` : '';
  let target: ExamDutyRecord;
  let told = false;
  if (d.status === 'unfilled') {
    d.staffId = staffId;
    d.status = 'assigned';
    d.manual = true;
    d.updatedAt = x.now;
    target = d;
    pushEvent(db, e, x.person.name, `Put ${staffName(db, st as StaffRecord)} on ${where}${tail}`, 'history', x.now, typeof rid === 'string' && rid ? { requestId: rid } : {});
  } else {
    target = newDuty(db, e, s, { role: d.role, roomId: d.roomId, roomName: d.roomName, staffId, manual: true, by: x.person.name, now: x.now, replacesId: d.id });
    if (d.publishedAt && staffId) target.publishedAt = x.now;
    retireDuty(d, x.now, `${staffId ? `Replaced by ${staffName(db, st as StaffRecord)}` : 'Left unfilled'}${tail}`, target.id);
    told = tellChange(db, e, x.person.name, x.now, d, target, c.rooms);
    pushEvent(db, e, x.person.name, staffId ? `Replaced ${oldName} by ${staffName(db, st as StaffRecord)} in ${where}${tail}` : `Left ${where} unfilled; ${oldName} is off the duty${tail}`, 'history', x.now, typeof rid === 'string' && rid ? { requestId: rid } : {});
  }
  if (oldStaff) syncOnDuty(db, school, e, oldStaff, d.date, x.now, x.person.name);
  if (staffId) syncOnDuty(db, school, e, staffId, d.date, x.now, x.person.name);
  audit(x, d.status === 'replaced' || oldStaff ? 'duty_replaced' : 'duty_assigned', `${e.name} ${where}: ${oldName || 'unfilled'} to ${st ? staffName(db, st) : 'unfilled'}`);
  return change(staffId ? 'Duty saved.' : 'The duty is unfilled now.', target.id, told, problems(warnings, target.id));
}

export function addDuty(x: ExamX, examId: string | undefined, input: DutyAddInputDto): DutyChangeResultDto {
  const { db, school } = x;
  const e = openExam(x, examId, true);
  const body = rec(input);
  const s = sittingOrThrow(e, x.now, typeof body.sittingKey === 'string' ? body.sittingKey : undefined);
  needWrite(x, e, s);
  const rid = body.clientRequestId;
  if (seenDutyRequest(db, e.id, rid)) return change('Saved.', null, false, [], true);
  if (body.role !== 'invigilator' && body.role !== 'reserve') throw invalidField('role', 'Choose Invigilator or Reserve.');
  const role = body.role as DutyRole;
  if (body.staffId !== undefined && body.staffId !== null && (typeof body.staffId !== 'string' || !body.staffId)) throw invalidField('staffId', 'Choose a person, or leave the duty unfilled.');
  const staffId = typeof body.staffId === 'string' ? body.staffId : null;
  const reason = reasonOf(body);
  const c = ctxOf(db, e, s);
  let roomId: string | null = null;
  let roomName: string | null = null;
  if (role === 'invigilator') {
    const r = typeof body.roomId === 'string' ? c.rooms.rooms.find((v) => v.roomId === body.roomId) : undefined;
    if (!r) throw seatFail('ROOM_NOT_FOUND', undefined, undefined, { roomId: 'Choose a room of this sitting.' });
    if (r.status !== 'ok') throw seatFail('ROOM_CLOSED', SEATING_TEXTS.dutyRoomClosed(r.roomName));
    if (liveDuties(db, e.id).filter((d) => d.sittingKey === s.key && d.role === 'invigilator' && d.roomId === r.roomId).length >= DUTIES_PER_ROOM_MAX) throw invalidField('roomId', `A room has at most ${DUTIES_PER_ROOM_MAX} invigilators.`);
    roomId = r.roomId;
    roomName = r.roomName;
  } else if (liveDuties(db, e.id).filter((d) => d.sittingKey === s.key && d.role === 'reserve').length >= RESERVES_MAX) throw invalidField('role', `A sitting has at most ${RESERVES_MAX} reserves.`);
  let warnings: DutyConflictDto[] = [];
  let st: StaffRecord | undefined;
  const draftSlot = { sittingKey: s.key, date: s.date, start: s.start, end: s.end, role, roomId, roomName };
  if (staffId) {
    const r = checkPerson(x, e, staffId, slotOf(draftSlot, c.rooms), body.confirm === true);
    st = r.st;
    warnings = r.warnings;
  }
  const publishedNow = !!staffId && sittingPublished(db, e, s.key);
  const d = newDuty(db, e, s, { role, roomId, roomName, staffId, manual: true, by: x.person.name, now: x.now });
  if (publishedNow) d.publishedAt = x.now;
  const told = tellChange(db, e, x.person.name, x.now, null, d, c.rooms);
  if (staffId) syncOnDuty(db, school, e, staffId, d.date, x.now, x.person.name);
  const where = `${role === 'reserve' ? 'a reserve duty' : roomName ?? 'the room'} on ${shortDate(s.date)}`;
  pushEvent(db, e, x.person.name, `${st ? `Added ${staffName(db, st)} to ${where}` : `Added an unfilled duty: ${where}`}${reason ? ` (${reason})` : ''}`, 'history', x.now, typeof rid === 'string' && rid ? { requestId: rid } : {});
  audit(x, 'duty_added', `${e.name} ${where}: ${st ? staffName(db, st) : 'unfilled'}`);
  return change('Duty added.', d.id, told, problems(warnings, d.id));
}

export function removeDuty(x: ExamX, examId: string | undefined, dutyId: string | undefined, input: DutyRemoveInputDto): DutyChangeResultDto {
  const { db, school } = x;
  const e = openExam(x, examId, true);
  const d = liveDutyOrThrow(db, e, dutyId);
  const s = sittingOrThrow(e, x.now, d.sittingKey);
  needWrite(x, e, s);
  const body = rec(input);
  const rid = body.clientRequestId;
  if (seenDutyRequest(db, e.id, rid)) return change('Saved.', null, false, [], true);
  const reason = reasonOf(body);
  const c = ctxOf(db, e, s);
  if (d.role === 'invigilator') {
    const inPlan = c.rooms.rooms.some((r) => r.roomId === d.roomId);
    const count = liveDuties(db, e.id).filter((v) => v.sittingKey === d.sittingKey && v.role === 'invigilator' && v.roomId === d.roomId).length;
    if (inPlan && count <= 1) throw seatFail('LAST_INVIGILATOR');
  }
  const staff = d.staffId;
  const name = staff ? staffName(db, staffOf(db, staff) as StaffRecord) : '';
  const told = tellChange(db, e, x.person.name, x.now, d, null, c.rooms);
  retireDuty(d, x.now, `Removed${reason ? `: ${reason}` : ''}`);
  if (staff) syncOnDuty(db, school, e, staff, d.date, x.now, x.person.name);
  const where = `${roomText(d) === 'reserve' ? 'a reserve duty' : roomText(d)} on ${shortDate(d.date)}`;
  pushEvent(db, e, x.person.name, `Removed ${where}${name ? ` (${name})` : ''}${reason ? `: ${reason}` : ''}`, 'history', x.now, typeof rid === 'string' && rid ? { requestId: rid } : {});
  audit(x, 'duty_removed', `${e.name} ${where}${name ? `: ${name}` : ''}`);
  return change('Duty removed.', null, told, []);
}

/* ---------- publish (DU10) ---------- */

const validDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

export function publishDuties(x: ExamX, examId: string | undefined, input: DutyPublishInputDto): DutyPublishResultDto {
  const { db, school } = x;
  const e = openExam(x, examId, true);
  const body = rec(input);
  if (body.date !== undefined && !validDate(body.date)) throw invalidField('date', 'Choose a valid date.');
  const date = body.date as string | undefined;
  const sittings = sittingsOf(e, x.now).filter((s) => !s.over && (!date || s.date === date));
  for (const s of sittings) needWrite(x, e, s);
  needWrite(x, e, null);
  const y = yearOfExam(db, e);
  if (y && y.status !== 'current' && !y.reopen) throw seatFail('YEAR_NOT_CURRENT');
  const rid = body.clientRequestId;
  if (seenDutyRequest(db, e.id, rid)) return { message: 'Saved.', duties: 0, teachers: 0, changed: 0, cancelled: 0, onDutyEntries: 0, unfilled: 0, duplicate: true };
  const keys = new Set(sittings.map((s) => s.key));
  const rows = liveDuties(db, e.id).filter((d) => keys.has(d.sittingKey));
  const fresh = rows.filter((d) => d.status === 'assigned' && d.staffId && !d.publishedAt).sort(orderOfDuty);
  if (fresh.length === 0) throw seatFail('NOTHING_TO_PUBLISH');
  const unfilled = rows.filter((d) => d.status === 'unfilled').length;
  if (unfilled > 0 && body.confirm !== true) throw seatFail('UNFILLED', `${plural(unfilled, 'duty is', 'duties are')} still unfilled. Publish the rest?`, { unfilled });
  const ctxs = new Map(sittings.map((s) => [s.key, ctxOf(db, e, s)]));
  const byStaff = new Map<string, ExamDutyRecord[]>();
  for (const d of fresh) byStaff.set(d.staffId as string, [...(byStaff.get(d.staffId as string) ?? []), d]);
  let entries = 0;
  let changed = 0;
  for (const [staffId, list] of byStaff) {
    const text = list.map((d) => dutyNoticeText(db, e, d, roomClassIds(ctxs.get(d.sittingKey)?.rooms, d))).join(' ');
    tellDutyPerson(db, staffId, text);
    for (const d of list) {
      d.publishedAt = x.now;
      d.updatedAt = x.now;
      if (d.changedFrom) changed += 1;
    }
  }
  const pairs = new Map<string, { staffId: string; date: string }>();
  for (const d of fresh) pairs.set(`${d.staffId}:${d.date}`, { staffId: d.staffId as string, date: d.date });
  for (const p of pairs.values()) entries += syncOnDuty(db, school, e, p.staffId, p.date, x.now, x.person.name);
  pushEvent(db, e, x.person.name, `Published ${plural(fresh.length, 'duty', 'duties')} to ${plural(byStaff.size, 'teacher', 'teachers')}${date ? ` for ${shortDate(date)}` : ''}`, 'history', x.now, typeof rid === 'string' && rid ? { requestId: rid } : {});
  audit(x, 'duties_published', `${e.name}: ${fresh.length} duties, ${byStaff.size} teachers, ${entries} On duty entries`);
  return { message: SEATING_TEXTS.publishDone(fresh.length, byStaff.size), duties: fresh.length, teachers: byStaff.size, changed, cancelled: 0, onDutyEntries: entries, unfilled, duplicate: false };
}

/* ---------- the evening reminder (DU12) ---------- */

/** Safe to call at every read: one message per person and date the evening before, at the reminder time and never inside quiet hours. Returns the people messaged. */
export function sendDutyReminders(db: MockDb, school: SchoolRecord, now: number, today: string): number {
  const y = db.academicYears.find((v) => v.schoolId === school.id && v.status === 'current');
  if (!y) return 0;
  const settings = settingsOf(db, school.id);
  let sent = 0;
  const groups = new Map<string, ExamDutyRecord[]>();
  for (const d of db.examDuties) {
    if (d.schoolId !== school.id || d.status !== 'assigned' || !d.staffId || !d.publishedAt || d.reminderKey) continue;
    if (d.date < calAddDays(today, 0)) continue;
    const w = reminderWindow(d.date, settings.reminderTime);
    if (now < w.from || now >= w.to) continue;
    groups.set(`${d.staffId}:${d.date}`, [...(groups.get(`${d.staffId}:${d.date}`) ?? []), d]);
  }
  if (groups.size === 0 || holdUntilFor(db, school.id, now) !== null) return 0;
  for (const [key, list] of groups) {
    const sorted = [...list].sort(orderOfDuty);
    const text = sorted.map((d) => SEATING_TEXTS.dutyReminderMessage(d.start, roomText(d))).join('; ');
    tellDutyPerson(db, sorted[0]?.staffId, text);
    for (const d of db.examDuties) if (d.status === 'assigned' && d.staffId === sorted[0]?.staffId && d.date === sorted[0]?.date) d.reminderKey = key;
    sent += 1;
  }
  logEvent('duty_reminders_sent', `${school.name}: ${sent} people reminded`);
  return sent;
}

