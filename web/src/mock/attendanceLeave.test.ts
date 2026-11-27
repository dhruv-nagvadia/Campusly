import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { RegisterDto, RulesDto, SaveRegisterResult, StudentAttendanceDto, TodayDto } from '@/api/dto/attendance';
import type {
  AlertsDto,
  DecideLeaveResultDto,
  FollowupDto,
  FollowupsDto,
  LeaveListDto,
  LeavePreviewDto,
  LowDto,
  LowExportDto,
  ParentAttendanceDto,
  ParentCalendarDto,
  ParentLeaveResultDto,
  ParentLeavesDto,
  SendNowResultDto,
} from '@/api/dto/attendanceLeave';
import { addDaysIso } from '@/domain/academic';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';
import { dayOf } from './collectionService';
import { noSchoolReason, registerOf, rosterOf, schoolDates } from './attendanceService';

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
const sunil = () => signIn('9825030005', school('section_head'));
const neha = () => signIn('9825040002', school('counsellor'));
const owner = () => signIn('9825020001', (w) => w.kind === 'trust');
const nirav = () => signIn('9825070001', (w) => w.roleKey === 'parent');

const A = '/schools/sch_bop/attendance';
const today = (): string => dayOf(Date.now());
let seq = 0;
const key = (): string => `leave-request-${++seq}-${Math.random().toString(36).slice(2, 8)}`;

beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0, 0);
});

const year = () => getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
const schoolDay = (): boolean => !noSchoolReason(getDb(), year(), today());
const upcoming = (): string[] => schoolDates(getDb(), year(), addDaysIso(today(), 1), addDaysIso(today(), 60));
const aarav = () => getDb().students.find((s) => s.firstName === 'Aarav' && s.lastName === 'Sharma')!;

function ishaDivision() {
  const db = getDb();
  const row = db.classTeachers.find((r) => r.staffId === 'BOP-0014' && r.role === 'class' && !r.to)!;
  return db.divisions.find((d) => d.id === row.divisionId)!;
}

/** Students of 11-A that no demo leave touches. */
const freePupils = () => {
  const d = ishaDivision();
  const used = new Set(getDb().studentLeaves.map((l) => l.studentId));
  return rosterOf(getDb(), d, today()).map((r) => r.student).filter((s) => !used.has(s.id));
};

const parentApply = (tok: string, body: Record<string, unknown>) => call('POST', '/parent/leaves', tok, { reasonType: 'family', reason: 'Family function', files: [], ...body });
const decide = (tok: string, id: string, decision: 'approve' | 'reject', note?: string) => call('POST', `${A}/leaves/${id}/decision`, tok, { decision, ...(note ? { note } : {}) });
const list = async (tok: string, tab = 'pending') => ok<LeaveListDto>(await call('GET', `${A}/leaves`, tok, undefined, { tab }));

describe('13c seed', () => {
  it('has leave in every state, two follow-ups, alerts for the last days and the low-attendance notices', async () => {
    const db = getDb();
    expect(db.studentLeaves.length).toBeGreaterThanOrEqual(6);
    expect(new Set(db.studentLeaves.map((l) => l.status))).toEqual(new Set(['Pending', 'Approved', 'Rejected']));
    expect(db.studentLeaves.some((l) => l.kind === 'after' && l.status === 'Pending')).toBe(true);
    expect(db.studentLeaves.some((l) => l.step === 'principal' && l.status === 'Pending' && l.long)).toBe(true);
    expect(db.studentLeaves.some((l) => l.document === 'pending')).toBe(true);
    expect(db.studentLeaves.every((l) => /^LVR\/\d{2}\/\d{4}$/.test(l.no))).toBe(true);
    const fu = db.attendanceFollowups.filter((f) => f.status !== 'closed');
    expect(fu.map((f) => f.level).sort()).toEqual([1, 2]);
    expect(db.attendanceAlerts.length).toBeGreaterThan(10);
    expect(db.attendanceLowNotices.map((n) => n.state).sort()).toEqual(['below', 'watch']);
  });
});

describe('parent applies for leave', () => {
  it('sends a request, numbers it and tells the class teacher', async () => {
    const tok = await nirav();
    const days = upcoming();
    const res = ok<ParentLeaveResultDto>(await parentApply(tok, { studentId: aarav().id, from: days[20], to: days[20] }));
    expect(res.leave.no).toMatch(/^LVR\/\d{2}\/\d{4}$/);
    expect(res.leave.status).toBe('Pending');
    expect(res.message).toBe(`Leave request ${res.leave.no} sent to the class teacher.`);
    const page = ok<ParentLeavesDto>(await call('GET', '/parent/leaves', tok));
    expect(page.items.some((l) => l.id === res.leave.id)).toBe(true);
    expect(page.nextWorkingDay).toBe(days[0]);
  });

  it('checks dates, reason, overlap, the pending limit and the child', async () => {
    const tok = await nirav();
    const days = upcoming();
    const sid = aarav().id;
    expect(fields(await parentApply(tok, { studentId: sid, from: days[10], to: days[9] })).to).toBeTruthy();
    expect(code(await parentApply(tok, { studentId: sid, from: days[10], to: days[10], reason: 'ab' }))).toBe('VALIDATION_ERROR');
    expect(code(await parentApply(tok, { studentId: sid, from: addDaysIso(today(), -30), to: addDaysIso(today(), -30) }))).toBe('LEAVE_PAST');
    const sat = addDaysIso(today(), 1);
    const weeklyOff = Array.from({ length: 14 }, (_, i) => addDaysIso(sat, i)).find((d) => !!noSchoolReason(getDb(), year(), d));
    if (weeklyOff) expect(code(await parentApply(tok, { studentId: sid, from: weeklyOff, to: weeklyOff }))).toBe('LEAVE_NO_WORKING_DAY');
    expect(code(await parentApply(tok, { studentId: sid, from: days[2], to: days[2] }))).toBe('LEAVE_OVERLAP'); // the demo Approved leave
    expect(code(await parentApply(tok, { studentId: 'nobody', from: days[10], to: days[10] }))).toBe('NOT_FOUND');
    const other = getDb().students.find((s) => s.schoolId === 'sch_bop' && s.familyId !== aarav().familyId)!;
    expect(code(await parentApply(tok, { studentId: other.id, from: days[10], to: days[10] }))).toBe('NOT_FOUND');
    for (let i = 0; i < 4; i++) ok(await parentApply(tok, { studentId: sid, from: days[30 + i], to: days[30 + i] }));
    expect(code(await parentApply(tok, { studentId: sid, from: days[40], to: days[40] }))).toBe('LEAVE_LIMIT');
  });

  it('is only for a parent workspace and lets the parent cancel a waiting request', async () => {
    expect(code(await call('GET', '/parent/leaves', await isha()))).toBe('NOT_PARENT');
    const tok = await nirav();
    const days = upcoming();
    const made = ok<ParentLeaveResultDto>(await parentApply(tok, { studentId: aarav().id, from: days[25], to: days[25] }));
    const res = ok<ParentLeaveResultDto>(await call('POST', `/parent/leaves/${made.leave.id}/cancel`, tok));
    expect(res.leave.status).toBe('Cancelled');
    expect(code(await call('POST', '/parent/leaves/nothing/cancel', tok))).toBe('NOT_FOUND');
  });
});

describe('deciding leave', () => {
  it('shows a teacher the requests of the own division only, with the reason', async () => {
    const tok = await isha();
    const res = await list(tok);
    expect(res.items.length).toBeGreaterThan(0);
    const div = ishaDivision().id;
    expect(res.items.every((l) => l.divisionId === div)).toBe(true);
    expect(res.readsReason).toBe(true);
    expect(res.items.every((l) => l.reason !== null)).toBe(true);
    expect(res.can.record).toBe(true);
    expect(res.mine).toBeGreaterThan(0);
  });

  it('shows a Section Head the reason type only and refuses the front desk and trustees', async () => {
    const tok = await sunil();
    const res = ok<LeaveListDto>(await call('GET', `${A}/leaves`, tok, undefined, { tab: 'decided' }));
    expect(res.readsReason).toBe(false);
    expect(res.items.every((l) => l.reason === null && l.attachments === null)).toBe(true);
    expect(res.can.record).toBe(false);
    expect(code(await call('GET', `${A}/leaves`, await neha()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${A}/leaves`, await owner()))).toBe('NOT_ALLOWED');
  });

  it('records a leave for a parent by phone and approves it at once', async () => {
    const pupil = freePupils()[10]!;
    const days = upcoming();
    const made = getDb().studentLeaves.length;
    const rec = ok<DecideLeaveResultDto>(await call('POST', `${A}/leaves`, await kiran(), { studentId: pupil.id, from: days[5], to: days[5], reasonType: 'family', reason: 'Wedding', channel: 'phone', receivedOn: today(), files: [] }));
    expect(getDb().studentLeaves.length).toBe(made + 1);
    expect(rec.leave.status).toBe('Approved');
    expect(rec.leave.recorded).toBe(true);
    expect(rec.leave.channel).toBe('phone');
    expect(rec.message).toBe(`Leave ${rec.leave.no} saved.`);
    expect(code(await call('POST', `${A}/leaves`, await sunil(), { studentId: pupil.id, from: days[6], to: days[6], reasonType: 'family', reason: 'Wedding', channel: 'phone', receivedOn: today(), files: [] }))).toBe('NOT_ALLOWED');
  });

  it('keeps a pending leave out of every register until it is approved (BR-26-03)', async () => {
    const tok = await isha();
    const pending = (await list(tok)).items.find((l) => l.status === 'Pending' && l.kind === 'advance' && l.from > today())!;
    const day = schoolDates(getDb(), year(), pending.from, pending.to)[0]!;
    expect(registerOf(getDb(), pending.divisionId, day)).toBeUndefined();
    expect(getDb().studentLeaves.find((l) => l.id === pending.id)!.status).toBe('Pending');
  });

  it('refuses a self-approval, a stranger, a rejection without a note and a second decision', async () => {
    const db = getDb();
    const tok = await isha();
    const mine = (await list(tok)).items.find((l) => l.status === 'Pending' && l.can.decide && !l.long)!;
    // another teacher cannot decide
    const other = await signIn('9825050002', school('teacher')).catch(() => '');
    if (other) expect(code(await decide(other, mine.id, 'approve'))).not.toBe('OK');
    expect(fields(await decide(tok, mine.id, 'reject')).note).toBe('Write why the leave is not approved.');
    expect(fields(await decide(tok, mine.id, 'reject', 'no'))).toHaveProperty('note');
    const ok1 = ok<DecideLeaveResultDto>(await decide(tok, mine.id, 'approve'));
    expect(ok1.leave.status).toBe('Approved');
    expect(code(await decide(tok, mine.id, 'approve'))).toBe('ALREADY_DECIDED');
    // a teacher who is also a guardian of the child cannot decide: give the child a guardian with Isha's mobile
    const l = db.studentLeaves.find((v) => v.status === 'Pending' && v.divisionId === ishaDivision().id && v.id !== mine.id);
    if (l) {
      const st = db.students.find((s) => s.id === l.studentId)!;
      const g = db.guardians.find((x) => x.familyId === st.familyId)!;
      g.mobile = '9825050001';
      expect(code(await decide(tok, l.id, 'approve'))).toBe('SELF_APPROVAL');
    }
  });

  it('rejects with the teacher’s note and the parent reads it', async () => {
    const tok = await isha();
    const pending = (await list(tok)).items.find((l) => l.status === 'Pending' && l.can.decide && !l.long && l.kind === 'advance')!;
    const res = ok<DecideLeaveResultDto>(await decide(tok, pending.id, 'reject', 'Exam week, please attend.'));
    expect(res.leave.status).toBe('Rejected');
    expect(res.leave.decisions[0]?.note).toBe('Exam week, please attend.');
    expect(res.message).toContain('is not approved: Exam week, please attend.');
  });

  it('sends a long leave to the Principal as a second step', async () => {
    const tok = await isha();
    const pupil = freePupils()[12]!;
    const days = upcoming();
    const rec = ok<DecideLeaveResultDto>(await call('POST', `${A}/leaves`, tok, { studentId: pupil.id, from: days[20], to: days[27], reasonType: 'travel', reason: 'Trip abroad', channel: 'letter', receivedOn: today(), files: [] }));
    expect(rec.leave.long).toBe(true);
    expect(rec.leave.status).toBe('Pending');
    expect(rec.leave.step).toBe('principal');
    expect(rec.message).toContain('The Principal will be asked next.');
    expect(code(await decide(tok, rec.leave.id, 'approve'))).toBe('NOT_ALLOWED');
    const k = await kiran();
    const done = ok<DecideLeaveResultDto>(await decide(k, rec.leave.id, 'approve'));
    expect(done.leave.status).toBe('Approved');
    expect(done.leave.decisions.map((d) => d.stepLabel)).toEqual(['Class teacher', 'Principal']);
  });

  it('lets the Principal approve both steps of a long leave in one go', async () => {
    const db = getDb();
    const pending = db.studentLeaves.find((l) => l.long && l.step === 'principal' && l.status === 'Pending')!;
    const k = await kiran();
    expect(ok<DecideLeaveResultDto>(await decide(k, pending.id, 'approve')).leave.status).toBe('Approved');
  });
});

describe('what an approved leave changes', () => {
  it('turns today’s open Absent day into Leave at once and records it in the history', async () => {
    if (!schoolDay()) return;
    const db = getDb();
    const div = db.divisions.find((d) => d.schoolId === 'sch_bop' && registerOf(db, d.id, today()) && rosterOf(db, d, today()).length > 3)!;
    const reg = registerOf(db, div.id, today())!;
    const pupil = rosterOf(db, div, today()).find((r) => !reg.entries.some((e) => e.studentId === r.student.id) && !db.studentLeaves.some((l) => l.studentId === r.student.id))!.student;
    reg.entries.push({ studentId: pupil.id, status: 'A' });
    const res = ok<DecideLeaveResultDto>(await call('POST', `${A}/leaves`, await kiran(), { studentId: pupil.id, from: today(), to: today(), reasonType: 'medical', reason: 'Fever', channel: 'phone', receivedOn: today(), files: [] }));
    expect(res.leave.status).toBe('Approved');
    expect(res.leave.effects?.leaveDays).toBe(1);
    const row = registerOf(db, div.id, today())!.entries.find((e) => e.studentId === pupil.id)!;
    expect(row.status).toBe('LV');
    expect(row.leaveId).toBe(res.leave.id);
    expect(registerOf(db, div.id, today())!.history.some((h) => h.studentId === pupil.id && h.kind === 'leave' && h.to === 'LV')).toBe(true);
  });

  it('raises a leave_conversion correction to the Principal for a locked Absent day', async () => {
    const db = getDb();
    const div = ishaDivision();
    const dates = [...new Set(db.attendanceRegisters.filter((r) => r.divisionId === div.id && r.date < today()).map((r) => r.date))].sort();
    const lockedDay = dates[0]!;
    const pupil = freePupils()[3]!;
    const reg = registerOf(db, div.id, lockedDay)!;
    reg.entries = reg.entries.filter((e) => e.studentId !== pupil.id);
    reg.entries.push({ studentId: pupil.id, status: 'A' });
    const days = upcoming();
    const rec = ok<DecideLeaveResultDto>(await call('POST', `${A}/leaves`, await kiran(), { studentId: pupil.id, from: days[15], to: days[15], reasonType: 'family', reason: 'Function', channel: 'phone', receivedOn: today(), files: [] }));
    // the leave is for later; move it back over the locked day to model an approval that came late
    const rec2 = db.studentLeaves.find((l) => l.id === rec.leave.id)!;
    rec2.status = 'Pending';
    rec2.from = lockedDay;
    rec2.to = days[0]!;
    rec2.step = 'class_teacher';
    rec2.decisions = [];
    rec2.effects = null;
    const preview = ok<LeavePreviewDto>(await call('GET', `${A}/leaves/${rec2.id}/preview`, await isha()));
    expect(preview.locked).toBeGreaterThanOrEqual(1);
    expect(preview.lines.join(' ')).toContain('The Principal will be asked to change');
    const res = ok<DecideLeaveResultDto>(await decide(await isha(), rec2.id, 'approve'));
    expect(res.leave.effects?.conversions).toBe(preview.locked);
    const corr = db.attendanceCorrections.find((c) => c.leaveId === rec2.id && c.date === lockedDay)!;
    expect(corr.kind).toBe('leave_conversion');
    expect(corr.lines).toEqual([{ studentId: pupil.id, from: 'A', to: 'LV' }]);
    // the Principal approves: the day becomes Leave with the leave number
    const req = db.approvalRequests.find((r) => r.id === corr.requestId)!;
    ok(await call('POST', `/approvals/${req.id}/approve`, await kiran(), {}));
    const row = registerOf(db, div.id, lockedDay)!.entries.find((e) => e.studentId === pupil.id)!;
    expect(row.status).toBe('LV');
    expect(row.leaveId).toBe(rec2.id);
  });

  it('marks an Absent day Explained for an approved explanation: it stays Absent in the percentage', async () => {
    const db = getDb();
    const tok = await isha();
    const pending = (await list(tok)).items.find((l) => l.kind === 'after' && l.status === 'Pending')!;
    const st = db.students.find((s) => s.id === pending.studentId)!;
    const before = ok<StudentAttendanceDto>(await call('GET', `${A}/students/${st.id}`, await kiran()));
    const res = ok<DecideLeaveResultDto>(await decide(tok, pending.id, 'approve'));
    expect(res.leave.effects?.explainedDays).toBe(1);
    const row = registerOf(db, pending.divisionId, pending.from)!.entries.find((e) => e.studentId === st.id)!;
    expect(row.status).toBe('A');
    expect(row.explained).toBe(true);
    const after = ok<StudentAttendanceDto>(await call('GET', `${A}/students/${st.id}`, await kiran()));
    expect(after.percent).toBe(before.percent);
    expect(after.absent).toBe(before.absent);
    expect(after.explainedDays).toHaveLength(1);
    expect(after.leaves.some((l) => l.id === pending.id)).toBe(true);
  });

  it('closes an open follow-up when a leave starts', async () => {
    if (!schoolDay()) return;
    const db = getDb();
    const f = db.attendanceFollowups.find((v) => v.status !== 'closed' && v.level === 1)!;
    const res = ok<DecideLeaveResultDto>(await call('POST', `${A}/leaves`, await kiran(), { studentId: f.studentId, from: today(), to: today(), reasonType: 'medical', reason: 'Fever', channel: 'phone', receivedOn: today(), files: [] }));
    expect(res.leave.status).toBe('Approved');
    expect(db.attendanceFollowups.find((v) => v.id === f.id)!.closedReason).toBe('leave_started');
  });

  it('cancels an approved leave before the first day and never a started one', async () => {
    const db = getDb();
    const tok = await isha();
    const future = db.studentLeaves.find((l) => l.status === 'Approved' && l.divisionId === ishaDivision().id && l.from > today())!;
    expect(fields(await call('POST', `${A}/leaves/${future.id}/cancel`, tok, { note: '' }))).toHaveProperty('note');
    const res = ok<{ status: string }>(await call('POST', `${A}/leaves/${future.id}/cancel`, tok, { note: 'Plans changed' }));
    expect(res.status).toBe('Cancelled');
    const started = db.studentLeaves.find((l) => l.status === 'Pending' && l.divisionId === ishaDivision().id)!;
    started.status = 'Approved';
    started.from = addDaysIso(today(), -1);
    expect(code(await call('POST', `${A}/leaves/${started.id}/cancel`, tok, { note: 'Too late' }))).toBe('LEAVE_STARTED');
  });

  it('marks a certificate received', async () => {
    const db = getDb();
    const l = db.studentLeaves.find((v) => v.document === 'pending' && v.divisionId === ishaDivision().id)!;
    const res = ok<{ document: string }>(await call('POST', `${A}/leaves/${l.id}/document`, await isha()));
    expect(res.document).toBe('received');
    expect(code(await call('POST', `${A}/leaves/${l.id}/document`, await isha()))).toBe('NOT_PENDING');
    expect(code(await call('POST', `${A}/leaves/${l.id}/document`, await sunil()))).not.toBe('OK');
  });
});

describe('register pre-fill', () => {
  it('lists an approved leave as Leave on an unmarked day, keeps it when saved and removes it for a child who came', async () => {
    const db = getDb();
    const tok = await isha();
    const div = ishaDivision();
    const l = db.studentLeaves.find((v) => v.status === 'Approved' && v.divisionId === div.id && v.kind === 'advance' && v.from > today())!;
    // move the leave onto today when today is a school day with no register yet for 11-A
    if (!schoolDay()) return;
    const existing = registerOf(db, div.id, today());
    if (existing) db.attendanceRegisters = db.attendanceRegisters.filter((r) => r.id !== existing.id);
    l.from = today();
    l.to = today();
    const dto = ok<RegisterDto>(await call('GET', `${A}/divisions/${div.id}/register`, tok));
    const row = dto.students.find((s) => s.studentId === l.studentId)!;
    expect(row.status).toBe('LV');
    expect(row.leaveNo).toBe(l.no);
    expect(row.leaveReason).toBeTruthy();
    expect(dto.counts.leave).toBeGreaterThanOrEqual(1);
    const saved = ok<SaveRegisterResult>(await call('PUT', `${A}/divisions/${div.id}/register`, tok, { date: today(), entries: [], clientRequestId: key() }));
    expect(saved.register.students.find((s) => s.studentId === l.studentId)!.status).toBe('LV');
    const back = ok<SaveRegisterResult>(await call('PUT', `${A}/divisions/${div.id}/register`, tok, { date: today(), entries: [{ studentId: l.studentId, status: 'P' }], clientRequestId: key() }));
    expect(back.register.students.find((s) => s.studentId === l.studentId)!.status).toBe('P');
    const history = registerOf(db, div.id, today())!.history.filter((h) => h.studentId === l.studentId);
    expect(history.map((h) => h.to)).toEqual(['LV', 'P']);
  });

  it('shows the pending leave of the division on the register with who may decide', async () => {
    const tok = await isha();
    const pending = getDb().studentLeaves.find((v) => v.status === 'Pending' && v.divisionId === ishaDivision().id && v.kind === 'advance' && v.step === 'class_teacher')!;
    const day = schoolDates(getDb(), year(), pending.from, pending.to)[0]!;
    const dto = ok<RegisterDto>(await call('GET', `${A}/divisions/${ishaDivision().id}/register`, tok, undefined, { date: day }));
    const card = dto.leaves.find((c) => c.id === pending.id);
    expect(card).toBeTruthy();
    expect(card!.canDecide).toBe(true);
  });
});

describe('absent alerts', () => {
  const alertsOn = async (tok: string, date?: string) => ok<AlertsDto>(await call('GET', `${A}/alerts`, tok, undefined, date ? { date } : {}));

  it('has alerts for the last school days with masked mobiles, and nothing for a teacher', async () => {
    const tok = await kiran();
    const date = [...new Set(getDb().attendanceAlerts.map((a) => a.date))].sort().reverse().find((d) => d < today())!;
    const res = await alertsOn(tok, date);
    expect(res.tiles.sent).toBeGreaterThan(0);
    expect(res.runs.length).toBeGreaterThan(0);
    expect(res.alerts.every((a) => !a.mobile || /X/.test(a.mobile))).toBe(true);
    expect(res.alerts.every((a) => a.kind === 'absent')).toBe(true);
    expect(code(await call('GET', `${A}/alerts`, await isha()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${A}/alerts`, await neha()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${A}/alerts`, await owner()))).toBe('NOT_ALLOWED');
  });

  it('queues an alert per guardian for an Absent child, releases it by Send now, and never alerts for Leave, Late or Half day', async () => {
    if (!schoolDay()) return;
    const db = getDb();
    db.attendanceRules.find((r) => r.schoolId === 'sch_bop')!.rules.alertTime = '23:59';
    const div = db.divisions.find((d) => d.schoolId === 'sch_bop' && !registerOf(db, d.id, today()) && rosterOf(db, d, today()).length > 3)!;
    const roster = rosterOf(db, div, today());
    const tok = await kiran();
    const [a, l, h] = roster.map((r) => r.student.id);
    ok(await call('PUT', `${A}/divisions/${div.id}/register`, tok, { date: today(), entries: [{ studentId: a, status: 'A' }, { studentId: l, status: 'L', arrivedAt: '09:10' }, { studentId: h, status: 'H' }], clientRequestId: key() }));
    const mine = db.attendanceAlerts.filter((x) => x.date === today() && x.divisionId === div.id);
    expect(mine.every((x) => x.studentId === a)).toBe(true);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((x) => x.status === 'Queued')).toBe(true);
    const before = (await alertsOn(tok)).tiles.waiting;
    expect(before).toBeGreaterThan(0);
    const sent = ok<SendNowResultDto>(await call('POST', `${A}/alerts/send-now`, tok));
    expect(sent.sent + sent.notDelivered).toBeGreaterThanOrEqual(before);
    expect((await alertsOn(tok)).tiles.waiting).toBe(0);
    expect(db.outbox.length).toBeLessThanOrEqual(30);
    expect(ok<SendNowResultDto>(await call('POST', `${A}/alerts/send-now`, tok)).message).toBe('Nothing is waiting to be sent.');
    expect(code(await call('POST', `${A}/alerts/send-now`, await sunil()))).toBe('NOT_ALLOWED');
  });

  it('cancels a waiting alert when the child is corrected, and sends a correction message when it was already sent', async () => {
    if (!schoolDay()) return;
    const db = getDb();
    db.attendanceRules.find((r) => r.schoolId === 'sch_bop')!.rules.alertTime = '23:59';
    const div = db.divisions.find((d) => d.schoolId === 'sch_bop' && !registerOf(db, d.id, today()) && rosterOf(db, d, today()).length > 3)!;
    const [a, b] = rosterOf(db, div, today()).map((r) => r.student.id);
    const tok = await kiran();
    ok(await call('PUT', `${A}/divisions/${div.id}/register`, tok, { date: today(), entries: [{ studentId: a, status: 'A' }, { studentId: b, status: 'A' }], clientRequestId: key() }));
    // b is corrected before the time: Cancelled
    ok(await call('PUT', `${A}/divisions/${div.id}/register`, tok, { date: today(), entries: [{ studentId: a, status: 'A' }], clientRequestId: key() }));
    expect(db.attendanceAlerts.filter((x) => x.studentId === b && x.date === today()).every((x) => x.status === 'Cancelled')).toBe(true);
    ok(await call('POST', `${A}/alerts/send-now`, tok));
    // a is corrected after it was sent: a correction message goes
    ok(await call('PUT', `${A}/divisions/${div.id}/register`, tok, { date: today(), entries: [{ studentId: a, status: 'L', arrivedAt: '09:30' }], clientRequestId: key() }));
    const corr = db.attendanceAlerts.filter((x) => x.kind === 'correction' && x.studentId === a);
    expect(corr.length).toBeGreaterThan(0);
    expect(corr.every((x) => x.status === 'Sent' && x.text === 'Late')).toBe(true);
  });

  it('sends the alert at once when the register is saved after the alert time', async () => {
    if (!schoolDay()) return;
    const db = getDb();
    db.attendanceRules.find((r) => r.schoolId === 'sch_bop')!.rules.alertTime = '00:00';
    db.attendanceRules.find((r) => r.schoolId === 'sch_bop')!.rules.cutoff = '23:00';
    const div = db.divisions.find((d) => d.schoolId === 'sch_bop' && !registerOf(db, d.id, today()) && rosterOf(db, d, today()).length > 3)!;
    const [a] = rosterOf(db, div, today()).map((r) => r.student.id);
    ok(await call('PUT', `${A}/divisions/${div.id}/register`, await kiran(), { date: today(), entries: [{ studentId: a, status: 'A' }], clientRequestId: key() }));
    expect(db.attendanceAlerts.filter((x) => x.studentId === a && x.date === today()).every((x) => x.status === 'Sent')).toBe(true);
    expect(db.attendanceAlertRuns.some((r) => r.date === today())).toBe(true);
  });

  it('marks an alert Not delivered when no guardian has a mobile and sends a number ending in 0 by SMS', async () => {
    if (!schoolDay()) return;
    const db = getDb();
    db.attendanceRules.find((r) => r.schoolId === 'sch_bop')!.rules.alertTime = '23:59';
    const div = db.divisions.find((d) => d.schoolId === 'sch_bop' && !registerOf(db, d.id, today()) && rosterOf(db, d, today()).length > 3)!;
    const [a, b] = rosterOf(db, div, today()).map((r) => r.student);
    for (const g of db.guardians.filter((x) => x.familyId === a!.familyId)) g.mobile = '';
    for (const g of db.guardians.filter((x) => x.familyId === b!.familyId)) g.mobile = '9825000010';
    const tok = await kiran();
    ok(await call('PUT', `${A}/divisions/${div.id}/register`, tok, { date: today(), entries: [{ studentId: a!.id, status: 'A' }, { studentId: b!.id, status: 'A' }], clientRequestId: key() }));
    ok(await call('POST', `${A}/alerts/send-now`, tok));
    const res = await alertsOn(tok);
    expect(res.notDelivered.some((r) => r.studentName.startsWith(a!.firstName) && r.note === 'No mobile number on the guardian.')).toBe(true);
    expect(res.alerts.some((r) => r.studentName.startsWith(b!.firstName) && r.channel === 'sms')).toBe(true);
  });
});

describe('follow-ups', () => {
  const open = async (tok: string, status?: string) => ok<FollowupsDto>(await call('GET', `${A}/followups`, tok, undefined, status ? { status } : {}));

  it('lists a level 1 task to call and a level 2 task already contacted, with masked mobiles for a teacher', async () => {
    const tok = await kiran();
    expect((await open(tok)).items.map((f) => f.level)).toEqual([1]);
    const contacted = await open(tok, 'contacted');
    expect(contacted.items).toHaveLength(1);
    expect(contacted.items[0]!.level).toBe(2);
    expect(contacted.items[0]!.escalated).toBe(true);
    expect(contacted.items[0]!.primary!.mobile).not.toMatch(/X/); // the Principal sees the number
    const any = (await open(await rohan())).items[0]!;
    expect(any.primary!.mobile).not.toMatch(/X/);
    expect(code(await call('GET', `${A}/followups`, await owner()))).toBe('NOT_ALLOWED');
  });

  it('logs calls: Reached sets Parent contacted, Not reachable keeps it open, and a closed one is read only', async () => {
    const db = getDb();
    const tok = await rohan();
    const f = (await open(tok)).items[0]!;
    expect(fields(await call('POST', `${A}/followups/${f.id}/notes`, tok, { text: '', outcome: 'reached' }))).toHaveProperty('text');
    const unreachable = ok<FollowupDto>(await call('POST', `${A}/followups/${f.id}/notes`, tok, { text: 'Phone switched off', outcome: 'not_reachable' }));
    expect(unreachable.status).toBe('to_call');
    const reached = ok<FollowupDto>(await call('POST', `${A}/followups/${f.id}/notes`, tok, { text: 'Mother says he is unwell', outcome: 'reached' }));
    expect(reached.status).toBe('contacted');
    expect(reached.notes.map((n) => n.outcomeLabel)).toEqual(['Not reachable', 'Reached']);
    const closed = ok<FollowupDto>(await call('POST', `${A}/followups/${f.id}/close`, tok, { reason: 'by_staff' }));
    expect(closed.status).toBe('closed');
    expect(closed.closedLabel).toBe('Closed by staff');
    expect(code(await call('POST', `${A}/followups/${f.id}/notes`, tok, { text: 'More', outcome: 'reached' }))).toBe('FOLLOWUP_CLOSED');
    expect(db.attendanceFollowups.find((v) => v.id === f.id)!.closedReason).toBe('by_staff');
  });

  it('does not let the front desk close a follow-up, and never marks a child Left by itself', async () => {
    const db = getDb();
    const f = db.attendanceFollowups.find((v) => v.status === 'to_call')!;
    expect(code(await call('POST', `${A}/followups/${f.id}/close`, await neha(), { reason: 'left_school' }))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${A}/followups/${f.id}/notes`, await neha(), { text: 'Called', outcome: 'message_left' }))).toBe('OK');
    const st = db.students.find((s) => s.id === f.studentId)!;
    expect(st.status).toBe('active');
  });

  it('opens a follow-up when a save leaves a child Absent for the set number of days, and closes it when the child returns', async () => {
    if (!schoolDay()) return;
    const db = getDb();
    const div = db.divisions.find((d) => d.schoolId === 'sch_bop' && !registerOf(db, d.id, today()) && rosterOf(db, d, today()).length > 3)!;
    const rules = db.attendanceRules.find((r) => r.schoolId === 'sch_bop')!.rules;
    const pupil = rosterOf(db, div, today()).map((r) => r.student).find((s) => !db.attendanceFollowups.some((f) => f.studentId === s.id))!;
    // the two previous school days of this division are Absent for the child
    const all = [...new Set(db.attendanceRegisters.filter((r) => r.divisionId === div.id).map((r) => r.date))].sort();
    const prior = all.slice(-(rules.followDays - 1));
    // the days before them are Present, so a seeded absence cannot lengthen the run
    for (const date of all.slice(0, all.length - prior.length)) {
      const reg = registerOf(db, div.id, date)!;
      reg.entries = reg.entries.filter((e) => e.studentId !== pupil.id);
    }
    for (const date of prior) {
      const reg = registerOf(db, div.id, date)!;
      reg.entries = reg.entries.filter((e) => e.studentId !== pupil.id);
      reg.entries.push({ studentId: pupil.id, status: 'A' });
    }
    const tok = await kiran();
    ok(await call('PUT', `${A}/divisions/${div.id}/register`, tok, { date: today(), entries: [{ studentId: pupil.id, status: 'A' }], clientRequestId: key() }));
    const fu = db.attendanceFollowups.find((f) => f.studentId === pupil.id && f.status !== 'closed')!;
    expect(fu.days).toBe(rules.followDays);
    expect(fu.level).toBe(1);
    // back on the next edit: Late breaks the run
    ok(await call('PUT', `${A}/divisions/${div.id}/register`, tok, { date: today(), entries: [{ studentId: pupil.id, status: 'L', arrivedAt: '09:00' }], clientRequestId: key() }));
    expect(db.attendanceFollowups.find((f) => f.id === fu.id)!.closedReason).toBe('returned');
  });

  it('escalates a follow-up nobody called within the set working days', async () => {
    const db = getDb();
    const f = db.attendanceFollowups.find((v) => v.status === 'to_call')!;
    f.escalatedAt = null;
    f.createdAt = Date.now() - 10 * 24 * 3_600_000;
    const res = await open(await kiran());
    expect(res.items.find((v) => v.id === f.id)!.escalated).toBe(true);
  });
});

describe('low attendance', () => {
  it('lists the Below and Watch children for the Principal with the days that can still be missed', async () => {
    const res = ok<LowDto>(await call('GET', `${A}/low`, await kiran()));
    expect(res.rows.map((r) => r.state)).toEqual(expect.arrayContaining(['below', 'watch']));
    expect(res.rows[0]!.state).toBe('below');
    expect(res.rows.every((r) => /^\d+\.\d%$/.test(r.percent) && r.missText.length > 0)).toBe(true);
    expect(res.canExport).toBe(true);
    expect(res.minPercent).toBe(75);
  });

  it('limits a Section Head to the scope, a teacher to the own division, and refuses the front desk', async () => {
    const all = ok<LowDto>(await call('GET', `${A}/low`, await kiran()));
    const part = ok<LowDto>(await call('GET', `${A}/low`, await sunil()));
    expect(part.rows.length).toBeLessThanOrEqual(all.rows.length);
    const own = ok<LowDto>(await call('GET', `${A}/low`, await isha()));
    expect(own.rows.every((r) => r.divisionId === ishaDivision().id)).toBe(true);
    expect(code(await call('GET', `${A}/low`, await neha()))).toBe('NOT_ALLOWED');
    expect(ok<LowDto>(await call('GET', `${A}/low`, await owner())).canExport).toBe(false);
  });

  it('exports the shortage worksheet and writes an audit event', async () => {
    const before = getDb().events.length;
    const res = ok<LowExportDto>(await call('POST', `${A}/low/export`, await kiran(), {}));
    expect(res.fileName).toMatch(/^shortage-worksheet-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(res.rows.length).toBeGreaterThan(0);
    expect(getDb().events.length).toBeGreaterThan(before);
    expect(code(await call('POST', `${A}/low/export`, await owner(), {}))).toBe('NOT_ALLOWED');
  });

  it('sends one message when a child enters Watch or Below and none again for 14 days', async () => {
    if (!schoolDay()) return;
    const db = getDb();
    const low = ok<LowDto>(await call('GET', `${A}/low`, await kiran()));
    const watchRow = low.rows.find((r) => r.state === 'watch')!;
    const st = db.students.find((s) => s.id === watchRow.studentId)!;
    // the demo notice was sent 3 days ago: a new Absent day does not repeat it
    const div = db.divisions.find((d) => d.id === watchRow.divisionId)!;
    const reg = registerOf(db, div.id, today());
    if (reg) db.attendanceRegisters = db.attendanceRegisters.filter((r) => r.id !== reg.id);
    const count = () => db.attendanceAlerts.filter((a) => a.kind === 'low' && a.studentId === st.id).length;
    const tok = await kiran();
    const mark = async (status: 'A' | 'P') => ok(await call('PUT', `${A}/divisions/${div.id}/register`, tok, { date: today(), entries: [{ studentId: st.id, status }], clientRequestId: key() }));
    await mark('A');
    const first = count();
    // the same state inside 14 days is not sent again
    await mark('P');
    await mark('A');
    expect(count()).toBe(first);
    // 15 days later it is
    db.attendanceLowNotices.find((n) => n.studentId === st.id)!.at = Date.now() - 15 * 24 * 3_600_000;
    await mark('P');
    await mark('A');
    expect(count()).toBeGreaterThan(first);
  });
});

describe('rules for 13c', () => {
  it('asks for a confirmation when the alert time is before the cut-off, and keeps the new defaults', async () => {
    const tok = await kiran();
    const rules = ok<RulesDto>(await call('GET', `${A}/rules`, tok));
    expect(rules.rules).toMatchObject({ alertTime: '10:45', alertTo: 'all', followDays: 3, followLevel2: 7, followLevel3: 30, followCallDays: 2, longLeaveDays: 5, explainDays: 7, leaveToday: true, leaveCountsPresent: false, followCountsLeave: false });
    const early = { rules: { ...rules.rules, alertTime: '09:00' }, overrides: [] };
    const res = await call('PUT', `${A}/rules`, tok, early);
    expect(code(res)).toBe('CONFIRM_ALERT_BEFORE_CUTOFF');
    expect(ok<RulesDto>(await call('PUT', `${A}/rules`, tok, { ...early, confirm: true })).rules.alertTime).toBe('09:00');
  });

  it('checks the new limits', async () => {
    const tok = await kiran();
    const rules = ok<RulesDto>(await call('GET', `${A}/rules`, tok)).rules;
    const bad = await call('PUT', `${A}/rules`, tok, { rules: { ...rules, followDays: 3, followLevel2: 3 }, overrides: [], confirm: true });
    expect(fields(bad)).toHaveProperty('followLevel2');
    expect(fields(await call('PUT', `${A}/rules`, tok, { rules: { ...rules, longLeaveDays: 0 }, overrides: [], confirm: true }))).toHaveProperty('longLeaveDays');
  });

  it('counts leave as present in the percentage when the switch is On', async () => {
    const db = getDb();
    const st = db.students.find((s) => db.studentLeaves.some((l) => l.studentId === s.id))!;
    const tok = await kiran();
    const before = ok<StudentAttendanceDto>(await call('GET', `${A}/students/${st.id}`, tok));
    db.attendanceRules.find((r) => r.schoolId === 'sch_bop')!.rules.leaveCountsPresent = true;
    const after = ok<StudentAttendanceDto>(await call('GET', `${A}/students/${st.id}`, tok));
    expect(parseFloat(after.percent)).toBeGreaterThanOrEqual(parseFloat(before.percent));
  });
});

describe('Home cards', () => {
  it('counts the leave waiting for the teacher and the follow-ups to call for the office', async () => {
    const t = ok<TodayDto>(await call('GET', `${A}/today`, await isha()));
    expect(t.leaveWaiting).toBeGreaterThan(0);
    const r = ok<TodayDto>(await call('GET', `${A}/today`, await rohan()));
    expect(r.followupsToCall).toBeGreaterThan(0);
    const front = ok<TodayDto>(await call('GET', `${A}/today`, await neha()));
    expect(front.leaveWaiting).toBe(0);
  });
});

describe('the parent’s attendance pages', () => {
  it('shows each child with today, the percent, the counts and the days that can be missed', async () => {
    const res = ok<ParentAttendanceDto>(await call('GET', '/parent/attendance', await nirav()));
    const a = res.children.find((c) => c.id === aarav().id)!;
    expect(res.children.length).toBeGreaterThanOrEqual(1);
    expect(a.absent).toBeGreaterThanOrEqual(2);
    expect(a.percent).toMatch(/%$/);
    expect(a.missText).toBeTruthy();
    expect(a.pendingLeave).toBeGreaterThanOrEqual(1);
    expect(a.divisionLabel).toBeTruthy();
    expect(JSON.stringify(res)).not.toMatch(/remark|Fever/);
  });

  it('builds the month calendar, marks an explained day, and answers 404 for another family’s child', async () => {
    const tok = await nirav();
    const cal = ok<ParentCalendarDto>(await call('GET', '/parent/attendance/calendar', tok, undefined, { studentId: aarav().id }));
    expect(cal.days.length).toBeGreaterThanOrEqual(28);
    const absentMonth = [...getDb().attendanceRegisters].find((r) => r.entries.some((e) => e.studentId === aarav().id && e.status === 'A'))!.date.slice(0, 7);
    const withAbsent = ok<ParentCalendarDto>(await call('GET', '/parent/attendance/calendar', tok, undefined, { studentId: aarav().id, month: absentMonth }));
    expect(withAbsent.days.some((d) => d.status === 'A')).toBe(true);
    const other = getDb().students.find((s) => s.schoolId === 'sch_bop' && s.familyId !== aarav().familyId)!;
    expect(code(await call('GET', '/parent/attendance/calendar', tok, undefined, { studentId: other.id }))).toBe('NOT_FOUND');
    // an explained Absent day shows the note
    const db = getDb();
    const regs = db.attendanceRegisters.filter((r) => r.entries.some((e) => e.studentId === aarav().id && e.status === 'A'));
    const reg = regs[0]!;
    reg.entries.find((e) => e.studentId === aarav().id)!.explained = true;
    const month = reg.date.slice(0, 7);
    const c2 = ok<ParentCalendarDto>(await call('GET', '/parent/attendance/calendar', tok, undefined, { studentId: aarav().id, month }));
    expect(c2.days.find((d) => d.date === reg.date)!.note).toBe('Absent (explained)');
  });

  it('is only for a parent workspace', async () => {
    expect(code(await call('GET', '/parent/attendance', await kiran()))).toBe('NOT_PARENT');
  });
});
