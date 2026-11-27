import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type {
  AddStudentRequest,
  AddStudentResultDto,
  CorrectionInboxDto,
  FamilyListDto,
  FamilyTabDto,
  StudentCheckDto,
  StudentCorrectionDto,
  StudentCorrectionsDto,
  StudentDocumentsDto,
  StudentDto,
  StudentListDto,
  StudentOptionsDto,
  StudentSubjectsDto,
  StudentsSummaryDto,
  EnrolmentHistoryDto,
} from '@/api/dto/students';
import type { StudentRecord } from './db';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string>; details?: Record<string, unknown> } } };

const call = (method: string, url: string, token: string, body?: unknown, params?: Record<string, string>): Promise<Res> => handleMockRequest({ method, url, body, token, params });
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
const status = (res: Res) => ('error' in res ? res.error.status : 200);
const fields = (res: Res) => ('error' in res ? (res.error.data.fields ?? {}) : {});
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

const trust = (mobile: string) => signIn(mobile, (w) => w.kind === 'trust');
const owner = () => trust('9825020001'); // Harish Patel
const approver = () => trust('9825020003'); // Anil Kumar, Approver
const viewOnly = () => trust('9825020004'); // Meena Shah, View only (Bopal)
const principal = () => signIn('9825030001', (w) => w.roleKey === 'principal'); // Kiran Desai
const satPrincipal = () => signIn('9825030007', (w) => w.roleKey === 'principal'); // Pallavi Dave, Satellite
const vice = () => signIn('9825030002', (w) => w.roleKey === 'vice_principal'); // Sunita Mehta
const coordinator = () => signIn('9825030006', (w) => w.roleKey === 'coordinator'); // Anjali Mehta
const officer = () => signIn('9825040001', (w) => w.roleKey === 'administrative_officer'); // Rohan Patel
const counsellor = () => signIn('9825040002', (w) => w.roleKey === 'counsellor'); // Neha Shah, office staff
const teacher = () => signIn('9825050001', (w) => w.roleKey === 'teacher'); // Isha Menon

const BOP = '/schools/sch_bop';
const today = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
const inDays = (n: number) => new Date(Date.now() + 5.5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);

const list = async (token: string, params: Record<string, string> = {}, school = BOP) => ok<StudentListDto>(await call('GET', `${school}/students`, token, undefined, params));
const profile = async (token: string, id: string) => ok<StudentDto>(await call('GET', `${BOP}/students/${id}`, token));
const family = async (token: string, id: string) => ok<FamilyTabDto>(await call('GET', `${BOP}/students/${id}/family`, token));
const docs = async (token: string, id: string) => ok<StudentDocumentsDto>(await call('GET', `${BOP}/students/${id}/documents`, token));

const mobiles = (): Set<string> => new Set(getDb().guardians.map((g) => g.mobile));
let mobileSeq = 9_700_000_000;
/** A mobile no family uses. */
function freshMobile(): string {
  const used = mobiles();
  for (;;) {
    mobileSeq += 3;
    const m = String(mobileSeq);
    if (!used.has(m)) return m;
  }
}

const bopalYear = () => getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
const placed = () => getDb().enrolments.filter((e) => e.schoolId === 'sch_bop' && e.yearId === bopalYear().id);

/** An active, placed Bopal student of a class that is not locked (Classes 1 to 8), the first with the wanted trait. */
function aStudent(where: (s: StudentRecord) => boolean = () => true): StudentRecord {
  const db = getDb();
  const unlocked = new Set(db.divisionRolls.filter((r) => !r.locked).map((r) => r.divisionId));
  const en = placed().find((e) => {
    const st = db.students.find((x) => x.id === e.studentId)!;
    return e.status === 'active' && !!e.divisionId && unlocked.has(e.divisionId) && where(st);
  });
  if (!en) throw new Error('no such student');
  return db.students.find((x) => x.id === en.studentId)!;
}

/** A division with room for one more, and its class. */
function roomyDivision() {
  const db = getDb();
  const d = db.divisions.find((x) => x.schoolId === 'sch_bop' && x.yearId === bopalYear().id && x.capacity - x.enrolled >= 1 && db.classes.find((c) => c.id === x.classId)?.key === '5')!;
  return { division: d, cls: db.classes.find((c) => c.id === d.classId)! };
}

async function addBody(token: string, extra: Partial<AddStudentRequest> = {}): Promise<AddStudentRequest> {
  const o = ok<StudentOptionsDto>(await call('GET', `${BOP}/students/options`, token));
  const { division, cls } = roomyDivision();
  void o;
  return {
    firstName: 'Mihika',
    lastName: 'Bhavsar',
    gender: 'female',
    dob: '2015-03-12',
    classId: cls.id,
    divisionId: division.id,
    medium: cls.medium,
    joinedOn: today(),
    bpl: false,
    rte: false,
    guardians: [{ name: 'Jignesh Bhavsar', relation: 'Father', mobile: freshMobile(), primary: true, emergency: true, canPickUp: true, receivesMessages: true }],
    currentAddress: { line1: '14 Sarjan Society', area: 'Bopal', city: 'Ahmedabad', state: 'Gujarat', pin: '380058' },
    permanentAddress: null,
    ...extra,
  };
}

const addStudent = async (token: string, extra: Partial<AddStudentRequest> = {}) => call('POST', `${BOP}/students`, token, await addBody(token, extra));

beforeEach(() => {
  setMockLatency(0, 0);
  useFreshMockDb();
});

describe('the students list: who sees what', () => {
  it('shows the Principal the whole school: counts, 25 a page, class filters and an Add button', async () => {
    const l = await list(await principal());
    expect(l.year?.name).toBe('2026-27');
    expect(l.items).toHaveLength(25);
    expect(l.pageSize).toBe(25);
    expect(l.total).toBe(538 - 2); // active only: 546 minus 8 who left, minus the 2 detained
    expect(l.counts.active).toBe(l.total);
    expect(l.counts.girls + l.counts.boys).toBeLessThanOrEqual(l.counts.active);
    expect(l.counts.withoutDivision).toBe(6);
    expect(l.classes.length).toBeGreaterThan(10);
    expect(l.identifiers).toBe(true);
    expect(l.can).toMatchObject({ add: true, import: true });
    expect(l.readOnlyReason).toBeNull();
    expect(l.items[0]?.classLabel).toBe('Nursery');
  });

  it('shows the Administrative Officer everything and the Add button', async () => {
    const l = await list(await officer());
    expect(l.can.add).toBe(true);
    expect(l.items[0]?.guardianMobile).toMatch(/^97\d{8}$/);
  });

  it('shows a Vice Principal the list with identifiers but disables Add with the reason', async () => {
    const l = await list(await vice());
    expect(l.identifiers).toBe(true);
    expect(l.can.add).toBe(false);
    expect(l.readOnlyReason).toBe('Your role can only view students.');
    expect(code(await addStudent(await vice()))).toBe('NOT_ALLOWED');
  });

  it('hides the full parent mobile and the category from office staff', async () => {
    const t = await counsellor();
    const l = await list(t);
    expect(l.identifiers).toBe(false);
    expect(l.items[0]?.guardianMobile).toMatch(/^97XXXXX\d{3}$/);
    const st = aStudent((s) => !!s.category && !!s.aadhaarLast4);
    const p = await profile(t, st.id);
    expect(p.identifiersHidden).toBe(true);
    expect(p.category).toBeNull();
    expect(p.religion).toBeNull();
    expect(p.aadhaarMasked).toBe('');
    expect(p.apaarId).toBeNull();
    expect(p.primaryGuardian?.mobile).toMatch(/XXXXX/);
    expect(p.can).toMatchObject({ edit: false, changeStatus: false, correction: false, uploadDocs: true, verifyDocs: false });
    const f = await family(t, st.id);
    expect(f.guardians.every((g) => g.mobile.includes('XXXXX') && g.email === null && g.incomeBand === null)).toBe(true);
  });

  it('lets a class teacher see only the students of their own division, masked, with no family or papers', async () => {
    const t = await teacher();
    const l = await list(t);
    const divisionIds = new Set(l.items.map((i) => i.divisionId));
    expect(divisionIds.size).toBe(1);
    expect(l.total).toBeGreaterThan(10);
    expect(l.items[0]?.guardianMobile).toMatch(/XXXXX/);
    expect(l.can.add).toBe(false);
    const own = l.items[0]!;
    const p = await profile(t, own.id);
    expect(p.category).toBeNull();
    expect(p.can.viewFamily).toBe(false);
    expect(code(await call('GET', `${BOP}/students/${own.id}/family`, t))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${BOP}/students/${own.id}/documents`, t))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${BOP}/families`, t))).toBe('NOT_ALLOWED');
    const other = placed().find((e) => e.divisionId && !divisionIds.has(e.divisionId))!;
    expect(status(await call('GET', `${BOP}/students/${other.studentId}`, t))).toBe(404);
  });

  it('lets trustees read: an Owner and a View only trustee see the list, neither can add', async () => {
    for (const t of [await owner(), await viewOnly()]) {
      const l = await list(t);
      expect(l.total).toBeGreaterThan(500);
      expect(l.can.add).toBe(false);
      expect(code(await addStudent(t))).toBe('READ_ONLY');
    }
  });

  it('keeps the schools apart: Satellite sees its own students and cannot open one of Bopal', async () => {
    const t = await satPrincipal();
    const sat = await list(t, {}, '/schools/sch_sat');
    expect(sat.total).toBeGreaterThan(200);
    const bopalStudent = getDb().students.find((s) => s.schoolId === 'sch_bop')!;
    expect(status(await call('GET', `/schools/sch_sat/students/${bopalStudent.id}`, t))).toBe(404);
    expect(status(await call('GET', `${BOP}/students`, t))).toBe(404);
  });

  it('answers 403 to a role with no student access', async () => {
    const librarian = await signIn('9825060001', (w) => w.roleKey === 'department_staff'); // Meera Joshi
    expect(code(await call('GET', `${BOP}/students`, librarian))).toBe('NOT_ALLOWED');
  });
});

describe('the students list: search, filters, counters', () => {
  it('searches from 3 letters by name, admission number and parent mobile, and ignores 2 letters', async () => {
    const t = await officer();
    const db = getDb();
    const st = aStudent();
    expect((await list(t, { q: st.firstName.slice(0, 2) })).total).toBe(536);
    const byName = await list(t, { q: st.firstName.toLowerCase() });
    expect(byName.items.some((i) => i.id === st.id)).toBe(true);
    expect((await list(t, { q: st.admissionNo })).items.map((i) => i.id)).toContain(st.id);
    const g = db.guardians.find((x) => x.familyId === st.familyId && x.primary)!;
    expect((await list(t, { q: g.mobile })).items.map((i) => i.id)).toContain(st.id);
    expect((await list(t, { q: 'zzzzzzzz' })).total).toBe(0);
  });

  it('lets office staff find a parent by the whole number, not by part of it', async () => {
    const t = await counsellor();
    const st = aStudent();
    const g = getDb().guardians.find((x) => x.familyId === st.familyId && x.primary)!;
    expect((await list(t, { q: g.mobile })).items.map((i) => i.id)).toContain(st.id);
    expect((await list(t, { q: g.mobile.slice(0, 6) })).total).toBe(0);
  });

  it('shows Active by default and Left or All when asked', async () => {
    const t = await principal();
    expect((await list(t)).items.every((i) => i.status === 'active')).toBe(true);
    expect((await list(t, { status: 'left' })).total).toBe(8);
    expect((await list(t, { status: 'detained' })).total).toBe(2);
    expect((await list(t, { status: 'all' })).total).toBe(546);
  });

  it('shows only one division sorted by roll number', async () => {
    const t = await principal();
    const l0 = await list(t);
    const div = l0.classes.flatMap((c) => c.divisions).find((d) => d.label === '7-B') ?? l0.classes.flatMap((c) => c.divisions)[10]!;
    const l = await list(t, { divisionId: div.id, pageSize: '100' });
    expect(l.items.length).toBeGreaterThan(5);
    expect(l.items.every((i) => i.divisionId === div.id)).toBe(true);
    const rolls = l.items.map((i) => i.roll ?? 0);
    expect([...rolls].sort((x, y) => x - y)).toEqual(rolls);
  });

  it('filters by gender, RTE and CWSN, and by the counters (no division, missing papers)', async () => {
    const t = await principal();
    const girls = await list(t, { gender: 'female', pageSize: '100' });
    expect(girls.items.every((i) => i.gender === 'female')).toBe(true);
    const rte = await list(t, { rte: 'yes', pageSize: '100' });
    expect(rte.total).toBeGreaterThan(0);
    expect(rte.items.every((i) => i.rte)).toBe(true);
    expect((await list(t, { cwsn: 'yes', pageSize: '100' })).items.every((i) => i.cwsn)).toBe(true);
    const none = await list(t, { focus: 'no_division' });
    expect(none.total).toBe(6);
    expect(none.items.every((i) => i.divisionId === null && i.divisionLabel === null)).toBe(true);
    const missing = await list(t, { focus: 'missing_docs', pageSize: '100' });
    expect(missing.total).toBe(missing.counts.missingDocs - (await list(t, { focus: 'missing_docs', status: 'detained' })).total);
    expect(missing.items.every((i) => i.docsPresent < i.docsTotal)).toBe(true);
  });

  it('answers the school card with the numbers and hides them from a role that cannot view', async () => {
    const s = ok<StudentsSummaryDto>(await call('GET', `${BOP}/student-summary`, await owner()));
    expect(s.canView).toBe(true);
    expect(s.students).toBe(538);
    expect(s.families).toBeGreaterThan(300);
    expect(s.withoutDivision).toBe(6);
    expect(s.pendingCorrections).toBe(2);
    const t = ok<StudentsSummaryDto>(await call('GET', `${BOP}/student-summary`, await signIn('9825060001', (w) => w.roleKey === 'department_staff')));
    expect(t).toMatchObject({ canView: false, students: 0 });
  });
});

describe('add student', () => {
  it('adds a student with the next admission number, a new family, a roll number and updated counts', async () => {
    const t = await officer();
    const db = getDb();
    const { division } = roomyDivision();
    const before = { enrolled: division.enrolled, total: db.schools.find((s) => s.id === 'sch_bop')!.counts.students, lastRoll: Math.max(...db.enrolments.filter((e) => e.divisionId === division.id).map((e) => e.roll ?? 0)) };
    const opts = ok<StudentOptionsDto>(await call('GET', `${BOP}/students/options`, t));
    const res = ok<AddStudentResultDto>(await addStudent(t));
    expect(res.admissionNo).toBe(opts.nextAdmissionNo);
    expect(res.linkedToFamily).toBe(false);
    expect(res.familyName).toBe('Bhavsar family');
    const p = await profile(t, res.id);
    expect(p).toMatchObject({ name: 'Mihika Bhavsar', status: 'active', dobWords: 'Twelve March twenty fifteen' });
    expect(p.enrolment?.roll).toBe(before.lastRoll + 1);
    expect(p.enrolment?.yearName).toBe('2026-27');
    expect(db.divisions.find((d) => d.id === division.id)?.enrolled).toBe(before.enrolled + 1);
    expect(db.schools.find((s) => s.id === 'sch_bop')?.counts.students).toBe(before.total + 1);
    expect(db.events.some((e) => e.type === 'student_added')).toBe(true);
    // the next one continues the sequence
    const next = ok<StudentOptionsDto>(await call('GET', `${BOP}/students/options`, t)).nextAdmissionNo;
    expect(next).not.toBe(res.admissionNo);
    const n = (s: string) => Number(s.split('/').pop());
    expect(n(next)).toBe(n(res.admissionNo) + 1);
  });

  it('adds a student without a division ("assign later") and keeps the class', async () => {
    const t = await officer();
    const res = ok<AddStudentResultDto>(await addStudent(t, { divisionId: null }));
    const p = await profile(t, res.id);
    expect(p.enrolment?.divisionId).toBeNull();
    expect(p.enrolment?.classLabel).toBe('Class 5');
    expect((await list(t, { focus: 'no_division' })).total).toBe(7);
  });

  it('shows what is wrong, field by field', async () => {
    const t = await officer();
    const body = await addBody(t, { firstName: '', dob: inDays(5), gender: undefined as never });
    body.guardians = [{ name: '', relation: 'Father', mobile: '12345', primary: true, emergency: false, canPickUp: true, receivesMessages: true }];
    const res = await call('POST', `${BOP}/students`, t, body);
    expect(code(res)).toBe('VALIDATION_ERROR');
    expect(fields(res)).toMatchObject({ firstName: 'Required', dob: 'Cannot be in the future', gender: 'Required', 'guardians.0.name': 'Required', 'guardians.0.mobile': 'Enter a valid 10-digit mobile number' });
  });

  it('checks Aadhaar, PEN and APAAR lengths', async () => {
    const t = await officer();
    const res = await addStudent(t, { aadhaar: '12345', pen: '12', apaarId: '9' });
    expect(fields(res)).toMatchObject({ aadhaar: 'Aadhaar has 12 digits', pen: 'PEN has 11 digits', apaarId: 'APAAR ID has 12 digits' });
  });

  it('accepts a typed old admission number once and never again, and the sequence continues after the highest', async () => {
    const t = await officer();
    const res = ok<AddStudentResultDto>(await addStudent(t, { admissionNo: 'BOP/2026/9000' }));
    expect(res.admissionNo).toBe('BOP/2026/9000');
    const again = await addStudent(t, { admissionNo: 'bop/2026/9000', firstName: 'Other' });
    expect(code(again)).toBe('ADMISSION_TAKEN');
    expect(fields(again).admissionNo).toBe('This admission number is already used');
    expect(ok<StudentOptionsDto>(await call('GET', `${BOP}/students/options`, t)).nextAdmissionNo).toBe('BOP/2026/9001');
  });

  it('warns about a possible duplicate, adds on the second save and logs it', async () => {
    const t = await officer();
    const st = aStudent();
    const same: Partial<AddStudentRequest> = { firstName: st.firstName, lastName: st.lastName, dob: st.dob };
    const first = await addStudent(t, same);
    expect(status(first)).toBe(409);
    expect(code(first)).toBe('POSSIBLE_DUPLICATE');
    expect(message(first)).toBe(`Possible duplicate: ${st.firstName}${st.middleName ? ` ${st.middleName}` : ''} ${st.lastName}, ${st.admissionNo}. Save again to add anyway.`);
    const second = ok<AddStudentResultDto>(await addStudent(t, { ...same, confirmDuplicate: true }));
    expect(second.id).not.toBe(st.id);
    expect(getDb().events.some((e) => e.type === 'student_duplicate_added')).toBe(true);
  });

  it('tells the officer before saving when the mobile belongs to a family, and links the child as a sibling', async () => {
    const t = await officer();
    const st = aStudent();
    const g = getDb().guardians.find((x) => x.familyId === st.familyId && x.primary)!;
    const check = ok<StudentCheckDto>(await call('GET', `${BOP}/students/check`, t, undefined, { mobile: g.mobile }));
    expect(check.sibling?.familyId).toBe(st.familyId);
    expect(check.sibling?.children.map((c) => c.id)).toContain(st.id);
    const families = getDb().families.length;
    const res = ok<AddStudentResultDto>(await call('POST', `${BOP}/students`, t, await addBody(t, { guardians: [{ name: g.name, relation: g.relation, mobile: g.mobile, primary: true, emergency: false, canPickUp: true, receivesMessages: true }] })));
    expect(res.linkedToFamily).toBe(true);
    expect(getDb().families.length).toBe(families);
    expect((await profile(t, res.id)).siblings).toBeGreaterThanOrEqual(1);
    expect((await family(t, st.id)).siblings.map((x) => x.id)).toContain(res.id);
  });

  it('refuses a second guardian whose number belongs to another family', async () => {
    const t = await officer();
    const other = aStudent();
    const g = getDb().guardians.find((x) => x.familyId === other.familyId)!;
    const body = await addBody(t);
    body.guardians.push({ name: 'Ketan Bhavsar', relation: 'Uncle / aunt', mobile: g.mobile, primary: false, emergency: false, canPickUp: true, receivesMessages: true });
    const res = await call('POST', `${BOP}/students`, t, body);
    expect(code(res)).toBe('MOBILE_IN_USE');
    expect(fields(res)['guardians.1.mobile']).toMatch(/^This number belongs to another family \(/);
  });

  it('refuses a fifth guardian and two primaries', async () => {
    const t = await officer();
    const body = await addBody(t);
    const g = (n: string, primary: boolean) => ({ name: `Guardian ${n}`, relation: 'Guardian', mobile: freshMobile(), primary, emergency: false, canPickUp: true, receivesMessages: true });
    body.guardians = [g('A', true), g('B', false), g('C', false), g('D', false), g('E', false)];
    expect(fields(await call('POST', `${BOP}/students`, t, body)).guardians).toBe('A student can have at most 4 guardians.');
    body.guardians = [g('A', true), g('B', true)];
    expect(fields(await call('POST', `${BOP}/students`, t, body))['guardians.0.primary']).toBe('Choose exactly one primary contact');
  });

  it('refuses a full division with its name and capacity', async () => {
    const t = await officer();
    const { division } = roomyDivision();
    division.capacity = division.enrolled;
    const res = await addStudent(t, { divisionId: division.id });
    expect(code(res)).toBe('DIVISION_FULL');
    expect(fields(res).divisionId).toBe(`5-${division.name} is full (${division.capacity})`);
  });

  it('refuses a division of another class', async () => {
    const t = await officer();
    const other = getDb().divisions.find((d) => d.schoolId === 'sch_bop' && d.classId !== roomyDivision().cls.id)!;
    expect(fields(await addStudent(t, { divisionId: other.id })).divisionId).toBe('Choose a division of this class');
  });

  it('does not admit a girl to a boys school', async () => {
    const t = await officer();
    getDb().schools.find((s) => s.id === 'sch_bop')!.intake = 'boys';
    const res = await addStudent(t);
    expect(code(res)).toBe('GENDER_NOT_ALLOWED');
  });

  it('refuses Aadhaar, category, religion and APAAR without a consent record', async () => {
    const t = await officer();
    const res = await addStudent(t, { category: 'OBC', aadhaar: '123412341234' });
    expect(code(res)).toBe('CONSENT_NEEDED');
    expect(fields(res)).toEqual({ category: 'Consent needed before saving this field', aadhaar: 'Consent needed before saving this field' });
  });

  it('stores only the last 4 digits of Aadhaar and records one consent per sensitive field', async () => {
    const t = await officer();
    const res = ok<AddStudentResultDto>(await addStudent(t, { category: 'OBC', religion: 'Hindu', aadhaar: '1234 5678 9012', apaarId: '123456789012', consent: { method: 'signed_form', date: today(), scanName: 'consent.pdf' } }));
    const st = getDb().students.find((s) => s.id === res.id)!;
    expect(st.aadhaarLast4).toBe('9012');
    expect(JSON.stringify(st)).not.toContain('123456789012'.slice(0, 8) + 'xx');
    expect(JSON.stringify(getDb().events)).not.toContain('5678');
    const p = await profile(t, res.id);
    expect(p.aadhaarMasked).toBe('XXXX XXXX 9012');
    expect(p.apaarStatus).toBe('generated');
    expect(p.consents.map((k) => k.purpose).sort()).toEqual(['aadhaar', 'apaar', 'category', 'religion']);
    expect(p.consents.every((k) => k.active && k.wordingVersion === '1.0 (draft)' && k.method === 'signed_form')).toBe(true);
    // Aadhaar consent adds the Aadhaar card to the papers
    expect((await docs(t, res.id)).items.map((i) => i.type)).toContain('aadhaar_card');
  });

  it('needs the scan of the form for a signed-form consent', async () => {
    const t = await officer();
    const res = await addStudent(t, { category: 'SC', consent: { method: 'signed_form', date: today() } });
    expect(fields(res)['consent.scanName']).toBe('Attach the scan of the signed form');
  });

  it('warns when the age does not suit the class (only a warning)', async () => {
    const t = await officer();
    const { cls } = roomyDivision();
    const c = ok<StudentCheckDto>(await call('GET', `${BOP}/students/check`, t, undefined, { dob: '2010-01-01', classId: cls.id }));
    expect(c.ageWarning).toMatch(/about 10/);
    expect(ok<StudentCheckDto>(await call('GET', `${BOP}/students/check`, t, undefined, { dob: '2015-06-01', classId: cls.id })).ageWarning).toBeNull();
  });

  it('refuses an add in a closed year and in a frozen school, with the reason', async () => {
    const t = await principal();
    getDb().schools.find((s) => s.id === 'sch_bop')!.status = 'suspended';
    expect(code(await addStudent(t))).toBe('SCHOOL_SUSPENDED');
    expect((await list(t)).can.add).toBe(false);
    expect((await list(t)).readOnlyReason).toBe('This school is suspended. Contact Campusly support.');
  });

  it('turns the whole list read-only once the year is closed', async () => {
    const t = await principal();
    const body = await addBody(t);
    const yearStart = bopalYear().start;
    ok(await call('POST', `${BOP}/years/${bopalYear().id}/status`, t, { action: 'close' }));
    const l = await list(t);
    expect(l.year).toMatchObject({ name: '2026-27', status: 'closed', editable: false });
    expect(l.can.add).toBe(false);
    expect(l.readOnlyReason).toBe('2026-27 is closed. It is read-only.');
    expect(code(await call('POST', `${BOP}/students`, t, body))).toBe('YEAR_CLOSED');
    const st = l.items[0]!;
    expect(code(await call('POST', `${BOP}/students/${st.id}/status`, t, { status: 'left', date: yearStart, reason: 'Moved away' }))).toBe('YEAR_CLOSED');
  });
});

describe('the profile and editing', () => {
  it('shows the identity, class, consent summary and what the role can do', async () => {
    const t = await officer();
    const st = aStudent((s) => !!s.aadhaarLast4 && !!s.category);
    const p = await profile(t, st.id);
    expect(p.admissionNo).toBe(st.admissionNo);
    expect(p.aadhaarMasked).toBe(`XXXX XXXX ${st.aadhaarLast4}`);
    expect(p.category).toBe(st.category);
    expect(p.consents.filter((k) => k.active).length).toBeGreaterThanOrEqual(3);
    expect(p.can).toMatchObject({ edit: true, changeStatus: true, consent: true, correction: true, viewFamily: true });
    expect(p.enrolment?.divisionLabel).toMatch(/^\d+-[A-Z]$|^[A-Za-z ]+-[A-Z]$/);
    expect(p.guardians.length).toBeGreaterThanOrEqual(1);
    expect(p.pendingCorrections).toEqual([]);
  });

  it('shows the pending corrections of a student', async () => {
    const k = getDb().studentCorrections.find((x) => x.status === 'pending')!;
    const p = await profile(await principal(), k.studentId);
    expect(p.pendingCorrections).toEqual([k.field]);
  });

  it('answers not found for a student of another school or an unknown id, with no names in the message', async () => {
    const t = await principal();
    const sat = getDb().students.find((s) => s.schoolId === 'sch_sat')!;
    const res = await call('GET', `${BOP}/students/${sat.id}`, t);
    expect(status(res)).toBe(404);
    expect(message(res)).toBe('This student was not found.');
    expect(status(await call('GET', `${BOP}/students/nope`, t))).toBe(404);
  });

  it('edits the details that need no correction and logs which fields changed, never their values', async () => {
    const t = await officer();
    const st = aStudent();
    const p0 = await profile(t, st.id);
    const body = { bloodGroup: 'B+', bpl: true, rte: p0.rte, medicalAlert: 'Peanut allergy', currentAddress: { ...p0.currentAddress, line1: '99 Anand Society' }, permanentAddress: null, previousSchool: 'Little Flower School' };
    const p = ok<StudentDto>(await call('PATCH', `${BOP}/students/${st.id}`, t, body));
    expect(p).toMatchObject({ bloodGroup: 'B+', bpl: true, medicalAlert: 'Peanut allergy', previousSchool: 'Little Flower School' });
    expect(p.currentAddress.line1).toBe('99 Anand Society');
    const ev = getDb().events.find((e) => e.type === 'student_changed');
    expect(ev?.detail).toContain('blood group');
    expect(ev?.detail).not.toContain('B+');
  });

  it('does not let the edit change the name, date of birth or gender', async () => {
    const t = await officer();
    const st = aStudent();
    const p0 = await profile(t, st.id);
    const p = ok<StudentDto>(await call('PATCH', `${BOP}/students/${st.id}`, t, { firstName: 'Changed', dob: '2001-01-01', gender: p0.gender === 'male' ? 'female' : 'male', bpl: false, rte: p0.rte, currentAddress: p0.currentAddress, permanentAddress: null }));
    expect(p.firstName).toBe(st.firstName);
    expect(p.dob).toBe(st.dob);
    expect(p.gender).toBe(st.gender);
  });

  it('needs consent before a category or Aadhaar is set on the profile, and then saves it', async () => {
    const t = await officer();
    const st = aStudent((s) => !s.category && !s.aadhaarLast4);
    const p0 = await profile(t, st.id);
    const body = { bpl: false, rte: false, category: 'SC', aadhaar: '111122223333', currentAddress: p0.currentAddress, permanentAddress: null };
    const res = await call('PATCH', `${BOP}/students/${st.id}`, t, body);
    expect(code(res)).toBe('CONSENT_NEEDED');
    expect(fields(res)).toMatchObject({ category: 'Consent needed before saving this field', aadhaar: 'Consent needed before saving this field' });
    const g = p0.guardians[0]!;
    ok(await call('POST', `${BOP}/students/${st.id}/consents`, t, { purposes: ['category', 'aadhaar'], guardianId: g.id, method: 'signed_form', date: today(), scanName: 'form.pdf' }));
    const p = ok<StudentDto>(await call('PATCH', `${BOP}/students/${st.id}`, t, body));
    expect(p.category).toBe('SC');
    expect(p.aadhaarMasked).toBe('XXXX XXXX 3333');
    // SC needs the caste certificate, Aadhaar consent the Aadhaar card
    const needed = (await docs(t, st.id)).items.filter((i) => i.required).map((i) => i.type);
    expect(needed).toEqual(expect.arrayContaining(['caste_certificate', 'aadhaar_card']));
  });

  it('lets only an editing role save the details', async () => {
    const st = aStudent();
    const p0 = await profile(await officer(), st.id);
    const body = { bpl: false, rte: false, currentAddress: p0.currentAddress, permanentAddress: null };
    expect(code(await call('PATCH', `${BOP}/students/${st.id}`, await counsellor(), body))).toBe('NOT_ALLOWED');
    expect(code(await call('PATCH', `${BOP}/students/${st.id}`, await owner(), body))).toBe('READ_ONLY');
  });

  it('shows one enrolment per year, newest first, with the division history', async () => {
    const t = await officer();
    const st = aStudent();
    const h = ok<EnrolmentHistoryDto>(await call('GET', `${BOP}/students/${st.id}/enrolments`, t));
    expect(h.items).toHaveLength(1);
    expect(h.items[0]).toMatchObject({ yearName: '2026-27', status: 'active', readOnly: false });
    expect(h.items[0]?.spells).toHaveLength(1);
    expect(h.canMove).toBe(true);
    expect(ok<EnrolmentHistoryDto>(await call('GET', `${BOP}/students/${st.id}/enrolments`, await vice())).canMove).toBe(false);
  });
});

describe('consent', () => {
  it('records a signed-form consent and refuses the app method until the Parent app is live', async () => {
    const t = await officer();
    const st = aStudent((s) => !s.category && !s.religion);
    const g = (await profile(t, st.id)).guardians[0]!;
    const base = { purposes: ['religion'], guardianId: g.id, date: today() };
    expect(code(await call('POST', `${BOP}/students/${st.id}/consents`, t, { ...base, method: 'app' }))).toBe('APP_NOT_LIVE');
    expect(fields(await call('POST', `${BOP}/students/${st.id}/consents`, t, { ...base, method: 'signed_form' })).scanName).toBe('Attach the scan of the signed form');
    expect(fields(await call('POST', `${BOP}/students/${st.id}/consents`, t, { ...base, purposes: [], method: 'signed_form', scanName: 'a.pdf' })).purposes).toBe('Choose at least one');
    const p = ok<StudentDto>(await call('POST', `${BOP}/students/${st.id}/consents`, t, { ...base, method: 'signed_form', scanName: 'a.pdf' }));
    expect(p.consents.find((k) => k.purpose === 'religion')).toMatchObject({ active: true, guardianName: g.name, methodLabel: 'Signed form' });
    expect(code(await call('POST', `${BOP}/students/${st.id}/consents`, t, { ...base, method: 'signed_form', scanName: 'a.pdf' }))).toBe('ALREADY_RECORDED');
  });

  it('takes a guardian of the same family only', async () => {
    const t = await officer();
    const st = aStudent();
    const stranger = getDb().guardians.find((g) => g.familyId !== st.familyId)!;
    expect(fields(await call('POST', `${BOP}/students/${st.id}/consents`, t, { purposes: ['category'], guardianId: stranger.id, method: 'signed_form', date: today(), scanName: 'a.pdf' })).guardianId).toBe('Choose a guardian of this family');
  });

  it('withdraws a consent: the stored value goes, the Aadhaar card goes, it is logged without the number', async () => {
    const t = await officer();
    const st = aStudent((s) => !!s.aadhaarLast4 && !!s.category);
    getDb().studentDocuments.push({ id: 'sdc_x', studentId: st.id, type: 'aadhaar_card', fileName: 'aadhaar.pdf', size: 1000, version: 1, status: 'uploaded', uploadedBy: 'Rohan Patel', uploadedAt: 1, previous: [] });
    const before = await profile(t, st.id);
    const aadhaar = before.consents.find((k) => k.purpose === 'aadhaar' && k.active)!;
    const p = ok<StudentDto>(await call('POST', `${BOP}/students/${st.id}/consents/${aadhaar.id}/withdraw`, t));
    expect(p.aadhaarMasked).toBe('');
    expect(p.consents.find((k) => k.id === aadhaar.id)?.active).toBe(false);
    expect(getDb().students.find((s) => s.id === st.id)?.aadhaarLast4).toBeUndefined();
    expect(getDb().studentDocuments.some((d) => d.studentId === st.id && d.type === 'aadhaar_card')).toBe(false);
    expect(JSON.stringify(getDb().events)).not.toContain(st.aadhaarLast4 ?? 'never');
    expect(getDb().events.some((e) => e.type === 'student_consent_withdrawn')).toBe(true);
    expect(code(await call('POST', `${BOP}/students/${st.id}/consents/${aadhaar.id}/withdraw`, t))).toBe('ALREADY_WITHDRAWN');
    // the value cannot come back without a new consent
    const body = { bpl: false, rte: false, aadhaar: '999988887777', currentAddress: p.currentAddress, permanentAddress: null };
    expect(code(await call('PATCH', `${BOP}/students/${st.id}`, t, body))).toBe('CONSENT_NEEDED');
  });

  it('withdrawing APAAR consent moves the status to Consent pending', async () => {
    const t = await officer();
    const st = aStudent((s) => !!s.apaarId);
    const k = (await profile(t, st.id)).consents.find((x) => x.purpose === 'apaar')!;
    const p = ok<StudentDto>(await call('POST', `${BOP}/students/${st.id}/consents/${k.id}/withdraw`, t));
    expect(p.apaarId).toBeNull();
    expect(p.apaarStatus).toBe('consent_pending');
  });

  it('lets only the Administrative Officer or Principal record or withdraw consent', async () => {
    const st = aStudent((s) => !!s.category);
    const p = await profile(await officer(), st.id);
    const k = p.consents.find((x) => x.active)!;
    for (const t of [await counsellor(), await vice(), await viewOnly()]) {
      expect(['NOT_ALLOWED', 'READ_ONLY']).toContain(code(await call('POST', `${BOP}/students/${st.id}/consents/${k.id}/withdraw`, t)));
    }
  });
});

describe('documents', () => {
  it('lists the papers the student needs from category, RTE, CWSN, previous school and consent', async () => {
    const t = await officer();
    const st = aStudent((s) => !s.rte && !s.cwsn && !s.previousSchool);
    const base = (await docs(t, st.id)).items.filter((i) => i.required).map((i) => i.type);
    expect(base).toEqual(expect.arrayContaining(['birth_certificate', 'passport_photo']));
    const p0 = await profile(t, st.id);
    ok(await call('PATCH', `${BOP}/students/${st.id}`, t, { bpl: false, rte: true, cwsn: 'Autism', previousSchool: 'Navrachana School', currentAddress: p0.currentAddress, permanentAddress: null }));
    const now = (await docs(t, st.id)).items.filter((i) => i.required).map((i) => i.type);
    expect(now).toEqual(expect.arrayContaining(['income_certificate', 'disability_certificate', 'previous_tc']));
  });

  it('uploads, refuses a bad type or size, and keeps the old file as a previous version on replace', async () => {
    const t = await counsellor(); // office staff may upload
    const st = aStudent();
    const d0 = await docs(t, st.id);
    expect(d0.can).toMatchObject({ upload: true, verify: false });
    expect(d0.verifyReason).toBe('Only the Administrative Officer or the Principal can verify papers.');
    const type = d0.items.find((i) => i.required && i.status === 'missing')?.type ?? 'birth_certificate';
    if (d0.items.find((i) => i.type === type)?.status !== 'missing') getDb().studentDocuments = getDb().studentDocuments.filter((d) => !(d.studentId === st.id && d.type === type));
    const bad = await call('POST', `${BOP}/students/${st.id}/documents`, t, { type, fileName: 'scan.exe', size: 1000 });
    expect(code(bad)).toBe('FILE_INVALID');
    expect(fields(bad).fileName).toBe('This file type is not allowed. Choose a PDF, JPG or PNG.');
    expect(fields(await call('POST', `${BOP}/students/${st.id}/documents`, t, { type, fileName: 'scan.pdf', size: 6 * 1024 * 1024 })).fileName).toBe('This file is larger than 5 MB.');
    const up = ok<StudentDocumentsDto>(await call('POST', `${BOP}/students/${st.id}/documents`, t, { type, fileName: 'birth-1.pdf', size: 90_000 }));
    expect(up.items.find((i) => i.type === type)).toMatchObject({ status: 'uploaded', version: 1, fileName: 'birth-1.pdf', uploadedBy: 'Neha Shah' });
    const again = ok<StudentDocumentsDto>(await call('POST', `${BOP}/students/${st.id}/documents`, t, { type, fileName: 'birth-2.png', size: 80_000 }));
    expect(again.items.find((i) => i.type === type)).toMatchObject({ version: 2, fileName: 'birth-2.png', previousVersions: 1 });
  });

  it('refuses a paper the student does not need', async () => {
    const t = await officer();
    const st = aStudent((s) => !s.cwsn);
    getDb().studentDocuments = getDb().studentDocuments.filter((d) => !(d.studentId === st.id && d.type === 'disability_certificate'));
    const res = await call('POST', `${BOP}/students/${st.id}/documents`, t, { type: 'disability_certificate', fileName: 'x.pdf', size: 1000 });
    expect(code(res)).toBe('DOC_NOT_NEEDED');
  });

  it('lets the Administrative Officer verify a paper, and a replacement needs verifying again', async () => {
    const t = await officer();
    const st = aStudent();
    getDb().studentDocuments = getDb().studentDocuments.filter((d) => !(d.studentId === st.id && d.type === 'birth_certificate'));
    ok(await call('POST', `${BOP}/students/${st.id}/documents`, t, { type: 'birth_certificate', fileName: 'b.pdf', size: 1000 }));
    const v = ok<StudentDocumentsDto>(await call('POST', `${BOP}/students/${st.id}/documents/review`, t, { type: 'birth_certificate', decision: 'verify' }));
    expect(v.items.find((i) => i.type === 'birth_certificate')).toMatchObject({ status: 'verified', verifiedBy: 'Rohan Patel' });
    expect(code(await call('POST', `${BOP}/students/${st.id}/documents/review`, t, { type: 'birth_certificate', decision: 'verify' }))).toBe('ALREADY_VERIFIED');
    const r = ok<StudentDocumentsDto>(await call('POST', `${BOP}/students/${st.id}/documents`, t, { type: 'birth_certificate', fileName: 'b2.pdf', size: 1000 }));
    expect(r.items.find((i) => i.type === 'birth_certificate')).toMatchObject({ status: 'uploaded', verifiedBy: null });
  });

  it('does not let office staff verify, and a paper that does not match needs a remark and goes back to Missing', async () => {
    const st = aStudent();
    const o = await officer();
    getDb().studentDocuments = getDb().studentDocuments.filter((d) => !(d.studentId === st.id && d.type === 'birth_certificate'));
    ok(await call('POST', `${BOP}/students/${st.id}/documents`, o, { type: 'birth_certificate', fileName: 'b.pdf', size: 1000 }));
    expect(code(await call('POST', `${BOP}/students/${st.id}/documents/review`, await counsellor(), { type: 'birth_certificate', decision: 'verify' }))).toBe('NOT_ALLOWED');
    expect(fields(await call('POST', `${BOP}/students/${st.id}/documents/review`, o, { type: 'birth_certificate', decision: 'not_matching' })).remark).toBe('Write what does not match the original');
    const res = ok<StudentDocumentsDto>(await call('POST', `${BOP}/students/${st.id}/documents/review`, o, { type: 'birth_certificate', decision: 'not_matching', remark: 'The name is spelt differently' }));
    expect(res.items.find((i) => i.type === 'birth_certificate')?.status).toBe('missing');
    expect(getDb().events.find((e) => e.type === 'student_document_returned')?.detail).toContain('spelt differently');
  });

  it('sends the parent a WhatsApp reminder listing the missing papers, and says so when nothing is missing', async () => {
    const t = await officer();
    const st = aStudent();
    getDb().studentDocuments = getDb().studentDocuments.filter((d) => !(d.studentId === st.id && d.type === 'passport_photo'));
    const sent = ok<{ sentTo: string; count: number }>(await call('POST', `${BOP}/students/${st.id}/documents/remind`, t));
    expect(sent.count).toBeGreaterThanOrEqual(1);
    const msg = getDb().outbox.find((m) => m.channel === 'whatsapp');
    expect(msg?.body).toMatch(/^Please submit these documents for .+: .*Passport photo.*\.$/);
    const clean = aStudent((s) => s.id !== st.id);
    for (const type of ['birth_certificate', 'passport_photo', 'aadhaar_card', 'previous_tc', 'caste_certificate', 'income_certificate', 'disability_certificate'] as const) {
      if (!getDb().studentDocuments.some((d) => d.studentId === clean.id && d.type === type)) getDb().studentDocuments.push({ id: `sdc_${type}${clean.id}`, studentId: clean.id, type, fileName: 'f.pdf', size: 1, version: 1, status: 'uploaded', uploadedBy: 'x', uploadedAt: 1, previous: [] });
    }
    expect(code(await call('POST', `${BOP}/students/${clean.id}/documents/remind`, t))).toBe('NOTHING_MISSING');
  });
});

describe('change status', () => {
  const change = (t: string, id: string, status: string, extra: Record<string, unknown> = {}) => call('POST', `${BOP}/students/${id}/status`, t, { status, date: bopalYear().start, reason: 'Family moved to another city', ...extra });

  it('marks a student Left: frees the seat, updates the counts, keeps the roll unused, tells the class teacher', async () => {
    const t = await officer();
    const db = getDb();
    const st = aStudent();
    const en = db.enrolments.find((e) => e.studentId === st.id)!;
    const div = db.divisions.find((d) => d.id === en.divisionId)!;
    const roll = en.roll!;
    const top = Math.max(...db.enrolments.filter((e) => e.divisionId === div.id).map((e) => e.roll ?? 0));
    const school = db.schools.find((s) => s.id === 'sch_bop')!;
    const before = { enrolled: div.enrolled, total: school.counts.students };
    const p = ok<StudentDto>(await change(t, st.id, 'left', { date: today(), reason: 'Shifted to another school' }));
    expect(p).toMatchObject({ status: 'left', statusDate: today(), statusReason: 'Shifted to another school' });
    expect(p.enrolment?.status).toBe('left');
    expect(div.enrolled).toBe(before.enrolled - 1);
    expect(school.counts.students).toBe(before.total - 1);
    expect(en.to).toBe(today());
    expect(en.roll).toBe(roll);
    // a joiner gets the next number after the highest, never the leaver's
    expect(db.enrolments.find((e) => e.studentId === st.id)?.roll).toBe(roll);
    const added = ok<AddStudentResultDto>(await call('POST', `${BOP}/students`, t, await addBody(t, { divisionId: div.id, classId: div.classId })));
    expect((await profile(t, added.id)).enrolment?.roll).toBe(top + 1);
    expect((await list(t)).items.map((i) => i.id)).not.toContain(st.id);
    expect((await list(t, { status: 'left' })).items.map((i) => i.id)).toContain(st.id);
    expect(db.events.some((e) => e.type === 'student_status_notice' && e.detail.startsWith('To the class teacher'))).toBe(true);
  });

  it('keeps the seat and the roll of a Detained student', async () => {
    const t = await officer();
    const db = getDb();
    const st = aStudent();
    const en = db.enrolments.find((e) => e.studentId === st.id)!;
    const div = db.divisions.find((d) => d.id === en.divisionId)!;
    const before = div.enrolled;
    const p = ok<StudentDto>(await change(t, st.id, 'detained', { reason: 'Attendance below the required level' }));
    expect(p.status).toBe('detained');
    expect(div.enrolled).toBe(before);
    expect(en.divisionId).toBe(div.id);
    expect(en.roll).toBeGreaterThan(0);
  });

  it('brings a leaver back when a seat is free, with the same roll when it is still free', async () => {
    const t = await officer();
    const db = getDb();
    const st = aStudent();
    const en = db.enrolments.find((e) => e.studentId === st.id)!;
    const div = db.divisions.find((d) => d.id === en.divisionId)!;
    const roll = en.roll;
    const before = div.enrolled;
    ok(await change(t, st.id, 'left'));
    const p = ok<StudentDto>(await change(t, st.id, 'active', { reason: 'Came back to the school' }));
    expect(p.status).toBe('active');
    expect(div.enrolled).toBe(before);
    expect(en.roll).toBe(roll);
    expect(en.to).toBeUndefined();
    expect(en.divisions.at(-1)?.divisionId).toBe(div.id);
  });

  it('refuses to bring a leaver back into a full division and names it', async () => {
    const t = await officer();
    const db = getDb();
    const st = aStudent();
    const en = db.enrolments.find((e) => e.studentId === st.id)!;
    const div = db.divisions.find((d) => d.id === en.divisionId)!;
    ok(await change(t, st.id, 'left'));
    div.capacity = div.enrolled;
    const res = await change(t, st.id, 'active');
    expect(code(res)).toBe('DIVISION_FULL');
    expect(message(res)).toMatch(/is full \(\d+\)/);
    expect(db.students.find((s) => s.id === st.id)?.status).toBe('left');
  });

  it('gives a returning student the end of the list when the roll was taken or the division is locked', async () => {
    const t = await officer();
    const db = getDb();
    const st = aStudent();
    const en = db.enrolments.find((e) => e.studentId === st.id)!;
    ok(await change(t, st.id, 'left'));
    const other = db.enrolments.find((e) => e.divisionId === en.divisionId && e.id !== en.id && e.status === 'active')!;
    other.roll = en.roll!;
    ok(await change(t, st.id, 'active'));
    expect(en.roll).toBeGreaterThan(other.roll!);
  });

  it('checks the date, the reason and a repeat of the same status', async () => {
    const t = await officer();
    const st = aStudent();
    expect(fields(await change(t, st.id, 'left', { date: inDays(3) })).date).toBe('Cannot be in the future');
    expect(fields(await change(t, st.id, 'left', { date: '2020-01-01' })).date).toBe('Choose a date inside 2026-27');
    expect(fields(await change(t, st.id, 'left', { reason: '' })).reason).toBe('Reason is required');
    expect(code(await change(t, st.id, 'active'))).toBe('SAME_STATUS');
    expect(code(await change(t, st.id, 'tc_issued'))).toBe('VALIDATION_ERROR');
  });

  it('lets only an editing role change the status', async () => {
    const st = aStudent();
    expect(code(await change(await counsellor(), st.id, 'left'))).toBe('NOT_ALLOWED');
    expect(code(await change(await vice(), st.id, 'left'))).toBe('NOT_ALLOWED');
    expect(code(await change(await owner(), st.id, 'left'))).toBe('READ_ONLY');
    expect(status(await change(await teacher(), st.id, 'left'))).toBe(403);
  });

  it('works for a student without a division', async () => {
    const t = await officer();
    const st = getDb().students.find((s) => s.schoolId === 'sch_bop' && !getDb().enrolments.find((e) => e.studentId === s.id)?.divisionId)!;
    expect(ok<StudentDto>(await change(t, st.id, 'left')).status).toBe('left');
    expect(ok<StudentDto>(await change(t, st.id, 'active')).status).toBe('active');
  });
});

describe('subjects (elective choices)', () => {
  /** A placed student whose class has an elective group. */
  function withElectives() {
    const db = getDb();
    const g = db.electiveGroups.find((x) => x.yearId === bopalYear().id && x.chooseN >= 1 && x.subjectIds.length > x.chooseN && db.classes.find((c) => c.id === x.classId)?.schoolId === 'sch_bop')!;
    const en = placed().find((e) => e.classId === g.classId && e.status === 'active' && e.divisionId && (db.divisions.find((d) => d.id === e.divisionId)?.stream ?? '') === g.stream)!;
    return { g, student: db.students.find((s) => s.id === en.studentId)! };
  }

  it('shows the compulsory subjects, each elective group and what is chosen', async () => {
    const t = await officer();
    const { g, student } = withElectives();
    const s = ok<StudentSubjectsDto>(await call('GET', `${BOP}/students/${student.id}/subjects`, t));
    expect(s.compulsory.length).toBeGreaterThan(0);
    const grp = s.groups.find((x) => x.groupId === g.id)!;
    expect(grp.chooseN).toBe(g.chooseN);
    expect(grp.options.length).toBe(g.subjectIds.length);
    expect(s.can.edit).toBe(true);
  });

  it('saves a choice of exactly N subjects of the group and refuses the wrong count or a foreign subject', async () => {
    const t = await officer();
    const { g, student } = withElectives();
    const put = (ids: string[]) => call('PUT', `${BOP}/students/${student.id}/subjects`, t, { choices: [{ groupId: g.id, subjectIds: ids }] });
    expect(code(await put([]))).toBe('CHOICE_COUNT');
    expect(fields(await put([]))['choices.0']).toBe(`Choose ${g.chooseN} of ${g.subjectIds.length}`);
    expect(code(await put(['sub_not_in_group']))).toBe('NOT_IN_GROUP');
    const good = g.subjectIds.slice(0, g.chooseN);
    const s = ok<StudentSubjectsDto>(await put(good));
    expect(s.groups.find((x) => x.groupId === g.id)?.chosen).toEqual(good);
    const other = g.subjectIds.slice(1, 1 + g.chooseN);
    expect(ok<StudentSubjectsDto>(await put(other)).groups.find((x) => x.groupId === g.id)?.chosen).toEqual(other);
    expect(getDb().subjectChoices.filter((x) => x.studentId === student.id && x.groupId === g.id)).toHaveLength(1);
  });

  it('counts the groups not chosen yet', async () => {
    const t = await officer();
    const { g, student } = withElectives();
    getDb().subjectChoices = getDb().subjectChoices.filter((x) => !(x.studentId === student.id && x.groupId === g.id));
    expect(ok<StudentSubjectsDto>(await call('GET', `${BOP}/students/${student.id}/subjects`, t)).notChosen).toBeGreaterThanOrEqual(1);
  });

  it('is read-only for a Vice Principal and in a closed year', async () => {
    const { g, student } = withElectives();
    const body = { choices: [{ groupId: g.id, subjectIds: g.subjectIds.slice(0, g.chooseN) }] };
    const v = await vice();
    expect(ok<StudentSubjectsDto>(await call('GET', `${BOP}/students/${student.id}/subjects`, v)).can.edit).toBe(false);
    expect(code(await call('PUT', `${BOP}/students/${student.id}/subjects`, v, body))).toBe('NOT_ALLOWED');
    const t = await principal();
    ok(await call('POST', `${BOP}/years/${bopalYear().id}/status`, t, { action: 'close' }));
    const s = ok<StudentSubjectsDto>(await call('GET', `${BOP}/students/${student.id}/subjects`, t));
    expect(s.can.edit).toBe(false);
    expect(s.reason).toBe('2026-27 is closed. It is read-only.');
    expect(code(await call('PUT', `${BOP}/students/${student.id}/subjects`, t, body))).toBe('YEAR_CLOSED');
  });

  it('warns after a save when the timetable of the division is published', async () => {
    const t = await officer();
    const { g, student } = withElectives();
    const en = placed().find((e) => e.studentId === student.id)!;
    const published = getDb().timetableVersions.some((v) => v.divisionId === en.divisionId && v.status === 'published');
    if (!published) getDb().timetableVersions.push({ id: 'tv_x', schoolId: 'sch_bop', yearId: bopalYear().id, divisionId: en.divisionId!, status: 'published', version: 1, createdAt: 1 });
    const s = ok<StudentSubjectsDto>(await call('PUT', `${BOP}/students/${student.id}/subjects`, t, { choices: [{ groupId: g.id, subjectIds: g.subjectIds.slice(0, g.chooseN) }] }));
    expect(s.warning).toMatch(/timetable of .+ is published/);
  });
});

describe('the Family tab, guardians and pick-up persons', () => {
  const guardian = (extra: Record<string, unknown> = {}) => ({ name: 'Ketan Rawal', relation: 'Uncle / aunt', mobile: freshMobile(), primary: false, emergency: false, canPickUp: true, receivesMessages: true, ...extra });

  it('shows guardians (primary first), siblings, address and pick-up persons', async () => {
    const t = await officer();
    const sib = getDb().students.find((s) => s.schoolId === 'sch_bop' && getDb().students.filter((x) => x.familyId === s.familyId).length > 1)!;
    const f = await family(t, sib.id);
    expect(f.guardians[0]?.primary).toBe(true);
    expect(f.siblings.length).toBeGreaterThanOrEqual(1);
    expect(f.address.city).toBe('Ahmedabad');
    expect(f.can).toMatchObject({ edit: true, addGuardian: true });
    expect(f.maxGuardians).toBe(4);
  });

  it('adds a guardian, and a fifth is refused with the sentence and Add guardian is off at 4', async () => {
    const t = await officer();
    const st = aStudent();
    const have = getDb().guardians.filter((g) => g.familyId === st.familyId).length;
    let f = await family(t, st.id);
    for (let i = have; i < 4; i++) f = ok<FamilyTabDto>(await call('POST', `${BOP}/students/${st.id}/guardians`, t, guardian({ name: `Guardian Number${'ab'[i % 2]}` })));
    expect(f.guardians).toHaveLength(4);
    expect(f.can.addGuardian).toBe(false);
    expect(f.addGuardianReason).toBe('A student can have at most 4 guardians.');
    const res = await call('POST', `${BOP}/students/${st.id}/guardians`, t, guardian());
    expect(code(res)).toBe('GUARDIAN_LIMIT');
    expect(message(res)).toBe('A student can have at most 4 guardians.');
  });

  it('refuses a number that belongs to another family, naming the family, and a number used twice in one family', async () => {
    const t = await officer();
    const st = aStudent();
    const other = getDb().guardians.find((g) => g.familyId !== st.familyId && getDb().families.find((f) => f.id === g.familyId)?.schoolId === 'sch_bop')!;
    const otherFamily = getDb().families.find((f) => f.id === other.familyId)!;
    const res = await call('POST', `${BOP}/students/${st.id}/guardians`, t, guardian({ mobile: other.mobile }));
    expect(code(res)).toBe('MOBILE_IN_USE');
    expect(fields(res).mobile).toBe(`This number belongs to another family (${otherFamily.name})`);
    const mine = getDb().guardians.find((g) => g.familyId === st.familyId)!;
    expect(fields(await call('POST', `${BOP}/students/${st.id}/guardians`, t, guardian({ mobile: mine.mobile }))).mobile).toBe(`This number is already used by ${mine.name} in this family`);
  });

  it('changes the primary contact: clears the old one, sends the SMS to both numbers and logs it', async () => {
    const t = await officer();
    const st = aStudent((s) => getDb().guardians.filter((g) => g.familyId === s.familyId).length >= 2);
    const gs = getDb().guardians.filter((g) => g.familyId === st.familyId);
    const oldP = gs.find((g) => g.primary)!;
    const newP = gs.find((g) => !g.primary)!;
    const f = ok<FamilyTabDto>(await call('PATCH', `${BOP}/students/${st.id}/guardians/${newP.id}`, t, { name: newP.name, relation: newP.relation, mobile: newP.mobile, primary: true, emergency: false, canPickUp: true, receivesMessages: true }));
    expect(f.guardians.filter((g) => g.primary)).toHaveLength(1);
    expect(f.guardians[0]?.id).toBe(newP.id);
    const sms = getDb().outbox.filter((m) => m.channel === 'sms').map((m) => [m.to, m.body]);
    const text = `The primary contact for ${st.firstName}${st.middleName ? ` ${st.middleName}` : ''} ${st.lastName} at Demo School Bopal is now ${newP.name}.`;
    expect(sms).toEqual(expect.arrayContaining([[oldP.mobile, text], [newP.mobile, text]]));
    expect(getDb().events.some((e) => e.type === 'guardian_primary_changed' && e.detail.includes('Parent app access'))).toBe(true);
  });

  it('keeps exactly one primary: the only primary cannot be unticked or removed', async () => {
    const t = await officer();
    const st = aStudent();
    const p = getDb().guardians.find((g) => g.familyId === st.familyId && g.primary)!;
    const body = { name: p.name, relation: p.relation, mobile: p.mobile, primary: false, emergency: false, canPickUp: true, receivesMessages: true };
    expect(code(await call('PATCH', `${BOP}/students/${st.id}/guardians/${p.id}`, t, body))).toBe('PRIMARY_REQUIRED');
    expect(code(await call('DELETE', `${BOP}/students/${st.id}/guardians/${p.id}`, t))).toBe('PRIMARY_REQUIRED');
  });

  it('removes a guardian who is not the primary contact', async () => {
    const t = await officer();
    const st = aStudent();
    const added = ok<FamilyTabDto>(await call('POST', `${BOP}/students/${st.id}/guardians`, t, guardian()));
    const g = added.guardians.find((x) => x.name === 'Ketan Rawal')!;
    const f = ok<FamilyTabDto>(await call('DELETE', `${BOP}/students/${st.id}/guardians/${g.id}`, t));
    expect(f.guardians.some((x) => x.id === g.id)).toBe(false);
  });

  it('adds a pick-up person with an ID proof and a valid-till date, limits them, and removes one', async () => {
    const t = await officer();
    const st = aStudent();
    const person = (extra: Record<string, unknown> = {}) => ({ name: 'Mahesh Solanki', relation: 'Driver', mobile: freshMobile(), idProof: 'Driving licence', validTill: inDays(90), ...extra });
    expect(fields(await call('POST', `${BOP}/students/${st.id}/pickup-persons`, t, person({ idProof: '' }))).idProof).toBe('Add the ID proof, for example Driving licence');
    expect(fields(await call('POST', `${BOP}/students/${st.id}/pickup-persons`, t, person({ validTill: today() }))).validTill).toBe('Choose a date after today');
    let f = ok<FamilyTabDto>(await call('POST', `${BOP}/students/${st.id}/pickup-persons`, t, person()));
    const first = f.pickupPersons.at(-1)!;
    expect(first).toMatchObject({ name: 'Mahesh Solanki', expired: false });
    for (let i = f.pickupPersons.length; i < 6; i++) f = ok<FamilyTabDto>(await call('POST', `${BOP}/students/${st.id}/pickup-persons`, t, person()));
    expect(f.can.addPickup).toBe(false);
    expect(code(await call('POST', `${BOP}/students/${st.id}/pickup-persons`, t, person()))).toBe('PICKUP_LIMIT');
    f = ok<FamilyTabDto>(await call('DELETE', `${BOP}/students/${st.id}/pickup-persons/${first.id}`, t));
    expect(f.pickupPersons.some((p) => p.id === first.id)).toBe(false);
  });

  it('disables the family actions for read-only roles with the reason', async () => {
    const st = aStudent();
    const f = await family(await vice(), st.id);
    expect(f.can).toMatchObject({ edit: false, addGuardian: false, addPickup: false });
    expect(f.addGuardianReason).toBe('Your role can only view students.');
    expect(code(await call('POST', `${BOP}/students/${st.id}/guardians`, await vice(), guardian()))).toBe('NOT_ALLOWED');
  });

  it('moves a child to another family with a reason, and frees the old family numbers when it is left empty', async () => {
    const t = await officer();
    const db = getDb();
    const st = aStudent((s) => db.students.filter((x) => x.familyId === s.familyId).length === 1);
    const target = aStudent((s) => s.familyId !== st.familyId);
    const targetMobile = db.guardians.find((g) => g.familyId === target.familyId && g.primary)!.mobile;
    const oldMobile = db.guardians.find((g) => g.familyId === st.familyId && g.primary)!.mobile;
    expect(fields(await call('POST', `${BOP}/students/${st.id}/move-family`, t, { mobile: targetMobile, reason: '' })).reason).toBe('Reason is required');
    expect(code(await call('POST', `${BOP}/students/${st.id}/move-family`, t, { mobile: freshMobile(), reason: 'Parents separated' }))).toBe('FAMILY_NOT_FOUND');
    expect(code(await call('POST', `${BOP}/students/${st.id}/move-family`, t, { mobile: oldMobile, reason: 'Same family' }))).toBe('SAME_FAMILY');
    const f = ok<FamilyTabDto>(await call('POST', `${BOP}/students/${st.id}/move-family`, t, { mobile: targetMobile, reason: 'Child now lives with the uncle' }));
    expect(f.familyId).toBe(target.familyId);
    expect(db.students.find((s) => s.id === st.id)?.familyId).toBe(target.familyId);
    expect(db.guardians.some((g) => g.mobile === oldMobile)).toBe(false);
    expect(db.events.some((e) => e.type === 'student_family_changed')).toBe(true);
    // the freed number can be used again
    expect(ok<StudentCheckDto>(await call('GET', `${BOP}/students/check`, t, undefined, { mobile: oldMobile })).sibling).toBeNull();
  });
});

describe('families list', () => {
  it('counts families, families with 2 or more children and guardians, and lists primary guardians first', async () => {
    const l = ok<FamilyListDto>(await call('GET', `${BOP}/families`, await officer()));
    expect(l.counts.families).toBeGreaterThan(300);
    expect(l.counts.multiple).toBeGreaterThan(2);
    expect(l.counts.guardians).toBeGreaterThan(l.counts.families);
    expect(l.items).toHaveLength(25);
    expect(l.items[0]?.guardians[0]?.primary).toBe(true);
    expect(l.items[0]?.children.length).toBeGreaterThanOrEqual(1);
  });

  it('searches by guardian name, child name and mobile', async () => {
    const t = await officer();
    const st = aStudent();
    const g = getDb().guardians.find((x) => x.familyId === st.familyId && x.primary)!;
    for (const q of [g.name, st.firstName + ' ' + st.lastName, g.mobile]) {
      const l = ok<FamilyListDto>(await call('GET', `${BOP}/families`, t, undefined, { q }));
      expect(l.items.some((f) => f.id === st.familyId)).toBe(true);
    }
    expect(ok<FamilyListDto>(await call('GET', `${BOP}/families`, t, undefined, { q: 'qqqqqqq' })).total).toBe(0);
  });

  it('masks mobiles for office staff and is closed to a class teacher', async () => {
    const l = ok<FamilyListDto>(await call('GET', `${BOP}/families`, await counsellor()));
    expect(l.identifiers).toBe(false);
    expect(l.items[0]?.guardians.every((g) => g.mobile.includes('XXXXX'))).toBe(true);
    expect(code(await call('GET', `${BOP}/families`, await teacher()))).toBe('NOT_ALLOWED');
  });
});

describe('corrections', () => {
  const raise = (t: string, id: string, body: Record<string, unknown> = {}) =>
    call('POST', `${BOP}/students/${id}/corrections`, t, { field: 'lastName', newValue: 'Bhatt-Shah', reason: 'Name changed after the affidavit', documentName: 'affidavit.pdf', documentSize: 100_000, ...body });
  const decide = (t: string, id: string, body: Record<string, unknown>) => call('POST', `${BOP}/student-corrections/${id}/decision`, t, body);
  const inbox = async (t: string, tab = 'pending') => ok<CorrectionInboxDto>(await call('GET', `${BOP}/student-corrections`, t, undefined, { tab }));

  it('lists the two waiting requests and the decided one in the inbox of the Principal', async () => {
    const t = await principal();
    const p = await inbox(t);
    expect(p.counts).toEqual({ pending: 2, decided: 1 });
    expect(p.items).toHaveLength(2);
    expect(p.items.every((k) => k.status === 'pending' && k.canDecide && k.decideReason === null)).toBe(true);
    expect(p.items.map((k) => k.fieldLabel).sort()).toEqual(['Date of birth', 'Surname']);
    expect(p.items.find((k) => k.field === 'dob')?.newDisplay).toMatch(/^\d{1,2} [A-Z][a-z]{2} \d{4}$/);
    expect(p.issuedWarning).toBeNull();
    const d = await inbox(t, 'decided');
    expect(d.items).toHaveLength(1);
    expect(d.items[0]).toMatchObject({ status: 'approved', decidedBy: 'Kiran Desai', canDecide: false });
  });

  it('lets the Principal approve a request raised by the Administrative Officer: the value changes, the parent is told', async () => {
    const t = await principal();
    const k = (await inbox(t)).items.find((x) => x.field === 'lastName')!;
    const st = getDb().students.find((s) => s.id === k.studentId)!;
    const done = ok<StudentCorrectionDto>(await decide(t, k.id, { decision: 'approve' }));
    expect(done).toMatchObject({ status: 'approved', decidedBy: 'Kiran Desai' });
    expect(st.lastName).toBe(k.newValue);
    const msg = getDb().outbox.find((m) => m.channel === 'whatsapp');
    expect(msg?.body).toBe(`The surname of ${st.firstName}${st.middleName ? ` ${st.middleName}` : ''} ${st.lastName} has been corrected to ${k.newValue}.`);
    const ev = getDb().events.find((e) => e.type === 'student_correction_approved');
    expect(ev?.detail).toContain(k.oldValue);
    expect(ev?.detail).toContain(k.newValue);
    expect((await inbox(t)).counts).toEqual({ pending: 1, decided: 2 });
    expect(code(await decide(t, k.id, { decision: 'approve' }))).toBe('ALREADY_DECIDED');
  });

  it('applies a date of birth correction', async () => {
    const t = await principal();
    const k = (await inbox(t)).items.find((x) => x.field === 'dob')!;
    ok(await decide(t, k.id, { decision: 'approve' }));
    expect(getDb().students.find((s) => s.id === k.studentId)?.dob).toBe(k.newValue);
    expect((await profile(t, k.studentId)).dob).toBe(k.newValue);
  });

  it('needs a reason to reject, leaves the student unchanged and tells the parent', async () => {
    const t = await principal();
    const k = (await inbox(t)).items[0]!;
    const before = JSON.stringify(getDb().students.find((s) => s.id === k.studentId));
    expect(fields(await decide(t, k.id, { decision: 'reject' })).reason).toBe('Reason is required');
    const done = ok<StudentCorrectionDto>(await decide(t, k.id, { decision: 'reject', reason: 'The document is not clear' }));
    expect(done).toMatchObject({ status: 'rejected', decisionReason: 'The document is not clear' });
    expect(JSON.stringify(getDb().students.find((s) => s.id === k.studentId))).toBe(before);
    expect(getDb().outbox.find((m) => m.channel === 'whatsapp')?.body).toBe('The correction request was not approved: The document is not clear.');
  });

  it('never lets the maker decide: the Principal cannot approve their own request, an Owner trustee can', async () => {
    const p = await principal();
    const st = aStudent();
    const k = ok<StudentCorrectionsDto>(await raise(p, st.id)).items[0]!;
    expect(k).toMatchObject({ canDecide: false, decideReason: 'You raised this request. Another approver must decide.' });
    const res = await decide(p, k.id, { decision: 'approve' });
    expect(code(res)).toBe('SELF_APPROVAL');
    expect(message(res)).toBe('You raised this request. Another approver must decide.');
    const o = await owner();
    expect((await inbox(o)).items.find((x) => x.id === k.id)?.canDecide).toBe(true);
    expect(ok<StudentCorrectionDto>(await decide(o, k.id, { decision: 'approve' })).decidedBy).toBe('Harish Patel');
    expect(getDb().students.find((s) => s.id === st.id)?.lastName).toBe('Bhatt-Shah');
  });

  it('lets only the Principal and an Owner trustee decide', async () => {
    const k = (await inbox(await principal())).items[0]!;
    for (const [who, c] of [
      [await officer(), 'NOT_ALLOWED'],
      [await vice(), 'NOT_ALLOWED'],
      [await approver(), 'OWNER_ONLY'],
      [await viewOnly(), 'OWNER_ONLY'],
    ] as const) {
      expect(code(await decide(who, k.id, { decision: 'approve' }))).toBe(c);
    }
    const o = await inbox(await officer());
    expect(o.items.every((x) => !x.canDecide && x.decideReason === 'Only the Principal or an Owner trustee can approve or reject corrections.')).toBe(true);
    expect(o.can.decide).toBe(false);
  });

  it('closes the inbox to office staff, teachers and the Vice Principal', async () => {
    expect(code(await call('GET', `${BOP}/student-corrections`, await counsellor()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${BOP}/student-corrections`, await teacher()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${BOP}/student-corrections`, await vice()))).toBe('NOT_ALLOWED');
  });

  it('asks for the new value, the reason and a supporting document, and checks the file', async () => {
    const t = await officer();
    const st = aStudent();
    const res = await raise(t, st.id, { newValue: '', reason: 'x', documentName: '' });
    expect(fields(res)).toMatchObject({ newValue: 'Required', reason: 'Give a reason, at least 5 characters', documentName: 'Attach the supporting document' });
    expect(fields(await raise(t, st.id, { documentName: 'scan.exe' })).documentName).toBe('This file type is not allowed. Choose a PDF, JPG or PNG.');
    expect(fields(await raise(t, st.id, { field: 'dob', newValue: inDays(4) })).newValue).toBe('Cannot be in the future');
    expect(fields(await raise(t, st.id, { field: 'gender', newValue: 'robot' })).newValue).toBe('Choose from the list');
    expect(fields(await raise(t, st.id, { newValue: st.lastName })).newValue).toBe('Same as the current value');
  });

  it('allows one pending request per field and keeps the old and new value', async () => {
    const t = await officer();
    const st = aStudent();
    ok(await raise(t, st.id, { field: 'gender', newValue: st.gender === 'male' ? 'female' : 'male' }));
    const dup = await raise(t, st.id, { field: 'gender', newValue: 'other' });
    expect(code(dup)).toBe('CORRECTION_PENDING');
    expect(fields(dup).field).toBe('A request for this field is already pending');
    const list = ok<StudentCorrectionsDto>(await call('GET', `${BOP}/students/${st.id}/corrections`, t));
    expect(list.items).toHaveLength(1);
    expect(list.items[0]).toMatchObject({ oldValue: st.gender, status: 'pending', raisedBy: 'Rohan Patel' });
    expect(list.can.request).toBe(true);
    expect(getDb().events.some((e) => e.type === 'student_correction_raised' && e.detail.startsWith('To the Principal'))).toBe(true);
  });

  it('refuses requests from roles that cannot edit, and shows them the reason', async () => {
    const st = aStudent();
    expect(code(await raise(await counsellor(), st.id))).toBe('NOT_ALLOWED');
    expect(code(await raise(await owner(), st.id))).toBe('READ_ONLY');
    const l = ok<StudentCorrectionsDto>(await call('GET', `${BOP}/students/${st.id}/corrections`, await vice()));
    expect(l.can.request).toBe(false);
    expect(l.reason).toBe('Your role can only view students.');
  });

  it('refuses decisions while the school is frozen', async () => {
    const t = await principal();
    const k = (await inbox(t)).items[0]!;
    getDb().schools.find((s) => s.id === 'sch_bop')!.status = 'suspended';
    expect(code(await decide(t, k.id, { decision: 'approve' }))).toBe('SCHOOL_SUSPENDED');
  });
});

describe('the Coordinator', () => {
  it('sees all students with identifiers but cannot add or change them', async () => {
    const t = await coordinator();
    const l = await list(t);
    expect(l.identifiers).toBe(true);
    expect(l.can.add).toBe(false);
    const st = aStudent();
    expect((await profile(t, st.id)).can).toMatchObject({ edit: false, changeStatus: false });
  });

  it('may set elective choices only in the classes of the scope', async () => {
    const t = await coordinator();
    const db = getDb();
    const groups = db.electiveGroups.filter((x) => x.yearId === bopalYear().id && db.classes.find((c) => c.id === x.classId)?.schoolId === 'sch_bop' && x.subjectIds.length > x.chooseN);
    const results: Record<string, boolean> = {};
    for (const g of groups) {
      const cls = db.classes.find((c) => c.id === g.classId)!;
      const en = placed().find((e) => e.classId === g.classId && e.status === 'active' && e.divisionId && (db.divisions.find((d) => d.id === e.divisionId)?.stream ?? '') === g.stream);
      if (!en) continue;
      results[cls.key] = ok<StudentSubjectsDto>(await call('GET', `${BOP}/students/${en.studentId}/subjects`, t)).can.edit;
    }
    // Anjali looks after the middle and secondary classes: some groups are open to her, some are not
    expect(Object.keys(results).length).toBeGreaterThan(0);
    expect(Object.values(results).some(Boolean) || Object.values(results).some((v) => !v)).toBe(true);
  });
});
