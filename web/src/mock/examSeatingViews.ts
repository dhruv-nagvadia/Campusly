import type {
  PlanRoomClassDto,
  PlanRoomDto,
  SeatDto,
  SeatingBoardDto,
  SeatingExamChoiceDto,
  SeatingExamChoicesDto,
  SeatingExamDto,
  SeatingExportInputDto,
  SeatingLogDto,
  SeatingPlanBodyDto,
  SeatingPlanDto,
  SeatingPrintDto,
  SeatingPrintLogInputDto,
  SeatingPrintPageDto,
  SeatingRoomChoiceDto,
  SeatingRoomChoicesDto,
  SeatingSettingsDto,
  SittingClassDto,
  SittingDto,
} from '@/api/dto/examSeating';
import type { ExamProblemDto } from '@/api/dto/exams';
import type { ExportResultDto } from '@/api/dto/syllabusProgress';
import { dayShort } from '@/domain/examSchedule';
import { EXAM_TYPE_HAS_DATES } from '@/domain/exams';
import {
  joinAnd,
  rollRanges,
  SEATING_CSV_HEADER,
  SEATING_PRINT_KINDS,
  SEATING_TEXTS,
  SEATS_PER_ROW,
  seatPosition,
  sittingTimeText,
  csvOf,
  type SeatingPrintKind,
} from '@/domain/examSeating';
import { fullName } from '@/domain/students';
import { classIndex } from '@/domain/school';
import type { ExamRecord, ExamSeatingPlanRecord, MockDb } from './db';
import { examStatus, settingsOf, yearChoices, yearOrThrow, type ExamX } from './examCore';
import { dutyRoomsOf, dutySummaryOf, liveDuties, staffOf } from './examDutyCore';
import {
  busyOf,
  classLabelOf,
  defaultRooms,
  divisionLabel,
  homeDivisionsOf,
  invalidField,
  livePlan,
  ownDivisionsOfExam,
  peopleOf,
  planFacts,
  roomOf,
  roomStatusOf,
  roomTypeText,
  seatFail,
  seatingScopeOf,
  sittingOrThrow,
  sittingsOf,
  sittingWarnings,
  usableRoom,
  writeBlockOf,
  type PlanFacts,
  type Sitting,
  type SittingPeople,
} from './examSeatingCore';
import { openExam, reconcileExam } from './examSeatingReconcile';
import { firstLast, sheetOf, yearOfExam } from './examSheetCore';
import { staffName } from './leaveService';
import { logEvent } from './services';

/**
 * The answers of seating (Flow 15a-3): the exam picker, the board of sittings, one plan, the room choices, the print pages and the CSV. Reads reconcile
 * the plans first (SE11). A class teacher gets `scope: 'own_division'`: the seats of the own division only (SE13).
 */

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/* ---------- pieces ---------- */

export function examDto(db: MockDb, e: ExamRecord): SeatingExamDto {
  const y = yearOfExam(db, e);
  const r = firstLast(e);
  return {
    id: e.id,
    name: e.name,
    type: e.type,
    termName: y?.terms.find((t) => t.id === e.termId)?.name ?? '',
    yearId: e.yearId,
    yearName: y?.name ?? '',
    status: examStatus(e),
    from: r?.first ?? e.from,
    to: r?.last ?? e.to,
  };
}

export const settingsDto = (db: MockDb, schoolId: string): SeatingSettingsDto => {
  const s = settingsOf(db, schoolId);
  return { seatMode: s.seatMode, mixMode: s.mixMode, invigilators: s.invigilators, nonTeachingInvigilate: s.nonTeachingInvigilate, seatsPerRow: SEATS_PER_ROW };
};

export function sittingDto(x: ExamX, e: ExamRecord, s: Sitting, ppl: SittingPeople): SittingDto {
  const { db } = x;
  const plan = livePlan(db, e.id, s.key);
  const facts = plan ? planFacts(db, e, s, plan, ppl) : null;
  const state = !plan ? 'none' : facts && facts.stale.length > 0 ? 'stale' : plan.status;
  const classes: SittingClassDto[] = [...s.classIds]
    .sort((a, b) => classIndex(db.classes.find((c) => c.id === a)?.key ?? 'nursery') - classIndex(db.classes.find((c) => c.id === b)?.key ?? 'nursery'))
    .map((classId) => {
      const papers = s.papers.filter((p) => p.classId === classId);
      return {
        classId,
        label: classLabelOf(db, e, classId),
        papers: papers.map((p) => db.subjects.find((v) => v.id === p.subjectId)?.name ?? '').join(', '),
        paperIds: papers.map((p) => p.id),
        students: ppl.people.filter((p) => p.classId === classId).length,
        sheetStatus: sheetOf(db, e.id, classId)?.status ?? 'draft',
      };
    });
  const settings = settingsOf(db, e.schoolId);
  const roomsCount = dutyRoomsOf(db, e, s, ppl).rooms.length;
  return {
    key: s.key,
    date: s.date,
    day: dayShort(s.date),
    start: s.start,
    end: s.end,
    timeText: sittingTimeText(s.start, s.end),
    over: s.over,
    classes,
    students: ppl.people.length,
    plan: { state, rooms: plan?.rooms.length ?? 0, seated: facts?.seated ?? 0, unseated: facts?.unseated.length ?? ppl.people.length, madeAt: plan?.madeAt ?? null, finalAt: plan?.finalAt ?? null },
    duties: dutySummaryOf(db, e.id, s.key, roomsCount, settings.invigilators),
  };
}

const ownLabels = (x: ExamX, own: Set<string>): string[] => [...own].map((d) => divisionLabel(x.db, d)).filter(Boolean).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

/* ---------- the exam picker (a15, a16, a18) ---------- */

export function seatingChoices(x: ExamX, yearId: string | undefined): SeatingExamChoicesDto {
  const { db, school } = x;
  const scope = seatingScopeOf(x, null);
  const y = yearOrThrow(db, school.id, yearId);
  const exams: { e: ExamRecord; sittings: Sitting[] }[] = [];
  for (const e of db.exams.filter((v) => v.schoolId === school.id && v.yearId === y.id)) {
    reconcileExam(db, school, e, x.now, x.today);
    const sittings = sittingsOf(e, x.now);
    if (sittings.length === 0) continue;
    if (scope.scope === 'own_division' && ownDivisionsOfExam(x, e).size === 0) continue;
    exams.push({ e, sittings });
  }
  const choice = ({ e, sittings }: { e: ExamRecord; sittings: Sitting[] }): SeatingExamChoiceDto => {
    const r = firstLast(e);
    return {
      id: e.id,
      name: e.name,
      type: e.type,
      termName: y.terms.find((t) => t.id === e.termId)?.name ?? '',
      first: r?.first ?? null,
      last: r?.last ?? null,
      sittings: sittings.length,
      classes: [...e.classIds].sort((a, b) => classIndex(db.classes.find((c) => c.id === a)?.key ?? 'nursery') - classIndex(db.classes.find((c) => c.id === b)?.key ?? 'nursery')).map((c) => classLabelOf(db, e, c)),
      status: examStatus(e),
    };
  };
  const list = exams.map(choice).sort((a, b) => (a.first ?? '').localeCompare(b.first ?? '') || a.name.localeCompare(b.name));
  const upcoming = exams
    .map((v) => ({ id: v.e.id, at: v.sittings.find((s) => !s.over) }))
    .filter((v): v is { id: string; at: Sitting } => !!v.at)
    .sort((a, b) => a.at.date.localeCompare(b.at.date) || a.at.start.localeCompare(b.at.start));
  const lastOne = [...list].sort((a, b) => (b.last ?? '').localeCompare(a.last ?? ''))[0];
  return {
    yearId: y.id,
    yearName: y.name,
    years: yearChoices(db, school.id),
    exams: list,
    defaultExamId: upcoming[0]?.id ?? lastOne?.id ?? null,
    emptyText: list.length === 0 ? SEATING_TEXTS.noExam : null,
    can: { seating: true, duties: x.acc.kind !== 'teacher' },
  };
}

/* ---------- the board (a15) ---------- */

export function seatingBoard(x: ExamX, examId: string | undefined): SeatingBoardDto {
  const { db } = x;
  const e = openExam(x, examId);
  const scope = seatingScopeOf(x, e);
  const sittings = sittingsOf(e, x.now);
  const rows = sittings.map((s) => ({ s, ppl: peopleOf(db, e, s) }));
  const dtos = rows.map(({ s, ppl }) => sittingDto(x, e, s, ppl));
  const block = writeBlockOf(x, e, null);
  const distinct = new Set(rows.flatMap((r) => r.ppl.people.map((p) => p.id)));
  const reader = scope.scope === 'all';
  return {
    exam: examDto(db, e),
    sittings: dtos,
    totals: {
      sittings: dtos.length,
      withoutPlan: dtos.filter((d) => d.plan.state === 'none').length,
      draft: dtos.filter((d) => d.plan.state === 'draft').length,
      final: dtos.filter((d) => d.plan.state === 'final').length,
      stale: dtos.filter((d) => d.plan.state === 'stale').length,
      students: distinct.size,
    },
    settings: settingsDto(db, x.school.id),
    noSittingsText: dtos.length === 0 ? (EXAM_TYPE_HAS_DATES[e.type] ? SEATING_TEXTS.noSittings : SEATING_TEXTS.internalNoSittings) : null,
    scope: scope.scope,
    ownDivisions: scope.scope === 'own_division' ? ownLabels(x, scope.own) : [],
    can: { generate: !block, move: !block, final: !block, print: reader, export: reader, viewNames: true, duties: x.acc.kind !== 'teacher' },
    readOnlyReason: block ? block.message : null,
  };
}

/* ---------- one plan (a15) ---------- */

function seatsOfRoom(x: ExamX, e: ExamRecord, ppl: SittingPeople, plan: ExamSeatingPlanRecord, room: ExamSeatingPlanRecord['rooms'][number], own: Set<string> | null): { seats: SeatDto[]; hidden: number } {
  const { db } = x;
  const seats: SeatDto[] = [];
  let hidden = 0;
  const numbered = plan.seatMode === 'seat_number';
  for (const [sid, no] of room.seats) {
    const p = ppl.byId.get(sid);
    const pos = numbered && no !== null ? seatPosition(no, SEATS_PER_ROW) : null;
    if (p) {
      if (own && !own.has(p.divisionId)) {
        hidden += 1;
        continue;
      }
      seats.push({ studentId: p.id, name: p.name, admissionNo: p.admissionNo, roll: p.roll, classId: p.classId, classLabel: classLabelOf(db, e, p.classId), divisionLabel: divisionLabel(db, p.divisionId), seatNo: no, row: pos?.row ?? null, col: pos?.col ?? null, left: false, own: true });
      continue;
    }
    if (own) {
      hidden += 1;
      continue;
    }
    const st = db.students.find((v) => v.id === sid);
    const en = db.enrolments.find((v) => v.studentId === sid && v.yearId === e.yearId);
    seats.push({ studentId: sid, name: st ? fullName(st) : '', admissionNo: st?.admissionNo ?? '', roll: en?.roll ?? null, classId: en?.classId ?? '', classLabel: en ? classLabelOf(db, e, en.classId) : '', divisionLabel: en?.divisionId ? divisionLabel(db, en.divisionId) : '', seatNo: no, row: pos?.row ?? null, col: pos?.col ?? null, left: true, own: false });
  }
  return { seats, hidden };
}

function planBody(x: ExamX, e: ExamRecord, s: Sitting, plan: ExamSeatingPlanRecord, ppl: SittingPeople, facts: PlanFacts, own: Set<string> | null): SeatingPlanBodyDto {
  const { db } = x;
  const duties = liveDuties(db, e.id).filter((d) => d.sittingKey === s.key && d.role === 'invigilator');
  const rooms: PlanRoomDto[] = plan.rooms.map((r) => {
    const rec = roomOf(db, x.school.id, r.roomId);
    const status = roomStatusOf(db, x.school.id, r.roomId);
    const { seats, hidden } = seatsOfRoom(x, e, ppl, plan, r, own);
    const members = r.seats.map(([sid]) => ppl.byId.get(sid)).filter((p): p is NonNullable<typeof p> => !!p);
    const classes: PlanRoomClassDto[] = [...new Set(members.map((m) => m.classId))].map((classId) => ({
      classId,
      label: classLabelOf(db, e, classId),
      students: members.filter((m) => m.classId === classId).length,
      rollRanges: rollRanges(members.filter((m) => m.classId === classId).map((m) => m.roll)),
    }));
    return {
      roomId: r.roomId,
      name: r.name,
      typeText: rec ? roomTypeText(rec.type) : 'Room',
      floor: rec?.floor ?? '',
      capacity: r.capacity,
      used: members.length,
      free: Math.max(0, r.capacity - members.length),
      status,
      statusText: status === 'ok' ? null : status === 'closed' ? SEATING_TEXTS.roomClosed : SEATING_TEXTS.roomMissing,
      classes,
      seats,
      hiddenSeats: hidden,
      invigilators: duties.filter((d) => d.roomId === r.roomId).map((d) => ({ dutyId: d.id, role: d.role, staffName: d.staffId ? staffName(db, staffOf(db, d.staffId) as NonNullable<ReturnType<typeof staffOf>>) : null, status: d.status })),
    };
  });
  const unseated: SeatDto[] = facts.unseated
    .filter((p) => !own || own.has(p.divisionId))
    .map((p) => ({ studentId: p.id, name: p.name, admissionNo: p.admissionNo, roll: p.roll, classId: p.classId, classLabel: classLabelOf(db, e, p.classId), divisionLabel: divisionLabel(db, p.divisionId), seatNo: null, row: null, col: null, left: false, own: true }));
  const log: SeatingLogDto[] = [...plan.log].reverse().map((l) => ({ id: l.id, at: l.at, by: l.by, kind: l.kind, text: l.text }));
  const paperIds = new Set(plan.paperIds);
  const ticketsWithSeat = db.hallTickets.filter((t) => t.examId === e.id && t.status === 'current' && t.seats && Object.keys(t.seats).some((pid) => paperIds.has(pid))).length;
  return {
    id: plan.id,
    status: plan.status,
    version: plan.version,
    mixMode: plan.mixMode,
    seatMode: plan.seatMode,
    madeBy: plan.madeBy,
    madeAt: plan.madeAt,
    finalBy: plan.finalBy ?? null,
    finalAt: plan.finalAt ?? null,
    rooms,
    unseated,
    seated: facts.seated,
    stale: facts.stale,
    ticketsWithSeat,
    log,
  };
}

export function seatingPlanDto(x: ExamX, examId: string | undefined, key: string | undefined): SeatingPlanDto {
  const { db } = x;
  const e = openExam(x, examId);
  const scope = seatingScopeOf(x, e);
  const s = sittingOrThrow(e, x.now, key);
  const ppl = peopleOf(db, e, s);
  const plan = livePlan(db, e.id, s.key);
  const facts = plan ? planFacts(db, e, s, plan, ppl) : null;
  const block = writeBlockOf(x, e, s);
  const warnings: ExamProblemDto[] = sittingWarnings(db, e, s, ppl);
  let finalReason: string | null = null;
  if (plan && facts) {
    if (facts.left > 0) warnings.push({ code: 'students_left', message: SEATING_TEXTS.staleLeft(facts.left) });
    for (const r of plan.rooms) if (roomStatusOf(db, x.school.id, r.roomId) !== 'ok') warnings.push({ code: 'room_closed', message: `${r.name}: ${SEATING_TEXTS.roomClosed}`, ref: r.roomId });
    if (plan.status === 'final') finalReason = 'This plan is already final.';
    else if (facts.stale.length > 0) finalReason = `${facts.stale.join(' ')} Make a new plan first.`;
    else if (facts.unseated.length > 0) finalReason = SEATING_TEXTS.unseated(facts.unseated.length);
    else if (plan.rooms.some((r) => roomStatusOf(db, x.school.id, r.roomId) !== 'ok')) finalReason = `${plan.rooms.find((r) => roomStatusOf(db, x.school.id, r.roomId) !== 'ok')?.name ?? 'A room'} is not available. Replace the room first.`;
  }
  const hasPlan = !!plan;
  return {
    exam: examDto(db, e),
    sitting: sittingDto(x, e, s, ppl),
    plan: plan && facts ? planBody(x, e, s, plan, ppl, facts, scope.scope === 'own_division' ? scope.own : null) : null,
    warnings,
    note: plan ? (plan.status === 'final' ? SEATING_TEXTS.finalNote : SEATING_TEXTS.draftNote) : null,
    settings: settingsDto(db, x.school.id),
    scope: scope.scope,
    can: { generate: !block && ppl.people.length > 0, move: !block && hasPlan, replaceRoom: !block && hasPlan, final: !block && hasPlan && !finalReason, print: scope.scope === 'all', viewNames: true },
    readOnlyReason: block ? block.message : null,
    finalReason,
  };
}

/* ---------- the rooms dialog ---------- */

export function seatingRoomChoices(x: ExamX, examId: string | undefined, key: string | undefined): SeatingRoomChoicesDto {
  const { db } = x;
  const e = openExam(x, examId);
  if (seatingScopeOf(x, e).scope !== 'all') throw seatFail('NOT_ALLOWED', SEATING_TEXTS.denied);
  const s = sittingOrThrow(e, x.now, key);
  const ppl = peopleOf(db, e, s);
  const plan = livePlan(db, e.id, s.key);
  const settings = settingsOf(db, x.school.id);
  const defaults = defaultRooms(db, e, s);
  const order = new Map(defaults.map((r, i) => [r.id, i]));
  const rooms = db.rooms.filter((r) => r.schoolId === x.school.id && usableRoom(r));
  rooms.sort((a, b) => (order.get(a.id) ?? 9999) - (order.get(b.id) ?? 9999) || (a.type === 'classroom' ? 0 : 1) - (b.type === 'classroom' ? 0 : 1) || b.capacity - a.capacity || a.name.localeCompare(b.name));
  const items: SeatingRoomChoiceDto[] = rooms.map((r) => {
    const busy = busyOf(db, x.school.id, r.id, s.date, s.start, s.end, { examId: e.id, key: s.key });
    return {
      id: r.id,
      name: r.name,
      typeText: roomTypeText(r.type),
      floor: r.floor,
      capacity: r.capacity,
      homeOf: homeDivisionsOf(db, e, r.id).map((d) => divisionLabel(db, d)),
      inPlan: !!plan?.rooms.some((v) => v.roomId === r.id),
      usedByDefault: order.has(r.id),
      busy: busy ? `Used by ${busy} at the same time` : null,
    };
  });
  return { rooms: items, students: ppl.people.length, mixMode: settings.mixMode, seatsAvailable: items.filter((r) => !r.busy).reduce((n, r) => n + r.capacity, 0) };
}

/* ---------- print (a18) ---------- */

function needPrinter(x: ExamX): void {
  if (x.acc.kind === 'trustee') throw seatFail('NOT_ALLOWED', SEATING_TEXTS.trusteeNone);
  if (x.acc.kind === 'teacher') throw seatFail('NOT_ALLOWED', SEATING_TEXTS.denied);
}

function pagesOf(x: ExamX, e: ExamRecord, kind: Exclude<SeatingPrintKind, 'roster'>, f: { key?: string | undefined; date?: string | undefined; room?: string | undefined }): SeatingPrintPageDto[] {
  const { db } = x;
  const out: SeatingPrintPageDto[] = [];
  const sittings = sittingsOf(e, x.now).filter((s) => (!f.key || s.key === f.key) && (!f.date || s.date === f.date));
  for (const s of sittings) {
    const plan = livePlan(db, e.id, s.key);
    if (!plan) continue;
    const ppl = peopleOf(db, e, s);
    const rooms = [...plan.rooms].filter((r) => !f.room || r.roomId === f.room).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    for (const r of rooms) {
      const members = r.seats.map(([sid, no]) => ({ p: ppl.byId.get(sid), no })).filter((m): m is { p: NonNullable<typeof m.p>; no: number | null } => !!m.p);
      if (members.length === 0) continue;
      const rec = roomOf(db, x.school.id, r.roomId);
      const classIds = [...new Set(members.map((m) => m.p.classId))];
      const divisions = [...new Set(members.map((m) => m.p.divisionId))];
      out.push({
        sitting: { key: s.key, date: s.date, day: dayShort(s.date), start: s.start, end: s.end, timeText: sittingTimeText(s.start, s.end) },
        roomId: r.roomId,
        roomName: r.name,
        floor: rec?.floor ?? '',
        typeText: rec ? roomTypeText(rec.type) : 'Room',
        classesText: joinAnd(classIds.map((c) => classLabelOf(db, e, c))),
        classes: classIds.map((c) => classLabelOf(db, e, c)),
        rollRanges: divisions.map((d) => ({ label: divisionLabel(db, d), ranges: rollRanges(members.filter((m) => m.p.divisionId === d).map((m) => m.p.roll)) })),
        rows:
          kind === 'room_list'
            ? members.map((m) => ({ seatNo: m.no, roll: m.p.roll, name: m.p.name, admissionNo: m.p.admissionNo, classLabel: classLabelOf(db, e, m.p.classId), divisionLabel: divisionLabel(db, m.p.divisionId) }))
            : [],
        total: members.length,
        invigilators: liveDuties(db, e.id)
          .filter((d) => d.sittingKey === s.key && d.role === 'invigilator' && d.roomId === r.roomId && d.status === 'assigned' && d.staffId)
          .map((d) => staffName(db, staffOf(db, d.staffId) as NonNullable<ReturnType<typeof staffOf>>)),
        planStatus: plan.status,
        planVersion: plan.version,
      });
    }
  }
  return out;
}

export function seatingPrint(x: ExamX, examId: string | undefined, q: { kind?: string | undefined; sitting?: string | undefined; date?: string | undefined; room?: string | undefined }): SeatingPrintDto {
  needPrinter(x);
  const e = openExam(x, examId);
  if (q.kind !== 'room_list' && q.kind !== 'door_notice') throw invalidField('kind', 'Choose room lists or door notices.');
  const pages = pagesOf(x, e, q.kind, { key: q.sitting, date: q.date, room: q.room });
  const y = yearOfExam(x.db, e);
  const anyDraft = pages.some((p) => p.planStatus === 'draft');
  return {
    kind: q.kind,
    exam: { name: e.name, termName: y?.terms.find((t) => t.id === e.termId)?.name ?? '', yearName: y?.name ?? '' },
    school: { name: x.school.name, logoName: x.school.logoName || null },
    pages,
    draftNote: anyDraft ? 'This plan is a draft.' : null,
    printedBy: x.person.name,
    printedAt: x.now,
    can: { print: true },
    emptyText: pages.length === 0 ? SEATING_TEXTS.noPlan : null,
  };
}

export function logSeatingPrint(x: ExamX, examId: string | undefined, input: SeatingPrintLogInputDto): { ok: true } {
  needPrinter(x);
  const e = openExam(x, examId);
  const kind = input?.kind;
  if (!kind || !(SEATING_PRINT_KINDS as readonly string[]).includes(kind)) throw invalidField('kind', 'Choose what was printed.');
  logEvent('seating_printed', `${e.name}, ${kind}${input.sittingKey ? ` ${input.sittingKey}` : ''}${input.date ? ` ${input.date}` : ''}${input.roomId ? ` room ${input.roomId}` : ''} by ${x.person.name}`, x.person.id);
  return { ok: true };
}

/* ---------- CSV ---------- */

export function exportSeating(x: ExamX, examId: string | undefined, input: SeatingExportInputDto): ExportResultDto {
  const e = openExam(x, examId);
  if (seatingScopeOf(x, e).scope !== 'all') throw seatFail('NOT_ALLOWED', SEATING_TEXTS.denied);
  const pages = pagesOf(x, e, 'room_list', { key: input?.sittingKey, date: input?.date });
  if (pages.length === 0) throw seatFail('NO_PLAN');
  const rows = pages.flatMap((pg) => pg.rows.map((r) => [pg.sitting.date, pg.sitting.timeText, pg.roomName, r.seatNo ?? '', r.roll ?? '', r.name, r.admissionNo, r.classLabel, r.divisionLabel]));
  logEvent('seating_exported', `${e.name}, ${rows.length} rows by ${x.person.name}`, x.person.id);
  return { fileName: `${e.name}-seating.csv`.replace(/\s+/g, '-'), csv: `\uFEFF${csvOf(SEATING_CSV_HEADER, rows)}`, message: `Exported ${plural(rows.length, 'row', 'rows')}.` };
}

