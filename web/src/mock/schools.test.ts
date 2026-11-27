import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type {
  ArchiveCheckDto,
  CreateSchoolRequest,
  GoLiveDto,
  LeadershipDto,
  NewSchoolDefaultsDto,
  SchoolDto,
  SchoolListDto,
  StaffOptionDto,
} from '@/api/dto/school';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string> } } };

const call = (method: string, url: string, token: string, body?: unknown, params?: Record<string, string>): Promise<Res> =>
  handleMockRequest({ method, url, body, token, params });
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
const message = (res: Res) => ('error' in res ? res.error.data.message : '');
const fields = (res: Res) => ('error' in res ? (res.error.data.fields ?? {}) : {});
const lastSms = () => getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '';
const lastOtp = () => /^(\d{6})/.exec(lastSms())?.[1] ?? '';

/** Sign in by OTP and open the workspace that matches. */
async function signIn(mobile: string, pick: (w: WorkspaceDto) => boolean): Promise<string> {
  const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } }));
  const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
  const ws = auth.session.workspaces.find(pick);
  if (!ws) throw new Error('no matching workspace');
  if (auth.session.activeWorkspaceId !== ws.id) ok(await call('POST', '/auth/session/workspace', auth.token, { workspaceId: ws.id }));
  return auth.token;
}

const trust = (mobile: string) => signIn(mobile, (w) => w.kind === 'trust');
const owner = () => trust('9825020001'); // Harish Patel
const fullAccess = () => trust('9825020002'); // Priya Nair
const approver = () => trust('9825020003'); // Anil Kumar
const viewOnly = () => trust('9825020004'); // Meena Shah, Demo School Bopal only
const principalBop = () => signIn('9825030001', (w) => w.roleKey === 'principal'); // Kiran Desai
const viceBop = () => signIn('9825030002', (w) => w.roleKey === 'vice_principal'); // Sunita Mehta

const NEW_SCHOOL: CreateSchoolRequest = {
  name: 'Demo Pre-school Thaltej',
  code: 'dpt',
  city: 'Ahmedabad',
  address: '',
  district: '',
  state: 'Gujarat',
  pin: '',
  phone: '',
  email: '',
  logoName: '',
  ranges: [{ from: 'nursery', to: 'sr_kg', board: 'NONE', medium: 'English' }],
  management: 'private_unaided',
  campus: 'day',
  intake: 'coed',
  udise: '',
  affiliationNo: '',
  schoolCode: '',
  recognitionNo: '',
  recognitionDate: '',
  yearStartMonth: 6,
  billing: { planKey: 'up_to_500', students: 300, addOns: [], startTrial: false },
};

const today = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
const inDays = (n: number) => new Date(Date.now() + 5.5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);

const PERSON = (staffId: string) => ({ mode: 'existing', staffId, name: '', mobile: '' });
const NEW_PERSON = (name: string, mobile: string) => ({ mode: 'new', staffId: '', name, mobile });

beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0);
});

describe('schools list', () => {
  it('shows the Trust its three schools with where each stands on payment', async () => {
    const list = ok<SchoolListDto>(await call('GET', '/schools', await owner()));
    expect(list.items.map((s) => s.code)).toEqual(['BOP', 'SAT', 'DST']);
    expect(list.items.map((s) => s.billing)).toEqual(['active', 'expiring', 'paid_waiting']);
    expect(list.needPayment).toBe(1); // Satellite: renewal opens 30 days before the end
    expect(list.canCreate).toBe(true);
    expect(list.items.find((s) => s.code === 'DST')?.udiseMissing).toBe(true);
    expect(list.items.find((s) => s.code === 'BOP')?.boards).toBe('CBSE · English');
  });

  it('limits a trustee to the schools in their branch access and disables New school for read-only levels', async () => {
    const view = ok<SchoolListDto>(await call('GET', '/schools', await viewOnly()));
    expect(view.items.map((s) => s.code)).toEqual(['BOP']);
    expect(view.canCreate).toBe(false);
    expect(view.createBlockedReason).toBe('READ_ONLY');
    expect(ok<SchoolListDto>(await call('GET', '/schools', await approver())).canCreate).toBe(false);
  });

  it('shows a Principal only the own school', async () => {
    const list = ok<SchoolListDto>(await call('GET', '/schools', await principalBop()));
    expect(list.items.map((s) => s.code)).toEqual(['BOP']);
    expect(list.canCreate).toBe(false);
  });

  it('refuses a school workspace that is not at the school', async () => {
    const t = await owner();
    expect(code(await call('GET', '/schools/sch_svs', t))).toBe('NOT_FOUND');
    expect(code(await call('GET', '/schools/sch_bop', await signIn('9825080002', (w) => w.school?.code === 'SAT')))).toBe('NOT_FOUND');
  });
});

describe('create a school', () => {
  it('creates it in Setting up with the board pack loaded and the code in capitals', async () => {
    const t = await owner();
    const s = ok<SchoolDto>(await call('POST', '/schools', t, NEW_SCHOOL));
    expect(s).toMatchObject({ code: 'DPT', status: 'setting_up', academicYear: null });
    expect(s.settings).toMatchObject({ admissionFormat: 'DPT/{YYYY}/0001', receiptPrefix: 'SCH-DPT', employeePrefix: 'DPT', yearStartMonth: 6 });
    expect(s.loaded.departments).toBe(14);
    expect(s.readiness).toEqual({ done: 0, total: 10 });
    expect(s.principal).toBeNull();
    // Payment is a separate step: the school waits for an Owner to pay.
    expect(s.billing).toMatchObject({ state: 'awaiting_payment', planKey: 'up_to_500', students: 300, paidAt: null, startsOn: null });
    expect(getDb().events.some((e) => e.type === 'school_created')).toBe(true);
  });

  it('refuses a code another school uses in any letter case', async () => {
    const res = await call('POST', '/schools', await owner(), { ...NEW_SCHOOL, code: 'bop' });
    expect(code(res)).toBe('CODE_TAKEN');
    expect(fields(res).code).toBe('Another school uses this code');
    expect(fields(await call('POST', '/schools', await owner(), { ...NEW_SCHOOL, code: 'D' })).code).toBe('Use 2-4 letters');
  });

  it('reports the same check through code-available', async () => {
    const t = await owner();
    expect(ok<{ available: boolean }>(await call('GET', '/schools/code-available', t, undefined, { code: 'sat' })).available).toBe(false);
    expect(ok<{ available: boolean }>(await call('GET', '/schools/code-available', t, undefined, { code: 'sat', exceptId: 'sch_sat' })).available).toBe(true);
    expect(ok<{ available: boolean }>(await call('GET', '/schools/code-available', t, undefined, { code: 'DPT' })).available).toBe(true);
  });

  it('checks the class ranges', async () => {
    const t = await owner();
    expect(fields(await call('POST', '/schools', t, { ...NEW_SCHOOL, ranges: [] })).ranges).toBe('Add at least one class range');
    const overlap = [
      { from: '6', to: '8', board: 'CBSE', medium: 'English' },
      { from: '7', to: '10', board: 'CBSE', medium: 'English' },
    ];
    expect(fields(await call('POST', '/schools', t, { ...NEW_SCHOOL, ranges: overlap })).ranges).toBe('Classes 7 to 8 are in two CBSE English rows.');
    expect(fields(await call('POST', '/schools', t, { ...NEW_SCHOOL, ranges: [{ from: '9', to: '3', board: 'GSEB', medium: 'Gujarati' }] })).ranges).toBe("'From' must not be after 'To'");
  });

  it('allows CBSE and GSEB over the same classes on one campus', async () => {
    const both = [
      { from: '1', to: '10', board: 'CBSE', medium: 'English' },
      { from: '1', to: '10', board: 'GSEB', medium: 'Gujarati' },
    ];
    expect(code(await call('POST', '/schools', await owner(), { ...NEW_SCHOOL, ranges: both, yearStartMonth: 4 }))).toBe('OK');
  });

  it('has no limit on the number of schools: each one is paid for itself', async () => {
    const t = await owner();
    for (const [i, code] of ['ZZA', 'ZZB', 'ZZC', 'ZZD'].entries()) {
      ok(await call('POST', '/schools', t, { ...NEW_SCHOOL, code, name: `Demo School Extra ${i}` }));
    }
    const list = ok<SchoolListDto>(await call('GET', '/schools', t));
    expect(list.items).toHaveLength(7);
    expect(list.canCreate).toBe(true);
    expect(code(await call('GET', '/schools/defaults', t))).toBe('OK');
  });

  it('offers the Trust state and what the plan step needs as defaults', async () => {
    const d = ok<NewSchoolDefaultsDto>(await call('GET', '/schools/defaults', await owner()));
    expect(d).toEqual({ trustName: 'Demo Education Trust', state: 'Gujarat', trialAvailable: false, trialDays: 14, canPay: true });
    expect(ok<NewSchoolDefaultsDto>(await call('GET', '/schools/defaults', await fullAccess())).canPay).toBe(false);
  });

  it('checks the plan against the students', async () => {
    const t = await owner();
    const create = (billing: object) => call('POST', '/schools', t, { ...NEW_SCHOOL, billing: { addOns: [], startTrial: false, ...billing } });
    expect(fields(await create({ planKey: 'up_to_500', students: 501 })).students).toBe('Up to 500 students covers up to 500 students. Choose a bigger plan.');
    expect(code(await create({ planKey: 'nope', students: 100 }))).toBe('PLAN_UNKNOWN');
    expect(code(await create({ planKey: 'enterprise', students: 800 }))).toBe('ENTERPRISE_NOT_NEEDED');
    expect(code(await create({ planKey: 'up_to_1000', students: 501 }))).toBe('OK');
  });

  it('keeps an Enterprise school waiting for its price', async () => {
    const t = await owner();
    const s = ok<SchoolDto>(await call('POST', '/schools', t, { ...NEW_SCHOOL, billing: { planKey: 'enterprise', students: 2400, addOns: [], startTrial: false } }));
    expect(s.billing).toMatchObject({ state: 'awaiting_quote', pay: null });
  });

  it('lets the Trust use its one free trial on one school only', async () => {
    const org = getDb().orgs.find((o) => o.id === 'org_demo');
    if (org) org.trialAvailable = true;
    const t = await owner();
    const s = ok<SchoolDto>(await call('POST', '/schools', t, { ...NEW_SCHOOL, billing: { ...NEW_SCHOOL.billing, startTrial: true } }));
    expect(s.billing).toMatchObject({ state: 'trial', trial: true, trialEndsOn: null });
    const again = await call('POST', '/schools', t, { ...NEW_SCHOOL, code: 'ZZZ', billing: { ...NEW_SCHOOL.billing, startTrial: true } });
    expect(code(again)).toBe('TRIAL_USED');
  });

  it('keeps read-only trustees and Principals from creating', async () => {
    expect(code(await call('POST', '/schools', await approver(), NEW_SCHOOL))).toBe('READ_ONLY');
    expect(code(await call('POST', '/schools', await principalBop(), NEW_SCHOOL))).toBe('NOT_ALLOWED');
  });

  it('lets a Full access trustee add a school that waits for an Owner to pay', async () => {
    const s = ok<SchoolDto>(await call('POST', '/schools', await fullAccess(), NEW_SCHOOL));
    expect(s.billing.state).toBe('awaiting_payment');
    expect(s.can.pay).toBe(false);
  });

  it('lets a Full access trustee limited to some schools see the school they created', async () => {
    const db = getDb();
    const priya = db.assignments.find((a) => a.id === 'asg_priya_trustee');
    if (priya) priya.branchAccess = ['sch_bop'];
    const t = await fullAccess();
    const s = ok<SchoolDto>(await call('POST', '/schools', t, NEW_SCHOOL));
    expect(ok<SchoolListDto>(await call('GET', '/schools', t)).items.map((x) => x.id)).toContain(s.id);
  });
});

describe('edit a school', () => {
  it('lets the Owner and Full access change everything but a locked code', async () => {
    const t = await owner();
    const bop = ok<SchoolDto>(await call('GET', '/schools/sch_bop', t));
    expect(bop.locks.code).toBe(true);
    expect(bop.can).toMatchObject({ edit: 'full', archive: true, goLive: false });
    const { id, ...rest } = bop;
    void id;
    const input = { ...rest, name: 'Demo School Bopal Campus' };
    expect(ok<SchoolDto>(await call('PATCH', '/schools/sch_bop', t, input)).name).toBe('Demo School Bopal Campus');
    const res = await call('PATCH', '/schools/sch_bop', t, { ...input, code: 'BPL' });
    expect(code(res)).toBe('CODE_LOCKED');
    expect(fields(res).code).toBe('Locked because numbers have been issued.');
  });

  it('lets the code change before any number is issued, and writes an audit entry with old and new values', async () => {
    const t = await owner();
    const dst = ok<SchoolDto>(await call('GET', '/schools/sch_dst', t));
    const res = ok<SchoolDto>(await call('PATCH', '/schools/sch_dst', t, { ...dst, code: 'dth', phone: '07940009999' }));
    expect(res.code).toBe('DTH');
    const event = getDb().events.find((e) => e.type === 'school_edited');
    expect(event?.detail).toContain('code: DST to DTH');
    expect(event?.detail).toContain('phone: 07940009012 to 07940009999');
  });

  it('warns when another school of the Trust has the same UDISE code', async () => {
    const t = await owner();
    const dst = ok<SchoolDto>(await call('GET', '/schools/sch_dst', t));
    const res = ok<SchoolDto>(await call('PATCH', '/schools/sch_dst', t, { ...dst, udise: '24010100101' }));
    expect(res.udiseSharedWith).toBe('Demo School Bopal');
    expect(res.udiseMissing).toBe(false);
    expect(fields(await call('PATCH', '/schools/sch_dst', t, { ...dst, udise: '1234' })).udise).toBe('UDISE code is 11 digits');
  });

  it('limits a Principal to contact details and refuses the rest', async () => {
    const t = await principalBop();
    const bop = ok<SchoolDto>(await call('GET', '/schools/sch_bop', t));
    expect(bop.can).toMatchObject({ edit: 'contact', settings: 'timings', archive: false, managePrincipal: false, manageLeaders: true });
    const contact = { address: '14, Demo Campus Road', district: 'Ahmedabad', state: 'Gujarat', pin: '380058', phone: '07940001234', email: 'office@demo-school-bopal.example' };
    expect(ok<SchoolDto>(await call('PATCH', '/schools/sch_bop', t, contact)).address).toBe('14, Demo Campus Road');
    expect(code(await call('PATCH', '/schools/sch_bop', t, { ...contact, name: 'Other Name' }))).toBe('FIELDS_LOCKED');
    expect(code(await call('PATCH', '/schools/sch_bop', t, { ...contact, udise: '24010100777' }))).toBe('FIELDS_LOCKED');
  });

  it('gives a Vice Principal and a View only trustee no edit rights', async () => {
    const vp = await viceBop();
    expect(ok<SchoolDto>(await call('GET', '/schools/sch_bop', vp)).can).toMatchObject({ edit: 'none', settings: 'none', manageLeaders: false });
    expect(code(await call('PATCH', '/schools/sch_bop', vp, { phone: '07940001234' }))).toBe('NOT_ALLOWED');
    expect(code(await call('PATCH', '/schools/sch_bop', await viewOnly(), { phone: '07940001234' }))).toBe('READ_ONLY');
  });
});

describe('settings', () => {
  it('saves working days, timings and formats for a school without issued numbers', async () => {
    const t = await owner();
    const settings = { workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], startTime: '08:00', endTime: '14:00', yearStartMonth: 6, admissionFormat: 'DST/{YY}/0101', receiptPrefix: 'rcpt-dst', receiptStart: 25, employeePrefix: 'dsth' };
    const res = ok<SchoolDto>(await call('PUT', '/schools/sch_dst/settings', t, settings));
    expect(res.settings).toMatchObject({ receiptPrefix: 'RCPT-DST', employeePrefix: 'DSTH', admissionFormat: 'DST/{YY}/0101', yearStartMonth: 6 });
  });

  it('checks days, times and the running number', async () => {
    const t = await owner();
    const base = { workingDays: ['Mon'], startTime: '08:00', endTime: '14:00', yearStartMonth: 4, admissionFormat: 'DST/{YYYY}/0001', receiptPrefix: 'SCH-DST', receiptStart: 1, employeePrefix: 'DST' };
    expect(fields(await call('PUT', '/schools/sch_dst/settings', t, { ...base, workingDays: [] })).workingDays).toBe('Keep at least one day');
    expect(fields(await call('PUT', '/schools/sch_dst/settings', t, { ...base, endTime: '07:00' })).endTime).toBe('Must be after start time');
    expect(fields(await call('PUT', '/schools/sch_dst/settings', t, { ...base, admissionFormat: 'DST/{YYYY}/' })).admissionFormat).toBe('Format needs a running number');
  });

  it('locks the number series of a school that has issued numbers', async () => {
    const t = await owner();
    const bop = ok<SchoolDto>(await call('GET', '/schools/sch_bop', t));
    const same = bop.settings;
    expect(code(await call('PUT', '/schools/sch_bop/settings', t, { ...same, startTime: '07:45' }))).toBe('OK');
    const res = await call('PUT', '/schools/sch_bop/settings', t, { ...same, receiptPrefix: 'FEE-BOP' });
    expect(code(res)).toBe('NUMBERS_LOCKED');
    expect(fields(res).receiptPrefix).toBe('Numbers have already been issued, so this prefix changes from next year.');
  });

  it('lets a Principal change days and timings only', async () => {
    const t = await principalBop();
    expect(ok<SchoolDto>(await call('PUT', '/schools/sch_bop/settings', t, { workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], startTime: '07:45', endTime: '13:50' })).settings.startTime).toBe('07:45');
    expect(code(await call('PUT', '/schools/sch_bop/settings', t, { workingDays: ['Mon'], startTime: '07:45', endTime: '13:50', yearStartMonth: 6 }))).toBe('FIELDS_LOCKED');
  });
});

describe('go live', () => {
  it('blocks on the UDISE code first, then the Principal, then goes Live', async () => {
    const t = await owner();
    // the setup checklist is read from live records now; this test is about the other Mark Live checks
    const rec = getDb().schools.find((x) => x.id === 'sch_dst');
    if (rec) rec.demoReady = true;
    const check = ok<GoLiveDto>(await call('GET', '/schools/sch_dst/go-live', t));
    expect(check.ready).toBe(false);
    expect(check.blockedReason).toBe('Add the UDISE code to go Live');
    expect(check.items.map((i) => i.ok)).toEqual([false, true, false, true]);
    expect(message(await call('POST', '/schools/sch_dst/go-live', t))).toBe('Add the UDISE code to go Live');

    const dst = ok<SchoolDto>(await call('GET', '/schools/sch_dst', t));
    ok(await call('PATCH', '/schools/sch_dst', t, { ...dst, udise: '24010100555' }));
    expect(message(await call('POST', '/schools/sch_dst/go-live', t))).toBe('Assign a Principal');

    ok(await call('POST', '/schools/sch_dst/principal', t, { ...PERSON('BOP-0012'), effectiveDate: today() }));
    expect(ok<GoLiveDto>(await call('GET', '/schools/sch_dst/go-live', t)).ready).toBe(true);
    expect(ok<SchoolDto>(await call('POST', '/schools/sch_dst/go-live', t)).status).toBe('live');
    expect(code(await call('POST', '/schools/sch_dst/go-live', t))).toBe('NOT_ALLOWED');
  });

  it('stays blocked while the setup checklist is not complete', async () => {
    const t = await owner();
    const s = ok<SchoolDto>(await call('POST', '/schools', t, NEW_SCHOOL));
    const check = ok<GoLiveDto>(await call('GET', `/schools/${s.id}/go-live`, t));
    expect(check.items.find((i) => i.key === 'readiness')).toMatchObject({ ok: false, detail: '0 of 10 setup steps are done' });
    expect(check.items.find((i) => i.key === 'payment')).toMatchObject({ ok: false, detail: 'An Owner must pay for this school from Subscription and billing' });
  });

  it('lets Full access go Live but not an Approver or a Principal', async () => {
    expect(code(await call('POST', '/schools/sch_dst/go-live', await approver()))).toBe('READ_ONLY');
    expect(code(await call('POST', '/schools/sch_dst/go-live', await fullAccess()))).toBe('NOT_READY');
  });
});

describe('archive and restore', () => {
  it('lists what to clear for a school with students and dues', async () => {
    const t = await owner();
    const check = ok<ArchiveCheckDto>(await call('GET', '/schools/sch_sat/archive-check', t));
    expect(check.message).toBe('Clear these first: 312 active students, 14 open fee dues.');
    const res = await call('POST', '/schools/sch_sat/archive', t);
    expect(code(res)).toBe('ARCHIVE_BLOCKED');
    expect(message(res)).toBe(check.message);
  });

  it('archives a closed school, makes it read-only and restores it to its earlier status', async () => {
    const t = await owner();
    const archived = ok<SchoolDto>(await call('POST', '/schools/sch_dst/archive', t));
    expect(archived).toMatchObject({ status: 'archived', archivedFrom: 'setting_up' });
    expect(archived.can).toMatchObject({ edit: 'none', restore: true, archive: false });
    const res = await call('PATCH', '/schools/sch_dst', t, { ...archived, phone: '07940000000' });
    expect(code(res)).toBe('SCHOOL_ARCHIVED');
    expect(message(res)).toBe('This school is archived and read-only.');
    const restored = ok<SchoolDto>(await call('POST', '/schools/sch_dst/restore', t));
    expect(restored.status).toBe('setting_up');
    expect(restored.archivedFrom).toBeUndefined();
  });

  it('is for Owners only', async () => {
    expect(code(await call('POST', '/schools/sch_dst/archive', await fullAccess()))).toBe('OWNER_ONLY');
    expect(code(await call('POST', '/schools/sch_bop/archive', await principalBop()))).toBe('OWNER_ONLY');
    ok(await call('POST', '/schools/sch_dst/archive', await owner()));
    expect(code(await call('POST', '/schools/sch_dst/restore', await fullAccess()))).toBe('OWNER_ONLY');
  });

  it('restores free inside the paid year and keeps the end date', async () => {
    const t = await owner();
    const before = ok<SchoolDto>(await call('GET', '/schools/sch_dst', t)).billing;
    ok(await call('POST', '/schools/sch_dst/archive', t));
    const archived = ok<SchoolDto>(await call('GET', '/schools/sch_dst', t));
    expect(archived.billing).toMatchObject({ state: 'archived', restoreNeedsPayment: false });
    expect(archived.billing.removeOn).toBeTruthy();
    const restored = ok<SchoolDto>(await call('POST', '/schools/sch_dst/restore', t));
    expect(restored.billing.endsOn).toBe(before.endsOn);
  });

  it('asks for a new payment to restore after the paid year ended', async () => {
    const t = await owner();
    const db = getDb();
    const sat = db.schools.find((x) => x.id === 'sch_sat');
    const sub = db.subscriptions.find((x) => x.schoolId === 'sch_sat');
    if (!sat || !sub) throw new Error('seed');
    sat.counts = { ...sat.counts, students: 0, openDues: 0 };
    sub.startsAt = Date.now() - 400 * 86_400_000;
    ok(await call('POST', '/schools/sch_sat/archive', t));
    expect(code(await call('POST', '/schools/sch_sat/restore', t))).toBe('RESTORE_NEEDS_PAYMENT');
    expect(ok<SchoolDto>(await call('GET', '/schools/sch_sat', t)).billing.pay).toEqual({ kind: 'restore', label: 'Pay and restore' });
  });
});

describe('leadership', () => {
  it('shows the Principal, the leaders and the past Principals of Demo School Bopal', async () => {
    const l = ok<LeadershipDto>(await call('GET', '/schools/sch_bop/leadership', await owner()));
    expect(l.principal).toMatchObject({ name: 'Kiran Desai', roleLabel: 'Principal', scope: 'Whole school' });
    expect(l.leaders.map((x) => `${x.name} ${x.roleLabel} ${x.scope}`)).toEqual([
      'Anjali Mehta Coordinator Middle and Secondary 6-10',
      'Sunil Trivedi Section Head Primary 1-5',
      'Sunita Mehta Vice Principal Whole school',
    ]);
    expect(l.past.map((x) => x.name)).toEqual(['Bharat Solanki']);
    expect(l.can).toEqual({ assign: false, replace: true, cancelHandover: false, manageLeaders: true });
  });

  it('shows a school without a Principal and offers Assign', async () => {
    const l = ok<LeadershipDto>(await call('GET', '/schools/sch_dst/leadership', await owner()));
    expect(l.principal).toBeNull();
    expect(l.leaders).toEqual([]);
    expect(l.can.assign).toBe(true);
    expect(l.scopes.map((s) => s.kind)).toEqual(['whole', 'pre_primary', 'primary', 'middle_secondary', 'custom']);
  });

  it('assigns an existing staff member as Principal and gives them the workspace', async () => {
    const t = await owner();
    const l = ok<LeadershipDto>(await call('POST', '/schools/sch_dst/principal', t, { ...PERSON('BOP-0012'), effectiveDate: today() }));
    expect(l.principal?.name).toBe('Rekha Joshi');
    const token = await signIn('9825030003', (w) => w.roleKey === 'principal');
    expect(ok<SchoolDto>(await call('GET', '/schools/sch_dst', token)).principal?.name).toBe('Rekha Joshi');
    expect(code(await call('POST', '/schools/sch_dst/principal', t, { ...PERSON('BOP-0015'), effectiveDate: today() }))).toBe('HAS_PRINCIPAL');
  });

  it('needs the person on the staff first, for the Principal and for a leader', async () => {
    const t = await owner();
    const db = getDb();
    const before = db.people.length;
    expect(code(await call('POST', '/schools/sch_dst/principal', t, { ...NEW_PERSON('Bhavna Soni', '98765 00031'), effectiveDate: today() }))).toBe('ADD_STAFF_FIRST');
    expect(db.people.length).toBe(before);
    // Leader: refused the same way, and no person is created.
    const sat = await owner();
    expect(code(await call('POST', '/schools/sch_sat/leaders', sat, { ...NEW_PERSON('Someone Else', '9825030003'), role: 'coordinator', scope: 'whole' }))).toBe('ADD_STAFF_FIRST');
    expect(db.people.length).toBe(before);
  });

  it('lets one person be Principal of two schools', async () => {
    const t = await owner();
    const l = ok<LeadershipDto>(await call('POST', '/schools/sch_dst/principal', t, { ...PERSON('BOP-0001'), effectiveDate: today() }));
    expect(l.principal?.name).toBe('Kiran Desai');
    const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile: '9825030001' } }));
    const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
    expect(auth.session.workspaces.filter((w) => w.roleKey === 'principal').map((w) => w.school?.code).sort()).toEqual(['BOP', 'DST']);
  });

  it('replaces the Principal today: the old access ends and the history is kept', async () => {
    const t = await owner();
    const l = ok<LeadershipDto>(await call('POST', '/schools/sch_bop/principal/replace', t, { ...PERSON('BOP-0015'), effectiveDate: today() }));
    expect(l.principal?.name).toBe('Mitesh Pandya');
    expect(l.past.map((x) => x.name)).toEqual(['Kiran Desai', 'Bharat Solanki']);
    const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile: '9825030001' } }));
    const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
    expect(auth.session.workspaces.some((w) => w.roleKey === 'principal')).toBe(false);
    expect(auth.session.workspaces.some((w) => w.kind === 'trust')).toBe(true);
  });

  it('ends the sessions of the old Principal in that school when the handover is today', async () => {
    const principal = await principalBop();
    const t = await owner();
    ok(await call('POST', '/schools/sch_bop/principal/replace', t, { ...PERSON('BOP-0015'), effectiveDate: today() }));
    expect(code(await call('GET', '/schools/sch_bop', principal))).toBe('SESSION_ENDED');
  });

  it('plans a later handover, keeps the old access until then, and can cancel it', async () => {
    const t = await owner();
    const date = inDays(5);
    const l = ok<LeadershipDto>(await call('POST', '/schools/sch_bop/principal/replace', t, { ...PERSON('BOP-0015'), effectiveDate: date }));
    expect(l.principal?.name).toBe('Kiran Desai');
    expect(l.principal?.until).toBe(date);
    expect(l.upcoming).toMatchObject({ name: 'Mitesh Pandya', since: date });
    expect(l.can).toMatchObject({ replace: false, cancelHandover: true });
    expect(l.can.replace).toBe(false);
    expect(l.replaceBlockedReason).toContain('already planned');
    expect(code(await call('POST', '/schools/sch_bop/principal/replace', t, { ...PERSON('BOP-0012'), effectiveDate: date }))).toBe('HANDOVER_PLANNED');
    // Old Principal still signs in.
    expect(ok<SchoolDto>(await call('GET', '/schools/sch_bop', await principalBop())).principal?.name).toBe('Kiran Desai');
    const cancelled = ok<LeadershipDto>(await call('DELETE', `/schools/sch_bop/leaders/${l.upcoming?.id}`, t));
    expect(cancelled.upcoming).toBeNull();
    expect(cancelled.principal?.until).toBeUndefined();
    expect(cancelled.can.replace).toBe(true);
  });

  it('refuses a past date, the same person, and a Principal replacing themselves', async () => {
    const t = await owner();
    expect(fields(await call('POST', '/schools/sch_bop/principal/replace', t, { ...PERSON('BOP-0015'), effectiveDate: inDays(-1) })).effectiveDate).toBe('Pick today or a later date');
    expect(fields(await call('POST', '/schools/sch_bop/principal/replace', t, { ...PERSON('BOP-0001'), effectiveDate: today() })).staffId).toBe('This person is already the Principal');
    const own = await principalBop();
    const l = ok<LeadershipDto>(await call('GET', '/schools/sch_bop/leadership', own));
    expect(l.can).toEqual({ assign: false, replace: false, cancelHandover: false, manageLeaders: true });
    expect(l.replaceBlockedReason).toBe('You cannot replace yourself. Ask a trustee.');
    expect(code(await call('POST', '/schools/sch_bop/principal/replace', own, { ...PERSON('BOP-0015'), effectiveDate: today() }))).toBe('NOT_ALLOWED');
  });

  it('never removes a Principal, only replaces', async () => {
    const t = await owner();
    const l = ok<LeadershipDto>(await call('GET', '/schools/sch_bop/leadership', t));
    expect(code(await call('DELETE', `/schools/sch_bop/leaders/${l.principal?.id}`, t))).toBe('PRINCIPAL_CANNOT_BE_REMOVED');
  });

  it('lets the Principal add and remove leaders in the own school', async () => {
    const t = await principalBop();
    const added = ok<LeadershipDto>(await call('POST', '/schools/sch_bop/leaders', t, { ...PERSON('BOP-0012'), role: 'section_head', scope: 'senior_secondary' }));
    const head = added.leaders.find((x) => x.name === 'Rekha Joshi');
    expect(head).toMatchObject({ roleLabel: 'Section Head', scope: 'Senior Secondary 11-12' });
    const removed = ok<LeadershipDto>(await call('DELETE', `/schools/sch_bop/leaders/${head?.id}`, t));
    expect(removed.leaders.some((x) => x.name === 'Rekha Joshi')).toBe(false);
    expect(getDb().staff.some((s) => s.id === 'BOP-0012')).toBe(true);
  });

  it('refuses a second time in the same role, and a leader change by a Vice Principal', async () => {
    const t = await owner();
    const res = await call('POST', '/schools/sch_bop/leaders', t, { ...PERSON('BOP-0002'), role: 'vice_principal', scope: 'primary' });
    expect(code(res)).toBe('ALREADY_IN_ROLE');
    expect(fields(res).staffId).toBe('Already in this role.');
    expect(code(await call('POST', '/schools/sch_bop/leaders', await viceBop(), { ...PERSON('BOP-0012'), role: 'coordinator', scope: 'whole' }))).toBe('NOT_ALLOWED');
  });

  it('offers only scopes the school has classes for, and checks a custom range', async () => {
    const t = await owner();
    // Demo School Satellite is GSEB 1-10: no pre-primary and no senior secondary.
    expect(code(await call('POST', '/schools/sch_sat/leaders', t, { ...PERSON('SAT-0007'), role: 'coordinator', scope: 'pre_primary' }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', '/schools/sch_sat/leaders', t, { ...PERSON('SAT-0007'), role: 'coordinator', scope: 'custom', scopeFrom: '3', scopeTo: '6' }))).toBe('OK');
    expect(code(await call('POST', '/schools/sch_sat/leaders', t, { ...PERSON('SAT-0007'), role: 'section_head', scope: 'custom', scopeFrom: '9', scopeTo: '12' }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', '/schools/sch_sat/leaders', t, { ...PERSON('SAT-0007'), role: 'section_head', scope: 'custom', scopeFrom: '8', scopeTo: '4' }))).toBe('VALIDATION_ERROR');
  });

  it('lists staff to pick from and leaves out people who cannot sign in', async () => {
    const options = ok<StaffOptionDto[]>(await call('GET', '/schools/sch_dst/staff-options', await owner()));
    expect(options.map((o) => o.staffId)).toContain('BOP-0012');
    expect(options.find((o) => o.staffId === 'BOP-0012')).toMatchObject({ name: 'Rekha Joshi', designation: 'PGT Teacher', schoolName: 'Demo School Bopal' });
    expect(options.some((o) => o.name === 'Mahesh Parmar')).toBe(false);
  });

  it('is read-only for an Approver', async () => {
    const t = await approver();
    expect(ok<LeadershipDto>(await call('GET', '/schools/sch_bop/leadership', t)).can).toEqual({ assign: false, replace: false, cancelHandover: false, manageLeaders: false });
    expect(code(await call('POST', '/schools/sch_dst/principal', t, { ...PERSON('BOP-0012'), effectiveDate: today() }))).toBe('READ_ONLY');
  });
});
