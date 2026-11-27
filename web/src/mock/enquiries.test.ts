import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type {
  AddEnquiryResultDto,
  AdmissionSettingsDto,
  EnquiryBoardDto,
  EnquiryChangeDto,
  EnquiryDetailDto,
  FeeRowDto,
  FeesDto,
  FollowUpsDto,
  PublicDoneDto,
  PublicOtpDto,
  PublicSchoolDto,
  ReassignResultDto,
  RteCheckDto,
  RteImportResultDto,
  RteImportStateDto,
  ShareLinkDto,
  VisitSlotsDto,
} from '@/api/dto/enquiries';
import { addDaysIso, weekdayOf } from '@/domain/academic';
import { guessRteField, guessRteMapping, RTE_NO_SEAT } from '@/domain/enquiries';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';
import { createApplication, settingsOf } from './admissionService';
import type { ApplicationRecord, EnquiryRecord } from './db';
import { istDate } from './handlers/schools';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string>; details?: Record<string, unknown> } } };

const call = (method: string, url: string, token: string | null, body?: unknown): Promise<Res> => {
  const [path, query] = url.split('?');
  const params = query ? Object.fromEntries(new URLSearchParams(query)) : undefined;
  return handleMockRequest({ method, url: path ?? url, body, token, params });
};
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
const status = (res: Res) => ('error' in res ? res.error.status : 200);
const message = (res: Res) => ('error' in res ? res.error.data.message : '');
const fields = (res: Res) => ('error' in res ? (res.error.data.fields ?? {}) : {});
const details = (res: Res) => ('error' in res ? (res.error.data.details ?? {}) : {});
const lastOtp = () => /^(\d{6})/.exec(getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '')?.[1] ?? '';

async function signIn(mobile: string, pick: (w: WorkspaceDto) => boolean): Promise<string> {
  const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } }));
  const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
  const ws = auth.session.workspaces.find(pick);
  if (!ws) throw new Error('no matching workspace');
  if (auth.session.activeWorkspaceId !== ws.id) ok(await call('POST', '/auth/session/workspace', auth.token, { workspaceId: ws.id }));
  return auth.token;
}

const principal = () => signIn('9825030001', (w) => w.roleKey === 'principal');
const officer = () => signIn('9825040001', (w) => w.roleKey === 'administrative_officer');
const counsellor = () => signIn('9825040002', (w) => w.roleKey === 'counsellor');
const receptionist = () => signIn('9825040003', (w) => w.roleKey === 'receptionist');
const accountant = () => signIn('9825040004', (w) => w.roleKey === 'accountant');
const vice = () => signIn('9825030002', (w) => w.roleKey === 'vice_principal');
const teacher = () => signIn('9825050001', (w) => w.roleKey === 'teacher');
const owner = () => signIn('9825020001', (w) => w.kind === 'trust');
const viewOnly = () => signIn('9825020004', (w) => w.kind === 'trust');

const SCHOOL = '/schools/sch_bop';
const ADM = `${SCHOOL}/admissions`;
const today = (): string => istDate(Date.now());
const bop = () => getDb().schools.find((s) => s.id === 'sch_bop')!;
const staffIdOf = (personId: string) => getDb().staff.find((s) => s.personId === personId && s.schoolId === 'sch_bop')!.id;

beforeEach(() => {
  setMockLatency(0, 0);
  useFreshMockDb();
});

const board = async (t: string, query = '') => ok<EnquiryBoardDto>(await call('GET', `${ADM}/enquiries${query}`, t));
const detail = async (t: string, id: string) => ok<EnquiryDetailDto>(await call('GET', `${ADM}/enquiries/${id}`, t));
const openOnes = () => getDb().enquiries.filter((e) => e.schoolId === 'sch_bop' && e.stage !== 'lost' && e.stage !== 'registered');
const byStage = (stage: EnquiryRecord['stage']) => getDb().enquiries.find((e) => e.schoolId === 'sch_bop' && e.stage === stage)!;

let phone = 9876501000;
const newForm = (over: Record<string, unknown> = {}) => ({
  firstName: 'Mitul',
  lastName: 'Kothari',
  parentName: 'Rajan Kothari',
  mobile: String(++phone),
  channel: 'Walk-in',
  source: 'Walk-in',
  classKey: 'nursery',
  nextFollowUp: addDaysIso(today(), 1),
  ...over,
});
const add = (t: string, over: Record<string, unknown> = {}) => call('POST', `${ADM}/enquiries`, t, newForm(over));

/** The first working day from `from` on, found through the server (so the calendar rules are the real ones). */
async function workingDay(t: string, from: number): Promise<string> {
  for (let i = from; i < from + 20; i++) {
    const d = addDaysIso(today(), i);
    const s = ok<VisitSlotsDto>(await call('GET', `${ADM}/visit-slots?date=${d}`, t));
    if (s.working) return d;
  }
  throw new Error('no working day');
}
const sundayAfter = (): string => {
  let d = addDaysIso(today(), 1);
  while (weekdayOf(d) !== 0) d = addDaysIso(d, 1);
  return d;
};

describe('seed', () => {
  it('has 40 enquiries of Demo School Bopal across all six stages with unique numbers', () => {
    const list = getDb().enquiries.filter((e) => e.schoolId === 'sch_bop');
    expect(list).toHaveLength(40);
    for (const stage of ['new', 'contacted', 'visit_scheduled', 'visited', 'registered', 'lost'] as const) expect(list.filter((e) => e.stage === stage).length).toBeGreaterThan(0);
    expect(new Set(list.map((e) => e.number)).size).toBe(40);
    expect(list.every((e) => /^\d{10}$/.test(e.mobile) && /^[6-9]/.test(e.mobile))).toBe(true);
  });

  it('keeps the rules: open enquiries have a follow-up and lost ones a reason', () => {
    const list = getDb().enquiries.filter((e) => e.schoolId === 'sch_bop');
    for (const e of list.filter((x) => x.stage !== 'lost' && x.stage !== 'registered')) expect(e.nextFollowUp).toBeTruthy();
    for (const e of list.filter((x) => x.stage === 'lost')) expect(e.lostReason).toBeTruthy();
    expect(list.filter((x) => x.stage === 'registered').length).toBeGreaterThanOrEqual(5);
    for (const e of list.filter((x) => x.stage === 'registered')) expect(e.nextFollowUp).toBeUndefined();
  });

  it('has follow-ups due today and late, a full visit slot and owners from the desk', () => {
    const t = today();
    const open = openOnes();
    expect(open.filter((e) => e.nextFollowUp === t).length).toBeGreaterThanOrEqual(5);
    expect(open.filter((e) => (e.nextFollowUp ?? '9') < t).length).toBeGreaterThanOrEqual(6);
    const visits = getDb().enquiries.flatMap((e) => e.visits).filter((v) => v.status === 'booked');
    expect(visits.filter((v) => v.date === visits[0]!.date && v.slot === visits[0]!.slot).length).toBe(4);
    expect(new Set(open.map((e) => e.ownerStaffId)).size).toBeGreaterThanOrEqual(3);
  });
});

describe('access', () => {
  it('shows the board to everyone who may view admissions and to nobody else', async () => {
    for (const who of [principal, officer, counsellor, receptionist, accountant, vice, owner, viewOnly]) expect((await board(await who())).items.length).toBeGreaterThan(0);
    expect(code(await call('GET', `${ADM}/enquiries`, await teacher()))).toBe('NOT_ALLOWED');
  });

  it('lets the desk roles add and refuses the others with a reason', async () => {
    for (const who of [principal, officer, counsellor, receptionist]) expect((await board(await who())).can.add).toBe(true);
    const acc = await board(await accountant());
    expect(acc.can.add).toBe(false);
    expect(acc.readOnlyReason).toContain('can only view');
    expect(code(await add(await accountant()))).toBe('NOT_ALLOWED');
    expect(code(await add(await viewOnly()))).toBe('READ_ONLY');
    expect(code(await add(await vice()))).toBe('NOT_ALLOWED');
  });

  it('keeps detail, follow-ups and visit routes behind the same rules', async () => {
    const e = openOnes()[0]!;
    const t = await teacher();
    expect(code(await call('GET', `${ADM}/enquiries/${e.id}`, t))).toBe('NOT_ALLOWED');
    const acc = await accountant();
    expect(code(await call('POST', `${ADM}/enquiries/${e.id}/follow-ups`, acc, { note: 'Hi', nextFollowUp: addDaysIso(today(), 1) }))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${ADM}/enquiries/${e.id}/lost`, acc, { reason: 'Fees are too high' }))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${ADM}/enquiries/enq_missing`, await principal()))).toBe('NOT_FOUND');
  });

  it('is blocked when the school is archived', async () => {
    const t = await officer();
    bop().status = 'archived';
    expect(code(await add(t))).toBe('SCHOOL_ARCHIVED');
    const b = await board(t);
    expect(b.can.add).toBe(false);
    expect(b.readOnlyReason).toBeTruthy();
  });
});

describe('board', () => {
  it('counts the stages, the follow-ups due and the top four sources', async () => {
    const b = await board(await principal());
    expect(Object.values(b.stageCounts).reduce((n, v) => n + v, 0)).toBe(b.items.length);
    expect(b.total).toBe(40);
    expect(b.dueCount).toBe(openOnes().filter((e) => (e.nextFollowUp ?? '9') <= today()).length);
    expect(b.sources).toHaveLength(4);
    expect(b.sources[0]!.count).toBeGreaterThanOrEqual(b.sources[3]!.count);
    expect(b.year?.name).toBe('2027-28');
    expect(b.open).toBe(true);
  });

  it('filters by class, owner, source, search and follow-ups due', async () => {
    const t = await principal();
    const nursery = await board(t, '?classKey=nursery');
    expect(nursery.items.length).toBeGreaterThan(3);
    expect(nursery.items.every((c) => c.classKey === 'nursery')).toBe(true);
    const ownerId = nursery.items[0]!.ownerStaffId;
    expect((await board(t, `?ownerId=${ownerId}`)).items.every((c) => c.ownerStaffId === ownerId)).toBe(true);
    expect((await board(t, '?source=Hoarding')).items.every((c) => c.source === 'Hoarding')).toBe(true);
    const named = await board(t, '?q=shah');
    expect(named.items.some((c) => c.childName.includes('Shah'))).toBe(true);
    const e = getDb().enquiries.find((x) => x.schoolId === 'sch_bop')!;
    expect((await board(t, `?q=${e.mobile.slice(2, 8)}`)).items.some((c) => c.id === e.id)).toBe(true);
    const due = await board(t, '?due=1');
    expect(due.items.length).toBe(due.dueCount);
    expect(due.items.every((c) => c.due === 'today' || c.due === 'overdue')).toBe(true);
  });

  it('labels late follow-ups with the number of days', async () => {
    const b = await board(await principal());
    const late = b.items.find((c) => c.due === 'overdue')!;
    expect(late.overdueDays).toBeGreaterThan(0);
    expect(b.items.find((c) => c.due === 'today')!.overdueDays).toBe(0);
  });

  it('shows no follow-up for Lost and Registered enquiries', async () => {
    const b = await board(await principal());
    for (const c of b.items.filter((x) => x.stage === 'lost' || x.stage === 'registered')) expect(c.nextFollowUp).toBeNull();
  });

  it('reports admissions closed but still lets the desk add', async () => {
    const t = await officer();
    settingsOf(getDb(), bop()).open = false;
    const b = await board(t);
    expect(b.open).toBe(false);
    expect(code(await add(t))).toBe('OK');
  });

  it('starts empty for a new season', async () => {
    const t = await principal();
    const st = settingsOf(getDb(), bop());
    st.yearId = getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!.id;
    const b = await board(t);
    expect(b.total).toBe(0);
    expect(b.items).toHaveLength(0);
  });
});

describe('add enquiry', () => {
  it('adds an enquiry with the next number, the owner, a first log line and the parent messages', async () => {
    const t = await counsellor();
    const before = getDb().enquiries.filter((e) => e.schoolId === 'sch_bop').length;
    const res = ok<AddEnquiryResultDto>(await add(t));
    expect(res.number).toMatch(/^ENQ\/\d{2}\/0041$/);
    expect(res.message).toBe('Enquiry added. Prospectus link sent to the parent on WhatsApp.');
    expect(getDb().enquiries.filter((e) => e.schoolId === 'sch_bop')).toHaveLength(before + 1);
    const d = await detail(t, res.enquiryId);
    expect(d.stage).toBe('new');
    expect(d.ownerName).toBe('Neha Shah');
    expect(d.followUps).toHaveLength(1);
    expect(d.nextFollowUp).toBe(addDaysIso(today(), 1));
    const sent = getDb().outbox.filter((m) => m.body.includes('/admission/BOP'));
    expect(sent.map((m) => m.channel).sort()).toEqual(['sms', 'whatsapp']);
  });

  it('refuses a second open enquiry for the same first name and mobile, with a link to the first', async () => {
    const t = await receptionist();
    const first = ok<AddEnquiryResultDto>(await add(t, { mobile: '9876509999' }));
    const again = await add(t, { mobile: '9876509999', lastName: 'Other' });
    expect(status(again)).toBe(409);
    expect(code(again)).toBe('DUPLICATE_ENQUIRY');
    expect(message(again)).toBe('An open enquiry for Mitul Kothari already exists.');
    expect(details(again).enquiryId).toBe(first.enquiryId);
    // another child on the same number is fine
    expect(code(await add(t, { mobile: '9876509999', firstName: 'Rohit' }))).toBe('OK');
  });

  it('allows the same child again once the first enquiry is Lost', async () => {
    const t = await counsellor();
    const first = ok<AddEnquiryResultDto>(await add(t, { mobile: '9876508888' }));
    ok(await call('POST', `${ADM}/enquiries/${first.enquiryId}/lost`, t, { reason: 'Fees are too high' }));
    expect(code(await add(t, { mobile: '9876508888' }))).toBe('OK');
  });

  it('checks the required fields and the mobile', async () => {
    const t = await counsellor();
    const empty = await call('POST', `${ADM}/enquiries`, t, {});
    expect(code(empty)).toBe('VALIDATION_ERROR');
    expect(fields(empty).firstName).toBe('Required');
    expect(fields(empty).parentName).toBe('Required');
    expect(fields(empty).mobile).toBeTruthy();
    expect(fields(await add(t, { mobile: '5876543210' })).mobile).toBe('Enter a valid 10-digit mobile number');
    expect(fields(await add(t, { mobile: '98765' })).mobile).toBeTruthy();
    expect(code(await add(t, { mobile: '+91 98765 43211' }))).toBe('OK');
  });

  it('does not accept a follow-up in the past or a missing one', async () => {
    const t = await counsellor();
    expect(fields(await add(t, { nextFollowUp: addDaysIso(today(), -1) })).nextFollowUp).toBe('The next follow-up cannot be in the past');
    expect(fields(await add(t, { nextFollowUp: '' })).nextFollowUp).toBe('Set the next follow-up');
    expect(code(await add(t, { nextFollowUp: today() }))).toBe('OK');
  });

  it('needs a name in Referred by for a parent referral and a date of birth that is not in the future', async () => {
    const t = await counsellor();
    expect(fields(await add(t, { source: 'Parent referral' })).referredBy).toBe('Required');
    expect(code(await add(t, { source: 'Parent referral', referredBy: 'Mrs Parekh' }))).toBe('OK');
    expect(fields(await add(t, { dob: addDaysIso(today(), 5) })).dob).toBeTruthy();
    expect(fields(await add(t, { classKey: 'class99' })).classKey).toBeTruthy();
  });

  it('fixes the owner to the person for a Receptionist and lets a Counsellor choose', async () => {
    const r = await receptionist();
    const b = await board(r);
    expect(b.canChooseOwner).toBe(false);
    const rec = getDb().staff.find((s) => s.personId === 'per_karan')!.id;
    expect(b.selfStaffId).toBe(rec);
    const mine = ok<AddEnquiryResultDto>(await add(r, { ownerStaffId: staffIdOf('per_neha') }));
    expect((await detail(r, mine.enquiryId)).ownerStaffId).toBe(rec);

    const c = await counsellor();
    expect((await board(c)).canChooseOwner).toBe(true);
    const other = ok<AddEnquiryResultDto>(await add(c, { ownerStaffId: staffIdOf('per_rohan') }));
    expect((await detail(c, other.enquiryId)).ownerName).toBe('Rohan Patel');
    expect(fields(await add(c, { ownerStaffId: 'BOP-9999' })).ownerStaffId).toBeTruthy();
  });

  it('accepts a channel of Walk-in or Phone only from the desk', async () => {
    const t = await counsellor();
    expect(code(await add(t, { channel: 'Phone' }))).toBe('OK');
    expect(fields(await add(t, { channel: 'Website' })).channel).toBeTruthy();
  });
});

describe('enquiry detail and follow-ups', () => {
  it('shows the story, newest line first, with who can do what', async () => {
    const t = await counsellor();
    const e = byStage('visited');
    const d = await detail(t, e.id);
    expect(d.number).toBe(e.number);
    expect(d.followUps.length).toBeGreaterThan(2);
    expect(d.followUps[0]!.at).toBeGreaterThanOrEqual(d.followUps[1]!.at);
    expect(d.visits[0]!.status).toBe('visited');
    expect(d.can).toEqual({ edit: true, register: true, reassign: false });
    expect(d.registerPath).toBe(`${ADM}/register?enquiry=${e.id}`);
    expect(d.owners.length).toBeGreaterThanOrEqual(3);
    expect(d.hosts.length).toBeGreaterThanOrEqual(d.owners.length);
  });

  it('sends the online registration link to the parent on WhatsApp and SMS, and logs it', async () => {
    const t = await counsellor();
    const e = byStage('visited');
    const before = getDb().outbox.length;
    const r = ok<EnquiryChangeDto>(await call('POST', `${ADM}/enquiries/${e.id}/registration-link`, t, {}));
    expect(r.message).toBe('Registration link sent to the parent');
    const sent = getDb().outbox.slice(0, getDb().outbox.length - before).filter((m) => m.to === e.mobile && m.body.includes(`/admission/register/${e.id}`));
    expect(sent.map((m) => m.channel).sort()).toEqual(['sms', 'whatsapp']);
    expect(r.enquiry.followUps[0]!.note).toContain('registration link');
  });

  it('refuses the registration link for a closed enquiry and for roles that cannot register', async () => {
    const lost = byStage('lost');
    expect(code(await call('POST', `${ADM}/enquiries/${lost.id}/registration-link`, await principal(), {}))).not.toBe('OK');
    const open = byStage('visited');
    expect(code(await call('POST', `${ADM}/enquiries/${open.id}/registration-link`, await viewOnly(), {}))).not.toBe('OK');
    expect(code(await call('POST', `${ADM}/enquiries/${open.id}/registration-link`, await teacher(), {}))).not.toBe('OK');
  });

  it('shows Registered as read only with no Register button, and the application link once it exists', async () => {
    const t = await principal();
    const e = byStage('registered');
    delete e.applicationId;
    const d = await detail(t, e.id);
    expect(d.registerPath).toBeNull();
    expect(d.can.edit).toBe(false);
    expect(d.application).toBeNull();
    const school = bop();
    const app = createApplication(getDb(), school, settingsOf(getDb(), school), {
      enquiryId: e.id, firstName: e.firstName, lastName: e.lastName, gender: 'male', dob: '2023-06-01', classKey: 'nursery', mobile: e.mobile,
      address: { line1: 'x', city: 'Ahmedabad', state: 'Gujarat', pin: '380054' }, source: 'Walk-in', quota: 'general', by: 'Neha Shah', now: Date.now(), today: today(),
    });
    e.applicationId = app.id;
    const linked = await detail(t, e.id);
    expect(linked.application).toEqual({ id: app.id, number: app.number, path: `${ADM}/applications/${app.id}` });
  });

  it('keeps Register this child for people who may register, with a reason for the others', async () => {
    const e = byStage('contacted');
    const d = await detail(await receptionist(), e.id);
    expect(d.can.register).toBe(false);
    expect(d.registerReason).toContain('Admission Counsellor');
    expect((await detail(await counsellor(), e.id)).registerReason).toBeNull();
  });

  it('saves a follow-up with a stage move and a new date', async () => {
    const t = await counsellor();
    const e = byStage('new');
    const next = addDaysIso(today(), 4);
    const res = ok<EnquiryChangeDto>(await call('POST', `${ADM}/enquiries/${e.id}/follow-ups`, t, { note: 'Spoke to the father.', stage: 'contacted', nextFollowUp: next }));
    expect(res.message).toBe('Follow-up saved');
    expect(res.enquiry.stage).toBe('contacted');
    expect(res.enquiry.nextFollowUp).toBe(next);
    expect(res.enquiry.followUps[0]).toMatchObject({ note: 'Spoke to the father.', stageTo: 'contacted', by: 'Neha Shah' });
  });

  it('asks for the next follow-up and a note', async () => {
    const t = await counsellor();
    const e = byStage('contacted');
    const noNext = await call('POST', `${ADM}/enquiries/${e.id}/follow-ups`, t, { note: 'Called' });
    expect(fields(noNext).nextFollowUp).toBe('Set the next follow-up');
    expect(fields(await call('POST', `${ADM}/enquiries/${e.id}/follow-ups`, t, { note: '', nextFollowUp: today() })).note).toBe('Required');
    expect(fields(await call('POST', `${ADM}/enquiries/${e.id}/follow-ups`, t, { note: 'x', nextFollowUp: addDaysIso(today(), -2) })).nextFollowUp).toBe('The next follow-up cannot be in the past');
  });

  it('never sets Registered by hand and sends Lost through its own button', async () => {
    const t = await counsellor();
    const e = byStage('visited');
    const body = (stage: string) => ({ note: 'x', stage, nextFollowUp: addDaysIso(today(), 2) });
    expect(fields(await call('POST', `${ADM}/enquiries/${e.id}/follow-ups`, t, body('registered'))).stage).toBe('Set by registration');
    expect(fields(await call('POST', `${ADM}/enquiries/${e.id}/follow-ups`, t, body('lost'))).stage).toContain('Mark lost');
    expect(fields(await call('POST', `${ADM}/enquiries/${e.id}/follow-ups`, t, body('nonsense'))).stage).toBeTruthy();
    expect(getDb().enquiries.find((x) => x.id === e.id)!.stage).toBe('visited');
  });

  it('refuses notes on a Registered or Lost enquiry', async () => {
    const t = await counsellor();
    for (const stage of ['registered', 'lost'] as const) {
      const res = await call('POST', `${ADM}/enquiries/${byStage(stage).id}/follow-ups`, t, { note: 'x', nextFollowUp: today() });
      expect(code(res)).toBe('ENQUIRY_CLOSED');
    }
  });

  it('marks an enquiry lost only with a reason, clears the follow-up and cancels a booked visit', async () => {
    const t = await counsellor();
    const e = byStage('visit_scheduled');
    expect(e.visits.some((v) => v.status === 'booked')).toBe(true);
    expect(fields(await call('POST', `${ADM}/enquiries/${e.id}/lost`, t, {})).reason).toBe('Pick a reason for losing this enquiry');
    expect(fields(await call('POST', `${ADM}/enquiries/${e.id}/lost`, t, { reason: 'Other' })).note).toBe('Add a short note');
    expect(fields(await call('POST', `${ADM}/enquiries/${e.id}/lost`, t, { reason: 'Because' })).reason).toBeTruthy();
    const res = ok<EnquiryChangeDto>(await call('POST', `${ADM}/enquiries/${e.id}/lost`, t, { reason: 'Joined another school' }));
    expect(res.enquiry.stage).toBe('lost');
    expect(res.enquiry.lostReason).toBe('Joined another school');
    expect(res.enquiry.nextFollowUp).toBeNull();
    expect(res.enquiry.visits.every((v) => v.status !== 'booked')).toBe(true);
    expect(res.enquiry.can.edit).toBe(false);
    expect(code(await call('POST', `${ADM}/enquiries/${e.id}/lost`, t, { reason: 'Other', note: 'x' }))).toBe('ENQUIRY_CLOSED');
  });
});

describe('campus visits', () => {
  it('lists the slots of a working day with places left and says why a day is closed', async () => {
    const t = await receptionist();
    const sunday = ok<VisitSlotsDto>(await call('GET', `${ADM}/visit-slots?date=${sundayAfter()}`, t));
    expect(sunday.working).toBe(false);
    expect(sunday.reason).toContain('not a working day');
    const day = await workingDay(t, 1);
    const s = ok<VisitSlotsDto>(await call('GET', `${ADM}/visit-slots?date=${day}`, t));
    expect(s.working).toBe(true);
    expect(s.limit).toBe(4);
    expect(s.slots.map((x) => x.slot)).toEqual(['10:00', '11:00', '12:00', '15:00', '16:00']);
    expect(s.slots[0]).toMatchObject({ label: '10:00 am', left: expect.any(Number) });
    expect(fields(await call('GET', `${ADM}/visit-slots?date=nope`, t)).date).toBeTruthy();
  });

  it('knows holidays of the school calendar', async () => {
    const t = await counsellor();
    const day = await workingDay(t, 3);
    const year = getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
    getDb().holidays.push({ id: 'hol_t', yearId: year.id, date: day, name: 'Diwali', type: 'school', source: 'manual' });
    const s = ok<VisitSlotsDto>(await call('GET', `${ADM}/visit-slots?date=${day}`, t));
    expect(s.working).toBe(false);
    expect(s.reason).toContain('Diwali');
    const e = byStage('contacted');
    const res = await call('POST', `${ADM}/enquiries/${e.id}/visits`, t, { date: day, slot: '10:00', hostStaffId: staffIdOf('per_neha') });
    expect(code(res)).toBe('NOT_A_WORKING_DAY');
  });

  it('books a visit on a working day: stage, follow-up date, log line, parent messages', async () => {
    const t = await receptionist();
    const e = byStage('contacted');
    const day = await workingDay(t, 4);
    const res = ok<EnquiryChangeDto>(await call('POST', `${ADM}/enquiries/${e.id}/visits`, t, { date: day, slot: '12:00', hostStaffId: staffIdOf('per_neha'), note: 'Bring birth certificate' }));
    expect(res.message).toMatch(/^Visit booked for \d{1,2} \w{3} \d{4} at 12:00 pm\.$/);
    expect(res.enquiry.stage).toBe('visit_scheduled');
    expect(res.enquiry.visits[0]).toMatchObject({ date: day, slot: '12:00', status: 'booked', hostName: 'Neha Shah' });
    expect(res.enquiry.nextFollowUp! <= day).toBe(true);
    expect(res.enquiry.followUps[0]!.stageTo).toBe('visit_scheduled');
    const sent = getDb().outbox.filter((m) => m.to === e.mobile && m.body.includes('campus visit'));
    expect(sent.map((m) => m.channel).sort()).toEqual(['sms', 'whatsapp']);
  });

  it('refuses a Sunday, a past day, an unknown host and a second booked visit', async () => {
    const t = await counsellor();
    const e = byStage('contacted');
    const host = staffIdOf('per_neha');
    const day = await workingDay(t, 2);
    expect(code(await call('POST', `${ADM}/enquiries/${e.id}/visits`, t, { date: sundayAfter(), slot: '10:00', hostStaffId: host }))).toBe('NOT_A_WORKING_DAY');
    expect(fields(await call('POST', `${ADM}/enquiries/${e.id}/visits`, t, { date: addDaysIso(today(), -1), slot: '10:00', hostStaffId: host })).date).toBeTruthy();
    expect(fields(await call('POST', `${ADM}/enquiries/${e.id}/visits`, t, { date: day, slot: '09:00', hostStaffId: host })).slot).toBeTruthy();
    expect(fields(await call('POST', `${ADM}/enquiries/${e.id}/visits`, t, { date: day, slot: '10:00', hostStaffId: 'BOP-9999' })).hostStaffId).toBeTruthy();
    ok(await call('POST', `${ADM}/enquiries/${e.id}/visits`, t, { date: day, slot: '10:00', hostStaffId: host }));
    expect(code(await call('POST', `${ADM}/enquiries/${e.id}/visits`, t, { date: day, slot: '12:00', hostStaffId: host }))).toBe('VISIT_EXISTS');
  });

  it('stops at the slot limit and books over it only with the explicit confirm', async () => {
    const t = await counsellor();
    const full = getDb().enquiries.flatMap((e) => e.visits).find((v) => v.status === 'booked')!;
    const slots = ok<VisitSlotsDto>(await call('GET', `${ADM}/visit-slots?date=${full.date}`, t));
    expect(slots.slots.find((s) => s.slot === full.slot)).toMatchObject({ booked: 4, left: 0, full: true });
    const e = byStage('contacted');
    const body = { date: full.date, slot: full.slot, hostStaffId: staffIdOf('per_neha') };
    const refused = await call('POST', `${ADM}/enquiries/${e.id}/visits`, t, body);
    expect(status(refused)).toBe(409);
    expect(code(refused)).toBe('SLOT_FULL');
    expect(message(refused)).toBe('This slot is full (4 of 4). Choose another slot.');
    const forced = ok<EnquiryChangeDto>(await call('POST', `${ADM}/enquiries/${e.id}/visits`, t, { ...body, confirmOverLimit: true }));
    expect(forced.enquiry.visits.some((v) => v.status === 'booked')).toBe(true);
    expect(forced.enquiry.followUps[0]!.note).toContain('over the slot limit');
  });

  it('uses the slot limit from the settings', async () => {
    const t = await officer();
    settingsOf(getDb(), bop()).visitSlotLimit = 1;
    const day = await workingDay(t, 6);
    const host = staffIdOf('per_neha');
    const [a, b] = openOnes().filter((e) => e.stage === 'new' || e.stage === 'contacted');
    ok(await call('POST', `${ADM}/enquiries/${a!.id}/visits`, t, { date: day, slot: '16:00', hostStaffId: host }));
    expect(code(await call('POST', `${ADM}/enquiries/${b!.id}/visits`, t, { date: day, slot: '16:00', hostStaffId: host }))).toBe('SLOT_FULL');
  });

  it('moves the stage when a visit is marked done, no show or cancelled', async () => {
    const t = await counsellor();
    const e = byStage('visit_scheduled');
    const v = e.visits.find((x) => x.status === 'booked')!;
    const done = ok<EnquiryChangeDto>(await call('PATCH', `${ADM}/enquiries/${e.id}/visits/${v.id}`, t, { status: 'visited' }));
    expect(done.enquiry.stage).toBe('visited');
    expect(done.enquiry.nextFollowUp! >= today()).toBe(true);
    expect(code(await call('PATCH', `${ADM}/enquiries/${e.id}/visits/${v.id}`, t, { status: 'cancelled' }))).toBe('VISIT_DONE');

    const e2 = openOnes().find((x) => x.stage === 'visit_scheduled' && x.id !== e.id)!;
    const v2 = e2.visits.find((x) => x.status === 'booked')!;
    expect(fields(await call('PATCH', `${ADM}/enquiries/${e2.id}/visits/${v2.id}`, t, { status: 'x' })).status).toBeTruthy();
    const noShow = ok<EnquiryChangeDto>(await call('PATCH', `${ADM}/enquiries/${e2.id}/visits/${v2.id}`, t, { status: 'no_show' }));
    expect(noShow.enquiry.stage).toBe('contacted');
    expect(noShow.message).toBe('Visit marked as no show');
  });

  it('lets a Receptionist book but not a view-only role', async () => {
    const e = byStage('new');
    const day = await workingDay(await receptionist(), 5);
    const body = { date: day, slot: '15:00', hostStaffId: staffIdOf('per_neha') };
    expect(code(await call('POST', `${ADM}/enquiries/${e.id}/visits`, await accountant(), body))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${ADM}/enquiries/${e.id}/visits`, await receptionist(), body))).toBe('OK');
  });
});

describe('follow-ups page', () => {
  it('shows every owner to the Principal and the Administrative Officer, grouped, with counters', async () => {
    for (const who of [principal, officer]) {
      const f = ok<FollowUpsDto>(await call('GET', `${ADM}/follow-ups`, await who()));
      expect(f.scope).toBe('all');
      expect(f.groups.length).toBeGreaterThanOrEqual(3);
      const rows = f.groups.flatMap((g) => g.items);
      expect(rows.every((r) => r.nextFollowUp <= today())).toBe(true);
      expect(f.counts.dueToday + f.counts.overdue).toBe(rows.length);
      expect(f.counts.dueToday).toBe(rows.filter((r) => r.due === 'today').length);
      expect(f.counts.overdueMore).toBe(rows.filter((r) => r.overdueDays > 3).length);
      expect(f.counts.overdueMore).toBeGreaterThan(0);
      expect(f.can.reassign).toBe(true);
    }
  });

  it('shows a Counsellor and a Receptionist only their own, and explains why Reassign is off', async () => {
    const f = ok<FollowUpsDto>(await call('GET', `${ADM}/follow-ups`, await counsellor()));
    expect(f.scope).toBe('own');
    expect(f.groups).toHaveLength(1);
    expect(f.groups[0]!.ownerName).toBe('Neha Shah');
    expect(f.can.reassign).toBe(false);
    expect(f.reassignReason).toContain('Administrative Officer');
    const r = ok<FollowUpsDto>(await call('GET', `${ADM}/follow-ups`, await receptionist()));
    expect(r.groups.every((g) => g.ownerName === 'Karan Trivedi')).toBe(true);
  });

  it('shows view-only roles every owner, read only', async () => {
    const f = ok<FollowUpsDto>(await call('GET', `${ADM}/follow-ups`, await viewOnly()));
    expect(f.scope).toBe('all');
    expect(f.can.reassign).toBe(false);
    expect(code(await call('GET', `${ADM}/follow-ups`, await teacher()))).toBe('NOT_ALLOWED');
  });

  it('is empty when nothing is due', async () => {
    for (const e of openOnes()) e.nextFollowUp = addDaysIso(today(), 3);
    const f = ok<FollowUpsDto>(await call('GET', `${ADM}/follow-ups`, await principal()));
    expect(f.groups).toHaveLength(0);
    expect(f.counts).toEqual({ dueToday: 0, overdue: 0, overdueMore: 0 });
  });

  it('writes one daily notice about follow-ups late by more than the escalation days', async () => {
    const t = await principal();
    const count = () => getDb().events.filter((e) => e.type === 'enquiry_followups_escalated').length;
    expect(count()).toBe(0);
    ok(await call('GET', `${ADM}/follow-ups`, t));
    ok(await call('GET', `${ADM}/enquiries`, t));
    expect(count()).toBe(1);
    expect(getDb().events.find((e) => e.type === 'enquiry_followups_escalated')!.detail).toContain('more than 3 days');
  });

  it('follows the escalation days of the settings', async () => {
    settingsOf(getDb(), bop()).escalationDays = 30;
    const f = ok<FollowUpsDto>(await call('GET', `${ADM}/follow-ups`, await principal()));
    expect(f.escalationDays).toBe(30);
    expect(f.counts.overdueMore).toBe(0);
    expect(getDb().events.some((e) => e.type === 'enquiry_followups_escalated')).toBe(false);
  });

  it('reassigns enquiries and notifies the new owner', async () => {
    const t = await officer();
    const f = ok<FollowUpsDto>(await call('GET', `${ADM}/follow-ups`, t));
    const ids = f.groups.flatMap((g) => g.items).slice(0, 3).map((r) => r.id);
    const neha = staffIdOf('per_neha');
    const res = ok<ReassignResultDto>(await call('POST', `${ADM}/follow-ups/reassign`, t, { enquiryIds: ids, ownerStaffId: neha }));
    expect(res.message).toBe(`${res.moved} enquiries assigned to Neha Shah.`);
    expect(ids.every((id) => getDb().enquiries.find((e) => e.id === id)!.ownerStaffId === neha)).toBe(true);
    const ev = getDb().events.find((e) => e.type === 'enquiry_reassigned')!;
    expect(ev.personId).toBe('per_neha');
    const e = getDb().enquiries.find((x) => x.id === ids[0])!;
    expect(e.followUps.at(-1)!.note).toContain('Moved from');
  });

  it('refuses a Counsellor, an empty selection, an unknown owner and a closed enquiry', async () => {
    const e = openOnes()[0]!;
    const neha = staffIdOf('per_neha');
    const denied = await call('POST', `${ADM}/follow-ups/reassign`, await counsellor(), { enquiryIds: [e.id], ownerStaffId: neha });
    expect(code(denied)).toBe('NOT_ALLOWED');
    expect(message(denied)).toContain('Administrative Officer');
    const t = await principal();
    expect(fields(await call('POST', `${ADM}/follow-ups/reassign`, t, { enquiryIds: [], ownerStaffId: neha })).enquiryIds).toBe('Select at least one enquiry');
    expect(fields(await call('POST', `${ADM}/follow-ups/reassign`, t, { enquiryIds: [e.id], ownerStaffId: 'BOP-9999' })).ownerStaffId).toBeTruthy();
    expect(code(await call('POST', `${ADM}/follow-ups/reassign`, t, { enquiryIds: [byStage('lost').id], ownerStaffId: neha }))).toBe('ENQUIRY_CLOSED');
    expect(code(await call('POST', `${ADM}/follow-ups/reassign`, t, { enquiryIds: ['enq_missing'], ownerStaffId: neha }))).toBe('NOT_FOUND');
  });

  it('counts nothing as moved when the new owner already has the enquiry', async () => {
    const e = openOnes().find((x) => x.ownerStaffId === staffIdOf('per_neha'))!;
    const res = ok<ReassignResultDto>(await call('POST', `${ADM}/follow-ups/reassign`, await principal(), { enquiryIds: [e.id], ownerStaffId: staffIdOf('per_neha') }));
    expect(res.moved).toBe(0);
  });
});

describe('share link', () => {
  it('gives the branch link and adds a source tag', async () => {
    const t = await officer();
    const plain = ok<ShareLinkDto>(await call('GET', `${ADM}/share-link`, t));
    expect(plain.path).toBe('/admission/BOP');
    expect(plain.open).toBe(true);
    expect(plain.can.share).toBe(true);
    const tagged = ok<ShareLinkDto>(await call('GET', `${ADM}/share-link?tag=hoarding-1`, t));
    expect(tagged.path).toBe('/admission/BOP?tag=hoarding-1');
    expect(tagged.tag).toBe('hoarding-1');
  });

  it('accepts letters, digits and dashes in a tag only', async () => {
    const t = await principal();
    expect(fields(await call('GET', `${ADM}/share-link?tag=bad%20tag`, t)).tag).toBe('Use letters, digits and dashes only');
    expect(fields(await call('GET', `${ADM}/share-link?tag=a_b`, t)).tag).toBeTruthy();
  });

  it('tells a Counsellor why sharing is not theirs and shows the closed state', async () => {
    const c = ok<ShareLinkDto>(await call('GET', `${ADM}/share-link`, await counsellor()));
    expect(c.can.share).toBe(false);
    expect(c.readOnlyReason).toContain('Administrative Officer');
    settingsOf(getDb(), bop()).open = false;
    expect(ok<ShareLinkDto>(await call('GET', `${ADM}/share-link`, await officer())).open).toBe(false);
    expect((await board(await officer())).can.share).toBe(true);
    expect((await board(await counsellor())).can.share).toBe(false);
  });
});

describe('admission settings', () => {
  const get = async (t: string) => ok<AdmissionSettingsDto>(await call('GET', `${ADM}/settings`, t));
  const put = (t: string, over: Record<string, unknown> = {}, base?: AdmissionSettingsDto['values']) => call('PUT', `${ADM}/settings`, t, { ...base, ...over });

  it('shows the saved values, the years that can be chosen and the seats per class', async () => {
    const s = await get(await officer());
    expect(s.saved).toBe(true);
    expect(s.values.open).toBe(true);
    expect(s.values.rteClass).toBe('nursery');
    expect(s.years.map((y) => y.status).sort()).toEqual(['current', 'upcoming']);
    expect(s.classes.find((c) => c.key === 'nursery')!.capacity).toBeGreaterThan(0);
    expect(s.can.edit).toBe(true);
    expect(s.docTypes).toHaveLength(8);
    expect(s.applicationsExist).toBe(getDb().applications.some((a) => a.schoolId === 'sch_bop'));
  });

  it('is edited by the Administrative Officer and the Principal and shown read only to the others', async () => {
    for (const who of [officer, principal]) expect((await get(await who())).can.edit).toBe(true);
    for (const who of [counsellor, receptionist, accountant, vice, viewOnly]) {
      const s = await get(await who());
      expect(s.can.edit).toBe(false);
      expect(s.readOnlyReason).toBeTruthy();
    }
    expect(code(await call('GET', `${ADM}/settings`, await teacher()))).toBe('NOT_ALLOWED');
    const t = await counsellor();
    expect(code(await put(t, {}, (await get(t)).values))).toBe('NOT_ALLOWED');
    const v = await viewOnly();
    expect(code(await put(v, {}, (await get(v)).values))).toBe('READ_ONLY');
  });

  it('saves changes, remembers who and when, and the public link follows', async () => {
    const t = await officer();
    const cur = (await get(t)).values;
    const res = ok<AdmissionSettingsDto>(await put(t, { open: false, offerDays: 10, registrationFee: 750, rtePercent: 20.5, visitSlotLimit: 6, escalationDays: 2, extras: ['category', 'apaar'] }, cur));
    expect(res.values).toMatchObject({ open: false, offerDays: 10, registrationFee: 750, rtePercent: 20.5, visitSlotLimit: 6, escalationDays: 2, extras: ['category', 'apaar'] });
    expect(res.updatedBy).toBe('Rohan Patel');
    expect(settingsOf(getDb(), bop()).offerDays).toBe(10);
    expect(getDb().events.some((e) => e.type === 'admission_settings_saved')).toBe(true);
    const pub = ok<PublicSchoolDto>(await call('GET', '/public/admission/BOP', null));
    expect(pub.open).toBe(false);
  });

  it('asks for the year and checks the numbers', async () => {
    const t = await officer();
    const cur = (await get(t)).values;
    expect(fields(await put(t, { yearId: null }, cur)).yearId).toBe('Choose the academic year you are admitting for');
    expect(fields(await put(t, { yearId: 'yr_none' }, cur)).yearId).toBe('Choose the academic year you are admitting for');
    for (const bad of [0, 61, 7.5, -3]) expect(fields(await put(t, { offerDays: bad }, cur)).offerDays).toBe('Enter whole days from 1 to 60');
    expect(code(await put(t, { offerDays: 1 }, cur))).toBe('OK');
    expect(code(await put(t, { offerDays: 60 }, cur))).toBe('OK');
    expect(fields(await put(t, { rtePercent: 101 }, cur)).rtePercent).toBe('Enter a number from 0 to 100');
    expect(fields(await put(t, { rtePercent: -1 }, cur)).rtePercent).toBeTruthy();
    expect(fields(await put(t, { visitSlotLimit: 0 }, cur)).visitSlotLimit).toBeTruthy();
    expect(fields(await put(t, { escalationDays: 31 }, cur)).escalationDays).toBeTruthy();
    expect(fields(await put(t, { registrationFee: -5 }, cur)).registrationFee).toBeTruthy();
    expect(fields(await put(t, { cutoffDate: '' }, cur)).cutoffDate).toBe('Enter the cut-off date');
    expect(fields(await put(t, { minAge: { nursery: 0 } }, cur)).minAge).toBeTruthy();
    expect(code(await put(t, { managementLimit: { nursery: -1 } }, cur))).toBe('VALIDATION_ERROR');
  });

  it('refuses classes the school does not teach and a document listed twice', async () => {
    const t = await officer();
    const cur = (await get(t)).values;
    bop().ranges = [{ from: 'nursery', to: '5', board: 'CBSE', medium: 'English' }];
    expect(fields(await put(t, { rteClass: '9', minAge: { nursery: 3 }, managementLimit: {} }, cur)).rteClass).toBeTruthy();
    expect(code(await put(t, { minAge: { '12': 17 } }, cur))).toBe('CLASS_UNKNOWN');
    expect(code(await put(t, { docRules: [cur.docRules[0], cur.docRules[0]], minAge: { nursery: 3 }, managementLimit: {} }, cur))).toBe('DOC_DUPLICATE');
  });

  it('keeps the year while applications exist', async () => {
    const t = await officer();
    const school = bop();
    const st = settingsOf(getDb(), school);
    const other = getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.id !== st.yearId && y.status !== 'closed')!;
    createApplication(getDb(), school, st, {
      firstName: 'Test', lastName: 'Child', gender: 'male', dob: '2023-05-05', classKey: 'nursery', mobile: '9876500001',
      address: { line1: 'x', city: 'Ahmedabad', state: 'Gujarat', pin: '380054' }, source: 'Walk-in', quota: 'general', by: 'Neha Shah', now: Date.now(), today: today(),
    });
    const s = await get(t);
    expect(s.applicationsExist).toBe(true);
    expect(s.yearLockedReason).toContain('applications already exist');
    const res = await put(t, { yearId: other.id }, s.values);
    expect(code(res)).toBe('YEAR_LOCKED');
    expect(fields(res).yearId).toBeTruthy();
    expect(code(await put(t, { offerDays: 9 }, s.values))).toBe('OK');
  });

  it('allows a year change while there are no applications', async () => {
    getDb().applications.length = 0;
    const t = await officer();
    const s = await get(t);
    const cur = s.years.find((y) => y.status === 'current')!;
    const res = ok<AdmissionSettingsDto>(await put(t, { yearId: cur.id }, s.values));
    expect(res.values.yearId).toBe(cur.id);
    expect(res.yearLockedReason).toBeNull();
  });

  it('does not open admissions for a year with no classes', async () => {
    getDb().applications.length = 0;
    const t = await officer();
    const s = await get(t);
    getDb().classes = getDb().classes.filter((c) => c.yearId !== s.values.yearId);
    const res = await put(t, { open: true }, s.values);
    expect(code(res)).toBe('NO_CLASSES');
    expect(fields(res).open).toContain('No classes in 2027-28');
    expect(code(await put(t, { open: false }, s.values))).toBe('OK');
  });

  it('makes defaults for a school with no saved settings', async () => {
    const sat = getDb().schools.find((s) => s.id === 'sch_sat') ?? getDb().schools.find((s) => s.id !== 'sch_bop' && s.orgId === bop().orgId)!;
    const t = await owner();
    const s = ok<AdmissionSettingsDto>(await call('GET', `/schools/${sat.id}/admissions/settings`, t));
    expect(s.saved).toBe(false);
    expect(s.values.open).toBe(false);
    expect(s.values.offerDays).toBe(7);
    expect(s.values.visitSlotLimit).toBe(4);
    expect(s.values.escalationDays).toBe(3);
  });

  it('is frozen when the school is suspended', async () => {
    const t = await principal();
    const cur = (await get(t)).values;
    bop().status = 'suspended';
    expect(code(await put(t, {}, cur))).toBe('SCHOOL_SUSPENDED');
    expect((await get(t)).can.edit).toBe(false);
  });
});

describe('registration fees', () => {
  function addFees(): ApplicationRecord[] {
    const db = getDb();
    db.applications.length = 0;
    const school = bop();
    const st = settingsOf(db, school);
    const make = (first: string, mode: 'Cash' | 'UPI' | 'Card', amount: number, at: number, quota: 'general' | 'rte' = 'general'): ApplicationRecord => {
      const a = createApplication(db, school, st, {
        firstName: first, lastName: 'Patel', gender: 'female', dob: '2023-05-05', classKey: 'nursery', mobile: '9876500002',
        address: { line1: 'x', city: 'Ahmedabad', state: 'Gujarat', pin: '380054' }, source: 'Walk-in', quota, by: 'Neha Shah', now: at, today: today(),
      });
      if (quota !== 'rte') a.fee = { amount, mode, reference: mode === 'Cash' ? '' : 'UTR12345', receiptNo: `REG/26/00${db.applications.length}`, collectedBy: 'Neha Shah', at, status: 'received' };
      return a;
    };
    return [make('Asha', 'Cash', 500, Date.now() - 3600_000), make('Bela', 'UPI', 500, Date.now() - 2 * 86_400_000), make('Chitra', 'Card', 500, Date.now() - 3 * 86_400_000), make('Disha', 'Cash', 0, Date.now(), 'rte')];
  }
  const fees = async (t: string) => ok<FeesDto>(await call('GET', `${ADM}/fees`, t));

  it('lists receipts newest first with counters, and leaves RTE children out', async () => {
    addFees();
    const f = await fees(await accountant());
    expect(f.rows.map((r) => r.childName)).toEqual(['Asha Patel', 'Bela Patel', 'Chitra Patel']);
    expect(f.counters.today).toEqual({ amount: 500, count: 1 });
    expect(f.counters.season).toEqual({ amount: 1500, count: 3 });
    expect(f.counters.cash).toEqual({ amount: 500, count: 1 });
    expect(f.counters.upiCard).toEqual({ amount: 1000, count: 2 });
    expect(f.rows.every((r) => r.quota !== 'rte')).toBe(true);
  });

  it('is empty for a new season and closed to roles with no fee access', async () => {
    getDb().applications.length = 0;
    expect((await fees(await principal())).rows).toHaveLength(0);
    expect(code(await call('GET', `${ADM}/fees`, await teacher()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${ADM}/fees`, await receptionist()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${ADM}/fees`, await counsellor()))).toBe('OK');
  });

  it('lets the Administrative Officer ask for a cancellation with a reason, and not a Counsellor', async () => {
    const [a] = addFees();
    const c = await call('POST', `${ADM}/fees/${a!.id}/cancel-request`, await counsellor(), { reason: 'Paid twice by mistake' });
    expect(code(c)).toBe('NOT_ALLOWED');
    const f = await fees(await counsellor());
    expect(f.can.requestCancel).toBe(false);
    expect(f.requestReason).toContain('Administrative Officer');
    const o = await officer();
    expect(fields(await call('POST', `${ADM}/fees/${a!.id}/cancel-request`, o, { reason: 'x' })).reason).toBeTruthy();
    const row = ok<FeeRowDto>(await call('POST', `${ADM}/fees/${a!.id}/cancel-request`, o, { reason: 'Paid twice by mistake' }));
    expect(row.status).toBe('cancel_requested');
    expect(row.cancel?.requestedBy).toBe('Rohan Patel');
    expect(code(await call('POST', `${ADM}/fees/${a!.id}/cancel-request`, o, { reason: 'Paid twice by mistake' }))).toBe('ALREADY_REQUESTED');
    expect(a!.timeline.at(-1)!.text).toContain('Cancellation of receipt');
  });

  it('lets the Accountant or Principal approve, never the maker, and keeps the receipt', async () => {
    const [a] = addFees();
    ok(await call('POST', `${ADM}/fees/${a!.id}/cancel-request`, await officer(), { reason: 'Paid twice by mistake' }));
    const f = await fees(await accountant());
    expect(f.pendingCancellations).toBe(1);
    expect(f.rows.find((r) => r.applicationId === a!.id)!.canDecide).toBe(true);
    expect(code(await call('POST', `${ADM}/fees/${a!.id}/cancel-decision`, await officer(), { approve: true }))).toBe('NOT_ALLOWED');
    const done = ok<FeeRowDto>(await call('POST', `${ADM}/fees/${a!.id}/cancel-decision`, await accountant(), { approve: true, note: 'Checked with the parent' }));
    expect(done.status).toBe('cancelled');
    expect(done.cancel).toMatchObject({ decidedBy: 'Rakesh Shah', approved: true });
    expect(a!.fee?.receiptNo).toBeTruthy();
    const after = await fees(await principal());
    expect(after.rows).toHaveLength(3);
    expect(after.counters.season.count).toBe(2);
    expect(code(await call('POST', `${ADM}/fees/${a!.id}/cancel-request`, await officer(), { reason: 'Again please' }))).toBe('ALREADY_CANCELLED');
  });

  it('does not let the Principal decide a cancellation the Principal asked for', async () => {
    const [a, b] = addFees();
    const p = await principal();
    ok(await call('POST', `${ADM}/fees/${a!.id}/cancel-request`, p, { reason: 'Wrong amount entered' }));
    const own = await call('POST', `${ADM}/fees/${a!.id}/cancel-decision`, p, { approve: true });
    expect(code(own)).toBe('MAKER_CANNOT_DECIDE');
    expect(message(own)).toContain('Someone else');
    const row = (await fees(p)).rows.find((r) => r.applicationId === a!.id)!;
    expect(row.canDecide).toBe(false);
    expect(row.decideReason).toContain('You asked');
    expect(code(await call('POST', `${ADM}/fees/${a!.id}/cancel-decision`, await accountant(), { approve: true }))).toBe('OK');
    // the Principal approves a request from the Administrative Officer
    ok(await call('POST', `${ADM}/fees/${b!.id}/cancel-request`, await officer(), { reason: 'Child joined elsewhere' }));
    expect(code(await call('POST', `${ADM}/fees/${b!.id}/cancel-decision`, p, { approve: true }))).toBe('OK');
  });

  it('puts a refused cancellation back to received and allows a new request', async () => {
    const [a] = addFees();
    ok(await call('POST', `${ADM}/fees/${a!.id}/cancel-request`, await officer(), { reason: 'Paid twice by mistake' }));
    const row = ok<FeeRowDto>(await call('POST', `${ADM}/fees/${a!.id}/cancel-decision`, await accountant(), { approve: false, note: 'Only one receipt found' }));
    expect(row.status).toBe('received');
    expect(row.cancel?.approved).toBe(false);
    expect(code(await call('POST', `${ADM}/fees/${a!.id}/cancel-request`, await officer(), { reason: 'Please check again' }))).toBe('OK');
    expect(code(await call('POST', `${ADM}/fees/${a!.id}/cancel-decision`, await accountant(), { approve: true }))).toBe('OK');
    expect(code(await call('POST', `${ADM}/fees/${a!.id}/cancel-decision`, await accountant(), { approve: true }))).toBe('NOT_REQUESTED');
  });

  it('cannot decide when nothing was requested, when the receipt is missing, or when the school is frozen', async () => {
    const [a] = addFees();
    expect(code(await call('POST', `${ADM}/fees/${a!.id}/cancel-decision`, await accountant(), { approve: true }))).toBe('NOT_REQUESTED');
    expect(code(await call('POST', `${ADM}/fees/app_missing/cancel-request`, await officer(), { reason: 'Something wrong' }))).toBe('NOT_FOUND');
    const o = await officer();
    bop().status = 'archived';
    expect(code(await call('POST', `${ADM}/fees/${a!.id}/cancel-request`, o, { reason: 'Something wrong' }))).toBe('SCHOOL_ARCHIVED');
  });
});

describe('RTE import', () => {
  const HEAD = ['Child Name', 'Surname', 'Date of Birth', 'Gender', 'Parent Name', 'Mobile', 'Category', 'Allotment No'];
  const mappingFor = (headers: string[]) => guessRteMapping(headers);
  const body = (rows: string[][], over: Record<string, unknown> = {}, headers = HEAD) => ({ fileName: 'rte-round-1.csv', round: 1, headers, rows, mapping: mappingFor(headers), ...over });
  const good = (n: number): string[][] => Array.from({ length: n }, (_, i) => [`Rte${String.fromCharCode(97 + i)}`, 'Solanki', '12/05/2023', i % 2 ? 'Female' : 'Male', 'Hiren Solanki', `98765${String(40000 + i)}`, 'SC', `RTE/27/${i}`]);
  const check = (t: string, b: unknown) => call('POST', `${ADM}/rte-import/check`, t, b);
  const run = (t: string, b: unknown) => call('POST', `${ADM}/rte-import`, t, b);
  const state = async (t: string) => ok<RteImportStateDto>(await call('GET', `${ADM}/rte-import`, t));

  it('reads the headings of a state file', () => {
    expect(guessRteField('Child Name')).toBe('firstName');
    expect(guessRteField('DOB')).toBe('dob');
    expect(guessRteField('Date of Birth')).toBe('dob');
    expect(guessRteField('Parent mobile')).toBe('mobile');
    expect(guessRteField('Father Name')).toBe('parentName');
    expect(guessRteField('Allotment number')).toBe('allotmentNo');
    expect(guessRteField('Colour')).toBeNull();
    expect(guessRteMapping(HEAD)).toMatchObject({ firstName: 0, lastName: 1, dob: 2, gender: 3, parentName: 4, mobile: 5, category: 6, allotmentNo: 7 });
    expect(guessRteMapping(['Name', 'Child name']).firstName).toBe(0);
  });

  it('shows the RTE class, the reserved seats and who can import', async () => {
    getDb().applications.length = 0;
    const s = await state(await officer());
    expect(s.rteClass).toEqual({ key: 'nursery', label: 'Nursery' });
    expect(s.seats.reserved).toBeGreaterThan(0);
    expect(s.seats.taken).toBe(0);
    expect(s.seats.left).toBe(s.seats.reserved);
    expect(s.can.import).toBe(true);
    expect(s.nextRound).toBe(1);
    const c = await state(await counsellor());
    expect(c.can.import).toBe(false);
    expect(c.reason).toBeTruthy();
    expect(code(await check(await counsellor(), body(good(1))))).toBe('NOT_ALLOWED');
    expect(code(await check(await viewOnly(), body(good(1))))).toBe('READ_ONLY');
  });

  it('cannot import until the RTE entry class is set', async () => {
    const t = await officer();
    settingsOf(getDb(), bop()).rteClass = null;
    const s = await state(t);
    expect(s.can.import).toBe(false);
    expect(s.reason).toBe('Set the RTE entry class in Admission settings first.');
    expect(code(await check(t, body(good(1))))).toBe('IMPORT_NOT_POSSIBLE');
  });

  it('cannot import when no seats are reserved', async () => {
    const t = await officer();
    settingsOf(getDb(), bop()).rtePercent = 0;
    expect((await state(t)).reason).toContain('No RTE seats are reserved');
  });

  it('asks for the columns of the two required fields', async () => {
    getDb().applications.length = 0;
    const t = await officer();
    const headers = ['Child Name', 'Mobile'];
    const r = ok<RteCheckDto>(await check(t, body([['Aarav', '9876540000']], {}, headers)));
    expect(r.missing).toEqual(['Date of birth']);
    expect(r.rows).toHaveLength(0);
    expect(code(await run(t, body([['Aarav', '9876540000']], {}, headers)))).toBe('MAPPING_INCOMPLETE');
    expect(code(await check(t, body(good(1), { mapping: { dob: 0, firstName: 0 } })))).toBe('COLUMN_USED');
    expect(code(await check(t, body(good(1), { mapping: { dob: 40, firstName: 0 } })))).toBe('COLUMN_UNKNOWN');
  });

  it('checks rows: clean, duplicate inside the file, duplicate of an open application, and errors', async () => {
    getDb().applications.length = 0;
    const t = await officer();
    const school = bop();
    createApplication(getDb(), school, settingsOf(getDb(), school), {
      firstName: 'Exist', lastName: 'Child', gender: 'male', dob: '2023-03-03', classKey: 'nursery', mobile: '9876500003',
      address: { line1: 'x', city: 'Ahmedabad', state: 'Gujarat', pin: '380054' }, source: 'Walk-in', quota: 'general', by: 'Neha Shah', now: Date.now(), today: today(),
    });
    const rows = [
      ['Aarav', 'Patel', '14/08/2023', 'Male', 'Dinesh', '9876540001', 'SC', 'A1'],
      ['aarav', 'Patel', '14/08/2023', 'Male', 'Dinesh', '9876540001', 'SC', 'A2'],
      ['Exist', 'Child', '03/03/2023', 'Male', '', '', '', ''],
      ['Bela', 'Patel', '31/02/2023', '', '', '', '', ''],
      ['', 'Patel', '14/08/2023', '', '', '', '', ''],
      ['Chitra', 'Patel', '', '', '', '', '', ''],
      ['Disha', 'Patel', '14/08/2023', 'Robot', '', '', '', ''],
      ['Esha', 'Patel', '14/08/2023', '', '', '12345', '', ''],
      ['Farah', 'Patel', '2999-01-01', '', '', '', '', ''],
      ['', '', '', '', '', '', '', ''],
    ];
    const r = ok<RteCheckDto>(await check(t, body(rows)));
    expect(r.summary).toMatchObject({ toAdd: 1, duplicates: 2, errors: 6, total: 9 });
    const by = (n: number) => r.rows.find((x) => x.row === n)!;
    expect(by(2).status).toBe('ok');
    expect(by(3)).toMatchObject({ status: 'duplicate', message: 'The same child is in the file already' });
    expect(by(4).message).toContain('open application');
    expect(by(5).message).toContain('not a real date');
    expect(by(6).message).toBe('Child name is missing');
    expect(by(7).message).toBe('Date of birth is missing');
    expect(by(8).message).toContain('Gender');
    expect(by(9).message).toBe('Enter a valid 10-digit mobile number');
    expect(by(10).message).toBe('Date of birth is in the future');
    expect(getDb().applications.filter((a) => a.quota === 'rte')).toHaveLength(0);
  });

  it('limits rows to the RTE seats of the entry class', async () => {
    getDb().applications.length = 0;
    const t = await officer();
    const s = await state(t);
    const r = ok<RteCheckDto>(await check(t, body(good(s.seats.left + 2))));
    expect(r.summary.toAdd).toBe(s.seats.left);
    expect(r.summary.errors).toBe(2);
    const last = r.rows.at(-1)!;
    expect(last).toMatchObject({ status: 'error', message: RTE_NO_SEAT });
    expect(code(await run(t, body(good(s.seats.left + 2))))).toBe('IMPORT_HAS_ERRORS');
    expect(getDb().applications).toHaveLength(0);
    expect(getDb().rteImports).toHaveLength(0);
  });

  it('refuses a wrong file type, an empty file and a file that is too long', async () => {
    getDb().applications.length = 0;
    const t = await officer();
    expect(fields(await check(t, body(good(1), { fileName: 'list.pdf' }))).fileName).toBe('Choose an Excel (.xlsx) or CSV file');
    expect(code(await check(t, body([['', '', '', '', '', '', '', '']])))).toBe('NO_ROWS');
    expect(code(await check(t, body(Array.from({ length: 501 }, () => good(1)[0]!))))).toBe('TOO_MANY_ROWS');
    expect(fields(await check(t, body(good(1), { round: 0 }))).round).toBeTruthy();
    expect(fields(await check(t, body(good(1), { round: 1.5 }))).round).toBeTruthy();
  });

  it('adds RTE applications with no fee, keeps the source file and says how many were added and skipped', async () => {
    getDb().applications.length = 0;
    const t = await officer();
    const rows = [...good(2), good(1)[0]!];
    const res = ok<RteImportResultDto>(await run(t, body(rows, { fileName: 'allotment-round-1.xlsx', round: 2 })));
    expect(res).toMatchObject({ added: 2, skipped: 1, message: '2 applications added. 1 skipped.' });
    const apps = getDb().applications.filter((a) => a.rteImportId === res.importId);
    expect(apps).toHaveLength(2);
    for (const a of apps) {
      expect(a).toMatchObject({ quota: 'rte', stage: 'registered', classKey: 'nursery', source: 'RTE allotment list' });
      expect(a.fee).toBeUndefined();
      expect(a.documents.some((d) => d.type === 'income_certificate')).toBe(true);
      expect(a.number).toMatch(/^APP\/\d{2}\/\d{4}$/);
    }
    expect(apps[0]!.rteAllotmentNo).toBe('RTE/27/0');
    expect(apps[0]!.extras.category).toBe('SC');
    expect(apps[0]!.father).toMatchObject({ name: 'Hiren Solanki', mobile: '9876540000' });
    const s = await state(t);
    expect(s.history[0]).toMatchObject({ round: 2, fileName: 'allotment-round-1.xlsx', rowCount: 3, added: 2, skipped: 1, importedBy: 'Rohan Patel' });
    expect(s.nextRound).toBe(3);
    expect(s.seats.taken).toBe(2);
    expect(getDb().events.some((e) => e.type === 'rte_list_imported')).toBe(true);
  });

  it('counts seats taken by earlier rounds and skips the children already imported', async () => {
    getDb().applications.length = 0;
    const t = await officer();
    const first = await state(t);
    ok(await run(t, body(good(2))));
    const again = ok<RteCheckDto>(await check(t, body(good(3), { round: 2 })));
    expect(again.summary.duplicates).toBe(2);
    expect(again.summary.seatsLeft).toBe(first.seats.left - 2);
    const second = ok<RteImportResultDto>(await run(t, body(good(3), { round: 2 })));
    expect(second.message).toBe('1 application added. 2 skipped.');
    expect(code(await run(t, body(good(3), { round: 3 })))).toBe('NOTHING_TO_ADD');
  });

  it('splits one name column into first name and surname', async () => {
    getDb().applications.length = 0;
    const t = await officer();
    const headers = ['Name', 'DOB'];
    const res = ok<RteImportResultDto>(await run(t, body([['Aarav Kumar Patel', '14/08/2023']], {}, headers)));
    expect(res.added).toBe(1);
    const a = getDb().applications.find((x) => x.rteImportId === res.importId)!;
    expect(a).toMatchObject({ firstName: 'Aarav Kumar', lastName: 'Patel', gender: 'other', mobile: '' });
  });

  it('blocks the import for a frozen school and records nothing', async () => {
    getDb().applications.length = 0;
    const t = await officer();
    bop().status = 'archived';
    expect(code(await run(t, body(good(1))))).toBe('SCHOOL_ARCHIVED');
    expect(getDb().rteImports).toHaveLength(0);
  });
});

describe('public enquiry form', () => {
  const form = (over: Record<string, unknown> = {}) => ({
    firstName: 'Aarohi',
    lastName: 'Parekh',
    classKey: 'nursery',
    parentName: 'Jaydeep Parekh',
    mobile: '9876512345',
    source: 'Google search',
    consent: true,
    ...over,
  });
  const requestOtp = (over: Record<string, unknown> = {}) => call('POST', '/public/admission/BOP/otp', null, form(over));
  const submit = (challengeId: string, otp: string, over: Record<string, unknown> = {}) => call('POST', '/public/admission/BOP/enquiries', null, { ...form(over), challengeId, otp });
  const count = () => getDb().enquiries.filter((e) => e.schoolId === 'sch_bop').length;

  it('needs no sign in and shows the school, the classes and the choices', async () => {
    const s = ok<PublicSchoolDto>(await call('GET', '/public/admission/BOP', null));
    expect(s).toMatchObject({ schoolName: 'Demo School Bopal', schoolCode: 'BOP', open: true, prospectusPath: '/admission/BOP' });
    expect(s.classes.map((c) => c.key)).toContain('nursery');
    expect(s.sources).toContain('Google search');
    expect(s.sources).not.toContain('Walk-in');
    expect(ok<PublicSchoolDto>(await call('GET', '/public/admission/bop', null)).schoolCode).toBe('BOP');
  });

  it('answers an unknown or archived school with not found', async () => {
    expect(code(await call('GET', '/public/admission/NOPE', null))).toBe('NOT_FOUND');
    bop().status = 'archived';
    expect(code(await call('GET', '/public/admission/BOP', null))).toBe('NOT_FOUND');
  });

  it('shows the closed state and refuses a new enquiry while admissions are closed', async () => {
    settingsOf(getDb(), bop()).open = false;
    expect(ok<PublicSchoolDto>(await call('GET', '/public/admission/BOP', null)).open).toBe(false);
    const res = await requestOtp();
    expect(status(res)).toBe(403);
    expect(code(res)).toBe('ADMISSIONS_CLOSED');
    expect(message(res)).toBe('Admissions are closed.');
    expect(code(await submit('chl_x', '123456'))).toBe('ADMISSIONS_CLOSED');
  });

  it('checks the form before it sends a code', async () => {
    const before = getDb().outbox.length;
    const empty = await call('POST', '/public/admission/BOP/otp', null, {});
    expect(code(empty)).toBe('VALIDATION_ERROR');
    expect(fields(empty).firstName).toBe('Required');
    expect(fields(await requestOtp({ consent: false })).consent).toBe('Tick this to continue');
    expect(fields(await requestOtp({ mobile: '12345' })).mobile).toBeTruthy();
    expect(fields(await requestOtp({ source: 'Parent referral' })).referredBy).toBe('Required');
    expect(fields(await requestOtp({ classKey: 'class99' })).classKey).toBeTruthy();
    expect(getDb().outbox.length).toBe(before);
  });

  it('confirms the mobile with a code and adds the enquiry for the first Admission Counsellor', async () => {
    const ch = ok<PublicOtpDto>(await requestOtp());
    expect(ch.maskedMobile).toContain('2345');
    expect(ch.expiresInSec).toBeGreaterThan(200);
    const before = count();
    const otp = lastOtp();
    const done = ok<PublicDoneDto>(await submit(ch.challengeId, otp));
    expect(done.message).toBe('Thank you. The school will call you.');
    expect(count()).toBe(before + 1);
    const e = getDb().enquiries.at(-1)!;
    expect(e).toMatchObject({ firstName: 'Aarohi', channel: 'Website', source: 'Google search', stage: 'new', consent: true, createdBy: 'Parent (online form)' });
    expect(e.ownerStaffId).toBe(staffIdOf('per_neha'));
    expect(e.nextFollowUp).toBe(addDaysIso(today(), 1));
    expect(e.linkTag).toBeUndefined();
    expect(getDb().outbox.filter((m) => m.to === '9876512345' && m.body.includes('/admission/BOP')).map((m) => m.channel).sort()).toEqual(['sms', 'whatsapp']);
    expect(getDb().events.find((x) => x.type === 'new_online_enquiry')!.personId).toBe('per_neha');
    // the code cannot be used twice
    expect(code(await submit(ch.challengeId, otp))).toBe('CHALLENGE_NOT_FOUND');
  });

  it('records the channel QR and the tag of the link', async () => {
    const ch = ok<PublicOtpDto>(await requestOtp({ tag: 'hoarding-3', source: 'Hoarding' }));
    ok(await submit(ch.challengeId, lastOtp(), { tag: 'hoarding-3', source: 'Hoarding' }));
    expect(getDb().enquiries.at(-1)).toMatchObject({ channel: 'QR', linkTag: 'hoarding-3' });
    const ch2 = ok<PublicOtpDto>(await requestOtp({ mobile: '9876512399', tag: 'bad tag!' }));
    ok(await submit(ch2.challengeId, lastOtp(), { mobile: '9876512399', tag: 'bad tag!' }));
    expect(getDb().enquiries.at(-1)).toMatchObject({ channel: 'Website' });
    expect(getDb().enquiries.at(-1)!.linkTag).toBeUndefined();
  });

  it('rejects a wrong code, with tries left, and blocks after five', async () => {
    const ch = ok<PublicOtpDto>(await requestOtp());
    const wrong = await submit(ch.challengeId, lastOtp() === '111111' ? '222222' : '111111');
    expect(code(wrong)).toBe('OTP_INVALID');
    expect(details(wrong).triesLeft).toBe(4);
    for (let i = 0; i < 3; i++) await submit(ch.challengeId, '000000');
    const last = await submit(ch.challengeId, '000000');
    expect(status(last)).toBe(423);
    expect(code(last)).toBe('OTP_BLOCKED');
    expect(code(await requestOtp())).toBe('OTP_BLOCKED');
  });

  it('refuses a code sent to another number, a missing challenge and a code from another form', async () => {
    const ch = ok<PublicOtpDto>(await requestOtp());
    expect(code(await submit(ch.challengeId, lastOtp(), { mobile: '9876599999' }))).toBe('CHALLENGE_MOBILE');
    expect(code(await submit('chl_nope', '123456'))).toBe('CHALLENGE_NOT_FOUND');
    expect(fields(await submit(ch.challengeId, '12')).otp).toBeTruthy();
  });

  it('does not make a second enquiry when the same form is sent again', async () => {
    const ch = ok<PublicOtpDto>(await requestOtp());
    ok(await submit(ch.challengeId, lastOtp()));
    const n = count();
    const ch2 = ok<PublicOtpDto>(await requestOtp());
    const again = ok<PublicDoneDto>(await submit(ch2.challengeId, lastOtp()));
    expect(again.message).toBe('Thank you. The school will call you.');
    expect(count()).toBe(n);
    expect(getDb().enquiries.at(-1)!.followUps.at(-1)!.note).toContain('sent the enquiry form again');
  });

  it('limits codes to five an hour and an early resend', async () => {
    const ch = ok<PublicOtpDto>(await requestOtp());
    const soon = await call('POST', '/public/admission/BOP/otp/resend', null, { challengeId: ch.challengeId });
    expect(code(soon)).toBe('RESEND_TOO_SOON');
    expect(code(await call('POST', '/public/admission/BOP/otp/resend', null, { challengeId: 'chl_nope' }))).toBe('CHALLENGE_NOT_FOUND');
    for (let i = 0; i < 4; i++) ok(await requestOtp());
    expect(status(await requestOtp())).toBe(429);
  });

  it('shows the new online enquiry on the board with the Website channel and the counsellor as owner', async () => {
    const ch = ok<PublicOtpDto>(await requestOtp());
    ok(await submit(ch.challengeId, lastOtp()));
    const b = await board(await counsellor(), '?q=aarohi');
    expect(b.items).toHaveLength(1);
    expect(b.items[0]).toMatchObject({ channel: 'Website', ownerName: 'Neha Shah', stage: 'new' });
  });

  it('cannot send an enquiry when the school has no admission desk', async () => {
    for (const st of getDb().staff.filter((s) => s.schoolId === 'sch_bop')) st.status = 'left';
    const ch = ok<PublicOtpDto>(await requestOtp());
    expect(code(await submit(ch.challengeId, lastOtp()))).toBe('NO_OWNER');
  });
});
