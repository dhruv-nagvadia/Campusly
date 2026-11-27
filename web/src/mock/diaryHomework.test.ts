import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type {
  DiaryHomeDto,
  DiaryRulesDto,
  DiaryRulesResultDto,
  DiaryExportDto,
  HomeworkDetailDto,
  HomeworkInputDto,
  HomeworkListDto,
  HomeworkOptionsDto,
  HomeworkOverviewDto,
  HomeworkPostResultDto,
  HomeworkWarningsDto,
  MarkSeenResultDto,
  ParentDiaryDto,
  ParentHomeworkListDto,
  ReviewAllResultDto,
  ReviewResultDto,
  SubmissionDto,
  SubmitHomeworkResultDto,
  WithdrawResultDto,
} from '@/api/dto/diary';
import { addDaysIso } from '@/domain/academic';
import { pinWorkingDay } from '@/test/pinWorkingDay';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';
import { dayOf } from './collectionService';
import { creditsRecOf, guardiansOfFamilies } from './communicationDelivery';
import type { HomeworkRecord } from './db';
import { missedFor } from './diaryHomeworkService';
import { missedInClass } from '@/domain/diary';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string> } } };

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
const isha = () => signIn('9825050001', school('teacher')); // English of 8-A, 8-B, 9-B, 11-A, 11-B
const anjali = () => signIn('9825030006', school('coordinator')); // scope: Middle and Secondary 6-10
const sunil = () => signIn('9825030005', school('section_head')); // scope: Primary 1-5
const meena = () => signIn('9825020004', (w) => w.kind === 'trust'); // Trustee, view only
const nirav = () => signIn('9825070001', (w) => w.roleKey === 'parent'); // Aarav Sharma, 2-A
const sejal = () => signIn('9825070002', (w) => w.roleKey === 'parent'); // a child of 8-A

/** A teacher login for a staff member who has none in the demo (the allocation is what counts). */
async function teacherOf(staffId: string): Promise<string> {
  const db = getDb();
  const staff = db.staff.find((s) => s.id === staffId)!;
  const person = db.people.find((p) => p.id === staff.personId)!;
  if (!db.assignments.some((a) => a.personId === person.id && a.roleKey === 'teacher' && a.schoolId === 'sch_bop')) {
    db.assignments.push({ id: `asg_test_${staffId}`, personId: person.id, roleKey: 'teacher', kind: 'school', startsOn: '2026-04-01', orgId: 'org_demo', schoolId: 'sch_bop' });
  }
  return signIn(person.mobile, school('teacher'));
}

const D = '/schools/sch_bop/diary';
const HW = `${D}/homework`;
const HOUR = 3_600_000;
let seq = 0;
const rid = (): string => `hw-test-${++seq}-${Math.random().toString(36).slice(2, 8)}`;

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

const divisionId = (label: string): string => {
  const db = getDb();
  const d = db.divisions.find((v) => v.schoolId === 'sch_bop' && `${db.classes.find((c) => c.id === v.classId)?.key}-${v.name}` === label && db.academicYears.find((y) => y.id === v.yearId)?.status === 'current');
  if (!d) throw new Error(`no division ${label}`);
  return d.id;
};
const subjectId = (name: string): string => getDb().subjects.find((s) => s.schoolId === 'sch_bop' && s.name === name)!.id;
const byTitle = (title: string): HomeworkRecord => getDb().homework.find((h) => h.title === title)!;
const classTeacherOf = (label: string): string => getDb().classTeachers.find((r) => r.divisionId === divisionId(label) && r.role === 'class' && !r.to)!.staffId;
const rec = (id: string): HomeworkRecord => getDb().homework.find((h) => h.id === id)!;
const future = (n: number): string => addDaysIso(day, n);

const body = (over: Partial<HomeworkInputDto> = {}): HomeworkInputDto => ({
  type: 'homework',
  targets: [{ divisionId: divisionId('8-A'), subjectId: subjectId('English') }],
  title: 'Read chapter 6',
  instructions: 'Read it twice.',
  dueDate: future(3),
  onlineSubmission: false,
  attachments: [],
  clientRequestId: rid(),
  ...over,
});
const post = (tok: string, over: Partial<HomeworkInputDto> = {}) => call('POST', HW, tok, body(over));
const postOk = async (tok: string, over: Partial<HomeworkInputDto> = {}): Promise<HomeworkPostResultDto> => ok<HomeworkPostResultDto>(await post(tok, over));
const detail = async (tok: string, id: string) => ok<HomeworkDetailDto>(await call('GET', `${HW}/${id}`, tok));
const parentList = async (tok: string, studentId: string, extra: Record<string, string> = {}) => ok<ParentHomeworkListDto>(await call('GET', '/parent/diary/homework', tok, undefined, { studentId, ...extra }));
const photo = (n = 1) => Array.from({ length: n }, (_, i) => ({ name: `page-${i + 1}.jpg`, size: 800_000, kind: 'photo' as const }));

const aaravId = (): string => getDb().students.find((s) => s.firstName === 'Aarav' && s.lastName === 'Sharma')!.id;
const sejalKidId = (): string => getDb().assignments.find((a) => a.personId === 'per_sejal' && a.roleKey === 'parent')!.studentId!;

describe('14b-I seed', () => {
  it('has homework and classwork of the last school days in every state, and stays small', () => {
    const db = getDb();
    expect(db.homework.length).toBeGreaterThan(25);
    expect(db.homework.length).toBeLessThan(60);
    expect(new Set(db.homework.map((h) => h.status))).toEqual(new Set(['posted', 'withdrawn']));
    expect(db.homework.every((h) => /^hw_bop_26_\d{5}$/.test(h.id))).toBe(true);
    expect(db.homework.some((h) => h.type === 'classwork')).toBe(true);
    expect(JSON.stringify(db.homework).length).toBeLessThan(250_000);
    expect(db.diaryRules.length).toBeLessThanOrEqual(1);
  });

  it('puts online submission only on homework of Class 6 and above, and submissions only on online homework', () => {
    const db = getDb();
    for (const h of db.homework) {
      const d = db.divisions.find((v) => v.id === h.divisionId)!;
      const n = Number(db.classes.find((c) => c.id === d.classId)!.key);
      if (h.online) expect(n).toBeGreaterThanOrEqual(6);
      if (!h.online) expect(h.submissions).toEqual([]);
    }
  });

  it('has a letter with every submission state, one of them late', () => {
    const letter = byTitle('Letter to the editor');
    const states = new Set(letter.submissions.map((s) => s.status));
    expect(states).toEqual(new Set(['submitted', 'reviewed', 'redo']));
    expect(letter.submissions.filter((s) => s.late)).toHaveLength(1);
  });

  it('gives the second demo parent a child of 8-A and a Parent workspace', () => {
    const db = getDb();
    const st = db.students.find((s) => s.id === sejalKidId())!;
    expect(db.divisions.find((d) => d.id === db.enrolments.find((e) => e.studentId === st.id && e.yearId === 'yr_bop_2026')?.divisionId)?.name).toBe('A');
    expect(db.guardians.filter((g) => g.mobile === '9825070002')).toHaveLength(1);
  });
});

describe('who opens what', () => {
  it('lets the office, leaders and teachers open the list, and the Trustee only the overview', async () => {
    expect(status(await call('GET', HW, await kiran()))).toBe(200);
    expect(status(await call('GET', HW, await anjali()))).toBe(200);
    expect(status(await call('GET', HW, await isha()))).toBe(200);
    const t = await meena();
    const res = await call('GET', HW, t);
    expect(status(res)).toBe(403);
    expect(code(res)).toBe('READ_ONLY');
    expect(status(await call('GET', `${D}/overview/homework`, t))).toBe(200);
    expect(status(await call('GET', `${D}/home`, t))).toBe(200);
  });

  it('keeps the overview from a teacher', async () => {
    const res = await call('GET', `${D}/overview/homework`, await isha());
    expect(status(res)).toBe(403);
    expect(code(res)).toBe('NOT_ALLOWED');
  });

  it('keeps every staff route from a parent', async () => {
    expect(status(await call('GET', HW, await nirav()))).toBeGreaterThanOrEqual(400);
  });

  it('lets only a subject teacher post (the office and the Trustee cannot)', async () => {
    expect(code(await post(await kiran()))).toBe('NOT_ALLOWED');
    expect(code(await post(await meena()))).toBe('READ_ONLY');
    expect(code(await post(await rohan()))).toBe('NOT_ALLOWED');
  });

  it('shows the Trustee nothing to post on the form', async () => {
    const opts = ok<HomeworkOptionsDto>(await call('GET', `${HW}/options`, await kiran()));
    expect(opts.canPost).toBe(false);
    expect(opts.postReason).toMatch(/subject teacher/i);
  });
});

describe('the Diary rules', () => {
  it('gives every school role a read, and only the Principal and the Administrative Officer a save', async () => {
    const p = ok<DiaryRulesResultDto>(await call('GET', `${D}/rules`, await kiran()));
    expect(p.can.edit).toBe(true);
    expect(p.rules.onlineFromClass).toBe(6);
    expect(p.preview.length).toBeGreaterThan(3);
    const t = ok<DiaryRulesResultDto>(await call('GET', `${D}/rules`, await isha()));
    expect(t.can.edit).toBe(false);
    expect(t.readOnlyReason).toMatch(/Principal/);
    expect(code(await call('PUT', `${D}/rules`, await isha(), p.rules))).toBe('NOT_ALLOWED');
    expect(status(await call('PUT', `${D}/rules`, await rohan(), p.rules))).toBe(200);
  });

  it('names the wrong field of a bad save', async () => {
    const tok = await kiran();
    const r = ok<DiaryRulesResultDto>(await call('GET', `${D}/rules`, tok)).rules;
    const res = await call('PUT', `${D}/rules`, tok, { ...r, notSeenDays: 0, maxFileMb: 40 });
    expect(code(res)).toBe('VALIDATION_ERROR');
    expect(Object.keys(fields(res)).sort()).toEqual(['maxFileMb', 'notSeenDays']);
  });

  it('saves, marks the rules saved and changes the limits of the post form', async () => {
    const tok = await kiran();
    const r = ok<DiaryRulesResultDto>(await call('GET', `${D}/rules`, tok));
    expect(r.saved).toBe(false);
    const next: DiaryRulesDto = { ...r.rules, maxAttachments: 3, dailyLimit: 2 };
    const saved = ok<DiaryRulesResultDto>(await call('PUT', `${D}/rules`, tok, next));
    expect(saved.saved).toBe(true);
    expect(saved.updatedBy).toBe('Kiran Desai');
    const opts = ok<HomeworkOptionsDto>(await call('GET', `${HW}/options`, await isha()));
    expect(opts.limits.attachments).toBe(3);
    expect(opts.dailyLimit).toBe(2);
  });
});

describe('the post form', () => {
  it('lists the pairs of the teacher, with the online tick only where offered', async () => {
    const opts = ok<HomeworkOptionsDto>(await call('GET', `${HW}/options`, await isha()));
    expect(opts.canPost).toBe(true);
    expect(opts.today).toBe(day);
    expect(opts.pairs.map((p) => `${p.divisionLabel} ${p.subjectName}`).sort()).toEqual(['11-A English', '11-B English', '8-A English', '8-B English', '9-B English']);
    expect(opts.pairs.every((p) => p.onlineAllowed && !p.cover)).toBe(true);
    expect(opts.pairs.find((p) => p.divisionLabel === '8-A')?.studentCount).toBe(20);
    expect(opts.limits.titleMax).toBe(120);
  });

  it('refuses a day in the future', async () => {
    const res = await call('GET', `${HW}/options`, await isha(), undefined, { date: future(1) });
    expect(status(res)).toBe(400);
    expect(code(res)).toBe('FUTURE_DATE');
  });

  it('warns about a Sunday due date and about the daily limit, and still lets the teacher post', async () => {
    const tok = await isha();
    let sunday = future(1);
    while (new Date(`${sunday}T00:00:00Z`).getUTCDay() !== 0) sunday = addDaysIso(sunday, 1);
    const w = ok<HomeworkWarningsDto>(await call('GET', `${HW}/warnings`, tok, undefined, { divisionIds: divisionId('8-A'), type: 'homework', dueDate: sunday }));
    expect(w.warnings.map((x) => x.code)).toEqual(['DUE_SUNDAY']);
    // a limit of 1: 8-A already has homework today
    const rules = ok<DiaryRulesResultDto>(await call('GET', `${D}/rules`, await kiran())).rules;
    ok(await call('PUT', `${D}/rules`, await kiran(), { ...rules, dailyLimit: 1 }));
    const posted = await postOk(tok, { dueDate: sunday });
    expect(posted.warnings.map((x) => x.code).sort()).toEqual(['DAILY_LIMIT', 'DUE_SUNDAY']);
    expect(posted.items).toHaveLength(1);
  });
});

describe('posting', () => {
  it('posts to one division and tells how many students and parents it reaches', async () => {
    const r = await postOk(await isha());
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ divisionLabel: '8-A', students: 20 });
    expect(r.message).toBe('Posted to 20 students and their parents');
    const hw = rec(r.items[0]!.id);
    expect(hw).toMatchObject({ status: 'posted', online: false, dueDate: future(3), seen: [], submissions: [] });
    expect(hw.notified).toBeGreaterThan(0);
  });

  it('makes one record per target, in one batch', async () => {
    const r = await postOk(await isha(), { targets: [{ divisionId: divisionId('8-A'), subjectId: subjectId('English') }, { divisionId: divisionId('8-B'), subjectId: subjectId('English') }] });
    expect(r.items.map((i) => i.divisionLabel)).toEqual(['8-A', '8-B']);
    expect(new Set(r.items.map((i) => rec(i.id).batchId)).size).toBe(1);
    expect(r.message).toBe('Posted to 40 students and their parents');
  });

  it('answers a repeated request once', async () => {
    const tok = await isha();
    const same = body();
    const before = getDb().homework.length;
    const a = ok<HomeworkPostResultDto>(await call('POST', HW, tok, same));
    const b = ok<HomeworkPostResultDto>(await call('POST', HW, tok, same));
    expect(b.items[0]?.id).toBe(a.items[0]?.id);
    expect(getDb().homework.length).toBe(before + 1);
  });

  it('names the field of each wrong value', async () => {
    const tok = await isha();
    const noTitle = await post(tok, { title: '   ' });
    expect(code(noTitle)).toBe('VALIDATION_ERROR');
    expect(fields(noTitle).title).toBe('Give the homework a title');
    expect(fields(await post(tok, { targets: [] })).targets).toBeTruthy();
    const past = await post(tok, { dueDate: addDaysIso(day, -1) });
    expect(status(past)).toBe(400);
    expect(code(past)).toBe('DUE_PAST');
    expect(fields(past).dueDate).toBe('Due date is in the past');
    expect(fields(await post(tok, { dueDate: undefined as unknown as string })).dueDate).toBe('Choose a due date');
    expect(fields(await post(tok, { dueDate: '2029-01-01' })).dueDate).toMatch(/inside the academic year/);
    const bigFile = await post(tok, { attachments: [{ kind: 'photo', name: 'huge.jpg', size: 30_000_000 }] });
    expect(code(bigFile)).toBe('FILE_INVALID');
    expect(fields(bigFile).attachments).toBeTruthy();
    const many = await post(tok, { attachments: Array.from({ length: 6 }, (_, i) => ({ kind: 'photo' as const, name: `p${i}.jpg`, size: 1000 })) });
    expect(code(many)).toBe('ATTACHMENT_LIMIT');
  });

  it('refuses a division or subject the teacher is not allocated to, and tells which field', async () => {
    const res = await post(await isha(), { targets: [{ divisionId: divisionId('9-A'), subjectId: subjectId('English') }] });
    expect(status(res)).toBe(403);
    expect(code(res)).toBe('NOT_ALLOCATED');
    expect(fields(res).targets).toBeTruthy();
    const wrongSubject = await post(await isha(), { targets: [{ divisionId: divisionId('8-A'), subjectId: subjectId('Mathematics') }] });
    expect(code(wrongSubject)).toBe('NOT_ALLOCATED');
  });

  it('offers the online tick by the rule, and refuses it where it is not offered', async () => {
    const tok = await isha();
    const rules = ok<DiaryRulesResultDto>(await call('GET', `${D}/rules`, await kiran())).rules;
    const online = await postOk(tok, { onlineSubmission: true });
    expect(rec(online.items[0]!.id).online).toBe(true);
    ok(await call('PUT', `${D}/rules`, await kiran(), { ...rules, onlineFromClass: 9 }));
    const res = await post(tok, { onlineSubmission: true });
    expect(code(res)).toBe('ONLINE_NOT_ALLOWED');
    expect(fields(res).onlineSubmission).toMatch(/8-A/);
    ok(await call('PUT', `${D}/rules`, await kiran(), { ...rules, onlineFromClass: null }));
    expect(code(await post(tok, { onlineSubmission: true }))).toBe('ONLINE_NOT_ALLOWED');
  });

  it('posts classwork for today or a recent school day, never online, never further back', async () => {
    const tok = await isha();
    const opts = ok<HomeworkOptionsDto>(await call('GET', `${HW}/options`, tok));
    const cw = await postOk(tok, { type: 'classwork', dueDate: undefined as unknown as string, title: 'Poem practice' });
    expect(rec(cw.items[0]!.id)).toMatchObject({ type: 'classwork', taughtOn: day, dueDate: null, online: false });
    expect(code(await post(tok, { type: 'classwork', onlineSubmission: true, title: 'x' }))).toBe('ONLINE_NOT_ALLOWED');
    const old = await post(tok, { type: 'classwork', taughtOn: addDaysIso(opts.taughtOnFrom, -3), title: 'Old' });
    expect(code(old)).toBe('VALIDATION_ERROR');
    expect(fields(old).taughtOn).toBeTruthy();
  });

  it('takes a note of the period taught, from the published timetable only', async () => {
    const tok = await isha();
    const opts = ok<HomeworkOptionsDto>(await call('GET', `${HW}/options`, tok));
    const cell = opts.slots.find((s) => s.divisionId === divisionId('8-A'));
    if (cell) {
      const r = await postOk(tok, { type: 'classwork', title: 'In the period', slot: cell.slot });
      expect(rec(r.items[0]!.id).slot).toBe(cell.slot);
    }
    const bad = await post(tok, { type: 'classwork', title: 'No such period', slot: 'P99' });
    expect(code(bad)).toBe('VALIDATION_ERROR');
    expect(fields(bad).slot).toBeTruthy();
  });

  it('writes nothing to the outbox and spends no credits: homework is App only', async () => {
    const tok = await isha();
    const db = getDb();
    const outbox = db.outbox.length;
    const credits = creditsRecOf(db, 'sch_bop').balance;
    const deliveries = db.circularDeliveries.length;
    await postOk(tok);
    expect(getDb().outbox.length).toBe(outbox);
    expect(getDb().circularDeliveries.length).toBe(deliveries);
    expect(creditsRecOf(getDb(), 'sch_bop').balance).toBe(credits);
  });

  it('refuses everything when the year is closed', async () => {
    const tok = await isha();
    const input = body();
    getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!.status = 'closed';
    const res = await call('POST', HW, tok, input);
    expect(status(res)).toBe(409);
    expect(code(res)).toBe('YEAR_CLOSED');
    const opts = ok<HomeworkOptionsDto>(await call('GET', `${HW}/options`, tok));
    expect(opts.canPost).toBe(false);
  });
});

describe('a covering teacher holds the pair for that date only', () => {
  const cover = (staffId: string, date: string, divisionLabel: string, subject: string): void => {
    getDb().substitutions.push({
      id: `sub_test_${date}_${divisionLabel}`,
      schoolId: 'sch_bop',
      date,
      divisionId: divisionId(divisionLabel),
      slot: 'P3',
      start: '10:00',
      end: '10:40',
      subjectId: subjectId(subject),
      absentStaffId: 'BOP-0013',
      source: 'leave',
      cover: 'Teacher',
      substituteId: staffId,
      status: 'Planned',
      late: false,
      notifiedAt: null,
      revisedAt: null,
      ratePaise: 0,
      by: 'Kiran Desai',
      at: Date.now() - HOUR,
    } as never);
  };

  it('lets her post to the division she covers today, marked as a cover', async () => {
    const tok = await isha();
    cover('BOP-0014', day, '9-A', 'English');
    const opts = ok<HomeworkOptionsDto>(await call('GET', `${HW}/options`, tok));
    expect(opts.pairs.find((p) => p.divisionLabel === '9-A')?.cover).toBe(true);
    const r = await postOk(tok, { targets: [{ divisionId: divisionId('9-A'), subjectId: subjectId('English') }] });
    expect(rec(r.items[0]!.id).cover).toBe(true);
  });

  it('takes it back on another day', async () => {
    cover('BOP-0014', day, '9-A', 'English');
    const input = body({ targets: [{ divisionId: divisionId('9-A'), subjectId: subjectId('English') }] });
    clock('10:00', 1);
    const res = await call('POST', HW, await isha(), input);
    expect(code(res)).toBe('NOT_ALLOCATED');
  });

  it('does not give a cover of another teacher, or of a removed row', async () => {
    const tok = await isha();
    cover('BOP-0013', day, '9-A', 'English');
    expect(code(await post(tok, { targets: [{ divisionId: divisionId('9-A'), subjectId: subjectId('English') }] }))).toBe('NOT_ALLOCATED');
    getDb().substitutions.push({ ...getDb().substitutions[0]!, id: 'sub_removed', substituteId: 'BOP-0014', status: 'Removed' } as never);
    expect(code(await post(tok, { targets: [{ divisionId: divisionId('9-A'), subjectId: subjectId('English') }] }))).toBe('NOT_ALLOCATED');
  });
});

describe('lists and who sees which division', () => {
  it('shows a teacher her own list, and refuses the school list', async () => {
    const tok = await isha();
    const mine = ok<HomeworkListDto>(await call('GET', HW, tok));
    expect(mine.scope).toBe('mine');
    expect(mine.items.length).toBeGreaterThan(3);
    expect(mine.items.every((i) => i.mine && i.postedBy.name === 'Isha Menon')).toBe(true);
    expect(mine.can.post).toBe(true);
    expect(mine.tiles.toReview).toBeGreaterThan(0);
    expect(code(await call('GET', HW, tok, undefined, { scope: 'school' }))).toBe('NOT_ALLOWED');
  });

  it('shows the Principal every division, the Coordinator Class 6 to 10 and the Section Head Class 1 to 5', async () => {
    const all = ok<HomeworkListDto>(await call('GET', HW, await kiran(), undefined, { scope: 'school' }));
    const labels = (l: HomeworkListDto) => new Set(l.items.map((i) => i.divisionLabel));
    expect(all.total).toBe(getDb().homework.length);
    const mid = ok<HomeworkListDto>(await call('GET', HW, await anjali(), undefined, { scope: 'school', page: '1' }));
    for (const l of labels(mid)) expect(Number(l.split('-')[0])).toBeGreaterThanOrEqual(6);
    expect(Number(mid.total)).toBeLessThan(all.total);
    const pri = ok<HomeworkListDto>(await call('GET', HW, await sunil(), undefined, { scope: 'school' }));
    for (const l of labels(pri)) expect(Number(l.split('-')[0])).toBeLessThanOrEqual(5);
    expect(pri.total + mid.total).toBeLessThanOrEqual(all.total);
  });

  it('answers 404 for the homework of a division the caller may not see', async () => {
    const primary = byTitle('Tables of 2 and 3');
    const middle = byTitle('Letter to the editor');
    expect(status(await call('GET', `${HW}/${primary.id}`, await isha()))).toBe(404);
    expect(status(await call('GET', `${HW}/${primary.id}`, await anjali()))).toBe(404);
    expect(status(await call('GET', `${HW}/${middle.id}`, await sunil()))).toBe(404);
    expect(status(await call('GET', `${HW}/${primary.id}`, await sunil()))).toBe(200);
    expect(status(await call('GET', `${HW}/${middle.id}`, await anjali()))).toBe(200);
    expect(status(await call('GET', `${HW}/${middle.id}`, await kiran()))).toBe(200);
    expect(status(await call('GET', `${HW}/hw_bop_26_99999`, await kiran()))).toBe(404);
  });

  it('lets a teacher of the same division and subject see and review it, and the class teacher only read it', async () => {
    const db = getDb();
    // Rohit-like second English teacher of 8-A: give the pair of Isha to another staff member
    const sibling = db.subjectAllocations.find((a) => a.staffId === 'BOP-0014' && a.divisionId === divisionId('8-A'))!;
    db.subjectAllocations.push({ ...sibling, id: 'alloc_test_second', staffId: 'BOP-0013' } as never);
    const other = await teacherOf('BOP-0013');
    const letter = byTitle('Letter to the editor');
    expect(status(await call('GET', `${HW}/${letter.id}`, other))).toBe(200);
    const d = await detail(other, letter.id);
    expect(d.can.review).toBe(true);
    expect(d.can.edit).toBe(false);
    // the class teacher of 8-A reads it without the right to review; a teacher of no 8-A pair sees nothing
    const classTeacher = classTeacherOf('8-A');
    expect(classTeacher).not.toBe('BOP-0014');
    const reader = await detail(await teacherOf(classTeacher), letter.id);
    expect(reader.can).toMatchObject({ edit: false, review: false, reviewAll: false, withdraw: false });
    expect(status(await call('GET', `${HW}/${letter.id}`, await teacherOf('BOP-0017')))).toBe(404);
  });

  it('filters by division, subject, type and status', async () => {
    const tok = await kiran();
    const one = ok<HomeworkListDto>(await call('GET', HW, tok, undefined, { scope: 'school', divisionId: divisionId('8-A') }));
    expect(one.items.length).toBeGreaterThan(0);
    expect(one.items.every((i) => i.divisionLabel === '8-A')).toBe(true);
    const withdrawn = ok<HomeworkListDto>(await call('GET', HW, tok, undefined, { scope: 'school', status: 'withdrawn' }));
    expect(withdrawn.items.length).toBeGreaterThanOrEqual(1);
    const cw = ok<HomeworkListDto>(await call('GET', HW, tok, undefined, { scope: 'school', type: 'classwork' }));
    expect(cw.items.every((i) => i.type === 'classwork')).toBe(true);
    const maths = ok<HomeworkListDto>(await call('GET', HW, tok, undefined, { scope: 'school', subjectId: subjectId('Mathematics') }));
    expect(maths.items.every((i) => i.subjectName === 'Mathematics')).toBe(true);
  });
});

describe('seen tracking', () => {
  it('counts seen children and cuts the percent down, so 100 means everyone', async () => {
    const tok = await kiran();
    const list = ok<HomeworkListDto>(await call('GET', HW, tok, undefined, { scope: 'school' }));
    for (const i of list.items) {
      expect(i.seenCount).toBe(rec(i.id).seen.length);
      expect(i.seenPercent).toBe(i.students === 0 ? null : Math.floor((i.seenCount / i.students) * 100));
      if (i.seenPercent === 100) expect(i.seenCount).toBe(i.students);
    }
  });

  it('lists who saw it in the detail, by the guardian who opened it', async () => {
    const letter = byTitle('Letter to the editor');
    const d = await detail(await kiran(), letter.id);
    const seen = d.studentRows.filter((r) => r.seen);
    expect(seen.length).toBe(letter.seen.length);
    expect(seen.every((r) => r.seenBy && r.seenAt)).toBe(true);
  });

  it('marks a child seen once, writes the visit, and ignores homework the child cannot see', async () => {
    const tok = await nirav();
    const list = await parentList(tok, aaravId());
    const fresh = list.items.filter((i) => !i.seen);
    expect(fresh.length).toBeGreaterThan(0);
    const mark = { studentId: aaravId(), homeworkIds: fresh.map((i) => i.id) };
    expect(ok<MarkSeenResultDto>(await call('POST', '/parent/diary/homework/seen', tok, mark)).marked).toBe(fresh.length);
    expect(ok<MarkSeenResultDto>(await call('POST', '/parent/diary/homework/seen', tok, mark)).marked).toBe(0);
    expect((await parentList(tok, aaravId())).items.every((i) => i.seen)).toBe(true);
    expect(getDb().diaryVisits.find((v) => v.studentId === aaravId())).toBeTruthy();
    const eightA = byTitle('Letter to the editor');
    expect(ok<MarkSeenResultDto>(await call('POST', '/parent/diary/homework/seen', tok, { studentId: aaravId(), homeworkIds: [eightA.id] })).marked).toBe(0);
    expect(eightA.seen.some((s) => s[0] === aaravId())).toBe(false);
  });

  it('never marks by a read: opening the list changes nothing', async () => {
    const tok = await nirav();
    const before = JSON.stringify(getDb().homework.map((h) => h.seen));
    await parentList(tok, aaravId());
    await call('GET', '/parent/diary', tok);
    expect(JSON.stringify(getDb().homework.map((h) => h.seen))).toBe(before);
  });
});

describe('the parent Diary', () => {
  it('shows the children of the number with their division and the homework still due', async () => {
    const d = ok<ParentDiaryDto>(await call('GET', '/parent/diary', await nirav()));
    const aarav = d.children.find((c) => c.studentId === aaravId())!;
    expect(aarav.divisionLabel).toBe('2-A');
    expect(aarav.homeworkDue).toBeGreaterThan(0);
    expect(d.emptyText).toBeNull();
  });

  it('lists only the homework of the child, newest first, never a withdrawn one', async () => {
    const l = await parentList(await nirav(), aaravId());
    expect(l.divisionLabel).toBe('2-A');
    expect(l.items.length).toBeGreaterThan(3);
    const ids = new Set(l.items.map((i) => i.id));
    for (const h of getDb().homework) if (ids.has(h.id)) expect(h.divisionId).toBe(divisionId('2-A'));
    expect(l.items.some((i) => i.subjectName === 'English' || i.subjectName === 'Mathematics')).toBe(true);
    const days = l.items.map((i) => i.day);
    expect([...days].sort().reverse()).toEqual(days);
    expect(l.items.every((i) => !i.online)).toBe(true);
    expect(l.readOnlyReason).toBeNull();
  });

  it('keeps the homework of other divisions and other families away (404 for another child)', async () => {
    const tok = await nirav();
    const res = await call('GET', '/parent/diary/homework', tok, undefined, { studentId: sejalKidId() });
    expect(status(res)).toBe(404);
    const other = await parentList(await sejal(), sejalKidId());
    expect(other.divisionLabel).toBe('8-A');
    expect(other.items.every((i) => i.title !== 'Tables of 2 and 3')).toBe(true);
  });

  it('shows the due state and filters by type', async () => {
    const tok = await nirav();
    const all = await parentList(tok, aaravId());
    expect(new Set(all.items.map((i) => i.dueState))).toContain('upcoming');
    const cw = await parentList(tok, aaravId(), { type: 'classwork' });
    expect(cw.items.every((i) => i.type === 'classwork')).toBe(true);
  });

  it('has Missed in class on the classwork of a period Aarav was absent, and on nobody who was present', async () => {
    const tok = await nirav();
    const cw = (await parentList(tok, aaravId(), { type: 'classwork' })).items;
    expect(cw.some((i) => i.missedInClass)).toBe(true);
    expect((await parentList(tok, aaravId(), { type: 'homework' })).items.every((i) => !i.missedInClass)).toBe(true);
    const db = getDb();
    const hw = db.homework.find((h) => h.type === 'classwork' && h.divisionId === divisionId('2-A') && h.slot)!;
    const reg = db.attendancePeriodRegisters.find((r) => r.divisionId === hw.divisionId && r.date === hw.taughtOn && r.slot === hw.slot)!;
    // a correction in the register follows at once: Aarav marked on a half day or late is not missed, on leave is
    const mine = reg.entries.find((e) => e.studentId === aaravId())!;
    const was = mine.status;
    mine.status = 'H';
    expect((await parentList(tok, aaravId(), { type: 'classwork' })).items.find((i) => i.id === hw.id)?.missedInClass).toBe(false);
    mine.status = 'L';
    expect((await parentList(tok, aaravId(), { type: 'classwork' })).items.find((i) => i.id === hw.id)?.missedInClass).toBe(false);
    mine.status = 'LV';
    expect((await parentList(tok, aaravId(), { type: 'classwork' })).items.find((i) => i.id === hw.id)?.missedInClass).toBe(true);
    mine.status = was;
    // nobody who is present, late or on a half day is marked
    const presentKid = db.enrolments.find((e) => e.divisionId === hw.divisionId && e.studentId !== aaravId() && !reg.entries.some((x) => x.studentId === e.studentId && missedInClass(x.status)))!;
    expect(missedFor(db, hw, presentKid.studentId)).toBe(false);
  });

  it('keeps homework from a child who joined the division after it was due', async () => {
    const db = getDb();
    const hw = byTitle('Tables of 2 and 3');
    const kid = db.students.find((s) => s.id === aaravId())!;
    kid.joinedOn = addDaysIso(hw.dueDate!, 3);
    const en = db.enrolments.find((e) => e.studentId === kid.id)!;
    en.from = addDaysIso(hw.dueDate!, 3);
    en.divisions = en.divisions.map((d) => ({ ...d, from: addDaysIso(hw.dueDate!, 3) }));
    clock('10:00');
    const titles = (await parentList(await nirav(), aaravId())).items.map((i) => i.title);
    expect(titles).not.toContain('Tables of 2 and 3');
  });
});

describe('online submission and review', () => {
  const sejalItem = async (tok: string, title: string) => (await parentList(tok, sejalKidId())).items.find((i) => i.title === title)!;
  const submit = (tok: string, hw: HomeworkRecord, files: unknown[], req = rid()) => call('POST', `/parent/diary/homework/${hw.id}/submission`, tok, { studentId: sejalKidId(), files, clientRequestId: req });

  it('shows the second parent homework to send, one to send again and a reviewed state', async () => {
    const tok = await sejal();
    const algebra = await sejalItem(tok, 'Algebra exercise 4.2');
    expect(algebra).toMatchObject({ online: true, canSubmit: true, submission: null });
    const letter = await sejalItem(tok, 'Letter to the editor');
    expect(letter.submission?.status).toBe('redo');
    expect(letter.canSubmit).toBe(true);
  });

  it('refuses the file problems with the field name', async () => {
    const tok = await sejal();
    const hw = byTitle('Algebra exercise 4.2');
    const none = await submit(tok, hw, []);
    expect(code(none)).toBe('VALIDATION_ERROR');
    expect(fields(none).files).toBe('Add a photo or a PDF');
    expect(code(await submit(tok, hw, photo(6)))).toBe('ATTACHMENT_LIMIT');
    expect(code(await submit(tok, hw, [...photo(1), { name: 'a.pdf', size: 1000, kind: 'pdf' }]))).toBe('FILE_INVALID');
    expect(code(await submit(tok, hw, [{ name: 'big.jpg', size: 11 * 1024 * 1024, kind: 'photo' }]))).toBe('FILE_INVALID');
    expect(code(await submit(tok, hw, [{ name: 'doc.docx', size: 1000, kind: 'photo' }]))).toBe('FILE_INVALID');
  });

  it('takes a photo set once, whatever the retries', async () => {
    const tok = await sejal();
    const hw = byTitle('Algebra exercise 4.2');
    const req = rid();
    const a = ok<SubmitHomeworkResultDto>(await submit(tok, hw, photo(2), req));
    const b = ok<SubmitHomeworkResultDto>(await submit(tok, hw, photo(2), req));
    expect(a).toMatchObject({ status: 'submitted', late: false, message: 'Photo uploaded. The teacher will review it.' });
    expect(b.status).toBe('submitted');
    expect(hw.submissions.filter((s) => s.studentId === sejalKidId())).toHaveLength(1);
    expect(hw.submissions.find((s) => s.studentId === sejalKidId())?.history).toHaveLength(0);
  });

  it('marks a submission after the due date late', async () => {
    const hw = byTitle('Algebra exercise 4.2');
    clock('10:00', 3);
    expect(ok<SubmitHomeworkResultDto>(await submit(await sejal(), hw, photo())).late).toBe(true);
  });

  it('refuses a submission to homework that is done in the notebook, to withdrawn homework and in a closed year', async () => {
    const tok = await sejal();
    const notebook = byTitle('Draw and label the plant cell');
    expect(code(await submit(tok, notebook, photo()))).toBe('SUBMISSION_NOT_ALLOWED');
    const hw = byTitle('Algebra exercise 4.2');
    hw.status = 'withdrawn';
    expect(code(await submit(tok, hw, photo()))).toBe('HOMEWORK_WITHDRAWN');
    hw.status = 'posted';
    getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!.status = 'closed';
    const res = await submit(tok, hw, photo());
    expect(status(res)).toBe(409);
    expect(code(res)).toBe('YEAR_CLOSED');
    // the closed year is still read, and nothing in it can be sent
    const list = await parentList(tok, sejalKidId());
    expect(list.readOnlyReason).toBe('This year is closed.');
    expect(list.items.length).toBeGreaterThan(0);
    expect(list.items.every((i) => !i.canSubmit)).toBe(true);
  });

  it('keeps a child of another family from submitting for this child, and another mobile from reaching the homework', async () => {
    const res = await call('POST', `/parent/diary/homework/${byTitle('Algebra exercise 4.2').id}/submission`, await nirav(), { studentId: sejalKidId(), files: photo(), clientRequestId: rid() });
    expect(status(res)).toBe(404);
    const own = await call('POST', `/parent/diary/homework/${byTitle('Algebra exercise 4.2').id}/submission`, await nirav(), { studentId: aaravId(), files: photo(), clientRequestId: rid() });
    expect(status(own)).toBe(404);
  });

  it('runs submit, redo, send again and review, keeping the earlier upload', async () => {
    const parent = await sejal();
    const teacher = await teacherOf('BOP-0012');
    const hw = byTitle('Algebra exercise 4.2');
    ok(await submit(parent, hw, photo(1)));
    const sub0 = ok<SubmissionDto>(await call('GET', `${HW}/${hw.id}/submissions/${sejalKidId()}`, teacher));
    expect(sub0).toMatchObject({ status: 'submitted', late: false, uploadedByName: 'Sejal Parmar' });
    expect(sub0.can.review).toBe(true);

    const noRemark = await call('POST', `${HW}/${hw.id}/review`, teacher, { studentId: sejalKidId(), decision: 'redo' });
    expect(code(noRemark)).toBe('VALIDATION_ERROR');
    expect(fields(noRemark).remark).toBe('Write what to do again');
    const longRemark = await call('POST', `${HW}/${hw.id}/review`, teacher, { studentId: sejalKidId(), decision: 'reviewed', remark: 'x'.repeat(201) });
    expect(fields(longRemark).remark).toBeTruthy();
    expect(ok<ReviewResultDto>(await call('POST', `${HW}/${hw.id}/review`, teacher, { studentId: sejalKidId(), decision: 'redo', remark: 'Show the steps' }))).toEqual({ message: 'Asked to redo', status: 'redo' });
    expect(code(await call('POST', `${HW}/${hw.id}/review`, teacher, { studentId: sejalKidId(), decision: 'reviewed' }))).toBe('AWAITING_REDO');
    expect((await parentList(parent, sejalKidId())).items.find((i) => i.id === hw.id)?.submission).toMatchObject({ status: 'redo', remark: 'Show the steps' });

    ok(await submit(parent, hw, photo(2)));
    const again = ok<SubmissionDto>(await call('GET', `${HW}/${hw.id}/submissions/${sejalKidId()}`, teacher));
    expect(again).toMatchObject({ status: 'submitted', remark: null });
    expect(again.files).toHaveLength(2);
    expect(again.history).toHaveLength(1);

    expect(ok<ReviewResultDto>(await call('POST', `${HW}/${hw.id}/review`, teacher, { studentId: sejalKidId(), decision: 'reviewed', remark: 'Good' })).status).toBe('reviewed');
    expect(code(await call('POST', `${HW}/${hw.id}/review`, teacher, { studentId: sejalKidId(), decision: 'reviewed' }))).toBe('ALREADY_REVIEWED');
    const closed = await submit(parent, hw, photo());
    expect(code(closed)).toBe('ALREADY_REVIEWED');
    expect((await sejalItem(parent, 'Algebra exercise 4.2')).canSubmit).toBe(false);
  });

  it('keeps the review to the author and the teachers of the pair, and to existing submissions', async () => {
    const hw = byTitle('Letter to the editor');
    const isha1 = await isha();
    const anyone = hw.submissions.find((s) => s.status === 'submitted')!;
    expect(code(await call('POST', `${HW}/${hw.id}/review`, await teacherOf(classTeacherOf('8-A')), { studentId: anyone.studentId, decision: 'reviewed' }))).toBe('NOT_ALLOWED');
    expect(status(await call('POST', `${HW}/${hw.id}/review`, await teacherOf('BOP-0017'), { studentId: anyone.studentId, decision: 'reviewed' }))).toBe(404);
    expect(code(await call('POST', `${HW}/${hw.id}/review`, await kiran(), { studentId: anyone.studentId, decision: 'reviewed' }))).toBe('NOT_ALLOWED');
    const none = getDb().students.find((s) => s.id !== anyone.studentId && !hw.submissions.some((x) => x.studentId === s.id))!;
    expect(code(await call('POST', `${HW}/${hw.id}/review`, isha1, { studentId: none.id, decision: 'reviewed' }))).toBe('NO_SUBMISSION');
    expect(code(await call('POST', `${HW}/${hw.id}/review`, isha1, { studentId: anyone.studentId, decision: 'maybe' }))).toBe('VALIDATION_ERROR');
  });

  it('marks all waiting submissions reviewed with one remark, and then has nothing to review', async () => {
    const hw = byTitle('Unit 4 comprehension');
    const waiting = hw.submissions.filter((s) => s.status === 'submitted').length;
    expect(waiting).toBeGreaterThan(0);
    const tok = await isha();
    expect((await detail(tok, hw.id)).reviewAllCount).toBe(waiting);
    const reviewedBefore = hw.submissions.filter((s) => s.status === 'reviewed').length;
    expect(ok<ReviewAllResultDto>(await call('POST', `${HW}/${hw.id}/review-all`, tok, {}))).toEqual({ message: 'All submissions marked reviewed', reviewed: waiting });
    expect(hw.submissions.filter((s) => s.status === 'reviewed').length).toBe(reviewedBefore + waiting);
    expect(hw.submissions.filter((s) => s.status === 'submitted')).toHaveLength(0);
    expect(code(await call('POST', `${HW}/${hw.id}/review-all`, tok, {}))).toBe('NOTHING_TO_REVIEW');
    expect(code(await call('POST', `${HW}/${hw.id}/review-all`, tok, { remark: 'x'.repeat(201) }))).toBe('VALIDATION_ERROR');
  });

  it('names the previous and next child with a submission, and exports the list as CSV', async () => {
    const hw = byTitle('Letter to the editor');
    const tok = await isha();
    const rows = (await detail(tok, hw.id)).studentRows.filter((r) => r.submission);
    const mid = rows[1]!;
    const s = ok<SubmissionDto>(await call('GET', `${HW}/${hw.id}/submissions/${mid.studentId}`, tok));
    expect(s.prevStudentId).toBe(rows[0]!.studentId);
    expect(s.nextStudentId).toBe(rows[2]!.studentId);
    const csv = ok<DiaryExportDto>(await call('POST', `${HW}/${hw.id}/submissions/export`, tok));
    expect(csv.fileName).toBe(`submissions-${hw.id}.csv`);
    expect(csv.csv.split('\r\n')[0]).toBe('Roll,Student,Status,Late,Reviewed on,Remark');
    expect(csv.csv.split('\r\n')).toHaveLength(21);
    expect(code(await call('POST', `${HW}/${byTitle('Draw and label the plant cell').id}/submissions/export`, await teacherOf('BOP-0008')))).toBe('ONLINE_NOT_ALLOWED');
  });
});

describe('edit', () => {
  it('lets the author change the text, the due date and the files, and keeps the earlier version', async () => {
    const tok = await isha();
    const r = await postOk(tok);
    const id = r.items[0]!.id;
    const res = ok<{ id: string; message: string; dueDateChanged: boolean }>(await call('PUT', `${HW}/${id}`, tok, { title: 'Read chapter 7', instructions: 'Read it once.', dueDate: future(5), onlineSubmission: false, attachments: [] }));
    expect(res).toMatchObject({ id, dueDateChanged: true });
    const d = await detail(tok, id);
    expect(d).toMatchObject({ title: 'Read chapter 7', dueDate: future(5), edited: true });
    expect(d.history).toHaveLength(1);
    expect(d.history[0]).toMatchObject({ kind: 'edit', by: 'Isha Menon' });
    expect(d.history[0]!.before.title).toBe('Read chapter 6');
    const same = ok<{ dueDateChanged: boolean }>(await call('PUT', `${HW}/${id}`, tok, { title: 'Read chapter 7!', dueDate: future(5), onlineSubmission: false, attachments: [] }));
    expect(same.dueDateChanged).toBe(false);
  });

  it('names the fields of a bad edit and refuses a date in the past', async () => {
    const tok = await isha();
    const id = (await postOk(tok)).items[0]!.id;
    const res = await call('PUT', `${HW}/${id}`, tok, { title: '', dueDate: future(2), onlineSubmission: false, attachments: [] });
    expect(fields(res).title).toBe('Give the homework a title');
    const past = await call('PUT', `${HW}/${id}`, tok, { title: 'ok', dueDate: addDaysIso(day, -1), onlineSubmission: false, attachments: [] });
    expect(code(past)).toBe('DUE_PAST');
  });

  it('refuses everyone but the author, and withdrawn homework', async () => {
    const tok = await isha();
    const id = (await postOk(tok)).items[0]!.id;
    const edit = { title: 'Changed', dueDate: future(3), onlineSubmission: false, attachments: [] };
    expect(code(await call('PUT', `${HW}/${id}`, await kiran(), edit))).toBe('NOT_ALLOWED');
    expect(code(await call('PUT', `${HW}/${id}`, await teacherOf(classTeacherOf('8-A')), edit))).toBe('NOT_ALLOWED');
    expect(status(await call('PUT', `${HW}/${id}`, await teacherOf('BOP-0017'), edit))).toBe(404);
    rec(id).status = 'withdrawn';
    const res = await call('PUT', `${HW}/${id}`, tok, edit);
    expect(status(res)).toBe(409);
    expect(code(res)).toBe('NOT_EDITABLE');
  });

  it('changes the online tick only until a child has submitted', async () => {
    const tok = await isha();
    const id = (await postOk(tok)).items[0]!.id;
    const on = { title: 'Read chapter 6', dueDate: future(3), onlineSubmission: true, attachments: [] };
    expect(status(await call('PUT', `${HW}/${id}`, tok, on))).toBe(200);
    expect((await detail(tok, id)).can.changeOnline).toBe(true);
    const letter = byTitle('Letter to the editor');
    const res = await call('PUT', `${HW}/${letter.id}`, tok, { title: letter.title, dueDate: letter.dueDate, onlineSubmission: false, attachments: [] });
    expect(status(res)).toBe(409);
    expect(code(res)).toBe('SUBMISSIONS_EXIST');
    expect(fields(res).onlineSubmission).toBeTruthy();
  });

  it('keeps the edit to the open year', async () => {
    const tok = await isha();
    const id = (await postOk(tok)).items[0]!.id;
    getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!.status = 'closed';
    expect(code(await call('PUT', `${HW}/${id}`, tok, { title: 'x', dueDate: future(3), onlineSubmission: false, attachments: [] }))).toBe('YEAR_CLOSED');
  });
});

describe('withdraw', () => {
  it('needs a reason of 5 to 300 characters', async () => {
    const tok = await isha();
    const id = (await postOk(tok)).items[0]!.id;
    const res = await call('POST', `${HW}/${id}/withdraw`, tok, { reason: 'no' });
    expect(code(res)).toBe('VALIDATION_ERROR');
    expect(fields(res).reason).toBeTruthy();
    expect(fields(await call('POST', `${HW}/${id}/withdraw`, tok, { reason: 'x'.repeat(301) })).reason).toBeTruthy();
  });

  it('hides it from the parents at once, tells only the families that had opened it, and keeps a record', async () => {
    const tok = await isha();
    const hw = rec((await postOk(tok)).items[0]!.id);
    const kid = getDb().students.find((s) => s.id === sejalKidId())!;
    const g = getDb().guardians.find((x) => x.familyId === kid.familyId)!;
    hw.seen.push([kid.id, g.id, Date.now()]);
    const res = ok<WithdrawResultDto>(await call('POST', `${HW}/${hw.id}/withdraw`, tok, { reason: 'Wrong chapter was given' }));
    expect(res.message).toBe('The homework was withdrawn.');
    expect(res.notified).toBe(guardiansOfFamilies(getDb(), [kid.familyId]).length);
    expect(res.notified).toBeGreaterThan(0);
    expect(hw).toMatchObject({ status: 'withdrawn', withdrawnReason: 'Wrong chapter was given', withdrawnBy: 'Isha Menon' });
    expect((await parentList(await sejal(), kid.id)).items.map((i) => i.id)).not.toContain(hw.id);
    const d = await detail(tok, hw.id);
    expect(d.can.withdraw).toBe(false);
    expect(d.history.at(-1)?.kind).toBe('withdraw');
    expect(d.readOnlyReason).toMatch(/withdrawn/);
    const again = await call('POST', `${HW}/${hw.id}/withdraw`, tok, { reason: 'Again please' });
    expect(status(again)).toBe(409);
    expect(code(again)).toBe('ALREADY_WITHDRAWN');
  });

  it('lets the Principal withdraw another teacher’s homework, and nobody else', async () => {
    const hw = byTitle('Letter to the editor');
    expect(code(await call('POST', `${HW}/${hw.id}/withdraw`, await anjali(), { reason: 'Not mine to do' }))).toBe('NOT_ALLOWED');
    expect(status(await call('POST', `${HW}/${hw.id}/withdraw`, await kiran(), { reason: 'Principal asked for it' }))).toBe(200);
    expect(hw.withdrawnBy).toBe('Kiran Desai');
  });

  it('does not reach a child who has no homework of that division', async () => {
    const hw = byTitle('Tables of 2 and 3');
    expect(status(await call('POST', `${HW}/${hw.id}/withdraw`, await isha(), { reason: 'Not my division' }))).toBe(404);
  });
});

describe('the overview and the Home cards', () => {
  it('shows the Principal five school days, the posted figures and the divisions with no homework', async () => {
    const o = ok<HomeworkOverviewDto>(await call('GET', `${D}/overview/homework`, await kiran()));
    expect(o.days).toHaveLength(5);
    expect(o.tiles.postedIn5Days).toBeGreaterThan(20);
    expect(o.tiles.seenAveragePercent).toBeGreaterThan(30);
    expect(o.tiles.noHomework.count).toBe(o.tiles.noHomework.divisions.length);
    expect(o.tiles.noHomework.divisions).toContain('5-B');
    expect(o.tiles.online?.expected).toBeGreaterThan(0);
    expect(o.byDivision.find((d) => d.label === '8-A')?.counts).toHaveLength(5);
    expect(o.byDivision.find((d) => d.label === 'Nursery-A')?.expected).toBe(false);
    expect(o.can).toEqual({ export: true, openRules: true });
    expect(o.latest.length).toBeGreaterThan(0);
    expect(o.latest.length).toBeLessThanOrEqual(o.pageSize);
  });

  it('limits a leader to the scope, and says so', async () => {
    const mid = ok<HomeworkOverviewDto>(await call('GET', `${D}/overview/homework`, await anjali()));
    expect(mid.scopeLine).toMatch(/Middle and Secondary/);
    expect(mid.byDivision.every((d) => d.classNumber >= 6 && d.classNumber <= 10)).toBe(true);
    expect(mid.latest.every((i) => Number(i.divisionLabel.split('-')[0]) >= 6)).toBe(true);
    const pri = ok<HomeworkOverviewDto>(await call('GET', `${D}/overview/homework`, await sunil()));
    expect(pri.byDivision.every((d) => d.classNumber >= 1 && d.classNumber <= 5)).toBe(true);
    expect(pri.tiles.postedIn5Days + mid.tiles.postedIn5Days).toBeLessThanOrEqual(ok<HomeworkOverviewDto>(await call('GET', `${D}/overview/homework`, await kiran())).tiles.postedIn5Days);
  });

  it('lets the Trustee read it, without a download', async () => {
    const t = await meena();
    const o = ok<HomeworkOverviewDto>(await call('GET', `${D}/overview/homework`, t));
    expect(o.can.export).toBe(false);
    expect(o.readOnlyReason).toBeTruthy();
    expect(code(await call('POST', `${D}/export/homework`, t, {}))).toBe('NOT_ALLOWED');
  });

  it('refuses a day in the future and takes a past day', async () => {
    const tok = await kiran();
    expect(code(await call('GET', `${D}/overview/homework`, tok, undefined, { date: future(1) }))).toBe('FUTURE_DATE');
    expect(status(await call('GET', `${D}/overview/homework`, tok, undefined, { date: addDaysIso(day, -7) }))).toBe(200);
  });

  it('downloads the register as CSV, logged', async () => {
    const tok = await kiran();
    const events = getDb().events.length;
    const csv = ok<DiaryExportDto>(await call('POST', `${D}/export/homework`, tok, {}));
    expect(csv.fileName).toBe(`homework-register-${day}.csv`);
    const lines = csv.csv.split('\r\n');
    expect(lines[0]).toBe('Posted on,Class,Subject,Type,Title,Teacher,Due date,Seen,Submitted,Reviewed,Status');
    expect(lines.length).toBeGreaterThan(20);
    expect(getDb().events.slice(events).map((e) => e.type)).toContain('homework_register_exported');
    expect(code(await call('POST', `${D}/export/homework`, await isha(), {}))).toBe('NOT_ALLOWED');
  });

  it('counts the submissions a teacher still has to review on Home, and the divisions with no homework for a leader', async () => {
    const t = ok<DiaryHomeDto>(await call('GET', `${D}/home`, await isha()));
    expect(t.homeworkToReview).toBeGreaterThan(0);
    expect(t.divisionsWithNoHomework).toBeNull();
    const k = ok<DiaryHomeDto>(await call('GET', `${D}/home`, await anjali()));
    expect(k.homeworkToReview).toBeNull();
    expect(k.divisionsWithNoHomework).toBeGreaterThan(0);
    expect(ok<DiaryHomeDto>(await call('GET', `${D}/home`, await kiran()))).toEqual({ homeworkToReview: null, divisionsWithNoHomework: null });
    const before = t.homeworkToReview!;
    ok(await call('POST', `${HW}/${byTitle('Unit 4 comprehension').id}/review-all`, await isha(), {}));
    expect(ok<DiaryHomeDto>(await call('GET', `${D}/home`, await isha())).homeworkToReview).toBeLessThan(before);
  });

  it('drops the no-homework card once the divisions have posted', async () => {
    const tok = await anjali();
    const before = ok<DiaryHomeDto>(await call('GET', `${D}/home`, tok)).divisionsWithNoHomework!;
    const db = getDb();
    const h = byTitle('Letter to the editor');
    db.homework.push({ ...h, id: 'hw_bop_26_90001', divisionId: divisionId('8-B'), title: 'Eight-B work', batchId: 'hwb_x', clientRequestId: '', seen: [], submissions: [], online: false, postedAt: Date.now() - HOUR });
    expect(ok<DiaryHomeDto>(await call('GET', `${D}/home`, tok)).divisionsWithNoHomework).toBe(before - 1);
  });
});

describe('the detail page', () => {
  it('has the instructions, the files, the history and what the caller may do', async () => {
    const tok = await isha();
    const hw = byTitle('Letter to the editor');
    const d = await detail(tok, hw.id);
    expect(d).toMatchObject({ title: 'Letter to the editor', divisionLabel: '8-A', subjectName: 'English', mine: true, online: true });
    expect(d.instructions).toMatch(/letter to the editor/i);
    expect(d.attachments).toHaveLength(1);
    expect(d.studentRows).toHaveLength(20);
    expect(d.studentRows.map((r) => r.roll)).toEqual([...d.studentRows.map((r) => r.roll)].sort((a, b) => (a ?? 0) - (b ?? 0)));
    expect(d.can).toMatchObject({ edit: true, withdraw: true, review: true });
    const reader = await detail(await kiran(), hw.id);
    expect(reader.can).toMatchObject({ edit: false, review: false, reviewAll: false });
  });

  it('says why a closed year cannot change', async () => {
    const hw = byTitle('Letter to the editor');
    getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!.status = 'closed';
    const d = await detail(await isha(), hw.id);
    expect(d.readOnlyReason).toMatch(/closed/i);
    expect(d.can).toMatchObject({ edit: false, withdraw: false, review: false });
  });
});
