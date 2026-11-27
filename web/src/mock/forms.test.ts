import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { AudienceOptionsDto, CircularDetailDto, CircularInputDto, CircularListDto, CircularSentDto, ParentCircularListDto, RemindResultDto } from '@/api/dto/communication';
import type {
  ConsentPrintDto,
  FormCloseResultDto,
  FormDownloadDto,
  FormHistoryDto,
  FormResponseListDto,
  FormResultsDto,
  PaperConsentResultDto,
  PaperOptionsDto,
  ParentAnswerResultDto,
  ParentFormDto,
} from '@/api/dto/communicationForms';
import { closeMoment } from '@/domain/communicationForms';
import { pinWorkingDay } from '@/test/pinWorkingDay';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';
import { dayOf } from './collectionService';
import type { CircularRecord } from './db';

/** Flow 14a-2: polls and consent forms (sending, answering, results, closing, paper consent, downloads). Run with `npm run test:flow -- 14a`. */

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string>; details?: Record<string, unknown> } } };

const call = (method: string, url: string, token: string | undefined, body?: unknown, params?: Record<string, string>): Promise<Res> => handleMockRequest({ method, url, body, ...(token ? { token } : {}), ...(params ? { params } : {}) });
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

const school = (roleKey: string) => (w: WorkspaceDto) => w.roleKey === roleKey && w.school?.id === 'sch_bop';
const kiran = () => signIn('9825030001', school('principal'));
const rohan = () => signIn('9825040001', school('administrative_officer'));
const isha = () => signIn('9825050001', school('teacher'));
const anjali = () => signIn('9825030006', school('coordinator')); // scope: Classes 6 to 10
const owner = () => signIn('9825020001', (w) => w.kind === 'trust');
const nirav = () => signIn('9825070001', (w) => w.roleKey === 'parent');
const niravStudent = () => signIn('9825070001', (w) => w.roleKey === 'student');

const C = '/schools/sch_bop/circulars';
const HOUR = 3_600_000;
let seq = 0;
const rid = (): string => `form-test-${++seq}-${Math.random().toString(36).slice(2, 8)}`;

let day = '';
const clock = (hhmm: string, plusDays = 0): void => {
  vi.setSystemTime(new Date(`${day}T${hhmm}:00+05:30`).getTime() + plusDays * 24 * HOUR);
};

pinWorkingDay();
day = dayOf(Date.now());

beforeEach(() => {
  clock('10:00');
  useFreshMockDb();
  setMockLatency(0, 0);
});

const classId = (key: string): string => getDb().classes.find((c) => c.schoolId === 'sch_bop' && c.key === key && c.yearId === getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')?.id)!.id;
const divisionIdOf = (name: string, classKey: string): string => getDb().divisions.find((d) => d.schoolId === 'sch_bop' && d.name === name && d.classId === classId(classKey))!.id;
const seeded = (title: string): CircularRecord => getDb().circulars.find((c) => c.title.startsWith(title))!;
const today = (): string => dayOf(Date.now());
const plusDays = (n: number): string => dayOf(Date.now() + n * 24 * HOUR);

const pollBody = (over: Partial<CircularInputDto> = {}): CircularInputDto => ({
  kind: 'poll',
  title: 'Choose a day for the school picnic',
  body: 'Please pick the day that suits your family.',
  audience: { type: 'class', ids: [classId('7')] },
  channels: ['app', 'whatsapp'],
  options: ['Monday', 'Tuesday'],
  closeOn: plusDays(5),
  attachments: [],
  clientRequestId: rid(),
  ...over,
});
const consentBody = (over: Partial<CircularInputDto> = {}): CircularInputDto => ({
  kind: 'consent',
  title: 'Trip to the science park',
  body: 'Please give your consent for the trip on Friday.',
  audience: { type: 'class', ids: [classId('2')] },
  channels: ['app', 'whatsapp'],
  closeOn: plusDays(6),
  attachments: [],
  clientRequestId: rid(),
  ...over,
});
const send = (tok: string, b: CircularInputDto) => call('POST', C, tok, b);
const sendOk = async (tok: string, b: CircularInputDto) => ok<CircularSentDto>(await send(tok, b));
const rec = (id: string) => getDb().circulars.find((c) => c.id === id)!;

const results = async (tok: string, id: string) => ok<FormResultsDto>(await call('GET', `${C}/${id}/responses`, tok));
const rows = async (tok: string, id: string, q: Record<string, string> = {}) => ok<FormResponseListDto>(await call('GET', `${C}/${id}/responses/list`, tok, undefined, q));
const parentForm = async (tok: string, id: string) => ok<ParentFormDto>(await call('GET', `/parent/circulars/${id}/form`, tok));
const answer = (tok: string, id: string, answers: { studentId: string | null; answer: string }[]) => call('POST', `/parent/circulars/${id}/answer`, tok, { answers, clientRequestId: rid() });

/** Aarav and Om Sharma of the demo parent: no answer on the open consent form. */
const sharmaKids = (): string[] => {
  const families = new Set(getDb().guardians.filter((g) => g.mobile === '9825070001').map((g) => g.familyId));
  return getDb().students.filter((s) => s.schoolId === 'sch_bop' && families.has(s.familyId)).map((s) => s.id).sort();
};

/** Every 10-digit number in a payload (a mobile number would be one). */
const digits = (v: unknown): string[] => JSON.stringify(v).match(/(?<![0-9A-Za-z])\d{10}(?![0-9A-Za-z])/g) ?? [];

describe('14a-2 seed', () => {
  it('has an open poll, a closed poll, an open consent form and a closed consent form with the answers described', () => {
    const db = getDb();
    const poll = seeded('PTM slot preference');
    const closedPoll = seeded('Summer camp interest');
    const consent = seeded('Annual Day participation');
    const museum = seeded('Museum visit');
    expect([poll.kind, closedPoll.kind, consent.kind, museum.kind]).toEqual(['poll', 'poll', 'consent', 'consent']);
    expect(poll.status).toBe('sent');
    expect(poll.form?.closedAt).toBeNull();
    expect(consent.form?.closedAt).toBeNull();
    expect(closedPoll.form?.closedAt).not.toBeNull();
    expect(museum.form?.closedAt).not.toBeNull();
    const mine = (id: string) => db.circularResponses.filter((r) => r.circularId === id);
    expect(mine(poll.id).length).toBeGreaterThan(10);
    expect(mine(poll.id).some((r) => r.history.length > 1)).toBe(true);
    expect(mine(consent.id).some((r) => r.history.length > 1)).toBe(true);
    expect(mine(consent.id).filter((r) => r.history.some((h) => h.source === 'office')).length).toBe(1);
    expect(mine(museum.id).filter((r) => r.history.some((h) => h.source === 'office')).length).toBe(1);
    // the stored answer keeps the guardian's mobile for the school
    expect(mine(consent.id).every((r) => r.history.every((h) => /^\d{10}$/.test(h.mobile)))).toBe(true);
    // one answer per family (poll) or per child (consent), never two rows for the same key
    for (const c of [poll, closedPoll, consent, museum]) {
      const keys = mine(c.id).map((r) => r.studentId ?? r.familyId);
      expect(new Set(keys).size).toBe(keys.length);
    }
    expect(consent.form?.studentIds.length).toBeGreaterThan(30);
    expect(sharmaKids().every((id) => !mine(consent.id).some((r) => r.studentId === id))).toBe(true);
  });

  it('leaves the demo parent one form to answer, an answered poll and a closed poll', async () => {
    const tok = await nirav();
    const list = ok<ParentCircularListDto>(await call('GET', '/parent/circulars', tok));
    const state = Object.fromEntries(list.items.filter((i) => i.kind !== 'circular').map((i) => [i.title, i.answerState]));
    expect(state).toEqual({ 'PTM slot preference': 'answered', 'Summer camp interest': 'closed', 'Annual Day participation': 'needed' });
    expect(list.awaitingAnswer).toBe(1);
    const consent = list.items.find((i) => i.title === 'Annual Day participation');
    expect(consent?.unread).toBe(true);
    expect(consent?.closesOn).toBe(seeded('Annual Day participation').form?.closesOn);
  });
});

describe('sending a poll or a consent form (R2, R3, section 20.1)', () => {
  it('sends a poll with options and a closing date and shows it on the list and the detail', async () => {
    const tok = await rohan();
    const sent = await sendOk(tok, pollBody({ options: [' Monday ', 'Tuesday', ''] }));
    expect(sent.status).toBe('sent');
    const c = rec(sent.id);
    expect(c.kind).toBe('poll');
    expect(c.form?.options).toEqual(['Monday', 'Tuesday']);
    expect(c.form?.closesOn).toBe(plusDays(5));
    const list = ok<CircularListDto>(await call('GET', C, tok, undefined, { kind: 'poll' }));
    const row = list.items.find((i) => i.id === sent.id);
    expect(row?.form).toEqual({ closesOn: plusDays(5), closed: false, responded: 0, total: c.familyIds.length });
    const detail = ok<CircularDetailDto>(await call('GET', `${C}/${sent.id}`, tok));
    expect(detail.options).toEqual(['Monday', 'Tuesday']);
    expect(detail.form?.closed).toBe(false);
  });

  it('sends a consent form that ignores options and freezes the children of the audience', async () => {
    const tok = await kiran();
    const sent = await sendOk(tok, consentBody({ options: ['x', 'y'] }));
    const c = rec(sent.id);
    expect(c.form?.options).toEqual([]);
    const enrolled = getDb().enrolments.filter((e) => e.yearId === c.yearId && e.classId === classId('2') && e.status === 'active').map((e) => e.studentId).sort();
    expect(c.form?.studentIds).toEqual(enrolled);
    const detail = ok<CircularDetailDto>(await call('GET', `${C}/${sent.id}`, tok));
    expect(detail.options).toBeUndefined();
    expect(detail.form?.total).toBe(enrolled.length);
  });

  it('checks the options with the messages of the brief and saves nothing when a check fails', async () => {
    const tok = await rohan();
    const before = getDb().circulars.length;
    expect(fields(await send(tok, pollBody({ options: ['Only one'] }))).options).toBe('Give at least two options');
    expect(fields(await send(tok, pollBody({ options: ['a'.repeat(61), 'b'] }))).options).toBe('An option can have at most 60 characters');
    expect(fields(await send(tok, pollBody({ options: ['Yes', ' yes'] }))).options).toBe('Each option must be different');
    expect(fields(await send(tok, pollBody({ options: Array.from({ length: 9 }, (_, i) => `O${i}`) }))).options).toBe('Use at most 8 options');
    expect(status(await send(tok, pollBody({ options: ['Only one'] })))).toBe(400);
    expect(getDb().circulars.length).toBe(before);
    // 8 options of 60 characters are fine
    const big = Array.from({ length: 8 }, (_, i) => `${i}`.repeat(60));
    expect(code(await send(tok, pollBody({ options: big })))).toBe('OK');
  });

  it('needs a closing date that is today or later and inside the academic year', async () => {
    const tok = await rohan();
    const year = getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
    const { closeOn: _gone, ...noDate } = pollBody();
    expect(fields(await send(tok, noDate as CircularInputDto)).closeOn).toBe('Pick a closing date');
    expect(fields(await send(tok, consentBody({ closeOn: plusDays(-1) }))).closeOn).toBe('The closing date cannot be in the past');
    expect(fields(await send(tok, consentBody({ closeOn: addYear(year.end) }))).closeOn).toBe('The closing date must be inside this academic year');
    expect(code(await send(tok, consentBody({ closeOn: today() })))).toBe('OK');
    expect(code(await send(tok, consentBody({ closeOn: year.end })))).toBe('OK');
  });

  it('keeps a circular free of options and a closing date', async () => {
    const tok = await rohan();
    const sent = await sendOk(tok, { ...pollBody(), kind: 'circular', options: ['a'], closeOn: 'nonsense' });
    expect(rec(sent.id).form).toBeUndefined();
    expect(rec(sent.id).kind).toBe('circular');
  });

  it('lets only the office send a poll and the office and a Coordinator in scope send a consent form', async () => {
    const t = await isha();
    const own = getDb().classTeachers.find((r) => r.staffId === 'BOP-0014' && r.role === 'class' && !r.to)!.divisionId;
    const teacherPoll = await send(t, pollBody({ audience: { type: 'division', ids: [own] } }));
    expect(status(teacherPoll)).toBe(403);
    expect(code(teacherPoll)).toBe('KIND_NOT_ALLOWED');
    expect(fields(teacherPoll).kind).toBeTruthy();
    expect(code(await send(t, consentBody({ audience: { type: 'division', ids: [own] } })))).toBe('KIND_NOT_ALLOWED');
    const co = await anjali();
    expect(code(await send(co, pollBody({ audience: { type: 'class', ids: [classId('7')] } })))).toBe('KIND_NOT_ALLOWED');
    const okConsent = await send(co, consentBody({ audience: { type: 'class', ids: [classId('7')] } }));
    expect(code(okConsent)).toBe('OK');
    expect(code(await send(co, consentBody({ audience: { type: 'class', ids: [classId('2')] } })))).toBe('AUDIENCE_NOT_ALLOWED');
    const trustee = await owner();
    expect(code(await send(trustee, pollBody()))).toBe('READ_ONLY');
    expect(code(await send(await kiran(), pollBody()))).toBe('OK');
    expect(code(await send(await rohan(), consentBody()))).toBe('OK');
  });

  it('offers each caller only the kinds they may send', async () => {
    const kinds = async (tok: string) => ok<AudienceOptionsDto>(await call('GET', '/schools/sch_bop/communication/audience-options', tok)).kinds;
    expect(await kinds(await rohan())).toEqual(['circular', 'poll', 'consent']);
    expect(await kinds(await anjali())).toEqual(['circular', 'consent']);
    expect(await kinds(await isha())).toEqual(['circular']);
  });

  it('does not offer a poll or a consent form to staff', async () => {
    const tok = await kiran();
    const r = await send(tok, pollBody({ audience: { type: 'staff', ids: [] } }));
    expect(code(r)).toBe('AUDIENCE_NOT_ALLOWED');
    expect(fields(r).audience).toBe('Polls and consent forms go to parents only.');
    expect(code(await send(tok, consentBody({ audience: { type: 'staff', ids: [] } })))).toBe('AUDIENCE_NOT_ALLOWED');
  });

  it('writes the consent and poll WhatsApp texts of the brief when the wait is over', async () => {
    const tok = await kiran();
    const sent = await sendOk(tok, consentBody({ title: 'Trip to the museum', audience: { type: 'division', ids: [divisionIdOf('A', '3')] } }));
    expect(rec(sent.id).steps.find((s) => s.key === 'whatsapp')?.doneAt).toBeNull();
    // the outbox keeps five samples per release: let the other circulars' steps be done so these are this form's
    for (const other of getDb().circulars) if (other.id !== sent.id) for (const st of other.steps) st.doneAt ??= 1;
    clock('10:45');
    ok(await call('POST', '/schools/sch_bop/communication/run-due', await rohan()));
    const text = getDb().outbox.find((m) => m.channel === 'whatsapp' && m.body.includes('Trip to the museum'))?.body ?? '';
    expect(text).toMatch(/^Consent needed: Trip to the museum\. Please answer in the app by \d{1,2} \w{3} \d{4}\. /);
    const sms = getDb().outbox.find((m) => m.channel === 'sms' && m.body.includes('new circular'));
    if (sms) expect(sms.body).not.toContain('Trip to the museum');
  });

  it('refuses a reminder on a closed form and on a withdrawn one', async () => {
    const tok = await kiran();
    const sent = await sendOk(tok, pollBody({ audience: { type: 'division', ids: [divisionIdOf('A', '3')] } }));
    ok<FormCloseResultDto>(await call('POST', `${C}/${sent.id}/close`, tok));
    const r = await call('POST', `${C}/${sent.id}/remind`, tok);
    expect(code(r)).toBe('NOT_REMINDABLE');
    expect(message(r)).toBe('This poll is closed.');
    const detail = ok<CircularDetailDto>(await call('GET', `${C}/${sent.id}`, tok));
    expect(detail.can.remind).toBe(true);
    expect(detail.remindReason).toBe('This poll is closed.');
  });

  it('reminds an open form like a circular', async () => {
    const tok = await rohan();
    const open = seeded('PTM slot preference');
    const r = ok<RemindResultDto>(await call('POST', `${C}/${open.id}/remind`, tok));
    expect(r.guardians).toBeGreaterThan(0);
  });
});

const addYear = (iso: string): string => `${Number(iso.slice(0, 4)) + 1}${iso.slice(4)}`;

describe('the parent answers a poll (R27, R29)', () => {
  it('reads the answer block without marking the circular read, then saves, changes and keeps the history', async () => {
    const tok = await kiran().then(async (k) => {
      const sent = await sendOk(k, pollBody({ audience: { type: 'class', ids: [classId('2')] }, options: ['Monday', 'Tuesday', 'Wednesday'] }));
      return { sent };
    });
    const parent = await nirav();
    const id = tok.sent.id;
    const form = await parentForm(parent, id);
    expect(form.kind).toBe('poll');
    expect(form.state).toBe('open');
    expect(form.canAnswer).toBe(true);
    expect(form.options.map((o) => o.value)).toEqual(['Monday', 'Tuesday', 'Wednesday']);
    expect(form.answers).toHaveLength(1);
    expect(form.answers[0]).toMatchObject({ studentId: null, answer: null, byMe: false });
    expect(form.changeNote).toMatch(/^You can change your answer until \d{1,2} \w{3} \d{4}\.$/);
    expect(getDb().circularReads.some((r) => r.circularId === id)).toBe(false);

    const saved = ok<ParentAnswerResultDto>(await answer(parent, id, [{ studentId: null, answer: ' tuesday ' }]));
    expect(saved.message).toBe('Saved. You can change it until the school closes the form.');
    expect(saved.form.answers[0]).toMatchObject({ answer: 'Tuesday', answerText: 'Tuesday', by: 'Nirav Sharma (father)', byMe: true, source: 'app' });
    expect(getDb().circularReads.filter((r) => r.circularId === id).length).toBe(1);

    // the same answer again changes nothing and adds no history row
    ok(await answer(parent, id, [{ studentId: null, answer: 'Tuesday' }]));
    const key = getDb().circularResponses.find((r) => r.circularId === id)!;
    expect(key.history).toHaveLength(1);
    // a different answer is a change: it is added, the old one is out of the count
    ok(await answer(parent, id, [{ studentId: null, answer: 'Wednesday' }]));
    expect(key.history.map((h) => h.answer)).toEqual(['Tuesday', 'Wednesday']);
    const r = await results(await kiran(), id);
    expect(r.summary.options.map((o) => o.count)).toEqual([0, 0, 1]);
    expect(r.summary.responded).toBe(1);
  });

  it('checks the answer: a real option, one answer, nothing saved otherwise', async () => {
    const id = (await sendOk(await kiran(), pollBody({ audience: { type: 'class', ids: [classId('2')] } }))).id;
    const parent = await nirav();
    expect(fields(await answer(parent, id, [{ studentId: null, answer: 'Friday' }])).answers).toBe('Choose one of the options');
    expect(fields(await answer(parent, id, [])).answers).toBe('Choose an answer');
    expect(fields(await answer(parent, id, [{ studentId: null, answer: 'Monday' }, { studentId: null, answer: 'Tuesday' }])).answers).toBe('Send one answer for the family');
    expect(status(await answer(parent, id, [{ studentId: null, answer: 'Friday' }]))).toBe(400);
    expect(getDb().circularResponses.some((r) => r.circularId === id)).toBe(false);
  });

  it('records which guardian answered last when the other guardian changed it (seeded family)', async () => {
    const parent = await nirav();
    const poll = seeded('PTM slot preference');
    const rec1 = getDb().circularResponses.find((r) => r.circularId === poll.id && r.history.length > 1)!;
    expect(new Set(rec1.history.map((h) => h.guardianName)).size).toBe(2);
    const form = await parentForm(parent, poll.id);
    expect(form.answers[0]?.by).toBe('Nirav Sharma (father)');
    expect(form.answers[0]?.byMe).toBe(true);
    const hist = ok<FormHistoryDto>(await call('GET', `${C}/${poll.id}/responses/history`, await kiran(), undefined, { key: rec1.familyId }));
    expect(hist.items).toHaveLength(2);
    expect(hist.items[0]?.current).toBe(true);
    expect(hist.items[0]?.by.name).toBe('Nirav Sharma');
    expect(hist.items[1]?.by.name).toBe('Jyoti Rathod');
    expect(hist.items[0]?.at).toBeGreaterThan(hist.items[1]?.at ?? 0);
  });
});

describe('the parent answers a consent form per child (R28, BR-29-07)', () => {
  const consent = (): CircularRecord => seeded('Annual Day participation');

  it('shows one item per child of the family and starts with nothing answered', async () => {
    const form = await parentForm(await nirav(), consent().id);
    expect(form.kind).toBe('consent');
    expect(form.answers.map((a) => a.studentId).sort()).toEqual(sharmaKids());
    expect(form.answers.every((a) => a.answer === null && /^(Aarav|Om), 2-A$/.test(a.childLabel ?? ''))).toBe(true);
    expect(form.options).toEqual([
      { value: 'consent', label: 'I give consent' },
      { value: 'no_consent', label: 'I do not give consent' },
    ]);
  });

  it('saves each child alone: one answered makes the list say partly, both make it answered', async () => {
    const parent = await nirav();
    const [a, b] = sharmaKids() as [string, string];
    const one = ok<ParentAnswerResultDto>(await answer(parent, consent().id, [{ studentId: a, answer: 'consent' }]));
    expect(one.form.answers.find((x) => x.studentId === a)?.answer).toBe('consent');
    expect(one.form.answers.find((x) => x.studentId === b)?.answer).toBeNull();
    let list = ok<ParentCircularListDto>(await call('GET', '/parent/circulars', parent));
    expect(list.items.find((i) => i.id === consent().id)?.answerState).toBe('partly');
    expect(list.awaitingAnswer).toBe(1);
    ok(await answer(parent, consent().id, [{ studentId: b, answer: 'no_consent' }]));
    list = ok<ParentCircularListDto>(await call('GET', '/parent/circulars', parent));
    expect(list.items.find((i) => i.id === consent().id)?.answerState).toBe('answered');
    expect(list.awaitingAnswer).toBe(0);
    const r = await results(await kiran(), consent().id);
    expect(r.summary.groups?.consent).toBeGreaterThan(0);
    // changing one child adds a history row for that child only
    ok(await answer(parent, consent().id, [{ studentId: b, answer: 'consent' }]));
    const recs = getDb().circularResponses.filter((x) => x.circularId === consent().id && [a, b].includes(x.studentId ?? ''));
    expect(recs.find((x) => x.studentId === a)?.history).toHaveLength(1);
    expect(recs.find((x) => x.studentId === b)?.history.map((h) => h.answer)).toEqual(['no_consent', 'consent']);
  });

  it('answers both children in one call and refuses a bad value per child without saving the good one', async () => {
    const parent = await nirav();
    const [a, b] = sharmaKids() as [string, string];
    const bad = await answer(parent, consent().id, [{ studentId: a, answer: 'consent' }, { studentId: b, answer: 'maybe' }]);
    expect(code(bad)).toBe('VALIDATION_ERROR');
    expect(fields(bad)[`answer_${b}`]).toBe('Choose I give consent or I do not give consent');
    expect(getDb().circularResponses.some((x) => x.circularId === consent().id && x.studentId === a)).toBe(false);
    expect(fields(await answer(parent, consent().id, [{ studentId: a, answer: 'consent' }, { studentId: a, answer: 'no_consent' }])).answers).toBe('Send one answer for the family');
    ok(await answer(parent, consent().id, [{ studentId: a, answer: 'consent' }, { studentId: b, answer: 'consent' }]));
    expect(getDb().circularResponses.filter((x) => x.circularId === consent().id && [a, b].includes(x.studentId ?? '')).length).toBe(2);
  });

  it('refuses a child of another family and a child who is not on the form', async () => {
    const parent = await nirav();
    const other = getDb().students.find((s) => s.familyId !== getDb().students.find((v) => v.id === sharmaKids()[0])?.familyId && consent().form!.studentIds.includes(s.id))!;
    const r = await answer(parent, consent().id, [{ studentId: other.id, answer: 'consent' }]);
    expect(code(r)).toBe('NOT_YOUR_CHILD');
    expect(status(r)).toBe(403);
    expect(code(await answer(parent, consent().id, [{ studentId: 'stu_nobody', answer: 'consent' }]))).toBe('NOT_YOUR_CHILD');
    expect(getDb().circularResponses.some((x) => x.studentId === other.id && x.circularId === consent().id && x.history.some((h) => h.mobile === '9825070001'))).toBe(false);
  });

  it('keeps the answer of a child who left or changed division after sending', async () => {
    const parent = await nirav();
    const [a] = sharmaKids() as [string];
    ok(await answer(parent, consent().id, [{ studentId: a, answer: 'consent' }]));
    const en = getDb().enrolments.find((e) => e.studentId === a && e.yearId === consent().yearId)!;
    en.status = 'left';
    const r = await results(await kiran(), consent().id);
    expect(r.summary.total).toBe(consent().form!.studentIds.length);
    const list = await rows(await kiran(), consent().id, { state: 'consent' });
    expect(list.items.some((i) => i.studentId === a)).toBe(true);
  });
});

describe('closing, withdrawing and the last minute (R27, E)', () => {
  it('takes an answer at 23:58 of the closing day and refuses it from 23:59:59', async () => {
    const c = seeded('Annual Day participation');
    const [a, b] = sharmaKids() as [string, string];
    const end = closeMoment(c.form!.closesOn);
    vi.setSystemTime(end - 120_000);
    const parent = await nirav();
    ok(await answer(parent, c.id, [{ studentId: a, answer: 'consent' }]));
    vi.setSystemTime(end - 500);
    ok(await answer(parent, c.id, [{ studentId: a, answer: 'no_consent' }]));
    vi.setSystemTime(end);
    const late = await answer(parent, c.id, [{ studentId: b, answer: 'consent' }]);
    expect(code(late)).toBe('FORM_CLOSED');
    expect(status(late)).toBe(409);
    expect(message(late)).toBe('This form is closed.');
    // the last answer before closing stands
    expect(getDb().circularResponses.find((x) => x.circularId === c.id && x.studentId === a)?.history.at(-1)?.answer).toBe('no_consent');
    expect(getDb().circularResponses.some((x) => x.circularId === c.id && x.studentId === b)).toBe(false);
  });

  it('closes by itself after its date: the first read closes it, parents see the closed state and the poll message', async () => {
    const c = seeded('PTM slot preference');
    vi.setSystemTime(closeMoment(c.form!.closesOn) + HOUR);
    const parent = await nirav();
    const form = await parentForm(parent, c.id);
    expect(form.state).toBe('closed');
    expect(form.canAnswer).toBe(false);
    expect(form.stateText).toBe('This poll is closed.');
    expect(form.changeNote).toBeNull();
    expect(getDb().circulars.find((v) => v.id === c.id)?.form?.closedAt).toBe(closeMoment(c.form!.closesOn));
    expect(message(await answer(parent, c.id, [{ studentId: null, answer: 'Saturday 2 pm to 4 pm' }]))).toBe('This poll is closed.');
    const list = ok<CircularListDto>(await call('GET', C, await kiran()));
    expect(list.items.find((i) => i.id === c.id)?.form?.closed).toBe(true);
  });

  it('lets the sender close early once, never reopens, and tells parents', async () => {
    const tok = await kiran();
    const c = seeded('Annual Day participation');
    const r = ok<FormCloseResultDto>(await call('POST', `${C}/${c.id}/close`, tok));
    expect(r.message).toBe('The consent form is closed. Parents can no longer answer.');
    expect(rec(c.id).form?.closedAt).toBe(r.closedAt);
    expect(rec(c.id).form?.closedBy).toBe('Kiran Desai');
    const again = await call('POST', `${C}/${c.id}/close`, tok);
    expect(code(again)).toBe('ALREADY_CLOSED');
    expect(status(again)).toBe(409);
    const res = await results(tok, c.id);
    expect(res.summary.status).toBe('closed');
    expect(res.summary.closedBy).toBe('Kiran Desai');
    expect(res.can.close).toBe(false);
    expect(res.closeReason).toBe('This form is already closed.');
    expect(code(await answer(await nirav(), c.id, [{ studentId: sharmaKids()[0]!, answer: 'consent' }]))).toBe('FORM_CLOSED');
    expect(getDb().events.some((e) => e.type === 'circular_form_closed' && e.detail.includes(c.number))).toBe(true);
  });

  it('refuses closing to a trustee and to a role that cannot see the form, and says why on the results', async () => {
    const c = seeded('Annual Day participation');
    expect(code(await call('POST', `${C}/${c.id}/close`, await owner()))).toBe('READ_ONLY');
    expect(status(await call('POST', `${C}/${c.id}/close`, await isha()))).toBe(404);
    const res = await results(await owner(), c.id);
    expect(res.can.close).toBe(false);
    expect(res.can.recordPaper).toBe(false);
    expect(res.readOnlyReason).toBe('Trustees can read circulars but not send them.');
    expect(rec(c.id).form?.closedAt).toBeNull();
  });

  it('refuses an answer and a close on a withdrawn form but keeps its answers in the results', async () => {
    const tok = await kiran();
    const c = seeded('Annual Day participation');
    const before = (await results(tok, c.id)).summary.responded;
    ok(await call('POST', `${C}/${c.id}/withdraw`, tok, { reason: 'The date of the programme changed.' }));
    const parent = await nirav();
    const r = await answer(parent, c.id, [{ studentId: sharmaKids()[0]!, answer: 'consent' }]);
    expect(code(r)).toBe('CIRCULAR_WITHDRAWN');
    expect(message(r)).toBe('This circular was withdrawn.');
    expect((await parentForm(parent, c.id)).state).toBe('withdrawn');
    expect(code(await call('POST', `${C}/${c.id}/close`, tok))).toBe('CIRCULAR_WITHDRAWN');
    const res = await results(tok, c.id);
    expect(res.summary.responded).toBe(before);
    expect(res.circularStatus).toBe('withdrawn');
    expect(res.readOnlyReason).toMatch(/withdrawn/);
    const list = ok<ParentCircularListDto>(await call('GET', '/parent/circulars', parent));
    expect(list.items.find((i) => i.id === c.id)?.answerState).toBe('closed');
    expect(list.awaitingAnswer).toBe(0);
  });
});

describe('who may read and answer', () => {
  it('answers NOT_A_FORM for a plain circular on every form call', async () => {
    const tok = await kiran();
    const plain = getDb().circulars.find((c) => c.kind === 'circular' && c.status === 'sent' && c.audience.type === 'school')!;
    for (const url of ['responses', 'responses/list', 'responses/paper-options']) {
      const r = await call('GET', `${C}/${plain.id}/${url}`, tok);
      expect(code(r)).toBe('NOT_A_FORM');
      expect(status(r)).toBe(400);
    }
    expect(code(await call('POST', `${C}/${plain.id}/close`, tok))).toBe('NOT_A_FORM');
    expect(code(await call('POST', `${C}/${plain.id}/responses/print`, tok))).toBe('NOT_A_FORM');
    const parent = await nirav();
    expect(code(await call('GET', `/parent/circulars/${plain.id}/form`, parent))).toBe('NOT_A_FORM');
    expect(code(await answer(parent, plain.id, [{ studentId: null, answer: 'x' }]))).toBe('NOT_A_FORM');
  });

  it("answers 404 for another family's form on both parent calls", async () => {
    const sent = await sendOk(await kiran(), pollBody({ audience: { type: 'class', ids: [classId('7')] } }));
    const parent = await nirav();
    expect(status(await call('GET', `/parent/circulars/${sent.id}/form`, parent))).toBe(404);
    expect(status(await answer(parent, sent.id, [{ studentId: null, answer: 'Monday' }]))).toBe(404);
    expect(status(await call('GET', `/parent/circulars/nope/form`, parent))).toBe(404);
  });

  it('gives a Student and a staff login no access to the parent calls, and a parent none to the staff calls', async () => {
    const c = seeded('Annual Day participation');
    const student = await niravStudent();
    expect(code(await call('GET', `/parent/circulars/${c.id}/form`, student))).toBe('NOT_ALLOWED');
    expect(code(await answer(student, c.id, [{ studentId: sharmaKids()[0]!, answer: 'consent' }]))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `/parent/circulars/${c.id}/form`, await kiran()))).toBe('NOT_ALLOWED');
    expect(status(await call('GET', `${C}/${c.id}/responses`, await nirav()))).toBe(403);
    expect(code(await call('GET', `${C}/${c.id}/responses`, await isha()))).toBe('NOT_FOUND');
    expect(code(await call('GET', `${C}/${c.id}/responses`, undefined))).toBe('UNAUTHORIZED');
  });

  it('shows the student note on a poll and a consent form and no read receipt', async () => {
    const student = await niravStudent();
    const c = seeded('Annual Day participation');
    const notices = ok<{ items: { id: string }[]; offered: boolean }>(await call('GET', '/student/notices', student));
    if (notices.offered && notices.items.some((i) => i.id === c.id)) {
      const n = ok<{ note: string | null }>(await call('GET', `/student/notices/${c.id}`, student));
      expect(n.note).toBe('Your parent answers this in the parent app.');
    }
    expect(getDb().circularReads.some((r) => r.circularId === c.id && r.familyId && r.guardianId === undefined)).toBe(false);
  });

  it('says to open the app to answer on the public link page of a poll', async () => {
    const c = seeded('PTM slot preference');
    const guardian = getDb().circularDeliveries.find((d) => d.circularId === c.id);
    if (!guardian) return;
    const { tokenOf } = await import('./communicationDelivery');
    const page = ok<{ appNote: string | null; title: string }>(await call('GET', `/public/circulars/${tokenOf(c.id, guardian.guardianId)}`, undefined));
    expect(page.appNote).toBe('Open the app to read the attachment and answer.');
  });
});

describe('results for the sender (a14)', () => {
  it('counts a poll from the latest answer of each family with bars cut down to whole percent', async () => {
    const tok = await rohan();
    const poll = seeded('PTM slot preference');
    const res = await results(tok, poll.id);
    const latest = getDb().circularResponses.filter((r) => r.circularId === poll.id).map((r) => r.history.at(-1)!.answer);
    expect(res.summary.kind).toBe('poll');
    expect(res.summary.total).toBe(poll.familyIds.length);
    expect(res.summary.responded).toBe(latest.length);
    expect(res.summary.respondedText).toBe(`${latest.length} of ${poll.familyIds.length} families responded`);
    expect(res.summary.options.map((o) => o.text)).toEqual(poll.form!.options);
    for (const o of res.summary.options) {
      expect(o.count).toBe(latest.filter((a) => a === o.text).length);
      expect(o.percent).toBe(Math.floor((o.count * 100) / latest.length));
    }
    expect(res.summary.options.reduce((s, o) => s + o.count, 0)).toBe(latest.length);
    expect(res.summary.groups).toBeNull();
    expect(res.summary.status).toBe('open');
    expect(res.can).toMatchObject({ close: true, recordPaper: false, download: true, print: false });
    expect(res.paperReason).toBe('A poll has no paper slips.');
    expect(res.closeReason).toBeNull();
  });

  it('counts a consent form in three groups and counts no answer apart', async () => {
    const tok = await kiran();
    const c = seeded('Annual Day participation');
    const res = await results(tok, c.id);
    const g = res.summary.groups!;
    const total = c.form!.studentIds.length;
    expect(g.consent + g.noConsent + g.noAnswer).toBe(total);
    expect(g.noAnswer).toBe(total - res.summary.responded);
    expect(g.noAnswer).toBeGreaterThan(0);
    expect(res.summary.options).toEqual([]);
    expect(res.can.print).toBe(true);
    expect(res.can.recordPaper).toBe(true);
    expect(res.summary.paperUntil).toBe(plusDays(5 + 7));
  });

  it('lists one row per family or child in class, division and roll order with filters, search and counts', async () => {
    const tok = await kiran();
    const c = seeded('Annual Day participation');
    const all = await rows(tok, c.id);
    expect(all.total).toBe(c.form!.studentIds.length);
    expect(all.pageSize).toBe(25);
    expect(all.items).toHaveLength(25);
    expect(all.counts.all).toBe(all.total);
    expect(all.counts.consent + all.counts.noConsent).toBe(all.counts.answered);
    expect(all.counts.answered + all.counts.noAnswer).toBe(all.total);
    const sorted = [...all.items].sort((a, b) => `${a.divisionLabel}|${String(a.rollNo).padStart(4, '0')}`.localeCompare(`${b.divisionLabel}|${String(b.rollNo).padStart(4, '0')}`));
    expect(all.items.map((i) => i.key)).toEqual(sorted.map((i) => i.key));
    const page2 = await rows(tok, c.id, { page: '2' });
    expect(page2.items[0]?.key).not.toBe(all.items[0]?.key);
    const none = await rows(tok, c.id, { state: 'no_answer' });
    expect(none.total).toBe(all.counts.noAnswer);
    expect(none.items.every((i) => i.state === 'no_answer' && i.by === null && i.answerText === null && i.group === 'no_answer')).toBe(true);
    expect(none.items.some((i) => sharmaKids().includes(i.studentId ?? ''))).toBe(true);
    const yes = await rows(tok, c.id, { state: 'consent' });
    expect(yes.items.every((i) => i.answer === 'consent' && i.answerText === 'I give consent')).toBe(true);
    const found = await rows(tok, c.id, { q: 'aarav' });
    expect(found.items.some((i) => i.studentLabel.startsWith('Aarav'))).toBe(true);
    const byDivision = await rows(tok, c.id, { divisionId: divisionIdOf('A', '2') });
    expect(byDivision.items.every((i) => i.divisionLabel === '2-A')).toBe(true);
    expect(byDivision.total).toBeLessThan(all.total);
  });

  it('filters a poll by option and refuses a consent filter on a poll', async () => {
    const tok = await rohan();
    const poll = seeded('PTM slot preference');
    const first = poll.form!.options[0]!;
    const list = await rows(tok, poll.id, { option: first });
    expect(list.items.every((i) => i.answerText === first && i.studentId === null && i.divisionLabel === null && i.group === null)).toBe(true);
    const bad = await call('GET', `${C}/${poll.id}/responses/list`, tok, undefined, { state: 'consent' });
    expect(code(bad)).toBe('VALIDATION_ERROR');
    expect(fields(bad).state).toBeTruthy();
  });

  it('marks the changed answer and the paper slip on the rows and in the history', async () => {
    const tok = await kiran();
    const c = seeded('Annual Day participation');
    const all = await rows(tok, c.id, { state: 'answered' });
    const paper = all.items.find((i) => i.source === 'office');
    expect(paper).toMatchObject({ scanName: 'annual-day-consent-slip.pdf', recordedBy: 'Rohan Patel' });
    const changed = [...all.items, ...(await rows(tok, c.id, { state: 'answered', page: '2' })).items].find((i) => i.changes > 0);
    expect(changed?.changes).toBe(1);
    const hist = ok<FormHistoryDto>(await call('GET', `${C}/${c.id}/responses/history`, tok, undefined, { key: paper!.key }));
    expect(hist.items[0]).toMatchObject({ source: 'office', scanName: 'annual-day-consent-slip.pdf', recordedBy: 'Rohan Patel', current: true });
    expect(hist.items[0]?.receivedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const two = ok<FormHistoryDto>(await call('GET', `${C}/${c.id}/responses/history`, tok, undefined, { key: changed!.key }));
    expect(two.items.map((i) => i.current)).toEqual([true, false]);
    expect(two.title).toBe('Annual Day participation');
  });

  it('answers 404 for a history key that is not in the audience and an empty history for a child with no answer', async () => {
    const tok = await kiran();
    const c = seeded('Annual Day participation');
    expect(status(await call('GET', `${C}/${c.id}/responses/history`, tok, undefined, { key: 'stu_nobody' }))).toBe(404);
    const empty = ok<FormHistoryDto>(await call('GET', `${C}/${c.id}/responses/history`, tok, undefined, { key: sharmaKids()[0]! }));
    expect(empty.items).toEqual([]);
  });

  it('lets a Coordinator read the forms of own classes only and a teacher none', async () => {
    const co = await anjali();
    const own = await sendOk(co, consentBody({ audience: { type: 'class', ids: [classId('7')] }, title: 'Class 7 visit to the fort' }));
    expect((await results(co, own.id)).can.close).toBe(true);
    expect(status(await call('GET', `${C}/${seeded('Annual Day participation').id}/responses`, co))).toBe(404);
    expect(status(await call('GET', `${C}/${own.id}/responses`, await isha()))).toBe(404);
    expect(code(await call('GET', `${C}/${own.id}/responses`, await rohan()))).toBe('OK');
  });
});

describe('downloads and print (logged, no mobile numbers)', () => {
  it('downloads the answers, the families without an answer or both, and logs each download', async () => {
    const tok = await rohan();
    const poll = seeded('PTM slot preference');
    const events = () => getDb().events.filter((e) => e.type === 'circular_form_downloaded').length;
    const before = events();
    const all = ok<FormDownloadDto>(await call('POST', `${C}/${poll.id}/responses/download`, tok, { part: 'all' }));
    const answers = ok<FormDownloadDto>(await call('POST', `${C}/${poll.id}/responses/download`, tok, { part: 'answers' }));
    const none = ok<FormDownloadDto>(await call('POST', `${C}/${poll.id}/responses/download`, tok, { part: 'no_answer' }));
    expect(events()).toBe(before + 3);
    const count = (f: FormDownloadDto) => f.csv.trim().split('\n').length - 1;
    expect(count(all)).toBe(poll.familyIds.length);
    expect(count(answers) + count(none)).toBe(count(all));
    expect(answers.fileName).toBe('poll-CIR-26-0012-answers.csv'.replace('0012', poll.number.slice(-4)));
    expect(all.csv.split('\n')[0]).toBe('Students,Answer,Answered by,Relation,Answered on,Source,Slip file');
    expect(none.csv).toContain('No answer');
    expect(digits([all, answers, none])).toEqual([]);
    expect(code(await call('POST', `${C}/${poll.id}/responses/download`, tok, { part: 'everything' }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', `${C}/${poll.id}/responses/download`, tok, {}))).toBe('VALIDATION_ERROR');
  });

  it('puts the three groups and the slip in a consent file', async () => {
    const tok = await rohan();
    const c = seeded('Annual Day participation');
    const f = ok<FormDownloadDto>(await call('POST', `${C}/${c.id}/responses/download`, tok, { part: 'all' }));
    const lines = f.csv.trim().split('\n');
    expect(lines[0]).toBe('Class,Roll,Student,Group,Answered by,Relation,Answered on,Source,Slip file');
    expect(lines).toHaveLength(c.form!.studentIds.length + 1);
    for (const g of ['Consent given', 'Consent not given', 'No answer']) expect(f.csv).toContain(g);
    expect(f.csv).toContain('Recorded by office');
    expect(f.csv).toContain('annual-day-consent-slip.pdf');
    expect(digits(f)).toEqual([]);
  });

  it('prepares the printable consent list in three groups by class, division and roll number', async () => {
    const tok = await kiran();
    const c = seeded('Museum visit');
    const before = getDb().events.filter((e) => e.type === 'circular_consent_printed').length;
    const p = ok<ConsentPrintDto>(await call('POST', `${C}/${c.id}/responses/print`, tok));
    expect(p.groups.map((g) => g.key)).toEqual(['consent', 'no_consent', 'no_answer']);
    expect(p.groups.map((g) => g.label)).toEqual(['Consent given', 'Consent not given', 'No answer']);
    expect(p.groups.reduce((s, g) => s + g.count, 0)).toBe(c.form!.studentIds.length);
    expect(p.groups.every((g) => g.rows.length === g.count)).toBe(true);
    expect(p).toMatchObject({ schoolName: 'Demo School Bopal', number: c.number, title: c.title, closesOn: c.form!.closesOn });
    expect(p.closedAt).not.toBeNull();
    const consentRows = p.groups[0]!.rows;
    const rolls = consentRows.map((r) => Number(r.rollNo));
    expect(rolls).toEqual([...rolls].sort((a, b) => a - b));
    expect(consentRows.every((r) => r.divisionLabel === '3-A' && /\(\w+\)$/.test(r.guardianLabel) && r.at !== null)).toBe(true);
    expect(p.groups.flatMap((g) => g.rows).filter((r) => r.office)).toHaveLength(1);
    expect(p.groups[2]!.rows.every((r) => r.guardianLabel === '' && r.at === null)).toBe(true);
    expect(getDb().events.filter((e) => e.type === 'circular_consent_printed').length).toBe(before + 1);
    expect(digits(p)).toEqual([]);
  });
});

describe('paper consent recorded by the office (a14b, R28)', () => {
  const paperBody = (studentId: string, over: Record<string, unknown> = {}) => {
    const st = getDb().students.find((s) => s.id === studentId)!;
    const g = getDb().guardians.find((v) => v.familyId === st.familyId)!;
    return { studentId, guardianId: g.id, answer: 'consent', receivedOn: today(), scanName: 'slip-roll-12.pdf', clientRequestId: rid(), ...over };
  };
  const paper = (tok: string, id: string, body: unknown) => call('POST', `${C}/${id}/responses/paper`, tok, body);

  it('lists children with their guardians and the answer that stands, at most 20, filtered by name or roll number', async () => {
    const tok = await rohan();
    const c = seeded('Annual Day participation');
    const opts = ok<PaperOptionsDto>(await call('GET', `${C}/${c.id}/responses/paper-options`, tok));
    expect(opts.students).toHaveLength(20);
    expect(opts.more).toBe(true);
    expect(opts.paperUntil).toBe(plusDays(12));
    expect(opts.receivedMax).toBe(today());
    expect(opts.receivedMin).toBe(dayOf((c.sentAt ?? 0) as number));
    const aarav = ok<PaperOptionsDto>(await call('GET', `${C}/${c.id}/responses/paper-options`, tok, undefined, { q: 'aarav sharma' }));
    expect(aarav.more).toBe(false);
    expect(aarav.students).toHaveLength(1);
    expect(aarav.students[0]?.current).toBeNull();
    expect(aarav.students[0]?.guardians.map((g) => g.name)).toEqual(['Nirav Sharma', 'Jyoti Rathod']);
    expect(aarav.students[0]?.label).toMatch(/^Aarav Sharma, 2-A, roll 11$/);
    const answered = ok<PaperOptionsDto>(await call('GET', `${C}/${c.id}/responses/paper-options`, tok, undefined, { q: 'a' })).students.find((s) => s.current);
    if (answered) expect(answered.current).toMatchObject({ source: expect.stringMatching(/app|office/) });
    expect(digits(opts)).toEqual([]);
  });

  it('records a signed slip: source office, scan, recorded by, a history row, counted in the results', async () => {
    const tok = await rohan();
    const c = seeded('Annual Day participation');
    const [a] = sharmaKids() as [string];
    const before = (await results(tok, c.id)).summary.groups!;
    const r = ok<PaperConsentResultDto>(await paper(tok, c.id, paperBody(a)));
    const kid = getDb().students.find((x) => x.id === a)!;
    expect(r.message).toBe(`Recorded by office: ${kid.firstName} ${kid.lastName}, consent.`);
    expect(r.replaced).toBe(false);
    expect(r.row).toMatchObject({ studentId: a, source: 'office', scanName: 'slip-roll-12.pdf', recordedBy: 'Rohan Patel', answer: 'consent', group: 'consent', state: 'answered' });
    const after = (await results(tok, c.id)).summary.groups!;
    expect(after.consent).toBe(before.consent + 1);
    expect(after.noAnswer).toBe(before.noAnswer - 1);
    const stored = getDb().circularResponses.find((x) => x.circularId === c.id && x.studentId === a)!;
    expect(stored.history[0]).toMatchObject({ source: 'office', recordedBy: 'Rohan Patel', receivedOn: today() });
    // the stored record keeps the mobile for the school, the DTO never sends it
    expect(stored.history[0]?.mobile).toMatch(/^\d{10}$/);
    expect(digits(r)).toEqual([]);
    // the parent sees it
    const form = await parentForm(await nirav(), c.id);
    expect(form.answers.find((x) => x.studentId === a)).toMatchObject({ answer: 'consent', source: 'office', byMe: false });
    expect(getDb().events.some((e) => e.type === 'circular_paper_consent')).toBe(true);
  });

  it('asks before replacing an answer, then adds the slip as the latest and keeps the earlier one in the history', async () => {
    const tok = await rohan();
    const c = seeded('Annual Day participation');
    const [a] = sharmaKids() as [string];
    ok(await answer(await nirav(), c.id, [{ studentId: a, answer: 'no_consent' }]));
    const first = await paper(tok, c.id, paperBody(a, { answer: 'consent' }));
    expect(code(first)).toBe('ANSWER_EXISTS');
    expect(status(first)).toBe(409);
    expect(message(first)).toMatch(/^An answer already stands: I do not give consent, recorded in the app on /);
    expect(getDb().circularResponses.find((x) => x.circularId === c.id && x.studentId === a)?.history).toHaveLength(1);
    const second = ok<PaperConsentResultDto>(await paper(tok, c.id, paperBody(a, { answer: 'consent', replaceExisting: true })));
    expect(second.replaced).toBe(true);
    const hist = ok<FormHistoryDto>(await call('GET', `${C}/${c.id}/responses/history`, tok, undefined, { key: a }));
    expect(hist.items.map((i) => i.source)).toEqual(['office', 'app']);
    expect(hist.items.map((i) => i.answerText)).toEqual(['I give consent', 'I do not give consent']);
  });

  it('validates the slip with the messages of the brief and saves nothing', async () => {
    const tok = await rohan();
    const c = seeded('Annual Day participation');
    const [a] = sharmaKids() as [string];
    const body = paperBody(a);
    const bad = await paper(tok, c.id, { ...body, scanName: '', answer: 'later', receivedOn: '' });
    expect(code(bad)).toBe('VALIDATION_ERROR');
    expect(fields(bad)).toMatchObject({ scanName: 'Write the file name of the signed slip', answer: 'Choose I give consent or I do not give consent', receivedOn: 'Pick the date written on the slip' });
    expect(fields(await paper(tok, c.id, { ...body, studentId: '' })).studentId).toBeTruthy();
    expect(fields(await paper(tok, c.id, { ...body, guardianId: undefined })).guardianId).toBeTruthy();
    const file = await paper(tok, c.id, { ...body, scanName: 'slip.docx' });
    expect(code(file)).toBe('FILE_INVALID');
    expect(status(file)).toBe(400);
    expect(fields(file).scanName).toBe('Only PDF, JPG or PNG files are allowed.');
    expect(fields(await paper(tok, c.id, { ...body, receivedOn: plusDays(1) })).receivedOn).toBe('The slip date cannot be in the future');
    expect(fields(await paper(tok, c.id, { ...body, receivedOn: plusDays(-30) })).receivedOn).toBe('The slip date cannot be before the form was sent');
    expect(getDb().circularResponses.some((x) => x.circularId === c.id && x.studentId === a)).toBe(false);
  });

  it('answers NOT_IN_AUDIENCE for a child that is not on the form or a guardian of another family', async () => {
    const tok = await rohan();
    const c = seeded('Annual Day participation');
    const [a] = sharmaKids() as [string];
    const class7 = getDb().enrolments.find((e) => e.classId === classId('7') && e.status === 'active')!;
    const stranger = getDb().guardians.find((g) => g.familyId === getDb().students.find((s) => s.id === class7.studentId)!.familyId)!;
    const wrongChild = await paper(tok, c.id, paperBody(a, { studentId: class7.studentId, guardianId: stranger.id }));
    expect(code(wrongChild)).toBe('NOT_IN_AUDIENCE');
    expect(status(wrongChild)).toBe(404);
    expect(code(await paper(tok, c.id, paperBody(a, { guardianId: stranger.id })))).toBe('NOT_IN_AUDIENCE');
    expect(code(await paper(tok, c.id, paperBody(a, { guardianId: 'grd_nobody' })))).toBe('NOT_IN_AUDIENCE');
  });

  it('keeps the paper window open for 7 days after closing and then refuses it', async () => {
    const tok = await kiran();
    const c = seeded('Annual Day participation');
    const [a, b] = sharmaKids() as [string, string];
    ok(await call('POST', `${C}/${c.id}/close`, tok));
    const rohanTok = await rohan();
    ok<PaperConsentResultDto>(await paper(rohanTok, c.id, paperBody(a)));
    expect((await results(rohanTok, c.id)).can.recordPaper).toBe(true);
    // the 7th day after the day it closed is allowed, the 8th is over
    const d7 = plusDays(7);
    const d8 = plusDays(8);
    vi.setSystemTime(new Date(`${d7}T11:00:00+05:30`));
    const seventh = await rohan();
    expect(code(await paper(seventh, c.id, paperBody(b, { receivedOn: d7 })))).toBe('OK');
    vi.setSystemTime(new Date(`${d8}T11:00:00+05:30`));
    const eighth = await rohan();
    const late = await paper(eighth, c.id, paperBody(sharmaKids()[1]!, { replaceExisting: true, receivedOn: d8 }));
    expect(code(late)).toBe('PAPER_WINDOW_OVER');
    expect(status(late)).toBe(409);
    const res = await results(eighth, c.id);
    expect(res.can.recordPaper).toBe(false);
    expect(res.paperReason).toBe('The 7 days after closing are over.');
  });

  it('allows a slip only from the office and the sender, never for a poll, a trustee or a withdrawn form', async () => {
    const c = seeded('Annual Day participation');
    const [a] = sharmaKids() as [string];
    const co = await anjali();
    const own = await sendOk(co, consentBody({ audience: { type: 'class', ids: [classId('7')] }, title: 'Class 7 visit to the fort' }));
    const kid = getDb().circulars.find((v) => v.id === own.id)!.form!.studentIds[0]!;
    expect(code(await paper(co, own.id, paperBody(kid)))).toBe('OK');
    expect(code(await paper(await owner(), c.id, paperBody(a)))).toBe('READ_ONLY');
    expect(code(await paper(await kiran(), c.id, paperBody(a)))).toBe('OK');
    const poll = seeded('PTM slot preference');
    expect(code(await paper(await rohan(), poll.id, paperBody(a)))).toBe('NOT_A_FORM');
    expect(code(await call('GET', `${C}/${poll.id}/responses/paper-options`, await rohan()))).toBe('NOT_A_FORM');
    ok(await call('POST', `${C}/${c.id}/withdraw`, await kiran(), { reason: 'The programme was cancelled.' }));
    expect(code(await paper(await rohan(), c.id, paperBody(sharmaKids()[1]!)))).toBe('CIRCULAR_WITHDRAWN');
    // a Coordinator who is not the sender cannot record a slip on someone else's form
    const other = await sendOk(await rohan(), consentBody({ audience: { type: 'class', ids: [classId('7')] }, title: 'Class 7 science park' }));
    const kid2 = getDb().circulars.find((v) => v.id === other.id)!.form!.studentIds[0]!;
    const denied = await paper(co, other.id, paperBody(kid2));
    expect(code(denied)).toBe('NOT_ALLOWED');
    expect(status(denied)).toBe(403);
    expect((await results(co, other.id)).paperReason).toMatch(/Only the Administrative Officer/);
  });

  it('has no way for staff to edit or delete an answer', async () => {
    const tok = await kiran();
    const c = seeded('Annual Day participation');
    const [a] = sharmaKids() as [string];
    for (const method of ['PUT', 'PATCH', 'DELETE']) expect(status(await call(method, `${C}/${c.id}/responses/paper`, tok, {}))).toBe(404);
    expect(status(await call('DELETE', `${C}/${c.id}/responses`, tok))).toBe(404);
    expect(status(await call('PUT', `/parent/circulars/${c.id}/answer`, await nirav(), {}))).toBe(404);
    expect(getDb().circularResponses.some((x) => x.circularId === c.id && x.studentId === a)).toBe(false);
  });
});

describe('no mobile number in anything the forms send', () => {
  it('has no 10-digit number in any response, list, history, option, print, file or parent block', async () => {
    const tok = await rohan();
    const poll = seeded('PTM slot preference');
    const consent = seeded('Annual Day participation');
    const parent = await nirav();
    const payloads: unknown[] = [];
    for (const c of [poll, consent]) {
      payloads.push(await results(tok, c.id), await rows(tok, c.id), await rows(tok, c.id, { page: '2' }), await parentForm(parent, c.id));
      const key = getDb().circularResponses.find((r) => r.circularId === c.id)!;
      payloads.push(ok(await call('GET', `${C}/${c.id}/responses/history`, tok, undefined, { key: key.studentId ?? key.familyId })));
      payloads.push(ok(await call('POST', `${C}/${c.id}/responses/download`, tok, { part: 'all' })));
    }
    payloads.push(ok(await call('GET', `${C}/${consent.id}/responses/paper-options`, tok)), ok(await call('POST', `${C}/${consent.id}/responses/print`, tok)));
    payloads.push(ok(await call('GET', '/parent/circulars', parent)), ok(await call('GET', C, tok)), ok(await call('GET', `${C}/${consent.id}`, tok)));
    for (const p of payloads) expect(digits(p)).toEqual([]);
    expect(JSON.stringify(payloads)).not.toContain('9825070001');
    expect(JSON.stringify(payloads)).not.toContain('9710000812');
  });
});
