import { beforeEach, describe, expect, it } from 'vitest';
import type { ApprovalsDto, RequestDetailDto } from '@/api/dto/approvals';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { CorrectionResultDto, DailyDto, HistoryDto, MonthlyDto, RegisterDto, RulesDto, SaveRegisterResult, StudentAttendanceDto, TodayDto } from '@/api/dto/attendance';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';
import { dayOf } from './collectionService';
import { periodWiseFor } from '@/domain/attendancePeriod';
import { classOf, noSchoolReason, registerOf, rosterOf, teachersOf } from './attendanceService';
import { pinWorkingDay } from '@/test/pinWorkingDay';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string> } } };

const call = (method: string, url: string, token: string, body?: unknown, params?: Record<string, string>): Promise<Res> => handleMockRequest({ method, url, body, token, params });
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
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
const isha = () => signIn('9825050001', school('teacher')); // class teacher of 11-A
const kiran = () => signIn('9825030001', school('principal'));
const rohan = () => signIn('9825040001', school('administrative_officer'));
const sunil = () => signIn('9825030005', school('section_head')); // Primary
const neha = () => signIn('9825040002', school('counsellor'));
const rakesh = () => signIn('9825040004', school('accountant'));
const owner = () => signIn('9825020001', (w) => w.kind === 'trust');
const meena = () => signIn('9825020004', (w) => w.kind === 'trust');

const A = '/schools/sch_bop/attendance';
const today = (): string => dayOf(Date.now());
let seq = 0;
const key = (): string => `test-request-${++seq}-${Math.random().toString(36).slice(2, 8)}`;

pinWorkingDay();

beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0, 0);
});

const year = () => getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
const schoolDay = (): boolean => !noSchoolReason(getDb(), year(), today());
const divisions = () => getDb().divisions.filter((d) => d.schoolId === 'sch_bop' && d.yearId === year().id);
/** The demo takes Primary period by period (13f): the daily register of those divisions is filled from their first period. */
const isDaily = (d: { classId: string }): boolean => !periodWiseFor(getDb().attendanceRules.find((r) => r.schoolId === 'sch_bop')!.rules, classOf(getDb(), d as never)!.key);
const register = (token: string, divisionId: string, date?: string) => call('GET', `${A}/divisions/${divisionId}/register`, token, undefined, date ? { date } : {});
const save = (token: string, divisionId: string, date: string, entries: unknown[], clientRequestId = key()) => call('PUT', `${A}/divisions/${divisionId}/register`, token, { date, entries, clientRequestId });
/** The divisions of Bopal with a register on `date`, newest school days first. */
const seededDates = (): string[] => [...new Set(getDb().attendanceRegisters.filter((r) => r.date < today()).map((r) => r.date))].sort();

/** Isha's division (11-A). */
function ishaDivision() {
  const db = getDb();
  const staff = db.staff.find((s) => s.id === 'BOP-0014')!;
  const row = db.classTeachers.find((r) => r.staffId === staff.id && r.role === 'class' && !r.to)!;
  return db.divisions.find((d) => d.id === row.divisionId)!;
}

describe('attendance seed', () => {
  it('has 30 days of registers for every division, exceptions only', () => {
    const db = getDb();
    const dates = seededDates();
    expect(dates.length).toBe(30);
    const regs = db.attendanceRegisters.filter((r) => r.schoolId === 'sch_bop');
    expect(regs.length).toBeGreaterThan(divisions().length * 25);
    for (const r of regs.slice(0, 50)) expect(r.entries.every((e) => ['A', 'L', 'H', 'LV'].includes(e.status))).toBe(true);
    expect(db.attendanceOpening.length).toBeGreaterThan(300);
  });

  it('gives Aarav Sharma 2 absent days, 1 late and 1 half day in the window', async () => {
    const t = await kiran();
    const db = getDb();
    const aarav = db.students.find((s) => s.firstName === 'Aarav' && s.lastName === 'Sharma')!;
    const sum = ok<StudentAttendanceDto>(await call('GET', `${A}/students/${aarav.id}`, t));
    expect(sum.absent).toBeGreaterThanOrEqual(2);
    expect(sum.late).toBeGreaterThanOrEqual(1);
    expect(sum.half).toBeGreaterThanOrEqual(1);
    expect(sum.percent).toMatch(/^\d+\.\d%$/);
    expect(sum.state).toBe('ok');
  });

  it('has one child Below and one on Watch, one pending correction and a Class 12 freeze', async () => {
    const db = getDb();
    const rules = db.attendanceRules.find((r) => r.schoolId === 'sch_bop')!.rules;
    const states = new Map<string, number>();
    const t = await kiran();
    const board = db.divisions.filter((d) => d.schoolId === 'sch_bop' && ['9', '10'].includes(db.classes.find((k) => k.id === d.classId)?.key ?? ''));
    for (const st of board.flatMap((d) => rosterOf(db, d, seededDates().at(-1)!).map((r) => r.student))) {
      const sum = ok<StudentAttendanceDto>(await call('GET', `${A}/students/${st.id}`, t));
      if (sum.state) states.set(sum.state, (states.get(sum.state) ?? 0) + 1);
    }
    expect(states.get('below')).toBeGreaterThanOrEqual(1);
    expect(states.get('watch')).toBeGreaterThanOrEqual(1);
    expect(rules.minPercent).toBe(75);
    expect(db.attendanceCorrections.length).toBe(1);
    expect(db.approvalRequests.find((r) => r.id === db.attendanceCorrections[0]?.requestId)?.status).toBe('Pending');
    expect(db.attendanceFreezes.map((f) => db.classes.find((k) => k.id === f.classId)?.key)).toContain('12');
  });

  it('leaves at least three divisions not marked today (on a school day)', async () => {
    if (!schoolDay()) return;
    const d = ok<DailyDto>(await call('GET', `${A}/daily`, await kiran()));
    expect(d.tiles?.notMarked.length).toBeGreaterThanOrEqual(3);
    expect(d.tiles?.marked).toBeGreaterThan(10);
    expect(d.tiles?.presentPercent).toMatch(/%$/);
  });
});

describe('access', () => {
  it('shows a class teacher only the divisions they mark', async () => {
    if (!schoolDay()) return;
    const t = ok<TodayDto>(await call('GET', `${A}/today`, await isha()));
    expect(t.cards.map((c) => c.divisionId)).toContain(ishaDivision().id);
    expect(t.cards.every((c) => c.mine)).toBe(true);
    const p = ok<TodayDto>(await call('GET', `${A}/today`, await kiran()));
    expect(p.cards.length).toBe(divisions().length);
  });

  it('refuses a teacher another division and a trustee any change', async () => {
    const other = divisions().find((d) => d.id !== ishaDivision().id)!;
    const d = seededDates().at(-1)!;
    expect(code(await save(await isha(), other.id, d, []))).toBe('NOT_MARKER');
    expect(code(await save(await owner(), other.id, d, []))).toBe('NOT_MARKER');
    expect(code(await register(await isha(), other.id, d))).toBe('NOT_ALLOWED');
    const r = ok<RegisterDto>(await register(await owner(), other.id, d));
    expect(r.can.mark).toBe(false);
    expect(r.readOnlyReason).toContain('Trustees can read');
    const own = ok<RegisterDto>(await register(await isha(), ishaDivision().id, d));
    expect(own.can.read).toBe(true);
  });

  it('keeps the dashboard for leaders, counts only for the front desk, nothing for a teacher', async () => {
    expect(code(await call('GET', `${A}/daily`, await isha()))).toBe('NOT_ALLOWED');
    const front = ok<DailyDto>(await call('GET', `${A}/daily`, await neha()));
    expect(front.countsOnly).toBe(true);
    expect(front.rows.every((r) => r.markedBy === null && r.classTeacher === null)).toBe(true);
    const sec = ok<DailyDto>(await call('GET', `${A}/daily`, await sunil()));
    expect(sec.rows.length).toBeGreaterThan(0);
    expect(sec.rows.length).toBeLessThan(divisions().length);
    expect(sec.scopeNote).toBeTruthy();
    const ro = ok<DailyDto>(await call('GET', `${A}/daily`, await meena()));
    expect(ro.rows.length).toBe(divisions().length);
    expect(ro.canMark).toBe(false);
  });

  it('gives fee roles the student summary as counts only', async () => {
    const st = getDb().students.find((s) => s.schoolId === 'sch_bop')!;
    const sum = ok<StudentAttendanceDto>(await call('GET', `${A}/students/${st.id}`, await rakesh()));
    expect(sum.countsOnly).toBe(true);
    expect(sum.calendar.days.length).toBe(0);
  });
});

describe('marking and the windows', () => {
  it('saves a first register, ignores the same request, edits it and logs the history', async () => {
    if (!schoolDay()) return;
    const db = getDb();
    const t = await rohan();
    const div = divisions().find((d) => isDaily(d) && !registerOf(db, d.id, today()) && rosterOf(db, d, today()).length > 3)!;
    const roster = rosterOf(db, div, today());
    const first = roster[0]!.student.id;
    const second = roster[1]!.student.id;
    const rid = key();
    const res = ok<SaveRegisterResult>(await save(t, div.id, today(), [{ studentId: first, status: 'A', remark: 'Fever' }, { studentId: second, status: 'L', arrivedAt: '09:05' }], rid));
    expect(res.register.counts).toMatchObject({ total: roster.length, absent: 1, late: 1, present: roster.length - 1 });
    expect(res.register.marked?.kind).toBe('office');
    expect(res.message).toBe(`${res.register.label}: ${roster.length - 1} present, 1 absent.`);
    expect(res.register.students.find((s) => s.studentId === first)?.status).toBe('A');
    // the same request again changes nothing
    const again = ok<SaveRegisterResult>(await save(t, div.id, today(), [{ studentId: first, status: 'A' }], rid));
    expect(again.register.marked?.version).toBe(1);
    // an edit: the late child comes on time, nobody is absent
    const edit = ok<SaveRegisterResult>(await save(t, div.id, today(), [{ studentId: second, status: 'H' }]));
    expect(edit.register.marked?.version).toBe(2);
    expect(edit.message).toBe('Full attendance!');
    const history = ok<HistoryDto>(await call('GET', `${A}/divisions/${div.id}/history`, t, undefined, { date: today() }));
    // the edit is free before the cut-off and a late edit after it
    expect(history.items.some((h) => h.kind === 'first')).toBe(true);
    expect(history.items.some((h) => h.kind === 'edit' || h.kind === 'late_edit')).toBe(true);
    expect(history.items.find((h) => (h.kind === 'edit' || h.kind === 'late_edit') && h.studentName.startsWith(db.students.find((s) => s.id === first)!.firstName))?.to).toBe('Present');
  });

  it('refuses students of another division, duplicates, holidays and the future', async () => {
    const t = await kiran();
    const [a, b] = divisions();
    const stranger = rosterOf(getDb(), b!, today())[0]!.student.id;
    const d = seededDates().at(-1)!;
    expect(code(await save(t, a!.id, today(), [{ studentId: stranger, status: 'A' }]))).toBe('STUDENT_NOT_IN_DIVISION');
    const mine = rosterOf(getDb(), a!, today())[0]!.student.id;
    expect(code(await save(t, a!.id, today(), [{ studentId: mine, status: 'A' }, { studentId: mine, status: 'L' }]))).toBe('VALIDATION_ERROR');
    expect(code(await save(t, a!.id, '2099-01-05', []))).toBe('FUTURE_DATE');
    const sunday = (() => {
      let x = d;
      while (new Date(`${x}T00:00:00Z`).getUTCDay() !== 0) x = new Date(Date.parse(`${x}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
      return x;
    })();
    expect(code(await save(t, a!.id, sunday, []))).toBe('NO_SCHOOL_DAY');
    expect(fields(await save(t, a!.id, today(), [{ studentId: stranger, status: 'A' }]))['entries.0.studentId']).toBeTruthy();
  });

  it('locks a register from the next day', async () => {
    const t = await kiran();
    const div = divisions().find((d) => d.id === ishaDivision().id)!;
    const d = seededDates().at(-1)!;
    const reg = ok<RegisterDto>(await register(t, div.id, d));
    expect(reg.window).toBe('locked');
    expect(reg.can.mark).toBe(false);
    expect(reg.can.correct).toBe(true);
    expect(code(await save(t, div.id, d, []))).toBe('REGISTER_LOCKED');
  });

  it('lets a direct edit through inside the set days when the approval switch is off', async () => {
    const t = await kiran();
    const put = await call('PUT', `${A}/rules`, t, { rules: { cutoff: '10:30', approval: false, directDays: 3, minPercent: 75, warnPercent: 80, minDays: 20 }, overrides: [] });
    expect(code(put)).toBe('OK');
    const div = divisions()[0]!;
    const recent = seededDates().at(-1)!;
    const r = ok<RegisterDto>(await register(t, div.id, recent));
    if (r.window === 'direct') expect(r.can.mark).toBe(true);
    const old = seededDates()[0]!;
    expect(ok<RegisterDto>(await register(t, div.id, old)).window).toBe('locked');
  });
});

describe('corrections', () => {
  it('raises a correction, shows it on the register and applies it when the Principal approves', async () => {
    const div = ishaDivision();
    const date = seededDates().at(-5)!;
    const db = getDb();
    const roster = rosterOf(db, div, date);
    const reg = registerOf(db, div.id, date)!;
    const target = roster.find((r) => !reg.entries.some((e) => e.studentId === r.student.id))!.student;
    const tIsha = await isha();
    const res = ok<CorrectionResultDto>(await call('POST', `${A}/corrections`, tIsha, { divisionId: div.id, date, lines: [{ studentId: target.id, newStatus: 'A', remark: 'Parent called' }], reason: 'The parent called to say the child was absent.' }));
    expect(res.to).toBe('the Principal');
    expect(res.kind).toBe('change');
    const shown = ok<RegisterDto>(await register(tIsha, div.id, date));
    expect(shown.correction?.requestNo).toBe(res.requestNo);
    expect(shown.can.correct).toBe(false);
    expect(shown.students.find((s) => s.studentId === target.id)?.status).toBe('P');
    // a second one for the same register waits
    expect(code(await call('POST', `${A}/corrections`, tIsha, { divisionId: div.id, date, lines: [{ studentId: target.id, newStatus: 'L' }], reason: 'Trying again later.' }))).toBe('CORRECTION_PENDING');
    // the maker never approves
    expect(code(await call('POST', `/approvals/${res.requestId}/approve`, tIsha, {}))).not.toBe('OK');
    const prin = await kiran();
    const detail = ok<RequestDetailDto>(await call('GET', `/approvals/${res.requestId}`, prin));
    expect(detail.lines.some((l) => l.label === 'Division')).toBe(true);
    expect(detail.recordHref).toContain(`/attendance/mark/${div.id}?date=${date}`);
    ok(await call('POST', `/approvals/${res.requestId}/approve`, prin, {}));
    const after = ok<RegisterDto>(await register(prin, div.id, date));
    expect(after.students.find((s) => s.studentId === target.id)?.status).toBe('A');
    expect(after.marked?.corrected).toBe(true);
    expect(after.marked?.version).toBe(2);
    const history = ok<HistoryDto>(await call('GET', `${A}/divisions/${div.id}/history`, prin, undefined, { date }));
    expect(history.items.find((h) => h.kind === 'correction')?.requestNo).toBe(res.requestNo);
  });

  it('keeps the old statuses when a correction is rejected', async () => {
    const div = ishaDivision();
    const date = seededDates().at(-6)!;
    const db = getDb();
    const reg = registerOf(db, div.id, date)!;
    const target = rosterOf(db, div, date).find((r) => !reg.entries.some((e) => e.studentId === r.student.id))!.student;
    const tIsha = await isha();
    const res = ok<CorrectionResultDto>(await call('POST', `${A}/corrections`, tIsha, { divisionId: div.id, date, lines: [{ studentId: target.id, newStatus: 'H' }], reason: 'Went home at lunch.' }));
    ok(await call('POST', `/approvals/${res.requestId}/reject`, await kiran(), { note: 'No proof of the half day' }));
    const after = ok<RegisterDto>(await register(tIsha, div.id, date));
    expect(after.students.find((s) => s.studentId === target.id)?.status).toBe('P');
    expect(after.correction?.status).toBe('Rejected');
    expect(after.correction?.note).toBe('No proof of the half day');
    expect(after.can.correct).toBe(true);
  });

  it('refuses a line that changes nothing, a long list, a frozen date and a register that can still be edited', async () => {
    const div = ishaDivision();
    const date = seededDates().at(-7)!;
    const roster = rosterOf(getDb(), div, date);
    const t = await isha();
    const base = { divisionId: div.id, date, reason: 'A valid reason.' };
    expect(code(await call('POST', `${A}/corrections`, t, { ...base, lines: [{ studentId: roster[0]!.student.id, newStatus: registerOf(getDb(), div.id, date)!.entries.some((e) => e.studentId === roster[0]!.student.id) ? 'A' : 'P' }] }))).toBe('SAME_STATUS');
    const many = roster.slice(0, 11).map((r) => ({ studentId: r.student.id, newStatus: 'A' }));
    expect(code(await call('POST', `${A}/corrections`, t, { ...base, lines: many }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', `${A}/corrections`, t, { ...base, reason: 'no', lines: [{ studentId: roster[0]!.student.id, newStatus: 'A' }] }))).toBe('VALIDATION_ERROR');
    // Class 12 is frozen up to the third day of the window
    const db = getDb();
    const frozen = db.attendanceFreezes[0]!;
    const d12 = db.divisions.find((d) => d.classId === frozen.classId)!;
    const kiranToken = await kiran();
    const r12 = ok<RegisterDto>(await register(kiranToken, d12.id, frozen.until));
    expect(r12.window).toBe('frozen');
    expect(r12.freezeText).toContain('locked by the Principal');
    expect(code(await save(kiranToken, d12.id, frozen.until, []))).toBe('ATTENDANCE_FROZEN');
    const st = rosterOf(db, d12, frozen.until)[0]!.student;
    expect(code(await call('POST', `${A}/corrections`, kiranToken, { divisionId: d12.id, date: frozen.until, lines: [{ studentId: st.id, newStatus: 'A' }], reason: 'Late information.' }))).toBe('ATTENDANCE_FROZEN');
    if (schoolDay()) {
      const open = divisions().find((d) => registerOf(db, d.id, today()))!;
      const s0 = rosterOf(db, open, today())[0]!.student;
      expect(code(await call('POST', `${A}/corrections`, kiranToken, { divisionId: open.id, date: today(), lines: [{ studentId: s0.id, newStatus: 'A' }], reason: 'Should use the register.' }))).toBe('NOT_LOCKED');
    }
  });

  it('records a missed day when no register was ever taken, and sends a Principal correction to a Trustee', async () => {
    const db = getDb();
    const div = ishaDivision();
    const date = seededDates().at(-8)!;
    db.attendanceRegisters = db.attendanceRegisters.filter((r) => !(r.divisionId === div.id && r.date === date));
    const roster = rosterOf(db, div, date);
    const t = await kiran();
    const res = ok<CorrectionResultDto>(await call('POST', `${A}/corrections`, t, { divisionId: div.id, date, lines: [{ studentId: roster[1]!.student.id, newStatus: 'A' }], reason: 'Register was lost, recorded from the diary.' }));
    expect(res.kind).toBe('missed_day');
    expect(res.to).toBe('a Trustee');
    ok(await call('POST', `/approvals/${res.requestId}/approve`, await owner(), {}));
    const created = registerOf(getDb(), div.id, date)!;
    expect(created.entries).toHaveLength(1);
    expect(created.corrected).toBe(true);
    expect(created.markedLate).toBe(true);
    expect(created.total).toBe(roster.length);
  });

  it('shows the correction in the Approvals inbox under Attendance', async () => {
    const inbox = ok<ApprovalsDto>(await call('GET', '/approvals', await kiran(), undefined, { tab: 'forYou', type: 'attendance' }));
    expect(inbox.items.length).toBeGreaterThanOrEqual(1);
    expect(inbox.items.every((r) => r.action === 'attendance_correction')).toBe(true);
  });
});

describe('rules and freeze', () => {
  const rules = { cutoff: '10:00', approval: true, directDays: 3, minPercent: 75, warnPercent: 82, minDays: 20 };

  it('lets the Principal and the Administrative Officer save rules, with a cut-off per class group', async () => {
    const t = await rohan();
    const res = ok<RulesDto>(await call('PUT', `${A}/rules`, t, { rules, overrides: [{ group: 'pre_primary', cutoff: '09:30' }, { group: 'primary', cutoff: null }] }));
    expect(res.saved).toBe(true);
    expect(res.rules.warnPercent).toBe(82);
    expect(res.overrides.find((o) => o.group === 'pre_primary')?.cutoff).toBe('09:30');
    const k = ok<RulesDto>(await call('GET', `${A}/rules`, await kiran()));
    expect(k.can.edit).toBe(true);
    expect(k.can.freeze).toBe(true);
    expect(ok<RulesDto>(await call('GET', `${A}/rules`, t)).can.freeze).toBe(false);
  });

  it('checks the limits and the school timings', async () => {
    const t = await kiran();
    expect(fields(await call('PUT', `${A}/rules`, t, { rules: { ...rules, cutoff: '07:00' }, overrides: [] })).cutoff).toBeTruthy();
    expect(fields(await call('PUT', `${A}/rules`, t, { rules: { ...rules, warnPercent: 70 }, overrides: [] })).warnPercent).toBeTruthy();
    expect(fields(await call('PUT', `${A}/rules`, t, { rules: { ...rules, minDays: 3 }, overrides: [] })).minDays).toBeTruthy();
    expect(fields(await call('PUT', `${A}/rules`, t, { rules, overrides: [{ group: 'upper', cutoff: '23:00' }] }))['overrides.0.cutoff']).toBeTruthy();
  });

  it('moves the cut-off window of a register when the rule changes', async () => {
    if (!schoolDay()) return;
    const t = await kiran();
    const div = divisions().find((d) => isDaily(d) && !registerOf(getDb(), d.id, today()))!;
    ok(await call('PUT', `${A}/rules`, t, { rules: { ...rules, cutoff: '08:00' }, overrides: [] }));
    const r = ok<RegisterDto>(await register(t, div.id));
    expect(r.cutoff).toBe('08:00');
  });

  it('refuses rules to a teacher and a trustee, and a freeze to anyone but the Principal', async () => {
    expect(code(await call('PUT', `${A}/rules`, await isha(), { rules, overrides: [] }))).toBe('NOT_ALLOWED');
    expect(code(await call('PUT', `${A}/rules`, await owner(), { rules, overrides: [] }))).toBe('READ_ONLY');
    expect(code(await call('PUT', `${A}/freeze`, await rohan(), { classId: null, until: seededDates()[0], reason: 'Board list sent.' }))).toBe('NOT_ALLOWED');
  });

  it('sets and clears a freeze', async () => {
    const t = await kiran();
    const until = seededDates()[4]!;
    const set = ok<RulesDto>(await call('PUT', `${A}/freeze`, t, { classId: null, until, reason: 'All classes: audit.' }));
    expect(set.freezes.some((f) => f.classLabel === 'All classes' && f.until === until)).toBe(true);
    const div = divisions()[0]!;
    expect(ok<RegisterDto>(await register(t, div.id, until)).window).toBe('frozen');
    expect(code(await call('PUT', `${A}/freeze`, t, { classId: null, until: '2099-01-01', reason: 'Future date.' }))).toBe('FUTURE_DATE');
    expect(code(await call('PUT', `${A}/freeze`, t, { classId: null, until, reason: 'abc' }))).toBe('VALIDATION_ERROR');
    const cleared = ok<RulesDto>(await call('PUT', `${A}/freeze`, t, { classId: null, until, reason: '', clear: true }));
    expect(cleared.freezes.some((f) => f.classLabel === 'All classes')).toBe(false);
  });
});

describe('monthly register and the student summary', () => {
  it('builds the grid of a division with letters, a dot for a day nobody marked and a year percent', async () => {
    const t = await kiran();
    const div = ishaDivision();
    const m = ok<MonthlyDto>(await call('GET', `${A}/monthly`, t, undefined, { divisionId: div.id }));
    expect(m.rows.length).toBe(rosterOf(getDb(), div, m.days.at(-1)?.date ?? today()).length);
    expect(m.days.length).toBeGreaterThan(0);
    for (const row of m.rows) expect(row.cells.length).toBe(m.days.length);
    expect(m.rows.some((r) => r.cells.some((c) => c === 'A'))).toBe(true);
    expect(m.rows[0]?.yearPercent).toMatch(/%$/);
    expect(m.divisions.length).toBe(divisions().length);
    expect(m.principal).toBe('Kiran Desai');
  });

  it('opens the teacher’s own division by default and limits a Section Head to the scope', async () => {
    const own = ok<MonthlyDto>(await call('GET', `${A}/monthly`, await isha()));
    expect(own.divisionId).toBe(ishaDivision().id);
    expect(own.divisions.length).toBe(1);
    const sec = ok<MonthlyDto>(await call('GET', `${A}/monthly`, await sunil()));
    expect(sec.divisions.length).toBeLessThan(divisions().length);
    expect(code(await call('GET', `${A}/monthly`, await sunil(), undefined, { divisionId: ishaDivision().id }))).toBe('NOT_ALLOWED');
  });

  it('computes the percentage from the registers and keeps the days that can still be missed', async () => {
    const db = getDb();
    const div = ishaDivision();
    const st = rosterOf(db, div, seededDates().at(-1)!)[0]!.student;
    const t = await kiran();
    const sum = ok<StudentAttendanceDto>(await call('GET', `${A}/students/${st.id}`, t));
    expect(sum.markedDays).toBeGreaterThan(30);
    expect(sum.canMiss).not.toBeNull();
    expect(sum.missText).toMatch(/can be missed|No more days/);
    expect(sum.calendar.days.some((d) => d.status === 'P' || d.status === 'A')).toBe(true);
    expect(sum.byMonth.length).toBeGreaterThan(0);
    // a child's teacher may read it, another teacher may not
    const other = db.students.find((s) => s.id !== st.id && db.enrolments.some((e) => e.studentId === s.id && e.divisionId && e.divisionId !== div.id))!;
    expect(code(await call('GET', `${A}/students/${other.id}`, await isha()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${A}/students/${st.id}`, await isha()))).toBe('OK');
    void teachersOf;
  });
});
