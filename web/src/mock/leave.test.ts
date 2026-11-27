import { beforeEach, describe, expect, it } from 'vitest';
import type { ApprovalsDto, MatrixDto, RequestDetailDto } from '@/api/dto/approvals';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { AdjustResultDto, LeaveBalancesDto, LeaveCalendarDto, LeaveCheckDto, LeaveDetailDto, LeaveListDto, LeavePolicyDto, MyLeaveDto } from '@/api/dto/leave';
import { addDaysIso } from '@/domain/academic';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';
import { dayOf } from './collectionService';
import { pinWorkingDay } from '@/test/pinWorkingDay';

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

const isha = () => signIn('9825050001', (w) => w.roleKey === 'teacher'); // BOP-0014
const kiran = () => signIn('9825030001', (w) => w.roleKey === 'principal');
const anjali = () => signIn('9825030006', (w) => w.roleKey === 'coordinator');
const owner = () => signIn('9825020001', (w) => w.kind === 'trust');
const hr = () => {
  const db = getDb();
  const a = db.assignments.find((x) => x.roleKey === 'hr_executive' && x.schoolId === 'sch_bop')!;
  const mobile = db.people.find((p) => p.id === a.personId)!.mobile;
  return signIn(mobile, (w) => w.roleKey === 'hr_executive' && w.school?.id === 'sch_bop');
};

const L = '/schools/sch_bop/leave';

pinWorkingDay();

beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0, 0);
});

const today = (): string => dayOf(Date.now());

/** The first working day (Mon to Fri) at least `n` days from today. */
function weekday(n: number): string {
  let d = addDaysIso(today(), n);
  while ([0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) d = addDaysIso(d, 1);
  return d;
}

const me = async (token: string) => ok<MyLeaveDto>(await call('GET', `${L}/me`, token));
const tile = (d: MyLeaveDto, c: string) => d.tiles.find((t) => t.code === c)!;

describe('leave seed', () => {
  it('Bopal has the starter policy and a spread of applications in every state', () => {
    const db = getDb();
    const apps = db.leaveApplications.filter((a) => a.schoolId === 'sch_bop');
    expect(apps.length).toBeGreaterThanOrEqual(25);
    for (const s of ['Pending', 'Approved', 'Rejected', 'Cancelled'] as const) expect(apps.some((a) => a.status === s)).toBe(true);
    expect(apps.some((a) => db.approvalRequests.find((r) => r.id === a.requestId)?.status === 'Info requested')).toBe(true);
    expect(apps.some((a) => a.status === 'Pending' && (db.approvalRequests.find((r) => r.id === a.requestId)?.stepIndex ?? 0) === 1)).toBe(true);
    expect(db.leaveTypes.filter((t) => t.schoolId === 'sch_bop').map((t) => t.code)).toEqual(expect.arrayContaining(['CL', 'SL', 'EL', 'ML', 'LWP']));
  });

  it('Isha Menon has used 9 of 12 casual leave and has one request waiting', async () => {
    const d = await me(await isha());
    expect(d.staff?.id).toBe('BOP-0014');
    const cl = tile(d, 'CL');
    expect(cl.allowed).toBe(12);
    expect(cl.used).toBe(9);
    expect(cl.pending).toBe(3);
    expect(cl.left).toBe(0);
    expect(d.rows.some((r) => r.status === 'Pending' && r.stepText?.startsWith('Step 1 of 2'))).toBe(true);
  });
});

describe('apply and check', () => {
  it('refuses casual leave that is more than the balance, and offers the split', async () => {
    const t = await isha();
    const from = weekday(30);
    const res = ok<LeaveCheckDto>(await call('POST', `${L}/check`, t, { typeCode: 'CL', from, to: from, half: 'none', attachments: [] }));
    expect(res.ok).toBe(false);
    expect(res.problems.map((p) => p.code)).toContain('BALANCE_SHORT');
    expect(res.split).toEqual({ balanceDays: 0, withoutPayDays: 1 });
    // the split goes through as leave without pay
    const applied = ok<LeaveDetailDto>(await call('POST', `${L}/applications`, t, { typeCode: 'CL', from, to: from, half: 'none', attachments: [], reason: 'Urgent family work', split: res.split }));
    expect(applied.typeCodes).toEqual(['LWP']);
    expect(applied.status).toBe('Pending');
  });

  it('builds a two step chain and shows who gets it', async () => {
    const t = await isha();
    const from = weekday(40);
    const res = ok<LeaveCheckDto>(await call('POST', `${L}/check`, t, { typeCode: 'SL', from, to: from, half: 'none', attachments: [{ name: 'c.pdf', size: 1000 }] }));
    expect(res.ok).toBe(true);
    expect(res.chain.length).toBe(2);
    expect(res.goesTo).toMatch(/,? then /);
  });

  it('keeps the reason and the dates honest', async () => {
    const t = await isha();
    const from = weekday(40);
    const r = await call('POST', `${L}/applications`, t, { typeCode: 'SL', from, to: from, half: 'none', attachments: [], reason: '' });
    expect(code(r)).toBe('VALIDATION_ERROR');
    const past = addDaysIso(today(), -20);
    const r2 = await call('POST', `${L}/applications`, t, { typeCode: 'SL', from: past, to: past, half: 'none', attachments: [], reason: 'Was unwell' });
    expect(code(r2)).not.toBe('OK');
  });
});

describe('the chain in the approval inbox', () => {
  it('moves to the Principal after step 1, takes the balance only at the end, with no OTP', async () => {
    const db = getDb();
    const t = await isha();
    const before = tile(await me(t), 'SL').left;
    const from = weekday(45);
    const a = ok<LeaveDetailDto>(await call('POST', `${L}/applications`, t, { typeCode: 'SL', from, to: from, half: 'none', attachments: [{ name: 'c.pdf', size: 1000 }], reason: 'Dental surgery' }));
    expect(tile(await me(t), 'SL').left).toBe(before - 1);
    expect(tile(await me(t), 'SL').used).toBe(0);
    const req = db.approvalRequests.find((r) => r.id === a.requestId)!;
    const head = db.people.find((p) => p.id === req.steps![0]!.personIds[0])!;
    const step1 = await signIn(head.mobile, (w) => w.kind === 'school' && w.school?.id === 'sch_bop');
    const d1 = ok<RequestDetailDto>(await call('GET', `/approvals/${a.requestId}`, step1));
    expect(d1.can.decide).toBe(true);
    expect(d1.can.needsOtp).toBe(false);
    expect(d1.leaveId).toBe(a.id);
    ok(await call('POST', `/approvals/${a.requestId}/approve`, step1, {}));
    expect(db.approvalRequests.find((r) => r.id === a.requestId)!.status).toBe('Pending');
    expect(ok<LeaveDetailDto>(await call('GET', `${L}/applications/${a.id}`, t)).chain.map((c) => c.state)).toEqual(['Approved', 'Waiting']);
    // the same person cannot decide step 2
    expect(code(await call('POST', `/approvals/${a.requestId}/approve`, step1, {}))).not.toBe('OK');
    const prin = await kiran();
    ok(await call('POST', `/approvals/${a.requestId}/approve`, prin, {}));
    const done = ok<LeaveDetailDto>(await call('GET', `${L}/applications/${a.id}`, t));
    expect(done.status).toBe('Approved');
    expect(tile(await me(t), 'SL').used).toBe(1);
    expect(tile(await me(t), 'SL').left).toBe(before - 1);
    expect(done.ledger.some((e) => e.kind === 'Used' && e.days === -1)).toBe(true);
  });

  it('a rejection at any step rejects the leave and frees the held days', async () => {
    const db = getDb();
    const t = await isha();
    const before = tile(await me(t), 'SL').left;
    const from = weekday(50);
    const a = ok<LeaveDetailDto>(await call('POST', `${L}/applications`, t, { typeCode: 'SL', from, to: from, half: 'none', attachments: [{ name: 'c.pdf', size: 1000 }], reason: 'Dental surgery' }));
    const req = db.approvalRequests.find((r) => r.id === a.requestId)!;
    const head = db.people.find((p) => p.id === req.steps![0]!.personIds[0])!;
    const step1 = await signIn(head.mobile, (w) => w.kind === 'school' && w.school?.id === 'sch_bop');
    ok(await call('POST', `/approvals/${a.requestId}/reject`, step1, { note: 'Exam duty that day' }));
    expect(ok<LeaveDetailDto>(await call('GET', `${L}/applications/${a.id}`, t)).status).toBe('Rejected');
    expect(tile(await me(t), 'SL').left).toBe(before);
  });

  it('the Principal leave goes to the Owner only', async () => {
    const t = await kiran();
    const from = weekday(60);
    const a = ok<LeaveDetailDto>(await call('POST', `${L}/applications`, t, { typeCode: 'CL', from, to: from, half: 'none', attachments: [], reason: 'Family function' }));
    const req = getDb().approvalRequests.find((r) => r.id === a.requestId)!;
    expect(req.steps!.map((s) => s.kind)).toEqual(['trustee']);
    const o = await owner();
    ok(await call('POST', `/approvals/${a.requestId}/approve`, o, {}));
    expect(ok<LeaveDetailDto>(await call('GET', `${L}/applications/${a.id}`, t)).status).toBe('Approved');
  });

  it('a Coordinator sees only leave in the inbox', async () => {
    const t = await anjali();
    const inbox = ok<ApprovalsDto>(await call('GET', '/approvals', t, undefined, { tab: 'forYou' }));
    expect(inbox.items.length).toBeGreaterThan(0);
    expect(inbox.items.every((r) => r.action === 'leave' || r.action === 'leave_shorten')).toBe(true);
  });

  it('the days rows never ask for a code', async () => {
    const db = getDb();
    const t = await kiran();
    const rows = db.approvalRequests.filter((r) => r.action === 'leave' && (r.status === 'Pending' || r.status === 'Info requested'));
    expect(rows.length).toBeGreaterThan(2);
    for (const r of rows.slice(0, 3)) {
      const d = ok<RequestDetailDto>(await call('GET', `/approvals/${r.id}`, t));
      expect(d.can.needsOtp).toBe(false);
    }
  });
});

describe('cancel, recall and shorten', () => {
  async function approved(t: string, offset: number): Promise<LeaveDetailDto> {
    const db = getDb();
    const from = weekday(offset);
    const a = ok<LeaveDetailDto>(await call('POST', `${L}/applications`, t, { typeCode: 'SL', from, to: from, half: 'none', attachments: [{ name: 'c.pdf', size: 1000 }], reason: 'Minor surgery' }));
    const req = db.approvalRequests.find((r) => r.id === a.requestId)!;
    const head = db.people.find((p) => p.id === req.steps![0]!.personIds[0])!;
    ok(await call('POST', `/approvals/${a.requestId}/approve`, await signIn(head.mobile, (w) => w.kind === 'school' && w.school?.id === 'sch_bop'), {}));
    ok(await call('POST', `/approvals/${a.requestId}/approve`, await kiran(), {}));
    return ok<LeaveDetailDto>(await call('GET', `${L}/applications/${a.id}`, t));
  }

  it('the maker cancels an approved leave that has not started and gets the day back', async () => {
    const t = await isha();
    const before = tile(await me(t), 'SL').left;
    const a = await approved(t, 55);
    expect(tile(await me(t), 'SL').left).toBe(before - 1);
    expect(a.can.cancel).toBe(true);
    const c = ok<LeaveDetailDto>(await call('POST', `${L}/applications/${a.id}/cancel`, t, { reason: 'Surgery postponed' }));
    expect(c.status).toBe('Cancelled');
    expect(tile(await me(t), 'SL').left).toBe(before);
    expect(c.ledger.map((e) => e.kind)).toEqual(expect.arrayContaining(['Used', 'Restored']));
  });

  it('a pending leave is withdrawn by the maker', async () => {
    const t = await isha();
    const before = tile(await me(t), 'SL').left;
    const from = weekday(65);
    const a = ok<LeaveDetailDto>(await call('POST', `${L}/applications`, t, { typeCode: 'SL', from, to: from, half: 'none', attachments: [{ name: 'c.pdf', size: 1000 }], reason: 'Minor surgery' }));
    const c = ok<LeaveDetailDto>(await call('POST', `${L}/applications/${a.id}/cancel`, t, {}));
    expect(c.status).toBe('Cancelled');
    expect(tile(await me(t), 'SL').left).toBe(before);
  });

  it('only the Principal recalls, with a reason of 10 to 200 characters', async () => {
    const t = await isha();
    const a = await approved(t, 70);
    expect(code(await call('POST', `${L}/applications/${a.id}/cancel`, await anjali(), { recall: true, reason: 'Need you in school' }))).not.toBe('OK');
    const p = await kiran();
    expect(code(await call('POST', `${L}/applications/${a.id}/cancel`, p, { recall: true, reason: 'short' }))).toBe('VALIDATION_ERROR');
    const r = ok<LeaveDetailDto>(await call('POST', `${L}/applications/${a.id}/cancel`, p, { recall: true, reason: 'The board inspection moved to that day.' }));
    expect(r.status).toBe('Cancelled');
    expect(r.cancel?.recall).toBe(true);
  });
});

describe('calendar, policy and balances', () => {
  it('staff see who is away without reasons; approvers see types', async () => {
    const month = today().slice(0, 7);
    const staff = ok<LeaveCalendarDto>(await call('GET', `${L}/calendar`, await isha(), undefined, { month }));
    expect(staff.can.reasons).toBe(false);
    expect(staff.away.every((a) => a.typeCode === null && !a.pending)).toBe(true);
    const prin = ok<LeaveCalendarDto>(await call('GET', `${L}/calendar`, await kiran(), undefined, { month }));
    expect(prin.can.reasons).toBe(true);
    expect(prin.away.length).toBeGreaterThanOrEqual(staff.away.length);
  });

  it('only HR changes the policy; lowering below the used days asks first', async () => {
    const t = await hr();
    const pol = ok<LeavePolicyDto>(await call('GET', `${L}/policy`, t));
    expect(pol.can.manage).toBe(true);
    expect(code(await call('PUT', `${L}/policy`, await kiran(), { rows: pol.rows, settings: pol.settings }))).toBe('NOT_ALLOWED');
    const rows = pol.rows.map((r) => (r.typeCode === 'CL' && r.category === 'Teaching' ? { ...r, days: 6 } : r));
    const first = await call('PUT', `${L}/policy`, t, { rows, settings: pol.settings });
    expect(code(first)).toBe('BELOW_USED');
    const saved = ok<LeavePolicyDto>(await call('PUT', `${L}/policy`, t, { rows, settings: pol.settings, confirmBelowUsed: true }));
    expect(saved.saved).toBe(true);
    expect(saved.rows.find((r) => r.typeCode === 'CL' && r.category === 'Teaching')?.days).toBe(6);
  });

  it('adding a type needs a new code and name', async () => {
    const t = await hr();
    const body = { code: 'STL', name: 'Study leave', kind: 'Other', paid: true, usesBalance: false, halfDay: true, maxAtOnce: 10, noticeDays: 2, backdateDays: 0, documentAfter: null, sandwich: false, gender: 'any', statutory: false, status: 'Active', sort: 9 };
    ok(await call('POST', `${L}/types`, t, body));
    expect(code(await call('POST', `${L}/types`, t, body))).toBe('VALIDATION_ERROR');
  });

  it('an HR balance adjustment goes to the Principal and posts only once approved', async () => {
    const t = await hr();
    const bal = ok<LeaveBalancesDto>(await call('GET', `${L}/balances`, t, undefined, { q: 'Isha' }));
    const row = bal.rows.find((r) => r.staffId === 'BOP-0014')!;
    const before = row.cells.find((c) => c.typeCode === 'CL')!.allowed;
    const res = ok<AdjustResultDto>(await call('POST', `${L}/balances/adjust`, t, { staffId: 'BOP-0014', typeCode: 'CL', kind: 'Adjustment', days: 2, reason: 'Worked on the sports day' }));
    expect(code(await call('POST', `${L}/balances/adjust`, t, { staffId: 'BOP-0014', typeCode: 'CL', kind: 'Adjustment', days: 1, reason: 'Worked on the sports day' }))).toBe('ADJUSTMENT_WAITING');
    const mid = ok<LeaveBalancesDto>(await call('GET', `${L}/balances`, t, undefined, { q: 'Isha' }));
    expect(mid.rows.find((r) => r.staffId === 'BOP-0014')!.cells.find((c) => c.typeCode === 'CL')!.allowed).toBe(before);
    ok(await call('POST', `/approvals/${res.requestId}/approve`, await kiran(), {}));
    const after = ok<LeaveBalancesDto>(await call('GET', `${L}/balances`, t, undefined, { q: 'Isha' }));
    expect(after.rows.find((r) => r.staffId === 'BOP-0014')!.cells.find((c) => c.typeCode === 'CL')!.allowed).toBe(before + 2);
  });

  it('staff without HR cannot open balances or the full list', async () => {
    expect(code(await call('GET', `${L}/balances`, await isha()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${L}/applications`, await isha()))).toBe('NOT_ALLOWED');
    const list = ok<LeaveListDto>(await call('GET', `${L}/applications`, await hr()));
    expect(list.total).toBeGreaterThanOrEqual(25);
  });

  it('a staff member cannot open someone else\'s leave', async () => {
    const db = getDb();
    const other = db.leaveApplications.find((a) => a.staffId !== 'BOP-0014' && a.status === 'Approved')!;
    expect(code(await call('GET', `${L}/applications/${other.id}`, await isha()))).toBe('NOT_ALLOWED');
  });
});

describe('balance changes underneath a request', () => {
  it('re-checks the balance at the last approval (BALANCE_CHANGED) and the request stays open', async () => {
    const db = getDb();
    const t = await isha();
    const from = weekday(80);
    const a = ok<LeaveDetailDto>(await call('POST', `${L}/applications`, t, { typeCode: 'SL', from, to: from, half: 'none', attachments: [{ name: 'c.pdf', size: 1000 }], reason: 'Minor surgery' }));
    // HR takes the whole sick balance away after the application was made
    const left = tile(await me(t), 'SL');
    const adj = ok<AdjustResultDto>(await call('POST', `${L}/balances/adjust`, await hr(), { staffId: 'BOP-0014', typeCode: 'SL', kind: 'Adjustment', days: -(left.left + left.pending), reason: 'Corrected after an audit' }));
    ok(await call('POST', `/approvals/${adj.requestId}/approve`, await kiran(), {}));
    const req = db.approvalRequests.find((r) => r.id === a.requestId)!;
    const head = db.people.find((p) => p.id === req.steps![0]!.personIds[0])!;
    ok(await call('POST', `/approvals/${a.requestId}/approve`, await signIn(head.mobile, (w) => w.kind === 'school' && w.school?.id === 'sch_bop'), {}));
    expect(code(await call('POST', `/approvals/${a.requestId}/approve`, await kiran(), {}))).toBe('BALANCE_CHANGED');
    expect(db.approvalRequests.find((r) => r.id === a.requestId)!.status).toBe('Pending');
    expect(db.leaveApplications.find((x) => x.id === a.id)!.status).toBe('Pending');
  });

  it('credits are made once however often the balance is read', async () => {
    const db = getDb();
    const t = await isha();
    await me(t);
    const count = () => db.leaveLedger.filter((e) => e.staffId === 'BOP-0014' && e.kind === 'Credit').length;
    const first = count();
    expect(first).toBeGreaterThan(0);
    await me(t);
    ok(await call('GET', `${L}/balances`, await hr()));
    expect(count()).toBe(first);
  });
});

describe('shortening an approved leave that has started', () => {
  it('asks the reporting head, then ends the leave and gives the days back', async () => {
    const db = getDb();
    const t = await isha();
    const app = db.leaveApplications.find((a) => a.staffId === 'BOP-0014' && a.status === 'Approved')!;
    // move the seeded leave so that it is running today and ends later
    const start = addDaysIso(today(), -1);
    const end = addDaysIso(today(), 3);
    app.from = start;
    app.to = end;
    app.parts = [{ typeCode: 'CL', from: start, to: end, half: 'none', days: 4 }];
    app.days = 4;
    const d = ok<LeaveDetailDto>(await call('GET', `${L}/applications/${app.id}`, t));
    expect(d.can.shorten).toBe(true);
    expect(d.can.cancel).toBe(false);
    ok(await call('POST', `${L}/applications/${app.id}/shorten`, t, { lastDay: today() }));
    const req = db.approvalRequests.find((r) => r.action === 'leave_shorten' && r.recordId === app.id)!;
    expect(req.status).toBe('Pending');
    const anj = await anjali();
    ok(await call('POST', `/approvals/${req.id}/approve`, anj, {}));
    const after = db.leaveApplications.find((a) => a.id === app.id)!;
    expect(after.endedOn).toBe(today());
    expect(after.status).toBe('Approved');
    expect(after.days).toBeLessThan(4);
    expect(code(await call('POST', `${L}/applications/${app.id}/shorten`, t, { lastDay: addDaysIso(today(), 5) }))).not.toBe('OK');
  });
});

describe('approval rules for leave', () => {
  it('the Owner changes the day limit and the chain; others cannot; days must be whole', async () => {
    const o = await owner();
    const m = ok<MatrixDto>(await call('GET', '/approvals/matrix', o));
    const row = m.rows.find((r) => r.action === 'leave')!;
    expect(row.unit).toBe('days');
    expect(row.bands.map((b) => b.upTo)).toEqual([30, null]);
    const bands = (limit: number) => [{ upTo: limit, role: 'principal', steps: ['reporting_head'] }, { upTo: null, role: 'principal', steps: ['reporting_head', 'principal'] }];
    expect(code(await call('PUT', '/approvals/matrix', await kiran(), { rows: [{ action: 'leave', otpAbove: 0, bands: bands(10) }] }))).toBe('OWNER_ONLY');
    expect(code(await call('PUT', '/approvals/matrix', o, { rows: [{ action: 'leave', otpAbove: 0, bands: bands(1.5) }] }))).toBe('VALIDATION_ERROR');
    const saved = ok<MatrixDto>(await call('PUT', '/approvals/matrix', o, { rows: [{ action: 'leave', otpAbove: 0, bands: bands(10) }] }));
    const next = saved.rows.find((r) => r.action === 'leave')!;
    expect(next.bands[0]).toMatchObject({ upTo: 10, steps: ['reporting_head'] });
    // a 12 day leave now has the longer chain; fee rows are untouched
    expect(saved.rows.find((r) => r.action === 'refund')).toBeTruthy();
  });
});
