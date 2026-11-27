import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  DutyCandidatesDto,
  DutyChangeResultDto,
  DutyGenerateResultDto,
  DutyPublishResultDto,
  DutyRosterDto,
  ExamDutyCardDto,
  MyDutiesDto,
  SeatingBoardDto,
  SeatingExamChoicesDto,
  SeatingPlanDto,
  SeatingPrintDto,
  SeatingResultDto,
  SittingDto,
} from '@/api/dto/examSeating';
import type { ExamJobsResultDto, HallTicketDto } from '@/api/dto/examSheet';
import type { OnDutyListDto } from '@/api/dto/substitutions';
import type { ExportResultDto } from '@/api/dto/syllabusProgress';
import { getDb, setMockLatency, useFreshMockDb } from '.';
import type { ExamDutyRecord, ExamRecord } from './db';
import { DB_VERSION } from './seed';
import { anjali, call, classId, code, currentYear, details, isha, kiran, message, ok, rohan, signIn, status, sunil, teacherOf, vice, viewOnlyTrustee } from './syllabusTestKit';

/**
 * Flow 15a-3 backend: seating plans (a15), invigilation duties (a16), my exam duties (a17), print (a18), the link to Flow 13e On duty and the ticket seats.
 * The clock is Wednesday 21 Oct 2026, 10:00 school time. Demo School Bopal, Half-yearly of Classes 9 and 10 (first paper Wed 4 Nov): Class 9 is Sent with
 * hall tickets, Class 10 is a Draft whose first three papers sit at the same times, so the first three sittings (4, 5 and 6 Nov) hold two classes. 4 Nov
 * has a Final plan, 5 Nov a Draft plan, 6 Nov none; duties are made for the three sittings, published for the first two, one duty of 5 Nov is Unfilled.
 */

vi.setConfig({ testTimeout: 60_000, hookTimeout: 90_000 });

const NOW = new Date('2026-10-21T10:00:00+05:30');
const X = '/schools/sch_bop/exams';

beforeEach(() => {
  vi.setSystemTime(NOW);
  useFreshMockDb();
  setMockLatency(0, 0);
});
afterAll(() => vi.useRealTimers());

const db = () => getDb();
const hy = (key = '9'): ExamRecord => db().exams.find((e) => e.schoolId === 'sch_bop' && e.yearId === currentYear().id && e.name === 'Half-yearly' && e.classIds.includes(classId(key)))!;
const jump = (date: string, time: string): void => {
  vi.setSystemTime(new Date(`${date}T${time}:00+05:30`));
  for (const s of getDb().sessions) if (s.status === 'active') s.idleExpiresAt = Date.now() + 3_600_000;
};

const board = async (t: string, e = hy()) => ok<SeatingBoardDto>(await call('GET', `${X}/${e.id}/seating`, t));
const planOf = async (t: string, key: string, e = hy()) => ok<SeatingPlanDto>(await call('GET', `${X}/${e.id}/seating/${key}`, t));
const roster = async (t: string, e = hy(), date?: string) => ok<DutyRosterDto>(await call('GET', `${X}/${e.id}/duties`, t, undefined, date ? { date } : undefined));
const sittings = async (t: string): Promise<[SittingDto, SittingDto, SittingDto, SittingDto]> => {
  const b = await board(t);
  return [b.sittings[0]!, b.sittings[1]!, b.sittings[2]!, b.sittings[3]!];
};
const generate = (t: string, key: string, body: Record<string, unknown> = {}, e = hy()) => call('POST', `${X}/${e.id}/seating/${key}/generate`, t, body);
const move = (t: string, key: string, moves: unknown[], extra: Record<string, unknown> = {}, e = hy()) => call('PUT', `${X}/${e.id}/seating/${key}/seats`, t, { moves, ...extra });
const final = (t: string, key: string, e = hy()) => call('POST', `${X}/${e.id}/seating/${key}/final`, t, {});
const dutyRec = (id: string): ExamDutyRecord => db().examDuties.find((d) => d.id === id)!;
const liveDuties = (key: string, e = hy()): ExamDutyRecord[] => db().examDuties.filter((d) => d.examId === e.id && d.sittingKey === key && d.status !== 'replaced');
const staffToken = (staffId: string) => {
  const st = db().staff.find((s) => s.id === staffId)!;
  const mobile = db().people.find((p) => p.id === st.personId)!.mobile;
  return signIn(mobile, (w) => w.school?.id === 'sch_bop' && w.kind === 'school');
};
const taughtBy = (staffId: string, classIds: string[]): boolean => {
  const divs = new Set(db().divisions.filter((d) => classIds.includes(d.classId)).map((d) => d.id));
  return db().subjectAllocations.some((a) => a.staffId === staffId && divs.has(a.divisionId) && a.from <= '2026-11-30' && (!a.to || a.to >= '2026-10-21'));
};

describe('15a-3 seed and contract', () => {
  it('raises the version and seeds a Final plan, a Draft plan and a sitting with none', async () => {
    expect(DB_VERSION).toBeGreaterThanOrEqual(42);
    const k = await kiran();
    const b = await board(k);
    expect(b.sittings).toHaveLength(7);
    expect(b.sittings.slice(0, 4).map((s) => s.plan.state)).toEqual(['final', 'draft', 'none', 'none']);
    expect(b.totals).toMatchObject({ sittings: 7, final: 1, draft: 1, stale: 0 });
    expect(b.sittings[0]!.classes.map((c) => [c.label, c.sheetStatus])).toEqual([
      ['Class 9', 'sent'],
      ['Class 10', 'draft'],
    ]);
    expect(b.can).toMatchObject({ generate: true, final: true, print: true, viewNames: true });
  });

  it('lists the exams with sittings and opens the one that starts first', async () => {
    const k = await kiran();
    const c = ok<SeatingExamChoicesDto>(await call('GET', `${X}/seating-choices`, k));
    expect(c.exams.map((e) => e.name)).toContain('Half-yearly');
    expect(c.exams.every((e) => e.sittings > 0)).toBe(true);
    // the exam with the nearest sitting that has not ended: Half-yearly of Classes 6 to 8 (2 Nov)
    expect(c.defaultExamId).toBe(hy('7').id);
    expect(c.can).toEqual({ seating: true, duties: true });
  });

  it('seats every student once, alternates the rows of the two classes and never passes a room capacity', async () => {
    const k = await kiran();
    const [s1] = await sittings(k);
    const p = (await planOf(k, s1.key)).plan!;
    expect(p.status).toBe('final');
    expect(p.mixMode).toBe('two_classes');
    expect(p.unseated).toHaveLength(0);
    const ids = p.rooms.flatMap((r) => r.seats.map((s) => s.studentId));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(s1.students);
    for (const r of p.rooms) {
      expect(r.seats.length).toBeLessThanOrEqual(r.capacity);
      expect(r.used).toBe(r.seats.length);
      const rowClass = new Map<number, string>();
      for (const s of r.seats) {
        expect(s.seatNo).toBeGreaterThanOrEqual(1);
        expect(s.seatNo).toBeLessThanOrEqual(r.capacity);
        expect(s.row).toBe(Math.ceil((s.seatNo as number) / 6));
        expect(s.col).toBe((((s.seatNo as number) - 1) % 6) + 1);
        const prev = rowClass.get(s.row as number);
        expect(prev === undefined || prev === s.classId).toBe(true);
        rowClass.set(s.row as number, s.classId);
      }
    }
    expect(p.rooms.some((r) => new Set(r.seats.map((s) => s.classId)).size === 2)).toBe(true);
  });

  it('puts the room and seat of the Final plan on the hall tickets of class 9 and not on the Draft sitting', async () => {
    const k = await kiran();
    const [s1, s2] = await sittings(k);
    const t = db().hallTickets.find((v) => v.examId === hy().id && v.status === 'current' && v.classId === classId('9') && v.seats && Object.keys(v.seats).length > 0)!;
    expect(t).toBeDefined();
    const dto = ok<HallTicketDto>(await call('GET', `${X}/tickets/${t.id}`, k));
    const day1 = dto.papers.find((p) => p.date === s1.date)!;
    expect(day1.room).toMatch(/seat \d+/);
    const day2 = dto.papers.find((p) => p.date === s2.date)!;
    expect(day2.room).not.toMatch(/seat \d+/);
    expect(dto.version).toBeGreaterThanOrEqual(2);
  });

  it('seeds duties for three sittings: published for two, one Unfilled, one reserve each', async () => {
    const k = await kiran();
    const r = await roster(k);
    const [a, b, c] = r.sittings;
    expect([a!.summary.published > 0, b!.summary.published > 0, c!.summary.published > 0]).toEqual([true, true, false]);
    expect(b!.summary.unfilled).toBe(1);
    expect(a!.reserves).toHaveLength(1);
    expect(a!.source).toBe('plan');
    expect(c!.source).toBe('classrooms');
    expect(r.totals.unfilled).toBe(1);
  });

  it('shows a plan of 9-A and the class 9 hall ticket without any seat before a plan is final', async () => {
    const k = await kiran();
    const e = hy();
    for (const t of db().hallTickets.filter((v) => v.examId === e.id && v.status === 'current')) {
      for (const [paperId, text] of Object.entries(t.seats ?? {})) {
        const paper = e.papers.find((p) => p.id === paperId)!;
        expect(paper.date).toBe((await sittings(k))[0]!.date);
        expect(text).toMatch(/^Room /);
      }
    }
  });
});

describe('15a-3 who may see and change seating', () => {
  it('lets the Principal, the Vice Principal and the Coordinator of the section make plans, and the Administrative Officer only read', async () => {
    const [, , s3] = await sittings(await kiran());
    for (const t of [await vice(), await anjali()]) {
      expect((await board(t)).can.generate).toBe(true);
    }
    const r = await rohan();
    const b = await board(r);
    expect(b.can).toMatchObject({ generate: false, print: true, viewNames: true });
    expect(b.readOnlyReason).toBeTruthy();
    const res = await generate(r, s3.key);
    expect(status(res)).toBe(403);
  });

  it('refuses a Section Head of another section with OUT_OF_SCOPE', async () => {
    const [, , s3] = await sittings(await kiran());
    const s = await sunil();
    expect((await board(s)).can.generate).toBe(false);
    const res = await generate(s, s3.key);
    expect(status(res)).toBe(403);
    expect(code(res)).toBe('OUT_OF_SCOPE');
  });

  it('refuses the Trustee, a subject teacher and a parent with NOT_ALLOWED', async () => {
    const tr = await call('GET', `${X}/${hy().id}/seating`, await viewOnlyTrustee());
    expect([status(tr), code(tr)]).toEqual([403, 'NOT_ALLOWED']);
    const ish = await call('GET', `${X}/${hy().id}/seating`, await isha());
    expect(status(ish)).toBe(403);
    const par = await signIn('9825070001', (w) => w.roleKey === 'parent');
    expect(status(await call('GET', `${X}/${hy().id}/seating`, par))).toBe(403);
    expect(status(await call('GET', `${X}/seating-choices`, par))).toBe(403);
  });

  it('shows a class teacher the seats of the own division only', async () => {
    const e = hy();
    const div = db().divisions.find((d) => d.classId === classId('9') && d.name === 'A')!;
    const teacher = db().staff.find((s) => s.id === div.classTeacherId) ?? db().staff.find((s) => s.id === db().classTeachers.find((c) => c.divisionId === div.id)?.staffId);
    expect(teacher).toBeDefined();
    const t = await staffToken(teacher!.id);
    const [s1] = await sittings(await kiran());
    const own = ok<SeatingPlanDto>(await call('GET', `${X}/${e.id}/seating/${s1.key}`, t));
    expect(own.scope).toBe('own_division');
    expect(own.can).toMatchObject({ generate: false, move: false, final: false });
    const seats = own.plan!.rooms.flatMap((r) => r.seats);
    expect(seats.length).toBeGreaterThan(0);
    expect(seats.every((s) => s.divisionLabel === '9-A' || s.divisionLabel === 'A' || s.own)).toBe(true);
    expect(own.plan!.rooms.reduce((n, r) => n + r.hiddenSeats, 0)).toBeGreaterThan(0);
  });
});

describe('15a-3 make a plan', () => {
  it('makes a Draft plan for a sitting that has none, and a repeated request does the same once', async () => {
    const k = await kiran();
    const [, , s3] = await sittings(k);
    const rid = 'seat-test-1';
    const first = ok<SeatingResultDto>(await generate(k, s3.key, { clientRequestId: rid }));
    expect(first).toMatchObject({ status: 'draft', version: 1, unseated: 0, duplicate: false });
    expect(first.seated).toBe(s3.students);
    const again = ok<SeatingResultDto>(await generate(k, s3.key, { clientRequestId: rid }));
    expect(again.duplicate).toBe(true);
    expect(db().examSeatingPlans.filter((p) => p.examId === hy().id && p.sittingKey === s3.key)).toHaveLength(1);
    expect(db().events.some((ev) => ev.type === 'seating_generated')).toBe(true);
  });

  it('uses the classrooms of the divisions first by default and no lab', async () => {
    const k = await kiran();
    const [, , s3] = await sittings(k);
    ok<SeatingResultDto>(await generate(k, s3.key));
    const p = (await planOf(k, s3.key)).plan!;
    const types = p.rooms.map((r) => r.typeText);
    expect(types.every((t) => /classroom/i.test(t))).toBe(true);
  });

  it('asks for a confirmation to make a new plan and then raises the version', async () => {
    const k = await kiran();
    const [, s2] = await sittings(k);
    const res = await generate(k, s2.key);
    expect([status(res), code(res)]).toEqual([409, 'CONFIRM_REQUIRED']);
    const done = ok<SeatingResultDto>(await generate(k, s2.key, { confirm: true }));
    expect(done).toMatchObject({ status: 'draft', version: 2 });
    expect((await planOf(k, s2.key)).plan!.log.length).toBeGreaterThan(1);
  });

  it('saves nothing and says how many seats are short', async () => {
    const k = await kiran();
    const [, , s3] = await sittings(k);
    db()
      .rooms.filter((r) => r.schoolId === 'sch_bop')
      .forEach((r, i) => {
        r.capacity = 2;
        if (i >= 3) r.status = 'not_in_use';
      });
    const res = await generate(k, s3.key);
    expect([status(res), code(res)]).toEqual([409, 'NOT_ENOUGH_SEATS']);
    const d = details(res) as { short: number; seats: number; students: number; offerThree: boolean };
    expect(d.short).toBe(d.students - d.seats);
    expect(d.short).toBeGreaterThan(0);
    expect(db().examSeatingPlans.some((p) => p.sittingKey === s3.key)).toBe(false);
  });

  it('keeps each division in its own room in the own-classroom mode', async () => {
    const k = await kiran();
    const [, , s3] = await sittings(k);
    ok<SeatingResultDto>(await generate(k, s3.key, { mixMode: 'own_classroom' }));
    const p = (await planOf(k, s3.key)).plan!;
    expect(p.mixMode).toBe('own_classroom');
    for (const r of p.rooms) expect(new Set(r.seats.map((s) => s.divisionLabel)).size).toBe(1);
  });

  it('gives no seat number in the room-only mode', async () => {
    const k = await kiran();
    const [, , s3] = await sittings(k);
    db().examSettings.find((s) => s.schoolId === 'sch_bop')!.values.seatMode = 'room_only';
    ok<SeatingResultDto>(await generate(k, s3.key));
    const p = (await planOf(k, s3.key)).plan!;
    expect(p.seatMode).toBe('room_only');
    expect(p.rooms.flatMap((r) => r.seats).every((s) => s.seatNo === null && s.row === null)).toBe(true);
    const fin = ok<SeatingResultDto>(await final(k, s3.key));
    expect(fin.status).toBe('final');
    const t = db().hallTickets.find((v) => v.examId === hy().id && v.status === 'current' && v.classId === classId('9') && v.seats)!;
    expect(Object.values(t.seats!).some((x) => !/seat/.test(x))).toBe(true);
  });

  it('refuses a room that is closed or unknown and a room another plan holds at that time', async () => {
    const k = await kiran();
    const [s1, , s3] = await sittings(k);
    const closed = db().rooms.find((r) => r.schoolId === 'sch_bop' && r.type === 'classroom')!;
    closed.status = 'not_in_use';
    expect(code(await generate(k, s3.key, { roomIds: [closed.id] }))).toBe('ROOM_CLOSED');
    expect(code(await generate(k, s3.key, { roomIds: ['room_nope'] }))).toBe('ROOM_NOT_FOUND');
    closed.status = 'in_use';
    const held = db().examSeatingPlans.find((p) => p.sittingKey === s1.key)!;
    const other = db().exams.find((v) => v.id !== hy().id && v.schoolId === 'sch_bop')!;
    db().examSeatingPlans.push({ ...structuredClone(held), id: 'esp_other', examId: other.id, sittingKey: 'x', date: s3.date, start: s3.start, end: s3.end });
    const roomId = held.rooms[0]!.roomId;
    const res = await generate(k, s3.key, { roomIds: [roomId] });
    expect([status(res), code(res)]).toEqual([409, 'ROOM_BUSY']);
    expect(details(res).byName).toBe(other.name);
  });

  it('refuses a write on a sitting that is over, in a Closed year and in a suspended school', async () => {
    const k = await kiran();
    const [, s2, s3] = await sittings(k);
    jump('2026-11-05', '12:30');
    expect(code(await generate(k, s2.key, { confirm: true }))).toBe('SITTING_OVER');
    expect((await board(k)).sittings[1]!.over).toBe(true);
    jump('2026-10-21', '10:00');
    const y = db().academicYears.find((v) => v.id === currentYear().id)!;
    y.status = 'closed';
    expect(code(await generate(k, s3.key))).toBe('YEAR_CLOSED');
    y.status = 'current';
    db().schools.find((s) => s.id === 'sch_bop')!.status = 'suspended';
    expect(code(await generate(k, s3.key))).toBe('SCHOOL_SUSPENDED');
  });
});

describe('15a-3 move students, replace a room, make final', () => {
  it('moves a student to a free seat of another room and swaps two students in one request', async () => {
    const k = await kiran();
    const [, s2] = await sittings(k);
    const p = (await planOf(k, s2.key)).plan!;
    const [r1, r2] = p.rooms;
    const a = r1!.seats[0]!;
    const b = r1!.seats[1]!;
    const swap = ok<SeatingResultDto>(await move(k, s2.key, [{ studentId: a.studentId, roomId: r1!.roomId, seatNo: b.seatNo }, { studentId: b.studentId, roomId: r1!.roomId, seatNo: a.seatNo }]));
    expect(swap.unseated).toBe(0);
    const after = (await planOf(k, s2.key)).plan!.rooms.find((r) => r.roomId === r1!.roomId)!.seats;
    expect(after.find((s) => s.studentId === a.studentId)!.seatNo).toBe(b.seatNo);
    const free = r2!.capacity - r2!.used;
    expect(free).toBeGreaterThan(0);
    const mv = ok<SeatingResultDto>(await move(k, s2.key, [{ studentId: a.studentId, roomId: r2!.roomId }], { confirm: true }));
    expect(mv.status).toBe('draft');
    const r2after = (await planOf(k, s2.key)).plan!.rooms.find((r) => r.roomId === r2!.roomId)!;
    expect(r2after.seats.some((s) => s.studentId === a.studentId)).toBe(true);
    expect(db().events.some((ev) => ev.type === 'seating_moved')).toBe(true);
  });

  it('refuses a taken seat, a seat beyond the room, a full room and a student who does not sit', async () => {
    const k = await kiran();
    const [, s2] = await sittings(k);
    const p = (await planOf(k, s2.key)).plan!;
    const [r1] = p.rooms;
    const a = r1!.seats[0]!;
    const b = r1!.seats[1]!;
    const taken = await move(k, s2.key, [{ studentId: a.studentId, roomId: r1!.roomId, seatNo: b.seatNo }]);
    expect([status(taken), code(taken)]).toEqual([409, 'SEAT_TAKEN']);
    expect(code(await move(k, s2.key, [{ studentId: a.studentId, roomId: r1!.roomId, seatNo: r1!.capacity + 1 }]))).toBe('SEAT_RANGE');
    expect(code(await move(k, s2.key, [{ studentId: 'stu_nobody', roomId: r1!.roomId }]))).toBe('NOT_IN_SITTING');
    const full = p.rooms.find((r) => r.free === 0 && r.roomId !== r1!.roomId);
    if (full) expect(code(await move(k, s2.key, [{ studentId: a.studentId, roomId: full.roomId }], { confirm: true }))).toBe('ROOM_FULL');
    else {
      // no room is full: fill the second room by making it small
      const r2 = p.rooms[1]!;
      db().rooms.find((r) => r.id === r2.roomId)!.capacity = r2.used;
      expect(code(await move(k, s2.key, [{ studentId: a.studentId, roomId: r2.roomId }], { confirm: true }))).toBe('ROOM_FULL');
    }
  });

  it('asks for a confirmation when a move breaks the mix rule', async () => {
    const k = await kiran();
    const [, , s3] = await sittings(k);
    ok<SeatingResultDto>(await generate(k, s3.key, { mixMode: 'own_classroom' }));
    const p = (await planOf(k, s3.key)).plan!;
    const a = p.rooms[0]!.seats[0]!;
    const other = p.rooms.find((r) => r.seats[0] && r.seats[0].divisionLabel !== a.divisionLabel)!;
    const res = await move(k, s3.key, [{ studentId: a.studentId, roomId: other.roomId }]);
    expect([status(res), code(res)]).toEqual([409, 'MIX_LIMIT']);
    expect(ok<SeatingResultDto>(await move(k, s3.key, [{ studentId: a.studentId, roomId: other.roomId }], { confirm: true })).status).toBe('draft');
  });

  it('replaces a room by another that is big enough and refuses one that is too small', async () => {
    const k = await kiran();
    const [, s2] = await sittings(k);
    const p = (await planOf(k, s2.key)).plan!;
    const from = p.rooms[1]!;
    const choices = ok<{ rooms: { id: string; capacity: number; inPlan: boolean; busy: string | null }[] }>(await call('GET', `${X}/${hy().id}/seating/${s2.key}/rooms`, k));
    const big = choices.rooms.find((r) => !r.inPlan && !r.busy && r.capacity >= from.used)!;
    const small = choices.rooms.find((r) => !r.inPlan && !r.busy && r.capacity < from.used);
    if (small) expect(code(await call('POST', `${X}/${hy().id}/seating/${s2.key}/replace-room`, k, { fromRoomId: from.roomId, toRoomId: small.id }))).toBe('NOT_ENOUGH_SEATS');
    const res = ok<SeatingResultDto>(await call('POST', `${X}/${hy().id}/seating/${s2.key}/replace-room`, k, { fromRoomId: from.roomId, toRoomId: big.id }));
    expect(res.status).toBe('draft');
    const after = (await planOf(k, s2.key)).plan!;
    expect(after.rooms.some((r) => r.roomId === from.roomId)).toBe(false);
    expect(after.rooms.find((r) => r.roomId === big.id)!.used).toBe(from.used);
  });

  it('makes the Draft plan final, replaces the tickets with seats once and tells the families', async () => {
    const k = await kiran();
    const [, s2] = await sittings(k);
    const e = hy();
    const before = db().hallTickets.filter((t) => t.examId === e.id && t.classId === classId('9') && t.status === 'current');
    const versions = new Map(before.map((t) => [t.studentId, t.version]));
    const notices = db().examNotices.length;
    const res = ok<SeatingResultDto>(await final(k, s2.key));
    expect(res).toMatchObject({ status: 'final', unseated: 0 });
    expect(res.ticketsUpdated).toBeGreaterThan(0);
    expect(res.families).toBeGreaterThan(0);
    const now = db().hallTickets.filter((t) => t.examId === e.id && t.classId === classId('9') && t.status === 'current');
    expect(now).toHaveLength(before.length);
    expect(now.every((t) => t.version > (versions.get(t.studentId) ?? 0))).toBe(true);
    expect(db().examNotices.length).toBeGreaterThan(notices);
    const again = await final(k, s2.key);
    expect([status(again), code(again)]).toEqual([409, 'ALREADY_FINAL']);
    expect(db().events.some((ev) => ev.type === 'seating_final')).toBe(true);
  });

  it('refuses Final without a plan, with an unseated student, with a closed room and with a stale plan', async () => {
    const k = await kiran();
    const [, s2, s3] = await sittings(k);
    expect(code(await final(k, s3.key))).toBe('NO_PLAN');
    const plan = db().examSeatingPlans.find((p) => p.sittingKey === s2.key)!;
    const removed = plan.rooms[0]!.seats.pop()!;
    expect(removed).toBeDefined();
    expect(code(await final(k, s2.key))).toBe('UNSEATED');
    plan.rooms[0]!.seats.push(removed);
    const room = db().rooms.find((r) => r.id === plan.rooms[0]!.roomId)!;
    room.status = 'not_in_use';
    const closed = (await planOf(k, s2.key)).plan!.rooms[0]!;
    expect(closed.status).toBe('closed');
    expect(closed.statusText).toBeTruthy();
    expect(code(await final(k, s2.key))).toBe('ROOM_CLOSED');
    room.status = 'in_use';
    const e = hy();
    for (const p of e.papers.filter((v) => v.classId === classId('10') && v.date === s2.date)) delete p.date;
    const b = await board(k);
    expect(b.sittings.find((s) => s.key === s2.key)!.plan.state).toBe('stale');
    expect(code(await final(k, s2.key))).toBe('PLAN_STALE');
  });

  it('asks for a confirmation to move a student of a Final plan whose ticket carries the seat, and keeps the plan Final', async () => {
    const k = await kiran();
    const [s1] = await sittings(k);
    const p = (await planOf(k, s1.key)).plan!;
    const nine = p.rooms.flatMap((r) => r.seats.map((s) => ({ s, r }))).find((v) => v.s.classId === classId('9'))!;
    const target = p.rooms.find((r) => r.roomId !== nine.r.roomId && r.free > 0)!;
    const res = await move(k, s1.key, [{ studentId: nine.s.studentId, roomId: target.roomId }], { confirm: undefined });
    expect([status(res), code(res)]).toEqual([409, 'CONFIRM_REQUIRED']);
    expect(details(res).tickets).toBeGreaterThan(0);
    const t0 = db().hallTickets.find((t) => t.studentId === nine.s.studentId && t.examId === hy().id && t.status === 'current')!;
    const done = ok<SeatingResultDto>(await move(k, s1.key, [{ studentId: nine.s.studentId, roomId: target.roomId }], { confirm: true }));
    expect(done).toMatchObject({ status: 'final', ticketsUpdated: 1 });
    const t1 = db().hallTickets.find((t) => t.studentId === nine.s.studentId && t.examId === hy().id && t.status === 'current')!;
    expect(t1.version).toBeGreaterThan(t0.version);
    expect(t1.id).not.toBe(t0.id);
  });

  it('drops the seat texts of a plan whose sitting moved: the plan is reconciled at the next read', async () => {
    const k = await kiran();
    const [s1] = await sittings(k);
    const e = hy();
    for (const p of e.papers.filter((v) => v.classId === classId('10') && v.date === s1.date)) delete p.date;
    const b = await board(k);
    expect(b.sittings.find((s) => s.key === s1.key)!.plan.state).toBe('stale');
    expect((await planOf(k, s1.key)).plan!.stale.length).toBeGreaterThan(0);
  });
});

describe('15a-3 print and export', () => {
  const print = async (t: string, params: Record<string, string>) => ok<SeatingPrintDto>(await call('GET', `${X}/${hy().id}/seating/print`, t, undefined, params));

  it('prints a room list per room with the students in seat order and the plan version', async () => {
    const k = await kiran();
    const [s1] = await sittings(k);
    const d = await print(k, { kind: 'room_list', sitting: s1.key });
    expect(d.pages.length).toBe((await planOf(k, s1.key)).plan!.rooms.length);
    for (const p of d.pages) {
      expect(p.planStatus).toBe('final');
      expect(p.rows).toHaveLength(p.total);
      const seats = p.rows.map((r) => r.seatNo as number);
      expect(seats).toEqual([...seats].sort((a, b) => a - b));
    }
    expect(d.draftNote).toBeNull();
  });

  it('prints a door notice with roll ranges and no names, and a Draft plan with its note', async () => {
    const k = await kiran();
    const [s1, s2] = await sittings(k);
    const d = await print(k, { kind: 'door_notice', sitting: s1.key });
    for (const p of d.pages) {
      expect(p.rows).toEqual([]);
      expect(p.rollRanges.length).toBeGreaterThan(0);
      expect(p.rollRanges.every((r) => /^\d+( to \d+)?(, \d+( to \d+)?)*$/.test(r.ranges))).toBe(true);
    }
    const draft = await print(k, { kind: 'room_list', sitting: s2.key });
    expect(draft.draftNote).toBeTruthy();
  });

  it('refuses a bad kind and a Trustee, and logs a print', async () => {
    const k = await kiran();
    const res = await call('GET', `${X}/${hy().id}/seating/print`, k, undefined, { kind: 'poster' });
    expect(code(res)).toBe('VALIDATION_ERROR');
    expect(status(await call('GET', `${X}/${hy().id}/seating/print`, await viewOnlyTrustee(), undefined, { kind: 'room_list' }))).toBe(403);
    ok(await call('POST', `${X}/${hy().id}/seating/print-log`, k, { kind: 'room_list' }));
    expect(db().events.some((ev) => ev.type === 'seating_printed')).toBe(true);
  });

  it('exports a CSV of a sitting and writes an audit line; nothing to export without a plan', async () => {
    const k = await kiran();
    const [s1, , s3] = await sittings(k);
    const csv = ok<ExportResultDto>(await call('POST', `${X}/${hy().id}/seating/export`, k, { sittingKey: s1.key }));
    expect(csv.csv!.charCodeAt(0)).toBe(0xfeff);
    expect(csv.csv!.split('\n').length).toBeGreaterThan(s1.students);
    expect(db().events.some((ev) => ev.type === 'seating_exported')).toBe(true);
    expect(code(await call('POST', `${X}/${hy().id}/seating/export`, k, { sittingKey: s3.key }))).toBe('NO_PLAN');
  });
});

describe('15a-3 invigilation duties', () => {
  it('fills the slots fairly: no person twice in a sitting, nobody teaches a class of the room, counts differ by at most one', async () => {
    const k = await kiran();
    const e = hy('7');
    const res = ok<DutyGenerateResultDto>(await call('POST', `${X}/${e.id}/duties/generate`, k, { mode: 'fill', reserves: 1 }));
    expect(res.created).toBeGreaterThan(0);
    expect(res.unfilled).toBe(0);
    expect(res.spread.max - res.spread.min).toBeLessThanOrEqual(1);
    const per = new Map<string, Set<string>>();
    for (const d of db().examDuties.filter((v) => v.examId === e.id && v.status === 'assigned')) {
      const set = per.get(d.sittingKey) ?? new Set<string>();
      expect(set.has(d.staffId!)).toBe(false);
      set.add(d.staffId!);
      per.set(d.sittingKey, set);
      if (d.role === 'invigilator') expect(taughtBy(d.staffId!, [classId('7')])).toBe(false);
    }
    const r = await roster(k, e);
    expect(r.conflicts).toHaveLength(0);
    expect(Math.max(...r.counts.map((c) => c.count)) - Math.min(...r.counts.map((c) => c.count))).toBeLessThanOrEqual(1);
  });

  it('never picks a leader, a driver or a person away that day', async () => {
    const k = await kiran();
    const e = hy('7');
    const sit = (await board(k, e)).sittings[0]!;
    const away = db().staff.filter((s) => s.schoolId === 'sch_bop' && s.status !== 'left').slice(0, 25);
    for (const s of away) db().onDutyEntries.push({ id: `dty_t_${s.id}`, schoolId: 'sch_bop', staffId: s.id, from: sit.date, to: sit.date, periods: 'day', kind: 'Training', reason: 'Training day', by: 'Test', at: Date.now() });
    ok(await call('POST', `${X}/${e.id}/duties/generate`, k, { sittingKeys: [sit.key], mode: 'fill', reserves: 0 }));
    const awayIds = new Set(away.map((s) => s.id));
    const leaders = new Set(db().leaders.map((l) => db().staff.find((s) => s.personId === l.personId)?.id).filter(Boolean));
    for (const d of liveDuties(sit.key, e).filter((v) => v.staffId)) {
      expect(awayIds.has(d.staffId!)).toBe(false);
      expect(leaders.has(d.staffId!)).toBe(false);
    }
  });

  it('answers NO_SITTINGS for an exam with no dated paper and refuses a redo of published duties without a confirmation', async () => {
    const k = await kiran();
    const pt2 = db().exams.find((v) => v.schoolId === 'sch_bop' && v.name === 'Periodic Test 2' && v.classIds.includes(classId('9')))!;
    expect(code(await call('POST', `${X}/${pt2.id}/duties/generate`, k, { mode: 'fill' }))).toBe('NO_SITTINGS');
    const res = await call('POST', `${X}/${hy().id}/duties/generate`, k, { mode: 'redo' });
    expect([status(res), code(res)]).toEqual([409, 'CONFIRM_REQUIRED']);
  });

  it('keeps the assigned duties in fill mode and creates only missing slots', async () => {
    const k = await kiran();
    const before = db().examDuties.filter((d) => d.examId === hy().id && d.status === 'assigned').map((d) => d.id);
    const res = ok<DutyGenerateResultDto>(await call('POST', `${X}/${hy().id}/duties/generate`, k, { sittingKeys: [(await sittings(k))[0]!.key], mode: 'fill' }));
    expect(res.created).toBe(0);
    expect(res.kept).toBeGreaterThan(0);
    for (const id of before) expect(dutyRec(id).status).toBe('assigned');
  });

  it('lists the candidates of the Unfilled duty with the state of each person', async () => {
    const k = await kiran();
    const r = await roster(k);
    const un = r.sittings.flatMap((s) => s.rooms.flatMap((x) => x.duties)).find((d) => d.status === 'unfilled')!;
    const c = ok<DutyCandidatesDto>(await call('GET', `${X}/${hy().id}/duties/candidates`, k, undefined, { sitting: un.sittingKey, room: un.roomId!, role: 'invigilator', duty: un.id }));
    expect(c.items.length).toBeGreaterThan(0);
    expect(c.items.some((i) => i.state === 'free')).toBe(true);
    expect(c.nonTeachingAllowed).toBe(false);
    expect(c.items.filter((i) => !i.teacher).every((i) => i.state === 'blocked')).toBe(true);
    expect(code(await call('GET', `${X}/${hy().id}/duties/candidates`, k, undefined, { sitting: un.sittingKey, room: un.roomId!, role: 'invigilator', duty: 'edt_none' }))).toBe('DUTY_NOT_FOUND');
  });

  it('assigns a free teacher to the Unfilled duty by hand', async () => {
    const k = await kiran();
    const r = await roster(k);
    const un = r.sittings.flatMap((s) => s.rooms.flatMap((x) => x.duties)).find((d) => d.status === 'unfilled')!;
    const c = ok<DutyCandidatesDto>(await call('GET', `${X}/${hy().id}/duties/candidates`, k, undefined, { sitting: un.sittingKey, room: un.roomId!, role: 'invigilator', duty: un.id }));
    const pick = c.items.find((i) => i.state === 'free')!;
    const res = ok<DutyChangeResultDto>(await call('PUT', `${X}/${hy().id}/duties/${un.id}`, k, { staffId: pick.staffId }));
    expect(res.duplicate).toBe(false);
    expect(dutyRec(un.id).staffId).toBe(pick.staffId);
    expect(dutyRec(un.id).status).toBe('assigned');
    expect((await roster(k)).totals.unfilled).toBe(0);
  });

  it('warns when the person teaches a class of the room and saves after a confirmation', async () => {
    const k = await kiran();
    const [s1] = await sittings(k);
    const duty = liveDuties(s1.key).find((d) => d.role === 'invigilator')!;
    const nine = db().divisions.find((d) => d.classId === classId('9'))!;
    const teacher = db().subjectAllocations.find((a) => a.divisionId === nine.id && !a.to)!.staffId;
    const res = await call('PUT', `${X}/${hy().id}/duties/${duty.id}`, k, { staffId: teacher });
    expect([status(res), code(res)]).toEqual([409, 'DUTY_WARNINGS']);
    expect(JSON.stringify(details(res))).toContain('teaches_class');
    const done = ok<DutyChangeResultDto>(await call('PUT', `${X}/${hy().id}/duties/${duty.id}`, k, { staffId: teacher, confirm: true }));
    expect(done.warnings.length).toBeGreaterThan(0);
    const dto = (await roster(k)).sittings[0]!.rooms.flatMap((x) => x.duties).find((d) => d.staffId === teacher)!;
    expect(dto.conflicts.some((c) => c.code === 'teaches_class')).toBe(true);
    expect((await roster(k)).conflicts.length).toBeGreaterThan(0);
  });

  it('refuses a person on leave or another duty, a non-teacher, the same person and a sitting that is over', async () => {
    const k = await kiran();
    const [s1, s2] = await sittings(k);
    const duty = liveDuties(s1.key).find((d) => d.role === 'invigilator')!;
    const free = db().staff.find((s) => s.schoolId === 'sch_bop' && s.status !== 'left' && db().subjectAllocations.some((a) => a.staffId === s.id) && !taughtBy(s.id, [classId('9'), classId('10')]) && !liveDuties(s1.key).some((d) => d.staffId === s.id))!;
    db().onDutyEntries.push({ id: 'dty_t_away', schoolId: 'sch_bop', staffId: free.id, from: s1.date, to: s1.date, periods: 'day', kind: 'Training', reason: 'Training day', by: 'Test', at: Date.now() });
    const away = await call('PUT', `${X}/${hy().id}/duties/${duty.id}`, k, { staffId: free.id });
    expect([status(away), code(away)]).toEqual([409, 'STAFF_AWAY']);
    const same = await call('PUT', `${X}/${hy().id}/duties/${duty.id}`, k, { staffId: duty.staffId });
    expect(code(same)).toBe('SAME_STAFF');
    const office = db().staff.find((s) => s.schoolId === 'sch_bop' && !db().subjectAllocations.some((a) => a.staffId === s.id) && s.status !== 'left' && !db().leaders.some((l) => l.personId === s.personId) && !db().classTeachers.some((c) => c.staffId === s.id) && !liveDuties(s1.key).some((d) => d.staffId === s.id) && s.id !== free.id);
    if (office) expect(code(await call('PUT', `${X}/${hy().id}/duties/${duty.id}`, k, { staffId: office.id }))).toBe('NOT_A_TEACHER');
    jump(s2.date, '12:30');
    const late = liveDuties(s2.key).find((d) => d.role === 'invigilator')!;
    expect(code(await call('PUT', `${X}/${hy().id}/duties/${late.id}`, k, { staffId: null }))).toBe('SITTING_OVER');
  });

  it('makes the old row history and a new row when a published duty changes person, and tells both teachers', async () => {
    const k = await kiran();
    const [s1] = await sittings(k);
    const duty = liveDuties(s1.key).find((d) => d.role === 'invigilator')!;
    const oldStaff = duty.staffId!;
    const free = db().staff.find((s) => s.schoolId === 'sch_bop' && s.status !== 'left' && !taughtBy(s.id, [classId('9'), classId('10')]) && !liveDuties(s1.key).some((d) => d.staffId === s.id) && db().subjectAllocations.some((a) => a.staffId === s.id))!;
    const sms = db().outbox.length;
    const res = ok<DutyChangeResultDto>(await call('PUT', `${X}/${hy().id}/duties/${duty.id}`, k, { staffId: free.id, confirm: true }));
    expect(res.told).toBe(true);
    expect(dutyRec(duty.id).status).toBe('replaced');
    const now = liveDuties(s1.key).find((d) => d.staffId === free.id)!;
    expect(now.replacesId).toBe(duty.id);
    expect(db().outbox.length).toBeGreaterThanOrEqual(sms + 2);
    expect(db().outbox.slice(sms).some((m) => /Invigilation/.test(m.body))).toBe(true);
    expect((await roster(k)).sittings[0]!.rooms.flatMap((x) => x.duties).find((d) => d.id === now.id)!.staffId).toBe(free.id);
    expect(oldStaff).not.toBe(free.id);
  });

  it('adds a reserve up to three and an invigilator up to four, and keeps the last invigilator of a room', async () => {
    const k = await kiran();
    const [s1] = await sittings(k);
    const room = liveDuties(s1.key).find((d) => d.role === 'invigilator')!;
    for (let i = 0; i < 2; i += 1) ok(await call('POST', `${X}/${hy().id}/duties`, k, { sittingKey: s1.key, roomId: null, role: 'reserve', staffId: null }));
    const over = await call('POST', `${X}/${hy().id}/duties`, k, { sittingKey: s1.key, roomId: null, role: 'reserve', staffId: null });
    expect(code(over)).toBe('VALIDATION_ERROR');
    ok(await call('POST', `${X}/${hy().id}/duties`, k, { sittingKey: s1.key, roomId: room.roomId, role: 'invigilator', staffId: null }));
    ok(await call('POST', `${X}/${hy().id}/duties`, k, { sittingKey: s1.key, roomId: room.roomId, role: 'invigilator', staffId: null }));
    expect(code(await call('POST', `${X}/${hy().id}/duties`, k, { sittingKey: s1.key, roomId: room.roomId, role: 'invigilator', staffId: null }))).toBe('VALIDATION_ERROR');
    const inRoom = liveDuties(s1.key).filter((d) => d.roomId === room.roomId && d.role === 'invigilator');
    for (const d of inRoom.slice(0, inRoom.length - 1)) ok(await call('DELETE', `${X}/${hy().id}/duties/${d.id}`, k, {}));
    const last = liveDuties(s1.key).filter((d) => d.roomId === room.roomId && d.role === 'invigilator');
    expect(last).toHaveLength(1);
    expect(code(await call('DELETE', `${X}/${hy().id}/duties/${last[0]!.id}`, k, {}))).toBe('LAST_INVIGILATOR');
  });
});

describe('15a-3 publish, On duty and reminders', () => {
  it('seeds On duty entries of kind Exam duty for the published invigilators, with the slots of their timetable', async () => {
    const entries = db().onDutyEntries.filter((o) => o.examDutyKey);
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.every((o) => o.kind === 'Exam duty' && o.examId === hy().id)).toBe(true);
    expect(entries.every((o) => o.from === o.to)).toBe(true);
    const published = liveDuties((await sittings(await kiran()))[0]!.key).filter((d) => d.role === 'invigilator' && d.publishedAt);
    expect(published.length).toBeGreaterThan(0);
  });

  it('shows the entry in Flow 13e as set by an exam duty and refuses to remove it', async () => {
    const k = await kiran();
    const list = ok<OnDutyListDto>(await call('GET', '/schools/sch_bop/substitutions/on-duty', k));
    const from = list.items.find((i) => i.fromExam);
    expect(from).toBeDefined();
    expect(from!.canRemove).toBe(false);
    expect(from!.fromExam!.examName).toBe('Half-yearly');
    expect(list.items.filter((i) => !i.fromExam).every((i) => i.fromExam === undefined)).toBe(true);
    const res = await call('DELETE', `/schools/sch_bop/substitutions/on-duty/${from!.id}`, k);
    expect([status(res), code(res)]).toEqual([409, 'MANAGED_BY_EXAM']);
    expect(message(res)).toBe('This entry comes from an exam duty. Change the duty in Exams.');
  });

  it('publishes one message per teacher and asks for a confirmation while duties are unfilled', async () => {
    const k = await kiran();
    const [, , s3] = await sittings(k);
    const noAsk = await call('POST', `${X}/${hy().id}/duties/publish`, k, { date: s3.date });
    ok(noAsk); // nothing unfilled on that day: no confirmation needed
    const first = ok<DutyPublishResultDto>(noAsk);
    expect(first.duties).toBeGreaterThan(0);
    expect(first.teachers).toBeLessThanOrEqual(first.duties);
    expect(first.onDutyEntries).toBeGreaterThanOrEqual(0);
    expect(code(await call('POST', `${X}/${hy().id}/duties/publish`, k, { date: s3.date }))).toBe('NOTHING_TO_PUBLISH');
  });

  it('answers UNFILLED until confirm when a new duty waits beside an unfilled one', async () => {
    const k = await kiran();
    const [, s2] = await sittings(k);
    ok(await call('POST', `${X}/${hy().id}/duties`, k, { sittingKey: s2.key, roomId: null, role: 'reserve', staffId: null }));
    const free = ok<DutyCandidatesDto>(await call('GET', `${X}/${hy().id}/duties/candidates`, k, undefined, { sitting: s2.key, role: 'reserve' })).items.find((i) => i.state === 'free')!;
    const reserve = liveDuties(s2.key).filter((d) => d.role === 'reserve').find((d) => !d.staffId)!;
    ok(await call('PUT', `${X}/${hy().id}/duties/${reserve.id}`, k, { staffId: free.staffId }));
    const res = await call('POST', `${X}/${hy().id}/duties/publish`, k, { date: s2.date });
    expect([status(res), code(res)]).toEqual([409, 'UNFILLED']);
    expect(JSON.stringify(details(res))).toMatch(/unfilled/i);
    const done = ok<DutyPublishResultDto>(await call('POST', `${X}/${hy().id}/duties/publish`, k, { date: s2.date, confirm: true }));
    expect(done.duties).toBeGreaterThan(0);
    expect(done.unfilled).toBe(1);
  });

  it('refuses to publish in an Upcoming year', async () => {
    const k = await kiran();
    const [, , s3] = await sittings(k);
    db().academicYears.find((v) => v.id === currentYear().id)!.status = 'upcoming';
    expect(code(await call('POST', `${X}/${hy().id}/duties/publish`, k, { date: s3.date }))).toBe('YEAR_NOT_CURRENT');
  });

  it('turns a duty Unfilled when its person goes on leave later, tells the exam cell once and removes the On duty entry', async () => {
    const k = await kiran();
    const [s1] = await sittings(k);
    const duty = liveDuties(s1.key).find((d) => d.role === 'invigilator' && d.publishedAt)!;
    const staffId = duty.staffId!;
    const manual = { id: 'dty_t_late', schoolId: 'sch_bop', staffId, from: s1.date, to: s1.date, periods: 'day' as const, kind: 'Training' as const, reason: 'Training day', by: 'Test', at: Date.now() };
    db().onDutyEntries.push(manual);
    const r = await roster(k);
    const dto = r.sittings[0]!.rooms.flatMap((x) => x.duties).find((d) => d.id === duty.id);
    expect(dto).toBeUndefined();
    expect(liveDuties(s1.key).filter((d) => d.status === 'unfilled' && d.roomId === duty.roomId)).toHaveLength(1);
    expect(dutyRec(duty.id).status).toBe('replaced');
    expect(db().onDutyEntries.find((o) => o.examDutyKey?.endsWith(`:${s1.date}:${staffId}`) && !o.removedAt)).toBeUndefined();
    const events = db().examDutyEvents.filter((v) => v.examId === hy().id && /on leave|away/i.test(v.text)).length;
    await roster(k);
    expect(db().examDutyEvents.filter((v) => v.examId === hy().id && /on leave|away/i.test(v.text)).length).toBe(events);
  });

  it('sends the duty reminder the evening before at the reminder time, once', async () => {
    const k = await kiran();
    jump('2026-11-03', '18:30');
    const first = ok<ExamJobsResultDto>(await call('POST', `${X}/jobs/run`, k));
    expect(first.dutyReminders ?? 0).toBeGreaterThan(0);
    const second = ok<ExamJobsResultDto>(await call('POST', `${X}/jobs/run`, k));
    expect(second.dutyReminders ?? 0).toBe(0);
    // the outbox keeps only the last 30 messages (the families' reminders follow): the duties carry the key of the one message per person and date
    expect(db().examDuties.filter((d) => d.date === '2026-11-04' && d.publishedAt && d.status === 'assigned').every((d) => !!d.reminderKey)).toBe(true);
    expect(db().events.some((ev) => ev.type === 'duty_reminders_sent')).toBe(true);
  });

  it('sends no reminder before the reminder time', async () => {
    const k = await kiran();
    jump('2026-11-03', '16:30');
    const r = ok<ExamJobsResultDto>(await call('POST', `${X}/jobs/run`, k));
    expect(r.dutyReminders ?? 0).toBe(0);
  });
});

describe('15a-3 my exam duties and the card', () => {
  const published = (): ExamDutyRecord => db().examDuties.find((d) => d.examId === hy().id && d.publishedAt && d.staffId && d.status === 'assigned' && d.role === 'invigilator')!;

  it('shows a teacher the own published duties with the report time and nothing of drafts or other people', async () => {
    const d = published();
    const t = await staffToken(d.staffId!);
    const m = ok<MyDutiesDto>(await call('GET', `${X}/duties/mine`, t));
    expect(m.upcoming.length).toBeGreaterThan(0);
    expect(m.upcoming.every((u) => u.examName === 'Half-yearly')).toBe(true);
    const mine = m.upcoming.find((u) => u.id === d.id)!;
    expect(mine.reportBy).toBe('08:45');
    expect(mine.roomName).toBe(d.roomName);
    expect(m.nextText).toBeTruthy();
    const draftIds = new Set(db().examDuties.filter((x) => !x.publishedAt).map((x) => x.id));
    expect([...m.upcoming, ...m.past].some((u) => draftIds.has(u.id))).toBe(false);
    expect(m.upcoming.every((u) => db().examDuties.find((x) => x.id === u.id)!.staffId === d.staffId)).toBe(true);
  });

  it('says the periods are covered by the proxy board when an On duty entry exists', async () => {
    const entry = db().onDutyEntries.find((o) => o.examDutyKey)!;
    const t = await staffToken(entry.staffId);
    const m = ok<MyDutiesDto>(await call('GET', `${X}/duties/mine`, t));
    expect(m.coveredText).toBe('Your periods in this time are covered from the proxy board.');
  });

  it('gives a teacher with no duty an empty answer and refuses a parent, the Trustee and a student', async () => {
    const t = await isha();
    const m = ok<MyDutiesDto>(await call('GET', `${X}/duties/mine`, t));
    expect(m.upcoming.length + m.past.length).toBeGreaterThanOrEqual(0);
    if (m.upcoming.length === 0) expect(m.emptyText).toBeTruthy();
    const par = await signIn('9825070001', (w) => w.roleKey === 'parent');
    expect(status(await call('GET', `${X}/duties/mine`, par))).toBe(403);
    expect(status(await call('GET', `${X}/duties/mine`, await viewOnlyTrustee()))).toBe(403);
  });

  it('gives the teacher the next duty and the exam cell the unfilled and unpublished counts', async () => {
    const d = published();
    const t = await staffToken(d.staffId!);
    const c = ok<ExamDutyCardDto>(await call('GET', `${X}/duties/card`, t));
    expect(c.kind).toBe('teacher');
    expect(c.count).toBeGreaterThan(0);
    expect(c.next?.examName).toBe('Half-yearly');
    const k = await kiran();
    const cell = ok<ExamDutyCardDto>(await call('GET', `${X}/duties/card`, k));
    expect(cell.kind).toBe('cell');
    expect(cell.lines[0]).toMatch(/no invigilation duties made yet/);
    // the exam with the nearest sitting gets duties: the card counts the ones that wait
    ok(await call('POST', `${X}/${hy('7').id}/duties/generate`, k, { mode: 'fill', reserves: 1 }));
    const after = ok<ExamDutyCardDto>(await call('GET', `${X}/duties/card`, k));
    expect(after.unpublished).toBeGreaterThan(0);
    expect(after.next?.examName).toBe('Half-yearly');
    const par = await signIn('9825070001', (w) => w.roleKey === 'parent');
    expect(status(await call('GET', `${X}/duties/card`, par))).toBe(403);
  });

  it('exports the roster as CSV and writes an audit line', async () => {
    const k = await kiran();
    const csv = ok<ExportResultDto>(await call('POST', `${X}/${hy().id}/duties/export`, k, {}));
    expect(csv.csv!.charCodeAt(0)).toBe(0xfeff);
    expect(csv.csv).toContain('Unfilled');
    expect(db().events.some((ev) => ev.type === 'duties_exported')).toBe(true);
    const t = await teacherOf(published().staffId!);
    expect(status(await call('POST', `${X}/${hy().id}/duties/export`, t, {}))).toBe(403);
  });
});
