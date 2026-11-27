/**
 * Flow 15a-3: seating planner and invigilation. Constants, types, labels, limits, the error table and the fixed sentences that the screens a15 to a18
 * and the mock server share. Written with the contract; nothing here computes except the one tiny key function. The pure rules (who sits in a sitting,
 * the room fill, the fair spread of duties, roll ranges, the conflicts of a duty) are added by the backend of this part in this file, next to these
 * constants, with `src/domain/examSeating.test.ts`.
 * Brief: docs/flows/15-exams-marks-results/0-requirements-15a-exams-datesheets.md (3.9, 4 R30 to R33, section 22 "15a-3 contract").
 */
import { shortDate } from './calendar';
import { csvOf, dayShort, fromMin, reportingFor, toMin } from './examSchedule';
import type { MixMode, SeatMode } from './exams';

/* ---------- sittings ---------- */

/**
 * A sitting is a group of dated papers of ONE exam with the same date and overlapping times (3.9). Its key is the date and the start of the earliest
 * paper of the group: `2026-11-02_0900`. The key is derived at every read from the date sheets (nothing stores a sitting), so a moved paper makes a
 * new key; plans and duties that no longer match a sitting are reconciled (SE11, DU9).
 */
export const SITTING_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}_([01]\d|2[0-3])[0-5]\d$/;
export const sittingKeyOf = (date: string, start: string): string => `${date}_${start.replace(':', '')}`;

/* ---------- seating plan ---------- */

/** The layout of a room: seats are numbered 1 to the capacity row by row, this many to a row (SE5). `room_only` mode shows no seat number. */
export const SEATS_PER_ROW = 6;
/** A plan uses at most this many rooms. */
export const ROOMS_PER_PLAN_MAX = 40;
/** One request of manual moves changes at most this many students. */
export const SEAT_MOVES_MAX = 100;
/** The plan log keeps the last lines only (summaries, not old seat maps: the storage budget). */
export const PLAN_LOG_MAX = 30;

export const PLAN_STATUSES = ['draft', 'final'] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];
export const PLAN_STATUS_LABELS: Record<PlanStatus, string> = { draft: 'Draft', final: 'Final' };

/** What a sitting shows on the board: no plan yet, a Draft, a Final plan, or a plan that no longer matches the date sheet or the students (SE11). */
export const SITTING_PLAN_STATES = ['none', 'draft', 'final', 'stale'] as const;
export type SittingPlanState = (typeof SITTING_PLAN_STATES)[number];
export const SITTING_PLAN_STATE_LABELS: Record<SittingPlanState, string> = { none: 'No plan', draft: 'Draft', final: 'Final', stale: 'Needs a new plan' };

/** A room of a plan: usable, closed after the plan was made (Flow 6 room status), or deleted. */
export const SEATING_ROOM_STATUSES = ['ok', 'closed', 'missing'] as const;
export type SeatingRoomStatus = (typeof SEATING_ROOM_STATUSES)[number];

export const SEATING_LOG_KINDS = ['generated', 'regenerated', 'moved', 'room_replaced', 'final'] as const;
export type SeatingLogKind = (typeof SEATING_LOG_KINDS)[number];

/** Printable pages of a18: the room list (names, kept inside), the door notice (large type, roll ranges, no names) and the duty roster (A4). */
export const SEATING_PRINT_KINDS = ['room_list', 'door_notice', 'roster'] as const;
export type SeatingPrintKind = (typeof SEATING_PRINT_KINDS)[number];
export const SEATING_PRINT_KIND_LABELS: Record<SeatingPrintKind, string> = { room_list: 'Room lists', door_notice: 'Door notices', roster: 'Invigilation roster' };

/** Who sees which part of a15: the exam cell and the office see everything; a class teacher sees the seats of the own division only. */
export const SEATING_SCOPES = ['all', 'own_division'] as const;
export type SeatingScope = (typeof SEATING_SCOPES)[number];

/* ---------- invigilation duties ---------- */

export const DUTY_ROLES = ['invigilator', 'reserve'] as const;
export type DutyRole = (typeof DUTY_ROLES)[number];
export const DUTY_ROLE_LABELS: Record<DutyRole, string> = { invigilator: 'Invigilator', reserve: 'Reserve' };

/** `replaced` rows are history only: the person who was replaced. The roster lists `assigned` and `unfilled` rows (DU8). */
export const DUTY_STATUSES = ['assigned', 'unfilled', 'replaced'] as const;
export type DutyStatus = (typeof DUTY_STATUSES)[number];
export const DUTY_STATUS_LABELS: Record<DutyStatus, string> = { assigned: 'Assigned', unfilled: 'Unfilled', replaced: 'Replaced' };

/**
 * What can be wrong with a duty. `warning` ones need a confirmation on a hand assignment (409 `DUTY_WARNINGS`); `error` ones refuse it.
 * `teaches_class` (R30), `double_booked` (another duty in an overlapping time), `many_in_day` (3 or more sittings in one day, DU5): warnings.
 * `on_leave` (approved leave or on duty that date), `not_teacher` (non-teaching staff while the setting is off), `room_closed`, `room_dropped`
 * (the duty's room is no longer in the plan): errors on a hand assignment; on a stored duty they are the conflicts the roster lists (DU9).
 */
export const DUTY_CONFLICT_CODES = ['teaches_class', 'double_booked', 'many_in_day', 'on_leave', 'not_teacher', 'room_closed', 'room_dropped'] as const;
export type DutyConflictCode = (typeof DUTY_CONFLICT_CODES)[number];
export const DUTY_CONFLICT_SEVERITY: Record<DutyConflictCode, 'warning' | 'error'> = {
  teaches_class: 'warning',
  double_booked: 'warning',
  many_in_day: 'warning',
  on_leave: 'error',
  not_teacher: 'error',
  room_closed: 'error',
  room_dropped: 'error',
};

/** Where the rooms of a sitting's duties come from: the seating plan of the sitting, or (no plan) the own classroom of each division (DU2). */
export const DUTY_ROOM_SOURCES = ['plan', 'classrooms'] as const;
export type DutyRoomSource = (typeof DUTY_ROOM_SOURCES)[number];

/** `fill` creates the missing duties and fills the Unfilled ones, keeping everything assigned; `redo` replaces every duty of the sitting (needs a confirmation once any is published). */
export const DUTY_GENERATE_MODES = ['fill', 'redo'] as const;
export type DutyGenerateMode = (typeof DUTY_GENERATE_MODES)[number];

export const RESERVES_MIN = 0;
export const RESERVES_MAX = 3;
export const RESERVES_DEFAULT = 1;
/** A warning (not a block) when a teacher has this many sittings on one day. */
export const DUTY_SITTINGS_DAY_WARN = 3;
/** A room has at most this many invigilators (the setting's upper limit, `INVIGILATORS_MAX` of 15a-1). */
export const DUTIES_PER_ROOM_MAX = 4;
export const DUTY_REASON_MAX = 200;
/** A published duty that changed shows its "Changed" note on the teacher's page for this many days. */
export const DUTY_CHANGE_NOTE_DAYS = 14;
export const DUTY_HISTORY_SHOWN = 30;
/** The candidates list of a hand assignment shows at most this many people. */
export const DUTY_CANDIDATES_MAX = 200;
/** "My exam duties": the past list shows the last this many duties. */
export const MY_DUTIES_PAST_SHOWN = 20;

/* ---------- error codes (the mock and the pages say the same sentence) ---------- */

/** Every code of the 15a-3 endpoints with its HTTP status. The message is the default sentence; a handler may add `fields` and `details`. */
export const SEATING_ERRORS = {
  NOT_ALLOWED: { status: 403, message: 'You cannot see this page.' },
  OUT_OF_SCOPE: { status: 403, message: 'This class is outside your section.' },
  READ_ONLY: { status: 403, message: 'You can read this page but not change it.' },
  NOT_FOUND: { status: 404, message: 'We could not find that.' },
  VALIDATION_ERROR: { status: 400, message: 'Check the highlighted fields.' },
  YEAR_CLOSED: { status: 409, message: 'This school year is closed. Seating and duties are read-only.' },
  YEAR_NOT_CURRENT: { status: 409, message: 'Duties can be published only in the Current year.' },
  SITTING_NOT_FOUND: { status: 404, message: 'This sitting no longer exists. The date sheet may have changed.' },
  SITTING_OVER: { status: 409, message: 'This sitting is over. It cannot change.' },
  NO_STUDENTS: { status: 409, message: 'No student sits in this sitting.' },
  CONFIRM_REQUIRED: { status: 409, message: 'Confirm to continue.' },
  /* seating */
  NOT_ENOUGH_SEATS: { status: 409, message: 'There are not enough seats.' },
  ROOM_CLOSED: { status: 409, message: 'This room is not available.' },
  ROOM_BUSY: { status: 409, message: 'This room is used by another sitting at the same time.' },
  ROOM_NOT_FOUND: { status: 404, message: 'We could not find that room.' },
  SEAT_TAKEN: { status: 409, message: 'That seat is taken.' },
  SEAT_RANGE: { status: 400, message: 'That seat is not in the room.' },
  ROOM_FULL: { status: 409, message: 'That room is full.' },
  NOT_IN_SITTING: { status: 400, message: 'That student does not sit in this sitting.' },
  MIX_LIMIT: { status: 409, message: 'This puts more classes in a room than the rule allows.' },
  NO_PLAN: { status: 409, message: 'There is no seating plan for this sitting yet.' },
  ALREADY_FINAL: { status: 409, message: 'This plan is already final.' },
  UNSEATED: { status: 409, message: 'Some students have no seat yet.' },
  PLAN_STALE: { status: 409, message: 'The date sheet or the students changed after this plan was made. Make a new plan first.' },
  /* duties */
  NO_SITTINGS: { status: 409, message: 'No paper has a date, a start time and an end time yet.' },
  NO_ROOMS: { status: 409, message: 'No room is known for this sitting. Make the seating plan first or give the divisions a room.' },
  DUTY_WARNINGS: { status: 409, message: 'Check this duty before you confirm.' },
  STAFF_AWAY: { status: 409, message: 'This person is on leave or on duty on that date.' },
  NOT_A_TEACHER: { status: 400, message: 'Only teachers can invigilate. Exam settings can allow non-teaching staff.' },
  SAME_STAFF: { status: 400, message: 'This person already has this duty.' },
  DUTY_NOT_FOUND: { status: 404, message: 'We could not find that duty.' },
  LAST_INVIGILATOR: { status: 409, message: 'A room keeps at least one invigilator.' },
  NOTHING_TO_PUBLISH: { status: 409, message: 'There is nothing new to publish.' },
  UNFILLED: { status: 409, message: 'Some duties are still unfilled.' },
} as const;
export type SeatingErrorCode = keyof typeof SEATING_ERRORS;

/* ---------- fixed sentences ---------- */

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

export const SEATING_TEXTS = {
  denied: 'You cannot see this page.',
  noSittings: 'No paper has a date, a start time and an end time yet. Make the date sheet first.',
  internalNoSittings: 'An internal assessment has no sittings.',
  noExam: 'No exam has dated papers yet.',
  noPlan: 'No seating plan for this sitting yet.',
  draftNote: 'This plan is a draft. Families see a room and a seat only after it is Final.',
  finalNote: 'This plan is final. The room and seat are on the hall tickets.',
  roomClosed: 'Room not available',
  roomMissing: 'This room no longer exists',
  sittingOver: 'This sitting is over. It cannot change.',
  yearClosed: (year: string): string => `${year} is closed. Seating and duties are read-only.`,
  trusteeNone: 'Trustees can read exams but not seating or duties.',
  classTeacherOwn: 'You see the seats of your own division.',
  roleRead: 'Only the exam cell can change seating and duties.',
  noStudentsInSitting: 'No student sits in this sitting.',
  draftSheet: (cls: string): string => `The date sheet of ${cls} is a draft. This sitting may change.`,
  shortBy: (n: number): string => `${n} ${plural(n, 'seat is', 'seats are')} short.`,
  shortOffer: 'Add rooms, or allow three classes in a room.',
  unseated: (n: number): string => `${n} ${plural(n, 'student has', 'students have')} no seat.`,
  staleRoster: (cls: string, n: number): string => `${cls} has ${n} ${plural(n, 'student', 'students')} not in this plan.`,
  staleLeft: (n: number): string => `${n} ${plural(n, 'student has', 'students have')} left. Their seats are free.`,
  staleDates: 'The date sheet moved a paper of this sitting after the plan was made.',
  regenerateConfirm: 'Make a new plan? The old plan is replaced; its summary stays in the log.',
  finalEditConfirm: (n: number): string => `${n} ${plural(n, 'hall ticket carries', 'hall tickets carry')} a seat. The ${plural(n, 'family is', 'families are')} told when a seat changes. Continue?`,
  finalDone: (rooms: number, students: number): string => `The plan is final: ${students} ${plural(students, 'student', 'students')} in ${rooms} ${plural(rooms, 'room', 'rooms')}.`,
  noDutyRoom: 'No room for duties yet',
  dutyOver: 'This sitting is over. Duties cannot change.',
  unfilledDuty: 'Unfilled',
  dutyAway: (name: string, date: string): string => `${name} is on leave or on duty on ${date}.`,
  dutyTeaches: (name: string, classes: string): string => `${name} teaches ${classes}, which sits in this room.`,
  dutyDoubleBooked: (name: string, where: string): string => `${name} already has a duty at this time (${where}).`,
  dutyManyInDay: (name: string, n: number): string => `${name} would have ${n} sittings on this day.`,
  dutyNotTeacher: (name: string): string => `${name} is not a teacher. Exam settings must allow non-teaching staff.`,
  dutyRoomClosed: (room: string): string => `${room} is not available.`,
  dutyRoomDropped: (room: string): string => `${room} is not in the seating plan any more.`,
  publishDone: (duties: number, teachers: number): string => `${duties} ${plural(duties, 'duty', 'duties')} published. ${teachers} ${plural(teachers, 'teacher is', 'teachers are')} told.`,
  nothingToPublish: 'There is nothing new to publish.',
  myNoDuties: 'You have no exam duties.',
  myNoneYet: 'No exam duties have been published for you yet.',
  myCovered: 'Your periods in this time are covered from the proxy board.',
  spreadLine: (min: number, max: number): string => (min === max ? `Every teacher has ${max} ${plural(max, 'duty', 'duties')}.` : `Most duties for one teacher: ${max}. Fewest: ${min}.`),
  /** The notice a teacher gets (section 7). `when` is "2 Nov, 09:00 to 12:00", `classes` is "Classes 7 and 9". Staff get it as an SMS through the outbox. */
  dutyMessage: (when: string, room: string, classes: string): string => `Invigilation: ${when}, ${room}, ${classes}.`,
  dutyReserveMessage: (when: string): string => `Reserve invigilator: ${when}.`,
  dutyChangedMessage: (when: string, room: string, classes: string, earlier: string): string => `Invigilation: ${when}, ${room}, ${classes}. Earlier: ${earlier}.`,
  dutyCancelledMessage: (when: string, room: string): string => `Invigilation on ${when} (${room}) is cancelled.`,
  dutyReminderMessage: (time: string, room: string): string => `Reminder: invigilation tomorrow, ${time}, ${room}.`,
  /** To the exam cell when a published or assigned duty falls empty because the person is away (DU9). */
  dutyUnfilledAlert: (name: string, date: string, room: string): string => `${name} is on leave on ${date}. The invigilation duty in ${room} is unfilled.`,
  /** The reason text of the On duty entry (Flow 13e screen 22) that a published duty creates. */
  onDutyReason: (exam: string, room: string): string => `Invigilation: ${exam}, ${room}`,
  /** The line of the Remove refusal on the 13e On duty list for an entry made by an exam duty. */
  onDutyManaged: 'This entry comes from an exam duty. Change the duty in Exams.',
} as const;

/** The setting values a plan is made with, shown on a15 so the exam cell sees which rule applies (Exam settings, a6). */
export interface SeatingRuleValues {
  seatMode: SeatMode;
  mixMode: MixMode;
  invigilators: number;
  nonTeachingInvigilate: boolean;
}

/* =====================================================================================================================
 * The pure rules of seating and invigilation (added by the 15a-3 backend). No database here: the mock server
 * (`src/mock/examSeating*.ts`, `examDuty*.ts`) and the tests share these functions.
 * ===================================================================================================================== */

/* ---------- sittings (SE1) ---------- */

export interface SittingPaperFact {
  paperId: string;
  classId: string;
  date: string;
  start: string;
  end: string;
}

export interface SittingGroup {
  key: string;
  date: string;
  start: string;
  end: string;
  paperIds: string[];
  classIds: string[];
}

/** Do two time ranges of one day overlap? A paper that ends when the next starts does not overlap it. */
export const timesOverlap = (aStart: string, aEnd: string, bStart: string, bEnd: string): boolean => toMin(aStart) < toMin(bEnd) && toMin(bStart) < toMin(aEnd);

/** Groups the dated papers of one exam by date and overlapping time (a chain of overlaps is one group), earliest first (SE1). */
export function groupSittings(papers: readonly SittingPaperFact[]): SittingGroup[] {
  const sorted = [...papers].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.paperId.localeCompare(b.paperId));
  const out: SittingGroup[] = [];
  let cur: SittingGroup | null = null;
  for (const p of sorted) {
    if (cur && cur.date === p.date && toMin(p.start) < toMin(cur.end)) {
      cur.paperIds.push(p.paperId);
      if (!cur.classIds.includes(p.classId)) cur.classIds.push(p.classId);
      if (toMin(p.end) > toMin(cur.end)) cur.end = p.end;
      continue;
    }
    cur = { key: sittingKeyOf(p.date, p.start), date: p.date, start: p.start, end: p.end, paperIds: [p.paperId], classIds: [p.classId] };
    out.push(cur);
  }
  return out;
}

/** A sitting is over when its date is before today, or today and its end has passed. `now` is the school date and time (`HH:MM`). */
export const sittingIsOver = (date: string, end: string, now: { date: string; time: string }): boolean => date < now.date || (date === now.date && toMin(end) <= toMin(now.time));

/* ---------- texts ---------- */

export const sittingTimeText = (start: string, end: string): string => `${start} to ${end}`;
/** "2 Nov, 09:00 to 12:00" (the notice a teacher gets). */
export const dutyWhenText = (date: string, start: string, end: string): string => `${shortDate(date)}, ${sittingTimeText(start, end)}`;
/** "Mon 2 Nov, 09:00, Room 7-B" (the conflict list). */
export const dutyWhereText = (date: string, start: string, room: string | null): string => `${dayShort(date)} ${shortDate(date)}, ${start}${room ? `, ${room}` : ''}`;
/** "Room 7-B, seat 23", or the room alone in `room_only` mode (SE9). */
export const seatTextOf = (roomName: string, seatNo: number | null): string => (seatNo === null ? roomName : `${roomName}, seat ${seatNo}`);
/** "Class 7", "Class 7 and Class 9", "Class 6, Class 7 and Class 8". */
export function joinAnd(list: readonly string[]): string {
  if (list.length <= 1) return list.join('');
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1] as string}`;
}
/** "Classes 7 and 9" for the short notices; labels that are not "Class n" are joined as they are. */
export function classesShort(labels: readonly string[]): string {
  const nums = labels.map((l) => /^Class (\S+)$/.exec(l)?.[1]);
  if (labels.length > 0 && nums.every((n) => !!n)) return `${labels.length === 1 ? 'Class' : 'Classes'} ${joinAnd(nums as string[])}`;
  return joinAnd(labels);
}
/** The time to report: the start minus the school's reporting minutes. */
export const reportByOf = (start: string, minutes: number): string => reportingFor(start, minutes);

/* ---------- seats (SE5) ---------- */

/** 1-based row and column of seat `n` in a room that has `perRow` seats to a row. */
export const seatPosition = (n: number, perRow: number = SEATS_PER_ROW): { row: number; col: number } => ({ row: Math.ceil(n / perRow), col: ((n - 1) % perRow) + 1 });

/** How many classes (own classroom mode: divisions) one room may hold under the mix rule. */
export const mixLimitOf = (mix: MixMode): number => (mix === 'three_classes' ? 3 : mix === 'two_classes' ? 2 : 1);

/** The number the mix rule counts in a room: classes, or divisions in `own_classroom` mode (SD4). */
export function roomMixCount(mix: MixMode, members: readonly { classId: string; divisionId: string }[]): number {
  return new Set(members.map((m) => (mix === 'own_classroom' ? m.divisionId : m.classId))).size;
}

/** "1 to 12, 25 to 36": consecutive rolls compress, single rolls stand alone, missing rolls are skipped. */
export function rollRanges(rolls: readonly (number | null | undefined)[]): string {
  const sorted = [...new Set(rolls.filter((r): r is number => typeof r === 'number'))].sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && (sorted[j + 1] as number) === (sorted[j] as number) + 1) j += 1;
    parts.push(j > i ? `${sorted[i] as number} to ${sorted[j] as number}` : String(sorted[i] as number));
    i = j + 1;
  }
  return parts.join(', ');
}

/* ---------- the room fill (SE4 to SE7) ---------- */

export interface PlanStudent {
  id: string;
  classId: string;
  divisionId: string;
  /** Position of the class in the school order (class index). */
  classRank: number;
  /** Division name, compared as text ("A" before "B"). */
  divisionName: string;
  roll: number | null;
  name: string;
}

export interface PlanRoomInput {
  id: string;
  capacity: number;
  /** The divisions whose own room this is. */
  homeOf: readonly string[];
}

export interface PlanBuildInput {
  students: readonly PlanStudent[];
  /** Rooms in the order they fill. */
  rooms: readonly PlanRoomInput[];
  mixMode: MixMode;
  seatMode: SeatMode;
  perRow?: number;
}

export interface PlanBuiltRoom {
  roomId: string;
  /** `[studentId, seatNo]`, in seat order (in `room_only` mode `seatNo` is null and the order is class, division, roll). */
  seats: [string, number | null][];
}

export interface PlanBuildResult {
  rooms: PlanBuiltRoom[];
  /** Students who found no seat: the chosen rooms are too small (SE7). */
  unplaced: string[];
  /** `own_classroom`: a division that is bigger than its room puts the extra students in another room. */
  overflow: { divisionId: string; count: number; roomId: string }[];
}

/** The order students take seats in: class, division, roll number, then name (SE5). */
export function orderStudents<T extends Pick<PlanStudent, 'classRank' | 'divisionName' | 'roll' | 'name' | 'id'>>(students: readonly T[]): T[] {
  return [...students].sort((a, b) => a.classRank - b.classRank || a.divisionName.localeCompare(b.divisionName) || (a.roll ?? 99_999) - (b.roll ?? 99_999) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/** The seat numbers of a room that belong to class `ci` of `k` classes sharing it in alternate rows (class A on rows 1, 3, 5, class B on rows 2, 4, 6). */
export function rowSeats(capacity: number, k: number, ci: number, perRow: number = SEATS_PER_ROW): number[] {
  const out: number[] = [];
  for (let n = 1; n <= capacity; n++) if ((seatPosition(n, perRow).row - 1) % k === ci) out.push(n);
  return out;
}

function finishRoom(roomId: string, placed: { id: string; seat: number; rank: PlanStudent }[], seatMode: SeatMode): PlanBuiltRoom {
  if (seatMode === 'room_only') {
    const ordered = orderStudents(placed.map((p) => p.rank));
    return { roomId, seats: ordered.map((s): [string, number | null] => [s.id, null]) };
  }
  return { roomId, seats: [...placed].sort((a, b) => a.seat - b.seat).map((p): [string, number | null] => [p.id, p.seat]) };
}

/** Rooms fill in order; each room takes up to `limit` classes, in alternate rows; a class that runs out leaves its rows to the others (SE4, SE5, SE6). */
function fillMixed(i: PlanBuildInput, limit: number): PlanBuildResult {
  const perRow = i.perRow ?? SEATS_PER_ROW;
  const queues = new Map<string, PlanStudent[]>();
  for (const s of orderStudents(i.students)) {
    const q = queues.get(s.classId);
    if (q) q.push(s);
    else queues.set(s.classId, [s]);
  }
  const classOrder = [...queues.keys()];
  const rooms: PlanBuiltRoom[] = [];
  for (const room of i.rooms) {
    const active = classOrder.filter((c) => (queues.get(c) as PlanStudent[]).length > 0).slice(0, limit);
    if (active.length === 0) break;
    if (room.capacity < 1) continue;
    const placed: { id: string; seat: number; rank: PlanStudent }[] = [];
    if (active.length === 1) {
      const q = queues.get(active[0] as string) as PlanStudent[];
      for (let n = 1; n <= room.capacity && q.length > 0; n++) {
        const s = q.shift() as PlanStudent;
        placed.push({ id: s.id, seat: n, rank: s });
      }
    } else {
      const used = new Set<number>();
      active.forEach((c, ci) => {
        const q = queues.get(c) as PlanStudent[];
        for (const n of rowSeats(room.capacity, active.length, ci, perRow)) {
          if (q.length === 0) break;
          const s = q.shift() as PlanStudent;
          placed.push({ id: s.id, seat: n, rank: s });
          used.add(n);
        }
      });
      for (let n = 1; n <= room.capacity; n++) {
        if (used.has(n)) continue;
        const c = active.find((v) => (queues.get(v) as PlanStudent[]).length > 0);
        if (!c) break;
        const s = (queues.get(c) as PlanStudent[]).shift() as PlanStudent;
        placed.push({ id: s.id, seat: n, rank: s });
      }
    }
    rooms.push(finishRoom(room.id, placed, i.seatMode));
  }
  return { rooms, unplaced: classOrder.flatMap((c) => (queues.get(c) as PlanStudent[]).map((s) => s.id)), overflow: [] };
}

/** `own_classroom`: every division sits in the room of the division; a division without a usable room takes the next free one; the extra students of a division that is bigger than its room go to one other room (SE6). */
function fillOwn(i: PlanBuildInput): PlanBuildResult {
  const divisions: { id: string; students: PlanStudent[] }[] = [];
  for (const s of orderStudents(i.students)) {
    const last = divisions[divisions.length - 1];
    if (last && last.id === s.divisionId) last.students.push(s);
    else divisions.push({ id: s.divisionId, students: [s] });
  }
  const used = new Set<string>();
  const byRoom = new Map<string, PlanStudent[]>();
  const overflow: PlanBuildResult['overflow'] = [];
  const leftovers: { id: string; students: PlanStudent[]; extra: boolean }[] = [];
  for (const d of divisions) {
    const home = i.rooms.find((r) => r.capacity > 0 && r.homeOf.includes(d.id) && !used.has(r.id));
    if (!home) {
      leftovers.push({ id: d.id, students: d.students, extra: false });
      continue;
    }
    used.add(home.id);
    byRoom.set(home.id, d.students.slice(0, home.capacity));
    const rest = d.students.slice(home.capacity);
    if (rest.length > 0) leftovers.push({ id: d.id, students: rest, extra: true });
  }
  const unplaced: string[] = [];
  for (const l of leftovers) {
    let rest = l.students;
    while (rest.length > 0) {
      const room = i.rooms.find((r) => r.capacity > 0 && !used.has(r.id));
      if (!room) {
        unplaced.push(...rest.map((s) => s.id));
        break;
      }
      used.add(room.id);
      byRoom.set(room.id, rest.slice(0, room.capacity));
      if (l.extra) overflow.push({ divisionId: l.id, count: Math.min(rest.length, room.capacity), roomId: room.id });
      rest = rest.slice(room.capacity);
    }
  }
  const rooms: PlanBuiltRoom[] = [];
  for (const room of i.rooms) {
    const list = byRoom.get(room.id);
    if (!list || list.length === 0) continue;
    rooms.push(finishRoom(room.id, list.map((s, n) => ({ id: s.id, seat: n + 1, rank: s })), i.seatMode));
  }
  return { rooms, unplaced, overflow };
}

/** Makes a plan: who sits where. Pure: the same input gives the same plan. */
export function buildPlan(i: PlanBuildInput): PlanBuildResult {
  return i.mixMode === 'own_classroom' ? fillOwn(i) : fillMixed(i, mixLimitOf(i.mixMode));
}

/* ---------- the fair spread of duties (DU5) ---------- */

export interface DutyPickFacts {
  staffId: string;
  name: string;
  /** Duties already in this exam, counting duties kept and made earlier in the run. */
  inExam: number;
  /** Duties already on the date of the sitting. */
  thatDay: number;
}

/** Fewest duties in the exam, then fewest that day, then the name. */
export const compareDutyPick = (a: DutyPickFacts, b: DutyPickFacts): number => a.inExam - b.inExam || a.thatDay - b.thatDay || a.name.localeCompare(b.name) || a.staffId.localeCompare(b.staffId);

export function pickFairest<T extends DutyPickFacts>(candidates: readonly T[]): T | null {
  let best: T | null = null;
  for (const c of candidates) if (!best || compareDutyPick(c, best) < 0) best = c;
  return best;
}

/** The lowest and the highest count of duties per teacher (0 and 0 for nobody). */
export function spreadOf(counts: readonly number[]): { min: number; max: number } {
  return counts.length === 0 ? { min: 0, max: 0 } : { min: Math.min(...counts), max: Math.max(...counts) };
}

/* ---------- CSV (section 6) ---------- */

export const SEATING_CSV_HEADER = ['Date', 'Time', 'Room', 'Seat', 'Roll', 'Name', 'Admission number', 'Class', 'Division'] as const;
export const DUTY_CSV_HEADER = ['Date', 'Day', 'Time', 'Room', 'Role', 'Teacher', 'Classes', 'Status'] as const;
export { csvOf, fromMin };
