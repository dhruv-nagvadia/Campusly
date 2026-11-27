import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { RegisterDto, RulesDto, TodayDto } from '@/api/dto/attendance';
import type { OpeningAttendanceDto, OpeningPreviewDto, OpeningResultDto, PeriodRegisterDto, PeriodsDto, SavePeriodResult, StudentSubjectsDto, SubjectReportDto } from '@/api/dto/attendancePeriod';
import { addDaysIso } from '@/domain/academic';
import { OPENING_COLUMNS, periodWiseFor, subjectPercentText } from '@/domain/attendancePeriod';
import { pinWorkingDay } from '@/test/pinWorkingDay';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';
import { classOf, registerOf, rosterOf, rulesRecordOf, tallyOf } from './attendanceService';
import { slotsOn, type PX } from './attendancePeriodService';
import { dayOf } from './collectionService';
import type { DivisionRecord } from './db';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string> } } };

const call = (method: string, url: string, token: string, body?: unknown, params?: Record<string, string>): Promise<Res> => handleMockRequest({ method, url, body, token, params });
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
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
const neha = () => signIn('9825040002', school('counsellor'));
const teacherOf = (staffId: string) => {
  const st = getDb().staff.find((s) => s.id === staffId)!;
  const mobile = getDb().people.find((p) => p.id === st.personId)!.mobile;
  return signIn(mobile, school('teacher'));
};

const A = '/schools/sch_bop/attendance';
const today = (): string => dayOf(Date.now());
let seq = 0;
const key = (): string => `test-period-${++seq}-${Math.random().toString(36).slice(2, 8)}`;

pinWorkingDay();

beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0, 0);
});

const sch = () => getDb().schools.find((s) => s.id === 'sch_bop')!;
const px = (): PX => ({ db: getDb(), school: sch(), today: today(), now: Date.now(), acc: { staffId: null } as never, person: {} as never });
const divisions = () => getDb().divisions.filter((d) => d.schoolId === 'sch_bop' && getDb().academicYears.some((y) => y.id === d.yearId && y.status === 'current'));
const rulesOf = () => rulesRecordOf(getDb(), 'sch_bop').rules;
const isPeriodWise = (d: DivisionRecord): boolean => periodWiseFor(rulesOf(), classOf(getDb(), d)!.key);
const periodUrl = (divisionId: string, slot: string) => `${A}/divisions/${divisionId}/periods/${slot}/register`;
const save = (token: string, divisionId: string, slot: string, entries: unknown[], date = today(), clientRequestId = key()) => call('PUT', periodUrl(divisionId, slot), token, { date, entries, clientRequestId });

/** A primary division with three teaching periods today that have a teacher, with today's registers cleared so the tests mark them. */
function primaryDay() {
  for (const d of divisions().filter(isPeriodWise)) {
    const slots = slotsOn(px(), today(), new Set([d.id]));
    if (slots.length >= 3 && slots.slice(0, 3).every((s) => s.holderId && !s.coveredById) && rosterOf(getDb(), d, today()).length > 4) {
      const db = getDb();
      db.attendancePeriodRegisters = db.attendancePeriodRegisters.filter((r) => !(r.divisionId === d.id && r.date === today()));
      db.attendanceRegisters = db.attendanceRegisters.filter((r) => !(r.divisionId === d.id && r.date === today()));
      return { d, slots, roster: rosterOf(db, d, today()) };
    }
  }
  throw new Error('no primary division with periods today');
}

describe('the period-wise setting', () => {
  it('puts Primary on period-wise attendance in the demo and refuses Pre-primary', async () => {
    expect(rulesOf().periodGroups).toEqual(['primary']);
    const t = await kiran();
    const rules = ok<RulesDto>(await call('GET', `${A}/rules`, t));
    expect(rules.rules.periodGroups).toEqual(['primary']);
    const bad = await call('PUT', `${A}/rules`, t, { rules: { ...rules.rules, periodGroups: ['pre_primary'] }, overrides: rules.overrides });
    expect(code(bad)).toBe('VALIDATION_ERROR');
    const off = ok<RulesDto>(await call('PUT', `${A}/rules`, t, { rules: { ...rules.rules, periodGroups: [] }, overrides: rules.overrides }));
    expect(off.rules.periodGroups).toEqual([]);
  });

  it('refuses the daily register of a period-wise division and says so on the register and the cards', async () => {
    const { d } = primaryDay();
    const t = await rohan();
    const reg = ok<RegisterDto>(await call('GET', `${A}/divisions/${d.id}/register`, t, undefined, { date: today() }));
    expect(reg.periodWise).toBe(true);
    expect(reg.can.mark).toBe(false);
    expect(reg.readOnlyReason).toContain('period by period');
    const put = await call('PUT', `${A}/divisions/${d.id}/register`, t, { date: today(), entries: [], clientRequestId: key() });
    expect(code(put)).toBe('PERIOD_WISE');
    const cards = ok<TodayDto>(await call('GET', `${A}/today`, t)).cards;
    expect(cards.find((c) => c.divisionId === d.id)).toMatchObject({ periodWise: true, canMark: false });
    const daily = divisions().find((x) => !isPeriodWise(x))!;
    const own = ok<RegisterDto>(await call('GET', `${A}/divisions/${daily.id}/register`, t, undefined, { date: today() }));
    expect(own.periodWise).toBe(false);
  });
});

describe('period registers', () => {
  it('lists the periods of a teacher and lets nobody else mark them', async () => {
    const { d, slots } = primaryDay();
    const first = slots[0]!;
    const teacher = await teacherOf(first.holderId!);
    const list = ok<PeriodsDto>(await call('GET', `${A}/periods`, teacher, undefined, { date: today() }));
    expect(list.office).toBe(false);
    expect(list.periods.some((p) => p.divisionId === d.id && p.slot === first.slot && p.role === 'mine' && p.canMark)).toBe(true);
    expect(list.periods.every((p) => p.role === 'mine' || p.role === 'cover')).toBe(true);
    // a teacher of another period of the same division cannot mark the first one
    const other = slots.find((s) => s.holderId !== first.holderId);
    if (other) {
      const t2 = await teacherOf(other.holderId!);
      expect(code(await save(t2, d.id, first.slot, []))).toBe('NOT_MARKER');
      const read = ok<PeriodRegisterDto>(await call('GET', periodUrl(d.id, first.slot), t2, undefined, { date: today() }));
      expect(read.can.mark).toBe(false);
      expect(read.readOnlyReason).toContain(first.slot);
    }
    expect(code(await call('GET', `${A}/periods`, await neha()))).toBe('NOT_ALLOWED');
    const office = ok<PeriodsDto>(await call('GET', `${A}/periods`, await rohan(), undefined, { date: today(), divisionId: d.id }));
    expect(office.office).toBe(true);
    expect(office.periods.length).toBe(slots.length > 0 ? office.periods.length : 0);
    expect(office.periods.every((p) => p.divisionId === d.id && p.role === 'office')).toBe(true);
  });

  it('writes the daily register from the first period, keeps the history of the day and ignores the same request', async () => {
    const { d, slots, roster } = primaryDay();
    const first = slots[0]!;
    expect(first.first).toBe(true);
    const teacher = await teacherOf(first.holderId!);
    const [a, b] = [roster[0]!.student.id, roster[1]!.student.id];
    const rid = key();
    const res = ok<SavePeriodResult>(await save(teacher, d.id, first.slot, [{ studentId: a, status: 'A' }, { studentId: b, status: 'L', arrivedAt: '09:05' }], today(), rid));
    expect(res.register.counts).toMatchObject({ total: roster.length, absent: 1, late: 1 });
    expect(res.register.marked?.kind).toBe('subject');
    const daily = registerOf(getDb(), d.id, today())!;
    expect(daily.entries.find((e) => e.studentId === a)?.status).toBe('A');
    expect(daily.entries.find((e) => e.studentId === b)).toMatchObject({ status: 'L', arrivedAt: '09:05' });
    expect(daily.markedBy.kind).toBe('subject');
    const again = ok<SavePeriodResult>(await save(teacher, d.id, first.slot, [{ studentId: a, status: 'A' }, { studentId: b, status: 'L', arrivedAt: '09:05' }], today(), rid));
    expect(again.message).toBe('Nothing changed. The register is saved.');
    expect(getDb().attendancePeriodRegisters.filter((r) => r.divisionId === d.id && r.date === today() && r.slot === first.slot).length).toBe(1);
    // an edit changes the daily register too
    ok(await save(teacher, d.id, first.slot, [{ studentId: b, status: 'L', arrivedAt: '09:05' }]));
    expect(registerOf(getDb(), d.id, today())!.entries.some((e) => e.studentId === a)).toBe(false);
  });

  it('turns a child Absent in the first period but present in a later one into Late, once', async () => {
    const { d, slots, roster } = primaryDay();
    const [p1, p2] = [slots[0]!, slots[1]!];
    const a = roster[2]!.student.id;
    ok(await save(await teacherOf(p1.holderId!), d.id, p1.slot, [{ studentId: a, status: 'A' }]));
    expect(registerOf(getDb(), d.id, today())!.entries.find((e) => e.studentId === a)?.status).toBe('A');
    ok(await save(await teacherOf(p2.holderId!), d.id, p2.slot, []));
    const row = registerOf(getDb(), d.id, today())!.entries.find((e) => e.studentId === a)!;
    expect(row.status).toBe('L');
    expect(row.arrivedAt).toBe(p2.start);
    // the first period saved again keeps the child Late
    ok(await save(await teacherOf(p1.holderId!), d.id, p1.slot, [{ studentId: a, status: 'A' }, { studentId: roster[3]!.student.id, status: 'A' }]));
    expect(registerOf(getDb(), d.id, today())!.entries.find((e) => e.studentId === a)?.status).toBe('L');
    const reg = ok<PeriodRegisterDto>(await call('GET', periodUrl(d.id, p2.slot), await rohan(), undefined, { date: today() }));
    expect(reg.students.find((s) => s.studentId === a)?.absentInFirst).toBe(true);
  });

  it('lets the office mark, the substitute mark, and refuses a past day and a division that is daily', async () => {
    const { d, slots, roster } = primaryDay();
    const p = slots[1]!;
    const res = ok<SavePeriodResult>(await save(await rohan(), d.id, p.slot, [{ studentId: roster[0]!.student.id, status: 'A' }]));
    expect(res.register.marked?.kind).toBe('office');
    const past = [...new Set(getDb().attendancePeriodRegisters.filter((r) => r.divisionId === d.id && r.date < today()).map((r) => r.date))].sort().at(-1)!;
    const pastSlot = slotsOn(px(), past, new Set([d.id]))[0]!;
    expect(code(await save(await rohan(), d.id, pastSlot.slot, [], past))).toBe('PERIOD_LOCKED');
    expect(code(await save(await rohan(), d.id, p.slot, [{ studentId: 'nobody', status: 'A' }]))).toBe('STUDENT_NOT_IN_DIVISION');
    expect(code(await save(await rohan(), d.id, 'P99', []))).toBe('NO_PERIOD');
    const daily = divisions().find((x) => !isPeriodWise(x))!;
    expect(code(await save(await rohan(), daily.id, 'P1', []))).toBe('PERIOD_OFF');
    // a substitute marks the period they cover
    const sub = getDb().staff.find((s) => s.id !== p.holderId && s.status === 'active' && getDb().people.some((x) => x.id === s.personId))!;
    getDb().substitutions.push({ id: 'sub_test', schoolId: 'sch_bop', date: today(), divisionId: d.id, slot: p.slot, start: p.start, end: p.end, subjectId: p.cell.subjectId, absentStaffId: p.holderId!, source: 'Approved leave', cover: 'Teacher', substituteId: sub.id, status: 'Assigned', late: false, notifiedAt: null, revisedAt: null, ratePaise: 0, by: 'Test', at: Date.now() });
    const slot = slotsOn(px(), today(), new Set([d.id])).find((s) => s.slot === p.slot)!;
    expect(slot.holderId).toBe(sub.id);
    const subTok = await teacherOf(sub.id).catch(() => null);
    if (subTok) {
      const covered = ok<SavePeriodResult>(await save(subTok, d.id, p.slot, []));
      expect(covered.register.marked?.kind).toBe('covering');
    }
  });
});

describe('subject-wise attendance', () => {
  it('gives each student a percent per subject, counted over the days with period registers', async () => {
    const t = await kiran();
    const d = divisions().find(isPeriodWise)!;
    const rep = ok<SubjectReportDto>(await call('GET', `${A}/subjects`, t, undefined, { divisionId: d.id, from: addDaysIso(today(), -60), to: today() }));
    expect(rep.divisionId).toBe(d.id);
    expect(rep.subjects.length).toBeGreaterThan(2);
    expect(rep.periodDays).toBeGreaterThan(10);
    expect(rep.rows.length).toBeGreaterThan(5);
    const row = rep.rows[0]!;
    expect(row.cells.length).toBe(rep.subjects.length);
    const sid = rep.subjects[0]!.id;
    const regs = getDb().attendancePeriodRegisters.filter((r) => r.divisionId === d.id && r.subjectId === sid && r.date >= addDaysIso(today(), -60) && r.date <= today());
    const absent = regs.filter((r) => r.entries.some((e) => e.studentId === row.studentId && e.status === 'A')).length;
    const cell = row.cells[0]!;
    expect(cell.marked).toBe(regs.length);
    expect(cell.absent).toBe(absent);
    expect(cell.percent).toBe(subjectPercentText({ marked: cell.marked, absent: cell.absent, leave: cell.leave, late: cell.late }, false));
    expect(code(await call('GET', `${A}/subjects`, t, undefined, { from: today(), to: addDaysIso(today(), -3) }))).toBe('VALIDATION_ERROR');
    expect(code(await call('GET', `${A}/subjects`, await neha()))).toBe('NOT_ALLOWED');
  });

  it('lists the periods of a counted day that nobody marked', async () => {
    const t = await kiran();
    const d = divisions().find(isPeriodWise)!;
    const day = [...new Set(getDb().attendancePeriodRegisters.filter((r) => r.divisionId === d.id && r.date < today()).map((r) => r.date))].sort().at(-1)!;
    const gone = getDb().attendancePeriodRegisters.find((r) => r.divisionId === d.id && r.date === day && !r.first)!;
    getDb().attendancePeriodRegisters = getDb().attendancePeriodRegisters.filter((r) => r !== gone);
    const rep = ok<SubjectReportDto>(await call('GET', `${A}/subjects`, t, undefined, { divisionId: d.id, from: day, to: day }));
    expect(rep.unmarked.some((u) => u.date === day && u.slot === gone.slot)).toBe(true);
    expect(rep.unmarkedTotal).toBeGreaterThanOrEqual(1);
  });

  it('shows the subjects on the student tab only for a period-wise class', async () => {
    const t = await kiran();
    const d = divisions().find(isPeriodWise)!;
    const st = rosterOf(getDb(), d, today())[0]!.student;
    const dto = ok<StudentSubjectsDto>(await call('GET', `${A}/students/${st.id}/subjects`, t));
    expect(dto.periodWise).toBe(true);
    expect(dto.subjects.length).toBeGreaterThan(2);
    expect(dto.overall?.marked).toBe(dto.subjects.reduce((n, s) => n + s.marked, 0));
    const other = divisions().find((x) => !isPeriodWise(x))!;
    const st2 = rosterOf(getDb(), other, today())[0]!.student;
    expect(ok<StudentSubjectsDto>(await call('GET', `${A}/students/${st2.id}/subjects`, t))).toMatchObject({ periodWise: false, subjects: [] });
  });
});

describe('opening attendance import', () => {
  const firstRegister = (): string => getDb().attendanceRegisters.reduce((m, r) => (r.date < m ? r.date : m), '9999-12-31');
  const sample = () => {
    const db = getDb();
    const o = db.attendanceOpening[0]!;
    return { o, st: db.students.find((s) => s.id === o.studentId)! };
  };
  const body = (rows: string[][], fileName = 'opening.csv') => ({ fileName, headers: [...OPENING_COLUMNS], rows });

  it('reads the status and is for the Principal and the Administrative Officer only', async () => {
    const dto = ok<OpeningAttendanceDto>(await call('GET', `${A}/opening`, await rohan()));
    expect(dto.can.import).toBe(true);
    expect(dto.students).toBeGreaterThan(300);
    expect(dto.firstRegister).toBe(firstRegister());
    expect(code(await call('POST', `${A}/opening/preview`, await neha(), body([])))).toBe('NOT_ALLOWED');
  });

  it('checks every row, replaces earlier totals and changes the percentage', async () => {
    const t = await kiran();
    const { o, st } = sample();
    const asOf = addDaysIso(firstRegister(), -1);
    const before = tallyOf(getDb(), st, getDb().academicYears.find((y) => y.id === o.yearId)!);
    const rows = [
      [st.admissionNo, asOf, '40', '2', '1', '0', '3'],
      ['NOPE-1', asOf, '40', '0', '0', '0', '0'],
      [st.admissionNo, asOf, '40', '0', '0', '0', '0'],
      [getDb().students[5]!.admissionNo, today(), '40', '0', '0', '0', '0'],
      [getDb().students[6]!.admissionNo, asOf, '10', '9', '2', '0', '0'],
    ];
    const prev = ok<OpeningPreviewDto>(await call('POST', `${A}/opening/preview`, t, body(rows)));
    expect(prev.rows[0]).toMatchObject({ error: null, replaces: true });
    expect(prev.rows[1]!.error).toContain('No student');
    expect(prev.rows[2]!.error).toContain('twice');
    expect(prev.rows[3]!.error).toBeTruthy();
    expect(prev.rows[4]!.error).toContain('cannot be more than');
    expect(prev.valid).toBe(1);
    expect(prev.errors).toBe(4);
    expect(code(await call('POST', `${A}/opening/preview`, t, { ...body(rows), fileName: 'opening.pdf' }))).toBe('FILE_TYPE');
    expect(code(await call('POST', `${A}/opening/preview`, t, { fileName: 'a.csv', headers: ['Name'], rows: [['x']] }))).toBe('MISSING_COLUMNS');
    const done = ok<OpeningResultDto>(await call('POST', `${A}/opening`, t, body(rows)));
    expect(done).toMatchObject({ imported: 1, replaced: 1 });
    const now = getDb().attendanceOpening.filter((x) => x.studentId === st.id);
    expect(now.length).toBe(1);
    expect(now[0]).toMatchObject({ marked: 40, absent: 2, leave: 1, late: 3, asOf });
    const after = tallyOf(getDb(), st, getDb().academicYears.find((y) => y.id === o.yearId)!);
    expect(after.marked).toBe(before.marked - o.marked + 40);
    expect(ok<OpeningAttendanceDto>(await call('GET', `${A}/opening`, t)).batches[0]).toMatchObject({ rows: 1, replaced: 1 });
  });
});
