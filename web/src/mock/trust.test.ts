import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto } from '@/api/dto/auth';
import type {
  AgreementDto,
  ChecklistDto,
  DocumentsDto,
  HomeDto,
  MakeOwnerChallenge,
  MemberDto,
  MembersDto,
  TrustProfileDto,
  TrustProfileInput,
} from '@/api/dto/trust';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string> } } };

const call = (method: string, url: string, token: string, body?: unknown): Promise<Res> => handleMockRequest({ method, url, body, token });
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
const fields = (res: Res) => ('error' in res ? (res.error.data.fields ?? {}) : {});
const lastSms = () => getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '';
const lastOtp = () => /^(\d{6})/.exec(lastSms())?.[1] ?? '';

/** Sign in by OTP and open the Trust workspace of Demo Education Trust. */
async function signInTrust(mobile: string): Promise<string> {
  const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } }));
  const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
  const ws = auth.session.workspaces.find((w) => w.kind === 'trust');
  if (!ws) throw new Error('no trust workspace');
  if (auth.session.activeWorkspaceId !== ws.id) {
    ok(await call('POST', '/auth/session/workspace', auth.token, { workspaceId: ws.id }));
  }
  return auth.token;
}

const owner = () => signInTrust('9825020001'); // Harish Patel, Owner
const fullAccess = () => signInTrust('9825020002'); // Priya Nair
const approver = () => signInTrust('9825020003'); // Anil Kumar
const viewOnly = () => signInTrust('9825020004'); // Meena Shah

const PROFILE: TrustProfileInput = {
  registeredAs: 'society',
  legalName: 'Demo Education Trust',
  registrationNo: 'E/4521/Ahmedabad',
  registrationDate: '2009-06-15',
  pan: 'abcte1234f',
  twelveAB: '',
  eightyG: '',
  gstRegistered: false,
  gstin: '',
  address: '12, Demo Campus Road, Bopal',
  city: 'Ahmedabad',
  district: 'Ahmedabad',
  pin: '380058',
  state: 'Gujarat',
  officialEmail: 'office@demo-trust.example',
  phone: '',
  website: '',
  language: 'en',
  timezone: 'Asia/Kolkata',
  logoName: '',
};

const INVITE = { name: 'Dilip Raval', mobile: '9876500020', governanceRole: 'Trustee', level: 'Approver', branchAccess: 'all' };

beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0);
});

describe('access', () => {
  it('refuses a caller without a Trust workspace', async () => {
    const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile: '9825030002' } })); // Sunita, school only
    const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
    expect(code(await call('GET', '/trust/profile', auth.token))).toBe('NOT_TRUSTEE');
  });

  it('lets View only and Approver read but not change', async () => {
    for (const t of [await viewOnly(), await approver()]) {
      expect(code(await call('GET', '/trust/members', t))).toBe('OK');
      expect(code(await call('PUT', '/trust/profile', t, PROFILE))).toBe('READ_ONLY');
      expect(code(await call('POST', '/trust/members', t, INVITE))).toBe('READ_ONLY');
    }
  });

  it('keeps the Trust workspace open when one of its schools is blocked for payment', async () => {
    const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile: '9825080004' } }));
    const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
    expect(auth.session.workspaces[0]?.billingBlock).toBeUndefined();
    expect(code(await call('GET', '/trust/profile', auth.token))).toBe('OK');
    expect(code(await call('PUT', '/trust/profile', auth.token, PROFILE))).toBe('OK');
  });
});

describe('profile', () => {
  it('returns the filled profile of the demo Trust with nothing missing', async () => {
    const p = ok<TrustProfileDto>(await call('GET', '/trust/profile', await owner()));
    expect(p.registeredAs).toBe('trust');
    expect(p.missing).toEqual([]);
    expect(p.gstinWarning).toBeNull();
  });

  it('validates with the exact messages and keeps PAN in upper case', async () => {
    const t = await fullAccess();
    const bad = await call('PUT', '/trust/profile', t, { ...PROFILE, legalName: ' ', pan: 'ABC', pin: '12', registrationNo: '', gstRegistered: true, gstin: '24ABC' });
    expect(fields(bad)).toMatchObject({
      legalName: 'Enter the Trust name',
      registrationNo: 'Enter the registration number',
      pan: 'PAN must be 5 letters, 4 digits, 1 letter',
      pin: 'PIN code must be 6 digits',
      gstin: 'Enter a 15 character GSTIN',
    });
    const saved = ok<TrustProfileDto>(await call('PUT', '/trust/profile', t, PROFILE));
    expect(saved.pan).toBe('ABCTE1234F');
    expect(saved.registeredAs).toBe('society');
  });

  it('warns when characters 3 to 12 of the GSTIN differ from the PAN', async () => {
    const t = await owner();
    const saved = ok<TrustProfileDto>(await call('PUT', '/trust/profile', t, { ...PROFILE, gstRegistered: true, gstin: '24ZZZZZ9999Z1Z5' }));
    expect(saved.gstinWarning).toBe('GSTIN does not match your PAN');
  });

  it('reports what a brand new Trust still has to fill', async () => {
    getDb().orgs.find((o) => o.id === 'org_demo')!.profile = undefined;
    const p = ok<TrustProfileDto>(await call('GET', '/trust/profile', await owner()));
    expect(p.missing).toContain('Registered as');
    expect(p.missing).toContain('Registration number');
  });
});

describe('documents', () => {
  it('lists the documents of the registration type and counts the required ones', async () => {
    const d = ok<DocumentsDto>(await call('GET', '/trust/documents', await owner()));
    expect(d.registeredAs).toBe('trust');
    expect(d.requiredTotal).toBe(8);
    expect(d.requiredUploaded).toBe(5);
    expect(d.items.find((i) => i.typeKey === 'trust_registration')).toMatchObject({ status: 'needs_new_file', reason: expect.stringContaining('cut off') });
    expect(d.items.find((i) => i.typeKey === 'bye_laws')).toBeUndefined();
  });

  it('keeps uploaded documents as "not needed" after the type changes', async () => {
    const t = await owner();
    ok(await call('PUT', '/trust/profile', t, PROFILE)); // society
    const d = ok<DocumentsDto>(await call('GET', '/trust/documents', t));
    const deed = d.items.find((i) => i.typeKey === 'trust_deed');
    expect(deed).toMatchObject({ applies: false, status: 'verified' });
    expect(d.items.find((i) => i.typeKey === 'bye_laws')?.applies).toBe(true);
  });

  const upload = { typeKey: 'beneficial_owner', fileName: 'declaration.pdf', size: 200_000, consent: true };

  it('needs the consent box and an allowed file', async () => {
    const t = await owner();
    expect(code(await call('POST', '/trust/documents', t, { ...upload, consent: false }))).toBe('CONSENT_REQUIRED');
    const type = await call('POST', '/trust/documents', t, { ...upload, fileName: 'notes.docx' });
    expect(fields(type).file).toBe('This file type is not allowed. Choose a PDF, JPG or PNG.');
    const big = await call('POST', '/trust/documents', t, { ...upload, size: 6 * 1024 * 1024 });
    expect(fields(big).file).toBe('This file is larger than 5 MB.');
  });

  it('puts a new upload in review and keeps the old file when replaced', async () => {
    const t = await owner();
    const first = ok<{ status: string; versions: number }>(await call('POST', '/trust/documents', t, upload));
    expect(first).toMatchObject({ status: 'in_review', versions: 1 });
    const second = ok<{ status: string; versions: number }>(await call('POST', '/trust/documents', t, { ...upload, typeKey: 'trust_registration', fileName: 'new-scan.pdf' }));
    expect(second).toMatchObject({ status: 'in_review', versions: 2 });
    const history = ok<{ fileName: string; current: boolean }[]>(await call('GET', '/trust/documents/trust_registration/history', t));
    expect(history.map((h) => h.fileName)).toEqual(['new-scan.pdf', 'registration-certificate.jpg']);
    expect(history[0]?.current).toBe(true);
  });

  it('refuses a document that does not apply to the registration', async () => {
    expect(code(await call('POST', '/trust/documents', await owner(), { ...upload, typeKey: 'bye_laws' }))).toBe('DOCUMENT_NOT_NEEDED');
  });
});

describe('agreement', () => {
  it('only an Owner can accept, once confirmed', async () => {
    getDb().orgs.find((o) => o.id === 'org_demo')!.agreement = undefined;
    expect(code(await call('POST', '/trust/agreement/accept', await fullAccess(), { confirm: true }))).toBe('OWNER_ONLY');
    const t = await owner();
    expect(ok<AgreementDto>(await call('GET', '/trust/agreement', t)).accepted).toBe(false);
    expect(code(await call('POST', '/trust/agreement/accept', t, {}))).toBe('CONFIRM_REQUIRED');
    const done = ok<AgreementDto>(await call('POST', '/trust/agreement/accept', t, { confirm: true }));
    expect(done).toMatchObject({ accepted: true, acceptedBy: 'Harish Patel', version: '1.0' });
  });
});

describe('members', () => {
  it('lists owners first with pending and expired invites', async () => {
    const m = ok<MembersDto>(await call('GET', '/trust/members', await owner()));
    expect(m.members[0]).toMatchObject({ name: 'Harish Patel', level: 'Owner', isYou: true, governanceRole: 'Chairman' });
    expect(m.ownerCount).toBe(1);
    expect(m.members.find((x) => x.name === 'Vandana Joshi')?.status).toBe('pending');
    expect(m.members.find((x) => x.name === 'Rajesh Amin')?.status).toBe('expired');
    expect(m.members.find((x) => x.name === 'Meena Shah')?.schoolsLabel).toBe('Demo School Bopal');
  });

  it('invites a person, sends SMS and WhatsApp and refuses a second invite for the same mobile', async () => {
    const t = await owner();
    const m = ok<MemberDto>(await call('POST', '/trust/members', t, INVITE));
    expect(m).toMatchObject({ status: 'pending', level: 'Approver', name: 'Dilip Raval' });
    const out = getDb().outbox.filter((x) => x.to === '9876500020').map((x) => x.channel);
    expect(out).toEqual(expect.arrayContaining(['sms', 'whatsapp']));
    const again = await call('POST', '/trust/members', t, INVITE);
    expect(fields(again).mobile).toBe('This person is already a member');
  });

  it('checks the invite form', async () => {
    const res = await call('POST', '/trust/members', await owner(), { ...INVITE, name: '', mobile: '123', branchAccess: [] });
    expect(fields(res)).toMatchObject({ name: 'Enter the full name', mobile: 'Enter a valid 10-digit Indian mobile number', branchAccess: 'Pick at least one branch' });
  });

  it('adds a person who already has an account straight away', async () => {
    const t = await owner();
    const m = ok<MemberDto>(await call('POST', '/trust/members', t, { ...INVITE, mobile: '9825030002', name: 'Sunita Mehta' })); // Sunita, school staff
    expect(m.status).toBe('active');
  });

  it('full access cannot touch an Owner, an Owner can edit levels', async () => {
    const full = await fullAccess();
    const members = ok<MembersDto>(await call('GET', '/trust/members', full)).members;
    const harish = members.find((x) => x.name === 'Harish Patel')!;
    const edit = { governanceRole: 'Chairman', level: 'Owner', branchAccess: 'all' };
    expect(code(await call('PATCH', `/trust/members/${harish.id}`, full, edit))).toBe('OWNER_ONLY');
    expect(code(await call('DELETE', `/trust/members/${harish.id}`, full))).toBe('OWNER_ONLY');
    const anil = members.find((x) => x.name === 'Anil Kumar')!;
    const t = await owner();
    const changed = ok<MemberDto>(await call('PATCH', `/trust/members/${anil.id}`, t, { governanceRole: 'Treasurer', level: 'View only', branchAccess: ['sch_bop'] }));
    expect(changed).toMatchObject({ level: 'View only', schoolsLabel: 'Demo School Bopal' });
    expect(lastSms()).toContain('View only');
  });

  it('ownership cannot be given by editing', async () => {
    const t = await owner();
    const anil = ok<MembersDto>(await call('GET', '/trust/members', t)).members.find((x) => x.name === 'Anil Kumar')!;
    const res = await call('PATCH', `/trust/members/${anil.id}`, t, { governanceRole: 'Treasurer', level: 'Owner', branchAccess: 'all' });
    expect(code(res)).toBe('USE_MAKE_OWNER');
  });

  it('keeps at least one Owner and does not let anyone remove themselves', async () => {
    const t = await owner();
    const harish = ok<MembersDto>(await call('GET', '/trust/members', t)).members[0]!;
    expect(code(await call('DELETE', `/trust/members/${harish.id}`, t))).toBe('CANNOT_REMOVE_SELF');
    const res = await call('PATCH', `/trust/members/${harish.id}`, t, { governanceRole: 'Chairman', level: 'Full access', branchAccess: 'all' });
    expect(code(res)).toBe('LAST_OWNER');
  });

  it('resends an expired invite for another 7 days', async () => {
    const t = await owner();
    const rajesh = ok<MembersDto>(await call('GET', '/trust/members', t)).members.find((x) => x.name === 'Rajesh Amin')!;
    const m = ok<MemberDto>(await call('POST', `/trust/members/${rajesh.id}/resend`, t));
    expect(m.status).toBe('pending');
    expect(getDb().outbox.some((x) => x.to === '9825020006' && x.body.includes('/invite/inv_trust_expired'))).toBe(true);
  });

  it('removes a member, revokes the invite and ends the sessions that used the Trust', async () => {
    const owner1 = await owner();
    const meenaToken = await viewOnly();
    const members = ok<MembersDto>(await call('GET', '/trust/members', owner1)).members;
    const vandana = members.find((x) => x.name === 'Vandana Joshi')!;
    ok(await call('DELETE', `/trust/members/${vandana.id}`, owner1));
    expect(getDb().invites.find((i) => i.token === 'inv_trust_valid')?.status).toBe('revoked');
    const meena = members.find((x) => x.name === 'Meena Shah')!;
    ok(await call('DELETE', `/trust/members/${meena.id}`, owner1));
    expect(code(await call('GET', '/trust/members', meenaToken))).toBe('SESSION_ENDED');
    const after = ok<MembersDto>(await call('GET', '/trust/members', owner1));
    expect(after.members.some((x) => x.name === 'Meena Shah' || x.name === 'Vandana Joshi')).toBe(false);
  });
});

describe('make owner', () => {
  it('needs the code sent to the Owner, then promotes, up to two Owners', async () => {
    const t = await owner();
    const members = ok<MembersDto>(await call('GET', '/trust/members', t)).members;
    const priya = members.find((x) => x.name === 'Priya Nair')!;
    const ch = ok<MakeOwnerChallenge>(await call('POST', `/trust/members/${priya.id}/make-owner`, t));
    expect(lastSms()).toContain('Priya Nair');
    const wrong = lastOtp() === '000000' ? '111111' : '000000';
    expect(code(await call('POST', '/trust/make-owner/verify', t, { challengeId: ch.challengeId, otp: wrong }))).toBe('OTP_INVALID');
    const done = ok<MemberDto>(await call('POST', '/trust/make-owner/verify', t, { challengeId: ch.challengeId, otp: lastOtp() }));
    expect(done.level).toBe('Owner');

    // Two Owners now: nobody else can be made one.
    const anil = members.find((x) => x.name === 'Anil Kumar')!;
    expect(code(await call('POST', `/trust/members/${anil.id}/make-owner`, t))).toBe('MAX_OWNERS');
    // Either Owner may be removed now that two exist.
    expect(ok<MembersDto>(await call('GET', '/trust/members', t)).ownerCount).toBe(2);
  });

  it('only for an active member and only by an Owner', async () => {
    const t = await owner();
    const members = ok<MembersDto>(await call('GET', '/trust/members', t)).members;
    const vandana = members.find((x) => x.name === 'Vandana Joshi')!;
    expect(code(await call('POST', `/trust/members/${vandana.id}/make-owner`, t))).toBe('NOT_ACTIVE');
    const priya = members.find((x) => x.name === 'Priya Nair')!;
    expect(code(await call('POST', `/trust/members/${priya.id}/make-owner`, await fullAccess()))).toBe('OWNER_ONLY');
  });
});

describe('checklist and home', () => {
  it('shows the demo Trust with one step left', async () => {
    const c = ok<ChecklistDto>(await call('GET', '/trust/checklist', await owner()));
    expect(c.total).toBe(6);
    expect(c.steps.filter((s) => s.status === 'todo').map((s) => s.key)).toEqual(['documents']);
    expect(c.trial).toBeNull();
  });

  it('starts a new Trust with locked steps and unlocks them in order', async () => {
    const db = getDb();
    const org = db.orgs.find((o) => o.id === 'org_demo')!;
    org.profile = undefined;
    org.agreement = undefined;
    db.schools = db.schools.filter((s) => s.orgId !== 'org_demo');
    db.documents = [];
    db.assignments = db.assignments.filter((a) => !(a.orgId === 'org_demo' && a.kind === 'trust' && a.personId !== 'per_harish'));
    const t = await owner();
    let c = ok<ChecklistDto>(await call('GET', '/trust/checklist', t));
    expect(c.done).toBe(0);
    expect(c.steps.find((s) => s.key === 'branches')).toMatchObject({ status: 'locked', lockedReason: 'Complete the Trust profile and accept the agreement first.' });
    expect(c.steps.find((s) => s.key === 'first_school')).toMatchObject({ status: 'locked', lockedReason: 'Create a school first.' });
    // A locked step always says how to unlock it: first the profile, then the agreement.
    expect(c.steps.find((s) => s.key === 'branches')?.lockedAction).toEqual({ label: 'Complete profile', to: '/trust/profile' });
    expect(c.steps.find((s) => s.key === 'first_school')?.lockedAction).toEqual({ label: 'Create school', to: '/schools/new/basics' });
    ok(await call('PUT', '/trust/profile', t, PROFILE));
    c = ok<ChecklistDto>(await call('GET', '/trust/checklist', t));
    expect(c.steps.find((s) => s.key === 'branches')).toMatchObject({ status: 'locked', lockedReason: 'Accept the data processing agreement first.', lockedAction: { label: 'Accept now', to: '/trust/agreement', ownerOnly: true } });
    ok(await call('POST', '/trust/agreement/accept', t, { confirm: true }));
    ok(await call('POST', '/trust/checklist/skip-members', t));
    c = ok<ChecklistDto>(await call('GET', '/trust/checklist', t));
    expect(c.steps.find((s) => s.key === 'profile')?.status).toBe('done');
    expect(c.steps.find((s) => s.key === 'members')?.status).toBe('done');
    expect(c.steps.find((s) => s.key === 'branches')?.status).toBe('todo');
  });

  it('home counts members and limits schools to a limited trustee', async () => {
    const owner1 = ok<HomeDto>(await call('GET', '/trust/home', await owner()));
    expect(owner1.schools).toHaveLength(3);
    expect(owner1.members).toEqual({ active: 5, pending: 1, expired: 1 });
    expect(owner1.pendingInvites.map((m) => m.name).sort()).toEqual(['Rajesh Amin', 'Vandana Joshi']);
    const meena = ok<HomeDto>(await call('GET', '/trust/home', await viewOnly()));
    expect(meena.schools.map((s) => s.code)).toEqual(['BOP']);
  });
});
