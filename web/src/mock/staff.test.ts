import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { CreateSchoolRequest, SchoolDto } from '@/api/dto/school';
import type {
  IdentityDto,
  ImportCheckDto,
  ImportResultDto,
  LeaveImpactDto,
  StaffDocumentsDto,
  StaffDto,
  StaffInput,
  StaffListDto,
  StaffOptionsDto,
  StructureDto,
  HeadOptionDto,
} from '@/api/dto/staff';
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

const trust = (mobile: string) => signIn(mobile, (w) => w.kind === 'trust');
const owner = () => trust('9825020001'); // Harish Patel
const fullAccess = () => trust('9825020002'); // Priya Nair
const approver = () => trust('9825020003'); // Anil Kumar
const principal = () => signIn('9825030001', (w) => w.roleKey === 'principal'); // Kiran Desai, Bopal
const vice = () => signIn('9825030002', (w) => w.roleKey === 'vice_principal'); // Sunita Mehta
const officer = () => signIn('9825040001', (w) => w.roleKey === 'administrative_officer'); // Rohan Patel
const teacher = () => signIn('9825050001', (w) => w.roleKey === 'teacher'); // Isha Menon
const driver = () => signIn('9825060002', (w) => w.roleKey === 'driver'); // Suresh Rana
/** HR Executive of Bopal is a generated colleague: find them in the data. */
async function hr(): Promise<string> {
  const db = getDb();
  const design = db.designations.find((d) => d.schoolId === 'sch_bop' && d.name === 'HR Executive');
  const st = db.staff.find((x) => x.designationId === design?.id);
  const person = db.people.find((p) => p.id === st?.personId);
  return signIn(person?.mobile ?? '', (w) => w.roleKey === 'hr_executive');
}

const today = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
const inDays = (n: number) => new Date(Date.now() + 5.5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
const BOP = '/schools/sch_bop';

const structure = async (token: string) => ok<StructureDto>(await call('GET', `${BOP}/structure`, token));
const dept = (s: StructureDto, name: string) => s.departments.find((d) => d.name === name);
const desig = (s: StructureDto, name: string) => s.designations.find((d) => d.name === name);
const staffList = async (token: string, params: Record<string, string> = {}) => ok<StaffListDto>(await call('GET', `${BOP}/staff`, token, undefined, params));
const staffOne = async (token: string, codeValue: string) => ok<StaffDto>(await call('GET', `${BOP}/staff/${codeValue}`, token));
const options = async (token: string) => ok<StaffOptionsDto>(await call('GET', `${BOP}/staff/options`, token));

/** A valid new-staff form for a PRT Teacher; override what the test is about. */
async function form(token: string, extra: Partial<StaffInput> = {}): Promise<StaffInput> {
  const o = await options(token);
  const d = o.designations.find((x) => x.name === 'PRT Teacher');
  if (!d) throw new Error('no PRT Teacher');
  return {
    name: 'Asha Rawal',
    mobile: '9826500001',
    sharedNumber: false,
    email: '',
    gender: 'female',
    dob: '1992-04-18',
    departmentId: d.departmentId,
    designationId: d.id,
    employmentType: 'permanent',
    joiningDate: today(),
    consent: false,
    appAccess: 'invite',
    ...extra,
  };
}

const designationId = (name: string, schoolId = 'sch_bop') => getDb().designations.find((d) => d.schoolId === schoolId && d.name === name)?.id ?? '';

beforeEach(() => {
  setMockLatency(0, 0);
  useFreshMockDb();
});

describe('departments and designations', () => {
  it('loads 14 departments and 67 designations for a school, with Hostel switched off for a day school and the Principal heading Academic', async () => {
    const s = await structure(await owner());
    expect(s.departments.filter((d) => d.scope === 'school')).toHaveLength(14);
    expect(s.designations.filter((d) => !d.locked || d.template)).not.toHaveLength(0);
    expect(s.designations.filter((d) => d.template)).toHaveLength(67);
    expect(dept(s, 'Hostel')?.on).toBe(false);
    expect(dept(s, 'Hostel')?.switchBlocked).toBe('Not needed for a day school');
    expect(dept(s, 'Academic')?.head?.name).toBe('Kiran Desai');
    expect(dept(s, 'Transport')?.head).toBeNull();
  });

  it('shows the Trust department read-only in the school, with its label', async () => {
    const s = await structure(await principal());
    const t = dept(s, 'Trust Office');
    expect(t?.scope).toBe('trust');
    expect(t?.locked).toBe('Managed by the Trust');
    expect(s.can.editTrust).toBe(false);
  });

  it('lets a Principal and an Administrative Officer change departments, and gives others a read-only view', async () => {
    expect((await structure(await principal())).can.edit).toBe(true);
    expect((await structure(await officer())).can.edit).toBe(true);
    const viewer = await structure(await vice());
    expect(viewer.can.edit).toBe(false);
    expect(viewer.readOnlyReason).toBe('Your role can only view this.');
    expect((await structure(await approver())).can.edit).toBe(false);
    expect(code(await call('GET', `${BOP}/structure`, await teacher()))).toBe('NOT_ALLOWED');
  });

  it('adds a custom department, refuses the same name in any letter case, and deletes it when empty', async () => {
    const token = await principal();
    const s = ok<StructureDto>(await call('POST', `${BOP}/departments`, token, { name: 'Sports', scope: 'school' }));
    const sports = dept(s, 'Sports');
    expect(sports?.template).toBe(false);
    expect(sports?.canDelete).toBe(true);
    const dup = await call('POST', `${BOP}/departments`, token, { name: 'sports', scope: 'school' });
    expect(fields(dup).name).toBe('Already exists in this school');
    expect(dept(ok<StructureDto>(await call('DELETE', `${BOP}/departments/${sports?.id}`, token)), 'Sports')).toBeUndefined();
  });

  it('never deletes a template department', async () => {
    const token = await principal();
    const s = await structure(token);
    expect(code(await call('DELETE', `${BOP}/departments/${dept(s, 'Library')?.id}`, token))).toBe('TEMPLATE_DEPARTMENT');
  });

  it('refuses to switch off a department with active staff and names how many', async () => {
    const token = await principal();
    const s = await structure(token);
    const library = dept(s, 'Library');
    expect(library?.switchBlocked).toMatch(/^Move or mark as left the \d+ active staff/);
    const res = await call('PATCH', `${BOP}/departments/${library?.id}`, token, { name: 'Library', scope: 'school', on: false });
    expect(code(res)).toBe('DEPARTMENT_HAS_STAFF');
    // An empty one can be switched off and on again
    const store = dept(s, 'Store and Purchase');
    ok(await call('PATCH', `${BOP}/departments/${store?.id}`, token, { name: 'Store and Purchase', scope: 'school', on: false }));
    expect(dept(await structure(token), 'Store and Purchase')?.on).toBe(false);
  });

  it('keeps Hostel off for a day school and lets a residential school use it', async () => {
    const token = await principal();
    const hostel = dept(await structure(token), 'Hostel');
    expect(code(await call('PATCH', `${BOP}/departments/${hostel?.id}`, token, { name: 'Hostel', scope: 'school', on: true }))).toBe('NOT_NEEDED');
    getDb().schools.find((s) => s.id === 'sch_bop')!.campus = 'residential';
    ok(await call('PATCH', `${BOP}/departments/${hostel?.id}`, token, { name: 'Hostel', scope: 'school', on: true }));
  });

  it('lets only an Owner or Full access trustee create and change a Trust department', async () => {
    expect(code(await call('POST', `${BOP}/departments`, await principal(), { name: 'Group Audit', scope: 'trust', schools: 'all' }))).toBe('NOT_ALLOWED');
    const token = await fullAccess();
    const s = ok<StructureDto>(await call('POST', `${BOP}/departments`, token, { name: 'Group Audit', scope: 'trust', schools: ['sch_sat'] }));
    expect(dept(s, 'Group Audit')).toBeUndefined();
    const sat = ok<StructureDto>(await call('GET', '/schools/sch_sat/structure', token));
    expect(dept(sat, 'Group Audit')?.scope).toBe('trust');
    expect(dept(sat, 'Group Audit')?.locked).toBeNull();
  });

  it('adds a designation, refuses a loop, and warns about reporting to a more junior level', async () => {
    const token = await principal();
    const s0 = await structure(token);
    const academic = dept(s0, 'Academic')!;
    const s1 = ok<StructureDto>(
      await call('POST', `${BOP}/designations`, token, { name: 'Houseparent', departmentId: academic.id, level: 3, reportsToId: desig(s0, 'PRT Teacher')?.id, role: 'staff', teaching: false, police: true }),
    );
    expect(desig(s1, 'Houseparent')?.juniorWarning).toBe(true);
    const mine = desig(s1, 'Houseparent')!;
    // Making the PRT Teacher report to Houseparent would close a loop
    const prt = desig(s1, 'PRT Teacher')!;
    const loop = await call('PATCH', `${BOP}/designations/${prt.id}`, token, { name: 'PRT Teacher', departmentId: prt.departmentId, level: 4, reportsToId: mine.id, role: 'teacher', teaching: true, police: true });
    expect(fields(loop).reportsToId).toBe('This would create a reporting loop');
    expect(fields(await call('POST', `${BOP}/designations`, token, { name: 'houseparent', departmentId: academic.id, level: 4, reportsToId: null, role: 'staff', teaching: false, police: false })).name).toBe('Already exists in this school');
  });

  it('lets only the Principal or a trustee give the Principal and Leadership roles', async () => {
    const s = await structure(await principal());
    const academic = dept(s, 'Academic')!;
    const body = { name: 'Head Mentor', departmentId: academic.id, level: 3, reportsToId: null, role: 'leadership', teaching: false, police: false };
    const refused = await call('POST', `${BOP}/designations`, await officer(), body);
    expect(code(refused)).toBe('ROLE_NOT_ALLOWED');
    expect(fields(refused).role).toBe('Only the Principal or a trustee can give this role');
    ok(await call('POST', `${BOP}/designations`, await principal(), body));
  });

  it('refuses to delete a designation that staff hold, that others report to, or the Principal', async () => {
    const token = await principal();
    const s = await structure(token);
    expect(code(await call('DELETE', `${BOP}/designations/${desig(s, 'PRT Teacher')?.id}`, token))).toBe('DESIGNATION_IN_USE');
    expect(code(await call('DELETE', `${BOP}/designations/${desig(s, 'Principal')?.id}`, token))).toBe('PRINCIPAL_DESIGNATION');
    expect(code(await call('DELETE', `${BOP}/designations/${desig(s, 'Hostel Warden')?.id}`, token))).toBe('DESIGNATION_IN_USE'); // Matron and others report to it
    ok(await call('DELETE', `${BOP}/designations/${desig(s, 'Cook')?.id}`, token));
  });

  it('keeps the old role of the holders unless the change is applied to them', async () => {
    const token = await principal();
    const s = await structure(token);
    const lab = desig(s, 'Lab Assistant')!;
    const input = { name: 'Lab Assistant', departmentId: lab.departmentId, level: 5, reportsToId: lab.reportsToId, role: 'office', teaching: false, police: true };
    ok(await call('PATCH', `${BOP}/designations/${lab.id}`, token, { ...input, applyToHolders: false }));
    const holder = getDb().staff.find((st) => st.designationId === lab.id)!;
    expect(holder.roleOverride).toBe('staff');
    ok(await call('PATCH', `${BOP}/designations/${lab.id}`, token, { ...input, role: 'staff', applyToHolders: true }));
    expect(getDb().staff.find((st) => st.id === holder.id)!.roleOverride).toBeUndefined();
  });

  it('offers the department staff plus the Principal, Vice Principal and Administrative Officer as head, and clears the head when they leave', async () => {
    const token = await principal();
    const s = await structure(token);
    const transport = dept(s, 'Transport')!;
    const opts = ok<HeadOptionDto[]>(await call('GET', `${BOP}/departments/${transport.id}/head-options`, token));
    const designations = opts.map((o) => o.designation);
    expect(designations).toContain('Driver');
    expect(designations).toContain('Principal');
    expect(designations).toContain('Vice Principal');
    expect(designations).toContain('Administrative Officer');
    expect(designations).not.toContain('PRT Teacher');
    expect(fields(await call('POST', `${BOP}/departments/${transport.id}/head`, token, { staffId: 'BOP-0012' })).staffId).toBe('Choose someone from the list');
    ok(await call('POST', `${BOP}/departments/${transport.id}/head`, token, { staffId: 'BOP-0031' }));
    expect(dept(await structure(token), 'Transport')?.head?.name).toBe('Suresh Rana');
    ok(await call('POST', `${BOP}/staff/BOP-0031/status`, token, { action: 'left', leftOn: today(), reason: 'Resigned' }));
    expect(dept(await structure(token), 'Transport')?.head).toBeNull();
  });
});

describe('the staff list', () => {
  it('counts the school and hides the people who left by default', async () => {
    const list = await staffList(await principal());
    expect(list.total).toBe(62);
    expect(list.counts.active + list.counts.onNotice).toBe(62);
    expect(list.counts.onNotice).toBe(1);
    expect(list.counts.left).toBe(2);
    expect(list.counts.pendingInvites).toBe(4);
    expect(list.items).toHaveLength(25);
    expect(list.items.some((i) => i.status === 'left')).toBe(false);
    const left = await staffList(await principal(), { status: 'left' });
    expect(left.items.map((i) => i.id)).toEqual(['BOP-0063', 'BOP-0064']);
  });

  it('pages, filters and searches by name, code and mobile', async () => {
    const token = await principal();
    expect((await staffList(token, { page: '3' })).items).toHaveLength(12);
    const library = dept(await structure(token), 'Library')!;
    expect((await staffList(token, { department: library.id })).items.map((i) => i.designation)).toContain('Librarian');
    expect((await staffList(token, { q: 'isha men' })).items.map((i) => i.id)).toEqual(['BOP-0014']);
    expect((await staffList(token, { q: 'bop-0035' })).items[0]?.name).toBe('Meera Joshi');
    expect((await staffList(token, { q: '98250 60002' })).items[0]?.name).toBe('Suresh Rana');
    expect((await staffList(token, { access: 'invited' })).total).toBe(4);
    expect((await staffList(token, { type: 'probation' })).items.map((i) => i.id)).toEqual(['BOP-0005']);
  });

  it('shows the shared number tag and the missing police verification of a driver', async () => {
    const list = await staffList(await principal(), { q: 'Mahesh' });
    expect(list.items[0]?.sharedNumber).toBe(true);
    expect(list.items[0]?.access).toBe('none');
    const drivers = await staffList(await principal(), { q: 'BOP-0031' });
    expect(drivers.items[0]?.policeMissing).toBe(true);
  });

  it('lets a Vice Principal and a View only trustee read it but not change it, and keeps others out', async () => {
    const v = await staffList(await vice());
    expect(v.can).toEqual({ add: false, import: false });
    expect(v.readOnlyReason).toBe('Your role can only view this.');
    expect((await staffList(await approver())).can.add).toBe(false);
    expect(code(await call('GET', `${BOP}/staff`, await teacher()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${BOP}/staff`, await driver()))).toBe('NOT_ALLOWED');
  });
});

describe('add and edit staff', () => {
  it('adds a person with the next code, an invite and a workspace for the role of the designation', async () => {
    const token = await hr();
    const st = ok<StaffDto>(await call('POST', `${BOP}/staff`, token, await form(token)));
    expect(st.id).toBe('BOP-0065');
    expect(st.access).toBe('invited');
    expect(st.role).toBe('teacher');
    const db = getDb();
    const person = db.people.find((p) => p.mobile === '9826500001')!;
    expect(person.status).toBe('invited');
    expect(db.assignments.some((a) => a.personId === person.id && a.schoolId === 'sch_bop' && a.roleKey === 'teacher')).toBe(true);
    expect(db.invites.some((i) => i.personId === person.id && i.status === 'pending')).toBe(true);
    expect(db.outbox.some((m) => m.to === '9826500001' && /invited you/.test(m.body))).toBe(true);
  });

  it('adds a person without app access, and refuses an invite for a designation with no login', async () => {
    const token = await officer();
    const st = ok<StaffDto>(await call('POST', `${BOP}/staff`, token, await form(token, { appAccess: 'none', name: 'Bela Shah', mobile: '9826500002' })));
    expect(st.access).toBe('none');
    expect(getDb().assignments.some((a) => a.personId === st.personId && a.schoolId === 'sch_bop')).toBe(false);
    const o = await options(token);
    const peon = o.designations.find((d) => d.name === 'Peon')!;
    const res = await call('POST', `${BOP}/staff`, token, await form(token, { designationId: peon.id, departmentId: peon.departmentId, mobile: '9826500003' }));
    expect(fields(res).appAccess).toBe('This designation has no app login');
    const okPeon = ok<StaffDto>(await call('POST', `${BOP}/staff`, token, await form(token, { designationId: peon.id, departmentId: peon.departmentId, mobile: '9826500003', appAccess: 'none' })));
    expect(okPeon.access).toBe('no_login');
  });

  it('refuses a mobile another colleague uses, and checks it while typing', async () => {
    const token = await principal();
    const res = await call('POST', `${BOP}/staff`, token, await form(token, { mobile: '98250 60002' }));
    expect(fields(res).mobile).toBe('Already used by Suresh Rana');
    expect(ok<{ state: string; name?: string }>(await call('GET', `${BOP}/staff/mobile-check`, token, undefined, { mobile: '9825060002' }))).toEqual({ state: 'here', name: 'Suresh Rana' });
    expect(ok<{ state: string }>(await call('GET', `${BOP}/staff/mobile-check`, token, undefined, { mobile: '9826500009' })).state).toBe('free');
  });

  it('offers to add a person of another school, then keeps one person with two staff records', async () => {
    const token = await principal();
    const res = await call('POST', `${BOP}/staff`, token, await form(token, { mobile: '9825030007', name: 'Pallavi Dave' }));
    expect(code(res)).toBe('PERSON_ELSEWHERE');
    expect(fields(res).mobile).toMatch(/already on the staff of Demo School Satellite/);
    expect(ok<{ state: string; schoolName?: string }>(await call('GET', `${BOP}/staff/mobile-check`, token, undefined, { mobile: '9825030007' })).schoolName).toBe('Demo School Satellite');
    const st = ok<StaffDto>(await call('POST', `${BOP}/staff`, token, await form(token, { mobile: '9825030007', name: 'Pallavi Dave', useExistingPerson: true, appAccess: 'none' })));
    expect(st.otherSchools).toEqual(['Demo School Satellite']);
    expect(getDb().people.filter((p) => p.mobile === '9825030007')).toHaveLength(1);
  });

  it('keeps a shared number off the sign-in and does not need it to be unique', async () => {
    const token = await principal();
    const st = ok<StaffDto>(await call('POST', `${BOP}/staff`, token, await form(token, { mobile: '9825060002', sharedNumber: true, name: 'Ramila Rana', appAccess: 'none' })));
    expect(st.sharedNumber).toBe(true);
    expect(st.mobile).toBe('9825060002');
    expect(getDb().people.find((p) => p.id === st.personId)?.mobile).toBe('');
    const invite = await call('POST', `${BOP}/staff`, token, await form(token, { mobile: '9826500004', sharedNumber: true, appAccess: 'invite' }));
    expect(fields(invite).appAccess).toBe('A shared number cannot sign in. Choose No app access');
  });

  it('checks age, joining date, PAN, Aadhaar and consent', async () => {
    const token = await principal();
    const young = await call('POST', `${BOP}/staff`, token, await form(token, { dob: '2015-01-01' }));
    expect(fields(young).dob).toBe('Must be at least 18 on the joining date');
    const far = await call('POST', `${BOP}/staff`, token, await form(token, { joiningDate: inDays(120) }));
    expect(fields(far).joiningDate).toMatch(/at most 90 days ahead/);
    const ids = await call('POST', `${BOP}/staff`, token, await form(token, { pan: 'abc', aadhaarLast4: '12', consent: false }));
    expect(fields(ids).pan).toBe('PAN must be 5 letters, 4 digits, 1 letter');
    expect(fields(ids).aadhaarLast4).toBe('Enter the last 4 digits');
    const noConsent = await call('POST', `${BOP}/staff`, token, await form(token, { pan: 'abcde1234f', consent: false }));
    expect(fields(noConsent).consent).toBeTruthy();
    const st = ok<StaffDto>(await call('POST', `${BOP}/staff`, token, await form(token, { pan: 'abcde1234f', aadhaarLast4: '4821', consent: true })));
    expect(st.identity).toMatchObject({ hasPan: true, panMasked: 'ABXXXXX34F', aadhaarMasked: 'XXXX XXXX 4821', consent: true });
  });

  it('adds the Principal only through Leadership and never gives a restricted role here', async () => {
    const token = await principal();
    const o = await options(token);
    expect(o.designations.some((d) => d.name === 'Principal')).toBe(false);
    expect(o.roles).not.toContain('principal');
    expect(o.roles).not.toContain('leadership');
    const vp = o.designations.find((d) => d.name === 'Vice Principal')!;
    expect(vp.restricted).toBe(true);
    const st = ok<StaffDto>(await call('POST', `${BOP}/staff`, token, await form(token, { designationId: vp.id, departmentId: vp.departmentId, mobile: '9826500005' })));
    expect(st.role).toBe('leadership');
    expect(getDb().assignments.find((a) => a.personId === st.personId)?.roleKey).toBe('staff');
    const bad = await call('POST', `${BOP}/staff`, token, await form(token, { role: 'leadership', mobile: '9826500006' }));
    expect(code(bad)).toBe('ROLE_NOT_ALLOWED');
  });

  it('refuses a code that was used, even by a person who left', async () => {
    const token = await principal();
    const res = await call('POST', `${BOP}/staff`, token, await form(token, { employeeCode: 'BOP-0063' }));
    expect(fields(res).employeeCode).toBe('Code already used');
    const ok2 = ok<StaffDto>(await call('POST', `${BOP}/staff`, token, await form(token, { employeeCode: 'BOP-9001' })));
    expect(ok2.id).toBe('BOP-9001');
  });

  it('edits a person, moves the workspace with the designation, and keeps a number that signed in', async () => {
    const token = await hr();
    const created = ok<StaffDto>(await call('POST', `${BOP}/staff`, token, await form(token)));
    const o = await options(token);
    const clerk = o.designations.find((d) => d.name === 'Office Clerk')!;
    const edited = ok<StaffDto>(await call('PATCH', `${BOP}/staff/${created.id}`, token, await form(token, { designationId: clerk.id, departmentId: clerk.departmentId, name: 'Asha R. Rawal', mobile: '9826500010' })));
    expect(edited.designation).toBe('Office Clerk');
    expect(edited.name).toBe('Asha R. Rawal');
    expect(getDb().assignments.find((a) => a.id === getDb().staff.find((s) => s.id === created.id)?.assignmentId)?.roleKey).toBe('department_staff');
    // Isha Menon has signed in: only she can change her number
    const isha = await call('PATCH', `${BOP}/staff/BOP-0014`, token, await form(token, { name: 'Isha Menon', mobile: '9826500011', designationId: designationId('PGT Teacher'), departmentId: getDb().staff.find((s) => s.id === 'BOP-0014')!.departmentId }));
    expect(code(isha)).toBe('MOBILE_LOCKED');
  });

  it('lets the Principal give one person another access role than the designation and shows that it was changed', async () => {
    const token = await principal();
    const st = ok<StaffDto>(await call('POST', `${BOP}/staff`, token, await form(token, { role: 'office', mobile: '9826500012' })));
    expect(st.role).toBe('office');
    expect(st.roleChanged).toBe(true);
  });

  it('refuses edits from a read-only role and for a school that is archived', async () => {
    expect(code(await call('POST', `${BOP}/staff`, await vice(), await form(await principal())))).toBe('READ_ONLY');
    expect(code(await call('POST', `${BOP}/staff`, await approver(), await form(await principal())))).toBe('READ_ONLY');
    const token = await principal();
    const body = await form(token);
    getDb().schools.find((s) => s.id === 'sch_bop')!.status = 'archived';
    expect(code(await call('POST', `${BOP}/staff`, token, body))).toBe('SCHOOL_ARCHIVED');
  });
});

describe('on notice, left and reinstate', () => {
  it('puts a person on notice, takes it back, and moves them to Left the morning after the last working day', async () => {
    const token = await principal();
    expect(fields(await call('POST', `${BOP}/staff/BOP-0012/status`, token, { action: 'notice', lastWorkingDay: inDays(-1) })).lastWorkingDay).toBe('Pick today or a later date');
    const st = ok<StaffDto>(await call('POST', `${BOP}/staff/BOP-0012/status`, token, { action: 'notice', lastWorkingDay: inDays(10) }));
    expect(st.status).toBe('notice');
    expect(ok<StaffDto>(await call('POST', `${BOP}/staff/BOP-0012/status`, token, { action: 'cancel_notice' })).status).toBe('active');
    ok(await call('POST', `${BOP}/staff/BOP-0012/status`, token, { action: 'notice', lastWorkingDay: inDays(5) }));
    getDb().staff.find((s) => s.id === 'BOP-0012')!.lastWorkingDay = inDays(-1);
    const after = await staffOne(token, 'BOP-0012');
    expect(after.status).toBe('left');
    expect(after.leftReason).toBe('Last working day passed');
  });

  it('shows what ends, then ends access, sessions, leadership roles and head posts at once', async () => {
    const principalToken = await principal();
    const sunil = await signIn('9825030005', (w) => w.roleKey === 'section_head');
    const impact = ok<LeaveImpactDto>(await call('GET', `${BOP}/staff/BOP-0018/leave-impact`, principalToken));
    expect(impact).toMatchObject({ appAccess: true, leadership: ['Section Head'], isPrincipal: false });
    const res = ok<StaffDto>(await call('POST', `${BOP}/staff/BOP-0018/status`, principalToken, { action: 'left', leftOn: today(), reason: 'Moved abroad' }));
    expect(res.status).toBe('left');
    expect(res.access).toBe('ended');
    expect(res.readOnlyReason).toMatch(/^Left on/);
    const db = getDb();
    const sunilPerson = db.staff.find((s) => s.id === 'BOP-0018')!.personId;
    expect(db.assignments.filter((a) => a.personId === sunilPerson && a.schoolId === 'sch_bop').every((a) => !!a.endsOn)).toBe(true);
    expect(db.leaders.find((l) => l.personId === sunilPerson)?.until).toBe(today());
    expect(code(await call('GET', `${BOP}/staff`, sunil))).not.toBe('OK');
  });

  it('refuses a leaving date before joining, in the future, and for the Principal', async () => {
    const token = await principal();
    expect(fields(await call('POST', `${BOP}/staff/BOP-0012/status`, token, { action: 'left', leftOn: '2010-01-01' })).leftOn).toBe('Cannot be before the joining date');
    expect(fields(await call('POST', `${BOP}/staff/BOP-0012/status`, token, { action: 'left', leftOn: inDays(3) })).leftOn).toBe('Use On notice for a later date');
    const res = await call('POST', `${BOP}/staff/BOP-0001/status`, token, { action: 'left', leftOn: today() });
    expect(code(res)).toBe('PRINCIPAL_CANNOT_LEAVE');
    expect(ok<LeaveImpactDto>(await call('GET', `${BOP}/staff/BOP-0001/leave-impact`, token)).isPrincipal).toBe(true);
  });

  it('lets the Principal or an Owner reinstate within 7 days, with an invite and without the roles', async () => {
    const token = await principal();
    const left = await staffOne(token, 'BOP-0063');
    expect(left.can.reinstate).toBe(true);
    expect(left.reinstateUntil).toBe(inDays(4));
    expect(code(await call('POST', `${BOP}/staff/BOP-0063/status`, await officer(), { action: 'reinstate' }))).toBe('NOT_ALLOWED');
    const back = ok<StaffDto>(await call('POST', `${BOP}/staff/BOP-0063/status`, token, { action: 'reinstate' }));
    expect(back.status).toBe('active');
    expect(back.access).not.toBe('ended');
    expect(back.leadership).toEqual([]);
    ok(await call('POST', `${BOP}/staff/BOP-0012/status`, await owner(), { action: 'left', leftOn: today() }));
    expect(ok<StaffDto>(await call('POST', `${BOP}/staff/BOP-0012/status`, await owner(), { action: 'reinstate' })).status).toBe('active');
  });

  it('does not reinstate after 7 days: the person is added again with a new record', async () => {
    const token = await principal();
    const old = await staffOne(token, 'BOP-0064');
    expect(old.can.reinstate).toBe(false);
    expect(code(await call('POST', `${BOP}/staff/BOP-0064/status`, token, { action: 'reinstate' }))).toBe('REINSTATE_OVER');
    const person = getDb().people.find((p) => p.id === old.personId)!;
    const clerk = (await options(token)).designations.find((d) => d.name === 'Office Clerk')!;
    const again = ok<StaffDto>(await call('POST', `${BOP}/staff`, token, await form(token, { name: person.name, mobile: person.mobile, designationId: clerk.id, departmentId: clerk.departmentId })));
    expect(again.id).not.toBe('BOP-0064');
    expect(again.personId).toBe(old.personId);
  });

  it('asks to reinstate instead of adding again inside the 7 days', async () => {
    const token = await principal();
    const left = await staffOne(token, 'BOP-0063');
    const person = getDb().people.find((p) => p.id === left.personId)!;
    const res = await call('POST', `${BOP}/staff`, token, await form(token, { name: person.name, mobile: person.mobile }));
    expect(code(res)).toBe('LEFT_RECENTLY');
  });

  it('limits invites to 3 a day', async () => {
    const token = await principal();
    const karan = 'BOP-0005'; // invited, has not accepted
    for (let i = 0; i < 3; i++) ok(await call('POST', `${BOP}/staff/${karan}/invite`, token));
    expect(code(await call('POST', `${BOP}/staff/${karan}/invite`, token))).toBe('INVITE_LIMIT');
    expect(code(await call('POST', `${BOP}/staff/BOP-0014/invite`, token))).toBe('ALREADY_ACTIVE');
  });
});

describe('documents and identity', () => {
  it('shows a missing police verification for a Driver, and clears it when one is added', async () => {
    const token = await hr();
    const docs = ok<StaffDocumentsDto>(await call('GET', `${BOP}/staff/BOP-0031/documents`, token));
    expect(docs.missing).toEqual({ type: 'police', designation: 'Driver' });
    const added = ok<StaffDocumentsDto>(await call('POST', `${BOP}/staff/BOP-0031/documents`, token, { type: 'police', fileName: 'police.pdf', size: 90_000, issuedOn: inDays(-10), validUntil: inDays(355) }));
    expect(added.missing).toBeNull();
    expect(added.items[0]?.status).toBe('ok');
    expect((await staffList(token, { q: 'BOP-0031' })).items[0]?.policeMissing).toBe(false);
  });

  it('marks a police verification Expiring in the last 30 days and Expired after the end date', async () => {
    const token = await hr();
    const doc = (days: number) => call('POST', `${BOP}/staff/BOP-0031/documents`, token, { type: 'police', fileName: 'p.pdf', size: 1, issuedOn: inDays(-300), validUntil: inDays(days) });
    expect(ok<StaffDocumentsDto>(await doc(12)).items[0]?.status).toBe('expiring');
    expect(ok<StaffDocumentsDto>(await doc(-2)).items[0]?.status).toBe('expired');
  });

  it('checks the file and the dates of a document', async () => {
    const token = await hr();
    const bad = await call('POST', `${BOP}/staff/BOP-0031/documents`, token, { type: 'police', fileName: 'p.xlsx', size: 10 });
    expect(fields(bad).fileName).toBe('PDF, JPG or PNG, up to 5 MB');
    expect(fields(bad).issuedOn).toBe('Enter the issue date');
    expect(fields(bad).validUntil).toBe('Enter the date it is valid until');
    expect(fields(await call('POST', `${BOP}/staff/BOP-0031/documents`, token, { type: 'other', fileName: 'x.pdf', size: 6 * 1024 * 1024 })).fileName).toBe('PDF, JPG or PNG, up to 5 MB');
  });

  it('deletes a document and logs it', async () => {
    const token = await hr();
    const docs = ok<StaffDocumentsDto>(await call('GET', `${BOP}/staff/BOP-0007/documents`, token));
    const first = docs.items[0]!;
    ok(await call('DELETE', `${BOP}/staff/BOP-0007/documents/${first.id}`, token));
    expect(getDb().events.some((e) => e.type === 'staff_document_deleted')).toBe(true);
  });

  it('keeps documents from the Vice Principal and a View only trustee, and shows people their own', async () => {
    expect(code(await call('GET', `${BOP}/staff/BOP-0031/documents`, await vice()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${BOP}/staff/BOP-0031/documents`, await approver()))).toBe('NOT_ALLOWED');
    const own = ok<StaffDocumentsDto>(await call('GET', `${BOP}/staff/BOP-0031/documents`, await driver()));
    expect(own.missing?.designation).toBe('Driver');
    expect(own.can).toEqual({ upload: false, remove: false });
    expect(code(await call('GET', `${BOP}/staff/BOP-0035/documents`, await driver()))).toBe('NOT_FOUND');
  });

  it('lets a person see only their own profile, as read-only, with a way to ask for a correction', async () => {
    const token = await teacher();
    const me = ok<StaffDto>(await call('GET', `${BOP}/staff/me`, token));
    expect(me.id).toBe('BOP-0014');
    expect(me.can).toMatchObject({ edit: false, askCorrection: true, identity: false, uploadDocuments: false });
    expect(code(await call('GET', `${BOP}/staff/BOP-0035`, token))).toBe('NOT_FOUND');
    expect(code(await call('POST', `${BOP}/staff/me/correction`, token, { message: 'no' }))).toBe('VALIDATION_ERROR');
    ok(await call('POST', `${BOP}/staff/me/correction`, token, { message: 'My qualification should read M.Sc., B.Ed.' }));
    expect(getDb().corrections).toHaveLength(1);
    expect(getDb().outbox.some((m) => /asked for a correction/.test(m.body))).toBe(true);
  });

  it('opens PAN and Aadhaar only for an Owner, the Principal, Office admin and HR, and logs each view', async () => {
    const token = await hr();
    const created = ok<StaffDto>(await call('POST', `${BOP}/staff`, token, await form(token, { pan: 'abcde1234f', aadhaarLast4: '4821', consent: true })));
    const view = ok<IdentityDto>(await call('GET', `${BOP}/staff/${created.id}/identity`, token));
    expect(view).toEqual({ pan: 'ABCDE1234F', aadhaarLast4: '4821' });
    expect(getDb().events.filter((e) => e.type === 'staff_identity_viewed')).toHaveLength(1);
    ok(await call('GET', `${BOP}/staff/${created.id}/identity`, await owner()));
    expect(code(await call('GET', `${BOP}/staff/${created.id}/identity`, await fullAccess()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${BOP}/staff/${created.id}/identity`, await vice()))).toBe('NOT_ALLOWED');
  });

  it('removes the saved PAN, Aadhaar and consent, logs who did it and keeps no numbers in the log', async () => {
    const token = await hr();
    const created = ok<StaffDto>(await call('POST', `${BOP}/staff`, token, await form(token, { pan: 'abcde1234f', aadhaarLast4: '4821', consent: true })));
    expect(code(await call('DELETE', `${BOP}/staff/${created.id}/identity`, await vice()))).toBe('NOT_ALLOWED');
    expect(code(await call('DELETE', `${BOP}/staff/${created.id}/identity`, await fullAccess()))).toBe('NOT_ALLOWED');
    const after = ok<StaffDto>(await call('DELETE', `${BOP}/staff/${created.id}/identity`, token));
    expect(after.identity).toMatchObject({ hasPan: false, hasAadhaar: false, panMasked: '', aadhaarMasked: '', consent: false });
    expect(ok<IdentityDto>(await call('GET', `${BOP}/staff/${created.id}/identity`, token))).toEqual({ pan: '', aadhaarLast4: '' });
    const removed = getDb().events.filter((e) => e.type === 'staff_identity_removed');
    expect(removed).toHaveLength(1);
    expect(JSON.stringify(removed)).not.toMatch(/ABCDE1234F|4821/);
    expect(code(await call('DELETE', `${BOP}/staff/${created.id}/identity`, token))).toBe('NO_IDENTITY');
  });

  it('does not remove the details of a person who has left', async () => {
    const token = await hr();
    const created = ok<StaffDto>(await call('POST', `${BOP}/staff`, token, await form(token, { pan: 'abcde1234f', consent: true })));
    ok(await call('POST', `${BOP}/staff/${created.id}/status`, token, { action: 'left', leftOn: today(), reason: 'Resigned' }));
    expect(code(await call('DELETE', `${BOP}/staff/${created.id}/identity`, token))).toBe('STAFF_LEFT');
  });
});

describe('import', () => {
  const row = (n: number, extra: Record<string, string> = {}) => ({ row: n, name: `Import Person ${String.fromCharCode(64 + n)}`, mobile: `98265000${String(n).padStart(2, '0')}`, email: '', designation: 'PRT Teacher', employmentType: 'Permanent', joiningDate: today(), gender: 'Female', dob: '1990-01-01', ...extra });

  it('checks each row and says what is wrong, then imports only the valid rows', async () => {
    const token = await hr();
    const rows = [
      row(2),
      row(3, { designation: 'Wizard' }),
      row(4, { mobile: '12345' }),
      row(5, { mobile: '9826500002' }), // same as row 2
      row(6, { mobile: '9825060002' }), // Suresh Rana
      row(7, { dob: '2015-01-01' }),
      row(8, { designation: 'Peon' }), // no app login: imported, no invite
    ];
    const check = ok<ImportCheckDto>(await call('POST', `${BOP}/staff/import/check`, token, { fileName: 'staff.csv', rows }));
    expect(check).toMatchObject({ total: 7, ok: 2, errors: 5 });
    const msg = (n: number) => check.rows.find((r) => r.row === n)?.message;
    expect(msg(3)).toBe('Designation not found in this school');
    expect(msg(4)).toBe('Enter a valid 10-digit mobile');
    expect(msg(5)).toBe('This mobile is repeated in the file');
    expect(msg(6)).toBe('Already used by Suresh Rana');
    expect(msg(7)).toBe('Must be at least 18 on the joining date');
    expect(getDb().staff.length).toBe(101);
    const done = ok<ImportResultDto>(await call('POST', `${BOP}/staff/import`, token, { fileName: 'staff.csv', rows }));
    expect(done).toEqual({ imported: 2, skipped: 5, invitesSent: 1 });
    const db = getDb();
    const peon = db.people.find((p) => p.mobile === '9826500008')!;
    expect(db.assignments.some((a) => a.personId === peon.id)).toBe(false);
    expect(peon.status).toBe('no_login');
  });

  it('refuses an empty file and more than 2,000 rows, and a role that cannot import', async () => {
    const token = await hr();
    expect(code(await call('POST', `${BOP}/staff/import/check`, token, { fileName: 'a.csv', rows: [] }))).toBe('VALIDATION_ERROR');
    const many = Array.from({ length: 2001 }, (_, i) => row(i + 2));
    expect(code(await call('POST', `${BOP}/staff/import/check`, token, { fileName: 'a.csv', rows: many }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', `${BOP}/staff/import/check`, await vice(), { fileName: 'a.csv', rows: [row(2)] }))).toBe('READ_ONLY');
  });
});

describe('flow 4 and flow 5 together', () => {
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

  it('loads the departments and designations with a new school, and the Principal becomes its first staff member heading Academic', async () => {
    const token = await owner();
    const school = ok<SchoolDto>(await call('POST', '/schools', token, NEW_SCHOOL));
    const s = ok<StructureDto>(await call('GET', `/schools/${school.id}/structure`, token));
    expect(s.departments.filter((d) => d.scope === 'school')).toHaveLength(14);
    expect(s.designations.filter((d) => d.template)).toHaveLength(67);
    expect(ok<StaffListDto>(await call('GET', `/schools/${school.id}/staff`, token)).total).toBe(0);
    ok(await call('POST', `/schools/${school.id}/principal`, token, { mode: 'existing', staffId: 'BOP-0012', name: '', mobile: '', effectiveDate: today() }));
    const list = ok<StaffListDto>(await call('GET', `/schools/${school.id}/staff`, token));
    expect(list.items.map((i) => [i.id, i.designation])).toEqual([['DPT-0001', 'Principal']]);
    expect(dept(ok<StructureDto>(await call('GET', `/schools/${school.id}/structure`, token)), 'Academic')?.head?.name).toBe('Rekha Joshi');
    expect(ok<SchoolDto>(await call('GET', `/schools/${school.id}`, token)).counts.staff).toBe(1);
  });

  it('passes Academic to the new Principal when the old one is replaced today', async () => {
    const token = await owner();
    ok(await call('POST', `${BOP}/principal/replace`, token, { mode: 'existing', staffId: 'BOP-0012', name: '', mobile: '', effectiveDate: today() }));
    const s = await structure(token);
    expect(dept(s, 'Academic')?.head?.name).toBe('Rekha Joshi');
  });

  it('counts staff from the directory, and a Principal cannot be listed as left while they lead', async () => {
    const token = await owner();
    expect(ok<SchoolDto>(await call('GET', `${BOP}`, token)).counts.staff).toBe(62);
    ok(await call('POST', `${BOP}/staff/BOP-0012/status`, token, { action: 'left', leftOn: today() }));
    expect(ok<SchoolDto>(await call('GET', `${BOP}`, token)).counts.staff).toBe(61);
  });

  it('stops changes while the subscription is stopped, but still shows the staff', async () => {
    const token = await owner();
    const principalToken = await principal();
    const body = await form(principalToken);
    const db = getDb();
    const sub = db.subscriptions.find((x) => x.schoolId === 'sch_bop')!;
    sub.paidAt = Date.now() - 400 * 86_400_000;
    sub.startsAt = Date.now() - 395 * 86_400_000;
    expect((await staffList(token)).total).toBe(62);
    expect(code(await call('POST', `${BOP}/staff`, principalToken, body))).toBe('PAYMENT_NEEDED');
  });
});

describe('login for a shared number, block and unblock', () => {
  const isha = () => getDb().staff.find((st) => getDb().people.find((p) => p.id === st.personId)?.mobile === '9825050001')?.id ?? '';
  const addShared = async (token: string, extra: Partial<StaffInput> = {}) =>
    ok<StaffDto>(await call('POST', `${BOP}/staff`, token, await form(token, { name: 'Bela Shah', mobile: '9826500009', sharedNumber: true, appAccess: 'none', ...extra })));

  it('a person added with a shared number has no login, and HR can give it later with their own number', async () => {
    const token = await hr();
    const added = await addShared(token);
    expect(added).toMatchObject({ sharedNumber: true, access: 'none', mobile: '9826500009' });
    expect(added.can).toMatchObject({ giveLogin: true, resendInvite: false });
    expect(getDb().people.find((p) => p.id === added.personId)?.mobile).toBe('');

    expect(code(await call('POST', `${BOP}/staff/${added.id}/login`, token, { mobile: '123' }))).toBe('VALIDATION_ERROR');
    expect(fields(await call('POST', `${BOP}/staff/${added.id}/login`, token, { mobile: '9825060002' })).mobile).toMatch(/Already used by/);

    const given = ok<StaffDto>(await call('POST', `${BOP}/staff/${added.id}/login`, token, { mobile: '98265 00010', email: 'bela@example.in' }));
    expect(given).toMatchObject({ sharedNumber: false, access: 'invited', mobile: '9826500010', email: 'bela@example.in' });
    expect(given.can).toMatchObject({ giveLogin: false, resendInvite: true });
    expect(getDb().outbox.some((m) => m.to === '9826500010' && /invited you/.test(m.body))).toBe(true);
    expect(getDb().events.some((e) => e.type === 'staff_login_given')).toBe(true);
    expect(code(await call('POST', `${BOP}/staff/${added.id}/login`, token, { mobile: '9826500011' }))).toBe('HAS_NUMBER');
  });

  it('refuses login for a designation without app login, for a person who left, and for roles that cannot edit staff', async () => {
    const token = await hr();
    const peon = await addShared(token, { designationId: designationId('Peon'), departmentId: getDb().designations.find((d) => d.id === designationId('Peon'))?.departmentId ?? '' });
    expect(peon.can.giveLogin).toBe(false);
    expect(code(await call('POST', `${BOP}/staff/${peon.id}/login`, token, { mobile: '9826500012' }))).toBe('NO_LOGIN');

    const added = await addShared(token, { mobile: '9826500013' });
    expect(code(await call('POST', `${BOP}/staff/${added.id}/login`, await vice(), { mobile: '9826500014' }))).toBe('READ_ONLY');
    ok(await call('POST', `${BOP}/staff/${added.id}/status`, token, { action: 'left', leftOn: today(), reason: 'Resigned' }));
    expect(code(await call('POST', `${BOP}/staff/${added.id}/login`, token, { mobile: '9826500014' }))).toBe('STAFF_LEFT');
  });

  it('lets the Principal, an Owner, Office admin and HR block a teacher, who is signed out and cannot sign in until unblocked', async () => {
    const id = isha();
    const tt = await teacher();
    expect(code(await call('GET', `${BOP}/staff/me`, tt))).toBe('OK');
    const token = await hr();
    expect(code(await call('POST', `${BOP}/staff/${id}/access`, token, { action: 'block' }))).toBe('VALIDATION_ERROR');
    const blocked = ok<StaffDto>(await call('POST', `${BOP}/staff/${id}/access`, token, { action: 'block', reason: 'Phone lost' }));
    expect(blocked).toMatchObject({ access: 'blocked', block: { reason: 'Phone lost' } });
    expect(blocked.can).toMatchObject({ blockAccess: false, unblockAccess: true });
    expect(code(await call('GET', `${BOP}/staff/me`, tt))).not.toBe('OK');
    await expect(teacher()).rejects.toThrow();
    expect(code(await call('POST', `${BOP}/staff/${id}/access`, token, { action: 'block', reason: 'Again' }))).toBe('ALREADY_BLOCKED');
    expect(getDb().events.some((e) => e.type === 'staff_access_blocked' && /Phone lost/.test(e.detail ?? ''))).toBe(true);
    expect((await staffList(token, { access: 'blocked' })).items.map((i) => i.id)).toEqual([id]);

    const back = ok<StaffDto>(await call('POST', `${BOP}/staff/${id}/access`, await principal(), { action: 'unblock' }));
    expect(back).toMatchObject({ access: 'active', block: null });
    await expect(teacher()).resolves.toBeTruthy();
    expect(code(await call('POST', `${BOP}/staff/${id}/access`, await principal(), { action: 'unblock' }))).toBe('NOT_BLOCKED');

    ok(await call('POST', `${BOP}/staff/${id}/access`, await owner(), { action: 'block', reason: 'Review' }));
    ok(await call('POST', `${BOP}/staff/${id}/access`, await officer(), { action: 'unblock' }));
  });

  it('keeps blocking to people with authority and never blocks leaders or yourself', async () => {
    const id = isha();
    expect(code(await call('POST', `${BOP}/staff/${id}/access`, await vice(), { action: 'block', reason: 'Not allowed' }))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${BOP}/staff/${id}/access`, await teacher(), { action: 'block', reason: 'Not allowed' }))).toBe('NOT_ALLOWED');
    const db = getDb();
    const kiran = db.staff.find((st) => db.people.find((p) => p.id === st.personId)?.mobile === '9825030001')?.id ?? '';
    expect(code(await call('POST', `${BOP}/staff/${kiran}/access`, await owner(), { action: 'block', reason: 'Not allowed' }))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${BOP}/staff/${kiran}/access`, await principal(), { action: 'block', reason: 'Not allowed' }))).toBe('NOT_ALLOWED');
    expect((await staffOne(await teacher(), 'me')).can).toMatchObject({ blockAccess: false, unblockAccess: false, giveLogin: false });
  });

  it('cannot block a person with no app access, and leaving clears a block', async () => {
    const token = await hr();
    const added = await addShared(token);
    expect(code(await call('POST', `${BOP}/staff/${added.id}/access`, token, { action: 'block', reason: 'No access' }))).toBe('NOT_ALLOWED');
    const id = isha();
    ok(await call('POST', `${BOP}/staff/${id}/access`, token, { action: 'block', reason: 'Review' }));
    ok(await call('POST', `${BOP}/staff/${id}/status`, token, { action: 'left', leftOn: today(), reason: 'Resigned' }));
    expect(await staffOne(token, id)).toMatchObject({ access: 'ended', block: null });
  });
});

describe('subjects a teacher can teach', () => {
  it('saves the chosen subjects of the school for a teaching designation and shows them back', async () => {
    const token = await owner();
    const opts = await options(token);
    expect(opts.subjects.length).toBeGreaterThan(10);
    const picks = opts.subjects.slice(0, 2);
    const made = ok<StaffDto>(await call('POST', `${BOP}/staff`, token, await form(token, { subjectIds: picks.map((s) => s.id) })));
    expect(made.subjects.map((s) => s.id).sort()).toEqual(picks.map((s) => s.id).sort());
    const changed = ok<StaffDto>(await call('PATCH', `${BOP}/staff/${made.id}`, token, await form(token, { subjectIds: [picks[0]!.id] })));
    expect(changed.subjects).toHaveLength(1);
  });

  it('rejects a subject of another school and ignores subjects for a designation that does not teach', async () => {
    const token = await owner();
    const other = getDb().subjects.find((s) => s.schoolId === 'sch_dst')?.id ?? '';
    expect(fields(await call('POST', `${BOP}/staff`, token, await form(token, { subjectIds: [other] }))).subjectIds).toBe('Choose subjects of this school');
    const o = await options(token);
    const clerk = o.designations.find((d) => !d.teaching);
    const made = ok<StaffDto>(
      await call('POST', `${BOP}/staff`, token, await form(token, { designationId: clerk?.id ?? '', departmentId: clerk?.departmentId ?? '', subjectIds: [o.subjects[0]!.id] })),
    );
    expect(made.subjects).toEqual([]);
  });
});
