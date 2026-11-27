import type { DutyConflictDto, SittingDutySummaryDto } from '@/api/dto/examSeating';
import {
  classesShort,
  DUTY_CONFLICT_SEVERITY,
  dutyWhenText,
  dutyWhereText,
  DUTY_SITTINGS_DAY_WARN,
  joinAnd,
  RESERVES_DEFAULT,
  SEATING_TEXTS,
  timesOverlap,
  type DutyConflictCode,
  type DutyRoomSource,
  type SeatingRoomStatus,
  type SittingPlanState,
} from '@/domain/examSeating';
import { shortDate } from '@/domain/calendar';
import { toMin } from '@/domain/examSchedule';
import { ttDayOf } from './timetableService';
import { id } from '@/lib/ids';
import type { ExamDutyEventRecord, ExamDutyRecord, ExamRecord, MockDb, OnDutyEntryRecord, SchoolRecord, StaffRecord } from './db';
import { tellStaff } from './attendanceNotify';
import { examCellPersons } from './examCore';
import { classLabelOf, livePlan, peopleOf, planFacts, roomOf, roomStatusOf, sittingsOf, type Sitting, type SittingPeople } from './examSeatingCore';
import { staffName } from './leaveService';
import { publishedCells } from './substitutionCore';
import { isTeaching } from './timetableService';

/**
 * Shared pieces of invigilation duties (Flow 15a-3, DU1 to DU14): where the rooms of a sitting come from, who may be chosen, the conflicts of a duty,
 * the away test, the history and the notices, the Flow 13e On duty entries a published duty makes, and the reconcile of stored duties (DU9).
 * Nothing here is an endpoint: examDutyService.ts writes, examDutyViews.ts reads.
 */

const EVENTS_PER_EXAM = 60;

/* ---------- records ---------- */

export const liveDuties = (db: MockDb, examId: string): ExamDutyRecord[] => db.examDuties.filter((d) => d.examId === examId && d.status !== 'replaced');
export const staffOf = (db: MockDb, staffId: string | null | undefined): StaffRecord | undefined => (staffId ? db.staff.find((s) => s.id === staffId) : undefined);

export const orderOfDuty = (a: ExamDutyRecord, b: ExamDutyRecord): number =>
  a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || (a.role === b.role ? 0 : a.role === 'invigilator' ? -1 : 1) || (a.roomName ?? '').localeCompare(b.roomName ?? '', undefined, { numeric: true }) || a.createdAt - b.createdAt || a.id.localeCompare(b.id);

export function pushEvent(db: MockDb, e: ExamRecord, by: string, text: string, kind: ExamDutyEventRecord['kind'], now: number, extra: { staffId?: string; requestId?: string } = {}): void {
  db.examDutyEvents.push({ id: id('ede'), schoolId: e.schoolId, examId: e.id, at: now, by, text, kind, ...(extra.staffId ? { staffId: extra.staffId } : {}), ...(extra.requestId ? { requestId: extra.requestId } : {}) });
  const mine = db.examDutyEvents.filter((v) => v.examId === e.id);
  if (mine.length > EVENTS_PER_EXAM) {
    const drop = new Set(mine.slice(0, mine.length - EVENTS_PER_EXAM).map((v) => v.id));
    db.examDutyEvents = db.examDutyEvents.filter((v) => !drop.has(v.id));
  }
}

export const seenDutyRequest = (db: MockDb, examId: string, rid: unknown): boolean => typeof rid === 'string' && !!rid && db.examDutyEvents.some((v) => v.examId === examId && v.requestId === rid);

export function newDuty(db: MockDb, e: ExamRecord, s: Pick<Sitting, 'key' | 'date' | 'start' | 'end'>, o: { role: ExamDutyRecord['role']; roomId: string | null; roomName: string | null; staffId?: string | null; manual?: boolean; by: string; now: number; replacesId?: string }): ExamDutyRecord {
  const d: ExamDutyRecord = {
    id: id('edt'),
    schoolId: e.schoolId,
    examId: e.id,
    sittingKey: s.key,
    date: s.date,
    start: s.start,
    end: s.end,
    role: o.role,
    roomId: o.roomId,
    roomName: o.roomName,
    staffId: o.staffId ?? null,
    status: o.staffId ? 'assigned' : 'unfilled',
    manual: o.manual ?? false,
    ...(o.replacesId ? { replacesId: o.replacesId } : {}),
    createdBy: o.by,
    createdAt: o.now,
    updatedAt: o.now,
  };
  db.examDuties.push(d);
  return d;
}

/** A duty row leaves the roster: its person is kept in a history row with the note. */
export function retireDuty(d: ExamDutyRecord, now: number, note: string, replacedById?: string): void {
  d.status = 'replaced';
  d.note = note;
  d.updatedAt = now;
  if (replacedById) d.replacedById = replacedById;
}

/** The duty counts of a sitting for the board and the roster: slots needed (rooms times invigilators plus the reserves), assigned, unfilled, published. */
export function dutySummaryOf(db: MockDb, examId: string, sittingKey: string, roomsCount: number, invigilators: number): SittingDutySummaryDto {
  const rows = liveDuties(db, examId).filter((d) => d.sittingKey === sittingKey);
  const reserves = rows.filter((d) => d.role === 'reserve').length;
  const assigned = rows.filter((d) => d.status === 'assigned');
  return {
    needed: roomsCount * invigilators + (rows.length > 0 ? reserves : RESERVES_DEFAULT),
    assigned: assigned.length,
    unfilled: rows.filter((d) => d.status === 'unfilled').length,
    published: assigned.filter((d) => d.publishedAt).length,
    unpublished: assigned.filter((d) => !d.publishedAt).length,
  };
}

/* ---------- people ---------- */

export const isLeaderNow = (db: MockDb, school: SchoolRecord, personId: string, today: string): boolean =>
  db.leaders.some((l) => l.schoolId === school.id && l.personId === personId && l.since <= today && (!l.until || l.until > today));

const LEADER_DESIGNATION = /principal|coordinator|section head|driver/i;

/** DU4 (a): who may be chosen automatically. Leaders keep the exam cell's work; other non-teaching staff only when Exam settings allow it. */
export function autoEligible(db: MockDb, school: SchoolRecord, st: StaffRecord, nonTeaching: boolean, today: string): boolean {
  if (st.schoolId !== school.id || st.status !== 'active') return false;
  const d = db.designations.find((v) => v.id === st.designationId);
  if (isLeaderNow(db, school, st.personId, today)) return false;
  if (d && (d.role === 'principal' || d.role === 'leadership' || LEADER_DESIGNATION.test(d.name))) return false;
  return isTeaching(db, st) || nonTeaching;
}

/** DU4 (c): approved leave, or an On duty entry that is not the person's own exam duty. Text for the conflict, or null. */
export function awayReason(db: MockDb, st: StaffRecord, date: string): string | null {
  if (st.status === 'left') return 'has left the school';
  const leave = db.leaveApplications.some((a) => a.staffId === st.id && a.status === 'Approved' && a.from <= date && (a.endedOn ?? a.to) >= date && a.parts.some((p) => p.from <= date && p.to >= date));
  if (leave) return 'is on leave';
  const duty = db.onDutyEntries.some((o) => o.schoolId === st.schoolId && o.staffId === st.id && !o.removedAt && !o.examDutyKey && o.from <= date && date <= o.to);
  return duty ? 'is on duty elsewhere' : null;
}

/** The classes (of the list) the person teaches on the date: a subject allocation of any part, or a class teacher or co-class teacher record (R30). */
export function taughtClassIds(db: MockDb, e: ExamRecord, staffId: string, classIds: readonly string[], date: string): string[] {
  return classIds.filter((cid) => {
    const divisions = new Set(db.divisions.filter((d) => d.yearId === e.yearId && d.classId === cid).map((d) => d.id));
    const live = (r: { from: string; to?: string }): boolean => r.from <= date && (!r.to || r.to > date);
    return db.subjectAllocations.some((a) => a.yearId === e.yearId && a.staffId === staffId && divisions.has(a.divisionId) && live(a)) || db.classTeachers.some((c) => c.yearId === e.yearId && c.staffId === staffId && divisions.has(c.divisionId) && live(c));
  });
}

/* ---------- rooms of a sitting (DU2) ---------- */

export interface DutyRoom {
  roomId: string;
  roomName: string;
  classIds: string[];
  students: number;
  status: SeatingRoomStatus;
}

export function sittingPlanState(db: MockDb, e: ExamRecord, s: Sitting, ppl: SittingPeople): SittingPlanState {
  const plan = livePlan(db, e.id, s.key);
  if (!plan) return 'none';
  return planFacts(db, e, s, plan, ppl).stale.length > 0 ? 'stale' : plan.status;
}

export interface SittingRooms {
  source: DutyRoomSource;
  planState: SittingPlanState;
  rooms: DutyRoom[];
  /** Divisions with no room of their own (named in the warnings of Generate). */
  noRoom: string[];
}

export function dutyRoomsOf(db: MockDb, e: ExamRecord, s: Sitting, ppl: SittingPeople): SittingRooms {
  const planState = sittingPlanState(db, e, s, ppl);
  const plan = livePlan(db, e.id, s.key);
  if (plan && planState !== 'stale') {
    const rooms: DutyRoom[] = [];
    for (const r of plan.rooms) {
      const members = r.seats.map(([sid]) => ppl.byId.get(sid)).filter((p): p is NonNullable<typeof p> => !!p);
      if (members.length === 0) continue;
      rooms.push({ roomId: r.roomId, roomName: r.name, classIds: [...new Set(members.map((m) => m.classId))], students: members.length, status: roomStatusOf(db, e.schoolId, r.roomId) });
    }
    return { source: 'plan', planState, rooms, noRoom: [] };
  }
  const rooms = new Map<string, DutyRoom>();
  const noRoom: string[] = [];
  const divisions = db.divisions.filter((d) => d.yearId === e.yearId && s.classIds.includes(d.classId)).sort((a, b) => a.classId.localeCompare(b.classId) || a.name.localeCompare(b.name));
  for (const d of divisions) {
    const students = ppl.people.filter((p) => p.divisionId === d.id).length;
    if (students === 0) continue;
    const room = d.roomId ? roomOf(db, e.schoolId, d.roomId) : undefined;
    if (!room) {
      noRoom.push(`${db.classes.find((c) => c.id === d.classId)?.key ?? ''}-${d.name}`);
      continue;
    }
    const cur = rooms.get(room.id);
    if (cur) {
      cur.students += students;
      if (!cur.classIds.includes(d.classId)) cur.classIds.push(d.classId);
    } else rooms.set(room.id, { roomId: room.id, roomName: room.name, classIds: [d.classId], students, status: roomStatusOf(db, e.schoolId, room.id) });
  }
  return { source: 'classrooms', planState, rooms: [...rooms.values()], noRoom };
}

export const classesTextOf = (db: MockDb, e: ExamRecord, classIds: readonly string[]): string => joinAnd(classIds.map((c) => classLabelOf(db, e, c)));
export const classesShortOf = (db: MockDb, e: ExamRecord, classIds: readonly string[]): string => classesShort(classIds.map((c) => classLabelOf(db, e, c)));

/* ---------- conflicts (DU4, DU7, DU9) ---------- */

export interface DutySlot {
  sittingKey: string;
  date: string;
  start: string;
  end: string;
  role: ExamDutyRecord['role'];
  roomId: string | null;
  roomName: string | null;
  /** The classes seated in the room (empty for a reserve). */
  classIds: string[];
}

const conflict = (code: DutyConflictCode, text: string): DutyConflictDto => ({ code, severity: DUTY_CONFLICT_SEVERITY[code], text });

/** The conflicts of a person in a slot, for a hand assignment and for the roster. `dropped`: the duty's room is not in the sitting's rooms any more. */
export function conflictsOf(db: MockDb, school: SchoolRecord, e: ExamRecord, st: StaffRecord, slot: DutySlot, o: { nonTeaching: boolean; exceptDutyId?: string; dropped?: boolean }): DutyConflictDto[] {
  const out: DutyConflictDto[] = [];
  const name = staffName(db, st);
  if (!isTeaching(db, st) && !o.nonTeaching) out.push(conflict('not_teacher', SEATING_TEXTS.dutyNotTeacher(name)));
  const away = awayReason(db, st, slot.date);
  if (away) out.push(conflict('on_leave', SEATING_TEXTS.dutyAway(name, shortDate(slot.date))));
  if (slot.role === 'invigilator' && slot.roomId) {
    const status = roomStatusOf(db, school.id, slot.roomId);
    if (status !== 'ok') out.push(conflict('room_closed', SEATING_TEXTS.dutyRoomClosed(slot.roomName ?? 'The room')));
    if (o.dropped) out.push(conflict('room_dropped', SEATING_TEXTS.dutyRoomDropped(slot.roomName ?? 'The room')));
    const taught = taughtClassIds(db, e, st.id, slot.classIds, slot.date);
    if (taught.length > 0) out.push(conflict('teaches_class', SEATING_TEXTS.dutyTeaches(name, classesTextOf(db, e, taught))));
  }
  const others = db.examDuties.filter((d) => d.schoolId === school.id && d.status === 'assigned' && d.staffId === st.id && d.date === slot.date && d.id !== o.exceptDutyId);
  const clash = others.find((d) => timesOverlap(d.start, d.end, slot.start, slot.end));
  if (clash) out.push(conflict('double_booked', SEATING_TEXTS.dutyDoubleBooked(name, dutyWhereText(clash.date, clash.start, clash.roomName ?? (clash.role === 'reserve' ? 'Reserve' : null)))));
  const sittings = new Set(others.map((d) => `${d.examId}:${d.sittingKey}`));
  sittings.add(`${e.id}:${slot.sittingKey}`);
  if (sittings.size >= DUTY_SITTINGS_DAY_WARN) out.push(conflict('many_in_day', SEATING_TEXTS.dutyManyInDay(name, sittings.size)));
  return out;
}

/** Duties of a person: in this exam, and on a date across all exams (the load the fair spread counts). */
export function loadOf(db: MockDb, examId: string, staffId: string, date: string): { inExam: number; thatDay: number } {
  let inExam = 0;
  let thatDay = 0;
  for (const d of db.examDuties) {
    if (d.status !== 'assigned' || d.staffId !== staffId) continue;
    if (d.examId === examId) inExam += 1;
    if (d.date === date) thatDay += 1;
  }
  return { inExam, thatDay };
}

/* ---------- messages ---------- */

export const personOfStaff = (db: MockDb, st: StaffRecord | undefined) => (st ? db.people.find((p) => p.id === st.personId) : undefined);

export function tellDutyPerson(db: MockDb, staffId: string | null | undefined, text: string): void {
  tellStaff(personOfStaff(db, staffOf(db, staffId)), text);
}

export const dutyTimeText = (d: Pick<ExamDutyRecord, 'date' | 'start' | 'end'>): string => dutyWhenText(d.date, d.start, d.end);

/** The text of the notice a teacher gets for a duty (section 7). */
export function dutyNoticeText(db: MockDb, e: ExamRecord, d: ExamDutyRecord, classIds: readonly string[]): string {
  const when = dutyTimeText(d);
  return d.role === 'reserve' ? SEATING_TEXTS.dutyReserveMessage(when) : SEATING_TEXTS.dutyMessage(when, d.roomName ?? 'the room', classesShortOf(db, e, classIds));
}

/** The class ids seated in the room of a duty at the time of reading (from the sitting's rooms). */
export function roomClassIds(rooms: SittingRooms | undefined, d: Pick<ExamDutyRecord, 'roomId'>): string[] {
  return d.roomId ? rooms?.rooms.find((r) => r.roomId === d.roomId)?.classIds ?? [] : [];
}

/* ---------- Flow 13e On duty entries (DU10) ---------- */

const entryKey = (examId: string, date: string, staffId: string): string => `${examId}:${date}:${staffId}`;

/** The slot labels of the person's published timetable that overlap the union of the duty times of the date; 'day' when the person has no timetable. */
function periodsFor(db: MockDb, school: SchoolRecord, staffId: string, date: string, times: readonly { start: string; end: string }[]): 'day' | string[] {
  const all = publishedCells(db, school, date).filter((c) => c.staffId === staffId);
  if (all.length === 0) return 'day';
  const day = ttDayOf(date);
  const labels = new Set<string>();
  for (const c of all) {
    if (c.day !== day) continue;
    if (times.some((t) => c.start < toMin(t.end) && toMin(t.start) < c.end)) labels.add(c.slot);
  }
  return [...labels].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

const covers = (entry: OnDutyEntryRecord, periods: 'day' | string[]): boolean => entry.periods === 'day' || (periods !== 'day' && periods.every((p) => (entry.periods as string[]).includes(p)));

/**
 * One On duty entry of kind Exam duty for the invigilator duties of a person and date that are published. It is removed when the last of them goes.
 * A person who already has a manual entry for those periods gets no second one (the duty links to it). Returns 1 when an entry was made or changed.
 */
export function syncOnDuty(db: MockDb, school: SchoolRecord, e: ExamRecord, staffId: string, date: string, now: number, by: string): number {
  const key = entryKey(e.id, date, staffId);
  const own = db.onDutyEntries.find((o) => o.examDutyKey === key && !o.removedAt);
  const duties = db.examDuties.filter((d) => d.examId === e.id && d.date === date && d.staffId === staffId && d.status === 'assigned' && d.role === 'invigilator' && !!d.publishedAt);
  const st = staffOf(db, staffId);
  const link = (entryId: string | undefined): void => {
    for (const d of db.examDuties) {
      if (d.examId !== e.id || d.date !== date || d.staffId !== staffId || d.role !== 'invigilator') continue;
      if (entryId) d.onDutyId = entryId;
      else delete d.onDutyId;
    }
  };
  if (duties.length === 0 || !st || !isTeaching(db, st)) {
    if (own) own.removedAt = now;
    link(undefined);
    return 0;
  }
  const periods = periodsFor(db, school, staffId, date, duties);
  if (periods !== 'day' && periods.length === 0) {
    if (own) own.removedAt = now;
    link(undefined);
    return 0;
  }
  const manual = db.onDutyEntries.find((o) => o.schoolId === school.id && o.staffId === staffId && !o.removedAt && !o.examDutyKey && o.from <= date && date <= o.to && covers(o, periods));
  if (manual) {
    if (own) own.removedAt = now;
    link(manual.id);
    return 0;
  }
  const rooms = [...new Set(duties.map((d) => d.roomName ?? ''))].filter(Boolean);
  const reason = SEATING_TEXTS.onDutyReason(e.name, rooms.join(', '));
  if (own) {
    const same = JSON.stringify(own.periods) === JSON.stringify(periods) && own.reason === reason;
    own.periods = periods;
    own.reason = reason;
    link(own.id);
    return same ? 0 : 1;
  }
  const entry: OnDutyEntryRecord = { id: id('dty'), schoolId: school.id, staffId, from: date, to: date, periods, kind: 'Exam duty', reason, by, at: now, examDutyKey: key, examId: e.id };
  db.onDutyEntries.push(entry);
  link(entry.id);
  return 1;
}

/* ---------- reconcile (DU9) ---------- */

/**
 * At every read and after a date sheet write: a duty of a sitting that vanished is cancelled; a sitting that moved its end time updates the duty (and
 * tells a published person); a person who is now away makes the duty Unfilled and tells the exam cell once. Each fact is acted on once because the row
 * that carried it changes.
 */
export function reconcileDuties(db: MockDb, school: SchoolRecord, e: ExamRecord, now: number, today: string): void {
  const sittings = new Map(sittingsOf(e, now).map((s) => [s.key, s]));
  const touched = new Map<string, { staffId: string; date: string }>();
  const touch = (staffId: string | null | undefined, date: string): void => {
    if (staffId) touched.set(`${staffId}:${date}`, { staffId, date });
  };
  const rooms = new Map<string, SittingRooms>();
  const roomsOfSitting = (s: Sitting): SittingRooms => {
    let r = rooms.get(s.key);
    if (!r) {
      r = dutyRoomsOf(db, e, s, peopleOf(db, e, s));
      rooms.set(s.key, r);
    }
    return r;
  };
  for (const d of [...liveDuties(db, e.id)]) {
    const s = sittings.get(d.sittingKey);
    if (!s) {
      retireDuty(d, now, 'Sitting moved');
      pushEvent(db, e, 'Campusly', `Duty cancelled: the sitting of ${shortDate(d.date)} ${d.start} moved${d.staffId ? ` (${staffName(db, staffOf(db, d.staffId) as StaffRecord)})` : ''}`, 'history', now);
      if (d.staffId && d.publishedAt) {
        const text = SEATING_TEXTS.dutyCancelledMessage(dutyTimeText(d), d.roomName ?? 'reserve');
        tellDutyPerson(db, d.staffId, text);
        pushEvent(db, e, 'Campusly', text, 'notice', now, { staffId: d.staffId });
      }
      touch(d.staffId, d.date);
      continue;
    }
    if (s.over) continue;
    if (d.end !== s.end || d.start !== s.start) {
      const earlier = dutyTimeText(d);
      d.start = s.start;
      d.end = s.end;
      d.updatedAt = now;
      if (d.staffId && d.publishedAt) {
        d.changedFrom = { text: earlier, at: now };
        const text = d.role === 'reserve' ? SEATING_TEXTS.dutyReserveMessage(dutyTimeText(d)) : SEATING_TEXTS.dutyChangedMessage(dutyTimeText(d), d.roomName ?? 'the room', classesShortOf(db, e, roomClassIds(roomsOfSitting(s), d)), earlier);
        tellDutyPerson(db, d.staffId, text);
        pushEvent(db, e, 'Campusly', text, 'notice', now, { staffId: d.staffId });
      }
      touch(d.staffId, d.date);
    }
    const st = d.status === 'assigned' ? staffOf(db, d.staffId) : undefined;
    const reason = st ? awayReason(db, st, d.date) : null;
    if (st && reason) {
      const name = staffName(db, st);
      const next = newDuty(db, e, s, { role: d.role, roomId: d.roomId, roomName: d.roomName, by: 'Campusly', now, replacesId: d.id });
      retireDuty(d, now, `${name} ${reason === 'is on leave' ? 'is on leave' : reason}`, next.id);
      pushEvent(db, e, 'Campusly', `Duty fell empty: ${name} ${reason}`, 'history', now);
      const alert = SEATING_TEXTS.dutyUnfilledAlert(name, shortDate(d.date), d.roomName ?? 'the reserve duty');
      for (const p of examCellPersons(db, school, e.groupId, today)) tellStaff(p, alert);
      touch(st.id, d.date);
    }
  }
  for (const t of touched.values()) syncOnDuty(db, school, e, t.staffId, t.date, now, 'Campusly');
}
