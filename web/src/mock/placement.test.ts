import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { YearListDto } from '@/api/dto/academic';
import type { BalancePreviewDto, DivisionCardDto, MyClassDto, PlacementClassDetailDto, PlacementDto, PlacementResultDto, RollApplyResultDto } from '@/api/dto/placement';
import { addDaysIso } from '@/domain/academic';
import { planBalance, orderForRoll } from '@/domain/placement';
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
const message = (res: Res) => ('error' in res ? res.error.data.message : '');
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
const officer = () => signIn('9825040001', (w) => w.roleKey === 'administrative_officer'); // Rohan Patel
const vice = () => signIn('9825030002', (w) => w.roleKey === 'vice_principal'); // Sunita Mehta
const coordinator = () => signIn('9825030006', (w) => w.roleKey === 'coordinator'); // Anjali Mehta, classes 6 to 10
const counsellor = () => signIn('9825040002', (w) => w.roleKey === 'counsellor'); // Neha Shah, office staff
const teacher = () => signIn('9825050001', (w) => w.roleKey === 'teacher'); // Isha Menon
const owner = () => signIn('9825020001', (w) => w.kind === 'trust'); // Harish Patel
const viewOnly = () => signIn('9825020004', (w) => w.kind === 'trust'); // Meena Shah

const BOP = '/schools/sch_bop';

beforeEach(() => {
  setMockLatency(0, 0);
  useFreshMockDb();
});

async function yearId(t: string): Promise<string> {
  const list = ok<YearListDto>(await call('GET', `${BOP}/years`, t));
  const y = list.years.find((x) => x.status === 'current');
  if (!y) throw new Error('no current year');
  return y.id;
}
const base = async (t: string) => `${BOP}/years/${await yearId(t)}/placement`;
const overview = async (t: string) => ok<PlacementDto>(await call('GET', await base(t), t));
async function detail(t: string, key: string): Promise<PlacementClassDetailDto> {
  const o = await overview(t);
  const cls = o.classes.find((c) => c.key === key);
  if (!cls) throw new Error(`no class ${key}`);
  return ok<PlacementClassDetailDto>(await call('GET', `${await base(t)}/classes/${cls.classId}`, t));
}
const div = (d: PlacementClassDetailDto, label: string): DivisionCardDto => {
  const x = d.divisions.find((v) => v.label === label);
  if (!x) throw new Error(`no division ${label}`);
  return x;
};
const post = async (t: string, path: string, body?: unknown) => call('POST', `${await base(t)}/${path}`, t, body);
const rolls = (d: DivisionCardDto) => d.students.map((s) => s.roll);
const setCapacity = (id: string, n: number) => {
  const d = getDb().divisions.find((x) => x.id === id);
  if (!d) throw new Error('no division');
  d.capacity = n;
};

describe('divisions: reading', () => {
  it('lists the classes of the Current year with students, unplaced and unlocked divisions', async () => {
    const o = await overview(await principal());
    expect(o.classes.length).toBe(15);
    expect(o.unplaced).toBe(6);
    expect(o.classes.find((c) => c.key === '3')?.unplaced).toBe(6);
    expect(o.rule).toBe('first_name');
    expect(o.can.place).toBe(true);
    expect(o.can.setDefaultRule).toBe(true);
    expect(o.readOnlyReason).toBeNull();
    // classes 9 to 12 are locked in the demo; the others are not
    expect(o.classes.find((c) => c.key === '9')?.unlocked).toBe(0);
    expect(o.classes.find((c) => c.key === '7')?.unlocked).toBe(2);
    expect(o.unlockedDivisions).toBeGreaterThan(10);
  });

  it('shows a division with strength, boys and girls, class teacher, lock state and the roll list', async () => {
    const d = await detail(await principal(), '7');
    const a = div(d, '7-A');
    expect(a.strength).toBe(a.boys + a.girls + a.other);
    expect(a.strength).toBe(a.students.length);
    expect(a.capacity).toBe(40);
    expect(a.seatsLeft).toBe(40 - a.strength);
    expect(a.classTeacher).toBeTruthy();
    expect(a.locked).toBe(false);
    expect(a.rollsApplied).toBe(true);
    expect(rolls(a)).toEqual(a.students.map((_, i) => i + 1));
    expect(d.can.edit).toBe(true);
    expect(d.reasons.apply).toBeNull();
    expect(d.reasons.balance).toBeNull();
    expect(d.reasons.place).toBe('Everyone in this class is in a division.');
    const locked = div(await detail(await principal(), '9'), '9-A');
    expect(locked.locked).toBe(true);
    expect(locked.lockedBy).toBe('Anjali Mehta');
  });

  it('keeps Left students out of the lists and Detained students in', async () => {
    const db = getDb();
    const left = db.enrolments.filter((e) => e.status === 'left').length;
    expect(left).toBe(8);
    const d = await detail(await principal(), '8');
    const all = d.divisions.flatMap((v) => v.students);
    expect(all.every((s) => s.status === 'active' || s.status === 'detained')).toBe(true);
    expect(all.filter((s) => s.status === 'detained').length).toBe(2);
  });

  it('lists the students without a division with their admission number', async () => {
    const d = await detail(await principal(), '3');
    expect(d.unplaced.length).toBe(6);
    expect(d.unplaced[0]?.admissionNo).toMatch(/^BOP\//);
    expect(d.reasons.place).toBeNull();
  });

  it('opens for the office, the Vice Principal and the Trust, and not for a class teacher', async () => {
    expect((await overview(await vice())).can.place).toBe(false);
    expect((await overview(await counsellor())).can.place).toBe(false);
    expect((await overview(await owner())).readOnlyReason).toBeTruthy();
    expect(code(await call('GET', await base(await principal()), await teacher()))).toBe('NOT_ALLOWED');
    const reason = (await overview(await vice())).readOnlyReason;
    expect(reason).toBe('Your role can only view students.');
  });

  it('marks the classes a Coordinator may change', async () => {
    const o = await overview(await coordinator());
    expect(o.classes.find((c) => c.key === '7')?.canPlace).toBe(true);
    expect(o.classes.find((c) => c.key === '10')?.canPlace).toBe(true);
    expect(o.classes.find((c) => c.key === '3')?.canPlace).toBe(false);
    expect(o.classes.find((c) => c.key === '11')?.canPlace).toBe(false);
    expect(o.can.setDefaultRule).toBe(false);
  });
});

describe('divisions: placing students', () => {
  it('places the students without a division in the least-full divisions and keeps the counts true', async () => {
    const t = await principal();
    const before = await detail(t, '3');
    expect(before.divisions.map((d) => d.strength)).toEqual([16, 18]);
    const schoolBefore = getDb().schools.find((s) => s.id === 'sch_bop')!.counts.students;
    const res = ok<PlacementResultDto>(await post(t, 'place', { classId: before.classId }));
    expect(res.count).toBe(6);
    expect(res.message).toBe('6 students placed in the least-full divisions');
    const after = await detail(t, '3');
    expect(after.unplaced.length).toBe(0);
    expect(after.divisions.map((d) => d.strength)).toEqual([20, 20]);
    // division.enrolled (read by Classes) and the school total stay true
    const db = getDb();
    expect(db.divisions.find((d) => d.id === after.divisions[0]?.id)?.enrolled).toBe(20);
    expect(db.schools.find((s) => s.id === 'sch_bop')!.counts.students).toBe(schoolBefore);
    // boys and girls are spread over both divisions
    const [a, b] = after.divisions;
    expect(Math.abs(a!.boys - b!.boys)).toBeLessThanOrEqual(1);
  });

  it('gives the joiners the next roll numbers at the end', async () => {
    const t = await principal();
    const before = await detail(t, '3');
    const top = before.divisions.map((d) => Math.max(...d.students.map((s) => s.roll ?? 0)));
    ok(await post(t, 'place', { classId: before.classId }));
    const after = await detail(t, '3');
    after.divisions.forEach((d, i) => {
      const added = d.students.filter((s) => (s.roll ?? 0) > (top[i] ?? 0));
      expect(added.length).toBe(d.strength - (before.divisions[i]?.strength ?? 0));
      expect(added.map((s) => s.roll).sort((x, y) => (x ?? 0) - (y ?? 0))).toEqual(added.map((_, n) => (top[i] ?? 0) + n + 1));
    });
  });

  it('refuses when every division is full and places what fits when only some seats are left', async () => {
    const t = await principal();
    const d = await detail(t, '3');
    setCapacity(div(d, '3-A').id, 16);
    setCapacity(div(d, '3-B').id, 18);
    const none = await post(t, 'place', { classId: d.classId });
    expect(code(none)).toBe('DIVISION_FULL');
    expect(message(none)).toContain('Every division of Class 3 is full');
    setCapacity(div(d, '3-A').id, 18);
    const some = ok<PlacementResultDto>(await post(t, 'place', { classId: d.classId }));
    expect(some.count).toBe(2);
    expect(some.message).toContain('4 could not be placed');
    expect((await detail(t, '3')).unplaced.length).toBe(4);
  });

  it('places one student by hand and refuses a full division with the exact sentence', async () => {
    const t = await principal();
    const d = await detail(t, '3');
    const w = d.unplaced[0]!;
    setCapacity(div(d, '3-A').id, 16);
    const full = await post(t, 'move', { enrolmentId: w.enrolmentId, divisionId: div(d, '3-A').id });
    expect(code(full)).toBe('DIVISION_FULL');
    expect(message(full)).toBe('3-A is full (16)');
    const ok1 = ok<PlacementResultDto>(await post(t, 'move', { enrolmentId: w.enrolmentId, divisionId: div(d, '3-B').id }));
    expect(ok1.message).toContain('placed in 3-B');
    const after = await detail(t, '3');
    expect(after.unplaced.length).toBe(5);
    expect(div(after, '3-B').students.some((s) => s.studentId === w.studentId)).toBe(true);
  });

  it('refuses a move to another class, to the same division, and for a student who is not active', async () => {
    const t = await principal();
    const d7 = await detail(t, '7');
    const d8 = await detail(t, '8');
    const s = div(d7, '7-A').students[0]!;
    const other = await post(t, 'move', { enrolmentId: s.enrolmentId, divisionId: div(d8, '8-A').id, reason: 'Wrong class' });
    expect(code(other)).toBe('OTHER_CLASS');
    expect(code(await post(t, 'move', { enrolmentId: s.enrolmentId, divisionId: div(d7, '7-A').id, reason: 'No change' }))).toBe('SAME_DIVISION');
    const db = getDb();
    const en = db.enrolments.find((e) => e.id === s.enrolmentId)!;
    en.status = 'left';
    expect(code(await post(t, 'move', { enrolmentId: s.enrolmentId, divisionId: div(d7, '7-B').id, reason: 'Moved by mistake' }))).toBe('NOT_ACTIVE');
  });

  it('needs a reason to move a student out of a division and keeps the old division in the history', async () => {
    const t = await principal();
    const d = await detail(t, '7');
    const s = div(d, '7-A').students[3]!;
    const to = div(d, '7-B');
    const noReason = await post(t, 'move', { enrolmentId: s.enrolmentId, divisionId: to.id });
    expect(code(noReason)).toBe('REASON_REQUIRED');
    expect(fields(noReason).reason).toBeTruthy();
    const top = Math.max(...to.students.map((x) => x.roll ?? 0));
    ok(await post(t, 'move', { enrolmentId: s.enrolmentId, divisionId: to.id, reason: 'Parents asked for the same division as a cousin', pin: true }));
    const en = getDb().enrolments.find((e) => e.id === s.enrolmentId)!;
    expect(en.divisionId).toBe(to.id);
    expect(en.roll).toBe(top + 1);
    expect(en.pinned).toBe(true);
    expect(en.divisions.length).toBe(2);
    expect(en.divisions[0]?.to).toBeTruthy();
    expect(en.divisions[1]?.divisionId).toBe(to.id);
    expect(en.divisions[1]?.reason).toContain('cousin');
    // the number the student left stays unused
    const from = div(await detail(t, '7'), '7-A');
    expect(from.students.length).toBe(div(d, '7-A').students.length - 1);
    expect(rolls(from)).not.toContain(s.roll);
  });

  it('never renumbers a locked division: a joiner goes to the end', async () => {
    const t = await principal();
    const d = await detail(t, '9');
    const a = div(d, '9-A');
    const b = div(d, '9-B');
    const s = b.students[0]!;
    ok(await post(t, 'move', { enrolmentId: s.enrolmentId, divisionId: a.id, reason: 'Subject combination changed' }));
    const after = await detail(t, '9');
    const na = div(after, '9-A');
    expect(na.locked).toBe(true);
    expect(rolls(na).slice(0, a.students.length)).toEqual(rolls(a));
    expect(na.students.find((x) => x.studentId === s.studentId)?.roll).toBe(a.students.length + 1);
  });

  it('records a bulk change from a date with a reason and keeps the old division in the history', async () => {
    const t = await principal();
    const d = await detail(t, '7');
    const a = div(d, '7-A');
    const b = div(d, '7-B');
    const year = getDb().academicYears.find((y) => y.status === 'current' && y.schoolId === 'sch_bop')!;
    const effective = addDaysIso(year.start, 40);
    const chosen = a.students.slice(0, 4).map((s) => s.enrolmentId);
    const res = ok<PlacementResultDto>(await post(t, 'bulk-move', { fromDivisionId: a.id, enrolmentIds: chosen, divisionId: b.id, effective, reason: 'Timetable clash with the music class' }));
    expect(res.count).toBe(4);
    expect(res.message).toContain('moved from 7-A to 7-B');
    const db = getDb();
    for (const id of chosen) {
      const en = db.enrolments.find((e) => e.id === id)!;
      expect(en.divisionId).toBe(b.id);
      expect(en.divisions.at(-2)?.divisionId).toBe(a.id);
      expect(en.divisions.at(-2)?.to).toBe(addDaysIso(effective, -1));
      expect(en.divisions.at(-1)?.from).toBe(effective);
      expect(en.divisions.at(-1)?.reason).toBe('Timetable clash with the music class');
    }
    expect(db.divisions.find((x) => x.id === b.id)?.enrolled).toBe(b.strength + 4);
    expect(db.divisions.find((x) => x.id === a.id)?.enrolled).toBe(a.strength - 4);
  });

  it('checks a bulk change: date inside the year and not in the future, seats, same class, reason', async () => {
    const t = await principal();
    const d = await detail(t, '7');
    const a = div(d, '7-A');
    const b = div(d, '7-B');
    const year = getDb().academicYears.find((y) => y.status === 'current' && y.schoolId === 'sch_bop')!;
    const ids = a.students.slice(0, 3).map((s) => s.enrolmentId);
    const body = { fromDivisionId: a.id, enrolmentIds: ids, divisionId: b.id, effective: addDaysIso(year.start, 20), reason: 'Balance for the new teacher' };
    expect(code(await post(t, 'bulk-move', { ...body, effective: addDaysIso(year.start, -5) }))).toBe('DATE_OUTSIDE_YEAR');
    expect(code(await post(t, 'bulk-move', { ...body, effective: addDaysIso(year.end, 3) }))).toBe('DATE_OUTSIDE_YEAR');
    expect(code(await post(t, 'bulk-move', { ...body, effective: addDaysIso(new Date().toISOString().slice(0, 10), 2) }))).toBe('DATE_IN_FUTURE');
    expect(fields(await post(t, 'bulk-move', { ...body, reason: 'no' })).reason).toBeTruthy();
    expect(code(await post(t, 'bulk-move', { ...body, enrolmentIds: [] }))).toBe('VALIDATION_ERROR');
    expect(code(await post(t, 'bulk-move', { ...body, divisionId: a.id }))).toBe('SAME_DIVISION');
    const d8 = await detail(t, '8');
    expect(code(await post(t, 'bulk-move', { ...body, divisionId: div(d8, '8-A').id }))).toBe('OTHER_CLASS');
    setCapacity(b.id, b.strength + 2);
    const tight = await post(t, 'bulk-move', body);
    expect(code(tight)).toBe('DIVISION_FULL');
    expect(message(tight)).toContain('only 2 seats left');
    setCapacity(b.id, b.strength);
    expect(message(await post(t, 'bulk-move', body))).toBe('7-B is full (' + b.strength + ')');
    expect(code(await post(t, 'bulk-move', { ...body, enrolmentIds: [div(d8, '8-A').students[0]!.enrolmentId] }))).toBe('NOT_IN_DIVISION');
  });
});

describe('divisions: balance', () => {
  async function skew(t: string): Promise<PlacementClassDetailDto> {
    const d = await detail(t, '7');
    const a = div(d, '7-A');
    const b = div(d, '7-B');
    const year = getDb().academicYears.find((y) => y.status === 'current' && y.schoolId === 'sch_bop')!;
    ok(await post(t, 'bulk-move', { fromDivisionId: b.id, enrolmentIds: b.students.slice(0, 8).map((s) => s.enrolmentId), divisionId: a.id, effective: addDaysIso(year.start, 30), reason: 'Moved for the exam centre' }));
    return detail(t, '7');
  }

  it('says the divisions are already balanced when they are', async () => {
    const t = await principal();
    const d = await detail(t, '7');
    // sizes are equal and a move would only shuffle a boy for a girl: make the genders level first
    const db = getDb();
    for (const dv of d.divisions) {
      const want = dv.students.length / 2;
      dv.students.forEach((s, i) => {
        db.students.find((x) => x.id === s.studentId)!.gender = i < want ? 'male' : 'female';
      });
    }
    const prev = ok<BalancePreviewDto>(await post(t, 'balance/preview', { classId: d.classId }));
    expect(prev.moves.length).toBe(0);
    expect(prev.note).toBe('The divisions are already balanced.');
    expect(code(await post(t, 'balance', { classId: d.classId }))).toBe('ALREADY_BALANCED');
  });

  it('previews and applies a balance by number and by gender', async () => {
    const t = await principal();
    const s = await skew(t);
    expect(div(s, '7-A').strength).toBe(28);
    expect(div(s, '7-B').strength).toBe(12);
    const prev = ok<BalancePreviewDto>(await post(t, 'balance/preview', { classId: s.classId }));
    expect(prev.basis).toBe('gender');
    expect(prev.moves.length).toBeGreaterThan(0);
    expect(prev.divisions.map((x) => x.after.total)).toEqual([20, 20]);
    // a preview changes nothing
    expect(div(await detail(t, '7'), '7-A').strength).toBe(28);
    const res = ok<PlacementResultDto>(await post(t, 'balance', { classId: s.classId }));
    expect(res.count).toBe(prev.moves.length);
    const after = await detail(t, '7');
    const [a, b] = after.divisions;
    expect(a!.strength).toBe(20);
    expect(b!.strength).toBe(20);
    expect(Math.abs(a!.boys - b!.boys)).toBeLessThanOrEqual(1);
    expect(Math.abs(a!.girls - b!.girls)).toBeLessThanOrEqual(1);
    // students who moved go to the end of their new list; the rule renumbers it without gaps
    expect(a!.rollsApplied && b!.rollsApplied).toBe(true);
    expect(Math.max(...b!.students.map((x) => x.roll ?? 0))).toBeGreaterThan(20);
    ok(await post(t, 'roll', { classId: s.classId }));
    expect(rolls(div(await detail(t, '7'), '7-B'))).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    const numbered = await detail(t, '7');
    expect(numbered.divisions.every((d) => d.rollsApplied)).toBe(true);
    expect(getDb().divisions.filter((d) => d.classId === s.classId).map((d) => d.enrolled)).toEqual([20, 20]);
  });

  it('never moves a pinned student', async () => {
    const t = await principal();
    const s = await skew(t);
    const a = div(s, '7-A');
    const pins = a.students.slice(-8);
    for (const p of pins) ok(await post(t, 'pin', { enrolmentId: p.enrolmentId, pinned: true }));
    const prev = ok<BalancePreviewDto>(await post(t, 'balance/preview', { classId: s.classId }));
    expect(prev.pinned).toBe(8);
    expect(prev.moves.every((m) => !pins.some((p) => p.enrolmentId === m.enrolmentId))).toBe(true);
    ok(await post(t, 'balance', { classId: s.classId }));
    const after = div(await detail(t, '7'), '7-A');
    for (const p of pins) expect(after.students.some((x) => x.enrolmentId === p.enrolmentId && x.pinned)).toBe(true);
    // un-pinning works too, and a student with no division cannot be pinned
    ok(await post(t, 'pin', { enrolmentId: pins[0]!.enrolmentId, pinned: false }));
    expect(div(await detail(t, '7'), '7-A').students.find((x) => x.enrolmentId === pins[0]!.enrolmentId)?.pinned).toBe(false);
    const un = (await detail(t, '3')).unplaced[0]!;
    expect(code(await post(t, 'pin', { enrolmentId: un.enrolmentId, pinned: true }))).toBe('NOT_PLACED');
  });

  it('needs every division of the class to be unlocked, and a class with more than one division', async () => {
    const t = await principal();
    const d = await detail(t, '9');
    const refused = await post(t, 'balance/preview', { classId: d.classId });
    expect(code(refused)).toBe('UNLOCK_FIRST');
    expect(message(refused)).toBe('Unlock every division in Class 9 before balancing');
    expect(d.reasons.balance).toBe('Unlock every division in Class 9 before balancing');
    const nursery = await detail(t, 'nursery');
    expect(code(await post(t, 'balance/preview', { classId: nursery.classId }))).toBe('ONE_DIVISION');
    expect(nursery.reasons.balance).toBe('Nursery has only one division.');
  });

  it('keeps balance inside the capacity of each division', () => {
    const students = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, gender: (i % 2 === 0 ? 'male' : 'female') as 'male' | 'female', divisionId: 'a' }));
    const plan = planBalance(
      [
        { id: 'a', capacity: 20 },
        { id: 'b', capacity: 3 },
      ],
      students,
    );
    expect(plan.after.b?.total).toBe(3);
    expect(plan.after.a?.total).toBe(9);
    expect(plan.moves.length).toBe(3);
  });
});

describe('divisions: roll numbers', () => {
  it('applies each of the five rules', async () => {
    const t = await principal();
    const d = await detail(t, '7');
    const a = div(d, '7-A');
    const people = (x: DivisionCardDto) => {
      const db = getDb();
      return x.students.map((s) => ({ ...db.students.find((st) => st.id === s.studentId)!, enrolmentId: s.enrolmentId }));
    };
    for (const rule of ['first_name', 'surname', 'boys_first', 'girls_first', 'admission_no'] as const) {
      const res = ok<RollApplyResultDto>(await post(t, 'roll', { classId: d.classId, rule }));
      expect(res.divisions).toBe(2);
      const now = div(await detail(t, '7'), '7-A');
      expect(rolls(now)).toEqual(now.students.map((_, i) => i + 1));
      const expected = orderForRoll(rule, people(a)).map((p) => p.enrolmentId);
      expect(now.students.map((s) => s.enrolmentId)).toEqual(expected);
    }
    // sanity of the two gender rules
    ok(await post(t, 'roll', { classId: d.classId, rule: 'boys_first' }));
    const boys = div(await detail(t, '7'), '7-A');
    const firstGirl = boys.students.findIndex((s) => s.gender === 'female');
    expect(boys.students.slice(firstGirl).every((s) => s.gender !== 'male')).toBe(true);
    ok(await post(t, 'roll', { classId: d.classId, rule: 'girls_first' }));
    const girls = div(await detail(t, '7'), '7-A');
    const firstBoy = girls.students.findIndex((s) => s.gender === 'male');
    expect(girls.students.slice(0, firstBoy).every((s) => s.gender === 'female')).toBe(true);
  });

  it('uses the school rule when none is chosen and changes it only on request', async () => {
    const t = await principal();
    const d = await detail(t, '7');
    ok(await post(t, 'roll', { classId: d.classId, rule: 'surname' }));
    expect((await overview(t)).rule).toBe('first_name');
    ok(await post(t, 'roll', { classId: d.classId, rule: 'admission_no', makeDefault: true }));
    expect((await overview(t)).rule).toBe('admission_no');
    expect(getDb().rollSettings.find((r) => r.schoolId === 'sch_bop')?.rule).toBe('admission_no');
    ok(await post(t, 'roll', { classId: d.classId }));
    const a = div(await detail(t, '7'), '7-A');
    const db = getDb();
    const adm = a.students.map((s) => db.students.find((x) => x.id === s.studentId)!.admissionNo);
    expect([...adm].sort((x, y) => x.localeCompare(y, 'en', { numeric: true }))).toEqual(adm);
  });

  it('lets a Coordinator pick another rule for one class but not change the rule of the school', async () => {
    const t = await coordinator();
    const d = await detail(t, '7');
    ok(await post(t, 'roll', { classId: d.classId, rule: 'surname' }));
    expect((await overview(t)).rule).toBe('first_name');
    const denied = await post(t, 'roll', { classId: d.classId, rule: 'surname', makeDefault: true });
    expect(code(denied)).toBe('NOT_ALLOWED');
  });

  it('skips locked divisions and refuses when all of them are locked', async () => {
    const t = await principal();
    const d = await detail(t, '9');
    expect(d.reasons.apply).toBe('All divisions are locked. Unlock one to renumber.');
    const refused = await post(t, 'roll', { classId: d.classId });
    expect(code(refused)).toBe('ALL_LOCKED');
    expect(message(refused)).toBe('All divisions are locked. Unlock one to renumber.');
    const before = rolls(div(d, '9-B'));
    ok(await post(t, `divisions/${div(d, '9-A').id}/unlock`, { reason: 'A new student joined late' }));
    const res = ok<RollApplyResultDto>(await post(t, 'roll', { classId: d.classId, rule: 'surname' }));
    expect(res.divisions).toBe(1);
    expect(res.skippedLocked).toBe(1);
    expect(res.message).toContain('1 locked division was left as it is');
    const after = await detail(t, '9');
    expect(rolls(div(after, '9-B'))).toEqual(before);
  });

  it('tells the class teacher the list is ready and clears an old confirmation', async () => {
    const t = await principal();
    const d = await detail(t, '7');
    const db = getDb();
    const rec = db.divisionRolls.find((r) => r.divisionId === div(d, '7-A').id)!;
    rec.confirmedBy = 'Someone';
    rec.confirmedAt = 1;
    rec.problem = { note: 'old', by: 'x', at: 1 };
    ok(await post(t, 'roll', { classId: d.classId }));
    expect(rec.confirmedBy).toBeUndefined();
    expect(rec.problem).toBeUndefined();
    const ev = db.events.filter((e) => e.type === 'roll_list_ready');
    expect(ev.length).toBe(2);
    expect(ev[0]?.detail).toContain('Please check and confirm the list');
  });

  it('locks only a numbered division and unlocks only with a reason', async () => {
    const t = await principal();
    const d = await detail(t, '7');
    const a = div(d, '7-A');
    const locked = ok<PlacementResultDto>(await post(t, `divisions/${a.id}/lock`));
    expect(locked.message).toBe('Roll numbers of 7-A are locked');
    const card = div(await detail(t, '7'), '7-A');
    expect(card.locked).toBe(true);
    expect(card.lockedBy).toBe('Kiran Desai');
    expect(code(await post(t, `divisions/${a.id}/lock`))).toBe('ALREADY_LOCKED');
    expect(fields(await post(t, `divisions/${a.id}/unlock`, { reason: 'ok' })).reason).toBeTruthy();
    ok(await post(t, `divisions/${a.id}/unlock`, { reason: 'A student left in the middle of the year' }));
    const open = div(await detail(t, '7'), '7-A');
    expect(open.locked).toBe(false);
    expect(open.unlockReason).toBe('A student left in the middle of the year');
    expect(getDb().events.some((e) => e.type === 'division_unlocked' && e.detail.includes('A student left'))).toBe(true);
    expect(code(await post(t, `divisions/${a.id}/unlock`, { reason: 'Again, but it is open' }))).toBe('NOT_LOCKED');
  });

  it('will not lock a division whose students have no roll number yet', async () => {
    const t = await principal();
    const d = await detail(t, '7');
    const a = div(d, '7-A');
    const db = getDb();
    delete db.enrolments.find((e) => e.id === a.students[2]!.enrolmentId)!.roll;
    const refused = await post(t, `divisions/${a.id}/lock`);
    expect(code(refused)).toBe('ROLLS_MISSING');
    expect(message(refused)).toBe('Apply roll numbers before locking.');
    expect(div(await detail(t, '7'), '7-A').lockReason).toBe('Apply roll numbers before locking.');
  });
});

describe('divisions: who may do what', () => {
  it('lets the Principal, the Administrative Officer and a Coordinator inside the scope change a class', async () => {
    const d7 = await detail(await principal(), '7');
    expect(code(await post(await principal(), 'roll', { classId: d7.classId }))).toBe('OK');
    expect(code(await post(await officer(), 'roll', { classId: d7.classId }))).toBe('OK');
    expect(code(await post(await coordinator(), 'roll', { classId: d7.classId }))).toBe('OK');
  });

  it('refuses a Coordinator outside the scope', async () => {
    const t = await coordinator();
    const d3 = await detail(t, '3');
    const place = await post(t, 'place', { classId: d3.classId });
    expect(code(place)).toBe('OUT_OF_SCOPE');
    expect(message(place)).toBe('This class is outside the classes you look after.');
    expect(code(await post(t, 'roll', { classId: d3.classId }))).toBe('OUT_OF_SCOPE');
    expect(code(await post(t, 'balance', { classId: d3.classId }))).toBe('OUT_OF_SCOPE');
    expect(code(await post(t, `divisions/${d3.divisions[0]!.id}/lock`))).toBe('OUT_OF_SCOPE');
    expect(d3.can.edit).toBe(false);
  });

  it('refuses the Vice Principal, office staff and a class teacher', async () => {
    const t0 = await principal();
    const d7 = await detail(t0, '7');
    for (const who of [await vice(), await counsellor()]) {
      expect(code(await post(who, 'roll', { classId: d7.classId }))).toBe('NOT_ALLOWED');
      expect(code(await post(who, 'place', { classId: d7.classId }))).toBe('NOT_ALLOWED');
    }
    expect(code(await post(await teacher(), 'roll', { classId: d7.classId }))).toBe('NOT_ALLOWED');
  });

  it('shows the Trust a read-only page', async () => {
    const t0 = await principal();
    const d7 = await detail(t0, '7');
    for (const who of [await owner(), await viewOnly()]) {
      expect(code(await post(who, 'roll', { classId: d7.classId }))).toBe('READ_ONLY');
      expect(code(await post(who, `divisions/${d7.divisions[0]!.id}/lock`))).toBe('READ_ONLY');
    }
    const o = await overview(await viewOnly());
    expect(o.can.place).toBe(false);
    expect(o.readOnlyReason).toBeTruthy();
  });

  it('is read only in a closed year and in a frozen school', async () => {
    const t = await principal();
    const d7 = await detail(t, '7');
    const db = getDb();
    const yid = (await overview(t)).year.id;
    const url = (path: string) => `${BOP}/years/${yid}/placement/${path}`;
    db.schools.find((s) => s.id === 'sch_bop')!.status = 'suspended';
    const frozen = await call('POST', url('roll'), t, { classId: d7.classId });
    expect(code(frozen)).toBe('SCHOOL_SUSPENDED');
    const view = ok<PlacementDto>(await call('GET', url('').replace(/\/$/, ''), t));
    expect(view.readOnlyReason).toBe('This school is suspended. Contact Campusly support.');
    expect(view.can.place).toBe(false);
    db.schools.find((s) => s.id === 'sch_bop')!.status = 'live';
    db.academicYears.find((y) => y.id === yid)!.status = 'closed';
    expect(code(await call('POST', url('roll'), t, { classId: d7.classId }))).toBe('YEAR_CLOSED');
    expect(code(await call('POST', url('balance'), t, { classId: d7.classId }))).toBe('YEAR_CLOSED');
    expect(code(await call('POST', url(`divisions/${d7.divisions[0]!.id}/lock`), t))).toBe('YEAR_CLOSED');
    const after = ok<PlacementClassDetailDto>(await call('GET', url(`classes/${d7.classId}`), t));
    expect(after.can.edit).toBe(false);
    expect(after.readOnlyReason).toContain('closed');
  });

  it('does not find a class or division of another school', async () => {
    const t = await principal();
    const sat = getDb().classes.find((c) => c.schoolId === 'sch_sat')!;
    expect(code(await post(t, 'place', { classId: sat.id }))).toBe('NOT_FOUND');
    const satDiv = getDb().divisions.find((d) => d.schoolId === 'sch_sat')!;
    expect(code(await post(t, `divisions/${satDiv.id}/lock`))).toBe('NOT_FOUND');
  });
});

describe('My class', () => {
  it('shows a class teacher only the division they teach, with masked mobiles and alerts', async () => {
    const t = await teacher();
    const m = ok<MyClassDto>(await call('GET', `${BOP}/my-class`, t));
    expect(m.isClassTeacher).toBe(true);
    expect(m.divisions.length).toBe(1);
    const d = m.divisions[0]!;
    expect(d.strength).toBe(d.students.length);
    expect(d.students[0]?.roll).toBe(1);
    const guardian = d.students[0]!.guardians[0]!;
    expect(guardian.mobile).toMatch(/^\d{2}XXXXX\d{3}$/);
    // nothing private is sent
    const text = JSON.stringify(m);
    expect(text).not.toMatch(/aadhaar|category|religion|income/i);
    expect(text).not.toMatch(/\b97\d{8}\b/);
  });

  it('shows a medical alert and a special need in the list', async () => {
    const t = await teacher();
    const m0 = ok<MyClassDto>(await call('GET', `${BOP}/my-class`, t));
    const db = getDb();
    const first = db.students.find((s) => s.id === m0.divisions[0]!.students[0]!.studentId)!;
    first.medicalAlert = 'Peanut allergy';
    const second = db.students.find((s) => s.id === m0.divisions[0]!.students[1]!.studentId)!;
    second.cwsn = 'Low vision';
    const m = ok<MyClassDto>(await call('GET', `${BOP}/my-class`, t));
    expect(m.divisions[0]!.students[0]!.alert).toBe('Peanut allergy');
    expect(m.divisions[0]!.students[1]!.alert).toBe('Special needs: Low vision');
  });

  it('tells a person who is not a class teacher', async () => {
    const m = ok<MyClassDto>(await call('GET', `${BOP}/my-class`, await principal()));
    expect(m.isClassTeacher).toBe(false);
    expect(m.divisions).toEqual([]);
  });

  it('confirms the list with the name and day, and a new roll rule asks for it again', async () => {
    const t = await teacher();
    const before = ok<MyClassDto>(await call('GET', `${BOP}/my-class`, t));
    const d = before.divisions[0]!;
    expect(d.confirmedBy).toBeNull();
    expect(d.canConfirm).toBe(true);
    const res = ok<PlacementResultDto>(await call('POST', `${BOP}/my-class/divisions/${d.id}/confirm`, t));
    expect(res.message).toBe('Confirmed by Isha Menon');
    const after = ok<MyClassDto>(await call('GET', `${BOP}/my-class`, t));
    expect(after.divisions[0]!.confirmedBy).toBe('Isha Menon');
    expect(after.divisions[0]!.confirmedAt).toBeGreaterThan(0);
    // the office applies a rule again: the list must be confirmed again
    const p = await principal();
    const key = getDb().divisions.find((x) => x.id === d.id)!.classId;
    // her division is locked in the demo: unlock it so the rule can run
    ok(await call('POST', `${await base(p)}/divisions/${d.id}/unlock`, p, { reason: 'A student joined late' }));
    ok(await call('POST', `${await base(p)}/roll`, p, { classId: key }));
    expect(ok<MyClassDto>(await call('GET', `${BOP}/my-class`, t)).divisions[0]!.confirmedBy).toBeNull();
  });

  it('cannot confirm before roll numbers are applied', async () => {
    const t = await teacher();
    const d = ok<MyClassDto>(await call('GET', `${BOP}/my-class`, t)).divisions[0]!;
    const db = getDb();
    delete db.enrolments.find((e) => e.divisionId === d.id && e.roll === 3)!.roll;
    const view = ok<MyClassDto>(await call('GET', `${BOP}/my-class`, t)).divisions[0]!;
    expect(view.canConfirm).toBe(false);
    expect(view.confirmReason).toBe('Roll numbers are not applied yet.');
    expect(code(await call('POST', `${BOP}/my-class/divisions/${d.id}/confirm`, t))).toBe('ROLLS_MISSING');
  });

  it('reports a problem without locking the division', async () => {
    const t = await teacher();
    const d = ok<MyClassDto>(await call('GET', `${BOP}/my-class`, t)).divisions[0]!;
    expect(fields(await call('POST', `${BOP}/my-class/divisions/${d.id}/report`, t, { note: 'no' })).note).toBeTruthy();
    const res = ok<PlacementResultDto>(await call('POST', `${BOP}/my-class/divisions/${d.id}/report`, t, { note: 'Two girls share roll number 14 on my list' }));
    expect(res.message).toBe('Your note was sent to the Coordinator.');
    const after = ok<MyClassDto>(await call('GET', `${BOP}/my-class`, t)).divisions[0]!;
    expect(after.problem?.note).toContain('roll number 14');
    expect(after.problem?.by).toBe('Isha Menon');
    expect(after.locked).toBe(d.locked);
    expect(getDb().events.some((e) => e.type === 'roll_list_problem')).toBe(true);
  });

  it('lets nobody else confirm or report for a division', async () => {
    const t = await teacher();
    const d = ok<MyClassDto>(await call('GET', `${BOP}/my-class`, t)).divisions[0]!;
    expect(code(await call('POST', `${BOP}/my-class/divisions/${d.id}/confirm`, await principal()))).toBe('NOT_CLASS_TEACHER');
    expect(code(await call('POST', `${BOP}/my-class/divisions/${d.id}/report`, await officer(), { note: 'A note from the office' }))).toBe('NOT_CLASS_TEACHER');
    const mine = getDb().divisions.find((x) => x.id === d.id)!;
    const other = getDb().divisions.find((x) => x.id !== d.id && x.yearId === mine.yearId)!;
    expect(code(await call('POST', `${BOP}/my-class/divisions/${other.id}/confirm`, t))).toBe('NOT_CLASS_TEACHER');
  });

  it('is read only when the school is frozen', async () => {
    const t = await teacher();
    const d = ok<MyClassDto>(await call('GET', `${BOP}/my-class`, t)).divisions[0]!;
    getDb().schools.find((s) => s.id === 'sch_bop')!.status = 'suspended';
    expect(code(await call('POST', `${BOP}/my-class/divisions/${d.id}/confirm`, t))).toBe('SCHOOL_SUSPENDED');
    const view = ok<MyClassDto>(await call('GET', `${BOP}/my-class`, t)).divisions[0]!;
    expect(view.canConfirm).toBe(false);
  });
});

describe('placement rules (pure)', () => {
  it('spreads students evenly and honours pins and capacity', () => {
    const plan = planBalance(
      [
        { id: 'a', capacity: 5 },
        { id: 'b', capacity: 5 },
      ],
      [
        { id: '1', gender: 'male', divisionId: 'a', pinned: true },
        { id: '2', gender: 'male', divisionId: 'a', pinned: true },
        { id: '3', gender: 'female', divisionId: 'a' },
        { id: '4', gender: 'female', divisionId: 'a' },
        { id: '5', gender: 'male', divisionId: 'a' },
        { id: '6', gender: 'female', divisionId: null },
      ],
    );
    expect(plan.after.a?.total).toBe(3);
    expect(plan.after.b?.total).toBe(3);
    expect(plan.moves.some((m) => m.id === '1' || m.id === '2')).toBe(false);
    expect(plan.leftOut).toEqual([]);
  });

  it('leaves out students when every division is full', () => {
    const plan = planBalance([{ id: 'a', capacity: 1 }], [
      { id: '1', gender: 'male', divisionId: null },
      { id: '2', gender: 'female', divisionId: null },
    ]);
    expect(plan.moves.length).toBe(1);
    expect(plan.leftOut.length).toBe(1);
  });
});
