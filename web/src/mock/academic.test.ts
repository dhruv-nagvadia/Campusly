import { beforeEach, describe, expect, it } from 'vitest';
import type {
  ClassesDto,
  OverrideDto,
  PeriodsDto,
  RoomsDto,
  StreamsDto,
  SubjectsDto,
  TemplateLoadDto,
  TemplatePreviewDto,
  YearDto,
  YearInput,
  YearListDto,
} from '@/api/dto/academic';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import { addDaysIso, addMonthsIso, weekDayName } from '@/domain/academic';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '.';

type Res = { data: unknown } | { error: { status: number; data: { code: string; message: string; fields?: Record<string, string> } } };

const call = (method: string, url: string, token: string, body?: unknown): Promise<Res> => handleMockRequest({ method, url, body, token });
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

const owner = () => signIn('9825020001', (w) => w.kind === 'trust'); // Harish Patel
const fullAccess = () => signIn('9825020002', (w) => w.kind === 'trust'); // Priya Nair
const approver = () => signIn('9825020003', (w) => w.kind === 'trust'); // Anil Kumar
const principal = () => signIn('9825030001', (w) => w.roleKey === 'principal'); // Kiran Desai
const vice = () => signIn('9825030002', (w) => w.roleKey === 'vice_principal'); // Sunita Mehta
const coordinator = () => signIn('9825030006', (w) => w.roleKey === 'coordinator'); // Anjali Mehta, Middle and Secondary
const officer = () => signIn('9825040001', (w) => w.roleKey === 'administrative_officer'); // Rohan Patel
const teacher = () => signIn('9825050001', (w) => w.roleKey === 'teacher'); // Isha Menon

const BOP = '/schools/sch_bop';

beforeEach(() => {
  setMockLatency(0, 0);
  useFreshMockDb();
});

const years = async (t: string, school = BOP) => ok<YearListDto>(await call('GET', `${school}/years`, t));
const yearOf = async (t: string, status: 'current' | 'upcoming' | 'closed', school = BOP) => {
  const list = await years(t, school);
  const y = list.years.find((x) => x.status === status);
  if (!y) throw new Error(`no ${status} year`);
  return y;
};
const year = async (t: string, yid: string, school = BOP) => ok<YearDto>(await call('GET', `${school}/years/${yid}`, t));
const classes = async (t: string, yid: string, school = BOP) => ok<ClassesDto>(await call('GET', `${school}/years/${yid}/classes`, t));
const cls = (d: ClassesDto, key: string) => {
  const c = d.classes.find((x) => x.key === key);
  if (!c) throw new Error(`no class ${key}`);
  return c;
};

const oneTerm = (start: string, end: string) => [{ name: 'Term 1', start, end }];

/** A valid year form after the last one of the school. */
async function nextYear(t: string, extra: Partial<YearInput> = {}): Promise<YearInput> {
  const list = await years(t);
  return {
    start: list.suggested.start,
    end: list.suggested.end,
    terms: [
      { name: 'Term 1', start: list.suggested.start, end: addDaysIso(addMonthsIso(list.suggested.start, 6), -1) },
      { name: 'Term 2', start: addMonthsIso(list.suggested.start, 6), end: list.suggested.end },
    ],
    workingDays: list.defaults.workingDays.filter((d) => d !== 'Sat'),
    saturdayRule: list.defaults.saturdayRule,
    startClasses: 'none',
    ...extra,
  };
}

describe('years: list and create', () => {
  it('lists the demo years of Bopal and suggests the next dates', async () => {
    const t = await principal();
    const list = await years(t);
    expect(list.years.map((y) => y.status).sort()).toEqual(['closed', 'current', 'upcoming']);
    expect(list.can.create).toBe(true);
    expect(list.suggested.end > list.suggested.start).toBe(true);
    expect(list.suggested.start > list.years[0]!.end).toBe(true);
  });

  it('only some roles may create a year; a teacher or a Vice Principal cannot', async () => {
    const body = await nextYear(await principal());
    for (const t of [await teacher(), await vice(), await officer(), await coordinator()]) {
      expect(code(await call('POST', `${BOP}/years`, t, body))).toBe('NOT_ALLOWED');
    }
    expect(code(await call('POST', `${BOP}/years`, await approver(), body))).toBe('READ_ONLY');
    expect(code(await call('POST', `${BOP}/years`, await fullAccess(), body))).toBe('OK');
  });

  it('refuses a year that overlaps or repeats another, and bad terms', async () => {
    const t = await principal();
    const upcoming = await yearOf(t, 'upcoming');
    const body = await nextYear(t);
    // The suggestion is after the upcoming year; one that starts inside it overlaps.
    const overlap = await call('POST', `${BOP}/years`, t, { ...body, start: addDaysIso(upcoming.start, 10), terms: oneTerm(addDaysIso(upcoming.start, 10), body.end) });
    expect(code(overlap)).toBe('YEAR_OVERLAP');
    const badTerm = await call('POST', `${BOP}/years`, t, { ...body, terms: [{ name: 'Term 1', start: body.start, end: addDaysIso(body.start, 1000) }] });
    expect(code(badTerm)).toBe('VALIDATION_ERROR');
    expect(Object.keys(fields(badTerm)).some((k) => k.startsWith('terms'))).toBe(true);
    const short = await call('POST', `${BOP}/years`, t, { ...body, end: body.start });
    expect(fields(short)['end']).toBeTruthy();
  });

  it('asks to confirm a year that is not about 12 months, then accepts it', async () => {
    const t = await principal();
    const body = await nextYear(t);
    const short = { ...body, end: addDaysIso(addMonthsIso(body.start, 6), -1), terms: oneTerm(body.start, addDaysIso(addMonthsIso(body.start, 6), -1)) };
    expect(code(await call('POST', `${BOP}/years`, t, short))).toBe('CONFIRM_LENGTH');
    const long = { ...body, end: addDaysIso(addMonthsIso(body.start, 30), -1), terms: oneTerm(body.start, addDaysIso(addMonthsIso(body.start, 30), -1)) };
    expect(code(await call('POST', `${BOP}/years`, t, { ...long, confirmLength: true }))).toBe('VALIDATION_ERROR');
    const made = ok<YearDto>(await call('POST', `${BOP}/years`, t, { ...short, confirmLength: true }));
    expect(made.status).toBe('upcoming');
  });

  it('creates a year with the Gujarat holidays and the classes of the school profile', async () => {
    const t = await owner();
    const body = await nextYear(t, { loadHolidays: true, startClasses: 'profile' });
    const made = ok<YearDto>(await call('POST', `${BOP}/years`, t, body));
    expect(made.classCount).toBe(15);
    expect(made.holidays.every((h) => h.source === 'template')).toBe(true);
    const list = await classes(t, made.id);
    expect(list.summary.classes).toBe(15);
    expect(cls(list, '11').divisions.length).toBe(4);
    expect(cls(list, '3').divisions.map((d) => d.name)).toEqual(['A']);
    expect(cls(list, '3').divisions[0]!.capacity).toBe(40);
    expect(cls(list, 'nursery').divisions[0]!.capacity).toBe(25);
  });

  it('copies the structure of another year, but not students or class teachers', async () => {
    const t = await principal();
    const current = await yearOf(t, 'current');
    const db = getDb();
    const first = db.divisions.find((d) => d.yearId === current.id)!;
    first.classTeacherId = db.staff[0]!.id;
    const body = await nextYear(t, { startClasses: 'copy', copyFromYearId: current.id });
    const made = ok<YearDto>(await call('POST', `${BOP}/years`, t, body));
    const from = await classes(t, current.id);
    const to = await classes(t, made.id);
    expect(to.summary.divisions).toBe(from.summary.divisions);
    expect(to.classes.every((c) => c.enrolled === 0)).toBe(true);
    expect(to.classes.every((c) => c.teachersSet === 0)).toBe(true);
    expect(code(await call('POST', `${BOP}/years`, t, { ...body, startClasses: 'copy', copyFromYearId: undefined }))).toBe('VALIDATION_ERROR');
  });

  it('deletes an Upcoming year without classes, and refuses one that has data', async () => {
    const t = await principal();
    const made = ok<YearDto>(await call('POST', `${BOP}/years`, t, await nextYear(t)));
    expect(code(await call('DELETE', `${BOP}/years/${made.id}`, t))).toBe('OK');
    const withClasses = ok<YearDto>(await call('POST', `${BOP}/years`, t, await nextYear(t, { startClasses: 'profile' })));
    expect(code(await call('DELETE', `${BOP}/years/${withClasses.id}`, t))).toBe('YEAR_HAS_DATA');
    const current = await yearOf(t, 'current');
    expect(code(await call('DELETE', `${BOP}/years/${current.id}`, t))).toBe('YEAR_HAS_DATA');
  });

  it('edits a year and keeps holidays inside its dates', async () => {
    const t = await principal();
    const current = await year(t, (await yearOf(t, 'current')).id);
    const input: YearInput = { start: current.start, end: current.end, terms: current.terms, workingDays: current.workingDays, saturdayRule: current.saturdayRule };
    expect(code(await call('PATCH', `${BOP}/years/${current.id}`, t, { ...input, saturdayRule: 'all_working' }))).toBe('OK');
    const cut = await call('PATCH', `${BOP}/years/${current.id}`, t, { ...input, end: addDaysIso(current.start, 200), terms: oneTerm(current.start, addDaysIso(current.start, 200)) });
    expect(code(cut)).toBe('CONFIRM_LENGTH');
    const forced = await call('PATCH', `${BOP}/years/${current.id}`, t, { ...input, end: addDaysIso(current.start, 200), terms: oneTerm(current.start, addDaysIso(current.start, 200)), confirmLength: true });
    expect(code(forced)).toBe('OUTSIDE_DATES');
  });
});

describe('years: current, closed, reopened', () => {
  it('Make current closes the previous Current year', async () => {
    const t = await principal();
    const current = await yearOf(t, 'current');
    const upcoming = await yearOf(t, 'upcoming');
    expect((await year(t, upcoming.id)).current).toMatchObject({ name: current.name, classCount: 15, divisionCount: 28 });
    const made = ok<YearDto>(await call('POST', `${BOP}/years/${upcoming.id}/status`, t, { action: 'make_current' }));
    expect(made.status).toBe('current');
    expect((await year(t, current.id)).status).toBe('closed');
    const school = ok<{ academicYear: string }>(await call('GET', BOP, t));
    expect(school.academicYear).toBe(upcoming.name);
    expect(code(await call('POST', `${BOP}/years/${upcoming.id}/status`, t, { action: 'make_current' }))).toBe('NOT_UPCOMING');
  });

  it('a Closed year is read-only everywhere until an Owner reopens it with a reason', async () => {
    const p = await principal();
    const closed = await yearOf(p, 'closed');
    const day = addDaysIso(closed.start, 40);
    const holiday = { name: 'Extra day', type: 'school', date: day };
    expect(code(await call('POST', `${BOP}/years/${closed.id}/holidays`, p, holiday))).toBe('YEAR_CLOSED');
    expect(code(await call('POST', `${BOP}/years/${closed.id}/classes`, p, { key: '3', board: 'CBSE' }))).toBe('YEAR_CLOSED');
    expect((await year(p, closed.id)).can.reopen).toBe(false);
    expect(code(await call('POST', `${BOP}/years/${closed.id}/status`, p, { action: 'reopen', reason: 'Fix a mistake in marks' }))).toBe('NOT_ALLOWED');

    const o = await owner();
    expect(code(await call('POST', `${BOP}/years/${closed.id}/status`, o, { action: 'reopen', reason: 'short' }))).toBe('VALIDATION_ERROR');
    const reopened = ok<YearDto>(await call('POST', `${BOP}/years/${closed.id}/status`, o, { action: 'reopen', reason: 'Fix a mistake in marks' }));
    expect(reopened.reopened).toBe(true);
    expect(reopened.reopen?.reason).toBe('Fix a mistake in marks');
    expect(code(await call('POST', `${BOP}/years/${closed.id}/status`, o, { action: 'reopen', reason: 'Fix a mistake in marks' }))).toBe('NOT_CLOSED');
    // Changes are allowed again, and closing it again locks it.
    let day2 = day;
    while (weekDayName(day2) === 'Sun') day2 = addDaysIso(day2, 1);
    expect(code(await call('POST', `${BOP}/years/${closed.id}/holidays`, p, { ...holiday, date: day2 }))).toBe('OK');
    expect(code(await call('POST', `${BOP}/years/${closed.id}/status`, o, { action: 'close' }))).toBe('OK');
    expect((await year(o, closed.id)).reopened).toBe(false);
    expect(code(await call('POST', `${BOP}/years/${closed.id}/holidays`, p, { ...holiday, date: addDaysIso(day2, 1) }))).toBe('YEAR_CLOSED');
  });

  it('closes the Current year', async () => {
    const t = await principal();
    const current = await yearOf(t, 'current');
    const closed = ok<YearDto>(await call('POST', `${BOP}/years/${current.id}/status`, t, { action: 'close' }));
    expect(closed.status).toBe('closed');
    expect(closed.closedBy).toBe('Kiran Desai');
    expect(code(await call('POST', `${BOP}/years/${current.id}/status`, t, { action: 'close' }))).toBe('NOT_CURRENT');
  });
});

describe('calendar', () => {
  it('adds a holiday, refuses a repeat or a day outside the year', async () => {
    const t = await officer();
    const upcoming = await yearOf(t, 'upcoming');
    let date = addDaysIso(upcoming.start, 30);
    while (weekDayName(date) !== 'Wed') date = addDaysIso(date, 1);
    const made = ok<TemplateLoadDto>(await call('POST', `${BOP}/years/${upcoming.id}/holidays`, t, { name: 'Founder day', type: 'school', date }));
    expect(made.added).toBe(1);
    expect(made.year.holidays.find((h) => h.date === date)?.source).toBe('manual');
    const again = await call('POST', `${BOP}/years/${upcoming.id}/holidays`, t, { name: 'Founder day', type: 'school', date });
    expect(fields(again)['date']).toBe('Already a holiday');
    const outside = await call('POST', `${BOP}/years/${upcoming.id}/holidays`, t, { name: 'Early', type: 'school', date: addDaysIso(upcoming.start, -3) });
    expect(code(outside)).toBe('VALIDATION_ERROR');
    expect(fields(outside)['date']).toContain('Outside');
  });

  it('a range makes one holiday per working day and skips the weekly off days', async () => {
    const t = await principal();
    const upcoming = await yearOf(t, 'upcoming');
    let from = addDaysIso(upcoming.start, 60);
    while (weekDayName(from) !== 'Mon') from = addDaysIso(from, 1);
    const to = addDaysIso(from, 6); // Monday to Sunday
    const before = (await year(t, upcoming.id)).holidays.length;
    const made = ok<TemplateLoadDto>(await call('POST', `${BOP}/years/${upcoming.id}/holidays`, t, { name: 'Diwali break', type: 'school', from, to }));
    const dto = made.year;
    const added = dto.holidays.length - before;
    expect(added).toBe(made.added);
    expect(added).toBeGreaterThanOrEqual(4);
    expect(added).toBeLessThanOrEqual(6);
    expect(dto.holidays.some((h) => weekDayName(h.date) === 'Sun')).toBe(false);
  });

  it('loads the Gujarat list once and tells when it ends before the year does', async () => {
    const t = await principal();
    const made = ok<YearDto>(await call('POST', `${BOP}/years`, t, await nextYear(t)));
    expect(made.holidays.length).toBe(0);
    const first = ok<TemplateLoadDto>(await call('POST', `${BOP}/years/${made.id}/holidays/load-template`, t));
    expect(first.added).toBeGreaterThan(0);
    const second = ok<TemplateLoadDto>(await call('POST', `${BOP}/years/${made.id}/holidays/load-template`, t));
    expect(second.added).toBe(0);
    expect(first.year.templateUntil).toBe('2027-03-31');
  });

  it('shows the Gujarat list as a draft to review and adds only the dates accepted', async () => {
    const t = await principal();
    const made = ok<YearDto>(await call('POST', `${BOP}/years`, t, await nextYear(t)));
    const preview = ok<TemplatePreviewDto>(await call('GET', `${BOP}/years/${made.id}/holidays/template`, t));
    expect(preview.items.length).toBeGreaterThan(5);
    expect(preview.items.every((i) => !i.added)).toBe(true);
    const picked = preview.items.slice(0, 3).map((i) => i.date);
    const res = ok<TemplateLoadDto>(await call('POST', `${BOP}/years/${made.id}/holidays/load-template`, t, { dates: picked }));
    expect(res.added).toBe(3);
    expect(res.year.holidays.map((h) => h.date).sort()).toEqual([...picked].sort());
    const again = ok<TemplatePreviewDto>(await call('GET', `${BOP}/years/${made.id}/holidays/template`, t));
    expect(again.items.filter((i) => i.added).length).toBe(3);
    expect(ok<TemplateLoadDto>(await call('POST', `${BOP}/years/${made.id}/holidays/load-template`, t, { dates: [] })).added).toBe(0);
    expect(code(await call('GET', `${BOP}/years/${made.id}/holidays/template`, await teacher()))).toBe('NOT_ALLOWED');
  });

  it('starts a new year with all Saturdays working, half day', async () => {
    const t = await principal();
    const list = ok<YearListDto>(await call('GET', `${BOP}/years`, t));
    expect(list.defaults.saturdayRule).toBe('all_half_day');
  });

  it('removes a holiday and adds and removes an event', async () => {
    const t = await principal();
    const current = await year(t, (await yearOf(t, 'current')).id);
    const h = current.holidays[0]!;
    const removed = ok<YearDto>(await call('DELETE', `${BOP}/years/${current.id}/holidays/${h.id}`, t));
    expect(removed.holidays.some((x) => x.id === h.id)).toBe(false);
    expect(code(await call('DELETE', `${BOP}/years/${current.id}/holidays/${h.id}`, t))).toBe('NOT_FOUND');
    const withEvent = ok<YearDto>(await call('POST', `${BOP}/years/${current.id}/events`, t, { name: 'Science fair', date: addDaysIso(current.start, 90), noTeaching: false, note: 'Hall' }));
    const e = withEvent.events.find((x) => x.name === 'Science fair')!;
    expect(e.note).toBe('Hall');
    expect(code(await call('POST', `${BOP}/years/${current.id}/events`, t, { name: 'x', date: addDaysIso(current.start, 90), noTeaching: false }))).toBe('VALIDATION_ERROR');
    expect(ok<YearDto>(await call('DELETE', `${BOP}/years/${current.id}/events/${e.id}`, t)).events.some((x) => x.id === e.id)).toBe(false);
  });

  it('a Vice Principal and a teacher can only look', async () => {
    const current = await yearOf(await principal(), 'current');
    for (const t of [await vice(), await teacher()]) {
      const y = await year(t, current.id);
      expect(y.can.calendar).toBe(false);
      expect(y.readOnlyReason).toBeTruthy();
      expect(code(await call('POST', `${BOP}/years/${current.id}/events`, t, { name: 'Quiz', date: addDaysIso(current.start, 90), noTeaching: false }))).toBe('NOT_ALLOWED');
    }
  });
});

describe('classes and divisions', () => {
  it('Bopal has 28 divisions in the Current year, with rooms for each', async () => {
    const t = await principal();
    const d = await classes(t, (await yearOf(t, 'current')).id);
    expect(d.summary.classes).toBe(15);
    expect(d.summary.divisions).toBe(28);
    expect(d.can).toEqual({ structure: true, divisions: true });
    expect(d.addable).toEqual([]);
    expect(cls(d, 'nursery').activity).toBe(true);
    expect(cls(d, '12').hasStreams).toBe(true);
    expect(d.classes.every((c) => c.divisions.every((dv) => dv.roomId))).toBe(true);
  });

  it('adds a division, refuses a repeated name and a room another division has', async () => {
    const t = await principal();
    const yid = (await yearOf(t, 'current')).id;
    const d = await classes(t, yid);
    const c3 = cls(d, '3');
    const roomTaken = c3.divisions[0]!.roomId!;
    expect(code(await call('POST', `${BOP}/classes/${c3.id}/divisions`, t, { name: 'A', capacity: 40 }))).toBe('DIVISION_EXISTS');
    expect(code(await call('POST', `${BOP}/classes/${c3.id}/divisions`, t, { name: 'a', capacity: 40 }))).toBe('DIVISION_EXISTS');
    const taken = await call('POST', `${BOP}/classes/${c3.id}/divisions`, t, { name: 'C', capacity: 40, roomId: roomTaken });
    expect(code(taken)).toBe('ROOM_TAKEN');
    expect(code(await call('POST', `${BOP}/classes/${c3.id}/divisions`, t, { name: 'C', capacity: 0 }))).toBe('VALIDATION_ERROR');
    const made = ok<ClassesDto>(await call('POST', `${BOP}/classes/${c3.id}/divisions`, t, { name: 'C', capacity: 38 }));
    expect(cls(made, '3').divisions.map((x) => x.label)).toEqual(['3-A', '3-B', '3-C']);
    expect(made.summary.divisions).toBe(29);
    expect(ok<{ counts: { divisions: number } }>(await call('GET', BOP, t)).counts.divisions).toBe(29);
  });

  it('Classes 11 and 12 need a stream for a new division', async () => {
    const t = await principal();
    const d = await classes(t, (await yearOf(t, 'current')).id);
    const c11 = cls(d, '11');
    expect(code(await call('POST', `${BOP}/classes/${c11.id}/divisions`, t, { name: 'D', capacity: 40 }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', `${BOP}/classes/${c11.id}/divisions`, t, { name: 'D', capacity: 40, stream: 'nope' }))).toBe('VALIDATION_ERROR');
    const made = ok<ClassesDto>(await call('POST', `${BOP}/classes/${c11.id}/divisions`, t, { name: 'D', capacity: 40, stream: 'commerce' }));
    expect(cls(made, '11').divisions.find((x) => x.name === 'D')?.streamLabel).toBe('Commerce');
  });

  it('asks before a capacity below the students placed, and keeps the room', async () => {
    const t = await principal();
    const d = await classes(t, (await yearOf(t, 'current')).id);
    const dv = cls(d, '5').divisions[0]!;
    expect(dv.enrolled).toBeGreaterThan(10);
    const low = { name: dv.name, capacity: 10, roomId: dv.roomId ?? undefined };
    expect(code(await call('PATCH', `${BOP}/divisions/${dv.id}`, t, low))).toBe('CONFIRM_CAPACITY');
    const done = ok<ClassesDto>(await call('PATCH', `${BOP}/divisions/${dv.id}`, t, { ...low, confirmed: true }));
    expect(cls(done, '5').divisions[0]!.capacity).toBe(10);
    // Without a room in the body the room is cleared.
    const cleared = ok<ClassesDto>(await call('PATCH', `${BOP}/divisions/${dv.id}`, t, { name: dv.name, capacity: 45 }));
    expect(cls(cleared, '5').divisions[0]!.roomId).toBeNull();
  });

  it('does not delete a division or class that has students, nor the last division', async () => {
    const t = await principal();
    const yid = (await yearOf(t, 'current')).id;
    const d = await classes(t, yid);
    const c4 = cls(d, '4');
    expect(code(await call('DELETE', `${BOP}/divisions/${c4.divisions[0]!.id}`, t))).toBe('DIVISION_HAS_STUDENTS');
    expect(code(await call('DELETE', `${BOP}/classes/${c4.id}`, t))).toBe('CLASS_HAS_STUDENTS');
    // Empty the second division of class 6, then delete it, then the last one is refused.
    const c6 = cls(d, '6');
    const db = getDb();
    for (const dv of db.divisions.filter((x) => x.classId === c6.id)) dv.enrolled = 0;
    expect(code(await call('DELETE', `${BOP}/divisions/${c6.divisions[1]!.id}`, t))).toBe('OK');
    expect(code(await call('DELETE', `${BOP}/divisions/${c6.divisions[0]!.id}`, t))).toBe('LAST_DIVISION');
    expect(code(await call('DELETE', `${BOP}/classes/${c6.id}`, t))).toBe('OK');
    const after = await classes(t, yid);
    expect(after.addable.map((a) => a.key)).toEqual(['6']);
    const readd = ok<ClassesDto>(await call('POST', `${BOP}/years/${yid}/classes`, t, { key: '6', board: 'CBSE' }));
    expect(cls(readd, '6').divisions.length).toBe(1);
    expect(code(await call('POST', `${BOP}/years/${yid}/classes`, t, { key: '6', board: 'CBSE' }))).toBe('CLASS_EXISTS');
    expect(code(await call('POST', `${BOP}/years/${yid}/classes`, t, { key: '6', board: 'GSEB' }))).toBe('NOT_IN_PROFILE');
  });

  it('saves the default capacity for new divisions only', async () => {
    const t = await principal();
    const yid = (await yearOf(t, 'current')).id;
    expect(code(await call('PUT', `${BOP}/division-defaults`, t, { capacity: 90, prePrimary: 20 }))).toBe('VALIDATION_ERROR');
    ok(await call('PUT', `${BOP}/division-defaults`, t, { capacity: 36, prePrimary: 20 }));
    const d = await classes(t, yid);
    expect(d.defaults).toEqual({ capacity: 36, prePrimary: 20 });
    expect(cls(d, '3').divisions[0]!.capacity).toBe(40);
    const made = ok<YearDto>(await call('POST', `${BOP}/years`, t, await nextYear(t, { startClasses: 'profile' })));
    const fresh = await classes(t, made.id);
    expect(cls(fresh, '3').divisions[0]!.capacity).toBe(36);
    expect(cls(fresh, 'jr_kg').divisions[0]!.capacity).toBe(20);
  });

  it('a Coordinator changes divisions only inside their scope and cannot add classes', async () => {
    const t = await coordinator(); // Middle and Secondary: Classes 6 to 10
    const yid = (await yearOf(t, 'current')).id;
    const d = await classes(t, yid);
    expect(d.can).toEqual({ structure: false, divisions: true });
    expect(cls(d, '7').canEdit).toBe(true);
    expect(cls(d, '3').canEdit).toBe(false);
    expect(code(await call('POST', `${BOP}/classes/${cls(d, '7').id}/divisions`, t, { name: 'C', capacity: 40 }))).toBe('OK');
    expect(code(await call('POST', `${BOP}/classes/${cls(d, '3').id}/divisions`, t, { name: 'C', capacity: 40 }))).toBe('OUT_OF_SCOPE');
    expect(code(await call('POST', `${BOP}/years/${yid}/classes`, t, { key: '7', board: 'CBSE' }))).toBe('NOT_ALLOWED');
    expect(code(await call('DELETE', `${BOP}/classes/${cls(d, '7').id}`, t))).toBe('NOT_ALLOWED');
    expect(code(await call('PUT', `${BOP}/division-defaults`, t, { capacity: 40, prePrimary: 25 }))).toBe('NOT_ALLOWED');
  });

  it('a teacher can only look', async () => {
    const t = await teacher();
    const d = await classes(t, (await yearOf(t, 'current')).id);
    expect(d.can).toEqual({ structure: false, divisions: false });
    expect(d.readOnlyReason).toBe('Your role can only view this.');
    expect(code(await call('POST', `${BOP}/classes/${cls(d, '3').id}/divisions`, t, { name: 'C', capacity: 40 }))).toBe('NOT_ALLOWED');
  });

  it('keeps data of the closed year out of the way of the current one', async () => {
    const t = await principal();
    const closed = await classes(t, (await yearOf(t, 'closed')).id);
    expect(closed.can).toEqual({ structure: false, divisions: false });
    expect(closed.readOnlyReason).toContain('closed');
    expect(code(await call('DELETE', `${BOP}/classes/${cls(closed, '3').id}`, t))).toBe('YEAR_CLOSED');
  });
});

describe('streams and elective groups', () => {
  async function class11(t: string) {
    const yid = (await yearOf(t, 'current')).id;
    const c = cls(await classes(t, yid), '11');
    return { c, streams: ok<StreamsDto>(await call('GET', `${BOP}/classes/${c.id}/streams`, t)) };
  }

  it('shows each stream with its subjects and the starter electives', async () => {
    const { streams } = await class11(await principal());
    expect(streams.streams.map((s) => s.key)).toEqual(['science_pcm', 'science_pcb', 'commerce']);
    expect(streams.groups.map((g) => g.name).sort()).toEqual(['Fifth subject', 'Optional subject']);
    expect(streams.streams[0]!.subjects.length).toBeGreaterThan(3);
    expect(streams.can.edit).toBe(true);
  });

  it('adds, edits and deletes a group, with its rules', async () => {
    const t = await principal();
    const { c, streams } = await class11(t);
    const pick = streams.subjects.filter((s) => ['HIN', 'GUJ', 'SAN'].includes(s.code));
    expect(pick.length).toBe(3);
    const base = { name: 'Second language', stream: 'commerce', chooseN: 1, subjectIds: pick.map((p) => p.id), periods: 4 };
    const made = ok<StreamsDto>(await call('POST', `${BOP}/classes/${c.id}/electives`, t, base));
    const g = made.groups.find((x) => x.name === 'Second language')!;
    expect(g.subjects.length).toBe(3);
    expect(code(await call('POST', `${BOP}/classes/${c.id}/electives`, t, base))).toBe('GROUP_EXISTS');
    expect(code(await call('POST', `${BOP}/classes/${c.id}/electives`, t, { ...base, name: 'Other' }))).toBe('SUBJECT_IN_GROUP');
    expect(code(await call('POST', `${BOP}/classes/${c.id}/electives`, t, { ...base, name: 'One only', subjectIds: [pick[0]!.id] }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', `${BOP}/classes/${c.id}/electives`, t, { ...base, name: 'All', chooseN: 3 }))).toBe('VALIDATION_ERROR');
    const compulsory = made.streams.find((s) => s.key === 'commerce')!.subjects[0]!;
    const clash = await call('POST', `${BOP}/classes/${c.id}/electives`, t, { ...base, name: 'Clash', subjectIds: [compulsory.subjectId, pick[0]!.id] });
    expect(code(clash)).toBe('SUBJECT_COMPULSORY');
    expect(code(await call('POST', `${BOP}/classes/${c.id}/electives`, t, { ...base, name: 'Arts', stream: 'humanities' }))).toBe('VALIDATION_ERROR');
    const edited = ok<StreamsDto>(await call('PATCH', `${BOP}/electives/${g.id}`, t, { ...base, name: 'Second language (renamed)', periods: 3 }));
    expect(edited.groups.find((x) => x.id === g.id)?.periods).toBe(3);
    const gone = ok<StreamsDto>(await call('DELETE', `${BOP}/electives/${g.id}`, t));
    expect(gone.groups.some((x) => x.id === g.id)).toBe(false);
  });

  it('a class without streams shows one block', async () => {
    const t = await principal();
    const yid = (await yearOf(t, 'current')).id;
    const c = cls(await classes(t, yid), '3');
    const s = ok<StreamsDto>(await call('GET', `${BOP}/classes/${c.id}/streams`, t));
    expect(s.streams.length).toBe(1);
    expect(s.streams[0]!.key).toBe('');
    expect(s.class.hasStreams).toBe(false);
  });

  it('removing the last division of a stream removes its subjects and groups', async () => {
    const t = await principal();
    const { c } = await class11(t);
    const db = getDb();
    const pcb = db.divisions.filter((d) => d.classId === c.id && d.stream === 'science_pcb');
    for (const d of pcb) d.enrolled = 0;
    ok(await call('DELETE', `${BOP}/divisions/${pcb[0]!.id}`, t));
    const after = ok<StreamsDto>(await call('GET', `${BOP}/classes/${c.id}/streams`, t));
    expect(after.streams.map((s) => s.key)).toEqual(['science_pcm', 'commerce']);
    expect(db.classSubjects.some((x) => x.classId === c.id && x.stream === 'science_pcb')).toBe(false);
  });
});

describe('subjects', () => {
  const subjects = async (t: string) => ok<SubjectsDto>(await call('GET', `${BOP}/subjects`, t));

  it('lists the loaded subjects, with those used in classes marked', async () => {
    const t = await principal();
    const list = await subjects(t);
    expect(list.subjects.length).toBeGreaterThan(15);
    expect(list.subjects.find((s) => s.code === 'ENG')?.inUse).toBe(true);
    expect(list.can.edit).toBe(true);
  });

  it('adds a subject with a unique code and name, and uppercases the code', async () => {
    const t = await principal();
    const body = { name: 'Robotics', code: 'rob', type: 'co_scholastic', boardCode: '' };
    const made = ok<SubjectsDto>(await call('POST', `${BOP}/subjects`, t, body));
    expect(made.subjects.find((s) => s.name === 'Robotics')?.code).toBe('ROB');
    expect(fields(await call('POST', `${BOP}/subjects`, t, { ...body, name: 'Robotics 2' }))['code']).toBe('Code already used');
    expect(fields(await call('POST', `${BOP}/subjects`, t, { ...body, code: 'ROBO' }))['name']).toBeTruthy();
    expect(code(await call('POST', `${BOP}/subjects`, t, { ...body, code: 'R1' }))).toBe('VALIDATION_ERROR');
  });

  it('deletes an unused subject, and only marks a used one inactive', async () => {
    const t = await principal();
    const made = ok<SubjectsDto>(await call('POST', `${BOP}/subjects`, t, { name: 'Robotics', code: 'ROB', type: 'co_scholastic' }));
    const rob = made.subjects.find((s) => s.code === 'ROB')!;
    expect(code(await call('DELETE', `${BOP}/subjects/${rob.id}`, t))).toBe('OK');
    const eng = (await subjects(t)).subjects.find((s) => s.code === 'ENG')!;
    expect(code(await call('DELETE', `${BOP}/subjects/${eng.id}`, t))).toBe('SUBJECT_IN_USE');
    expect(fields(await call('PATCH', `${BOP}/subjects/${eng.id}`, t, { name: eng.name, code: 'ENGL', type: eng.type }))['code']).toContain('cannot change');
    const off = ok<SubjectsDto>(await call('PATCH', `${BOP}/subjects/${eng.id}`, t, { name: 'English', code: 'ENG', type: eng.type, boardCode: eng.boardCode, active: false }));
    expect(off.subjects.find((s) => s.code === 'ENG')?.active).toBe(false);
  });

  it('a school made through the console loads the subject list of its boards', async () => {
    const db = getDb();
    expect(db.subjects.filter((s) => s.schoolId === 'sch_dst').length).toBeGreaterThan(10);
  });

  it('an Administrative Officer cannot change subjects', async () => {
    const t = await officer();
    const list = await subjects(t);
    expect(list.can.edit).toBe(false);
    expect(code(await call('POST', `${BOP}/subjects`, t, { name: 'Robotics', code: 'ROB', type: 'co_scholastic' }))).toBe('NOT_ALLOWED');
  });
});

describe('periods by class and a division of its own', () => {
  const periods = async (t: string, yid: string) => ok<PeriodsDto>(await call('GET', `${BOP}/years/${yid}/periods`, t));

  it('builds one column per class, and per stream in Classes 11 and 12, with totals', async () => {
    const t = await principal();
    const p = await periods(t, (await yearOf(t, 'current')).id);
    expect(p.columns.length).toBe(18);
    const c3 = p.columns.find((c) => c.label === 'Class 3')!;
    expect(c3.total).toBe(40);
    expect(c3.section).toBe('primary');
    expect(c3.editable).toBe(true);
    expect(p.columns.filter((c) => c.label.startsWith('Class 11')).length).toBe(3);
    const eng = p.rows.find((r) => r.subject.code === 'ENG')!;
    expect(eng.cells[c3.key]?.periods).toBeGreaterThan(0);
    expect(p.bellPeriods).toBeNull();
    expect(p.can.edit).toBe(true);
  });

  it('saves changes, a custom board code, and removing a subject', async () => {
    const t = await principal();
    const yid = (await yearOf(t, 'current')).id;
    const p = await periods(t, yid);
    const col = p.columns.find((c) => c.label === 'Class 3')!;
    const eng = p.rows.find((r) => r.subject.code === 'ENG')!;
    const rob = ok<SubjectsDto>(await call('POST', `${BOP}/subjects`, t, { name: 'Robotics', code: 'ROB', type: 'co_scholastic' })).subjects.find((s) => s.code === 'ROB')!;
    const saved = ok<PeriodsDto>(
      await call('PUT', `${BOP}/years/${yid}/periods`, t, {
        cells: [
          { classId: col.classId, stream: '', subjectId: eng.subject.id, periods: 7 },
          { classId: col.classId, stream: '', subjectId: rob.id, periods: 1, boardCode: '999' },
        ],
      }),
    );
    expect(saved.rows.find((r) => r.subject.code === 'ENG')!.cells[col.key]?.periods).toBe(7);
    expect(saved.rows.find((r) => r.subject.code === 'ROB')!.cells[col.key]).toMatchObject({ periods: 1, boardCode: '999', effectiveCode: '999' });
    expect(saved.columns.find((c) => c.key === col.key)?.total).toBe(40 - (eng.cells[col.key]?.periods ?? 0) + 7 + 1);
    const removed = ok<PeriodsDto>(await call('PUT', `${BOP}/years/${yid}/periods`, t, { cells: [{ classId: col.classId, stream: '', subjectId: rob.id, periods: null }] }));
    expect(removed.rows.find((r) => r.subject.code === 'ROB')!.cells[col.key]).toBeNull();
  });

  it('keeps a board code for one class only and goes back to the subject default with null', async () => {
    const t = await principal();
    const yid = (await yearOf(t, 'current')).id;
    const p = await periods(t, yid);
    const col = p.columns.find((c) => c.label === 'Class 3')!;
    const eng = p.rows.find((r) => r.subject.code === 'ENG')!;
    const cell = (x: PeriodsDto) => x.rows.find((r) => r.subject.code === 'ENG')!.cells[col.key]!;
    const put = async (boardCode: string | null) =>
      ok<PeriodsDto>(await call('PUT', `${BOP}/years/${yid}/periods`, t, { cells: [{ classId: col.classId, stream: '', subjectId: eng.subject.id, periods: cell(p).periods, boardCode }] }));
    expect(cell(await put('301'))).toMatchObject({ boardCode: '301', effectiveCode: '301' });
    expect(cell(await put(''))).toMatchObject({ boardCode: '', effectiveCode: '' });
    expect(cell(await put(null))).toMatchObject({ boardCode: null, effectiveCode: eng.subject.boardCode });
  });

  it('gives pre-primary four activity subjects with periods', async () => {
    const t = await principal();
    const p = await periods(t, (await yearOf(t, 'current')).id);
    const nursery = p.columns.find((c) => c.label === 'Nursery')!;
    expect(nursery.section).toBe('pre_primary');
    const names = p.rows.filter((r) => r.cells[nursery.key]).map((r) => r.subject.code);
    expect(names.sort()).toEqual(['ART', 'LAN', 'NUM', 'PLY']);
    expect(nursery.total).toBe(20);
  });

  it('refuses a bad number, a subject already in an elective group, and a closed year', async () => {
    const t = await principal();
    const yid = (await yearOf(t, 'current')).id;
    const p = await periods(t, yid);
    const col = p.columns.find((c) => c.label === 'Class 3')!;
    const eng = p.rows.find((r) => r.subject.code === 'ENG')!;
    expect(code(await call('PUT', `${BOP}/years/${yid}/periods`, t, { cells: [{ classId: col.classId, stream: '', subjectId: eng.subject.id, periods: 13 }] }))).toBe('VALIDATION_ERROR');
    expect(code(await call('PUT', `${BOP}/years/${yid}/periods`, t, { cells: [{ classId: col.classId, stream: 'zzz', subjectId: eng.subject.id, periods: 3 }] }))).toBe('NOT_FOUND');
    const col11 = p.columns.find((c) => c.stream === 'science_pcm')!;
    const group = getDb().electiveGroups.find((g) => g.classId === col11.classId && g.stream === 'science_pcm')!;
    const inGroup = group.subjectIds[0]!;
    const res = await call('PUT', `${BOP}/years/${yid}/periods`, t, { cells: [{ classId: col11.classId, stream: 'science_pcm', subjectId: inGroup, periods: 4 }] });
    expect(code(res)).toBe('SUBJECT_IN_GROUP');
    expect(fields(res)['cells']).toContain('elective group');
    const closed = await yearOf(t, 'closed');
    const cp = await periods(t, closed.id);
    expect(cp.can.edit).toBe(false);
    expect(code(await call('PUT', `${BOP}/years/${closed.id}/periods`, t, { cells: [{ classId: cp.columns[0]!.classId, stream: '', subjectId: eng.subject.id, periods: 3 }] }))).toBe('YEAR_CLOSED');
  });

  it('a Coordinator edits only the columns of their classes', async () => {
    const t = await coordinator();
    const yid = (await yearOf(t, 'current')).id;
    const p = await periods(t, yid);
    expect(p.columns.find((c) => c.label === 'Class 7')!.editable).toBe(true);
    const c3 = p.columns.find((c) => c.label === 'Class 3')!;
    expect(c3.editable).toBe(false);
    const eng = p.rows.find((r) => r.subject.code === 'ENG')!;
    expect(code(await call('PUT', `${BOP}/years/${yid}/periods`, t, { cells: [{ classId: c3.classId, stream: '', subjectId: eng.subject.id, periods: 5 }] }))).toBe('OUT_OF_SCOPE');
  });

  it('a division can run other periods than its class, and go back', async () => {
    const t = await principal();
    const yid = (await yearOf(t, 'current')).id;
    const c7 = cls(await classes(t, yid), '7');
    const dv = c7.divisions[1]!;
    const start = ok<OverrideDto>(await call('GET', `${BOP}/divisions/${dv.id}/override`, t));
    expect(start.overridden).toBe(false);
    expect(start.rows.length).toBeGreaterThan(5);
    const mat = start.rows.find((r) => r.name === 'Mathematics')!;
    const same = start.rows.find((r) => r.name !== 'Mathematics')!;
    const saved = ok<OverrideDto>(
      await call('PUT', `${BOP}/divisions/${dv.id}/override`, t, {
        cells: [
          { subjectId: mat.subjectId, periods: (mat.classPeriods ?? 0) + 1 },
          { subjectId: same.subjectId, periods: same.classPeriods },
        ],
      }),
    );
    expect(saved.overridden).toBe(true);
    expect(saved.rows.find((r) => r.subjectId === mat.subjectId)?.periods).toBe((mat.classPeriods ?? 0) + 1);
    expect(saved.rows.find((r) => r.subjectId === same.subjectId)?.periods).toBeNull();
    const list = await classes(t, yid);
    expect(cls(list, '7').divisions[1]!.hasOverride).toBe(true);
    expect(code(await call('PUT', `${BOP}/divisions/${dv.id}/override`, t, { cells: [{ subjectId: 'sub_none', periods: 2 }] }))).toBe('NOT_FOUND');
    const reset = ok<OverrideDto>(await call('DELETE', `${BOP}/divisions/${dv.id}/override`, t));
    expect(reset.overridden).toBe(false);
  });

  it('removing a subject from a class removes the division overrides of it', async () => {
    const t = await principal();
    const yid = (await yearOf(t, 'current')).id;
    const c7 = cls(await classes(t, yid), '7');
    const dv = c7.divisions[0]!;
    const rows = ok<OverrideDto>(await call('GET', `${BOP}/divisions/${dv.id}/override`, t)).rows;
    const mat = rows.find((r) => r.name === 'Mathematics')!;
    ok(await call('PUT', `${BOP}/divisions/${dv.id}/override`, t, { cells: [{ subjectId: mat.subjectId, periods: 9 }] }));
    const p = await periods(t, yid);
    const col = p.columns.find((c) => c.label === 'Class 7')!;
    ok(await call('PUT', `${BOP}/years/${yid}/periods`, t, { cells: [{ classId: col.classId, stream: '', subjectId: mat.subjectId, periods: null }] }));
    expect(ok<OverrideDto>(await call('GET', `${BOP}/divisions/${dv.id}/override`, t)).overridden).toBe(false);
  });
});

describe('rooms', () => {
  const rooms = async (t: string) => ok<RoomsDto>(await call('GET', `${BOP}/rooms`, t));
  const body = { name: 'Art Room', type: 'other', floor: 'Ground floor', capacity: 30, canBeHome: false, status: 'in_use' };

  it('lists rooms with the divisions that use them', async () => {
    const t = await officer();
    const list = await rooms(t);
    expect(list.rooms.length).toBe(36);
    expect(list.rooms.filter((r) => r.usedBy.length > 0).length).toBe(28);
    expect(list.can.edit).toBe(true);
  });

  it('adds a room, refuses a repeated name and a bad capacity', async () => {
    const t = await officer();
    const made = ok<RoomsDto>(await call('POST', `${BOP}/rooms`, t, body));
    expect(made.rooms.some((r) => r.name === 'Art Room')).toBe(true);
    expect(fields(await call('POST', `${BOP}/rooms`, t, { ...body, name: 'art room' }))['name']).toBeTruthy();
    expect(code(await call('POST', `${BOP}/rooms`, t, { ...body, name: 'Big', capacity: 5000 }))).toBe('VALIDATION_ERROR');
  });

  it('will not stop using a room that is a division\'s home, and will not delete one that was', async () => {
    const t = await principal();
    const used = (await rooms(t)).rooms.find((r) => r.usedBy.length > 0)!;
    const same = { name: used.name, type: used.type, floor: used.floor, capacity: used.capacity, canBeHome: used.canBeHome, status: used.status };
    const res = await call('PATCH', `${BOP}/rooms/${used.id}`, t, { ...same, status: 'not_in_use' });
    expect(code(res)).toBe('ROOM_IN_USE');
    expect(fields(res)['status']).toContain(used.usedBy[0]!);
    expect(code(await call('PATCH', `${BOP}/rooms/${used.id}`, t, { ...same, canBeHome: false }))).toBe('ROOM_IN_USE');
    expect(code(await call('DELETE', `${BOP}/rooms/${used.id}`, t))).toBe('ROOM_IN_USE');
    const fresh = ok<RoomsDto>(await call('POST', `${BOP}/rooms`, t, body)).rooms.find((r) => r.name === 'Art Room')!;
    expect(fresh.canDelete).toBe(true);
    expect(code(await call('DELETE', `${BOP}/rooms/${fresh.id}`, t))).toBe('OK');
  });

  it('rooms are not locked by a closed year, but a Vice Principal cannot change them', async () => {
    const t = await vice();
    expect((await rooms(t)).can.edit).toBe(false);
    expect(code(await call('POST', `${BOP}/rooms`, t, body))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${BOP}/rooms`, await owner(), body))).toBe('OK');
  });
});

describe('schools that cannot be changed', () => {
  it('a suspended or archived school is read-only for everyone', async () => {
    const p = await principal();
    const yid = (await yearOf(p, 'current')).id;
    const school = getDb().schools.find((s) => s.id === 'sch_bop')!;
    school.status = 'suspended';
    const d = await classes(p, yid);
    expect(d.can).toEqual({ structure: false, divisions: false });
    expect(d.readOnlyReason).toContain('suspended');
    const res = await call('POST', `${BOP}/classes/${cls(d, '7').id}/divisions`, p, { name: 'C', capacity: 40 });
    expect(code(res)).toBe('SCHOOL_SUSPENDED');
    school.status = 'archived';
    expect(code(await call('POST', `${BOP}/subjects`, p, { name: 'Robotics', code: 'ROB', type: 'co_scholastic' }))).toBe('SCHOOL_ARCHIVED');
  });

  it('the school without a year lists none, and cannot start one while its subscription has ended', async () => {
    const t = await signIn('9825080005', (w) => w.roleKey === 'principal'); // Kavita Rao, Example Public School
    const list = await years(t, '/schools/sch_egs');
    expect(list.years).toEqual([]);
    expect(list.suggested.start < list.suggested.end).toBe(true);
    expect(list.can.create).toBe(false);
    expect(list.readOnlyReason).toContain('subscription');
  });
});
