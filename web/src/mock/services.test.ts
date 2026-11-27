import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { FeeCategoryDto, StudentFeePlanDto } from '@/api/dto/fees';
import type { EnrolmentDto, EnrolmentsDto, EnrolStudentDto, ServiceDto, ServicePreviewDto, ServicesDto, StopResultDto } from '@/api/dto/services';
import { toPaise } from '@/domain/fees';
import { addMonths } from '@/domain/services';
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

const accountant = () => signIn('9825040004', (w) => w.roleKey === 'accountant'); // Rakesh Shah
const principal = () => signIn('9825030001', (w) => w.roleKey === 'principal'); // Kiran Desai
const cashier = () => signIn('9825040005', (w) => w.roleKey === 'cashier'); // Hiral Modi
const librarian = () => signIn('9825060001', (w) => w.roleKey === 'department_staff'); // Meera Joshi, head of Library
const owner = () => signIn('9825020001', (w) => w.kind === 'trust');

const BOP = '/schools/sch_bop';
const SV = `${BOP}/fees/services`;

beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0, 0);
});

const list = async (token: string) => ok<ServicesDto>(await call('GET', SV, token));
const named = (d: ServicesDto, name: string): ServiceDto => d.services.find((s) => s.name === name)!;

/** An active student of Bopal in one of these class keys with no service yet. */
function freshStudent(keys: string[], skip = 0): string {
  const db = getDb();
  const cur = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
  const taken = new Set(db.serviceEnrolments.map((e) => e.studentId));
  const found = db.enrolments
    .filter((e) => e.schoolId === 'sch_bop' && e.yearId === cur.id && e.status === 'active' && keys.includes(db.classes.find((c) => c.id === e.classId)?.key ?? ''))
    .map((e) => e.studentId)
    .filter((sid) => !taken.has(sid) && !db.students.find((s) => s.id === sid)?.rte);
  return found[skip]!;
}

const planOf = async (token: string, studentId: string) => ok<StudentFeePlanDto>(await call('GET', `${BOP}/students/${studentId}/fee-plan`, token));
const tuitionOf = (plan: StudentFeePlanDto): number => plan.instalments.flatMap((i) => i.items).filter((i) => i.headCode === 'TUI').reduce((n, i) => n + i.amount, 0);

describe('services list', () => {
  it('shows the seeded services to the Accountant, who can add and enrol', async () => {
    const d = await list(await accountant());
    expect(d.services.map((s) => s.name)).toEqual(expect.arrayContaining(['School transport', 'Lunch', 'Hostel', 'Sports kit', 'Library membership', 'Summer camp']));
    expect(d.can).toMatchObject({ add: true, enrol: true, switchOffered: false });
    expect(named(d, 'School transport').enrolled).toBeGreaterThan(0);
    expect(named(d, 'Hostel').boarding).toBe(true);
    expect(named(d, 'Summer camp').offered).toBe(false);
    expect(d.feeHeads.length).toBeGreaterThan(0);
  });

  it('lets the Principal read and switch, and the Cashier and Trustees only read', async () => {
    const p = await list(await principal());
    expect(p.can).toMatchObject({ add: false, enrol: false, switchOffered: true });
    const c = await list(await cashier());
    expect(c.can).toMatchObject({ add: false, enrol: false, switchOffered: false });
    expect(c.reason).toBeTruthy();
    const t = await list(await owner());
    expect(t.can.enrol).toBe(false);
  });

  it('shows a department head only their own department', async () => {
    const d = await list(await librarian());
    expect(d.deptView).toBe(true);
    expect(d.services.map((s) => s.name)).toEqual(['Library membership']);
    expect(d.can.add).toBe(false);
    expect(d.services[0]!.can.enrol).toBe(true);
    const rows = ok<EnrolmentsDto>(await call('GET', `${SV}/enrolments`, await librarian()));
    expect(rows.rows.every((r) => r.serviceName === 'Library membership')).toBe(true);
  });
});

describe('add and edit a service', () => {
  const body = (d: ServicesDto, over: Record<string, unknown> = {}) => ({
    name: 'Evening club',
    description: '',
    departmentId: d.departments[0]!.id,
    headId: d.feeHeads.find((h) => h.name === 'Activity fee')!.id,
    boarding: false,
    options: [{ label: 'Chess', fee: toPaise(500) }],
    ...over,
  });

  it('adds a service, switched on, and refuses a duplicate name', async () => {
    const acc = await accountant();
    const d = await list(acc);
    const svc = ok<ServiceDto>(await call('POST', SV, acc, body(d)));
    expect(svc).toMatchObject({ name: 'Evening club', offered: true, billing: 'one-time' });
    const dup = await call('POST', SV, acc, body(d, { name: 'evening CLUB' }));
    expect(code(dup)).toBe('DUPLICATE_NAME');
    expect(fields(dup).name).toBe('A service with this name exists');
    expect(code(await call('POST', SV, await cashier(), body(d)))).toBe('NOT_ALLOWED');
  });

  it('checks the form and the option rows on the server', async () => {
    const acc = await accountant();
    const d = await list(acc);
    const res = await call('POST', SV, acc, body(d, { name: '', options: [{ label: 'Zone A', fee: 150 }, { label: 'zone a', fee: toPaise(100) }] }));
    expect(code(res)).toBe('VALIDATION_ERROR');
    expect(fields(res).name).toBe('Required');
    expect(fields(res)['options.0.fee']).toBeTruthy();
    expect(fields(res)['options.1.label']).toBeTruthy();
    const noHead = await call('POST', SV, acc, body(d, { headId: getDb().feeHeads.find((h) => h.name === 'Tuition fee')!.id }));
    expect(fields(noHead).headId).toBeTruthy();
  });

  it('fixes fees, head and options once children are enrolled', async () => {
    const acc = await accountant();
    const d = await list(acc);
    const t = named(d, 'School transport');
    const edit = (over: Record<string, unknown>) => ({
      name: t.name,
      description: t.description,
      departmentId: t.departmentId,
      headId: t.feeHeadId,
      boarding: t.boarding,
      options: t.options.map((o) => ({ id: o.id, label: o.label, fee: o.fee })),
      ...over,
    });
    expect(t.locked).toBe(true);
    const fee = await call('PUT', `${SV}/${t.id}`, acc, edit({ options: t.options.map((o, n) => ({ id: o.id, label: o.label, fee: n === 0 ? o.fee + toPaise(100) : o.fee })) }));
    expect(code(fee)).toBe('FEES_FIXED');
    expect(fields(fee)['options.0.fee']).toBe('Fees are fixed for the year once billing starts.');
    const used = t.options.find((o) => o.enrolled > 0)!;
    const removed = await call('PUT', `${SV}/${t.id}`, acc, edit({ options: t.options.filter((o) => o.id !== used.id).map((o) => ({ id: o.id, label: o.label, fee: o.fee })) }));
    expect(fields(removed).options).toBe('Children are enrolled on this option.');
    const head = await call('PUT', `${SV}/${t.id}`, acc, edit({ headId: d.feeHeads.find((h) => h.name === 'Lunch')!.id }));
    expect(code(head)).toBe('SERVICE_LOCKED');
    // a label can still be corrected
    const renamed = ok<ServiceDto>(await call('PUT', `${SV}/${t.id}`, acc, edit({ options: t.options.map((o, n) => ({ id: o.id, label: n === 0 ? 'North zone' : o.label, fee: o.fee })) })));
    expect(renamed.options[0]!.label).toBe('North zone');
  });

  it('lets only the Principal switch a service off, and takes no new enrolment while it is off', async () => {
    const acc = await accountant();
    const d = await list(acc);
    const lunch = named(d, 'Lunch');
    expect(code(await call('PUT', `${SV}/${lunch.id}/offered`, acc, { offered: false }))).toBe('NOT_ALLOWED');
    const off = ok<ServiceDto>(await call('PUT', `${SV}/${lunch.id}/offered`, await principal(), { offered: false }));
    expect(off.offered).toBe(false);
    expect(off.enrolled).toBeGreaterThan(0);
    const res = await call('POST', `${SV}/enrolments`, acc, { serviceId: lunch.id, studentId: freshStudent(['5', '6']), optionId: lunch.options[0]!.id, from: d.firstMonth });
    expect(code(res)).toBe('NOT_OFFERED');
  });
});

describe('enrol, change and stop', () => {
  async function setup() {
    const acc = await accountant();
    const d = await list(acc);
    return { acc, d, transport: named(d, 'School transport'), first: d.firstMonth! };
  }

  it('previews and enrols a child for the whole months left, and shows it on the fee plan', async () => {
    const { acc, d, transport, first } = await setup();
    const sid = freshStudent(['7', '8']);
    const before = await planOf(acc, sid);
    const zoneB = transport.options.find((o) => o.label === 'Zone B')!;
    const pre = ok<ServicePreviewDto>(await call('POST', `${SV}/preview`, acc, { serviceId: transport.id, optionId: zoneB.id, studentId: sid, from: first }));
    expect(pre.total).toBe(pre.months * zoneB.fee);
    expect(pre.text).toContain('Billed from');
    const row = ok<EnrolmentDto>(await call('POST', `${SV}/enrolments`, acc, { serviceId: transport.id, studentId: sid, optionId: zoneB.id, from: first }));
    expect(row).toMatchObject({ status: 'Active', serviceName: 'School transport', optionLabel: 'Zone B', canAct: true });
    const after = await planOf(acc, sid);
    expect(after.services).toHaveLength(1);
    expect(after.services[0]!.amount).toBe(pre.total);
    expect(after.totals.amount).toBe(before.totals.amount + pre.total);
    expect(after.can.enrolService).toBe(true);
    expect(getDb().outbox.length).toBeGreaterThan(0);
    // the same child cannot be enrolled twice
    const again = await call('POST', `${SV}/enrolments`, acc, { serviceId: transport.id, studentId: sid, optionId: zoneB.id, from: first });
    expect(code(again)).toBe('ALREADY_ENROLLED');
    expect(fields(again).studentId).toContain('is already enrolled in School transport.');
    void d;
  });

  it('refuses a month before the current one, a closed year and a department head from another department', async () => {
    const { acc, transport, first } = await setup();
    const sid = freshStudent(['7', '8']);
    const opt = transport.options[0]!.id;
    const past = await call('POST', `${SV}/enrolments`, acc, { serviceId: transport.id, studentId: sid, optionId: opt, from: addMonths(first, -1) });
    expect(code(past)).toBe('VALIDATION_ERROR');
    expect(fields(past).from).toBeTruthy();
    expect(code(await call('POST', `${SV}/enrolments`, await librarian(), { serviceId: transport.id, studentId: sid, optionId: opt, from: first }))).toBe('NOT_FOUND');
    const lib = named(await list(await librarian()), 'Library membership');
    ok(await call('POST', `${SV}/enrolments`, await librarian(), { serviceId: lib.id, studentId: sid, optionId: lib.options[0]!.id, from: first }));
    const other = freshStudent(['5', '6']);
    for (const y of getDb().academicYears.filter((z) => z.schoolId === 'sch_bop')) y.status = 'closed';
    const closed = await call('POST', `${SV}/enrolments`, acc, { serviceId: transport.id, studentId: other, optionId: opt, from: first });
    expect(code(closed)).toBe('YEAR_CLOSED');
  });

  it('searches students and flags the ones already enrolled', async () => {
    const { acc, transport } = await setup();
    const enrolled = getDb().serviceEnrolments.find((e) => e.serviceId === transport.id && e.status === 'Active')!;
    const st = getDb().students.find((s) => s.id === enrolled.studentId)!;
    const found = ok<EnrolStudentDto[]>(await call('GET', `${SV}/students`, acc, undefined, { q: st.firstName, serviceId: transport.id }));
    expect(found.find((f) => f.id === st.id)?.disabled).toContain('is already enrolled');
    expect(ok<EnrolStudentDto[]>(await call('GET', `${SV}/students`, acc, undefined, { q: 'a' }))).toEqual([]);
  });

  it('changes the option from a later month and keeps both rows in the history', async () => {
    const { acc, transport, first } = await setup();
    const sid = freshStudent(['7', '8']);
    const [a, b] = [transport.options[0]!, transport.options[2]!];
    const row = ok<EnrolmentDto>(await call('POST', `${SV}/enrolments`, acc, { serviceId: transport.id, studentId: sid, optionId: a.id, from: first }));
    const sameMonth = ok<EnrolmentDto>(await call('PUT', `${SV}/enrolments/${row.id}/option`, acc, { optionId: b.id, from: first }));
    expect(sameMonth.id).toBe(row.id);
    expect(sameMonth.optionLabel).toBe(b.label);
    expect(getDb().serviceEnrolments.filter((e) => e.studentId === sid)).toHaveLength(1);
    const same = await call('PUT', `${SV}/enrolments/${row.id}/option`, acc, { optionId: b.id, from: first });
    expect(fields(same).optionId).toBeTruthy();
    const next = addMonths(first, 1);
    if (next <= (await list(acc)).lastMonth!) {
      const moved = ok<EnrolmentDto>(await call('PUT', `${SV}/enrolments/${row.id}/option`, acc, { optionId: a.id, from: next }));
      expect(moved.id).not.toBe(row.id);
      const rows = getDb().serviceEnrolments.filter((e) => e.studentId === sid);
      expect(rows).toHaveLength(2);
      const old = rows.find((e) => e.id === row.id)!;
      expect(old).toMatchObject({ status: 'Stopped', to: first });
      expect(rows.find((e) => e.id === moved.id)!.previousId).toBe(row.id);
    }
  });

  it('stops after the last month billed: unpaid dues go, paid money above the new figure becomes credit', async () => {
    const { acc, transport, first } = await setup();
    const sid = freshStudent(['7', '8']);
    const opt = transport.options[1]!;
    const row = ok<EnrolmentDto>(await call('POST', `${SV}/enrolments`, acc, { serviceId: transport.id, studentId: sid, optionId: opt.id, from: first }));
    const before = await planOf(acc, sid);
    const items = getDb().feeItems.filter((i) => i.enrolmentId === row.id);
    expect(items.length).toBeGreaterThan(0);
    // the child has paid everything billed so far
    for (const i of items) i.paid = i.amount;
    const short = await call('POST', `${SV}/enrolments/${row.id}/stop`, acc, { to: first, reason: 'too short' });
    expect(fields(short).reason).toBe('Write at least 10 characters.');
    const stopped = ok<StopResultDto>(await call('POST', `${SV}/enrolments/${row.id}/stop`, acc, { to: first, reason: 'Family moved to another city.' }));
    expect(stopped).toMatchObject({ status: 'Stopped', to: first, canAct: false });
    const after = await planOf(acc, sid);
    expect(after.services[0]!.amount).toBe(opt.fee);
    expect(after.totals.amount).toBeLessThan(before.totals.amount);
    expect(after.credit).toBe(stopped.credit);
    expect(stopped.credit).toBe(before.services[0]!.amount - opt.fee);
    expect(code(await call('POST', `${SV}/enrolments/${row.id}/stop`, acc, { to: first, reason: 'Family moved to another city.' }))).toBe('NOT_ACTIVE');
  });

  it('lists enrolments with filters', async () => {
    const { acc, transport } = await setup();
    const all = ok<EnrolmentsDto>(await call('GET', `${SV}/enrolments`, acc));
    expect(all.total).toBeGreaterThan(5);
    expect(all.classes.length).toBeGreaterThan(0);
    const stopped = ok<EnrolmentsDto>(await call('GET', `${SV}/enrolments`, acc, undefined, { status: 'Stopped', serviceId: transport.id }));
    expect(stopped.rows.length).toBeGreaterThan(0);
    expect(stopped.rows.every((r) => r.status === 'Stopped' && r.canAct === false)).toBe(true);
    const one = all.rows[0]!;
    const byName = ok<EnrolmentsDto>(await call('GET', `${SV}/enrolments`, acc, undefined, { q: one.admissionNo }));
    expect(byName.rows.some((r) => r.id === one.id)).toBe(true);
  });
});

describe('boarding service', () => {
  it('moves the child to the Boarder amounts while enrolled and back when stopped', async () => {
    const acc = await accountant();
    const d = await list(acc);
    const hostel = named(d, 'Hostel');
    const sid = freshStudent(['9', '10']);
    const day = await planOf(acc, sid);
    expect(day.category).toBe('base');
    expect(ok<FeeCategoryDto>(await call('GET', `${BOP}/students/${sid}/fee-category`, acc)).dayScholar).toBe('Day scholar');
    const row = ok<EnrolmentDto>(await call('POST', `${SV}/enrolments`, acc, { serviceId: hostel.id, studentId: sid, optionId: hostel.options[0]!.id, from: d.firstMonth }));
    const boarder = await planOf(acc, sid);
    expect(boarder.category).toBe('boarder');
    expect(tuitionOf(boarder)).toBeGreaterThan(tuitionOf(day));
    expect(ok<FeeCategoryDto>(await call('GET', `${BOP}/students/${sid}/fee-category`, acc)).dayScholar).toBe('Boarder');
    ok(await call('POST', `${SV}/enrolments/${row.id}/stop`, acc, { to: d.firstMonth, reason: 'Child returns home next month.' }));
    const back = await planOf(acc, sid);
    expect(back.category).toBe('base');
    expect(tuitionOf(back)).toBe(tuitionOf(day));
  });
});
