import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type {
  ActionResultDto,
  AllowanceDto,
  AllowanceSendResultDto,
  AssignResultDto,
  AutoAssignResultDto,
  BoardDto,
  CandidatesDto,
  CountsDto,
  ExemptionDto,
  FallbackOptionsDto,
  LogDto,
  LogExportDto,
  MayMarkDto,
  MyProxiesDto,
  OnDutyDto,
  OnDutyListDto,
  PeriodDto,
  RegistersDto,
  RulesDto,
  SheetDto,
  SubHomeDto,
} from '@/api/dto/substitutions';
import { addDaysIso } from '@/domain/academic';
import { monthOf, prevMonth } from '@/domain/staffAttendance';
import { CellBook } from '@/domain/timetable';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';
import { rulesRecordOf } from './attendanceService';
import { dayOf } from './collectionService';
import type { LeaveApplicationRecord, StaffRecord, SubstitutionRecord } from './db';
import { calendarKind } from './staffAttendanceService';
import { runProxyClock } from './substitutionClock';
import { awayOnDate, proxyRulesRec, publishedCells, weekMatches, weekOfDate } from './substitutionCore';
import { ttDayOf } from './timetableService';
import { pinWorkingDay } from '@/test/pinWorkingDay';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string> } } };

const call = (method: string, url: string, token: string, body?: unknown, params?: Record<string, string>): Promise<Res> => handleMockRequest({ method, url, body, token, params });
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
const message = (res: Res) => ('error' in res ? res.error.data.message : '');
const fields = (res: Res) => ('error' in res ? (res.error.data.fields ?? {}) : {});
const lastSms = () => getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '';
const lastOtp = () => /^(\d{6})/.exec(lastSms())?.[1] ?? '';

async function signIn(mobile: string, pick: (w: WorkspaceDto) => boolean): Promise<string> {
  const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } }));
  const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
  const ws = auth.session.workspaces.find(pick);
  if (!ws) throw new Error('no matching workspace');
  if (auth.session.activeWorkspaceId !== ws.id) ok(await call('POST', '/auth/session/workspace', auth.token, { workspaceId: ws.id }));
  return auth.token;
}

const school = (roleKey: string) => (w: WorkspaceDto) => w.roleKey === roleKey && w.school?.id === 'sch_bop';
const kiran = () => signIn('9825030001', school('principal'));
const rohan = () => signIn('9825040001', school('administrative_officer'));
const owner = () => signIn('9825020001', (w) => w.kind === 'trust');
const roleToken = (roleKey: string) => {
  const db = getDb();
  const a = db.assignments.find((x) => x.roleKey === roleKey && x.schoolId === 'sch_bop')!;
  return signIn(db.people.find((p) => p.id === a.personId)!.mobile, school(roleKey));
};
const hr = () => roleToken('hr_executive');
const teacherToken = (staffId: string) => {
  const db = getDb();
  const st = db.staff.find((s) => s.id === staffId)!;
  return signIn(db.people.find((p) => p.id === st.personId)!.mobile, (w) => w.school?.id === 'sch_bop');
};

const S = '/schools/sch_bop/substitutions';
const today = (): string => dayOf(Date.now());

pinWorkingDay();
const live = it;

beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0, 0);
});

const school_ = () => getDb().schools.find((s) => s.id === 'sch_bop')!;
const sx = () => ({ db: getDb(), school: school_(), now: Date.now(), today: today() });

/** Removes what the demo made for today so a test starts from a known state. */
function clearToday(): void {
  const db = getDb();
  db.substitutions.length = 0;
  db.onDutyEntries.length = 0;
  db.staffAbsentMarks = db.staffAbsentMarks.filter((m) => m.date !== today());
}

/** Teachers who are not away today, busiest first (with their slots today). */
function busiest(): { staff: StaffRecord; slots: string[] }[] {
  const db = getDb();
  const day = ttDayOf(today())!;
  const week = weekOfDate(db, school_(), today());
  const book = new CellBook(publishedCells(db, school_(), today()));
  const away = awayOnDate(sx(), today());
  const out: { staff: StaffRecord; slots: string[] }[] = [];
  for (const st of db.staff.filter((s) => s.schoolId === 'sch_bop' && s.status === 'active')) {
    if (away.has(st.id) || st.id === 'BOP-0014') continue;
    const cells = book.ofStaff(st.id).filter((c) => c.day === day && weekMatches(c.week, week));
    if (cells.length > 0) out.push({ staff: st, slots: cells.sort((a, b) => a.start - b.start).map((c) => c.slot) });
  }
  return out.sort((a, b) => b.slots.length - a.slots.length || a.staff.id.localeCompare(b.staff.id));
}

const board = async (tok: string, date?: string) => ok<BoardDto>(await call('GET', S, tok, undefined, date ? { date } : undefined));
const periods = (b: BoardDto): PeriodDto[] => b.teachers.flatMap((t) => t.periods);
const cands = async (tok: string, key: string) => ok<CandidatesDto>(await call('GET', `${S}/needs/${encodeURIComponent(key)}/candidates`, tok));
const assign = (tok: string, needKey: string, substituteId: string, extra: Record<string, unknown> = {}) => call('POST', `${S}/assign`, tok, { needKey, substituteId, ...extra });

/** Puts a teacher on duty for the whole of today as the Principal does, so the needs are known. */
async function sendOnDuty(tok: string, staffId: string, slots: 'day' | string[] = 'day'): Promise<OnDutyDto> {
  return ok<OnDutyDto>(await call('POST', `${S}/on-duty`, tok, { staffId, from: today(), to: today(), periods: slots, kind: 'Exam duty', reason: 'Supervising the unit test' }));
}

/** An extra row that counts towards a person's limits without being on the timetable. */
function fakeRow(staffId: string, slot: string, hour: string, date = today()): SubstitutionRecord {
  const row: SubstitutionRecord = {
    id: `sub_fake_${slot}`,
    schoolId: 'sch_bop',
    date,
    divisionId: getDb().divisions.find((d) => d.schoolId === 'sch_bop')!.id,
    slot,
    start: `${hour}:00`,
    end: `${hour}:30`,
    subjectId: null,
    absentStaffId: 'BOP-0001',
    source: 'Marked absent',
    cover: 'Teacher',
    substituteId: staffId,
    status: 'Assigned',
    late: false,
    notifiedAt: null,
    revisedAt: null,
    ratePaise: 0,
    by: 'Test',
    at: Date.now(),
  };
  getDb().substitutions.push(row);
  return row;
}

describe('13e seed', () => {
  live('has the starter rules and a morning with teachers away, some periods already covered', async () => {
    const db = getDb();
    const rec = db.proxyRules.find((r) => r.schoolId === 'sch_bop')!;
    expect(rec.saved).toBe(false);
    expect(rec.rules.maxPerDay).toBe(2);
    expect(rec.rules.maxPerWeek).toBe(4);
    expect(rec.rules.allowanceMode).toBe('none');
    const b = await board(await kiran());
    expect(b.tiles.away).toBeGreaterThanOrEqual(3);
    expect(b.tiles.toCover).toBeGreaterThanOrEqual(8);
    expect(b.tiles.covered).toBe(5);
    expect(b.tiles.limitText).toBe('2 per day, 4 per week');
    expect(b.teachers.map((t) => t.source)).toEqual(expect.arrayContaining(['Approved leave', 'On duty', 'Marked absent']));
  });

  live('the demo is made once per day and a new day makes it again', async () => {
    const db = getDb();
    const tok = await kiran();
    await board(tok);
    const n = db.substitutions.length;
    await board(tok);
    expect(db.substitutions.length).toBe(n);
    db.proxyRules.find((r) => r.schoolId === 'sch_bop')!.demoKey = 'old';
    clearToday();
    await board(tok);
    expect(db.substitutions.length).toBeGreaterThan(0);
  });
});

describe('Access', () => {
  live('the Principal, the Vice Principal and the Administrative Officer run the chart, a teacher and HR cannot open the board', async () => {
    expect((await board(await kiran())).can.manage).toBe(true);
    expect((await board(await rohan())).can.manage).toBe(true);
    expect(code(await call('GET', S, await teacherToken('BOP-0014')))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', S, await hr()))).toBe('NOT_ALLOWED');
  });

  live('a Trustee reads the board but cannot assign, and HR reads the log', async () => {
    const tr = await owner();
    const b = await board(tr);
    expect(b.can.manage).toBe(false);
    expect(b.can.readOnlyReason).toMatch(/Trustees/);
    const open = periods(b).find((p) => p.state === 'Open');
    if (open) expect(code(await assign(tr, open.key, 'BOP-0014'))).toBe('READ_ONLY');
    expect(ok<LogDto>(await call('GET', `${S}/log`, await hr())).can.log).toBe(true);
    expect(code(await call('GET', `${S}/log`, await teacherToken('BOP-0014')))).toBe('NOT_ALLOWED');
  });

  live('the Administrative Officer loses the chart when the Principal switches it off', async () => {
    const tok = await kiran();
    const rules = ok<RulesDto>(await call('GET', `${S}/rules`, tok)).rules;
    ok(await call('PUT', `${S}/rules`, tok, { ...rules, administrativeOfficerRuns: false }));
    expect(code(await call('GET', S, await rohan()))).toBe('NOT_ALLOWED');
  });

  live('a Coordinator sees only the classes of their scope', async () => {
    const db = getDb();
    const coordinator = db.assignments.find((a) => a.roleKey === 'coordinator' && a.schoolId === 'sch_bop');
    if (!coordinator) return;
    const tok = await roleToken('coordinator');
    const b = await board(tok);
    expect(b.scopeText).not.toBe('Whole school');
    expect(periods(b).every((p) => p.canAct)).toBe(true);
  });
});

describe('Needs', () => {
  live('an On duty entry for a whole day makes one need for every period the teacher has', async () => {
    clearToday();
    const t = busiest().find((x) => x.slots.length >= 2)!;
    const b0 = await board(await kiran());
    const before = periods(b0).length;
    await sendOnDuty(await kiran(), t.staff.id);
    const b = await board(await kiran());
    const mine = b.teachers.find((x) => x.staffId === t.staff.id)!;
    expect(mine.source).toBe('On duty');
    expect(mine.periods.map((p) => p.slot)).toEqual(t.slots);
    expect(periods(b).length).toBe(before + t.slots.length);
    expect(mine.periods.every((p) => p.state === 'Open')).toBe(true);
  });

  live('on duty for some periods only needs cover for those periods', async () => {
    clearToday();
    const t = busiest().find((x) => x.slots.length >= 2)!;
    await sendOnDuty(await kiran(), t.staff.id, [t.slots[0]!]);
    const mine = (await board(await kiran())).teachers.find((x) => x.staffId === t.staff.id)!;
    expect(mine.periods.map((p) => p.slot)).toEqual([t.slots[0]]);
    expect(mine.sourceText).toContain('Exam duty');
  });

  live('a half-day leave needs cover for that half only, and the two halves together are the whole day', async () => {
    clearToday();
    const db = getDb();
    const t = busiest().find((x) => x.slots.length >= 2)!;
    const base = db.leaveApplications.find((a) => a.schoolId === 'sch_bop')!;
    const app: LeaveApplicationRecord = { ...base, id: 'lva_half', staffId: t.staff.id, staffPersonId: t.staff.personId, from: today(), to: today(), status: 'Approved' as const, parts: [{ typeCode: 'CL', from: today(), to: today(), half: 'first' as const, days: 0.5 }] };
    db.leaveApplications.push(app);
    const tok = await kiran();
    const first = (await board(tok)).teachers.find((x) => x.staffId === t.staff.id);
    app.parts[0]!.half = 'second';
    const second = (await board(tok)).teachers.find((x) => x.staffId === t.staff.id);
    if (first) expect(first.sourceText).toContain('first half');
    if (second) expect(second.sourceText).toContain('second half');
    expect((first?.periods.length ?? 0) + (second?.periods.length ?? 0)).toBe(t.slots.length);
    expect((first?.periods ?? []).every((p) => !(second?.periods ?? []).some((q) => q.key === p.key))).toBe(true);
  });

  live('a pending leave creates needs tagged Pending leave, unless the rule is off', async () => {
    clearToday();
    const db = getDb();
    const t = busiest()[0]!;
    const base = db.leaveApplications.find((a) => a.schoolId === 'sch_bop')!;
    db.leaveApplications.push({ ...base, id: 'lva_pend', staffId: t.staff.id, staffPersonId: t.staff.personId, from: today(), to: today(), status: 'Pending' as const, parts: [{ typeCode: 'CL', from: today(), to: today(), half: 'none' as const, days: 1 }] });
    const tok = await kiran();
    expect((await board(tok)).teachers.find((x) => x.staffId === t.staff.id)?.source).toBe('Pending leave');
    const rules = ok<RulesDto>(await call('GET', `${S}/rules`, tok)).rules;
    ok(await call('PUT', `${S}/rules`, tok, { ...rules, pendingCreatesNeeds: false }));
    expect((await board(tok)).teachers.find((x) => x.staffId === t.staff.id)).toBeUndefined();
  });

  live('a person with a pending leave is never suggested as a substitute', async () => {
    clearToday();
    const db = getDb();
    const [away, other] = busiest();
    await sendOnDuty(await kiran(), away!.staff.id);
    const base = db.leaveApplications.find((a) => a.schoolId === 'sch_bop')!;
    db.leaveApplications.push({ ...base, id: 'lva_p2', staffId: other!.staff.id, staffPersonId: other!.staff.personId, from: today(), to: today(), status: 'Pending' as const, parts: [{ typeCode: 'CL', from: today(), to: today(), half: 'none' as const, days: 1 }] });
    const tok = await kiran();
    const p = periods(await board(tok)).find((x) => x.state === 'Open' && x.canAct)!;
    const list = (await cands(tok, p.key)).candidates;
    expect(list.some((c) => c.staffId === other!.staff.id)).toBe(false);
  });

  it('a holiday or weekly off shows a calm note and no cards', async () => {
    const db = getDb();
    const sunday = (() => {
      let d = today();
      while (calendarKind(db, 'sch_bop', d).kind === 'working') d = addDaysIso(d, 1);
      return d;
    })();
    if (sunday > addDaysIso(today(), 14)) return;
    const b = await board(await kiran(), sunday);
    expect(b.dayNote).toMatch(/closed/);
    expect(b.teachers).toHaveLength(0);
  });

  it('the date is kept between today and the next 14 days', async () => {
    const tok = await kiran();
    expect((await board(tok, addDaysIso(today(), -3))).date).toBe(today());
    expect((await board(tok, addDaysIso(today(), 60))).date).toBe(addDaysIso(today(), 14));
  });
});

describe('Candidates', () => {
  live('lists up to six, starred first, with a reason line, and leaves out the absent teacher, exempt people and anyone with a class at that time', async () => {
    clearToday();
    const db = getDb();
    const t = busiest()[0]!;
    const tok = await kiran();
    await sendOnDuty(tok, t.staff.id);
    const p = periods(await board(tok))[0]!;
    const c = await cands(tok, p.key);
    expect(c.candidates.length).toBeLessThanOrEqual(6);
    expect(c.candidates.length).toBeGreaterThan(0);
    expect(c.candidates[0]!.starred).toBe(true);
    expect(c.candidates.filter((x) => x.starred)).toHaveLength(1);
    expect(c.candidates[0]!.reason).toMatch(/proxies? this week/);
    expect(c.candidates.some((x) => x.staffId === t.staff.id)).toBe(false);
    const exempt = db.staff.filter((s) => ['Principal', 'Vice Principal', 'Administrative Officer'].includes(db.designations.find((d) => d.id === s.designationId)?.name ?? ''));
    for (const e of exempt) expect(c.candidates.some((x) => x.staffId === e.id)).toBe(false);
    const day = ttDayOf(today())!;
    const book = new CellBook(publishedCells(db, school_(), today()));
    const busyAt = (id: string): boolean => book.ofStaff(id).some((cell) => cell.day === day && cell.slot === p.slot);
    for (const x of c.candidates) expect(busyAt(x.staffId)).toBe(false);
  });

  live('a person at the weekly or daily limit is listed last and needs a reason', async () => {
    clearToday();
    const tok = await kiran();
    const [away, ...rest] = busiest();
    await sendOnDuty(tok, away!.staff.id);
    const p = periods(await board(tok))[0]!;
    const first = (await cands(tok, p.key)).candidates[0]!;
    fakeRow(first.staffId, 'P97', '16');
    fakeRow(first.staffId, 'P98', '17');
    const c = await cands(tok, p.key);
    const hit = c.candidates.find((x) => x.staffId === first.staffId);
    if (hit) {
      expect(hit.needsOverride).toBe(true);
      expect(hit.overrideText).toMatch(/daily limit of 2/);
      expect(c.candidates.indexOf(hit)).toBeGreaterThan(0);
    }
    expect(c.candidates.find((x) => x.starred)?.staffId).not.toBe(first.staffId);
    expect(rest.length).toBeGreaterThan(0);
  });

  live('a person who is away that day is not offered', async () => {
    clearToday();
    const tok = await kiran();
    const [a, b] = busiest();
    await sendOnDuty(tok, a!.staff.id);
    await sendOnDuty(tok, b!.staff.id);
    const board1 = await board(tok);
    const p = periods(board1).find((x) => board1.teachers.find((t) => t.staffId === a!.staff.id)?.periods.includes(x))!;
    expect((await cands(tok, p.key)).candidates.some((x) => x.staffId === b!.staff.id)).toBe(false);
  });
});

describe('Assign, change, remove', () => {
  live('assigns a substitute, tells them, and shows who did it', async () => {
    clearToday();
    const tok = await kiran();
    const t = busiest()[0]!;
    await sendOnDuty(tok, t.staff.id);
    const p = periods(await board(tok))[0]!;
    const pick = (await cands(tok, p.key)).candidates[0]!;
    const sent = getDb().outbox.length;
    const r = ok<AssignResultDto>(await assign(tok, p.key, pick.staffId));
    expect(r.period.state).toBe('Assigned');
    expect(r.period.substituteName).toBe(pick.name);
    expect(r.period.byName).toBe('Kiran Desai');
    expect(r.period.notified).toBe(true);
    expect(r.message).toContain(pick.name);
    expect(getDb().outbox.length).toBeGreaterThan(sent);
    expect(getDb().outbox[0]!.body).toMatch(/Proxy/);
  });

  live('assigning the same person again is refused, changing needs a confirm, and the old substitute is told', async () => {
    clearToday();
    const tok = await kiran();
    const t = busiest()[0]!;
    await sendOnDuty(tok, t.staff.id);
    const p = periods(await board(tok))[0]!;
    const list = (await cands(tok, p.key)).candidates;
    ok(await assign(tok, p.key, list[0]!.staffId));
    expect(code(await assign(tok, p.key, list[0]!.staffId))).toBe('ALREADY_ASSIGNED');
    expect(code(await assign(tok, p.key, list[1]!.staffId))).toBe('CONFIRM_REPLACE');
    const sent = getDb().outbox.length;
    const r = ok<AssignResultDto>(await assign(tok, p.key, list[1]!.staffId, { confirm: true }));
    expect(r.period.substituteId).toBe(list[1]!.staffId);
    expect(getDb().outbox.length - sent).toBe(2);
    expect(getDb().substitutions.filter((x) => x.status !== 'Removed')).toHaveLength(1);
  });

  live('refuses a non-teacher, an exempt person, an away person and a period that needs no cover', async () => {
    clearToday();
    const db = getDb();
    const tok = await kiran();
    const [a, b] = busiest();
    await sendOnDuty(tok, a!.staff.id);
    await sendOnDuty(tok, b!.staff.id);
    const p = periods(await board(tok))[0]!;
    const clerk = db.staff.find((s) => s.schoolId === 'sch_bop' && db.designations.find((d) => d.id === s.designationId)?.name === 'Office Clerk')!;
    expect(code(await assign(tok, p.key, clerk.id))).toBe('NOT_TEACHER');
    expect(code(await assign(tok, p.key, b!.staff.id))).toBe('NOT_AWAY');
    const principal = db.staff.find((s) => db.designations.find((d) => d.id === s.designationId)?.name === 'Principal' && s.schoolId === 'sch_bop');
    if (principal) expect(['EXEMPT', 'NOT_TEACHER']).toContain(code(await assign(tok, p.key, principal.id)));
    expect(code(await assign(tok, `${today()}|${p.divisionId}|P99`, 'BOP-0014'))).toBe('NOT_AWAY');
    expect(code(await assign(tok, 'garbage', 'BOP-0014'))).toBe('VALIDATION_ERROR');
  });

  live('a person busy at that time is refused with CANDIDATE_BUSY', async () => {
    clearToday();
    const tok = await kiran();
    const [a, ...rest] = busiest();
    await sendOnDuty(tok, a!.staff.id);
    const p = periods(await board(tok))[0]!;
    const day = ttDayOf(today())!;
    const book = new CellBook(publishedCells(getDb(), school_(), today()));
    const clash = rest.find((r) => book.ofStaff(r.staff.id).some((c) => c.day === day && c.slot === p.slot));
    if (!clash) return;
    expect(code(await assign(tok, p.key, clash.staff.id))).toBe('CANDIDATE_BUSY');
  });

  live('past the daily limit needs a reason of 10 to 200 characters, and the reason is kept', async () => {
    clearToday();
    const tok = await kiran();
    const [a] = busiest();
    await sendOnDuty(tok, a!.staff.id);
    const p = periods(await board(tok))[0]!;
    const pick = (await cands(tok, p.key)).candidates[0]!;
    fakeRow(pick.staffId, 'P97', '16');
    fakeRow(pick.staffId, 'P98', '17');
    const res = await assign(tok, p.key, pick.staffId);
    expect(code(res)).toBe('OVER_LIMIT');
    expect(message(res)).toMatch(/daily limit of 2/);
    expect(fields(res).overrideReason).toBeDefined();
    expect(code(await assign(tok, p.key, pick.staffId, { overrideReason: 'too short' }))).toBe('OVER_LIMIT');
    const r = ok<AssignResultDto>(await assign(tok, p.key, pick.staffId, { overrideReason: 'Exam invigilation clash, no one else is free' }));
    expect(r.period.overrideReason).toBe('Exam invigilation clash, no one else is free');
  });

  live('removing needs a reason, reopens the period and tells the substitute', async () => {
    clearToday();
    const tok = await kiran();
    const [a] = busiest();
    await sendOnDuty(tok, a!.staff.id);
    const p = periods(await board(tok))[0]!;
    const pick = (await cands(tok, p.key)).candidates[0]!;
    const done = ok<AssignResultDone>(await assign(tok, p.key, pick.staffId));
    const id = done.period.substitutionId!;
    expect(code(await call('POST', `${S}/${id}/remove`, tok, { reason: 'abc' }))).toBe('VALIDATION_ERROR');
    ok(await call('POST', `${S}/${id}/remove`, tok, { reason: 'Teacher is back early' }));
    const after = periods(await board(tok)).find((x) => x.key === p.key)!;
    expect(after.state).toBe('Open');
    const row = getDb().substitutions.find((r) => r.id === id)!;
    expect(row.status).toBe('Removed');
    expect(row.removeReason).toBe('Teacher is back early');
    expect(getDb().outbox[0]!.body).toMatch(/removed/i);
    expect(code(await call('POST', `${S}/${id}/remove`, tok, { reason: 'Again please' }))).toBe('NOT_FOUND');
  });

  live('a closed month refuses a change', async () => {
    clearToday();
    const tok = await kiran();
    const [a] = busiest();
    await sendOnDuty(tok, a!.staff.id);
    const p = periods(await board(tok))[0]!;
    getDb().attendanceMonths.push({ id: 'amn_x', schoolId: 'sch_bop', month: monthOf(today()), status: 'Locked', keepOpen: false, reopenedCount: 0, lockedBy: 'HR', lockedAt: Date.now() });
    expect(code(await assign(tok, p.key, 'BOP-0014'))).toBe('MONTH_LOCKED');
  });
});

type AssignResultDone = AssignResultDto;

describe('Auto-assign', () => {
  live('fills open periods with the first suggestion, never past a limit, and says what it could not do', async () => {
    clearToday();
    const tok = await kiran();
    const [a] = busiest();
    await sendOnDuty(tok, a!.staff.id);
    const open = periods(await board(tok)).length;
    const r = ok<AutoAssignResultDto>(await call('POST', `${S}/auto-assign`, tok, { date: today() }));
    expect(r.assigned + r.noTeacher + r.skipped).toBe(open);
    expect(r.assigned).toBeGreaterThan(0);
    const rows = getDb().substitutions.filter((x) => x.status !== 'Removed');
    const per = new Map<string, number>();
    for (const row of rows) per.set(row.substituteId!, (per.get(row.substituteId!) ?? 0) + 1);
    for (const n of per.values()) expect(n).toBeLessThanOrEqual(2);
    expect(rows.every((x) => !x.overrideReason)).toBe(true);
    expect(r.message).toContain('assigned');
  });

  live('a whole-day need of a pre-primary class is never auto-assigned', async () => {
    clearToday();
    const db = getDb();
    const year = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
    const pre = db.divisions.find((d) => d.yearId === year.id && db.classes.find((c) => c.id === d.classId)?.key === 'nursery');
    const ct = pre ? db.classTeachers.find((r) => r.divisionId === pre.id && r.role === 'class' && !r.to) : undefined;
    if (!pre || !ct) return;
    const tok = await kiran();
    await sendOnDuty(tok, ct.staffId);
    const b = await board(tok);
    const whole = periods(b).find((p) => p.wholeDay);
    expect(whole?.slot).toBe('DAY');
    const r = ok<AutoAssignResultDto>(await call('POST', `${S}/auto-assign`, tok, { date: today() }));
    expect(r.skipped).toBeGreaterThanOrEqual(1);
    expect((await board(tok)).teachers.flatMap((t) => t.periods).find((p) => p.wholeDay)?.state).toBe('Open');
  });
});

describe('When the cause changes', () => {
  live('a teacher who comes back shows Teacher has arrived and Release all frees the proxies', async () => {
    clearToday();
    const tok = await kiran();
    const [a] = busiest();
    const entry = await sendOnDuty(tok, a!.staff.id);
    ok(await call('POST', `${S}/auto-assign`, tok, { date: today() }));
    expect(getDb().substitutions.length).toBeGreaterThan(0);
    ok(await call('DELETE', `${S}/on-duty/${entry.id}`, tok));
    const b = await board(tok);
    const t = b.teachers.find((x) => x.staffId === a!.staff.id)!;
    expect(t.periods.every((p) => p.state === 'Needs attention')).toBe(true);
    expect(t.periods[0]!.attention).toBe('Teacher has arrived');
    expect(t.canRelease).toBe(true);
    expect(b.banners.some((x) => x.kind === 'arrived')).toBe(true);
    const short = await call('POST', `${S}/release`, tok, { date: today(), staffId: a!.staff.id, reason: 'no' });
    expect(code(short)).toBe('VALIDATION_ERROR');
    expect(fields(short).reason).toContain('Give a reason');
    const told = getDb().outbox.length;
    ok(await call('POST', `${S}/release`, tok, { date: today(), staffId: a!.staff.id, reason: 'The teacher is back.' }));
    expect(getDb().substitutions.filter((r) => r.absentStaffId === a!.staff.id && r.removeReason === 'The teacher is back.').length).toBeGreaterThan(0);
    expect(getDb().outbox.slice(0, getDb().outbox.length - told).some((m) => m.body.includes('The teacher is back.'))).toBe(true);
    expect((await board(tok)).teachers.find((x) => x.staffId === a!.staff.id)).toBeUndefined();
    expect(code(await call('POST', `${S}/release`, tok, { date: today(), staffId: a!.staff.id }))).toBe('NOTHING_TO_RELEASE');
  });

  live('a cancelled leave shows Leave cancelled, not Teacher has arrived', async () => {
    clearToday();
    const db = getDb();
    const tok = await kiran();
    const [a] = busiest();
    const base = db.leaveApplications.find((x) => x.schoolId === 'sch_bop')!;
    const app: LeaveApplicationRecord = { ...base, id: 'lva_c', staffId: a!.staff.id, staffPersonId: a!.staff.personId, from: today(), to: today(), status: 'Approved' as const, parts: [{ typeCode: 'CL', from: today(), to: today(), half: 'none' as const, days: 1 }] };
    db.leaveApplications.push(app);
    ok(await call('POST', `${S}/auto-assign`, tok, { date: today() }));
    app.status = 'Cancelled';
    const t = (await board(tok)).teachers.find((x) => x.staffId === a!.staff.id)!;
    expect(t.periods[0]!.attention).toBe('Leave cancelled');
  });

  live('a substitute who becomes away makes the row Needs attention, and it clears when they are back', async () => {
    clearToday();
    const db = getDb();
    const tok = await kiran();
    const [a] = busiest();
    await sendOnDuty(tok, a!.staff.id);
    const p = periods(await board(tok))[0]!;
    const pick = (await cands(tok, p.key)).candidates[0]!;
    ok(await assign(tok, p.key, pick.staffId));
    db.staffAbsentMarks.push({ id: 'sam_t', schoolId: 'sch_bop', staffId: pick.staffId, date: today(), reason: 'Unwell', by: 'HR', at: Date.now() });
    const away = periods(await board(tok)).find((x) => x.key === p.key)!;
    expect(away.state).toBe('Needs attention');
    expect(away.attention).toBe('Substitute is away');
    db.staffAbsentMarks = db.staffAbsentMarks.filter((m) => m.id !== 'sam_t');
    expect(periods(await board(tok)).find((x) => x.key === p.key)!.state).toBe('Assigned');
  });

  live('a changed bell time moves the row and marks a clash', async () => {
    clearToday();
    const tok = await kiran();
    const [a] = busiest();
    await sendOnDuty(tok, a!.staff.id);
    const p = periods(await board(tok))[0]!;
    const pick = (await cands(tok, p.key)).candidates[0]!;
    ok(await assign(tok, p.key, pick.staffId));
    const row = getDb().substitutions.find((r) => r.status !== 'Removed')!;
    row.start = '05:00';
    row.end = '05:30';
    const again = periods(await board(tok)).find((x) => x.key === p.key)!;
    expect(again.start).toBe(p.start);
    expect(getDb().substitutions.find((r) => r.id === row.id)!.revisedAt).not.toBeNull();
  });
});

describe('Cannot take', () => {
  live('only the substitute can flag it, with a reason, and the managers are told', async () => {
    clearToday();
    const tok = await kiran();
    const [a] = busiest();
    await sendOnDuty(tok, a!.staff.id);
    const p = periods(await board(tok))[0]!;
    const pick = (await cands(tok, p.key)).candidates[0]!;
    const done = ok<AssignResultDto>(await assign(tok, p.key, pick.staffId));
    const id = done.period.substitutionId!;
    const other = (await cands(tok, p.key)).candidates.find((c) => c.staffId !== pick.staffId)!;
    expect(code(await call('POST', `${S}/${id}/cannot-take`, await teacherToken(other.staffId), { reason: 'Meeting' }))).toBe('NOT_YOURS');
    const mine = await teacherToken(pick.staffId);
    expect(code(await call('POST', `${S}/${id}/cannot-take`, mine, { reason: 'Other' }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', `${S}/${id}/cannot-take`, mine, {}))).toBe('VALIDATION_ERROR');
    ok(await call('POST', `${S}/${id}/cannot-take`, mine, { reason: 'Other', text: 'Parent meeting at the gate' }));
    const after = periods(await board(tok)).find((x) => x.key === p.key)!;
    expect(after.state).toBe('Needs attention');
    expect(after.attention).toBe('Cannot take: Parent meeting at the gate');
    expect(getDb().outbox.some((m) => /cannot take/i.test(m.body))).toBe(true);
    const m = ok<MyProxiesDto>(await call('GET', `${S}/mine`, mine));
    expect(m.today.find((x) => x.substitutionId === id)?.cannotTake).toBe('Parent meeting at the gate');
    expect(m.today.find((x) => x.substitutionId === id)?.canFlag).toBe(false);
  });
});

describe('Fallback', () => {
  live('lists the four options with warnings and a merge takes the class to another division', async () => {
    clearToday();
    const tok = await kiran();
    const [a] = busiest();
    await sendOnDuty(tok, a!.staff.id);
    const p = periods(await board(tok))[0]!;
    const o = ok<FallbackOptionsDto>(await call('GET', `${S}/options`, tok, undefined, { needKey: p.key }));
    expect(o.options.map((x) => x.type)).toEqual(['Merge', 'Library', 'PE or games', 'Supervised study']);
    const merge = o.options[0]!;
    if (merge.available) {
      const target = merge.merges[0]!;
      const r = ok<AssignResultDto>(await call('POST', `${S}/fallback`, tok, { needKey: p.key, type: 'Merge', receivingDivisionId: target.divisionId }));
      expect(r.period.cover).toBe('Merge');
      expect(r.period.receivingLabel).toBe(target.label);
      expect(r.period.coverText).toContain('Merged with');
    }
  });

  live('a merge above the limit needs a confirm, and a library period can name a supervisor', async () => {
    clearToday();
    const tok = await kiran();
    const [a] = busiest();
    await sendOnDuty(tok, a!.staff.id);
    const rules = ok<RulesDto>(await call('GET', `${S}/rules`, tok)).rules;
    ok(await call('PUT', `${S}/rules`, tok, { ...rules, mergeLimit: 10 }));
    const p = periods(await board(tok))[0]!;
    const o = ok<FallbackOptionsDto>(await call('GET', `${S}/options`, tok, undefined, { needKey: p.key }));
    const merge = o.options[0]!;
    if (merge.available && merge.merges[0] && merge.merges[0].combined > 10) {
      const body = { needKey: p.key, type: 'Merge', receivingDivisionId: merge.merges[0].divisionId };
      expect(code(await call('POST', `${S}/fallback`, tok, body))).toBe('TOO_LARGE');
      expect(code(await call('POST', `${S}/fallback`, tok, { ...body, confirm: true }))).toBe('OK');
    }
    const lib = o.options.find((x) => x.type === 'Library')!;
    const sup = lib.supervisors[0];
    const r = ok<AssignResultDto>(await call('POST', `${S}/fallback`, tok, { needKey: p.key, type: 'Library', ...(sup ? { supervisorId: sup.id } : {}) }));
    expect(r.period.cover).toBe('Library');
    expect(r.period.state).toBe('Assigned');
  });

  live('a division that cannot take the class is refused with NO_FALLBACK', async () => {
    clearToday();
    const tok = await kiran();
    const [a] = busiest();
    await sendOnDuty(tok, a!.staff.id);
    const p = periods(await board(tok))[0]!;
    expect(code(await call('POST', `${S}/fallback`, tok, { needKey: p.key, type: 'Merge', receivingDivisionId: p.divisionId }))).toBe('NO_FALLBACK');
  });
});

describe('On duty', () => {
  live('is validated, refuses days on approved leave and overlaps, and can be removed', async () => {
    clearToday();
    const db = getDb();
    const tok = await kiran();
    const [a, b] = busiest();
    const body = { staffId: a!.staff.id, from: today(), to: today(), periods: 'day' as const, kind: 'Exam duty' as const, reason: 'Supervising the unit test' };
    expect(fields(await call('POST', `${S}/on-duty`, tok, { ...body, reason: 'no' })).reason).toBeDefined();
    expect(code(await call('POST', `${S}/on-duty`, tok, { ...body, to: addDaysIso(today(), -1), from: today() }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', `${S}/on-duty`, tok, { ...body, from: addDaysIso(today(), -1), to: today() }))).toBe('PAST_DATE');
    expect(code(await call('POST', `${S}/on-duty`, tok, { ...body, periods: [] }))).toBe('VALIDATION_ERROR');
    const e = ok<OnDutyDto>(await call('POST', `${S}/on-duty`, tok, body));
    expect(code(await call('POST', `${S}/on-duty`, tok, body))).toBe('OVERLAP');
    const list = ok<OnDutyListDto>(await call('GET', `${S}/on-duty`, tok));
    expect(list.items.some((x) => x.id === e.id)).toBe(true);
    expect(list.slots.length).toBeGreaterThan(3);
    ok(await call('DELETE', `${S}/on-duty/${e.id}`, tok));
    expect(code(await call('DELETE', `${S}/on-duty/${e.id}`, tok))).toBe('NOT_FOUND');
    const base = db.leaveApplications.find((x) => x.schoolId === 'sch_bop')!;
    db.leaveApplications.push({ ...base, id: 'lva_od', staffId: b!.staff.id, staffPersonId: b!.staff.personId, from: today(), to: today(), status: 'Approved' as const, parts: [{ typeCode: 'CL', from: today(), to: today(), half: 'none' as const, days: 1 }] });
    expect(code(await call('POST', `${S}/on-duty`, tok, { ...body, staffId: b!.staff.id }))).toBe('ALREADY_ON_LEAVE');
    expect(code(await call('POST', `${S}/on-duty`, await teacherToken('BOP-0014'), body))).toBe('NOT_ALLOWED');
  });
});

describe('Rules and exempt staff', () => {
  live('only the Principal saves rules, with the brief messages, and a saved value drives the candidates', async () => {
    const tok = await kiran();
    const r = ok<RulesDto>(await call('GET', `${S}/rules`, tok));
    expect(r.starterNote).toMatch(/Starter values/);
    expect(r.rules.exemptDesignations).toEqual(expect.arrayContaining(['Principal', 'Counsellor']));
    const bad = await call('PUT', `${S}/rules`, tok, { ...r.rules, maxPerDay: 9 });
    expect(code(bad)).toBe('VALIDATION_ERROR');
    expect(fields(bad).maxPerDay).toBe('Enter a number from 1 to 8');
    expect(fields(await call('PUT', `${S}/rules`, tok, { ...r.rules, maxPerWeek: 41 })).maxPerWeek).toBe('Enter a number from 1 to 40');
    expect(code(await call('PUT', `${S}/rules`, await rohan(), r.rules))).toBe('NOT_ALLOWED');
    expect(code(await call('PUT', `${S}/rules`, await owner(), r.rules))).toBe('READ_ONLY');
    const saved = ok<RulesDto>(await call('PUT', `${S}/rules`, tok, { ...r.rules, maxPerDay: 1, maxPerWeek: 3 }));
    expect(saved.saved).toBe(true);
    expect(saved.starterNote).toBeNull();
    expect((await board(tok)).tiles.limitText).toBe('1 per day, 3 per week');
  });

  live('an allowance needs a rate, and exempt people are never offered', async () => {
    clearToday();
    const tok = await kiran();
    const r = ok<RulesDto>(await call('GET', `${S}/rules`, tok));
    expect(fields(await call('PUT', `${S}/rules`, tok, { ...r.rules, allowanceMode: 'per_proxy', rate: 0 })).rate).toBeDefined();
    const [a, b] = busiest();
    await sendOnDuty(tok, a!.staff.id);
    const p = periods(await board(tok))[0]!;
    const first = (await cands(tok, p.key)).candidates[0]!;
    const ex = ok<ExemptionDto>(await call('POST', `${S}/exemptions`, tok, { staffId: first.staffId, reason: 'On a reduced load this term', from: today() }));
    expect((await cands(tok, p.key)).candidates.some((x) => x.staffId === first.staffId)).toBe(false);
    expect(code(await assign(tok, p.key, first.staffId))).toBe('EXEMPT');
    expect(fields(await call('POST', `${S}/exemptions`, tok, { staffId: b!.staff.id, reason: 'no', from: today() })).reason).toBeDefined();
    ok(await call('DELETE', `${S}/exemptions/${ex.id}`, tok));
    expect((await cands(tok, p.key)).candidates.some((x) => x.staffId === first.staffId)).toBe(true);
    expect(code(await call('POST', `${S}/exemptions`, await rohan(), { staffId: first.staffId, reason: 'On a reduced load', from: today() }))).toBe('NOT_ALLOWED');
  });
});

describe('The sheet, the log and the counts', () => {
  live('the sheet lists every period, and sharing tells each substitute once', async () => {
    const tok = await kiran();
    const sh = ok<SheetDto>(await call('GET', `${S}/sheet`, tok));
    const b = await board(tok);
    expect(sh.rows).toHaveLength(periods(b).length);
    expect(sh.schoolName).toBe('Demo School Bopal');
    expect(sh.open).toBe(b.tiles.open);
    const people = new Set(getDb().substitutions.filter((r) => r.date === today() && r.status !== 'Removed').map((r) => r.substituteId)).size;
    const before = getDb().outbox.length;
    const r = ok<ActionResultDto>(await call('POST', `${S}/sheet/share`, tok, { date: today() }));
    expect(r.message).toContain(String(people));
    expect(getDb().outbox.length - before).toBe(people);
    expect(code(await call('POST', `${S}/sheet/share`, await owner(), { date: today() }))).toBe('READ_ONLY');
  });

  live('the sheet says Revised hh:mm only after a change that came after it was shared', async () => {
    const tok = await kiran();
    expect(ok<SheetDto>(await call('GET', `${S}/sheet`, tok)).revisedAt).toBeNull();
    ok(await call('POST', `${S}/sheet/share`, tok, { date: today() }));
    expect(ok<SheetDto>(await call('GET', `${S}/sheet`, tok)).revisedAt).toBeNull();
    vi.setSystemTime(Date.now() + 25 * 60_000);
    const row = getDb().substitutions.find((r) => r.date === today() && r.status === 'Assigned')!;
    ok(await call('POST', `${S}/${row.id}/remove`, tok, { reason: 'Changed after sharing' }));
    expect(ok<SheetDto>(await call('GET', `${S}/sheet`, tok)).revisedAt).toMatch(/^\d\d:\d\d$/);
    vi.setSystemTime(Date.now() - 25 * 60_000);
  });

  live('the log filters by person and exports CSV, and the counts read "N of 4"', async () => {
    const tok = await kiran();
    await board(tok);
    const all = ok<LogDto>(await call('GET', `${S}/log`, tok, undefined, { from: today(), to: today() }));
    expect(all.total).toBeGreaterThanOrEqual(5);
    const one = all.rows[0]!;
    const row = getDb().substitutions.find((r) => r.id === one.id)!;
    const f = ok<LogDto>(await call('GET', `${S}/log`, tok, undefined, { from: today(), to: today(), staffId: row.substituteId! }));
    expect(f.total).toBeGreaterThanOrEqual(1);
    expect(f.total).toBeLessThan(all.total + 1);
    const csv = ok<LogExportDto>(await call('GET', `${S}/log`, tok, undefined, { from: today(), to: today(), format: 'csv' }));
    expect(csv.csv.split('\n')[0]).toContain('Substitute');
    expect(csv.rows).toBe(all.total);
    const counts = ok<CountsDto>(await call('GET', `${S}/counts`, tok));
    const mine = counts.rows.find((c) => c.staffId === row.substituteId)!;
    expect(mine.weekText).toBe(`${mine.week} of 4`);
    expect(mine.week).toBeGreaterThanOrEqual(1);
  });
});

describe('Allowance', () => {
  function pastRows(staffId: string, n: number): void {
    const month = prevMonth(monthOf(today()));
    for (let i = 0; i < n; i++) {
      const r = fakeRow(staffId, `P9${i}`, '16', `${month}-1${i}`);
      r.id = `sub_old_${staffId}_${i}`;
      r.ratePaise = 15_000;
    }
  }

  it('is off until the Principal sets a rate, then counts periods above the free count and goes to approval', async () => {
    const tok = await kiran();
    const month = prevMonth(monthOf(today()));
    pastRows('BOP-0010', 4);
    const off = ok<AllowanceDto>(await call('GET', `${S}/allowance`, tok, undefined, { month }));
    expect(off.blocked).toMatch(/off/);
    const rules = ok<RulesDto>(await call('GET', `${S}/rules`, tok)).rules;
    ok(await call('PUT', `${S}/rules`, tok, { ...rules, allowanceMode: 'per_proxy', rate: 150, freePerMonth: 1 }));
    const a = ok<AllowanceDto>(await call('GET', `${S}/allowance`, tok, undefined, { month }));
    expect(a.blocked).toBeNull();
    const row = a.rows.find((r) => r.staffId === 'BOP-0010')!;
    expect(row).toMatchObject({ periods: 4, free: 1, paid: 3, amountPaise: 3 * 15_000 });
    expect(a.status).toBe('Not sent');
    const sent = ok<AllowanceSendResultDto>(await call('POST', `${S}/allowance/${month}/send`, tok, {}));
    expect(sent.requestNo).toMatch(/REQ-/);
    expect(code(await call('POST', `${S}/allowance/${month}/send`, tok, {}))).toBe('NOT_SENDABLE');
    expect(ok<AllowanceDto>(await call('GET', `${S}/allowance`, tok, undefined, { month })).status).toBe('Pending');
    const rec = getDb().proxyAllowances[0]!;
    ok(await call('POST', `/approvals/${rec.requestId}/approve`, await owner(), {}));
    expect(getDb().proxyAllowances[0]!.status).toBe('Approved');
    expect(ok<AllowanceDto>(await call('GET', `${S}/allowance`, tok, undefined, { month })).status).toBe('Approved');
  });

  it('cannot be sent for a month that is not over, and a rejected one can be sent again', async () => {
    const tok = await kiran();
    const rules = ok<RulesDto>(await call('GET', `${S}/rules`, tok)).rules;
    ok(await call('PUT', `${S}/rules`, tok, { ...rules, allowanceMode: 'per_proxy', rate: 100, freePerMonth: 0 }));
    expect(code(await call('POST', `${S}/allowance/${monthOf(today())}/send`, tok, {}))).toBe('MONTH_OPEN');
    pastRows('BOP-0010', 2);
    const month = prevMonth(monthOf(today()));
    ok(await call('POST', `${S}/allowance/${month}/send`, tok, {}));
    const rec = getDb().proxyAllowances[0]!;
    ok(await call('POST', `/approvals/${rec.requestId}/reject`, await owner(), { note: 'Please check the counts again' }));
    expect(getDb().proxyAllowances[0]!.status).toBe('Rejected');
    ok(await call('POST', `${S}/allowance/${month}/send`, tok, {}));
    expect(getDb().proxyAllowances[0]!.status).toBe('Pending');
  });

  it('is readable by HR and a Trustee but only sent by the people who run the chart or HR', async () => {
    const month = prevMonth(monthOf(today()));
    expect(ok<AllowanceDto>(await call('GET', `${S}/allowance`, await hr(), undefined, { month })).can.log).toBe(true);
    expect(code(await call('POST', `${S}/allowance/${month}/send`, await owner(), {}))).toBe('READ_ONLY');
    expect(code(await call('POST', `${S}/allowance/${month}/send`, await teacherToken('BOP-0014'), {}))).toBe('NOT_ALLOWED');
  });
});

describe('My proxies and Home', () => {
  live('a substitute sees their proxies with the week count, and a person without any sees a calm empty list', async () => {
    clearToday();
    const tok = await kiran();
    const [a] = busiest();
    await sendOnDuty(tok, a!.staff.id);
    const p = periods(await board(tok))[0]!;
    const pick = (await cands(tok, p.key)).candidates[0]!;
    ok(await assign(tok, p.key, pick.staffId));
    const mine = await teacherToken(pick.staffId);
    const m = ok<MyProxiesDto>(await call('GET', `${S}/mine`, mine));
    expect(m.today).toHaveLength(1);
    expect(m.today[0]!.period.key).toBe(p.key);
    expect(m.today[0]!.canFlag).toBe(true);
    expect(m.weekText).toBe('1 of 4');
    expect(m.weekCount).toBe(1);
    const free = busiest().find((x) => x.staff.id !== pick.staffId && x.staff.id !== a!.staff.id)!;
    const none = ok<MyProxiesDto>(await call('GET', `${S}/mine`, await teacherToken(free.staff.id)));
    expect(none.today).toHaveLength(0);
    expect(none.upcoming).toHaveLength(0);
  });

  live('the Home tiles: the Principal sees away and open, a teacher sees proxies today', async () => {
    clearToday();
    const tok = await kiran();
    const [a] = busiest();
    await sendOnDuty(tok, a!.staff.id);
    const p = periods(await board(tok))[0]!;
    const pick = (await cands(tok, p.key)).candidates[0]!;
    ok(await assign(tok, p.key, pick.staffId));
    const h = ok<SubHomeDto>(await call('GET', `${S}/home`, tok));
    expect(h.chart!.away).toBeGreaterThanOrEqual(1);
    expect(h.chart!.open).toBeGreaterThanOrEqual(0);
    const t = ok<SubHomeDto>(await call('GET', `${S}/home`, await teacherToken(pick.staffId)));
    expect(t.chart).toBeNull();
    expect(t.mine!.today).toBe(1);
  });
});

describe('Touch points with student attendance', () => {
  live('when the class teacher is away the substitute of the first period holds the register and may mark it', async () => {
    clearToday();
    const db = getDb();
    rulesRecordOf(db, 'sch_bop').rules.periodGroups = []; // the daily register is the one a substitute holds (period-wise classes are marked per period, see attendancePeriod.test.ts)
    const year = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
    const ct = db.classTeachers.find((r) => r.yearId === year.id && r.role === 'class' && !r.to && busiest().concat([]).length >= 0 && db.divisions.find((d) => d.id === r.divisionId && db.classes.find((c) => c.id === d.classId)?.key === '1'));
    if (!ct) return;
    const tok = await kiran();
    await sendOnDuty(tok, ct.staffId);
    const key = periods(await board(tok)).find((p) => p.divisionId === ct.divisionId);
    if (!key) return;
    const pick = (await cands(tok, key.key)).candidates[0]!;
    ok(await assign(tok, key.key, pick.staffId));
    const regs = ok<RegistersDto>(await call('GET', `${S}/registers`, tok));
    const mine = regs.items.find((r) => r.divisionId === ct.divisionId)!;
    expect(mine.classTeacherAway).toBe(true);
    expect(mine.holderKind).toBe('substitute');
    expect(mine.holderId).toBe(pick.staffId);
    const sub = await teacherToken(pick.staffId);
    expect(ok<MayMarkDto>(await call('GET', `${S}/may-mark`, sub, undefined, { divisionId: ct.divisionId })).may).toBe(true);
    const cards = ok<{ cards: { divisionId: string; canMark: boolean }[] }>(await call('GET', `/schools/sch_bop/attendance/today`, sub));
    expect(cards.cards.find((c) => c.divisionId === ct.divisionId)?.canMark).toBe(true);
    const other = busiest().find((x) => x.staff.id !== pick.staffId)!;
    expect(ok<MayMarkDto>(await call('GET', `${S}/may-mark`, await teacherToken(other.staff.id), undefined, { divisionId: ct.divisionId })).may).toBe(false);
    expect(code(await call('GET', `${S}/may-mark`, sub, undefined, { divisionId: 'nope' }))).toBe('NOT_FOUND');
  });

  live('a class with its class teacher present is held by the class teacher', async () => {
    clearToday();
    const regs = ok<RegistersDto>(await call('GET', `${S}/registers`, await kiran()));
    expect(regs.items.length).toBeGreaterThan(10);
    const held = regs.items.filter((r) => r.holderKind === 'class_teacher');
    expect(held.length).toBeGreaterThan(5);
  });
});

describe('Clock jobs: evening notice, morning list, period still open', () => {
  const told = (needle: string): number => getDb().outbox.filter((m) => m.body.includes(needle)).length;
  const principalPerson = () => getDb().assignments.find((a) => a.roleKey === 'principal' && a.schoolId === 'sch_bop')!.personId;
  const nextSchoolDay = (): string => {
    let d = addDaysIso(today(), 1);
    for (let i = 0; i < 10 && !(calendarKind(getDb(), 'sch_bop', d).kind === 'working' && ttDayOf(d)); i++) d = addDaysIso(d, 1);
    return d;
  };
  const sameDay = (hhmm: string) => vi.setSystemTime(new Date(`${today()}T${hhmm}:00+05:30`));

  live('at the evening time each substitute is told once about the next school day, and not about what they already know', async () => {
    clearToday();
    const target = nextSchoolDay();
    const [a, b] = busiest();
    const planned = fakeRow(a!.staff.id, 'P1', '08', target);
    const known = fakeRow(b!.staff.id, 'P2', '09', target);
    sameDay('17:50');
    runProxyClock(sx());
    expect(told('Planned proxy tomorrow')).toBe(0);
    sameDay('18:05');
    known.notifiedAt = Date.now();
    runProxyClock(sx());
    expect(told('Planned proxy tomorrow')).toBe(1);
    expect(planned.notifiedAt).not.toBeNull();
    expect(proxyRulesRec(getDb(), school_()).eveningSentFor).toBe(target);
    runProxyClock(sx());
    expect(told('Planned proxy tomorrow')).toBe(1);
  });

  live('in the morning the chart managers hear how many teachers are away, once, and substitutes are reminded', async () => {
    clearToday();
    const [a, b] = busiest();
    getDb().onDutyEntries.push({ id: 'dty_clock', schoolId: 'sch_bop', staffId: a!.staff.id, from: today(), to: today(), periods: [], kind: 'Exam duty', reason: 'Supervising the unit test', by: 'Test', at: Date.now() });
    const planned = fakeRow(b!.staff.id, 'P1', '08');
    sameDay('06:30');
    runProxyClock(sx());
    expect(told('away today')).toBe(0);
    sameDay('07:10');
    runProxyClock(sx());
    expect(told('away today')).toBeGreaterThanOrEqual(1);
    const text = getDb().outbox.find((m) => m.body.includes('away today'))!.body;
    expect(text).toMatch(/^1 teacher away today, \d+ periods? to cover/);
    expect(told('Proxy today')).toBe(1);
    expect(planned.notifiedAt).not.toBeNull();
    const n = getDb().outbox.length;
    runProxyClock(sx());
    expect(getDb().outbox.length).toBe(n);
    expect(principalPerson()).toBeTruthy();
  });

  live('a period that is about to start with nobody is told to the chart managers once', async () => {
    clearToday();
    const [a] = busiest();
    getDb().onDutyEntries.push({ id: 'dty_open', schoolId: 'sch_bop', staffId: a!.staff.id, from: today(), to: today(), periods: [], kind: 'Exam duty', reason: 'Supervising the unit test', by: 'Test', at: Date.now() });
    const first = periods(await board(await kiran())).sort((p, q) => p.start.localeCompare(q.start))[0]!;
    const [h, m] = first.start.split(':').map(Number) as [number, number];
    const startMin = h * 60 + m;
    const at = (min: number) => sameDay(`${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`);
    proxyRulesRec(getDb(), school_()).morningSentFor = today();
    at(startMin - 30);
    runProxyClock(sx());
    expect(told('has no teacher')).toBe(0);
    at(startMin - 5);
    runProxyClock(sx());
    const first_ = told('has no teacher');
    expect(first_).toBeGreaterThanOrEqual(1);
    runProxyClock(sx());
    expect(told('has no teacher')).toBe(first_);
  });
});
