import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { DiaryExportDto, DiaryRulesDto, DiaryRulesResultDto, ParentDiaryDto } from '@/api/dto/diary';
import type { BehaviourLogDto, NotesHomeDto, StudentBehaviourDto } from '@/api/dto/diaryBehaviour';
import type { NoteCheckDto, NoteCreateResultDto, NoteListDto, NotesOverviewDto, NotSeenDto, StudentNotesDto } from '@/api/dto/diaryNotes';
import { pinWorkingDay } from '@/test/pinWorkingDay';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';
import { dayOf } from './collectionService';
import type { StudentRecord } from './db';
import { behaviourFacts, behaviourOfStudent } from './diaryBehaviour';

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

/** One sign-in per person and test (the mock rate-limits sign-in codes). */
const tokens = new Map<string, Promise<string>>();
const once = (key: string, make: () => Promise<string>): Promise<string> => {
  if (!tokens.has(key)) tokens.set(key, make());
  return tokens.get(key)!;
};

const school = (roleKey: string) => (w: WorkspaceDto) => w.roleKey === roleKey && w.school?.id === 'sch_bop';
const kiran = () => once('kiran', () => signIn('9825030001', school('principal')));
const sunita = () => once('sunita', () => signIn('9825030002', school('vice_principal')));
const rohan = () => once('rohan', () => signIn('9825040001', school('administrative_officer')));
const rakesh = () => once('rakesh', () => signIn('9825040004', (w) => w.school?.id === 'sch_bop' && w.roleKey !== 'parent'));
const isha = () => once('isha', () => signIn('9825050001', school('teacher'))); // class teacher of 11-A
const anjali = () => once('anjali', () => signIn('9825030006', school('coordinator'))); // scope Middle and Secondary 6-10
const sunil = () => once('sunil', () => signIn('9825030005', school('section_head'))); // scope Primary 1-5
const meena = () => once('meena', () => signIn('9825020004', (w) => w.kind === 'trust'));
const nirav = () => once('nirav', () => signIn('9825070001', (w) => w.roleKey === 'parent'));

const teacherOf = (staffId: string): Promise<string> => once(`teacher-${staffId}`, () => teacherLogin(staffId));
async function teacherLogin(staffId: string): Promise<string> {
  const db = getDb();
  const staff = db.staff.find((s) => s.id === staffId)!;
  const person = db.people.find((p) => p.id === staff.personId)!;
  if (!db.assignments.some((a) => a.personId === person.id && a.roleKey === 'teacher' && a.schoolId === 'sch_bop')) {
    db.assignments.push({ id: `asg_test_${staffId}`, personId: person.id, roleKey: 'teacher', kind: 'school', startsOn: '2026-04-01', orgId: 'org_demo', schoolId: 'sch_bop' });
  }
  return signIn(person.mobile, school('teacher'));
}

const D = '/schools/sch_bop/diary';
const N = `${D}/notes`;
const DAY = 86_400_000;
let seq = 0;
const rid = (): string => `bh-test-${++seq}-${Math.random().toString(36).slice(2, 8)}`;

let day = '';
pinWorkingDay();
day = dayOf(Date.now());

beforeEach(() => {
  tokens.clear();
  vi.setSystemTime(new Date(`${day}T10:00:00+05:30`).getTime());
  useFreshMockDb();
  setMockLatency(0, 0);
});

/* ---------- finders ---------- */

const currentYear = () => getDb().academicYears.find((y) => y.schoolId === 'sch_bop' && y.status === 'current')!;
const divisionId = (label: string): string => {
  const db = getDb();
  const d = db.divisions.find((v) => v.schoolId === 'sch_bop' && v.yearId === currentYear().id && `${db.classes.find((c) => c.id === v.classId)?.key}-${v.name}` === label);
  if (!d) throw new Error(`no division ${label}`);
  return d.id;
};
const classIdOf = (label: string): string => getDb().divisions.find((d) => d.id === divisionId(label))!.classId;
const classTeacher = (label: string): Promise<string> => teacherOf(getDb().classTeachers.find((r) => r.divisionId === divisionId(label) && r.role === 'class' && !r.to)!.staffId);
const rollOf = (label: string): StudentRecord[] => {
  const db = getDb();
  const id = divisionId(label);
  return db.enrolments
    .filter((e) => e.yearId === currentYear().id && e.divisionId === id && (e.status === 'active' || e.status === 'detained'))
    .sort((a, b) => (a.roll ?? 1e9) - (b.roll ?? 1e9))
    .map((e) => db.students.find((s) => s.id === e.studentId)!);
};
const aarav = (): StudentRecord => getDb().students.find((s) => s.firstName === 'Aarav' && s.lastName === 'Sharma')!;
const noteOf = (id: string) => getDb().notes.find((n) => n.id === id)!;
const maths = (): Promise<string> => teacherOf('BOP-0040');
const eventsOf = (type: string) => getDb().events.filter((e) => e.type === type);

const write = (token: string, studentIds: string[], label: string, category: string, text = 'A long enough note text for the family.'): Promise<Res> =>
  call('POST', N, token, { divisionId: divisionId(label), studentIds, category, text, clientRequestId: rid() });
async function note(token: string, st: StudentRecord, label: string, category: string, text?: string): Promise<string> {
  return ok<NoteCreateResultDto>(await write(token, [st.id], label, category, text)).notes[0]!.id;
}
const decide = (token: string, id: string, body: unknown): Promise<Res> => call('POST', `${N}/${id}/decision`, token, body);
const withdraw = (token: string, id: string): Promise<Res> => call('POST', `${N}/${id}/withdraw`, token, { reason: 'Sent to the wrong child by mistake' });
const log = (token: string, params?: Record<string, string>): Promise<Res> => call('GET', `${D}/behaviour`, token, undefined, params);
const logOk = async (token: string, params?: Record<string, string>): Promise<BehaviourLogDto> => ok<BehaviourLogDto>(await log(token, params));
const home = async (token: string): Promise<NotesHomeDto> => ok<NotesHomeDto>(await call('GET', `${D}/home/notes`, token));
const saveRules = async (token: string, patch: Partial<DiaryRulesDto>): Promise<void> => {
  const cur = ok<DiaryRulesResultDto>(await call('GET', `${D}/rules`, token)).rules;
  ok(await call('PUT', `${D}/rules`, token, { ...cur, ...patch }));
};
const classNumber = (label: string): number => Number.parseInt(label, 10);
const labelsOf = (l: BehaviourLogDto): string[] => [...l.mostAppreciated.map((r) => r.divisionLabel), ...l.concerns.map((r) => r.divisionLabel), ...l.byDivision.map((r) => r.label), ...l.divisions.map((r) => r.label)];

/** Empties the notes so a test counts only what it writes. */
const clearNotes = (): void => {
  getDb().notes.length = 0;
};

/* ================================================================== */

describe('the seed history (DB version 34)', () => {
  it('has Sent Appreciation and Behaviour notes in at least three months and five divisions', () => {
    const db = getDb();
    const facts = behaviourFacts(db, 'sch_bop', currentYear().id).filter((f) => f.status === 'sent' && (f.category === 'appreciation' || f.category === 'behaviour'));
    expect(new Set(facts.map((f) => f.day.slice(0, 7))).size).toBeGreaterThanOrEqual(3);
    const divisions = new Set(facts.map((f) => noteOf(f.noteId).divisionId));
    expect(divisions.size).toBeGreaterThanOrEqual(5);
    expect(facts.filter((f) => f.category === 'behaviour').length).toBeGreaterThanOrEqual(5);
    expect(facts.filter((f) => f.category === 'appreciation').length).toBeGreaterThanOrEqual(10);
  });

  it('leaves no old Behaviour note waiting for a check (the history is decided) and keeps the four scripted ones', () => {
    expect(getDb().notes.filter((n) => n.status === 'awaiting').length).toBe(4);
  });

  it('has at least one child with two Behaviour notes (a repeated concern) for the Principal', async () => {
    const l = await logOk(await kiran());
    expect(l.concerns.some((r) => r.repeated)).toBe(true);
    expect(l.concerns[0]?.repeated).toBe(true);
  });
});

/* ================================================================== */

describe('who may open the log (BL2)', () => {
  it('lets the Principal, the Vice Principal, the Coordinator, the Section Head and a class teacher in', async () => {
    for (const t of [await kiran(), await sunita(), await anjali(), await sunil(), await isha()]) {
      const l = await logOk(t);
      expect(l.staffOnly).toBe('Points are for staff only.');
      expect(l.yearName).toBe(currentYear().name);
    }
  });

  it('refuses a subject teacher who holds no division, the Administrative Officer, a Trustee and other staff with 403 NOT_ALLOWED', async () => {
    for (const t of [await maths(), await rohan(), await meena(), await rakesh()]) {
      const res = await log(t);
      expect(status(res)).toBe(403);
      expect(code(res)).toBe('NOT_ALLOWED');
    }
    expect('error' in (await call('GET', `${D}/behaviour`, undefined))).toBe(true);
  });

  it('refuses a parent', async () => {
    const res = await log(await nirav());
    expect([403, 404]).toContain(status(res));
  });

  it('shows a Coordinator only classes 6 to 10 and a Section Head only classes 1 to 5, and a class teacher only the division', async () => {
    const a = await logOk(await anjali());
    expect(a.scopeLine).toBe('Your scope: Middle and Secondary 6-10');
    expect(labelsOf(a).every((l) => classNumber(l) >= 6 && classNumber(l) <= 10)).toBe(true);
    expect(a.byDivision.length).toBeGreaterThan(0);
    const s = await logOk(await sunil());
    expect(labelsOf(s).every((l) => classNumber(l) >= 1 && classNumber(l) <= 5)).toBe(true);
    const t = await logOk(await isha());
    expect(t.scopeLine).toBe('Your division: 11-A');
    expect(new Set(labelsOf(t))).toEqual(new Set(['11-A']));
    expect(t.divisions).toEqual([{ id: divisionId('11-A'), label: '11-A', classId: classIdOf('11-A') }]);
  });

  it('shows the Principal every division', async () => {
    const l = await logOk(await kiran());
    expect(l.divisions.length).toBe(getDb().divisions.filter((d) => d.schoolId === 'sch_bop' && d.yearId === currentYear().id).length);
    expect(l.scopeLine).toBeNull();
  });

  it('answers 403 for a division outside the caller scope and 404 for one that does not exist', async () => {
    expect(status(await log(await isha(), { divisionId: divisionId('7-A') }))).toBe(403);
    expect(status(await log(await anjali(), { divisionId: divisionId('3-A') }))).toBe(403);
    expect(status(await log(await kiran(), { divisionId: 'div_nobody' }))).toBe(404);
    expect(status(await log(await kiran(), { classId: 'cls_nobody' }))).toBe(404);
    expect(status(await log(await kiran(), { yearId: 'yr_nobody' }))).toBe(404);
  });
});

/* ================================================================== */

describe('the points and the lists (BL1, BL3)', () => {
  it('adds +1 for Sent Appreciation and -1 for Sent Behaviour, by child, and counts nothing for the other categories', async () => {
    clearNotes();
    const t = await classTeacher('7-A');
    const [a, b, c] = rollOf('7-A');
    await note(t, a!, '7-A', 'appreciation');
    await note(t, a!, '7-A', 'appreciation');
    await note(t, b!, '7-A', 'academic');
    await note(t, b!, '7-A', 'health');
    await note(t, b!, '7-A', 'general');
    const waiting = await note(t, c!, '7-A', 'behaviour'); // Awaiting: nothing yet
    let l = await logOk(await kiran());
    expect(l.tiles).toEqual({ appreciation: 2, behaviour: 0, net: 2, children: 1, recognised: 1, concerns: 0 });
    expect(l.mostAppreciated).toHaveLength(1);
    expect(l.mostAppreciated[0]).toMatchObject({ studentId: a!.id, appreciation: 2, behaviour: 0, points: 2, repeated: false, divisionLabel: '7-A' });
    expect(l.concerns).toEqual([]);
    ok(await decide(await anjali(), waiting, { decision: 'approve' }));
    l = await logOk(await kiran());
    expect(l.tiles).toEqual({ appreciation: 2, behaviour: 1, net: 1, children: 2, recognised: 1, concerns: 1 });
    expect(l.concerns[0]).toMatchObject({ studentId: c!.id, appreciation: 0, behaviour: 1, points: -1 });
  });

  it('gives nothing for a returned note and takes the point away when a Sent note is withdrawn', async () => {
    clearNotes();
    const t = await classTeacher('7-A');
    const [a, b] = rollOf('7-A');
    const returned = await note(t, a!, '7-A', 'behaviour');
    ok(await decide(await anjali(), returned, { decision: 'return', reason: 'Please say what happened in the child own words.' }));
    const sent = await note(t, b!, '7-A', 'appreciation');
    expect((await logOk(await kiran())).tiles).toMatchObject({ appreciation: 1, behaviour: 0, net: 1 });
    ok(await withdraw(t, sent));
    expect((await logOk(await kiran())).tiles).toMatchObject({ appreciation: 0, behaviour: 0, net: 0 });
  });

  it('counts two notes of one day, and flags a repeated Behaviour concern first in the list', async () => {
    clearNotes();
    const t = await classTeacher('7-A');
    const [a, b] = rollOf('7-A');
    for (const kid of [a!, a!, b!]) {
      const id = await note(t, kid, '7-A', 'behaviour');
      ok(await decide(await anjali(), id, { decision: 'approve' }));
    }
    const l = await logOk(await anjali());
    expect(l.concerns.map((r) => [r.studentId, r.behaviour, r.repeated])).toEqual([
      [a!.id, 2, true],
      [b!.id, 1, false],
    ]);
    expect(l.concerns[0]!.points).toBe(-2);
    expect(l.tiles.net).toBe(-3);
  });

  it('lists at most ten children in each list', async () => {
    clearNotes();
    const t = await classTeacher('7-A');
    const kids = rollOf('7-A').slice(0, 12);
    expect(kids.length).toBe(12);
    for (const kid of kids) await note(t, kid, '7-A', 'appreciation');
    const l = await logOk(await kiran());
    expect(l.mostAppreciated).toHaveLength(10);
    expect(l.tiles.recognised).toBe(12);
    expect(l.tiles.appreciation).toBe(12);
  });

  it('sorts the most appreciated by notes first and puts the division rows and month rows together', async () => {
    clearNotes();
    const t = await classTeacher('7-A');
    const [a, b] = rollOf('7-A');
    await note(t, b!, '7-A', 'appreciation');
    await note(t, a!, '7-A', 'appreciation');
    await note(t, a!, '7-A', 'appreciation');
    const l = await logOk(await kiran());
    expect(l.mostAppreciated.map((r) => r.studentId)).toEqual([a!.id, b!.id]);
    expect(l.byDivision).toEqual([{ divisionId: divisionId('7-A'), label: '7-A', appreciation: 3, behaviour: 0, points: 3, students: 2 }]);
    const month = l.byMonth.find((m) => m.month === day.slice(0, 7))!;
    expect(month).toMatchObject({ appreciation: 3, behaviour: 0, points: 3 });
    expect(l.byMonth.reduce((n, m) => n + m.appreciation, 0)).toBe(3);
  });

  it('reads the student of the division now (a child who moved is counted where the child is)', async () => {
    clearNotes();
    const t = await classTeacher('7-A');
    const kid = rollOf('7-A')[0]!;
    await note(t, kid, '7-A', 'appreciation');
    const en = getDb().enrolments.find((e) => e.studentId === kid.id && e.yearId === currentYear().id)!;
    en.divisionId = divisionId('7-B');
    const l = await logOk(await kiran());
    expect(l.mostAppreciated[0]!.divisionLabel).toBe('7-B');
  });
});

/* ================================================================== */

describe('filters (class, division, term, month, year)', () => {
  it('narrows to a class or a division and keeps the filter lists whole', async () => {
    clearNotes();
    const t7 = await classTeacher('7-A');
    const t3 = await classTeacher('3-A');
    await note(t7, rollOf('7-A')[0]!, '7-A', 'appreciation');
    await note(t3, rollOf('3-A')[0]!, '3-A', 'appreciation');
    const all = await logOk(await kiran());
    expect(all.tiles.appreciation).toBe(2);
    const cls = await logOk(await kiran(), { classId: classIdOf('7-A') });
    expect(cls.tiles.appreciation).toBe(1);
    expect(cls.filters.classId).toBe(classIdOf('7-A'));
    expect(cls.divisions.length).toBe(all.divisions.length);
    expect(cls.classes.length).toBe(all.classes.length);
    const dv = await logOk(await kiran(), { divisionId: divisionId('3-A') });
    expect(dv.tiles.appreciation).toBe(1);
    expect(dv.byDivision.map((r) => r.label)).toEqual(['3-A']);
  });

  it('filters by month and shows the month as the period', async () => {
    clearNotes();
    const t = await classTeacher('7-A');
    const kid = rollOf('7-A')[0]!;
    const id = await note(t, kid, '7-A', 'appreciation');
    noteOf(id).sentAt = Date.parse(`${currentYear().start.slice(0, 7)}-15T10:00:00+05:30`);
    await note(t, kid, '7-A', 'appreciation');
    const thisMonth = day.slice(0, 7);
    const first = currentYear().start.slice(0, 7);
    if (first !== thisMonth) {
      const l = await logOk(await kiran(), { month: thisMonth });
      expect(l.tiles.appreciation).toBe(1);
      expect(l.periodLabel).toMatch(/\d{4}$/);
      expect(l.filters.month).toBe(thisMonth);
      expect((await logOk(await kiran(), { month: first })).tiles.appreciation).toBe(1);
    }
    expect((await logOk(await kiran())).tiles.appreciation).toBe(2);
    const months = (await logOk(await kiran())).months;
    expect(months[0]!.value).toBe(first);
    expect(months[months.length - 1]!.value).toBe(thisMonth > currentYear().end.slice(0, 7) ? currentYear().end.slice(0, 7) : thisMonth);
  });

  it('filters by term', async () => {
    clearNotes();
    const t = await classTeacher('7-A');
    await note(t, rollOf('7-A')[0]!, '7-A', 'appreciation');
    const terms = currentYear().terms;
    expect(terms.length).toBeGreaterThan(0);
    const inside = terms.find((x) => x.start <= day && day <= x.end);
    const outside = terms.find((x) => !(x.start <= day && day <= x.end));
    const l = await logOk(await kiran());
    expect(l.terms).toEqual(terms.map((x) => ({ id: x.id, name: x.name })));
    if (inside) {
      const r = await logOk(await kiran(), { termId: inside.id });
      expect(r.tiles.appreciation).toBe(1);
      expect(r.periodLabel).toBe(inside.name);
    }
    if (outside) expect((await logOk(await kiran(), { termId: outside.id })).tiles.appreciation).toBe(0);
  });

  it('refuses a term with a month, a bad month and an unknown term with the field named', async () => {
    const term = currentYear().terms[0]!;
    const both = await log(await kiran(), { termId: term.id, month: day.slice(0, 7) });
    expect(status(both)).toBe(400);
    expect(fields(both).month).toBe('Choose a term or a month, not both.');
    const bad = await log(await kiran(), { month: '2026-13' });
    expect(fields(bad).month).toBe('Choose a month.');
    const unknown = await log(await kiran(), { termId: 'term_nobody' });
    expect(fields(unknown).termId).toBe('Choose a term of this year.');
  });

  it('reads a closed year read only with the same figures', async () => {
    clearNotes();
    await note(await classTeacher('7-A'), rollOf('7-A')[0]!, '7-A', 'appreciation');
    currentYear().status = 'closed';
    const l = await logOk(await kiran());
    expect(l.closed).toBe(true);
    expect(l.tiles.appreciation).toBe(1);
    expect(l.years.some((y) => !y.current)).toBe(true);
  });
});

/* ================================================================== */

describe('the Behaviour log switch (Q10)', () => {
  it('answers 403 LOG_OFF to every role that may read it, and the Notes tab stops showing points', async () => {
    const kid = aarav();
    const k = await kiran();
    const before = ok<StudentNotesDto>(await call('GET', `${D}/students/${kid.id}/notes`, k));
    expect(before.behaviourPoints).not.toBeNull();
    await saveRules(k, { behaviourLogOn: false });
    for (const t of [k, await sunita(), await anjali(), await isha()]) {
      const res = await log(t);
      expect(status(res)).toBe(403);
      expect(code(res)).toBe('LOG_OFF');
    }
    expect(code(await call('GET', `${D}/students/${kid.id}/behaviour`, k))).toBe('LOG_OFF');
    expect(code(await call('POST', `${D}/export/behaviour`, k, {}))).toBe('LOG_OFF');
    expect(ok<StudentNotesDto>(await call('GET', `${D}/students/${kid.id}/notes`, k)).behaviourPoints).toBeNull();
    const o = ok<NotesOverviewDto>(await call('GET', `${D}/overview/notes`, k));
    expect(o.can.behaviour).toBe(false);
  });

  it('still refuses with NOT_ALLOWED, not LOG_OFF, a role that may never read it', async () => {
    await saveRules(await kiran(), { behaviourLogOn: false });
    expect(code(await log(await rohan()))).toBe('NOT_ALLOWED');
    expect(code(await log(await meena()))).toBe('NOT_ALLOWED');
  });

  it('gives no points to behaviourOfStudent while the log is off, and gives them back when it is on again', async () => {
    const db = getDb();
    const year = currentYear();
    const k = await kiran();
    expect(behaviourOfStudent(db, 'sch_bop', aarav().id, year.id)).not.toBeNull();
    await saveRules(k, { behaviourLogOn: false });
    expect(behaviourOfStudent(db, 'sch_bop', aarav().id, year.id)).toBeNull();
    await saveRules(k, { behaviourLogOn: true });
    expect(behaviourOfStudent(db, 'sch_bop', aarav().id, year.id)).not.toBeNull();
    expect(ok<NotesOverviewDto>(await call('GET', `${D}/overview/notes`, k)).can.behaviour).toBe(true);
  });

  it('shows the behaviour flag of the overview to the leaders and not to the Administrative Officer', async () => {
    expect(ok<NotesOverviewDto>(await call('GET', `${D}/overview/notes`, await anjali())).can.behaviour).toBe(true);
    expect(ok<NotesOverviewDto>(await call('GET', `${D}/overview/notes`, await rohan())).can.behaviour).toBe(false);
  });
});

/* ================================================================== */

describe('privacy: points are for staff only', () => {
  it('never puts points or the log in any answer a parent reads', async () => {
    const token = await nirav();
    const kid = aarav();
    const chips = ok<ParentDiaryDto>(await call('GET', '/parent/diary', token));
    const list = await call('GET', '/parent/diary/notes', token, undefined, { studentId: kid.id });
    for (const res of [chips, ok(list)]) expect(JSON.stringify(res)).not.toMatch(/points|behaviourPoints|mostAppreciated|concerns/i);
    for (const url of [`${D}/behaviour`, `${D}/students/${kid.id}/behaviour`, `${D}/home/notes`]) expect(status(await call('GET', url, token))).not.toBe(200);
  });

  it('writes a CSV with counts only: no note text, no guardian, no phone number', async () => {
    const res = ok<DiaryExportDto>(await call('POST', `${D}/export/behaviour`, await kiran(), {}));
    expect(res.fileName).toMatch(/^behaviour-log-.*\.csv$/);
    const lines = res.csv.split('\r\n');
    expect(lines[0]).toBe('Student,Class,Appreciation notes,Behaviour notes,Points,Period');
    expect(lines.length).toBeGreaterThan(5);
    for (const n of getDb().notes) if (n.text.length > 12) expect(res.csv).not.toContain(n.text.slice(0, 12));
    expect(res.csv).not.toMatch(/\b[6-9]\d{9}\b/);
    expect(res.csv).not.toMatch(/guardian/i);
    // one row per child with at least one counted note, never a child with no points to show
    for (const row of lines.slice(1)) {
      const cells = row.split(',');
      expect(Number(cells[2]) + Number(cells[3])).toBeGreaterThan(0);
    }
  });

  it('logs the download, limits it to the Principal and the Coordinator in scope, and keeps the scope of the file', async () => {
    const before = eventsOf('behaviour_log_exported').length;
    const a = ok<DiaryExportDto>(await call('POST', `${D}/export/behaviour`, await anjali(), {}));
    expect(eventsOf('behaviour_log_exported').length).toBe(before + 1);
    const classes = a.csv
      .split('\r\n')
      .slice(1)
      .map((r) => classNumber(r.split(',')[1] ?? ''));
    expect(classes.length).toBeGreaterThan(0);
    expect(classes.every((n) => n >= 6 && n <= 10)).toBe(true);
    for (const t of [await isha(), await sunita(), await rohan(), await meena()]) expect(status(await call('POST', `${D}/export/behaviour`, t, {}))).toBe(403);
    expect((await logOk(await isha())).can.export).toBe(false);
    expect((await logOk(await isha())).readOnlyReason).toBe('Only the Principal and the coordinators can download the log.');
    expect((await logOk(await kiran())).can.export).toBe(true);
    expect((await logOk(await kiran())).readOnlyReason).toBeNull();
  });

  it('filters the file by month and names the period in every row', async () => {
    clearNotes();
    await note(await classTeacher('7-A'), rollOf('7-A')[0]!, '7-A', 'appreciation');
    const res = ok<DiaryExportDto>(await call('POST', `${D}/export/behaviour`, await kiran(), { month: day.slice(0, 7) }));
    const rows = res.csv.split('\r\n').slice(1);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatch(/,1,0,1,/);
    expect(rows[0]!.endsWith(`${new Date(`${day}T12:00:00Z`).toLocaleString('en', { month: 'long', timeZone: 'UTC' })} ${day.slice(0, 4)}`)).toBe(true);
  });
});

/* ================================================================== */

describe('behaviourOf for one student (BL4) and its route', () => {
  it('returns the year points, the Sent notes without their text and the points by term', async () => {
    clearNotes();
    const t = await classTeacher('7-A');
    const kid = rollOf('7-A')[0]!;
    await note(t, kid, '7-A', 'appreciation', 'SECRETTEXT-ONE is long enough.');
    await note(t, kid, '7-A', 'academic', 'SECRETTEXT-TWO is long enough.');
    const b = await note(t, kid, '7-A', 'behaviour', 'SECRETTEXT-THREE is long enough.');
    ok(await decide(await anjali(), b, { decision: 'approve' }));
    const r = ok<StudentBehaviourDto>(await call('GET', `${D}/students/${kid.id}/behaviour`, await anjali()));
    expect(r).toMatchObject({ studentId: kid.id, appreciation: 1, behaviour: 1, points: 0, termId: null });
    expect(r.notes.map((n) => [n.category, n.point])).toEqual([
      ['appreciation', 1],
      ['academic', 0],
      ['behaviour', -1],
    ]);
    expect(r.notes.every((n) => n.writerName !== '')).toBe(true);
    expect(JSON.stringify(r)).not.toContain('SECRETTEXT');
    expect(r.byTerm.length).toBe(currentYear().terms.length);
    const inside = currentYear().terms.find((x) => x.start <= day && day <= x.end);
    if (inside) {
      const term = ok<StudentBehaviourDto>(await call('GET', `${D}/students/${kid.id}/behaviour`, await kiran(), undefined, { termId: inside.id }));
      expect(term.termId).toBe(inside.id);
      expect(term.points).toBe(0);
      expect(term.notes).toHaveLength(3);
      expect(r.byTerm.find((x) => x.termId === inside.id)!.points).toBe(0);
    }
  });

  it('works for the other flows as a plain function and leaves out withdrawn notes', async () => {
    clearNotes();
    const kid = rollOf('7-A')[0]!;
    const t = await classTeacher('7-A');
    const id = await note(t, kid, '7-A', 'appreciation');
    expect(behaviourOfStudent(getDb(), 'sch_bop', kid.id, currentYear().id)).toMatchObject({ points: 1, appreciation: 1 });
    ok(await withdraw(t, id));
    expect(behaviourOfStudent(getDb(), 'sch_bop', kid.id, currentYear().id)).toMatchObject({ points: 0, notes: [] });
    expect(behaviourOfStudent(getDb(), 'sch_bop', kid.id, 'yr_nobody')).toBeNull();
  });

  it('answers 404 for a child outside the scope or unknown, 400 for an unknown term, 403 for a role that may not read points', async () => {
    const kid = rollOf('7-A')[0]!;
    expect(status(await call('GET', `${D}/students/${kid.id}/behaviour`, await isha()))).toBe(404);
    expect(status(await call('GET', `${D}/students/${kid.id}/behaviour`, await sunil()))).toBe(404);
    expect(status(await call('GET', `${D}/students/stu_nobody/behaviour`, await kiran()))).toBe(404);
    expect(status(await call('GET', `${D}/students/${kid.id}/behaviour`, await kiran(), undefined, { termId: 'term_nobody' }))).toBe(400);
    for (const t of [await rohan(), await meena(), await maths()]) expect(status(await call('GET', `${D}/students/${kid.id}/behaviour`, t))).toBe(403);
  });

  it('is the same figure as the points on the student Notes tab', async () => {
    const kid = aarav();
    const tab = ok<StudentNotesDto>(await call('GET', `${D}/students/${kid.id}/notes`, await kiran()));
    const r = ok<StudentBehaviourDto>(await call('GET', `${D}/students/${kid.id}/behaviour`, await kiran()));
    expect(r.points).toBe(tab.behaviourPoints);
  });
});

/* ================================================================== */

describe('Home cards of notes (b21)', () => {
  it('gives a teacher the replies waiting and the returned notes, and a class teacher the not seen count of the division', async () => {
    const t = await classTeacher('2-A');
    const before = await home(t);
    expect(before.needsReply).not.toBeNull();
    expect(before.returned).not.toBeNull();
    expect(before.toCheck).toBeNull();
    expect(before.waitingForApproval).toBeNull();
    expect(before.month).toBeNull();
    expect(before.notSeenDays).toBe(2);
    const list = ok<NotSeenDto>(await call('GET', `${N}/not-seen`, t));
    expect((await home(t)).notSeenInClass).toBe(list.total);

    const kid = aarav();
    const general = await note(t, kid, '2-A', 'general');
    ok(await call('POST', `/parent/diary/notes/${general}/replies`, await nirav(), { text: 'Thank you, we will send it.', clientRequestId: rid() }));
    expect((await home(t)).needsReply).toBe(before.needsReply! + 1);
    ok(await call('POST', `${N}/${general}/replies`, t, { text: 'Thank you.', clientRequestId: rid() }));
    expect((await home(t)).needsReply).toBe(before.needsReply!);

    const spare = rollOf('2-A').filter((s) => s.id !== kid.id)[3]!;
    const behaviour = await note(t, spare, '2-A', 'behaviour');
    ok(await decide(await sunil(), behaviour, { decision: 'return', reason: 'Please say what happened in the child own words.' }));
    expect((await home(t)).returned).toBe(before.returned! + 1);
  });

  it('gives a subject teacher with no division a null not seen count', async () => {
    const h = await home(await maths());
    expect(h.notSeenInClass).toBeNull();
    expect(h.needsReply).toBe(0);
    expect(h.returned).toBe(0);
  });

  it('gives the Coordinator, the Section Head and the Vice Principal the notes they can decide', async () => {
    for (const t of [await anjali(), await sunil(), await sunita()]) {
      const h = await home(t);
      const check = ok<NoteCheckDto>(await call('GET', `${N}/check`, t));
      expect(h.toCheck).toBe(check.decidable);
      expect(h.needsReply).toBeNull();
      expect(h.waitingForApproval).toBeNull();
      expect(h.month).toBeNull();
    }
    const before = (await home(await sunil())).toCheck!;
    const t = await classTeacher('2-A');
    await note(t, rollOf('2-A').filter((s) => s.id !== aarav().id)[5]!, '2-A', 'behaviour');
    expect((await home(await sunil())).toCheck).toBe(before + 1);
    expect((await home(await anjali())).toCheck).toBe((ok<NoteCheckDto>(await call('GET', `${N}/check`, await anjali()))).decidable);
  });

  it('gives the Principal the waiting notes, the notes not seen and the figures of the month', async () => {
    const k = await kiran();
    const h = await home(k);
    const check = ok<NoteCheckDto>(await call('GET', `${N}/check`, k));
    expect(h.waitingForApproval).toBe(check.total);
    const overview = ok<NotesOverviewDto>(await call('GET', `${D}/overview/notes`, k));
    expect(h.notSeenInSchool).toBe(overview.tiles.notSeen);
    expect(h.month).toEqual({ label: overview.monthLabel, notes: overview.tiles.notesThisMonth, appreciation: overview.tiles.appreciation, behaviour: overview.tiles.behaviour, acknowledgedPercent: overview.tiles.acknowledgedPercent });
    expect(h.needsReply).toBeNull();
    const t = await classTeacher('2-A');
    await note(t, rollOf('2-A').filter((s) => s.id !== aarav().id)[6]!, '2-A', 'behaviour');
    expect((await home(k)).waitingForApproval).toBe(h.waitingForApproval! + 1);
  });

  it('shows no staff card to the Administrative Officer, other staff and a Trustee, and never changes data when read', async () => {
    const empty = { needsReply: null, returned: null, notSeenInClass: null, toCheck: null, waitingForApproval: null, notSeenInSchool: null, month: null, notSeenDays: 2 };
    for (const t of [await rohan(), await rakesh(), await meena()]) expect(await home(t)).toEqual(empty);
    const db = getDb();
    const t = await classTeacher('2-A');
    const k = await kiran();
    await home(t);
    await home(k); // the first read of the lists may release a held reply (14b-II); the Home read itself must not write
    const before = JSON.stringify(db.notes) + db.outbox.length;
    await home(t);
    await home(k);
    expect(JSON.stringify(db.notes) + db.outbox.length).toBe(before);
  });

  it('keeps the parent card on the chips: one new note for Aarav until a guardian opens it, nothing else', async () => {
    const chips = ok<ParentDiaryDto>(await call('GET', '/parent/diary', await nirav()));
    const aaravChip = chips.children.find((c) => c.studentId === aarav().id)!;
    expect(aaravChip.newNotes).toBeGreaterThanOrEqual(1);
    const t = await classTeacher('2-A');
    const id = await note(t, aarav(), '2-A', 'general');
    expect(ok<ParentDiaryDto>(await call('GET', '/parent/diary', await nirav())).children.find((c) => c.studentId === aarav().id)!.newNotes).toBe(aaravChip.newNotes + 1);
    ok(await call('POST', `/parent/diary/notes/${id}/acknowledge`, await nirav()));
    expect(ok<ParentDiaryDto>(await call('GET', '/parent/diary', await nirav())).children.find((c) => c.studentId === aarav().id)!.newNotes).toBe(aaravChip.newNotes);
  });

  it('lists the notes of the card in the class list for a class teacher with the same figures as the lists', async () => {
    const t = await classTeacher('2-A');
    const list = ok<NoteListDto>(await call('GET', N, t, undefined, { tab: 'needs_reply' }));
    expect((await home(t)).needsReply).toBe(list.tabs.needs_reply);
    const returned = ok<NoteListDto>(await call('GET', N, t, undefined, { tab: 'returned' }));
    expect((await home(t)).returned).toBe(returned.tabs.returned);
  });
});

describe('a note a day old', () => {
  it('uses the day the note was sent for the month, not the day it was written', async () => {
    clearNotes();
    const t = await classTeacher('7-A');
    const id = await note(t, rollOf('7-A')[0]!, '7-A', 'appreciation');
    noteOf(id).sentAt = Date.parse(`${day}T10:00:00+05:30`) - 40 * DAY;
    const past = new Date(noteOf(id).sentAt! + 5.5 * 3_600_000).toISOString().slice(0, 7);
    if (past >= currentYear().start.slice(0, 7)) expect((await logOk(await kiran(), { month: past })).tiles.appreciation).toBe(1);
  });
});
