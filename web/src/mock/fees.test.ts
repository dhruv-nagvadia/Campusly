import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { ApprovalsDto, MatrixDto, RequestDetailDto } from '@/api/dto/approvals';
import type { ConcessionSentDto, FeeHeadDto, FeeHeadsDto, FeeHomeDto, StudentFeePlanDto } from '@/api/dto/fees';
import type { ApplicationDto } from '@/api/dto/admissions';
import type { StudentDto } from '@/api/dto/students';
import { FUND_SOURCES } from '@/domain/fees';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';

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

const owner = () => signIn('9825020001', (w) => w.kind === 'trust'); // Harish Patel, Owner
const principal = () => signIn('9825030001', (w) => w.roleKey === 'principal'); // Kiran Desai
const accountant = () => signIn('9825040004', (w) => w.roleKey === 'accountant'); // Rakesh Shah
const cashier = () => signIn('9825040005', (w) => w.roleKey === 'cashier'); // Hiral Modi

const BOP = '/schools/sch_bop';

beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0, 0);
});

/** Approve as the caller; asks for the code first when the request needs one. */
async function approveAs(token: string, rid: string): Promise<Res> {
  const detail = ok<RequestDetailDto>(await call('GET', `/approvals/${rid}`, token));
  if (!detail.can.decide) return call('POST', `/approvals/${rid}/approve`, token, {});
  if (!detail.can.needsOtp) return call('POST', `/approvals/${rid}/approve`, token, {});
  const ch = ok<OtpChallengeDto>(await call('POST', `/approvals/${rid}/otp`, token));
  return call('POST', `/approvals/${rid}/approve`, token, { challengeId: ch.challengeId, otp: lastOtp() });
}

const inbox = async (token: string, tab: string) => ok<ApprovalsDto>(await call('GET', '/approvals', token, undefined, { tab }));

describe('fee heads', () => {
  it('lets the Accountant add a head and refuses duplicates and the Cashier', async () => {
    const acc = await accountant();
    const account = getDb().feeAccounts.find((a) => a.main)!;
    const body = { name: 'Sports fee', type: 'Compulsory', billing: 'Per instalment', accountId: account.id, refundable: false };
    const head = ok<FeeHeadDto>(await call('POST', '/fees/heads', acc, body));
    expect(head.name).toBe('Sports fee');
    expect(ok<FeeHeadsDto>(await call('GET', '/fees/heads', acc)).heads.some((h) => h.id === head.id)).toBe(true);
    const dup = await call('POST', '/fees/heads', acc, body);
    expect(code(dup)).toBe('DUPLICATE_NAME');
    expect(fields(dup).name).toBeTruthy();
    expect(code(await call('POST', '/fees/heads', await cashier(), { ...body, name: 'Library fee' }))).toBe('NOT_ALLOWED');
  });

  it('checks the form on the server', async () => {
    const res = await call('POST', '/fees/heads', await accountant(), { name: '', type: 'Compulsory', billing: 'Per instalment', accountId: '', refundable: false });
    expect(fields(res).name).toBeTruthy();
    expect(fields(res).accountId).toBeTruthy();
  });
});

describe('fee structure approval', () => {
  it('goes to the Principal for review, then to a Trustee, and is applied once', async () => {
    const draft = getDb().feeStructures.find((s) => s.schoolId === 'sch_bop' && s.status === 'Draft')!;
    const acc = await accountant();
    const sent = ok<{ requestNo: string }>(await call('POST', `${BOP}/fees/structures/${draft.id}/submit`, acc));
    expect(sent.requestNo).toMatch(/^REQ-\d+$/);
    expect(getDb().feeStructures.find((s) => s.id === draft.id)!.status).toBe('Principal review');

    // the maker never approves their own request
    const prin = await principal();
    const row = (await inbox(prin, 'for-you')).items.find((r) => r.no === sent.requestNo)!;
    expect(row.can.decide).toBe(true);
    expect(ok<RequestDetailDto>(await call('GET', `/approvals/${row.id}`, acc)).can.decide).toBe(false);
    expect(code(await call('POST', `/approvals/${row.id}/approve`, acc, {}))).toBe('MAKER_CHECKER');

    ok(await approveAs(prin, row.id));
    expect(getDb().feeStructures.find((s) => s.id === draft.id)!.status).toBe('Trustee approval');

    const own = await owner();
    // the review closes its own request and raises the Trustee's
    expect(getDb().approvalRequests.find((r) => r.id === row.id)!.status).toBe('Approved');
    const second = getDb().approvalRequests.find((r) => r.recordId === draft.id && r.id !== row.id && r.status === 'Pending')!;
    expect(second.approverRole).toBe('trustee');
    expect((await inbox(own, 'for-you')).items.some((r) => r.id === second.id)).toBe(true);
    expect(code(await call('POST', `/approvals/${second.id}/approve`, prin, {}))).not.toBe('OK');
    ok(await approveAs(own, second.id));
    expect(getDb().feeStructures.find((s) => s.id === draft.id)!.status).toBe('Approved');

    // a second decision is refused
    expect(code(await call('POST', `/approvals/${second.id}/approve`, own, {}))).not.toBe('OK');
  });

  it('returns a structure to the maker when the Principal rejects it', async () => {
    const draft = getDb().feeStructures.find((s) => s.schoolId === 'sch_bop' && s.status === 'Draft')!;
    const acc = await accountant();
    const sent = ok<{ requestNo: string }>(await call('POST', `${BOP}/fees/structures/${draft.id}/submit`, acc));
    const prin = await principal();
    const row = (await inbox(prin, 'for-you')).items.find((r) => r.no === sent.requestNo)!;
    expect(code(await call('POST', `/approvals/${row.id}/reject`, prin, { note: 'ok' }))).not.toBe('OK');
    ok(await call('POST', `/approvals/${row.id}/reject`, prin, { note: 'Tuition looks too high for Pre-primary' }));
    expect(getDb().feeStructures.find((s) => s.id === draft.id)!.status).toBe('Returned');
  });
});

describe('concessions', () => {
  function pickStudent() {
    const db = getDb();
    const year = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
    const taken = new Set(db.concessions.map((c) => c.studentId));
    const en = db.enrolments.find((e) => e.schoolId === 'sch_bop' && e.yearId === year.id && e.status === 'active' && !taken.has(e.studentId) && !db.students.find((s) => s.id === e.studentId)!.rte)!;
    return { studentId: en.studentId, year };
  }

  it('waits for approval, then lowers the dues of the child', async () => {
    const { studentId, year } = pickStudent();
    const acc = await accountant();
    const tuition = getDb().feeHeads.find((h) => h.name === 'Tuition fee')!;
    const before = ok<StudentFeePlanDto>(await call('GET', `${BOP}/students/${studentId}/fee-plan`, acc, undefined, { yearId: year.id }));
    const body = { studentId, type: 'Merit', mode: 'percent', percent: 10, headIds: [tuition.id], source: FUND_SOURCES[0], reason: 'Topped the class in the unit tests', docs: [] };
    const sent = ok<ConcessionSentDto>(await call('POST', `${BOP}/fees/concessions`, acc, body));
    expect(sent.requestNo).toMatch(/^REQ-\d+$/);

    const pending = ok<StudentFeePlanDto>(await call('GET', `${BOP}/students/${studentId}/fee-plan`, acc, undefined, { yearId: year.id }));
    expect(pending.totals.concession).toBe(before.totals.concession);
    expect(pending.chips.map((c) => c.requestNo)).toContain(sent.requestNo);

    // the same concession cannot be raised twice
    expect(code(await call('POST', `${BOP}/fees/concessions`, acc, body))).toBe('ALREADY_HAS');

    const prin = await principal();
    const row = (await inbox(prin, 'for-you')).items.find((r) => r.no === sent.requestNo)!;
    ok(await approveAs(sent.role === 'principal' ? prin : await owner(), row.id));
    const after = ok<StudentFeePlanDto>(await call('GET', `${BOP}/students/${studentId}/fee-plan`, acc, undefined, { yearId: year.id }));
    expect(after.totals.concession).toBeGreaterThan(before.totals.concession);
    expect(after.totals.balance).toBe(before.totals.balance - (after.totals.concession - before.totals.concession));
    expect(after.chips).toHaveLength(0);
  });

  it('checks the form on the server', async () => {
    const { studentId } = pickStudent();
    const res = await call('POST', `${BOP}/fees/concessions`, await accountant(), { studentId, type: 'Merit', mode: 'percent', percent: 0, headIds: [], source: FUND_SOURCES[0], reason: 'short', docs: [] });
    expect(code(res)).toBe('VALIDATION_ERROR');
    expect(fields(res).percent).toBeTruthy();
    expect(fields(res).headIds).toBeTruthy();
    expect(fields(res).reason).toBeTruthy();
  });

  it('keeps the Cashier out of concessions', async () => {
    const { studentId } = pickStudent();
    expect(code(await call('POST', `${BOP}/fees/concessions`, await cashier(), { studentId }))).toBe('NOT_ALLOWED');
  });
});

describe('who sees what', () => {
  it('opens a child to the Accountant read only, with the Fees tab', async () => {
    const db = getDb();
    const year = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
    const en = db.enrolments.find((e) => e.schoolId === 'sch_bop' && e.yearId === year.id && e.status === 'active')!;
    const acc = await accountant();
    const st = ok<StudentDto>(await call('GET', `${BOP}/students/${en.studentId}`, acc));
    expect(st.can.viewFees).toBe(true);
    expect(st.can.edit).toBe(false);
  });

  it('shows each role its own Home tiles', async () => {
    const acc = ok<FeeHomeDto>(await call('GET', '/fees/home', await accountant(), undefined, { schoolId: 'sch_bop' }));
    expect(acc.myRequests).toBeTruthy();
    expect(acc.structures).toBeTruthy();
    const prin = ok<FeeHomeDto>(await call('GET', '/fees/home', await principal(), undefined, { schoolId: 'sch_bop' }));
    expect(prin.myRequests).toBeFalsy();
    expect(prin.structures).toBeTruthy();
  });

  it('lets only an Owner change the approval rules', async () => {
    const own = await owner();
    const m = ok<MatrixDto>(await call('GET', '/approvals/matrix', own));
    expect(m.can.edit).toBe(true);
    const rows = m.rows.map((r) => ({ action: r.action, bands: r.bands, otpAbove: r.otpAbove }));
    expect(code(await call('PUT', '/approvals/matrix', await principal(), { rows }))).toBe('OWNER_ONLY');
    const first = rows[0]!;
    const next = rows.map((r) => (r === first ? { ...r, otpAbove: 999_900 } : r));
    ok(await call('PUT', '/approvals/matrix', own, { rows: next }));
    expect(ok<MatrixDto>(await call('GET', '/approvals/matrix', own)).rows[0]!.otpAbove).toBe(999_900);
  });
});

describe('admission offers (Flow 10 and the fee structure)', () => {
  it('takes the offer amount from the Admission fee of the approved structure', async () => {
    const db = getDb();
    const app = db.applications.find((a) => a.stage === 'awaiting_principal' && a.quota !== 'rte' && a.quota !== 'management' && !a.ageRelaxation)!;
    const cls = db.classes.find((c) => c.schoolId === app.schoolId && c.yearId === app.yearId && c.key === app.classKey)!;
    const structure = db.feeStructures.find((s) => s.yearId === app.yearId && s.classIds.includes(cls.id))!;
    structure.status = 'Approved';
    const head = db.feeHeads.find((h) => h.name === 'Admission fee')!;
    const fee = structure.amounts.find((a) => a.headId === head.id && a.category === 'base')!.amount / 100;

    const prin = await principal();
    const before = ok<ApplicationDto>(await call('GET', `${BOP}/admissions/applications/${app.id}`, prin));
    expect(before.decision.admissionFee).toEqual({ amount: fee, structureName: structure.name });
    expect(before.decision.defaults.amount).toBe(fee);

    // a typed amount is ignored: the structure decides
    ok(await call('POST', `${BOP}/admissions/applications/${app.id}/decision`, prin, { kind: 'approve', offer: { days: 7, amount: 1, language: 'English' } }));
    expect(getDb().applications.find((a) => a.id === app.id)!.offer?.amount).toBe(fee);
  });
});
