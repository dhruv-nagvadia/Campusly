import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { YearListDto } from '@/api/dto/academic';
import type { AllocHistoryDto, AllocationDto, BellInput, BellListDto, DivisionTimetableDto, FillAllocationDto, PlaceDto, RulesDto, TimetableListDto, WeekViewDto } from '@/api/dto/timetable';
import { addDaysIso } from '@/domain/academic';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string>; details?: Record<string, unknown> } } };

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
const fields = (res: Res) => ('error' in res ? (res.error.data.fields ?? {}) : {});
const lastOtp = () => /^(\d{6})/.exec(getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '')?.[1] ?? '';

async function signIn(mobile: string, pick: (w: WorkspaceDto) => boolean): Promise<string> {
  const ch = ok<OtpChallengeDto>(await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } }));
  const auth = ok<AuthResult>(await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.challengeId, otp: lastOtp() } }));
  const ws = auth.session.workspaces.find(pick);
  if (!ws) throw new Error('no matching workspace');
  if (auth.session.activeWorkspaceId !== ws.id) ok(await call('POST', '/auth/session/workspace', auth.token, { workspaceId: ws.id }));
  return auth.token;
}

const principal = () => signIn('9825030001', (w) => w.roleKey === 'principal'); // Kiran Desai
const vice = () => signIn('9825030002', (w) => w.roleKey === 'vice_principal'); // Sunita Mehta, whole school
const coordinator = () => signIn('9825030006', (w) => w.roleKey === 'coordinator'); // Anjali Mehta, Middle and Secondary
const teacher = () => signIn('9825050001', (w) => w.roleKey === 'teacher'); // Isha Menon
const approver = () => signIn('9825020003', (w) => w.kind === 'trust'); // Anil Kumar, view only

const BOP = '/schools/sch_bop';

beforeEach(() => {
  setMockLatency(0, 0);
  useFreshMockDb();
});

async function currentYear(t: string): Promise<string> {
  const list = ok<YearListDto>(await call('GET', `${BOP}/years`, t));
  const y = list.years.find((x) => x.status === 'current');
  if (!y) throw new Error('no current year');
  return y.id;
}

const base = async (t: string) => `${BOP}/years/${await currentYear(t)}`;
const allocation = async (t: string) => ok<AllocationDto>(await call('GET', `${await base(t)}/allocation`, t));
const bells = async (t: string) => ok<BellListDto>(await call('GET', `${await base(t)}/bell-schedules`, t));
const timetables = async (t: string) => ok<TimetableListDto>(await call('GET', `${await base(t)}/timetable`, t));
const division = async (t: string, divisionId: string) => ok<DivisionTimetableDto>(await call('GET', `${await base(t)}/timetable/divisions/${divisionId}`, t));

const divOf = (a: AllocationDto, label: string) => {
  const d = a.divisions.find((x) => x.label === label);
  if (!d) throw new Error(`no division ${label}`);
  return d;
};
const subjectOf = (d: AllocationDto['divisions'][number], code: string) => {
  const s = d.subjects.find((x) => x.code === code);
  if (!s) throw new Error(`no subject ${code} in ${d.label}`);
  return s;
};

describe('teacher allocation: reading', () => {
  it('lists the divisions with their teachers, class teachers and the seats still empty', async () => {
    const t = await principal();
    const a = await allocation(t);
    expect(a.divisions.length).toBe(28);
    expect(a.required).toBeGreaterThan(200);
    expect(a.missing).toBeGreaterThan(0);
    expect(a.missing).toBeLessThan(a.required);
    const first = divOf(a, '1-A');
    expect(first.classTeacher.staff).not.toBeNull();
    expect(subjectOf(first, 'ENG').seats[0]?.staff).not.toBeNull();
    // pre-primary: a class teacher only
    const nursery = divOf(a, 'Nursery-A');
    expect(nursery.pre).toBe(true);
    expect(nursery.subjects).toEqual([]);
    expect(a.teachers.every((x) => x.load <= x.limit)).toBe(true);
    expect(a.can.change).toBe(true);
    expect(a.readOnlyReason).toBeNull();
  });

  it('shows a teacher, a Vice Principal of the whole school and the Trust their own view', async () => {
    const t = await teacher();
    const a = await allocation(t);
    expect(a.can.change).toBe(false);
    expect(a.readOnlyReason).toBeTruthy();
    expect(a.divisions.every((d) => !d.editable)).toBe(true);
    const v = await allocation(await vice());
    expect(v.can.change).toBe(true);
    const trust = await allocation(await approver());
    expect(trust.can.change).toBe(false);
  });

  it('gives a Coordinator only the classes of the scope', async () => {
    const a = await allocation(await coordinator());
    expect(divOf(a, '7-A').editable).toBe(true);
    expect(divOf(a, '3-A').editable).toBe(false);
    expect(divOf(a, '11-A').editable).toBe(false);
  });
});

describe('teacher allocation: changes', () => {
  it('refuses a change by a teacher or by a Coordinator outside the scope', async () => {
    const a = await allocation(await principal());
    const target = divOf(a, '3-A');
    const teacherId = a.teachers.find((x) => x.load < x.limit - 5)?.id ?? null;
    const url = `${await base(await principal())}/allocation/divisions/${target.id}/subjects/${subjectOf(target, 'ART').subjectId}`;
    expect(code(await call('PUT', url, await teacher(), { part: 'whole', staffId: teacherId }))).toBe('NOT_ALLOWED');
    expect(code(await call('PUT', url, await coordinator(), { part: 'whole', staffId: teacherId }))).toBe('NOT_ALLOWED');
    expect(code(await call('PUT', url, await approver(), { part: 'whole', staffId: teacherId }))).toBe('READ_ONLY');
  });

  it('replaces a teacher from a date with a reason, keeping the old one in the history', async () => {
    const t = await principal();
    const b = await base(t);
    const a = await allocation(t);
    const d = divOf(a, '7-A');
    const eng = subjectOf(d, 'ENG');
    const old = eng.seats[0]?.staff;
    expect(old).toBeTruthy();
    const other = a.teachers.find((x) => x.id !== old?.id && x.subjectIds.includes(eng.subjectId) && x.load + eng.periods <= x.limit);
    expect(other).toBeTruthy();
    const url = `${b}/allocation/divisions/${d.id}/subjects/${eng.subjectId}`;
    const noReason = await call('PUT', url, t, { part: 'whole', staffId: other!.id });
    expect(code(noReason)).toBe('VALIDATION_ERROR');
    expect(fields(noReason)['reason']).toBeTruthy();
    const done = ok<AllocationDto>(await call('PUT', url, t, { part: 'whole', staffId: other!.id, reason: 'Long medical leave' }));
    expect(subjectOf(divOf(done, '7-A'), 'ENG').seats[0]?.staff?.id).toBe(other!.id);
    const h = ok<AllocHistoryDto>(await call('GET', `${b}/allocation/history?divisionId=${d.id}`, t));
    const rows = h.rows.filter((r) => r.what === 'English');
    expect(rows.length).toBe(2);
    const ended = rows.find((r) => r.staff.id === old!.id);
    expect(ended?.to).toBe(addDaysIso(done.asOf, -1));
    expect(rows.find((r) => r.staff.id === other!.id)?.reason).toBe('Long medical leave');
  });

  it('lets only the Principal or a Trustee back-date a change', async () => {
    const p = await principal();
    const b = await base(p);
    const a = await allocation(p);
    const d = divOf(a, '7-A');
    const eng = subjectOf(d, 'ENG');
    const other = a.teachers.find((x) => x.id !== eng.seats[0]?.staff?.id && x.subjectIds.includes(eng.subjectId) && x.load + eng.periods <= x.limit)!;
    const url = `${b}/allocation/divisions/${d.id}/subjects/${eng.subjectId}`;
    const past = addDaysIso(a.asOf, -10);
    const body = { part: 'whole', staffId: other.id, effective: past, reason: 'Corrected a mistake' };
    expect(code(await call('PUT', url, await vice(), body))).toBe('BACKDATE_NOT_ALLOWED');
    expect(code(await call('PUT', url, p, body))).toBe('OK');
  });

  it('refuses a teacher over the weekly limit and one who has left', async () => {
    const t = await principal();
    const b = await base(t);
    const a = await allocation(t);
    const full = a.teachers.find((x) => x.load >= x.limit - 1)!;
    const target = a.divisions.find((d) => d.subjects.some((s) => s.seats.some((x) => !x.staff) && s.periods >= 2))!;
    const sub = target.subjects.find((s) => s.seats.some((x) => !x.staff) && s.periods >= 2)!;
    const url = `${b}/allocation/divisions/${target.id}/subjects/${sub.subjectId}`;
    const over = await call('PUT', url, t, { part: 'whole', staffId: full.id });
    expect(code(over)).toBe('TEACHER_LIMIT');
    getDb().staff.find((s) => s.id === full.id)!.status = 'left';
    expect(code(await call('PUT', url, t, { part: 'whole', staffId: full.id }))).toBe('TEACHER_UNAVAILABLE');
  });

  it('asks before one teacher becomes class teacher of two divisions, then allows it, and updates Classes', async () => {
    const t = await principal();
    const b = await base(t);
    const a = await allocation(t);
    const one = divOf(a, '6-A');
    const two = divOf(a, '6-B');
    const owner = one.classTeacher.staff!;
    const url = `${b}/allocation/divisions/${two.id}/class-teacher`;
    const clash = await call('PUT', url, t, { role: 'class', staffId: owner.id, reason: 'Swap' });
    expect(code(clash)).toBe('CONFIRM_CLASS_TEACHER');
    ok(await call('PUT', url, t, { role: 'class', staffId: owner.id, reason: 'Few teachers', confirm: true }));
    const both = await allocation(t);
    expect(divOf(both, '6-B').classTeacher.staff?.id).toBe(owner.id);
    expect(divOf(both, '6-A').classTeacher.staff?.id).toBe(owner.id);
    const free = a.teachers.find((x) => x.classTeacherOf.length === 0 && x.id !== owner.id)!;
    ok(await call('PUT', url, t, { role: 'class', staffId: free.id, reason: 'New class teacher' }));
    expect(getDb().divisions.find((x) => x.id === two.id)?.classTeacherId).toBe(free.id);
  });

  it('splits a subject into theory and practical, which must add up', async () => {
    const t = await principal();
    const b = await base(t);
    const a = await allocation(t);
    const d = divOf(a, '11-A');
    const phy = subjectOf(d, 'PHY');
    expect(phy.canSplit).toBe(true);
    const others = a.teachers.filter((x) => x.subjectIds.includes(phy.subjectId));
    expect(others.length).toBeGreaterThan(0);
    const url = `${b}/allocation/divisions/${d.id}/subjects/${phy.subjectId}/split`;
    const person = others[0]!.id;
    const bad = await call('PUT', url, t, { parts: [{ part: 'theory', periods: 4, staffId: person }, { part: 'practical', periods: 2, staffId: person }], reason: 'Lab teacher' });
    expect(code(bad)).toBe('SPLIT_TOTAL');
    const good = ok<AllocationDto>(await call('PUT', url, t, { parts: [{ part: 'theory', periods: phy.periods - 2, staffId: person }, { part: 'practical', periods: 2, staffId: person }], reason: 'Lab teacher' }));
    const seats = subjectOf(divOf(good, '11-A'), 'PHY').seats;
    expect(seats.map((s) => s.part)).toEqual(['theory', 'practical']);
    expect(subjectOf(divOf(good, '11-A'), 'PHY').split).toBe(true);
  });

  it('fills the empty seats with teachers who can teach the subject', async () => {
    const t = await principal();
    const b = await base(t);
    const a = await allocation(t);
    const ids = a.divisions.filter((d) => d.missing > 0).map((d) => d.id);
    const res = ok<FillAllocationDto>(await call('POST', `${b}/allocation/fill`, t, { divisionIds: ids }));
    expect(res.assigned + res.left).toBeGreaterThan(0);
    const after = await allocation(t);
    expect(after.missing).toBe(res.left);
    expect(after.teachers.every((x) => x.load <= x.limit)).toBe(true);
    expect(code(await call('POST', `${b}/allocation/fill`, t, { divisionIds: [] }))).toBe('VALIDATION_ERROR');
  });
});

describe('teachers needed and who can teach what', () => {
  it('works out the periods each subject needs and the teachers that makes', async () => {
    const t = await principal();
    const a = await allocation(t);
    const n = a.needs;
    expect(n.rows.length).toBeGreaterThan(3);
    for (const r of n.rows) expect(r.given + r.open).toBe(r.periods);
    expect(n.periods).toBe(n.rows.reduce((x, r) => x + r.periods, 0));
    expect(n.needed).toBe(Math.ceil(n.periods / n.usualLimit));
    expect(n.teachers).toBe(a.teachers.length);
    expect(n.capacity).toBe(a.teachers.reduce((x, tc) => x + tc.limit, 0));
    expect(n.more).toBe(Math.max(0, Math.ceil((n.periods - n.capacity) / n.usualLimit)));
    // the seeded year has empty seats, so some subject has periods left
    expect(n.open).toBeGreaterThan(0);
  });

  it('counts a teacher who teaches several subjects once: the room covered never passes the room left', async () => {
    const t = await principal();
    const b = await base(t);
    const before = await allocation(t);
    const all = before.needs.rows.map((r) => r.subjectId);
    // mark every teacher for every subject: the most overlap there can be
    for (const tc of before.teachers) ok(await call('PUT', `${BOP}/allocation/teachers/${tc.id}/subjects`, t, { subjectIds: all }));
    const after = ok<AllocationDto>(await call('GET', `${b}/allocation`, t));
    const room = after.teachers.reduce((x, tc) => x + Math.max(0, tc.limit - tc.load), 0);
    const covered = after.needs.rows.reduce((x, r) => x + r.covered, 0);
    expect(covered).toBeLessThanOrEqual(room);
    for (const r of after.needs.rows) {
      expect(r.marked).toBe(after.teachers.length);
      expect(r.covered + r.short).toBe(r.open);
      expect(r.hire).toBe(Math.ceil(r.short / after.needs.usualLimit));
    }
  });

  it('marks the teachers of a subject, adds and removes them, and keeps the staff profile in step', async () => {
    const t = await principal();
    const b = await base(t);
    const a = await allocation(t);
    const row = a.needs.rows.find((r) => r.short > 0 && r.couldTeach.length > 0) ?? a.needs.rows[0]!;
    const url = `${BOP}/allocation/subjects/${row.subjectId}/teachers`;
    const mark = a.teachers.filter((x) => x.subjectIds.includes(row.subjectId)).map((x) => x.id);
    const extra = a.teachers.find((x) => !x.subjectIds.includes(row.subjectId))!;
    ok(await call('PUT', url, t, { staffIds: [...mark, extra.id] }));
    const more = ok<AllocationDto>(await call('GET', `${b}/allocation`, t));
    expect(more.teachers.find((x) => x.id === extra.id)?.subjectIds).toContain(row.subjectId);
    expect(more.needs.rows.find((r) => r.subjectId === row.subjectId)?.marked).toBe(mark.length + 1);
    expect(getDb().staff.find((x) => x.id === extra.id)?.subjectIds).toContain(row.subjectId);
    ok(await call('PUT', url, t, { staffIds: mark }));
    const back = ok<AllocationDto>(await call('GET', `${b}/allocation`, t));
    expect(back.needs.rows.find((r) => r.subjectId === row.subjectId)?.marked).toBe(mark.length);
  });

  it('sets the subjects of one teacher, keeps them when emptied to none, and refuses a subject of another school', async () => {
    const t = await principal();
    const a = await allocation(t);
    const tc = a.teachers[0]!;
    const two = a.needs.rows.slice(0, 2).map((r) => r.subjectId);
    const url = `${BOP}/allocation/teachers/${tc.id}/subjects`;
    ok(await call('PUT', url, t, { subjectIds: two }));
    expect((await allocation(t)).teachers.find((x) => x.id === tc.id)?.subjectIds.sort()).toEqual([...two].sort());
    expect(code(await call('PUT', url, t, { subjectIds: ['sub_elsewhere'] }))).toBe('VALIDATION_ERROR');
    ok(await call('PUT', url, t, { subjectIds: [] }));
    expect((await allocation(t)).teachers.find((x) => x.id === tc.id)?.subjectIds).toEqual([]);
    expect(code(await call('PUT', `${BOP}/allocation/teachers/staff_none/subjects`, t, { subjectIds: [] }))).toBe('NOT_FOUND');
  });

  it('leaves marking to the Principal and the Trust', async () => {
    const p = await principal();
    const a = await allocation(p);
    const row = a.needs.rows[0]!;
    const url = `${BOP}/allocation/subjects/${row.subjectId}/teachers`;
    expect(a.can.mark).toBe(true);
    expect((await allocation(await vice())).can.mark).toBe(false);
    expect(code(await call('PUT', url, await vice(), { staffIds: [] }))).toBe('NOT_ALLOWED');
    expect(code(await call('PUT', url, await teacher(), { staffIds: [] }))).toBe('NOT_ALLOWED');
    expect(code(await call('PUT', url, await approver(), { staffIds: [] }))).toBe('READ_ONLY');
  });
});

describe('bell schedules', () => {
  it('lists the schedules of the year with a summer and a winter timetable for Classes 6 to 12', async () => {
    const list = await bells(await principal());
    expect(list.schedules.map((s) => s.name).sort()).toEqual(['Middle and Secondary · Summer', 'Middle and Secondary · Winter', 'Primary · Mon-Fri', 'Saturday']);
    expect(list.gaps).toEqual([]);
    expect(list.can.change).toBe(true);
    const winter = list.schedules.find((s) => s.name.endsWith('Winter'))!;
    expect(winter.seasonal).toBe(true);
    expect(winter.slots.filter((s) => s.label.startsWith('P')).length).toBe(winter.teachingCount);
  });

  it('refuses a schedule that overlaps another for the same classes, days and dates', async () => {
    const t = await principal();
    const b = await base(t);
    const list = await bells(t);
    const primary = list.schedules.find((s) => s.name === 'Primary · Mon-Fri')!;
    const body: BellInput = {
      name: 'Primary extra',
      appliesTo: 'primary',
      days: ['Mon'],
      validFrom: primary.validFrom,
      slots: [{ type: 'period', name: '', start: '09:00', end: '09:40' }],
    };
    expect(code(await call('POST', `${b}/bell-schedules`, t, body))).toBe('BELL_OVERLAP');
  });

  it('checks times and names before saving', async () => {
    const t = await principal();
    const b = await base(t);
    const list = await bells(t);
    const from = list.schedules[0]!.validFrom;
    const res = await call('POST', `${b}/bell-schedules`, t, {
      name: '',
      appliesTo: 'all',
      days: [],
      validFrom: from,
      slots: [
        { type: 'period', name: '', start: '09:00', end: '08:00' },
        { type: 'break', name: '', start: '07:00', end: '07:30' },
      ],
    });
    expect(code(res)).toBe('VALIDATION_ERROR');
    expect(fields(res)['name']).toBeTruthy();
    expect(fields(res)['days']).toBeTruthy();
    expect(fields(res)['slots.0.end']).toBeTruthy();
  });

  it('will not delete or shorten a schedule that a timetable uses', async () => {
    const t = await principal();
    const b = await base(t);
    const list = await bells(t);
    const primary = list.schedules.find((s) => s.name === 'Primary · Mon-Fri')!;
    expect(code(await call('DELETE', `${b}/bell-schedules/${primary.id}`, t))).toBe('BELL_IN_USE');
    const slots = primary.slots.filter((s) => s.label !== 'P6' && s.label !== 'P7').map((s) => ({ type: s.type, name: s.name, start: s.start, end: s.end }));
    const edit = await call('PATCH', `${b}/bell-schedules/${primary.id}`, t, { name: primary.name, appliesTo: primary.appliesTo, days: primary.days, validFrom: primary.validFrom, validUntil: primary.validUntil, slots });
    expect(code(edit)).toBe('BELL_SLOT_IN_USE');
  });

  it('creates the standard schedules only once and lets a Vice Principal of the whole school change them, not a Coordinator', async () => {
    const p = await principal();
    const b = await base(p);
    expect(code(await call('POST', `${b}/bell-schedules/standard`, p))).toBe('BELL_EXISTS');
    const list = await bells(await coordinator());
    expect(list.can.change).toBe(false);
    expect(code(await call('POST', `${b}/bell-schedules/standard`, await coordinator()))).toBe('NOT_ALLOWED');
    expect((await bells(await vice())).can.change).toBe(true);
  });

  it('starts a school with no schedules empty and offers the standard ones', async () => {
    const t = await principal();
    const b = await base(t);
    getDb().bellSchedules = [];
    const list = await bells(t);
    expect(list.schedules).toEqual([]);
    expect(list.gaps.length).toBe(2);
    const made = ok<BellListDto>(await call('POST', `${b}/bell-schedules/standard`, t));
    expect(made.schedules.length).toBe(3);
    expect(made.gaps).toEqual([]);
  });
});

describe('timetable', () => {
  it('lists the divisions with their status and how many periods are placed', async () => {
    const t = await principal();
    const list = await timetables(t);
    const by = (label: string) => list.rows.find((r) => r.label === label)!;
    expect(by('1-B').status).toBe('published');
    expect(by('1-B').placed).toBe(by('1-B').required);
    expect(by('Nursery-A').status).toBe('locked');
    expect(by('Nursery-A').lockReason).toMatch(/class teacher only/);
    const locked = list.rows.find((r) => r.status === 'locked' && !r.pre);
    expect(locked?.lockReason).toMatch(/no teacher yet/);
    expect(list.rows.some((r) => r.status === 'draft')).toBe(true);
    expect(list.rows.some((r) => r.status === 'changes')).toBe(true);
  });

  it('opens a division with its grid, needs and versions', async () => {
    const t = await principal();
    const list = await timetables(t);
    const one = list.rows.find((r) => r.label === '1-B')!;
    const d = await division(t, one.divisionId);
    expect(d.days.find((x) => x.day === 'Mon')?.working).toBe(true);
    expect(d.days.find((x) => x.day === 'Sun' as never)).toBeUndefined();
    expect(d.cells.length).toBe(one.required);
    expect(d.needs.every((n) => n.placed === n.periods)).toBe(true);
    expect(d.complete).toBe(true);
    expect(d.versions[0]).toMatchObject({ status: 'published', version: 1, inForce: true });
    expect(d.issues).toEqual([]);
    expect(d.can.edit).toBe(true);
  });

  it('shows a published timetable after a teacher change as changes not published', async () => {
    const t = await principal();
    const list = await timetables(t);
    const row = list.rows.find((r) => r.status === 'changes')!;
    const d = await division(t, row.divisionId);
    expect(d.teacherChanges).toBeGreaterThan(0);
    expect(d.cells.some((c) => c.teacherChanged)).toBe(true);
  });

  it('places a period, warns about a third lesson of the same subject in a day, and refuses a teacher in two classes at once', async () => {
    const t = await principal();
    const b = await base(t);
    const list = await timetables(t);
    const empties = list.rows.filter((r) => r.status === 'empty' && !r.pre);
    expect(empties.length).toBeGreaterThan(0);
    const target = empties[0]!;
    const d = await division(t, target.divisionId);
    const need = d.needs.find((n) => n.staff && !n.needsRoom && n.periods >= 3)!;
    const url = `${b}/timetable/divisions/${target.divisionId}/cells`;
    const put = (day: string, slot: string, extra: object = {}) => call('PUT', url, t, { day, slot, week: 'both', subjectId: need.subjectId, part: need.part, ...extra });
    // the teacher may be busy at a given time in another class, so look for a free day
    let day = '';
    for (const candidate of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']) {
      const tries = [await put(candidate, 'P1'), await put(candidate, 'P2')];
      if (tries.every((r) => code(r) === 'OK')) {
        day = candidate;
        break;
      }
    }
    expect(day).not.toBe('');
    expect((await division(t, target.divisionId)).status).toBe('draft');
    // a third lesson of the same subject on one day only warns; some slots may be blocked by the teacher being elsewhere
    let warned = false;
    for (const slot of ['P3', 'P4', 'P5', 'P6', 'P7', 'P8']) {
      const third = await put(day, slot);
      if (code(third) === 'CONFIRM_WARNINGS') {
        expect(ok<PlaceDto>(await put(day, slot, { confirm: true })).placed).toBe(1);
        warned = true;
        break;
      }
    }
    expect(warned).toBe(true);
    // a teacher who already teaches another class at that time
    const published = list.rows.filter((r) => r.status === 'published' && r.divisionId !== target.divisionId);
    let found = false;
    for (const row of published) {
      const other = await division(t, row.divisionId);
      const cell = other.cells.find((c) => c.staff?.id === need.staff?.id);
      if (!cell) continue;
      const clash = await call('PUT', url, t, { day: cell.day, slot: cell.slot, week: 'both', subjectId: need.subjectId, part: need.part });
      expect(code(clash)).toBe('PLACEMENT_BLOCKED');
      found = true;
      break;
    }
    expect(found).toBe(true);
  });

  it('refuses a period on a day with no schedule slot and a subject the class does not teach', async () => {
    const t = await principal();
    const b = await base(t);
    const list = await timetables(t);
    const target = list.rows.find((r) => r.status === 'empty' && !r.pre)!;
    const d = await division(t, target.divisionId);
    const need = d.needs.find((n) => n.staff && !n.needsRoom)!;
    const url = `${b}/timetable/divisions/${target.divisionId}/cells`;
    expect(code(await call('PUT', url, t, { day: 'Mon', slot: 'P99', week: 'both', subjectId: need.subjectId }))).toBe('SLOT_NOT_FOUND');
    expect(code(await call('PUT', url, t, { day: 'Mon', slot: 'P1', week: 'both', subjectId: 'sub_none' }))).toBe('VALIDATION_ERROR');
    expect(code(await call('PUT', url, t, { day: 'Mon', slot: 'P1', week: 'A', subjectId: need.subjectId }))).toBe('VALIDATION_ERROR');
  });

  it('auto-fills a division and publishes it from a date', async () => {
    const t = await principal();
    const b = await base(t);
    const list = await timetables(t);
    const target = list.rows.filter((r) => r.status === 'empty' && !r.pre && !r.lockReason)[0]!;
    const url = `${b}/timetable/divisions/${target.divisionId}`;
    const filled = ok<{ placed: number; missed: number }>(await call('POST', `${url}/auto-fill`, t));
    expect(filled.placed).toBeGreaterThan(target.required - 8);
    const d = await division(t, target.divisionId);
    expect(d.status).toBe('draft');
    expect(d.issues).toEqual([]);
    const from = await currentFrom(t);
    if (d.complete) {
      const published = ok<{ version: number; unplaced: number }>(await call('POST', `${url}/publish`, t, { effectiveFrom: from }));
      expect(published.version).toBe(1);
      expect(published.unplaced).toBe(0);
      expect((await division(t, target.divisionId)).status).toBe('published');
    } else {
      // an incomplete draft is not published by accident
      expect(code(await call('POST', `${url}/publish`, t, { effectiveFrom: from }))).toBe('CONFIRM_INCOMPLETE');
    }
  });

  it('publishes an incomplete timetable only after the person confirms, and marks the version', async () => {
    const t = await principal();
    const b = await base(t);
    const list = await timetables(t);
    const target = list.rows.filter((r) => r.status === 'empty' && !r.pre && !r.lockReason)[0]!;
    const url = `${b}/timetable/divisions/${target.divisionId}`;
    ok(await call('POST', `${url}/auto-fill`, t));
    const full = await division(t, target.divisionId);
    const cell = full.cells[0]!;
    ok(await call('DELETE', `${url}/cells?day=${cell.day}&slot=${cell.slot}&week=${cell.week}`, t));
    const d = await division(t, target.divisionId);
    expect(d.complete).toBe(false);
    expect(d.missingPeriods).toBeGreaterThan(0);
    const from = await currentFrom(t);
    const asked = await call('POST', `${url}/publish`, t, { effectiveFrom: from });
    expect(code(asked)).toBe('CONFIRM_INCOMPLETE');
    expect('error' in asked ? asked.error.data.details?.missing : null).toBe(d.missingPeriods);
    const published = ok<{ version: number; unplaced: number }>(await call('POST', `${url}/publish`, t, { effectiveFrom: from, anyway: true }));
    expect(published.version).toBe(1);
    expect(published.unplaced).toBe(d.missingPeriods);
    const after = await division(t, target.divisionId);
    expect(after.status).toBe('published');
    expect(after.versions[0]?.unplaced).toBe(d.missingPeriods);
  });

  it('clears one period, clears all and discards a draft', async () => {
    const t = await principal();
    const b = await base(t);
    const list = await timetables(t);
    const target = list.rows.find((r) => r.status === 'draft')!;
    const url = `${b}/timetable/divisions/${target.divisionId}`;
    const d = await division(t, target.divisionId);
    const cell = d.cells[0]!;
    ok(await call('DELETE', `${url}/cells?day=${cell.day}&slot=${cell.slot}&week=${cell.week}`, t));
    expect((await division(t, target.divisionId)).cells.length).toBeLessThan(d.cells.length);
    expect(code(await call('DELETE', `${url}/cells?day=${cell.day}&slot=${cell.slot}&week=${cell.week}`, t))).toBe('NOT_FOUND');
    ok(await call('POST', `${url}/clear`, t));
    expect((await division(t, target.divisionId)).status).toBe('empty');
    expect(code(await call('POST', `${url}/discard`, t))).toBe('NO_DRAFT');
  });

  it('refuses every change for a teacher, a Coordinator outside the scope, and the Trust viewer', async () => {
    const p = await principal();
    const b = await base(p);
    const list = await timetables(p);
    const target = list.rows.find((r) => r.label === '3-B')!;
    const body = { day: 'Mon', slot: 'P1', week: 'both', subjectId: 'x' };
    const url = `${b}/timetable/divisions/${target.divisionId}/cells`;
    expect(code(await call('PUT', url, await teacher(), body))).toBe('NOT_ALLOWED');
    expect(code(await call('PUT', url, await coordinator(), body))).toBe('NOT_ALLOWED');
    expect(code(await call('PUT', url, await approver(), body))).toBe('READ_ONLY');
    const mine = await timetables(await coordinator());
    expect(mine.rows.find((r) => r.label === '7-A')?.editable).toBe(true);
    expect(mine.rows.find((r) => r.label === '3-B')?.editable).toBe(false);
  });

  it('shows the week of a teacher and of a room', async () => {
    const t = await principal();
    const b = await base(t);
    const a = await allocation(t);
    const list0 = await timetables(t);
    const done = await division(t, list0.rows.find((r) => r.label === '1-B')!.divisionId);
    const busy = a.teachers.find((x) => x.id === done.cells[0]!.staff!.id)!;
    const week = ok<WeekViewDto>(await call('GET', `${b}/timetable/teachers/${busy.id}`, t));
    expect(week.load?.limit).toBe(busy.limit);
    expect(week.cells.length).toBeGreaterThan(0);
    const list = await timetables(t);
    const lab = list.rooms.find((r) => r.name === 'Physics Lab')!;
    const room = ok<WeekViewDto>(await call('GET', `${b}/timetable/rooms/${lab.id}`, t));
    expect(room.title).toBe('Physics Lab');
  });
});

async function currentFrom(t: string): Promise<string> {
  const a = await allocation(t);
  return a.asOf;
}

describe('timetable rules', () => {
  it('starts with starter values and lets the Principal change them', async () => {
    const t = await principal();
    const rules = ok<RulesDto>(await call('GET', `${BOP}/timetable-rules`, t));
    expect(rules.maxPerDay).toBe(7);
    expect(rules.designations.some((d) => d.name === 'PGT Teacher' && d.limit === 30)).toBe(true);
    expect(rules.can.change).toBe(true);
    const body = { maxPerDay: 6, maxPerWeek: 32, maxInRow: 3, maxSubjectPerDay: 2, alternate: { primary: false, upper: false }, weekAStart: null, designationLimits: {} };
    const saved = ok<RulesDto>(await call('PUT', `${BOP}/timetable-rules`, t, body));
    expect(saved.maxPerDay).toBe(6);
  });

  it('checks the numbers and the alternate-week date, and refuses a Coordinator', async () => {
    const t = await principal();
    const body = { maxPerDay: 0, maxPerWeek: 32, maxInRow: 3, maxSubjectPerDay: 2, alternate: { primary: false, upper: false }, weekAStart: null, designationLimits: {} };
    expect(code(await call('PUT', `${BOP}/timetable-rules`, t, body))).toBe('VALIDATION_ERROR');
    const alt = await call('PUT', `${BOP}/timetable-rules`, t, { ...body, maxPerDay: 7, alternate: { primary: true, upper: false } });
    expect(fields(alt)['weekAStart']).toBeTruthy();
    expect(code(await call('PUT', `${BOP}/timetable-rules`, await coordinator(), { ...body, maxPerDay: 7 }))).toBe('NOT_ALLOWED');
  });
});
