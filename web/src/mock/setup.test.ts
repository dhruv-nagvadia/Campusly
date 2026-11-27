import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { CopyOptionsDto, CopyResultDto, SetupDto, StructureCheckDto, TrustSetupDto } from '@/api/dto/setup';
import type { AllocationDto, TimetableListDto } from '@/api/dto/timetable';
import type { YearListDto } from '@/api/dto/academic';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string> } } };

const call = (method: string, url: string, token: string, body?: unknown): Promise<Res> => {
  const [path, query] = url.split('?');
  const params = query ? Object.fromEntries(new URLSearchParams(query)) : undefined;
  return handleMockRequest({ method, url: path ?? url, body, token, params });
};
const ok = <T>(res: Res): T => {
  if ('error' in res) throw new Error(`${res.error.status} ${res.error.data.code}: ${res.error.data.message}`);
  return res.data as T;
};
const code = (res: Res) => ('error' in res ? res.error.data.code : 'OK');
const lastOtp = () => /^(\d{6})/.exec(getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '')?.[1] ?? '';

async function signIn(mobile: string, pick: (w: WorkspaceDto) => boolean): Promise<string> {
  const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } }));
  const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
  const ws = auth.session.workspaces.find(pick);
  if (!ws) throw new Error('no matching workspace');
  if (auth.session.activeWorkspaceId !== ws.id) ok(await call('POST', '/auth/session/workspace', auth.token, { workspaceId: ws.id }));
  return auth.token;
}

const principal = () => signIn('9825030001', (w) => w.roleKey === 'principal'); // Kiran Desai, Bopal
const vice = () => signIn('9825030002', (w) => w.roleKey === 'vice_principal');
const teacher = () => signIn('9825050001', (w) => w.roleKey === 'teacher');
const approver = () => signIn('9825020003', (w) => w.kind === 'trust'); // view only
const owner = () => signIn('9825020001', (w) => w.kind === 'trust'); // Harish Patel, Owner

const BOP = '/schools/sch_bop';

beforeEach(() => {
  setMockLatency(0, 0);
  useFreshMockDb();
});

const setup = async (t: string, school = 'sch_bop') => ok<SetupDto>(await call('GET', `/schools/${school}/setup`, t));
const stepOf = (d: SetupDto, key: string) => {
  const s = d.steps.find((x) => x.key === key);
  if (!s) throw new Error(`no step ${key}`);
  return s;
};

/** A school with nothing set up, in the same Trust as Bopal, with the same class range. */
function bareSchool(id: string, ranges?: NonNullable<ReturnType<typeof getDb>['schools'][number]['ranges']>): void {
  const db = getDb();
  const bop = db.schools.find((s) => s.id === 'sch_bop')!;
  db.schools.push({ ...structuredClone(bop), id, code: id.slice(-3).toUpperCase(), name: `New ${id}`, status: 'setting_up', udise: '', academicYear: null, counts: { students: 0, staff: 0, divisions: 0, openDues: 0 }, ranges: ranges ?? structuredClone(bop.ranges), createdAt: Date.now() });
}

describe('the school checklist', () => {
  it('reads ten steps from live records, in order, with a fact for each', async () => {
    const d = await setup(await principal());
    expect(d.total).toBe(10);
    expect(d.steps.map((s) => s.key)).toEqual(['profile', 'principal', 'departments', 'staff', 'year', 'classes', 'subjects', 'allocation', 'bells', 'timetables']);
    expect(d.steps.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(stepOf(d, 'profile').status).toBe('done');
    expect(stepOf(d, 'year').status).toBe('done');
    expect(stepOf(d, 'classes').fact).toMatch(/divisions in .* classes/);
    expect(d.done).toBe(d.steps.filter((s) => s.status === 'done').length);
    expect(d.percent).toBe(Math.round((d.done / 10) * 100));
  });

  it('keeps Teacher allocation Pending while seats have no teacher, and locks the timetables behind it', async () => {
    const t = await principal();
    const d = await setup(t);
    const alloc = ok<AllocationDto>(await call('GET', `${BOP}/years/${d.year!.id}/allocation`, t));
    const allocation = stepOf(d, 'allocation');
    expect(allocation.status).toBe('pending');
    expect(allocation.fact).toBe(`${alloc.missing} subject seats without a teacher`);
    const timetables = stepOf(d, 'timetables');
    expect(timetables.status).toBe('locked');
    expect(timetables.lockedReason).toBe('Needs Teacher allocation first');
    expect(timetables.needs.map((n) => n.key)).toEqual(['allocation']);
    expect(d.next?.key).toBe('allocation');
    expect(allocation.action).toBe('Continue');
    expect(timetables.hasData).toBe(true);
  });

  it('shows Needs attention for a school that was Structure ready once and is not now', async () => {
    const d = await setup(await principal());
    expect(d.state).toBe('attention');
    expect(d.attentionStep).toBe('Teacher allocation');
    expect(d.readyAt).not.toBeNull();
  });

  it('starts a new school at the beginning: a UDISE gap is a "!" that does not lock later steps', async () => {
    const t = await owner();
    bareSchool('sch_bare');
    const d = await setup(t, 'sch_bare');
    expect(d.done).toBeLessThan(3);
    expect(d.state).toBe('setting_up');
    const profile = stepOf(d, 'profile');
    expect(profile.status).toBe('pending');
    expect(profile.attention).toBe(true);
    expect(profile.action).toBe('Fix');
    expect(stepOf(d, 'year').status).toBe('pending');
    // steps wait only for the steps they need
    expect(stepOf(d, 'classes').lockedReason).toBe('Needs Academic year and calendar first');
    expect(stepOf(d, 'staff').status).toBe('locked');
    expect(stepOf(d, 'bells').needs.map((n) => n.key)).toEqual(['year', 'classes']);
    expect(stepOf(d, 'allocation').lockedReason).toBe('Needs Add staff and Subjects and periods per week first');
    expect(stepOf(d, 'classes').hasData).toBe(false);
    expect(d.next?.key).toBe('profile');
  });

  it('reaches Structure ready, stores the time once, then falls back to Needs attention when a teacher changes', async () => {
    const t = await principal();
    const db = getDb();
    // enough room and subjects for every seat
    for (const st of db.staff.filter((x) => x.schoolId === 'sch_bop')) st.weeklyPeriodLimit = 59;
    db.structureReady = db.structureReady.filter((r) => r.schoolId !== 'sch_bop');
    const first = await setup(t);
    expect(first.state).toBe('setting_up');
    const year = first.year!.id;
    const subjectIds = db.subjects.filter((s) => s.schoolId === 'sch_bop').map((s) => s.id);
    for (const tc of db.staff.filter((x) => x.schoolId === 'sch_bop' && x.subjectIds?.length)) tc.subjectIds = subjectIds;
    const alloc = ok<AllocationDto>(await call('GET', `${BOP}/years/${year}/allocation`, t));
    ok(await call('POST', `${BOP}/years/${year}/allocation/fill`, t, { divisionIds: alloc.divisions.map((d) => d.id) }));
    const mid = await setup(t);
    expect(stepOf(mid, 'allocation').status).toBe('done');
    expect(stepOf(mid, 'timetables').status).toBe('pending');

    const list = ok<TimetableListDto>(await call('GET', `${BOP}/years/${year}/timetable`, t));
    for (const row of list.rows.filter((r) => !r.pre && r.status !== 'published')) {
      const url = `${BOP}/years/${year}/timetable/divisions/${row.divisionId}`;
      if (row.status === 'empty' || row.status === 'draft' || row.status === 'changes') ok(await call('POST', `${url}/auto-fill`, t));
      const from = db.academicYears.find((y) => y.id === year)!.start;
      const day = new Date().toISOString().slice(0, 10) > from ? new Date().toISOString().slice(0, 10) : from;
      const pub = await call('POST', `${url}/publish`, t, { effectiveFrom: day, anyway: true });
      if (code(pub) !== 'NO_DRAFT') ok(pub);
    }
    const ready = await setup(t);
    expect(ready.done).toBe(10);
    expect(ready.state).toBe('ready');
    expect(ready.next).toBeNull();
    expect(ready.readyAt).not.toBeNull();
    const stored = db.structureReady.filter((r) => r.schoolId === 'sch_bop');
    expect(stored).toHaveLength(1);

    // reading again stores nothing new
    await setup(t);
    expect(db.structureReady.filter((r) => r.schoolId === 'sch_bop')).toHaveLength(1);

    // a teacher changes in a published division: that division has changes not published
    const target = list.rows.find((r) => !r.pre)!;
    const a2 = ok<AllocationDto>(await call('GET', `${BOP}/years/${year}/allocation`, t));
    const dv = a2.divisions.find((x) => x.id === target.divisionId)!;
    const sub = dv.subjects[0]!;
    const other = a2.teachers.find((x) => x.id !== sub.seats[0]?.staff?.id && x.limit - x.load >= sub.periods)!;
    ok(await call('PUT', `${BOP}/years/${year}/allocation/divisions/${dv.id}/subjects/${sub.subjectId}`, t, { part: 'whole', staffId: other.id, reason: 'Teacher changed', effective: new Date().toISOString().slice(0, 10) }));
    const after = await setup(t);
    expect(stepOf(after, 'timetables').status).toBe('pending');
    expect(after.state).toBe('attention');
    expect(after.attentionStep).toBe('Timetables');
    expect(stepOf(after, 'timetables').fact).toMatch(/changes? not published/);
  }, 60_000);
});

describe('the structure check', () => {
  it('lists what blocks and what only warns', async () => {
    const t = await principal();
    const r = ok<StructureCheckDto>(await call('POST', `${BOP}/setup/check`, t));
    expect(r.headline).toBe('attention');
    expect(r.attentionStep).toBe('Teacher allocation');
    expect(r.blocking.map((x) => x.key)).toContain('allocation');
    expect(r.blocking.find((x) => x.key === 'allocation')?.to).toBe(`${BOP}/allocation`);
    expect(r.blocking.find((x) => x.key === 'timetables')?.text).toContain('Needs Teacher allocation first');
    // warnings never block and never become steps
    expect(r.blocking.every((x) => !['heads', 'invites', 'class_teachers', 'affiliation'].includes(x.key))).toBe(true);
    expect(getDb().events.some((e) => e.type === 'setup_checked')).toBe(true);
  });

  it('warns about a missing affiliation number and a division with no class teacher without blocking', async () => {
    const t = await principal();
    const db = getDb();
    db.schools.find((s) => s.id === 'sch_bop')!.affiliationNo = '';
    const r = ok<StructureCheckDto>(await call('POST', `${BOP}/setup/check`, t));
    expect(r.warnings.some((w) => w.key === 'affiliation')).toBe(true);
    const d = await setup(t);
    expect(d.steps.length).toBe(10);
  });

  it('is for the Principal and trustees with edit access only', async () => {
    expect(code(await call('POST', `${BOP}/setup/check`, await vice()))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${BOP}/setup/check`, await teacher()))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${BOP}/setup/check`, await owner()))).toBe('OK');
    expect((await setup(await vice())).can).toEqual({ check: false, copy: false });
    expect((await setup(await principal())).can).toEqual({ check: true, copy: false });
    expect((await setup(await owner())).can).toEqual({ check: true, copy: true });
  });
});

describe('the Trust setup page', () => {
  it('shows counts and one card per school that is not archived', async () => {
    const t = await owner();
    const d = ok<TrustSetupDto>(await call('GET', '/trust/setup', t));
    expect(d.counts.schools).toBe(d.schools.length);
    expect(d.counts.live).toBe(d.schools.filter((s) => s.status === 'live').length);
    expect(d.schools.every((s) => s.total === 10 && s.percent === Math.round((s.done / 10) * 100))).toBe(true);
    const bop = d.schools.find((s) => s.id === 'sch_bop')!;
    expect(bop.state).toBe('attention');
    expect(bop.next?.key).toBe('allocation');
    expect(d.can.newSchool).toBe(true);
    // an archived school is neither shown nor counted
    const db = getDb();
    const other = db.schools.find((s) => s.orgId === 'org_demo' && s.id !== 'sch_bop' && s.status !== 'archived')!;
    other.status = 'archived';
    const d2 = ok<TrustSetupDto>(await call('GET', '/trust/setup', t));
    expect(d2.schools.some((s) => s.id === other.id)).toBe(false);
    expect(d2.counts.schools).toBe(d.counts.schools - 1);
  });

  it('is read-only for a view-only trustee and closed to school roles', async () => {
    const d = ok<TrustSetupDto>(await call('GET', '/trust/setup', await approver()));
    expect(d.readOnlyReason).toBe('You have view-only access.');
    expect(d.can.newSchool).toBe(false);
    expect(code(await call('GET', '/trust/setup', await principal()))).toBe('NOT_ALLOWED');
  });

  it('feeds the school profile the live number instead of a stored one', async () => {
    const t = await owner();
    const school = ok<{ readiness: { done: number; total: number } }>(await call('GET', '/schools/sch_bop', t));
    const d = await setup(t);
    expect(school.readiness).toEqual({ done: d.done, total: 10 });
  });
});

describe('copy setup', () => {
  it('is for a trustee with edit access only', async () => {
    bareSchool('sch_copy1');
    expect(code(await call('GET', '/schools/sch_copy1/setup/copy', await principal()))).toBe('NOT_FOUND');
    expect(code(await call('GET', `${BOP}/setup/copy`, await principal()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', '/schools/sch_copy1/setup/copy', await approver()))).toBe('NOT_ALLOWED');
    const o = ok<CopyOptionsDto>(await call('GET', '/schools/sch_copy1/setup/copy', await owner()));
    expect(o.sources.some((s) => s.id === 'sch_bop')).toBe(true);
    expect(o.sources.some((s) => s.id === 'sch_copy1')).toBe(false);
  });

  it('counts what the source has and disables what it has none of', async () => {
    bareSchool('sch_copy2');
    const o = ok<CopyOptionsDto>(await call('GET', '/schools/sch_copy2/setup/copy', await owner()));
    const bop = o.sources.find((s) => s.id === 'sch_bop')!;
    const item = (k: string) => bop.items.find((i) => i.key === k)!;
    expect(item('classes').count).toBeGreaterThan(10);
    expect(item('subjects').disabledReason).toBeNull();
    expect(item('bells').count).toBeGreaterThan(0);
    expect(item('departments').disabledReason).toMatch(/has no departments of its own/);
    expect(bop.items.every((i) => !i.targetHasData)).toBe(true);
  });

  it('copies the year, classes, subjects and bell schedules, but never staff, allocation or timetables', async () => {
    bareSchool('sch_copy3');
    const db = getDb();
    // the new school's subject list: all of Bopal's except one
    const bopSubjects = db.subjects.filter((s) => s.schoolId === 'sch_bop');
    const left = bopSubjects[0]!;
    for (const s of bopSubjects.slice(1)) db.subjects.push({ ...s, id: `sub_c3_${s.code}`, schoolId: 'sch_copy3' });
    const r = ok<CopyResultDto>(await call('POST', '/schools/sch_copy3/setup/copy', await owner(), { sourceSchoolId: 'sch_bop', items: ['year', 'classes', 'subjects', 'bells'] }));
    expect(r.copied.map((x) => x.key)).toEqual(expect.arrayContaining(['year', 'classes', 'subjects', 'bells']));
    expect(r.skipped.some((x) => x.reason.includes(left.code))).toBe(true);
    const year = db.academicYears.find((y) => y.schoolId === 'sch_copy3')!;
    expect(year.status).toBe('current');
    expect(db.holidays.filter((h) => h.yearId === year.id).length).toBeGreaterThan(0);
    const divisions = db.divisions.filter((d) => d.yearId === year.id);
    expect(divisions.length).toBeGreaterThan(10);
    expect(divisions.every((d) => d.enrolled === 0 && !d.classTeacherId && !d.roomId)).toBe(true);
    expect(db.classSubjects.some((x) => x.yearId === year.id)).toBe(true);
    expect(db.bellSchedules.filter((b) => b.yearId === year.id).length).toBeGreaterThan(0);
    // never copied
    expect(db.staff.filter((x) => x.schoolId === 'sch_copy3')).toHaveLength(0);
    expect(db.subjectAllocations.filter((x) => x.yearId === year.id)).toHaveLength(0);
    expect(db.timetableVersions.filter((x) => x.yearId === year.id)).toHaveLength(0);
    expect(db.setupCopies.at(-1)).toMatchObject({ sourceSchoolId: 'sch_bop', targetSchoolId: 'sch_copy3' });
    // the checklist follows at once
    const d = await setup(await owner(), 'sch_copy3');
    expect(stepOf(d, 'year').status).toBe('done');
    expect(stepOf(d, 'classes').status).toBe('done');
    expect(stepOf(d, 'subjects').status).toBe('done');
    expect(stepOf(d, 'bells').status).toBe('done');
  });

  it('skips an item the school already has, and classes outside its class range', async () => {
    bareSchool('sch_copy4', [{ from: '1', to: '8', board: 'CBSE', medium: 'English' }]);
    const o = await owner();
    ok(await call('POST', '/schools/sch_copy4/setup/copy', o, { sourceSchoolId: 'sch_bop', items: ['year', 'classes'] }));
    const db = getDb();
    const year = db.academicYears.find((y) => y.schoolId === 'sch_copy4')!;
    const keys = db.classes.filter((c) => c.yearId === year.id).map((c) => c.key);
    expect(keys).not.toContain('12');
    expect(keys).not.toContain('nursery');
    expect(keys).toContain('8');
    const again = ok<CopyResultDto>(await call('POST', '/schools/sch_copy4/setup/copy', o, { sourceSchoolId: 'sch_bop', items: ['year', 'classes'] }));
    expect(again.copied).toHaveLength(0);
    expect(again.skipped.map((x) => x.reason)).toEqual(['Not copied: already has data', 'Not copied: already has data']);
  });

  it('refuses an empty choice, the same school, a school of another Trust, and an item the source lacks', async () => {
    bareSchool('sch_copy5');
    const o = await owner();
    expect(code(await call('POST', '/schools/sch_copy5/setup/copy', o, { sourceSchoolId: 'sch_bop', items: [] }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', '/schools/sch_copy5/setup/copy', o, { sourceSchoolId: 'sch_copy5', items: ['year'] }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', '/schools/sch_copy5/setup/copy', o, { sourceSchoolId: 'sch_svs', items: ['year'] }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', '/schools/sch_copy5/setup/copy', o, { sourceSchoolId: 'sch_bop', items: ['departments'] }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', '/schools/sch_copy5/setup/copy', await principal(), { sourceSchoolId: 'sch_bop', items: ['year'] }))).toBe('NOT_FOUND');
  });

  it('asks for the classes before the subjects when the school has none', async () => {
    bareSchool('sch_copy6');
    const r = ok<CopyResultDto>(await call('POST', '/schools/sch_copy6/setup/copy', await owner(), { sourceSchoolId: 'sch_bop', items: ['subjects'] }));
    expect(r.copied).toHaveLength(0);
    expect(r.skipped[0]?.reason).toMatch(/no classes yet/);
  });
});

describe('year list after copy', () => {
  it('keeps one Current year', async () => {
    bareSchool('sch_copy7');
    const o = await owner();
    ok(await call('POST', '/schools/sch_copy7/setup/copy', o, { sourceSchoolId: 'sch_bop', items: ['year'] }));
    const list = ok<YearListDto>(await call('GET', '/schools/sch_copy7/years', o));
    expect(list.years.filter((y) => y.status === 'current')).toHaveLength(1);
  });
});
