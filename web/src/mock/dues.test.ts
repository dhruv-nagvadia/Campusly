import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { RequestSentDto } from '@/api/dto/collection';
import type { DefaultersDto, FineRuleDto, NoticesDto, ReminderLogDto, ReminderScheduleDto, RemindResultDto } from '@/api/dto/dues';
import type { RequestDetailDto } from '@/api/dto/approvals';
import type { StudentFeePlanDto } from '@/api/dto/fees';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';
import { dayOf } from './collectionService';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string> } } };

const call = (method: string, url: string, token: string, body?: unknown, params?: Record<string, string>): Promise<Res> => handleMockRequest({ method, url, body, token, params });
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
const message = (res: Res) => ('error' in res ? res.error.data.message : '');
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

const accountant = () => signIn('9825040004', (w) => w.roleKey === 'accountant'); // Rakesh Shah
const principal = () => signIn('9825030001', (w) => w.roleKey === 'principal'); // Kiran Desai
const cashier = () => signIn('9825040005', (w) => w.roleKey === 'cashier'); // Hiral Modi
const owner = () => signIn('9825020001', (w) => w.kind === 'trust');
const officer = () => signIn('9825040001', (w) => w.roleKey === 'administrative_officer');

const F = '/schools/sch_bop/fees';

beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0, 0);
});

const defaulters = async (token: string, params: Record<string, string> = {}) => ok<DefaultersDto>(await call('GET', `${F}/defaulters`, token, undefined, params));

const ruleBody = (over: Record<string, unknown> = {}) => ({ enabled: true, type: 'Per month', amount: 10_000, graceDays: 0, cap: 100_000, startsOn: '2000-01-01', ...over });

describe('defaulters', () => {
  it('lists children with overdue fees for everyone who may read the collection pages', async () => {
    for (const token of [await accountant(), await cashier(), await principal(), await officer(), await owner()]) {
      const d = await defaulters(token);
      expect(d.totals.children).toBeGreaterThan(0);
      expect(d.rows.length).toBeGreaterThan(0);
      expect(d.total).toBe(d.totals.children);
      expect(d.rows.every((r) => r.overdue > 0 && r.days >= 1)).toBe(true);
    }
  });

  it('is closed to a role without collection access', async () => {
    const teacher = await signIn('9825050001', (w) => w.roleKey === 'teacher');
    expect(code(await call('GET', `${F}/defaulters`, teacher))).not.toBe('OK');
  });

  it('sorts by the overdue amount and filters by class, days, amount and search', async () => {
    const acc = await accountant();
    const all = await defaulters(acc);
    const amounts = all.rows.map((r) => r.overdue);
    expect([...amounts].sort((a, b) => b - a)).toEqual(amounts);
    const one = all.rows[0]!;
    const byClass = await defaulters(acc, { classId: all.classes[0]!.id });
    expect(byClass.rows.every((r) => r.className === all.classes[0]!.name)).toBe(true);
    const byName = await defaulters(acc, { q: one.admissionNo });
    expect(byName.rows.map((r) => r.studentId)).toContain(one.studentId);
    const big = await defaulters(acc, { min: String(one.overdue + 1) });
    expect(big.rows.every((r) => r.overdue > one.overdue)).toBe(true);
    const over90 = await defaulters(acc, { bucket: 'Over 90 days' });
    expect(over90.rows.every((r) => r.days > 90)).toBe(true);
  });

  it('shows who may send reminders', async () => {
    expect((await defaulters(await cashier())).can.remind).toBe(true);
    expect((await defaulters(await principal())).can.remind).toBe(false);
    expect((await defaulters(await owner())).can.remind).toBe(false);
  });
});

describe('reminders by hand', () => {
  it('writes to the outbox and the log, once a day for each child', async () => {
    const cash = await cashier();
    const d = await defaulters(cash);
    const ids = d.rows.slice(0, 2).map((r) => r.studentId);
    const before = getDb().outbox.length;
    const res = ok<RemindResultDto>(await call('POST', `${F}/defaulters/remind`, cash, { studentIds: ids }));
    expect(res.sent + res.skipped).toBe(2);
    expect(getDb().outbox.length).toBe(before + res.sent);
    const again = ok<RemindResultDto>(await call('POST', `${F}/defaulters/remind`, cash, { studentIds: ids }));
    expect(again.sent).toBe(0);
    const log = ok<ReminderLogDto>(await call('GET', `${F}/reminders`, cash));
    expect(log.rows.some((r) => r.reason === 'Already reminded today.')).toBe(true);
    const sentTo = ids.filter((sid) => log.rows.some((r) => r.studentId === sid && r.kind === 'Sent by hand' && r.result === 'Sent'));
    expect(sentTo.length).toBe(res.sent);
  });

  it('skips a child with no parent mobile and a child with nothing overdue', async () => {
    const cash = await cashier();
    const d = await defaulters(cash);
    const one = d.rows[0]!;
    const st = getDb().students.find((s) => s.id === one.studentId)!;
    getDb().guardians.filter((g) => g.familyId === st.familyId).forEach((g) => (g.mobile = ''));
    const res = ok<RemindResultDto>(await call('POST', `${F}/defaulters/remind`, cash, { studentIds: [one.studentId, 'stu_missing_no_overdue'] }));
    expect(res.sent).toBe(0);
    expect(res.skipped).toBe(1);
    const log = ok<ReminderLogDto>(await call('GET', `${F}/reminders`, cash, undefined, { result: 'Skipped' }));
    expect(log.rows.some((r) => r.reason === 'No mobile number.' && r.studentId === one.studentId)).toBe(true);
  });

  it('is for the Cashier and the Accountant only', async () => {
    const d = await defaulters(await accountant());
    const body = { studentIds: [d.rows[0]!.studentId] };
    expect(code(await call('POST', `${F}/defaulters/remind`, await principal(), body))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${F}/defaulters/remind`, await owner(), body))).not.toBe('OK');
    expect(code(await call('POST', `${F}/defaulters/remind`, await accountant(), body))).toBe('OK');
  });
});

describe('demand notices', () => {
  it('lists the overdue lines with a total and logs the printing', async () => {
    const acc = await accountant();
    const d = await defaulters(acc);
    const ids = d.rows.slice(0, 3).map((r) => r.studentId);
    const set = ok<NoticesDto>(await call('GET', `${F}/defaulters/notices`, acc, undefined, { ids: ids.join(',') }));
    expect(set.notices.length).toBe(3);
    for (const n of set.notices) {
      expect(n.lines.length).toBeGreaterThan(0);
      expect(n.lines.reduce((s, l) => s + l.amount, 0)).toBe(n.total);
    }
    expect(set.payBy > dayOf(Date.now())).toBe(true);
    const before = getDb().reminderLog.length;
    ok(await call('POST', `${F}/defaulters/notices/log`, acc, { studentIds: ids, payBy: set.payBy }));
    expect(getDb().reminderLog.length).toBe(before + 3);
    expect(getDb().reminderLog.filter((l) => l.kind === 'Demand notice' && l.channel === 'Printed').length).toBeGreaterThanOrEqual(3);
  });

  it('refuses a pay by date in the past, more than 50 children, and a role that cannot print', async () => {
    const acc = await accountant();
    const d = await defaulters(acc);
    const sid = d.rows[0]!.studentId;
    const past = await call('GET', `${F}/defaulters/notices`, acc, undefined, { ids: sid, payBy: '2000-01-01' });
    expect(message(past)).toBe('Pick today or a later date.');
    const many = await call('GET', `${F}/defaulters/notices`, acc, undefined, { ids: Array.from({ length: 51 }, (_, i) => `s${i}`).join(',') });
    expect(code(many)).toBe('TOO_MANY');
    expect(code(await call('GET', `${F}/defaulters/notices`, await principal(), undefined, { ids: sid }))).toBe('NOT_ALLOWED');
  });

  it('drops a child with nothing overdue', async () => {
    const acc = await accountant();
    const sid = getDb().students.find((s) => s.schoolId === 'sch_bop' && !getDb().feeItems.some((i) => i.studentId === s.id))!.id;
    const set = ok<NoticesDto>(await call('GET', `${F}/defaulters/notices`, acc, undefined, { ids: sid }));
    expect(set.notices).toEqual([]);
    expect(set.dropped.length).toBe(1);
  });
});

describe('late fine rule', () => {
  it('starts off, and only the Principal turns it on', async () => {
    const acc = await accountant();
    const r = ok<FineRuleDto>(await call('GET', `${F}/fine-rule`, acc));
    expect(r.enabled).toBe(false);
    expect(r.amount).toBe(10_000);
    expect(r.graceDays).toBe(10);
    expect(r.cap).toBe(100_000);
    expect(r.can).toEqual({ edit: true, toggle: false });
    expect(code(await call('PUT', `${F}/fine-rule`, acc, ruleBody()))).toBe('NOT_ALLOWED');
    const own = ok<FineRuleDto>(await call('PUT', `${F}/fine-rule`, acc, ruleBody({ enabled: false, amount: 20_000 })));
    expect(own.amount).toBe(20_000);
    const p = ok<FineRuleDto>(await call('PUT', `${F}/fine-rule`, await principal(), ruleBody()));
    expect(p.enabled).toBe(true);
    expect(getDb().events.some((e) => e.type === 'fine_rule_changed')).toBe(true);
  });

  it('checks the fields and is read only for others', async () => {
    const p = await principal();
    const bad = await call('PUT', `${F}/fine-rule`, p, ruleBody({ amount: 5_000_000 }));
    expect(code(bad)).toBe('VALIDATION_ERROR');
    expect(message(await call('PUT', `${F}/fine-rule`, p, ruleBody({ graceDays: 70 })))).toBe('Grace days must be from 0 to 60.');
    expect(message(await call('PUT', `${F}/fine-rule`, p, ruleBody({ amount: 50_000, cap: 20_000 })))).toBe('The highest fine cannot be below the amount.');
    expect(code(await call('PUT', `${F}/fine-rule`, await cashier(), ruleBody()))).toBe('NOT_ALLOWED');
    const read = ok<FineRuleDto>(await call('GET', `${F}/fine-rule`, await owner()));
    expect(read.can).toEqual({ edit: false, toggle: false });
  });

  it('charges no fine while off, then one fine per child and instalment that grows and never shrinks', async () => {
    const acc = await accountant();
    expect((await defaulters(acc)).totals.fines).toBe(0);
    ok(await call('PUT', `${F}/fine-rule`, await principal(), ruleBody()));
    const on = await defaulters(acc);
    expect(on.totals.fines).toBeGreaterThan(0);
    const fines = getDb().feeItems.filter((i) => i.source === 'fine');
    expect(fines.length).toBeGreaterThan(0);
    expect(new Set(fines.map((f) => `${f.studentId}|${f.instalment}`)).size).toBe(fines.length);
    expect(fines.every((f) => f.amount > 0 && f.amount <= 100_000)).toBe(true);
    const finedOn = fines.find((f) => getDb().feeItems.some((i) => i.id !== f.id && i.studentId === f.studentId && i.instalment === f.instalment && i.source === 'structure'))!;
    expect(finedOn).toBeTruthy();
    // no fine on a fine, none on services or other charges
    expect(getDb().feeItems.filter((i) => i.source === 'fine').every((f) => getDb().feeHeads.find((h) => h.id === f.headId)?.code === 'LFN')).toBe(true);
    const again = await defaulters(acc);
    expect(again.totals.fines).toBe(on.totals.fines);
    expect(getDb().feeItems.filter((i) => i.source === 'fine').length).toBe(fines.length);
    // ledger shows the fine
    const ledger = ok<{ rows: { kind: string }[] }>(await call('GET', `/schools/sch_bop/students/${finedOn.studentId}/ledger`, acc));
    expect(ledger.rows.some((r) => r.kind === 'Fine')).toBe(true);
  });

  it('puts a late fine on the fee plan and in the totals', async () => {
    const acc = await accountant();
    ok(await call('PUT', `${F}/fine-rule`, await principal(), ruleBody()));
    const d = await defaulters(acc);
    const sid = d.rows.find((r) => r.fine > 0)!.studentId;
    const plan = ok<StudentFeePlanDto>(await call('GET', `/schools/sch_bop/students/${sid}/fee-plan`, acc));
    expect(plan.fines.length).toBeGreaterThan(0);
    expect(plan.can.waive).toBe(true);
    const sum = plan.fines.reduce((s, f) => s + f.balance, 0);
    expect(sum).toBe(d.rows.find((r) => r.studentId === sid)!.fine);
  });
});

describe('waiving a late fine', () => {
  async function fined(): Promise<{ acc: string; fid: string; sid: string; balance: number }> {
    const acc = await accountant();
    ok(await call('PUT', `${F}/fine-rule`, await principal(), ruleBody()));
    await defaulters(acc);
    const fine = getDb().feeItems.find((i) => i.source === 'fine' && i.amount - i.paid > 0)!;
    return { acc, fid: fine.id, sid: fine.studentId, balance: fine.amount - fine.concession - fine.paid };
  }

  it('goes to the Principal, lowers the fine on approval and writes a Waiver entry', async () => {
    const { acc, fid, sid, balance } = await fined();
    const waive = Math.min(balance, 5_000);
    const sent = ok<RequestSentDto>(await call('POST', `${F}/fines/${fid}/waive`, acc, { amount: waive, reason: 'The parent was in hospital that week.' }));
    expect(sent.no).toMatch(/^REQ-/);
    expect(code(await call('POST', `${F}/fines/${fid}/waive`, acc, { amount: waive, reason: 'The parent was in hospital that week.' }))).toBe('REQUEST_OPEN');
    const plan = ok<StudentFeePlanDto>(await call('GET', `/schools/sch_bop/students/${sid}/fee-plan`, acc));
    expect(plan.pending.some((p) => p.kind === 'waiver' && p.requestNo === sent.no)).toBe(true);
    const pr = await principal();
    const detail = ok<RequestDetailDto>(await call('GET', `/approvals/${sent.requestId}`, pr));
    expect(detail.can.decide).toBe(true);
    ok(await call('POST', `/approvals/${sent.requestId}/approve`, pr, {}));
    const item = getDb().feeItems.find((i) => i.id === fid)!;
    expect(item.concession).toBe(waive);
    const ledger = ok<{ rows: { kind: string; amount: number }[] }>(await call('GET', `/schools/sch_bop/students/${sid}/ledger`, acc));
    expect(ledger.rows.some((r) => r.kind === 'Waiver' && r.amount === -waive)).toBe(true);
  });

  it('is for the Accountant, needs a reason and an amount within the fine, and refuses a paid fine', async () => {
    const { acc, fid, balance } = await fined();
    expect(code(await call('POST', `${F}/fines/${fid}/waive`, await principal(), { amount: 5_000, reason: 'A reason that is long enough.' }))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${F}/fines/${fid}/waive`, acc, { amount: 5_000, reason: 'short' }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', `${F}/fines/${fid}/waive`, acc, { amount: balance + 100, reason: 'A reason that is long enough.' }))).toBe('VALIDATION_ERROR');
    getDb().feeItems.find((i) => i.id === fid)!.paid = balance;
    expect(code(await call('POST', `${F}/fines/${fid}/waive`, acc, { amount: 100, reason: 'A reason that is long enough.' }))).toBe('FINE_PAID');
  });
});

describe('reminder schedule', () => {
  it('has six steps and three channels on, and keeps one channel on', async () => {
    const acc = await accountant();
    const s = ok<ReminderScheduleDto>(await call('GET', `${F}/reminder-schedule`, acc));
    expect(s.steps.map((t) => t.days)).toEqual([-3, 0, 3, 7, 15, 30]);
    expect(s.steps.every((t) => t.enabled)).toBe(true);
    expect(s.channels.map((c) => c.channel)).toEqual(['App', 'WhatsApp', 'SMS']);
    const body = { steps: s.steps.map((t) => ({ days: t.days, enabled: t.days !== 30 })), channels: s.channels.map((c) => ({ channel: c.channel, enabled: false })) };
    expect(message(await call('PUT', `${F}/reminder-schedule`, acc, body))).toBe('Keep at least one channel on.');
    const saved = ok<ReminderScheduleDto>(await call('PUT', `${F}/reminder-schedule`, acc, { ...body, channels: s.channels.map((c) => ({ channel: c.channel, enabled: c.channel !== 'App' })) }));
    expect(saved.steps.find((t) => t.days === 30)!.enabled).toBe(false);
    expect(code(await call('PUT', `${F}/reminder-schedule`, await cashier(), body))).toBe('NOT_ALLOWED');
  });

  it('runs once a day for each child and due date', async () => {
    const cash = await cashier();
    const first = ok<{ sent: number; skipped: number }>(await call('POST', `${F}/reminders/run`, cash));
    expect(first.sent).toBeGreaterThan(0);
    const again = ok<{ sent: number; skipped: number }>(await call('POST', `${F}/reminders/run`, cash));
    expect(again.sent).toBe(0);
    const s = ok<ReminderScheduleDto>(await call('GET', `${F}/reminder-schedule`, cash));
    expect(s.lastRun?.by).toBe('Hiral Modi');
    const log = ok<ReminderLogDto>(await call('GET', `${F}/reminders`, cash, undefined, { kind: 'Scheduled' }));
    expect(log.total).toBeGreaterThanOrEqual(first.sent);
    expect(code(await call('POST', `${F}/reminders/run`, await principal()))).toBe('NOT_ALLOWED');
  });

  it('sends nothing for a step that is switched off', async () => {
    const acc = await accountant();
    const s = ok<ReminderScheduleDto>(await call('GET', `${F}/reminder-schedule`, acc));
    ok(await call('PUT', `${F}/reminder-schedule`, acc, { steps: s.steps.map((t) => ({ days: t.days, enabled: false })), channels: s.channels.map((c) => ({ channel: c.channel, enabled: true })) }));
    expect(ok<{ sent: number }>(await call('POST', `${F}/reminders/run`, acc)).sent).toBe(0);
  });
});

describe('reminders log', () => {
  it('shows the seeded entries with filters and totals', async () => {
    const acc = await accountant();
    const log = ok<ReminderLogDto>(await call('GET', `${F}/reminders`, acc));
    expect(log.rows.length).toBeGreaterThan(0);
    expect(log.totals.notices).toBeGreaterThan(0);
    expect(log.rows.map((r) => r.at)).toEqual([...log.rows.map((r) => r.at)].sort((a, b) => b - a));
    const notices = ok<ReminderLogDto>(await call('GET', `${F}/reminders`, acc, undefined, { kind: 'Demand notice' }));
    expect(notices.rows.every((r) => r.kind === 'Demand notice' && r.channel === 'Printed')).toBe(true);
    const skipped = ok<ReminderLogDto>(await call('GET', `${F}/reminders`, acc, undefined, { result: 'Skipped' }));
    expect(skipped.rows.every((r) => r.result === 'Skipped' && r.reason)).toBe(true);
    const one = log.rows[0]!;
    const byName = ok<ReminderLogDto>(await call('GET', `${F}/reminders`, acc, undefined, { q: one.studentName }));
    expect(byName.rows.every((r) => r.studentName === one.studentName)).toBe(true);
  });

  it('checks the range', async () => {
    const acc = await accountant();
    expect(ok<ReminderLogDto>(await call('GET', `${F}/reminders`, acc, undefined, { from: '2026-10-10', to: '2026-10-01' })).problem).toBe('Pick a start date that is not after the end date.');
    expect(ok<ReminderLogDto>(await call('GET', `${F}/reminders`, acc, undefined, { from: '2024-01-01', to: '2026-10-01' })).problem).toBe('Choose a range of up to 366 days.');
  });

  it('writes an event when an export is logged', async () => {
    const acc = await accountant();
    ok(await call('POST', `${F}/exports`, acc, { what: 'reminders', count: 4 }));
    expect(getDb().events.filter((e) => e.type === 'reminders_exported').length).toBe(1);
  });
});
