import type {
  DutyCandidateDto,
  DutyCandidatesDto,
  DutyConflictRowDto,
  DutyCountDto,
  DutyDto,
  DutyExportInputDto,
  DutyHistoryDto,
  DutyRoomDto,
  DutyRosterDto,
  DutySittingDto,
  ExamDutyCardDto,
  MyDutiesDto,
  MyDutyDto,
} from '@/api/dto/examSeating';
import type { ExportResultDto } from '@/api/dto/syllabusProgress';
import { shortDate } from '@/domain/calendar';
import { dayShort } from '@/domain/examSchedule';
import {
  csvOf,
  DUTIES_PER_ROOM_MAX,
  DUTY_CANDIDATES_MAX,
  DUTY_CHANGE_NOTE_DAYS,
  DUTY_CSV_HEADER,
  DUTY_HISTORY_SHOWN,
  DUTY_ROLE_LABELS,
  DUTY_STATUS_LABELS,
  DUTY_ROLES,
  dutyWhereText,
  MY_DUTIES_PAST_SHOWN,
  reportByOf,
  RESERVES_DEFAULT,
  RESERVES_MAX,
  RESERVES_MIN,
  SEATING_TEXTS,
  sittingTimeText,
  spreadOf,
  type DutyRole,
} from '@/domain/examSeating';
import { IST_MS } from '@/domain/communication';
import type { ExamDutyRecord, ExamRecord, MockDb, SchoolRecord, StaffRecord } from './db';
import { settingsOf, yearOrThrow, type ExamX } from './examCore';
import {
  conflictsOf,
  dutyRoomsOf,
  dutySummaryOf,
  liveDuties,
  loadOf,
  orderOfDuty,
  roomClassIds,
  classesTextOf,
  staffOf,
  type DutySlot,
  type SittingRooms,
} from './examDutyCore';
import { examDto, settingsDto } from './examSeatingViews';
import { classLabelOf, clockOf, invalidField, needWrite, peopleOf, roomOf, roomStatusOf, seatFail, sittingOrThrow, sittingsOf, writeBlockOf, type Sitting } from './examSeatingCore';
import { openExam, reconcileSchool } from './examSeatingReconcile';
import { firstLast, yearOfExam } from './examSheetCore';
import { staffName } from './leaveService';
import { logEvent } from './services';
import { isTeaching } from './timetableService';

/**
 * The answers of invigilation (Flow 15a-3): the roster of a16, the candidates of the Assign dialog, the CSV, my exam duties (a17) and the Home card. A
 * duty is listed with the conflicts that exist now (DU9): they are worked out at the read, never stored.
 */

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const DAY_MS = 86_400_000;

const designationOf = (db: MockDb, st: StaffRecord): string => db.designations.find((d) => d.id === st.designationId)?.name ?? '';

function dutyDto(x: ExamX, e: ExamRecord, d: ExamDutyRecord, rooms: SittingRooms | undefined, canChange: boolean): DutyDto {
  const { db, school } = x;
  const st = staffOf(db, d.staffId);
  const dropped = d.role === 'invigilator' && !!d.roomId && !!rooms && !rooms.rooms.some((r) => r.roomId === d.roomId);
  const classIds = roomClassIds(rooms, d);
  const slot: DutySlot = { sittingKey: d.sittingKey, date: d.date, start: d.start, end: d.end, role: d.role, roomId: d.roomId, roomName: d.roomName, classIds };
  const conflicts = st && d.status === 'assigned' ? conflictsOf(db, school, e, st, slot, { nonTeaching: settingsOf(db, school.id).nonTeachingInvigilate, exceptDutyId: d.id, dropped }) : [];
  return {
    id: d.id,
    sittingKey: d.sittingKey,
    date: d.date,
    day: dayShort(d.date),
    start: d.start,
    end: d.end,
    role: d.role,
    roomId: d.roomId,
    roomName: d.roomName,
    classesText: classesTextOf(db, e, classIds),
    staffId: d.staffId,
    staffName: st ? staffName(db, st) : null,
    designation: st ? designationOf(db, st) : null,
    status: d.status,
    published: !!d.publishedAt,
    publishedAt: d.publishedAt ?? null,
    manual: d.manual,
    conflicts,
    changedFrom: d.changedFrom && x.now - d.changedFrom.at <= DUTY_CHANGE_NOTE_DAYS * DAY_MS ? `Earlier: ${d.changedFrom.text}` : null,
    onDutyId: d.onDutyId ?? null,
    canChange,
  };
}

/* ---------- the roster (a16) ---------- */

export function dutyRoster(x: ExamX, examId: string | undefined, date: string | undefined): DutyRosterDto {
  const { db } = x;
  const e = openExam(x, examId, true);
  const all = sittingsOf(e, x.now);
  const settings = settingsOf(db, x.school.id);
  const block = writeBlockOf(x, e, null);
  const sittings: DutySittingDto[] = [];
  const conflicts: DutyConflictRowDto[] = [];
  const totals = { needed: 0, assigned: 0, unfilled: 0, published: 0, unpublished: 0 };
  const perSitting = new Map<string, number>();
  for (const s of all) {
    const ppl = peopleOf(db, e, s);
    const rooms = dutyRoomsOf(db, e, s, ppl);
    const sum = dutySummaryOf(db, e.id, s.key, rooms.rooms.filter((r) => r.status === 'ok').length, settings.invigilators);
    perSitting.set(s.date, (perSitting.get(s.date) ?? 0) + sum.unfilled);
    totals.needed += sum.needed;
    totals.assigned += sum.assigned;
    totals.unfilled += sum.unfilled;
    totals.published += sum.published;
    totals.unpublished += sum.unpublished;
    const rows = liveDuties(db, e.id).filter((d) => d.sittingKey === s.key).sort(orderOfDuty);
    const canChange = !writeBlockOf(x, e, s);
    const dtos = rows.map((d) => dutyDto(x, e, d, rooms, canChange));
    for (const d of dtos) if (d.conflicts.length > 0) conflicts.push({ dutyId: d.id, sittingKey: s.key, where: dutyWhereText(d.date, d.start, d.roomName), staffName: d.staffName, conflicts: d.conflicts });
    if (date && s.date !== date) continue;
    const roomDtos: DutyRoomDto[] = rooms.rooms.map((r) => ({
      roomId: r.roomId,
      roomName: r.roomName,
      classesText: classesTextOf(db, e, r.classIds),
      students: r.students,
      needed: settings.invigilators,
      duties: dtos.filter((d) => d.role === 'invigilator' && d.roomId === r.roomId),
      status: r.status,
    }));
    const known = new Set(rooms.rooms.map((r) => r.roomId));
    for (const d of dtos.filter((v) => v.role === 'invigilator' && v.roomId && !known.has(v.roomId))) {
      const existing = roomDtos.find((r) => r.roomId === d.roomId);
      if (existing) existing.duties.push(d);
      else roomDtos.push({ roomId: d.roomId as string, roomName: d.roomName ?? '', classesText: '', students: 0, needed: 0, duties: [d], status: roomStatusOf(db, x.school.id, d.roomId as string) === 'ok' ? 'missing' : roomStatusOf(db, x.school.id, d.roomId as string) });
    }
    sittings.push({
      key: s.key,
      date: s.date,
      day: dayShort(s.date),
      start: s.start,
      end: s.end,
      timeText: sittingTimeText(s.start, s.end),
      over: s.over,
      classes: s.classIds.map((c) => classLabelOf(db, e, c)),
      source: rooms.source,
      planState: rooms.planState,
      rooms: roomDtos,
      reserves: dtos.filter((d) => d.role === 'reserve'),
      summary: sum,
    });
  }
  const counts = new Map<string, { dates: Map<string, Set<string>> }>();
  for (const d of liveDuties(db, e.id)) {
    if (d.status !== 'assigned' || !d.staffId) continue;
    const c = counts.get(d.staffId) ?? { dates: new Map() };
    const keys = c.dates.get(d.date) ?? new Set<string>();
    keys.add(d.sittingKey);
    c.dates.set(d.date, keys);
    counts.set(d.staffId, c);
  }
  const countDtos: DutyCountDto[] = [...counts.entries()]
    .map(([sid, c]) => {
      const st = staffOf(db, sid) as StaffRecord;
      const n = liveDuties(db, e.id).filter((d) => d.status === 'assigned' && d.staffId === sid).length;
      return { staffId: sid, name: staffName(db, st), designation: designationOf(db, st), count: n, days: c.dates.size, maxInDay: Math.max(...[...c.dates.values()].map((v) => v.size)) };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const sp = spreadOf(countDtos.map((c) => c.count));
  const history: DutyHistoryDto[] = db.examDutyEvents
    .filter((v) => v.examId === e.id && v.kind === 'history')
    .sort((a, b) => b.at - a.at)
    .slice(0, DUTY_HISTORY_SHOWN)
    .map((v) => ({ id: v.id, at: v.at, by: v.by, text: v.text }));
  const open = all.filter((s) => !s.over);
  const unpublishedRows = liveDuties(db, e.id).filter((d) => d.status === 'assigned' && !d.publishedAt && open.some((s) => s.key === d.sittingKey)).length;
  const y = yearOfExam(db, e);
  let publishReason: string | null = null;
  if (block) publishReason = block.message;
  else if (y && y.status !== 'current' && !y.reopen) publishReason = 'Duties can be published only in the Current year.';
  else if (unpublishedRows === 0) publishReason = SEATING_TEXTS.nothingToPublish;
  const dates = [...new Set(all.map((s) => s.date))].map((d) => ({ date: d, day: dayShort(d), sittings: all.filter((s) => s.date === d).length, unfilled: perSitting.get(d) ?? 0 }));
  return {
    exam: examDto(db, e),
    sittings,
    dates,
    counts: countDtos,
    spreadText: countDtos.length > 0 ? SEATING_TEXTS.spreadLine(sp.min, sp.max) : null,
    conflicts,
    totals,
    settings: settingsDto(db, x.school.id),
    history,
    noSittingsText: all.length === 0 ? SEATING_TEXTS.noSittings : null,
    can: { generate: !block && open.length > 0, assign: !block && open.length > 0, publish: !publishReason, print: true, export: true, seating: true },
    readOnlyReason: block ? block.message : null,
    publishReason,
    limits: { invigilatorsMin: 1, invigilatorsMax: DUTIES_PER_ROOM_MAX, reservesMin: RESERVES_MIN, reservesMax: RESERVES_MAX, reservesDefault: RESERVES_DEFAULT },
  };
}

/* ---------- candidates (the Assign dialog) ---------- */

export function dutyCandidates(x: ExamX, examId: string | undefined, q: { sitting?: string | undefined; room?: string | undefined; role?: string | undefined; duty?: string | undefined }): DutyCandidatesDto {
  const { db, school } = x;
  const e = openExam(x, examId, true);
  const s = sittingOrThrow(e, x.now, q.sitting);
  needWrite(x, e, s);
  if (!q.role || !(DUTY_ROLES as readonly string[]).includes(q.role)) throw invalidField('role', 'Choose Invigilator or Reserve.');
  const role = q.role as DutyRole;
  const settings = settingsOf(db, school.id);
  const held = q.duty ? db.examDuties.find((d) => d.id === q.duty && d.examId === e.id && d.status !== 'replaced') : undefined;
  if (q.duty && !held) throw seatFail('DUTY_NOT_FOUND');
  const ppl = peopleOf(db, e, s);
  const rooms = dutyRoomsOf(db, e, s, ppl);
  const room = role === 'invigilator' ? rooms.rooms.find((r) => r.roomId === (q.room ?? held?.roomId)) : undefined;
  if (role === 'invigilator' && !room) throw seatFail('ROOM_NOT_FOUND');
  const slot: DutySlot = { sittingKey: s.key, date: s.date, start: s.start, end: s.end, role, roomId: room?.roomId ?? null, roomName: room?.roomName ?? null, classIds: room?.classIds ?? [] };
  const items: DutyCandidateDto[] = db.staff
    .filter((st) => st.schoolId === school.id && st.status === 'active' && st.id !== held?.staffId)
    .map((st) => {
      const cs = conflictsOf(db, school, e, st, slot, { nonTeaching: settings.nonTeachingInvigilate, ...(held ? { exceptDutyId: held.id } : {}) });
      const load = loadOf(db, e.id, st.id, s.date);
      return { staffId: st.id, name: staffName(db, st), designation: designationOf(db, st), teacher: isTeaching(db, st), dutiesInExam: load.inExam, dutiesThatDay: load.thatDay, state: cs.some((c) => c.severity === 'error') ? ('blocked' as const) : cs.length > 0 ? ('warning' as const) : ('free' as const), conflicts: cs };
    });
  const rank = { free: 0, warning: 1, blocked: 2 } as const;
  items.sort((a, b) => rank[a.state] - rank[b.state] || a.dutiesInExam - b.dutiesInExam || a.name.localeCompare(b.name));
  return { sittingKey: s.key, roomName: room?.roomName ?? null, role, nonTeachingAllowed: settings.nonTeachingInvigilate, items: items.slice(0, DUTY_CANDIDATES_MAX) };
}

/* ---------- CSV ---------- */

export function exportDuties(x: ExamX, examId: string | undefined, input: DutyExportInputDto): ExportResultDto {
  const { db } = x;
  const e = openExam(x, examId, true);
  if (input?.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(input.date))) throw invalidField('date', 'Choose a valid date.');
  const sittings = sittingsOf(e, x.now);
  const rows = liveDuties(db, e.id)
    .filter((d) => !input?.date || d.date === input.date)
    .sort(orderOfDuty)
    .map((d) => {
      const s = sittings.find((v) => v.key === d.sittingKey);
      const rooms = s ? dutyRoomsOf(db, e, s, peopleOf(db, e, s)) : undefined;
      const st = staffOf(db, d.staffId);
      return [d.date, dayShort(d.date), sittingTimeText(d.start, d.end), d.roomName ?? '', DUTY_ROLE_LABELS[d.role], st ? staffName(db, st) : '', classesTextOf(db, e, roomClassIds(rooms, d)), DUTY_STATUS_LABELS[d.status]];
    });
  logEvent('duties_exported', `${e.name}, ${rows.length} rows by ${x.person.name}`, x.person.id);
  return { fileName: `${e.name}-duties.csv`.replace(/\s+/g, '-'), csv: `\uFEFF${csvOf(DUTY_CSV_HEADER, rows)}`, message: `Exported ${plural(rows.length, 'row', 'rows')}.` };
}

/* ---------- my duties (a17) and the Home card ---------- */

/** The caller of a17 and the card: a person with a staff record in the school (any role), not a Trustee. */
export interface DutyViewer {
  db: MockDb;
  school: SchoolRecord;
  personId: string;
  personName: string;
  staffId: string;
  now: number;
  today: string;
}

const dutyState = (d: ExamDutyRecord, v: DutyViewer): MyDutyDto['state'] => {
  const c = clockOf(v.now);
  if (d.date > c.date) return 'upcoming';
  if (d.date < c.date || d.end <= c.time) return 'done';
  return 'today';
};

function myDutyDto(v: DutyViewer, e: ExamRecord, d: ExamDutyRecord): MyDutyDto {
  const { db } = v;
  const settings = settingsOf(db, v.school.id);
  const room = d.roomId ? roomOf(db, v.school.id, d.roomId) : undefined;
  const s = sittingsOf(e, v.now).find((k) => k.key === d.sittingKey);
  const rooms = s ? dutyRoomsOf(db, e, s, peopleOf(db, e, s)) : undefined;
  return {
    id: d.id,
    examId: e.id,
    examName: e.name,
    date: d.date,
    day: dayShort(d.date),
    start: d.start,
    end: d.end,
    reportBy: reportByOf(d.start, settings.reportingMinutes),
    role: d.role,
    roomName: d.roomName,
    roomText: d.roomName ? `${d.roomName}${room?.floor ? `, ${room.floor}` : ''}` : null,
    classesText: classesTextOf(db, e, roomClassIds(rooms, d)),
    state: dutyState(d, v),
    changedTag: d.changedFrom && v.now - d.changedFrom.at <= DUTY_CHANGE_NOTE_DAYS * DAY_MS ? `Changed: earlier ${d.changedFrom.text}` : null,
  };
}

const nextLine = (d: MyDutyDto): string => `${dayShort(d.date)} ${shortDate(d.date)}, ${d.start}, ${d.roomName ?? 'reserve'}`;

export function myDuties(v: DutyViewer, yearId: string | undefined): MyDutiesDto {
  const { db, school } = v;
  reconcileSchool(db, school, v.now, v.today);
  const y = yearOrThrow(db, school.id, yearId);
  const exams = new Map(db.exams.filter((e) => e.schoolId === school.id && e.yearId === y.id).map((e) => [e.id, e]));
  const mine = db.examDuties.filter((d) => d.status === 'assigned' && d.staffId === v.staffId && exams.has(d.examId));
  const published = mine.filter((d) => d.publishedAt).sort(orderOfDuty);
  const dtos = published.map((d) => myDutyDto(v, exams.get(d.examId) as ExamRecord, d));
  const upcoming = dtos.filter((d) => d.state !== 'done');
  const past = dtos.filter((d) => d.state === 'done').reverse().slice(0, MY_DUTIES_PAST_SHOWN);
  const first = upcoming[0];
  const cutoff = v.now - DUTY_CHANGE_NOTE_DAYS * DAY_MS;
  const notices = db.examDutyEvents
    .filter((n) => n.kind === 'notice' && n.staffId === v.staffId && n.at >= cutoff && exams.has(n.examId))
    .sort((a, b) => b.at - a.at)
    .map((n) => ({ id: n.id, at: n.at, text: n.text }));
  const covered = published.some((d) => d.onDutyId && dutyState(d, v) !== 'done');
  return {
    upcoming,
    past,
    nextText: first ? `Your next duty: ${nextLine(first)}.` : null,
    notices,
    emptyText: published.length > 0 ? null : mine.length > 0 ? SEATING_TEXTS.myNoneYet : SEATING_TEXTS.myNoDuties,
    coveredText: covered ? SEATING_TEXTS.myCovered : null,
    reportingMinutes: settingsOf(db, school.id).reportingMinutes,
  };
}

/** The card of a teacher or staff member: own next duty. */
export function teacherDutyCard(v: DutyViewer): ExamDutyCardDto {
  const r = myDuties(v, undefined);
  const first = r.upcoming[0];
  return {
    kind: 'teacher',
    count: r.upcoming.length,
    next: first ? { examId: first.examId, examName: first.examName, date: first.date, day: first.day, start: first.start, roomName: first.roomName } : null,
    unfilled: 0,
    unpublished: 0,
    lines: first ? [`Next duty: ${nextLine(first)}.`] : [],
  };
}

/** The card of the exam cell: the unfilled and the unpublished duties of the exam with the nearest sitting. */
export function cellDutyCard(x: ExamX): ExamDutyCardDto {
  const { db, school } = x;
  reconcileSchool(db, school, x.now, x.today);
  const y = db.academicYears.find((v) => v.schoolId === school.id && v.status === 'current');
  const exams = db.exams.filter((e) => e.schoolId === school.id && e.yearId === y?.id);
  const next = exams
    .map((e) => ({ e, s: sittingsOf(e, x.now).find((k) => !k.over) }))
    .filter((v): v is { e: ExamRecord; s: Sitting } => !!v.s)
    .sort((a, b) => a.s.date.localeCompare(b.s.date) || a.s.start.localeCompare(b.s.start))[0];
  if (!next) return { kind: 'cell', count: 0, next: null, unfilled: 0, unpublished: 0, lines: [] };
  const open = new Set(sittingsOf(next.e, x.now).filter((k) => !k.over).map((k) => k.key));
  const rows = liveDuties(db, next.e.id).filter((d) => open.has(d.sittingKey));
  const unfilled = rows.filter((d) => d.status === 'unfilled').length;
  const unpublished = rows.filter((d) => d.status === 'assigned' && !d.publishedAt).length;
  const line =
    rows.length === 0
      ? `${next.e.name}: no invigilation duties made yet.`
      : unfilled === 0 && unpublished === 0
        ? `${next.e.name}: every duty has a person and is published.`
        : `${next.e.name}: ${plural(unfilled, 'duty is', 'duties are')} unfilled and ${unpublished} ${unpublished === 1 ? 'is' : 'are'} not published.`;
  const r = firstLast(next.e);
  void r;
  return { kind: 'cell', count: unfilled, next: { examId: next.e.id, examName: next.e.name, date: next.s.date, day: dayShort(next.s.date), start: next.s.start, roomName: null }, unfilled, unpublished, lines: [line] };
}

void IST_MS;
