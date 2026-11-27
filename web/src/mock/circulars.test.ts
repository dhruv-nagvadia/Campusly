import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { ApprovalsDto, RequestDetailDto } from '@/api/dto/approvals';
import type {
  AudienceCountDto,
  AudienceOptionsDto,
  CircularDetailDto,
  CircularInputDto,
  CircularListDto,
  CircularSentDto,
  CommunicationHomeDto,
  CommunicationRulesResultDto,
  CreditsDto,
  FamilyReadListDto,
  NoticesDto,
  ParentCircularDto,
  ParentCircularListDto,
  PublicCircularDto,
  RemindResultDto,
  RunDueResultDto,
  StudentNoticeDto,
  StudentNoticesDto,
  UndeliveredDto,
} from '@/api/dto/communication';
import { pinWorkingDay } from '@/test/pinWorkingDay';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';
import { approversFor } from './circularAccess';
import { dayOf } from './collectionService';
import { tokenOf } from './communicationDelivery';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string>; details?: Record<string, unknown> } } };

const call = (method: string, url: string, token: string | undefined, body?: unknown, params?: Record<string, string>): Promise<Res> => handleMockRequest({ method, url, body, ...(token ? { token } : {}), ...(params ? { params } : {}) });
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
const status = (res: Res) => ('error' in res ? res.error.status : 200);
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
const kiran = () => signIn('9825030001', school('principal'));
const rohan = () => signIn('9825040001', school('administrative_officer'));
const isha = () => signIn('9825050001', school('teacher')); // class teacher of 11-A
const anjali = () => signIn('9825030006', school('coordinator')); // scope: Middle and Secondary 6-10
const sunil = () => signIn('9825030005', school('section_head')); // scope: Primary 1-5
const neha = () => signIn('9825040002', school('counsellor'));
const owner = () => signIn('9825020001', (w) => w.kind === 'trust');
const nirav = () => signIn('9825070001', (w) => w.roleKey === 'parent');

const C = '/schools/sch_bop/circulars';
const COM = '/schools/sch_bop/communication';
const HOUR = 3_600_000;
let seq = 0;
const rid = (): string => `cir-test-${++seq}-${Math.random().toString(36).slice(2, 8)}`;

let day = '';
/** Sets the clock to a time of day (IST) on the pinned working day, `plusDays` later. */
const clock = (hhmm: string, plusDays = 0): void => {
  const d = new Date(`${day}T${hhmm}:00+05:30`);
  vi.setSystemTime(d.getTime() + plusDays * 24 * HOUR);
};

pinWorkingDay();
day = dayOf(Date.now());

beforeEach(() => {
  // the clock first: the seed is cached per minute, so every test builds it at the same time and only the first pays for it
  clock('10:00');
  useFreshMockDb();
  setMockLatency(0, 0);
});

const classId = (key: string): string => getDb().classes.find((c) => c.schoolId === 'sch_bop' && c.key === key && c.yearId === getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')?.id)!.id;
const ishaDivision = (): string => getDb().classTeachers.find((r) => r.staffId === 'BOP-0014' && r.role === 'class' && !r.to)!.divisionId;
const otherDivision = (): string => getDb().divisions.find((d) => d.schoolId === 'sch_bop' && d.id !== ishaDivision() && getDb().enrolments.some((e) => e.divisionId === d.id))!.id;
const body = (over: Partial<CircularInputDto> = {}): CircularInputDto => ({
  kind: 'circular',
  title: 'Sports day on Friday',
  body: 'Sports day is on Friday. Students come in house colours.',
  audience: { type: 'school', ids: [] },
  channels: ['app', 'whatsapp'],
  attachments: [],
  clientRequestId: rid(),
  ...over,
});
const send = (tok: string, over: Partial<CircularInputDto> = {}) => call('POST', C, tok, body(over));
const sendOk = async (tok: string, over: Partial<CircularInputDto> = {}): Promise<CircularSentDto> => ok<CircularSentDto>(await send(tok, over));
const detail = async (tok: string, id: string) => ok<CircularDetailDto>(await call('GET', `${C}/${id}`, tok));
const runDue = async (tok: string) => ok<RunDueResultDto>(await call('POST', `${COM}/run-due`, tok));
const rec = (id: string) => getDb().circulars.find((c) => c.id === id)!;
const seeded = (title: string) => getDb().circulars.find((c) => c.title.startsWith(title))!;

describe('14a-1 seed', () => {
  it('has circulars in every state, credits at 1,164 and no needless rows', () => {
    const db = getDb();
    expect(new Set(db.circulars.map((c) => c.status))).toEqual(new Set(['sent', 'awaiting', 'returned', 'withdrawn']));
    expect(db.circulars.every((c) => /^CIR\/26\/\d{4}$/.test(c.number))).toBe(true);
    expect(db.circulars.some((c) => c.emergency)).toBe(true);
    expect(db.circulars.some((c) => c.audience.type === 'staff')).toBe(true);
    expect(db.circulars.some((c) => c.correctsId)).toBe(true);
    expect(db.messageCredits.find((m) => m.schoolId === 'sch_bop')?.balance).toBe(1164);
    expect(db.circularDeliveries.every((d) => d.status === 'delivered' || d.reason)).toBe(true);
    const family = new Set<string>();
    for (const r of db.circularReads) {
      const k = `${r.circularId}|${r.familyId ?? r.staffId}`;
      expect(family.has(k)).toBe(false);
      family.add(k);
    }
  });
});

describe('14a-1 seed: the demo parent', () => {
  it('has exactly two unread circulars (and three polls and consent forms, see forms.test.ts) for the Sharma family on a fresh seed', async () => {
    const list = ok<ParentCircularListDto>(await call('GET', '/parent/circulars', await nirav()));
    const plain = list.items.filter((i) => i.kind === 'circular');
    expect(plain.length).toBe(2);
    expect(plain.every((i) => i.unread)).toBe(true);
    expect(list.items.length).toBe(5);
    expect(getDb().circulars.length).toBe(15);
    expect(getDb().circulars.filter((c) => c.kind === 'circular').length).toBe(11);
  });
});

describe('the audience', () => {
  it('counts a family once however many children it has', async () => {
    const db = getDb();
    const per = new Map<string, number>();
    const yearId = db.academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!.id;
    for (const e of db.enrolments) {
      if (e.schoolId !== 'sch_bop' || e.yearId !== yearId || (e.status !== 'active' && e.status !== 'detained')) continue;
      const st = db.students.find((s) => s.id === e.studentId)!;
      per.set(st.familyId, (per.get(st.familyId) ?? 0) + 1);
    }
    expect([...per.values()].some((n) => n > 1)).toBe(true);
    const tok = await kiran();
    const count = ok<AudienceCountDto>(await call('GET', `${COM}/audience-count`, tok, undefined, { type: 'school', ids: '', channels: 'app,whatsapp' }));
    expect(count.families).toBe(per.size);
    expect(count.guardians).toBeLessThanOrEqual(count.families * 4);
    expect(count.estimate).toBe(count.guardians);
    const sent = await sendOk(tok);
    expect(rec(sent.id).familyIds.length).toBe(per.size);
    expect(new Set(rec(sent.id).familyIds).size).toBe(per.size);
    expect(sent.message).toBe(`Sent to ${per.size} families`);
  });

  it('reaches guardians once per mobile number', async () => {
    const tok = await kiran();
    const sent = await sendOk(tok, { channels: ['app', 'whatsapp', 'sms'] });
    const rows = getDb().circularDeliveries.filter((d) => d.circularId === sent.id && d.step === 'wait' && d.channel === 'whatsapp');
    const first = new Set(rows.map((r) => r.guardianId));
    expect(first.size).toBe(rows.length);
  });

  it('refuses an empty audience, a poll without options and a route', async () => {
    const tok = await kiran();
    const db = getDb();
    const y = db.academicYears.find((v) => v.schoolId === 'sch_bop' && v.status === 'current')!;
    const empty = { id: 'div_empty_test', schoolId: 'sch_bop', yearId: y.id, classId: classId('7'), name: 'Z', capacity: 40, enrolled: 0 };
    db.divisions.push(empty as (typeof db.divisions)[number]);
    const r = await send(tok, { audience: { type: 'division', ids: [empty.id] } });
    expect(code(r)).toBe('EMPTY_AUDIENCE');
    // polls and consent forms are built in 14a-2: they are checked, not refused (see forms.test.ts)
    expect(code(await send(tok, { kind: 'poll' }))).toBe('VALIDATION_ERROR');
    expect(code(await send(tok, { kind: 'consent' }))).toBe('VALIDATION_ERROR');
    expect(code(await send(tok, { audience: { type: 'route', ids: ['r1'] } }))).toBe('AUDIENCE_NOT_ALLOWED');
    expect(db.circulars.filter((c) => c.title === 'Sports day on Friday').length).toBe(0);
  });
});

describe('who may send what', () => {
  it('lets the office send to everyone, the staff and any class', async () => {
    const k = await kiran();
    expect((await sendOk(k)).status).toBe('sent');
    expect((await sendOk(k, { audience: { type: 'class', ids: [classId('7')] } })).status).toBe('sent');
    const r = await rohan();
    expect((await sendOk(r, { audience: { type: 'staff', ids: [] } })).message).toMatch(/^Sent to \d+ staff$/);
    const sent = await sendOk(r);
    expect(sent.status).toBe('sent');
  });

  it('keeps a Coordinator and a Section Head inside their scope and away from "all parents"', async () => {
    const a = await anjali();
    expect(code(await send(a))).toBe('AUDIENCE_NOT_ALLOWED');
    expect(code(await send(a, { audience: { type: 'staff', ids: [] } }))).toBe('AUDIENCE_NOT_ALLOWED');
    expect(code(await send(a, { audience: { type: 'class', ids: [classId('11')] } }))).toBe('AUDIENCE_NOT_ALLOWED');
    expect((await sendOk(a, { audience: { type: 'class', ids: [classId('7')] } })).status).toBe('sent');
    const s = await sunil();
    expect(code(await send(s, { audience: { type: 'class', ids: [classId('7')] } }))).toBe('AUDIENCE_NOT_ALLOWED');
    expect((await sendOk(s, { audience: { type: 'class', ids: [classId('3')] } })).status).toBe('sent');
    const options = ok<AudienceOptionsDto>(await call('GET', `${COM}/audience-options`, a));
    expect(options.types).toEqual(['class', 'division']);
    expect(options.scopeLine).toBe('Your scope: Middle and Secondary 6-10');
    expect(options.classes.map((c) => c.label)).not.toContain('Class 11');
    expect(options.canEmergency).toBe(false);
  });

  it('lets a teacher write to own divisions only, through approval', async () => {
    const t = await isha();
    const own = ishaDivision();
    expect(code(await send(t))).toBe('AUDIENCE_NOT_ALLOWED');
    expect(code(await send(t, { audience: { type: 'class', ids: [classId('11')] } }))).toBe('AUDIENCE_NOT_ALLOWED');
    expect(code(await send(t, { audience: { type: 'division', ids: [otherDivision()] } }))).toBe('AUDIENCE_NOT_ALLOWED');
    expect(code(await send(t, { audience: { type: 'staff', ids: [] } }))).toBe('AUDIENCE_NOT_ALLOWED');
    const sent = await sendOk(t, { audience: { type: 'division', ids: [own] } });
    expect(sent.status).toBe('awaiting');
    expect(sent.requestNo).toMatch(/^REQ-\d{4}$/);
    const options = ok<AudienceOptionsDto>(await call('GET', `${COM}/audience-options`, t));
    expect(options.types).toEqual(['division']);
    expect(options.needsApproval).toBe(true);
    expect(options.approverText).toBe('the Principal');
    expect(options.approverByDivision?.[own]).toBe('the Principal');
    expect(Object.keys(options.approverByDivision ?? {}).sort()).toEqual(options.divisions.map((d) => d.id).sort());
    expect(Object.values(options.approverByDivision ?? {}).some((t) => t === 'Anjali Mehta')).toBe(true);
    expect(code(await send(t, { emergency: true, audience: { type: 'division', ids: [own] } }))).toBe('EMERGENCY_NOT_ALLOWED');
  });

  it('refuses a role that is not a sender, a trustee and a student-like role', async () => {
    expect(code(await send(await neha()))).toBe('NOT_ALLOWED');
    expect(code(await send(await owner()))).toBe('READ_ONLY');
    expect(code(await call('GET', `${COM}/audience-options`, await neha()))).toBe('NOT_ALLOWED');
  });

  it('lets only the office tick Emergency and does not wait or hold it', async () => {
    clock('21:30');
    const k = await kiran();
    expect((await call('GET', `${COM}/audience-options`, k).then((r) => ok<AudienceOptionsDto>(r))).canEmergency).toBe(true);
    const sent = await sendOk(k, { emergency: true, channels: ['app', 'whatsapp'], audience: { type: 'class', ids: [classId('7')] } });
    const d = await detail(k, sent.id);
    const wa = d.steps.find((s) => s.key === 'whatsapp')!;
    expect(wa.doneAt).not.toBeNull();
    expect(wa.held).toBe(false);
    expect(d.emergency).toBe(true);
  });
});

describe('field checks', () => {
  it('names the field of each mistake and saves nothing', async () => {
    const k = await kiran();
    const before = getDb().circulars.length;
    expect(fields(await send(k, { title: '  ' })).title).toBe('Write a title');
    expect(fields(await send(k, { body: '' })).body).toBe('Write a message');
    expect(fields(await send(k, { channels: [] })).channels).toBe('Pick at least one channel');
    expect(fields(await send(k, { audience: { type: 'class', ids: [] } })).audience).toBe('Choose who this is for');
    expect(fields(await send(k, { title: 'x'.repeat(121) })).title).toMatch(/120/);
    const many = Array.from({ length: 6 }, (_, i) => ({ name: `f${i}.pdf`, size: 1000, type: 'application/pdf' }));
    const limit = await send(k, { attachments: many });
    expect(code(limit)).toBe('ATTACHMENT_LIMIT');
    expect(fields(limit).attachments).toBe('Attach up to 5 files.');
    const bad = await send(k, { attachments: [{ name: 'run.exe', size: 10, type: '' }] });
    expect(code(bad)).toBe('FILE_INVALID');
    expect(fields(bad).attachments).toBe('Only PDF, JPG, PNG, DOCX or XLSX files are allowed.');
    expect(code(await send(k, { attachments: [{ name: 'big.pdf', size: 11 * 1024 * 1024, type: '' }] }))).toBe('FILE_INVALID');
    expect(getDb().circulars.length).toBe(before);
  });

  it('numbers circulars in one series and sends a repeated request once', async () => {
    const k = await kiran();
    const before = getDb().circulars.length;
    const key = rid();
    const a = await sendOk(k, { clientRequestId: key, audience: { type: 'class', ids: [classId('7')] } });
    const b = await sendOk(k, { clientRequestId: key, audience: { type: 'class', ids: [classId('7')] } });
    expect(b.id).toBe(a.id);
    expect(getDb().circulars.length).toBe(before + 1);
    const c = await sendOk(k, { audience: { type: 'class', ids: [classId('7')] } });
    expect(Number(c.number.slice(-4))).toBe(Number(a.number.slice(-4)) + 1);
  });

  it('refuses a closed year', async () => {
    const db = getDb();
    for (const y of db.academicYears) if (y.schoolId === 'sch_bop') y.status = 'closed' as typeof y.status;
    expect(code(await send(await kiran()))).toBe('YEAR_NOT_CURRENT');
  });
});

describe('teacher circular approval', () => {
  const draft = (tok: string, over: Partial<CircularInputDto> = {}) => sendOk(tok, { audience: { type: 'division', ids: [ishaDivision()] }, ...over });

  it('goes to the Principal, who approves it, and only then reaches parents', async () => {
    const t = await isha();
    const sent = await draft(t);
    const c = rec(sent.id);
    expect(c.status).toBe('awaiting');
    expect(c.familyIds.length).toBeGreaterThan(0);
    expect(getDb().circularDeliveries.some((d) => d.circularId === c.id)).toBe(false);
    const k = await kiran();
    const inbox = ok<ApprovalsDto>(await call('GET', '/approvals', k, undefined, { type: 'circulars' }));
    const row = inbox.items.find((i) => i.no === sent.requestNo)!;
    expect(row.actionLabel).toBe('Teacher circular');
    expect(row.can.decide).toBe(true);
    const req = ok<RequestDetailDto>(await call('GET', `/approvals/${row.id}`, k));
    expect(req.lines.find((l) => l.label === 'To')?.text).toMatch(/parents$/);
    expect(req.recordHref).toBe(`/schools/sch_bop/circulars/${c.id}`);
    ok(await call('POST', `/approvals/${row.id}/approve`, k, {}));
    expect(rec(sent.id).status).toBe('sent');
    expect(rec(sent.id).steps.find((s) => s.key === 'app')?.doneAt).not.toBeNull();
    const d = await detail(t, sent.id);
    expect(d.approval?.text).toBe('Approved by Kiran Desai');
    expect(lastSmsTo('9825050001')).toBe('Your circular is sent to parents.');
  });

  it('never lets the writer approve, and the Principal alone decides a class 11 circular', async () => {
    const t = await isha();
    const sent = await draft(t);
    const req = getDb().approvalRequests.find((r) => r.recordId === sent.id)!;
    expect(code(await call('POST', `/approvals/${req.id}/approve`, t, {}))).toBe('MAKER_CHECKER');
    expect(code(await call('POST', `/approvals/${req.id}/approve`, await anjali(), {}))).toBe('WRONG_APPROVER');
    const db = getDb();
    const school = db.schools.find((s) => s.id === 'sch_bop')!;
    const div7 = db.divisions.find((d) => d.classId === classId('7'))!.id;
    // Anjali writes for class 7: she is never her own approver, so the Principal decides
    const own = approversFor(db, school, 'coordinator', [div7], 'per_anjali', day);
    expect(own.personIds).toEqual([]);
    expect(own.text).toBe('the Principal');
    const other = approversFor(db, school, 'coordinator', [div7], 'per_isha', day);
    expect(other.personIds).toEqual(['per_anjali']);
    expect(other.text).toBe('Anjali Mehta');
    expect(approversFor(db, school, 'either', [div7], 'per_isha', day).personIds).toContain('per_anjali');
    expect(approversFor(db, school, 'principal', [div7], 'per_isha', day).personIds).toEqual([]);
  });

  it('returns it with a reason of 5 to 300 characters, lets the writer edit and send again', async () => {
    const t = await isha();
    const sent = await draft(t);
    const k = await kiran();
    const req = getDb().approvalRequests.find((r) => r.recordId === sent.id)!;
    expect(code(await call('POST', `/approvals/${req.id}/reject`, k, { note: 'Four' }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', `/approvals/${req.id}/reject`, k, { note: 'x'.repeat(301) }))).toBe('VALIDATION_ERROR');
    ok(await call('POST', `/approvals/${req.id}/reject`, k, { note: 'Add the date.' }));
    const d = await detail(t, sent.id);
    expect(d.status).toBe('returned');
    expect(d.returnedReason).toBe('Add the date.');
    expect(d.can.edit).toBe(true);
    expect(d.tag).toBe('Returned');
    const again = ok<CircularSentDto>(await call('PUT', `${C}/${sent.id}`, t, body({ title: 'Edited title', audience: { type: 'division', ids: [ishaDivision()] } })));
    expect(again.id).toBe(sent.id);
    expect(again.status).toBe('awaiting');
    expect(rec(sent.id).title).toBe('Edited title');
    expect(getDb().approvalRequests.filter((r) => r.recordId === sent.id && r.status === 'Pending').length).toBe(1);
    expect(code(await call('PUT', `${C}/${sent.id}`, await kiran(), body()))).toBe('NOT_EDITABLE');
  });

  it('lets only the writer draw it back while it waits', async () => {
    const t = await isha();
    const sent = await draft(t);
    expect(code(await call('POST', `${C}/${sent.id}/cancel`, await kiran()))).toBe('NOT_CANCELLABLE');
    ok(await call('POST', `${C}/${sent.id}/cancel`, t));
    expect(rec(sent.id).status).toBe('cancelled');
    expect(getDb().approvalRequests.find((r) => r.recordId === sent.id)?.status).toBe('Withdrawn');
    expect(code(await call('POST', `${C}/${sent.id}/cancel`, t))).toBe('NOT_CANCELLABLE');
    expect(code(await call('PUT', `${C}/${sent.id}`, t, body()))).toBe('NOT_EDITABLE');
  });

  it('shows the writer own circulars only and the approver the waiting ones', async () => {
    const t = await isha();
    const list = ok<CircularListDto>(await call('GET', C, t));
    expect(list.own).toBe(true);
    expect(list.items.every((i) => i.sender.name === 'Isha Menon')).toBe(true);
    expect(list.tiles.waitingForApproval).toBe(1);
    const k = await kiran();
    expect(ok<CircularListDto>(await call('GET', C, k)).tiles.waitingForApproval).toBe(1);
    expect(ok<CircularListDto>(await call('GET', C, k, undefined, { status: 'awaiting' })).items.length).toBe(1);
    const other = rec(seeded('Science exhibition').id);
    expect(code(await call('GET', `${C}/${other.id}`, t))).toBe('NOT_FOUND');
  });
});

describe('the snapshot', () => {
  it('keeps the families of the day of sending, whoever moves after', async () => {
    const k = await kiran();
    const sent = await sendOk(k, { audience: { type: 'class', ids: [classId('7')] } });
    const families = [...rec(sent.id).familyIds];
    const db = getDb();
    const e = db.enrolments.find((v) => v.classId === classId('7') && v.status === 'active')!;
    e.status = 'left' as typeof e.status;
    const d = await detail(k, sent.id);
    expect(d.families).toBe(families.length);
    expect(rec(sent.id).familyIds).toEqual(families);
    const now = ok<AudienceCountDto>(await call('GET', `${COM}/audience-count`, k, undefined, { type: 'class', ids: classId('7'), channels: 'app' }));
    expect(now.families).toBeLessThanOrEqual(families.length);
  });
});

describe('delivery steps, quiet hours and run-due', () => {
  it('sends the app at once and WhatsApp to unread guardians after the wait', async () => {
    const k = await kiran();
    const sent = await sendOk(k, { channels: ['app', 'whatsapp', 'sms'], audience: { type: 'class', ids: [classId('7')] } });
    let d = await detail(k, sent.id);
    expect(d.steps.map((s) => s.key)).toEqual(['app', 'whatsapp', 'sms']);
    expect(d.steps[0]?.doneAt).not.toBeNull();
    expect(d.steps[1]?.doneAt).toBeNull();
    expect(d.steps[1]?.label).toBe('WhatsApp after the wait');
    expect(d.steps[2]?.label).toBe('SMS where WhatsApp failed');
    // one family reads in the app, so it is not messaged
    const reader = rec(sent.id).familyIds[0]!;
    getDb().circularReads.push({ circularId: sent.id, familyId: reader, channel: 'app', at: Date.now() + 60_000 });
    expect((await runDue(k)).message).toBe('Nothing is due.');
    clock('10:31');
    const released = await runDue(k);
    expect(released.steps).toBeGreaterThanOrEqual(2);
    expect(released.message).toMatch(/^Released \d+ steps: \d+ WhatsApp/);
    d = await detail(k, sent.id);
    expect(d.steps[1]?.doneAt).not.toBeNull();
    const messaged = new Set(getDb().circularDeliveries.filter((x) => x.circularId === sent.id).map((x) => x.familyId));
    expect(messaged.has(reader)).toBe(false);
    expect(d.delivery.read).toBe(1);
    expect((await runDue(k)).message).toBe('Nothing is due.');
  });

  it('takes one credit per delivered message, writes one ledger row and at most five sample messages', async () => {
    const k = await kiran();
    const before = ok<CreditsDto>(await call('GET', `${COM}/credits`, k)).balance;
    const sent = await sendOk(k, { channels: ['app', 'whatsapp'], urgent: true, audience: { type: 'class', ids: [classId('7')] } });
    const d = await detail(k, sent.id);
    const used = getDb().circularDeliveries.filter((x) => x.circularId === sent.id && x.status === 'delivered').length;
    expect(used).toBeGreaterThan(0);
    const after = ok<CreditsDto>(await call('GET', `${COM}/credits`, k));
    expect(before - after.balance).toBe(used);
    expect(after.ledger[0]).toMatchObject({ kind: 'used', count: -used, note: `Circular ${d.number}` });
    expect(getDb().outbox.filter((m) => m.channel === 'whatsapp').length).toBeLessThanOrEqual(5);
    expect(rec(sent.id).used).toBe(used);
  });

  it('holds WhatsApp and email until the quiet hours end, and releases them then', async () => {
    clock('21:30');
    const k = await kiran();
    const sent = await sendOk(k, { channels: ['app', 'whatsapp', 'email'], audience: { type: 'class', ids: [classId('7')] } });
    const d = await detail(k, sent.id);
    const wa = d.steps.find((s) => s.key === 'whatsapp')!;
    const em = d.steps.find((s) => s.key === 'email')!;
    const sevenNext = new Date(`${day}T07:00:00+05:30`).getTime() + 24 * HOUR;
    expect(wa.held).toBe(true);
    expect(wa.dueAt).toBe(sevenNext);
    expect(em.held).toBe(true);
    expect(em.dueAt).toBe(sevenNext);
    expect(d.steps.find((s) => s.key === 'app')?.doneAt).not.toBeNull();
    clock('23:00');
    expect((await runDue(k)).message).toBe('Nothing is due.');
    clock('07:05', 1);
    const out = await runDue(k);
    expect(out.steps).toBe(2 + 1); // the two circular steps and the held chat message of the seed (14a-4)
    expect((await detail(k, sent.id)).steps.every((s) => s.doneAt !== null)).toBe(true);
  });

  it('does not hold when sent at 07:00 and holds at 21:00', async () => {
    clock('07:00');
    const k = await kiran();
    const a = await sendOk(k, { channels: ['app', 'email'], audience: { type: 'class', ids: [classId('7')] } });
    expect((await detail(k, a.id)).steps.find((s) => s.key === 'email')?.held).toBe(false);
    clock('21:00');
    const k2 = await kiran();
    const b = await sendOk(k2, { channels: ['app', 'email'], audience: { type: 'class', ids: [classId('7')] } });
    expect((await detail(k2, b.id)).steps.find((s) => s.key === 'email')?.held).toBe(true);
  });

  it('lets only the Principal and the Administrative Officer run due steps', async () => {
    expect(code(await call('POST', `${COM}/run-due`, await isha()))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${COM}/run-due`, await anjali()))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${COM}/run-due`, await owner()))).toBe('NOT_ALLOWED');
    expect((await runDue(await rohan())).message).toBeTruthy();
  });

  it('keeps going at zero credits: the app is sent, the step waits, and it finishes when credits come', async () => {
    const db = getDb();
    const cr = db.messageCredits.find((m) => m.schoolId === 'sch_bop')!;
    cr.balance = 0;
    const k = await kiran();
    const warn = ok<AudienceCountDto>(await call('GET', `${COM}/audience-count`, k, undefined, { type: 'class', ids: classId('7'), channels: 'app,whatsapp' }));
    expect(warn.creditWarning).toBe('No message credits are left. Only the app notification is sent.');
    const sent = await sendOk(k, { channels: ['app', 'whatsapp'], urgent: true, audience: { type: 'class', ids: [classId('7')] } });
    expect(sent.status).toBe('sent');
    let d = await detail(k, sent.id);
    expect(d.steps[0]?.doneAt).not.toBeNull();
    const wa = d.steps.find((s) => s.key === 'whatsapp')!;
    expect(wa.doneAt).toBeNull();
    expect(wa.waitingForCredits).toBe(true);
    expect(db.circularDeliveries.filter((x) => x.circularId === sent.id && x.status === 'delivered').length).toBe(0);
    expect(db.outbox.some((m) => m.channel === 'sms' && m.to === '9825030001' && m.body.startsWith('WhatsApp and SMS could not be sent'))).toBe(true);
    expect(ok<CreditsDto>(await call('GET', `${COM}/credits`, k)).low).toBe(true);
    expect(code(await call('POST', `${C}/${sent.id}/remind`, k))).toBe('CREDITS_LOW');
    cr.balance = 5000;
    await runDue(k);
    d = await detail(k, sent.id);
    expect(d.steps.find((s) => s.key === 'whatsapp')?.doneAt).not.toBeNull();
    expect(d.steps.find((s) => s.key === 'whatsapp')?.waitingForCredits).toBeUndefined();
  });
});

const lastSmsTo = (mobile: string): string => getDb().outbox.find((m) => m.channel === 'sms' && m.to === mobile)?.body ?? '';

describe('reminders', () => {
  it('sends at most the limit, a gap apart, and tells why not', async () => {
    const k = await kiran();
    const sent = await sendOk(k, { channels: ['app', 'whatsapp'], urgent: true, audience: { type: 'class', ids: [classId('7')] } });
    const first = ok<RemindResultDto>(await call('POST', `${C}/${sent.id}/remind`, k));
    expect(first.message).toMatch(/^Reminder sent to \d+ /);
    expect(first.guardians).toBe(first.whatsapp + first.sms);
    const soon = await call('POST', `${C}/${sent.id}/remind`, k);
    expect(code(soon)).toBe('REMINDER_TOO_SOON');
    expect(status(soon)).toBe(409);
    const d1 = await detail(k, sent.id);
    expect(d1.remindReason).toMatch(/^Reminder sent .* Next at /);
    expect(d1.delivery.reminders).toMatchObject({ sent: 1, max: 2 });
    expect(d1.steps.at(-1)?.label).toBe('Reminder 1');
    clock('11:00', 1);
    const k2 = await kiran();
    ok(await call('POST', `${C}/${sent.id}/remind`, k2));
    clock('12:00', 3);
    const k3 = await kiran();
    const limit = await call('POST', `${C}/${sent.id}/remind`, k3);
    expect(code(limit)).toBe('REMINDER_LIMIT');
    expect((await detail(k3, sent.id)).remindReason).toBe('Sent 2 of 2 reminders.');
  });

  it('goes only to families who have not read, never to a teacher request, and not for a staff notice', async () => {
    const k = await kiran();
    const sent = await sendOk(k, { channels: ['app', 'whatsapp'], urgent: true, audience: { type: 'class', ids: [classId('7')] } });
    const c = rec(sent.id);
    const read = c.familyIds.slice(0, 5);
    for (const f of read) getDb().circularReads.push({ circularId: c.id, familyId: f, channel: 'app', at: Date.now() });
    await call('POST', `${C}/${sent.id}/remind`, k);
    const reminded = new Set(getDb().circularDeliveries.filter((x) => x.circularId === c.id && x.step === 'reminder').map((x) => x.familyId));
    for (const f of read) expect(reminded.has(f)).toBe(false);
    expect(code(await call('POST', `${C}/${sent.id}/remind`, await isha()))).toBe('NOT_FOUND');
    const notice = await sendOk(k, { audience: { type: 'staff', ids: [] } });
    expect(code(await call('POST', `${C}/${notice.id}/remind`, k))).toBe('NOT_REMINDABLE');
  });
});

describe('withdraw and correct', () => {
  it('withdraws with a reason, keeps it for parents with a tag, and links the correction', async () => {
    const k = await kiran();
    const sent = await sendOk(k, { audience: { type: 'class', ids: [classId('7')] }, channels: ['app'] });
    expect(fields(await call('POST', `${C}/${sent.id}/withdraw`, k, { reason: 'no' })).reason).toBe('Write at least 5 characters.');
    expect(code(await call('POST', `${C}/${sent.id}/withdraw`, await isha(), { reason: 'Wrong date given' }))).toBe('NOT_FOUND');
    ok(await call('POST', `${C}/${sent.id}/withdraw`, k, { reason: 'Wrong date given' }));
    const d = await detail(k, sent.id);
    expect(d.status).toBe('withdrawn');
    expect(d.tag).toBe('Withdrawn');
    expect(d.withdrawnReason).toBe('Wrong date given');
    expect(d.withdrawnBy).toBe('Kiran Desai');
    expect(code(await call('POST', `${C}/${sent.id}/withdraw`, k, { reason: 'Again please' }))).toBe('ALREADY_WITHDRAWN');
    const fix = await sendOk(k, { correctsId: sent.id, title: 'Corrected date', audience: { type: 'class', ids: [classId('7')] }, channels: ['app'] });
    expect((await detail(k, fix.id)).corrects).toEqual({ id: sent.id, title: 'Sports day on Friday' });
    expect((await detail(k, sent.id)).correctedBy).toEqual({ id: fix.id, title: 'Corrected date' });
    expect(code(await send(k, { correctsId: 'nope' }))).toBe('NOT_FOUND');
  });

  it('shows a withdrawn circular to a parent with the tag, and a withdrawn staff notice to staff', async () => {
    const k = await kiran();
    const sent = await sendOk(k, { channels: ['app'] });
    ok(await call('POST', `${C}/${sent.id}/withdraw`, k, { reason: 'Sent by mistake' }));
    const p = await nirav();
    const list = ok<ParentCircularListDto>(await call('GET', '/parent/circulars', p));
    expect(list.items.find((i) => i.id === sent.id)?.tag).toBe('Withdrawn');
    const one = ok<ParentCircularDto>(await call('GET', `/parent/circulars/${sent.id}`, p));
    expect(one.withdrawnReason).toBe('Sent by mistake');
    const notice = await sendOk(k, { audience: { type: 'staff', ids: [] } });
    ok(await call('POST', `${C}/${notice.id}/withdraw`, k, { reason: 'Wrong day' }));
    const staff = ok<NoticesDto>(await call('GET', '/schools/sch_bop/notices', await isha()));
    expect(staff.items.find((i) => i.id === notice.id)?.tag).toBe('Withdrawn');
    expect(staff.items.find((i) => i.id === notice.id)?.unread).toBe(false);
  });
});

describe('the parent', () => {
  const aaravsClass = (): string => {
    const db = getDb();
    const a = db.students.find((s) => s.firstName === 'Aarav' && s.lastName === 'Sharma')!;
    return db.enrolments.find((e) => e.studentId === a.id && e.status === 'active')!.classId;
  };
  const otherClass = (): string => classId('9');

  it('marks the family read once on opening, not on the list', async () => {
    const k = await kiran();
    const sent = await sendOk(k, { channels: ['app'], audience: { type: 'class', ids: [aaravsClass()] } });
    const p = await nirav();
    const list = ok<ParentCircularListDto>(await call('GET', '/parent/circulars', p));
    const row = list.items.find((i) => i.id === sent.id)!;
    expect(row.unread).toBe(true);
    expect(row.forLabel).toContain('Aarav');
    expect(getDb().circularReads.filter((r) => r.circularId === sent.id).length).toBe(0);
    const one = ok<ParentCircularDto>(await call('GET', `/parent/circulars/${sent.id}`, p));
    expect(one.body).toContain('Sports day');
    expect(getDb().circularReads.filter((r) => r.circularId === sent.id).length).toBe(1);
    ok(await call('GET', `/parent/circulars/${sent.id}`, p));
    ok(await call('POST', `/parent/circulars/${sent.id}/read`, p));
    const reads = getDb().circularReads.filter((r) => r.circularId === sent.id);
    expect(reads.length).toBe(1);
    expect(reads[0]).toMatchObject({ channel: 'app' });
    expect(reads[0]?.guardianId).toBeTruthy();
    expect(ok<ParentCircularListDto>(await call('GET', '/parent/circulars', p)).items.find((i) => i.id === sent.id)?.unread).toBe(false);
    expect((await detail(k, sent.id)).delivery.read).toBe(1);
  });

  it("answers 404 for another family's circular, in every route, and 403 outside a parent workspace", async () => {
    const k = await kiran();
    const sent = await sendOk(k, { channels: ['app'], audience: { type: 'class', ids: [otherClass()] } });
    const p = await nirav();
    expect(code(await call('GET', `/parent/circulars/${sent.id}`, p))).toBe('NOT_FOUND');
    expect(code(await call('POST', `/parent/circulars/${sent.id}/read`, p))).toBe('NOT_FOUND');
    expect(ok<ParentCircularListDto>(await call('GET', '/parent/circulars', p)).items.some((i) => i.id === sent.id)).toBe(false);
    expect(getDb().circularReads.some((r) => r.circularId === sent.id)).toBe(false);
    expect(code(await call('GET', '/parent/circulars', k))).toBe('NOT_PARENT');
    expect(code(await call('GET', '/parent/circulars', undefined))).toBe('UNAUTHORIZED');
  });

  it('does not show a circular still waiting for approval, or a staff notice', async () => {
    const t = await isha();
    const waiting = await sendOk(t, { audience: { type: 'division', ids: [ishaDivision()] } });
    const k = await kiran();
    const notice = await sendOk(k, { audience: { type: 'staff', ids: [] } });
    const p = await nirav();
    const ids = ok<ParentCircularListDto>(await call('GET', '/parent/circulars', p)).items.map((i) => i.id);
    expect(ids).not.toContain(waiting.id);
    expect(ids).not.toContain(notice.id);
    expect(code(await call('GET', `/parent/circulars/${waiting.id}`, p))).toBe('NOT_FOUND');
  });
});

describe('the student', () => {
  const studentTok = async (): Promise<string> => {
    const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile: '9825070001' } }));
    const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
    const prof = auth.session.sharedNumber?.profiles.find((p) => p.kind === 'student');
    if (!prof) throw new Error('no student profile');
    ok(await call('POST', '/auth/profile', auth.token, { profileId: prof.id }));
    return auth.token;
  };

  it('is offered from the class in the rules, and a notice is not recorded as read', async () => {
    const k = await kiran();
    const tok = await studentTok();
    const sent = await sendOk(k, { channels: ['app'] });
    const db = getDb();
    const link = db.assignments.find((a) => a.personId === 'per_nirav' && a.roleKey === 'student')!;
    expect(db.students.find((st) => st.id === link.studentId)?.firstName).toBe('Aarav');
    expect(db.people.find((p) => p.id === 'per_nirav')?.studentLogins?.[0]?.studentId).toBe(link.studentId);
    const first = ok<StudentNoticesDto>(await call('GET', '/student/notices', tok));
    const aarav = getDb().students.find((s) => s.firstName === 'Aarav' && s.lastName === 'Sharma')!;
    const e = getDb().enrolments.find((v) => v.studentId === aarav.id && v.status === 'active')!;
    const n = Number(getDb().classes.find((c) => c.id === e.classId)?.key);
    if (n < 6) {
      expect(first.offered).toBe(false);
      expect(first.reason).toBe('School notices are shown to students from Class 6.');
      expect(code(await call('GET', `/student/notices/${sent.id}`, tok))).toBe('NOT_FOUND');
    }
    const rules = ok<CommunicationRulesResultDto>(await call('GET', `${COM}/rules`, k));
    ok(await call('PUT', `${COM}/rules`, k, { ...rules.rules, studentFromClass: 1 }));
    const list = ok<StudentNoticesDto>(await call('GET', '/student/notices', tok));
    expect(list.offered).toBe(true);
    expect(list.items.some((i) => i.id === sent.id)).toBe(true);
    const one = ok<StudentNoticeDto>(await call('GET', `/student/notices/${sent.id}`, tok));
    expect(one.body).toContain('Sports day');
    expect(one.senderLabel).toBe('Kiran Desai, Principal');
    expect(getDb().circularReads.filter((r) => r.circularId === sent.id).length).toBe(0);
    expect(code(await call('GET', '/student/notices', k))).toBe('NOT_STUDENT');
  });
});

describe('the public link', () => {
  it('records a Read with the channel of the link, shows a withdrawn tag and refuses a wrong token', async () => {
    const db = getDb();
    const c = seeded('Class 4 picnic on 26th');
    const row = db.circularDeliveries.find((d) => d.circularId === c.id && d.channel === 'whatsapp' && d.status === 'delivered' && !db.circularReads.some((r) => r.circularId === c.id && r.familyId === d.familyId))!;
    const token = tokenOf(c.id, row.guardianId);
    expect(token).toMatch(/^[0-9a-f]{24}$/);
    const page = ok<PublicCircularDto>(await call('GET', `/public/circulars/${token}`, undefined));
    expect(page.schoolName).toBe('Demo School Bopal');
    expect(page.title).toBe(c.title);
    expect(page.tag).toBeNull();
    const read = db.circularReads.find((r) => r.circularId === c.id && r.familyId === row.familyId)!;
    expect(read.channel).toBe('whatsapp');
    ok(await call('GET', `/public/circulars/${token}`, undefined));
    expect(db.circularReads.filter((r) => r.circularId === c.id && r.familyId === row.familyId).length).toBe(1);
    expect(code(await call('GET', '/public/circulars/abc', undefined))).toBe('NOT_FOUND');
    expect(code(await call('GET', `/public/circulars/${'0'.repeat(24)}`, undefined))).toBe('NOT_FOUND');
    const old = seeded('Class 4 picnic on 25th');
    expect(old.status).toBe('withdrawn');
    const oldRow = db.circularDeliveries.find((d) => d.circularId === old.id && d.status === 'delivered')!;
    expect(ok<PublicCircularDto>(await call('GET', `/public/circulars/${tokenOf(old.id, oldRow.guardianId)}`, undefined)).tag).toBe('Withdrawn');
  });

  it('is safe: no student name or mobile in the texts, the SMS has the link and no title', async () => {
    const k = await kiran();
    await sendOk(k, { channels: ['app', 'whatsapp', 'sms'], urgent: true, title: 'Fee notice', audience: { type: 'class', ids: [classId('7')] } });
    const messages = getDb().outbox.filter((m) => m.body.includes('campusly.example/c/'));
    expect(messages.length).toBeGreaterThan(0);
    for (const m of messages) {
      expect(m.body).toMatch(/campusly\.example\/c\/[0-9a-f]{24}/);
      if (m.channel === 'sms') expect(m.body).not.toContain('Fee notice');
    }
  });
});

describe('the family list, the download and mobile numbers', () => {
  const guardianMobiles = (familyIds: readonly string[]): string[] => getDb().guardians.filter((g) => familyIds.includes(g.familyId) && g.mobile).map((g) => g.mobile);

  it('lists families with state and counts, and filters by state', async () => {
    const k = await kiran();
    const c = seeded('Science exhibition');
    const all = ok<FamilyReadListDto>(await call('GET', `${C}/${c.id}/families`, k));
    expect(all.total).toBe(c.familyIds.length);
    expect(all.counts.read + all.counts.delivered + all.counts.failed + all.counts.notDelivered).toBe(c.familyIds.length);
    expect(all.pageSize).toBe(25);
    const read = ok<FamilyReadListDto>(await call('GET', `${C}/${c.id}/families`, k, undefined, { state: 'read' }));
    expect(read.total).toBe(all.counts.read);
    expect(read.items.every((i) => i.state === 'read')).toBe(true);
    expect((await detail(k, c.id)).delivery.read).toBe(all.counts.read);
    const page2 = ok<FamilyReadListDto>(await call('GET', `${C}/${c.id}/families`, k, undefined, { page: '2' }));
    expect(page2.page).toBe(2);
  });

  it('gives the full mobile to the Principal and the Administrative Officer only, and logs each download', async () => {
    const c = seeded('Science exhibition');
    const mobiles = guardianMobiles(c.familyIds);
    for (const tok of [await kiran(), await rohan()]) {
      const file = ok<{ fileName: string; csv: string }>(await call('POST', `${C}/${c.id}/families/download`, tok));
      expect(file.fileName).toBe(`unread-${c.number.replace('/', '-').replace('/', '-')}.csv`);
      expect(mobiles.some((m) => file.csv.includes(m))).toBe(true);
    }
    const a = await anjali();
    const d = await detail(a, c.id);
    expect(d.can.seeMobiles).toBe(false);
    expect(d.can.seeFamilies).toBe(true);
    const file = ok<{ fileName: string; csv: string }>(await call('POST', `${C}/${c.id}/families/download`, a));
    expect(mobiles.some((m) => file.csv.includes(m))).toBe(false);
    expect(file.csv).toMatch(/\d{5} XXXXX/);
    expect(getDb().events.filter((e) => e.type === 'circular_unread_downloaded').length).toBe(3);
    const rows = ok<FamilyReadListDto>(await call('GET', `${C}/${c.id}/families`, a));
    expect(mobiles.some((m) => JSON.stringify(rows).includes(m))).toBe(false);
    const kRows = ok<FamilyReadListDto>(await call('GET', `${C}/${c.id}/families`, await kiran()));
    expect(mobiles.some((m) => JSON.stringify(kRows).includes(m))).toBe(true);
  });

  it('never puts a mobile number on anything a teacher or a trustee gets', async () => {
    const t = await isha();
    const sent = await sendOk(t, { audience: { type: 'division', ids: [ishaDivision()] } });
    const k = await kiran();
    const req = getDb().approvalRequests.find((r) => r.recordId === sent.id)!;
    ok(await call('POST', `/approvals/${req.id}/approve`, k, {}));
    const c = rec(sent.id);
    const mobiles = guardianMobiles(c.familyIds);
    expect(mobiles.length).toBeGreaterThan(5);
    const seen = [
      JSON.stringify(await detail(t, sent.id)),
      JSON.stringify(ok(await call('GET', `${C}/${sent.id}/families`, t))),
      JSON.stringify(ok(await call('POST', `${C}/${sent.id}/families/download`, t))),
      JSON.stringify(ok(await call('GET', C, t))),
      JSON.stringify(ok(await call('GET', `${COM}/home`, t))),
    ].join('');
    for (const m of mobiles) expect(seen.includes(m)).toBe(false);
    const tr = await owner();
    const trSeen = JSON.stringify(ok(await call('GET', `${C}/${sent.id}/families`, tr))) + JSON.stringify(await detail(tr, sent.id));
    for (const m of mobiles) expect(trSeen.includes(m)).toBe(false);
    expect(code(await call('GET', `${COM}/undelivered`, t))).toBe('NOT_ALLOWED');
  });
});

describe('staff notices', () => {
  it('goes to the app of every active staff member, counts reads per person and takes no channel', async () => {
    const k = await kiran();
    const sent = await sendOk(k, { audience: { type: 'staff', ids: [] }, channels: ['whatsapp'] });
    const c = rec(sent.id);
    expect(c.channels).toEqual(['app']);
    expect(c.familyIds).toEqual([]);
    expect(c.staffIds.length).toBeGreaterThan(30);
    expect(c.steps.map((s) => s.key)).toEqual(['app']);
    const t = await isha();
    const first = ok<NoticesDto>(await call('GET', '/schools/sch_bop/notices', t));
    const mine = first.items.find((i) => i.id === sent.id)!;
    expect(mine.unread).toBe(true);
    ok(await call('POST', `/schools/sch_bop/notices/${sent.id}/read`, t));
    ok(await call('POST', `/schools/sch_bop/notices/${sent.id}/read`, t));
    const next = ok<NoticesDto>(await call('GET', '/schools/sch_bop/notices', t));
    expect(next.unread).toBe(first.unread - 1);
    expect(getDb().circularReads.filter((r) => r.circularId === sent.id && r.staffId === 'BOP-0014').length).toBe(1);
    const d = await detail(k, sent.id);
    expect(d.staff).toBe(c.staffIds.length);
    expect(d.delivery.read).toBe(1);
    expect(d.can.seeFamilies).toBe(false);
    const noLogin = getDb().staff.filter((st) => c.staffIds.includes(st.id) && getDb().people.find((p) => p.id === st.personId)?.status === 'no_login').length;
    expect(d.staffNoLogin).toBe(noLogin);
    expect(code(await call('POST', `/schools/sch_bop/notices/${seeded('Annual Day').id}/read`, t))).toBe('NOT_FOUND');
  });
});

describe('rules, credits, home and could-not-deliver', () => {
  it('starts on standard settings, validates, and lets only the Principal save', async () => {
    const k = await kiran();
    const r = ok<CommunicationRulesResultDto>(await call('GET', `${COM}/rules`, k));
    expect(r.saved).toBe(false);
    expect(r.can.edit).toBe(true);
    expect(r.rules.quietFrom).toBe('21:00');
    expect(r.preview.length).toBeGreaterThan(3);
    const bad = await call('PUT', `${COM}/rules`, k, { ...r.rules, quietFrom: '25:00', waitMinutes: 3, maxReminders: 9, studentFromClass: 13 });
    expect(code(bad)).toBe('VALIDATION_ERROR');
    expect(Object.keys(fields(bad)).sort()).toEqual(['maxReminders', 'quietFrom', 'studentFromClass', 'waitMinutes']);
    const saved = ok<CommunicationRulesResultDto>(await call('PUT', `${COM}/rules`, k, { ...r.rules, waitMinutes: 45, quietFrom: '22:00', quietTo: '06:30' }));
    expect(saved.saved).toBe(true);
    expect(saved.updatedBy).toBe('Kiran Desai');
    expect(saved.rules.waitMinutes).toBe(45);
    expect(code(await call('PUT', `${COM}/rules`, await rohan(), r.rules))).toBe('NOT_ALLOWED');
    const view = ok<CommunicationRulesResultDto>(await call('GET', `${COM}/rules`, await owner()));
    expect(view.can.edit).toBe(false);
    expect(view.readOnlyReason).toBeTruthy();
    expect(code(await call('GET', `${COM}/rules`, await isha()))).toBe('NOT_ALLOWED');
    clock('10:00');
    const sent = await sendOk(k, { channels: ['app', 'whatsapp'], audience: { type: 'class', ids: [classId('7')] } });
    const wait = (rec(sent.id).steps.find((s) => s.key === 'whatsapp')?.dueAt ?? 0) - (rec(sent.id).sentAt ?? 0);
    expect(wait).toBe(45 * 60_000);
  });

  it('shows the credits to the office and trustees only', async () => {
    const credits = ok<CreditsDto>(await call('GET', `${COM}/credits`, await rohan()));
    expect(credits.balance).toBe(1164);
    expect(credits.granted).toBe(2000);
    expect(credits.low).toBe(false);
    expect(credits.ledger[0]?.kind).toBe('used');
    expect(ok<CreditsDto>(await call('GET', `${COM}/credits`, await owner())).balance).toBe(1164);
    expect(code(await call('GET', `${COM}/credits`, await anjali()))).toBe('NOT_ALLOWED');
  });

  it('gives each role its Home figures', async () => {
    const k = ok<CommunicationHomeDto>(await call('GET', `${COM}/home`, await kiran()));
    expect(k.waitingForApproval).toBe(1);
    expect(k.credits).toBe(1164);
    expect(k.couldNotDeliver).toBeGreaterThanOrEqual(0);
    expect(k.unreadPercent === null || (k.unreadPercent >= 0 && k.unreadPercent <= 100)).toBe(true);
    const t = ok<CommunicationHomeDto>(await call('GET', `${COM}/home`, await isha()));
    expect(t.myAwaiting).toBe(1);
    expect(t.waitingForApproval).toBe(0);
    expect(t.credits).toBeNull();
    expect(t.couldNotDeliver).toBe(0);
    expect(t.unreadNotices).toBeGreaterThanOrEqual(0);
  });

  it('lists families that could not be reached for the office, with the mobile in full', async () => {
    const k = await kiran();
    const u = ok<UndeliveredDto>(await call('GET', `${COM}/undelivered`, k));
    expect(u.total).toBe(u.items.length);
    expect(u.summary).toBe(u.total === 0 ? 'Every family can be reached.' : `${u.total} ${u.total === 1 ? 'family' : 'families'} could not be reached. Please check their mobile numbers.`);
    for (const i of u.items) {
      expect(['no_mobile', 'not_receiving', 'all_failed']).toContain(i.reason);
      expect(i.fixHref).toMatch(/^\/schools\/sch_bop\/students\//);
    }
    expect(code(await call('GET', `${COM}/undelivered`, await anjali()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${COM}/undelivered`, await owner()))).toBe('NOT_ALLOWED');
  });

  it('reads the list with filters, tiles and a search', async () => {
    const k = await kiran();
    const list = ok<CircularListDto>(await call('GET', C, k));
    expect(list.total).toBe(getDb().circulars.length);
    expect(list.can.send).toBe(true);
    expect(list.tiles.sentThisTerm).toBeGreaterThan(3);
    expect(list.tiles.averageReadPercent === null || list.tiles.averageReadPercent > 0).toBe(true);
    expect(list.items[0]?.at).toBeGreaterThanOrEqual(list.items.at(-1)?.at ?? 0);
    const found = ok<CircularListDto>(await call('GET', C, k, undefined, { q: 'uniform' }));
    expect(found.items.map((i) => i.title)).toEqual(['New uniform from Monday']);
    const ret = ok<CircularListDto>(await call('GET', C, k, undefined, { status: 'returned' }));
    expect(ret.items.map((i) => i.tag)).toEqual(['Returned']);
    const row = list.items.find((i) => i.title === 'Annual Day rehearsal schedule')!;
    expect(row.readPercent).toBe(Math.floor((row.readCount * 100) / row.families));
    expect(ok<CircularListDto>(await call('GET', C, await owner())).can.send).toBe(false);
    expect(code(await call('GET', C, await neha()))).toBe('NOT_ALLOWED');
  });
});
