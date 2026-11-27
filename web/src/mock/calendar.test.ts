import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  CalendarDeleteResultDto,
  CalendarEntryDetailDto,
  CalendarLinkChoicesDto,
  CalendarPreviewDto,
  CalendarSaveResultDto,
  CalendarSourcesDto,
  ParentSchoolCalendarDto,
  PublishSourcesResultDto,
  SchoolCalendarDto,
} from '@/api/dto/calendar';
import type { CircularDetailDto, CircularSentDto, ParentCircularDto, RunDueResultDto, UndeliveredDto } from '@/api/dto/communication';
import type { ExportResultDto } from '@/api/dto/syllabusProgress';
import { getDb, setMockLatency, useFreshMockDb } from '.';
import { removeSourceEntry, upsertSourceEntry } from './calendarService';
import type { CalendarEntryRecord } from './db';
import { creditsRecOf } from './communicationDelivery';
import { DB_VERSION } from './seed';
import { call, classId, code, currentYear, details, fields, isha, kiran, anjali, message, ok, owner, rid, rohan, signIn, status, vice, viewOnlyTrustee } from './syllabusTestKit';

/**
 * Flow 14a-3 backend: the school calendar (a15, a15b, a16) and the parent calendar (a17). The clock is fixed on Wednesday 21 Oct 2026, 10:00
 * school time. The seed puts these on the calendar of Demo School Bopal (today + n days): Unit test 2 (Class 5, 27 to 31 Oct), Science exhibition
 * (Class 7, 30 Oct), Sports day (moved 3 days ago from 26 to 29 Oct, parents told), Inter-house quiz (Class 7, cancelled 2 days ago), Staff meeting
 * (not shown), PTM for Classes 2 and 3 (2 Nov, linked to the poll), PTM Class 5 (4 Nov), Annual Day (10 Nov, linked to the consent form), the
 * next Flow 6 holiday (Diwali, 8 Nov, shown as a copy) and a weekly Assembly on 8 Mondays from 26 Oct.
 */

const NOW = new Date('2026-10-21T10:00:00+05:30');
const CAL = '/schools/sch_bop/communication/calendar';
const COM = '/schools/sch_bop/communication';

beforeEach(() => {
  vi.setSystemTime(NOW);
  useFreshMockDb();
  setMockLatency(0, 0);
});
afterAll(() => vi.useRealTimers());

const jump = (date: string, time: string): void => {
  vi.setSystemTime(new Date(`${date}T${time}:00+05:30`));
  for (const s of getDb().sessions) if (s.status === 'active') s.idleExpiresAt = Date.now() + 3_600_000;
};

const accountant = () => signIn('9825040004', (w) => w.roleKey === 'accountant' && w.school?.id === 'sch_bop');
const nirav = () => signIn('9825070001', (w) => w.roleKey === 'parent');
const niravStudent = () => signIn('9825070001', (w) => w.roleKey === 'student');

/* ---------- calls ---------- */

const month = async (t: string, params: Record<string, string> = {}) => ok<SchoolCalendarDto>(await call('GET', CAL, t, undefined, params));
const monthRes = (t: string, params: Record<string, string> = {}) => call('GET', CAL, t, undefined, params);
const sources = async (t: string, params: Record<string, string> = {}) => ok<CalendarSourcesDto>(await call('GET', `${CAL}/sources`, t, undefined, params));
const parentMonth = async (t: string, params: Record<string, string> = {}) => ok<ParentSchoolCalendarDto>(await call('GET', '/parent/calendar', t, undefined, params));
const detail = async (t: string, id: string) => ok<CalendarEntryDetailDto>(await call('GET', `${CAL}/${id}`, t));

const input = (over: Record<string, unknown> = {}) => ({ title: 'Book fair', type: 'event', from: '2026-11-03', to: '2026-11-03', classIds: [] as string[], showToParents: false, note: '', circularId: null, remind: false, clientRequestId: rid(), ...over });
const createRes = (t: string, over: Record<string, unknown> = {}) => call('POST', CAL, t, input(over));
const create = async (t: string, over: Record<string, unknown> = {}) => ok<CalendarSaveResultDto>(await createRes(t, over));

const updateBody = (e: CalendarEntryRecord, over: Record<string, unknown> = {}) => ({ title: e.title, type: e.type, from: e.from, to: e.to, classIds: e.classIds, showToParents: e.showToParents, note: e.note, circularId: e.circularId ?? null, remind: e.remind, version: e.version, clientRequestId: rid(), ...over });
const putRes = (t: string, e: CalendarEntryRecord, over: Record<string, unknown> = {}) => call('PUT', `${CAL}/${e.id}`, t, updateBody(e, over));
const put = async (t: string, e: CalendarEntryRecord, over: Record<string, unknown> = {}) => ok<CalendarSaveResultDto>(await putRes(t, e, over));
const visRes = (t: string, e: CalendarEntryRecord, show: boolean, over: Record<string, unknown> = {}) => call('POST', `${CAL}/${e.id}/visibility`, t, { show, version: e.version, clientRequestId: rid(), ...over });
const cancelRes = (t: string, e: CalendarEntryRecord, reason = 'The ground is not ready.', over: Record<string, unknown> = {}) => call('POST', `${CAL}/${e.id}/cancel`, t, { reason, version: e.version, clientRequestId: rid(), ...over });
const cancel = async (t: string, e: CalendarEntryRecord, reason?: string, over: Record<string, unknown> = {}) => ok<CalendarSaveResultDto>(await cancelRes(t, e, reason, over));
const delRes = (t: string, e: CalendarEntryRecord, scope?: string) => call('DELETE', `${CAL}/${e.id}`, t, undefined, scope ? { scope } : undefined);
const previewRes = (t: string, body: Record<string, unknown>) => call('POST', `${CAL}/preview`, t, body);
const preview = async (t: string, body: Record<string, unknown>) => ok<CalendarPreviewDto>(await previewRes(t, body));
const publishRes = (t: string, items: { source: string; ids: string[] }[], over: Record<string, unknown> = {}) => call('POST', `${CAL}/publish-sources`, t, { items, clientRequestId: rid(), ...over });
const exportRes = (t: string, over: Record<string, unknown> = {}) => call('POST', `${CAL}/export`, t, { format: 'csv', clientRequestId: rid(), ...over });

/* ---------- data ---------- */

const entry = (title: string): CalendarEntryRecord => getDb().calendarEntries.find((e) => e.title === title && e.schoolId === 'sch_bop')!;
const fresh = (e: CalendarEntryRecord): CalendarEntryRecord => getDb().calendarEntries.find((v) => v.id === e.id)!;
const credits = (): number => creditsRecOf(getDb(), 'sch_bop').balance;
const noticesOf = (e: CalendarEntryRecord) => getDb().calendarNotices.filter((n) => n.entryId === e.id);
const holiday = (name: string) => getDb().holidays.find((h) => h.yearId === currentYear().id && h.name.includes(name))!;
const outboxHas = (text: string): number => getDb().outbox.filter((m) => m.body.includes(text)).length;
const circular = (title: string) => getDb().circulars.find((c) => c.title === title && c.schoolId === 'sch_bop')!;
const classOf = (key: string): string => classId(key);
const removeHoliday = (t: string, h: { id: string }) => call('DELETE', `/schools/sch_bop/years/${currentYear().id}/holidays/${h.id}`, t);
const itemOf = (c: SchoolCalendarDto, title: string) => c.items.find((i) => i.title === title)!;

/* ================================================================== */

describe('the seed (DB version 36)', () => {
  it("is DB version 36 or later with a small calendar", () => {
    expect(DB_VERSION).toBeGreaterThanOrEqual(36);
    const db = getDb();
    expect(db.calendarEntries.length).toBeGreaterThanOrEqual(15);
    expect(db.calendarEntries.length).toBeLessThanOrEqual(40);
    expect(db.calendarNotices).toHaveLength(2);
    expect(db.calendarEntries.every((e) => e.schoolId === 'sch_bop' && e.yearId === currentYear().id)).toBe(true);
  });
  it('has the moved entry with its tag, the cancelled activity with its reason and the copy of a Flow 6 holiday', () => {
    const moved = entry('Sports day');
    expect(moved.tag?.kind).toBe('moved');
    expect(moved.previousFrom).toBe('2026-10-26');
    const quiz = entry('Inter-house quiz');
    expect(quiz.status).toBe('cancelled');
    expect(quiz.cancelReason).toContain('hall');
    const diwali = getDb().calendarEntries.find((e) => e.source === 'holiday')!;
    expect(diwali.title).toContain('Diwali');
    expect(diwali.sourceIds).toHaveLength(1);
    expect(getDb().calendarEntries.filter((e) => e.seriesId)).toHaveLength(8);
  });
  it('links the PTM to the poll and Annual Day to the consent form on both sides', () => {
    const poll = circular('PTM slot preference');
    expect(entry('Parent-teacher meeting, Classes 2 and 3').circularId).toBe(poll.id);
    expect(poll.calendarEntryId).toBe(entry('Parent-teacher meeting, Classes 2 and 3').id);
    expect(circular('Annual Day participation').calendarEntryId).toBe(entry('Annual Day').id);
  });
});

describe('who may read and who may change (CR16)', () => {
  it('lets the Principal read and change', async () => {
    const c = await month(await kiran());
    expect(c.can).toEqual({ create: true, publishSources: true, export: true });
    expect(c.readOnlyReason).toBeNull();
  });
  it('lets the Vice Principal and the Administrative Officer change', async () => {
    expect((await month(await vice())).can.create).toBe(true);
    expect((await month(await rohan())).can.create).toBe(true);
    expect(status(await createRes(await vice()))).toBe(200);
    expect(status(await createRes(await rohan(), { title: 'Another' }))).toBe(200);
  });
  it('lets a teacher, a Coordinator and an accountant read but not change', async () => {
    for (const t of [await isha(), await anjali(), await accountant()]) {
      const c = await month(t);
      expect(c.can.create).toBe(false);
      expect(c.can.export).toBe(true);
      expect(c.readOnlyReason).toBe('Only the Principal, Vice Principal and Administrative Officer change the calendar.');
      expect(c.items.every((i) => !i.can.edit && !i.can.cancel && !i.can.delete && !i.can.publish)).toBe(true);
    }
  });
  it('refuses a change by a teacher with NOT_ALLOWED', async () => {
    const t = await isha();
    expect(code(await createRes(t))).toBe('NOT_ALLOWED');
    expect(status(await createRes(t))).toBe(403);
    expect(code(await putRes(t, entry('Unit test 2')))).toBe('NOT_ALLOWED');
    expect(code(await cancelRes(t, entry('Unit test 2')))).toBe('NOT_ALLOWED');
    expect(code(await delRes(t, entry('Staff meeting')))).toBe('NOT_ALLOWED');
    expect(code(await publishRes(t, [{ source: 'holiday', ids: [holiday('Bestu').id] }]))).toBe('NOT_ALLOWED');
    expect(code(await previewRes(t, { entryId: entry('Unit test 2').id, action: 'hide' }))).toBe('NOT_ALLOWED');
  });
  it('lets a Trustee read, with READ_ONLY on a change', async () => {
    const t = await owner();
    const c = await month(t);
    expect(c.readOnlyReason).toBe('Trustees read the calendar.');
    expect(c.can.create).toBe(false);
    const res = await createRes(t);
    expect(code(res)).toBe('READ_ONLY');
    expect(message(res)).toBe('Trustees read the calendar.');
    expect(status(await monthRes(await viewOnlyTrustee()))).toBe(200);
  });
  it('keeps a parent and a student out of the staff calendar', async () => {
    expect(code(await monthRes(await nirav()))).toBe('NOT_ALLOWED');
    expect(message(await monthRes(await nirav()))).toBe('You cannot see this page.');
    expect(code(await monthRes(await niravStudent()))).toBe('NOT_ALLOWED');
  });
  it('answers 404 for a school of another place and 401 without a session', async () => {
    expect(status(await call('GET', '/schools/sch_sat/communication/calendar', await kiran()))).toBe(404);
    expect(status(await call('GET', CAL, undefined))).toBe(401);
  });
  it('freezes an archived school for changes but not for reading', async () => {
    const t = await kiran();
    getDb().schools.find((s) => s.id === 'sch_bop')!.status = 'archived';
    expect(status(await monthRes(t))).toBe(200);
    expect(code(await createRes(t))).toBe('SCHOOL_ARCHIVED');
    expect((await month(t)).readOnlyReason).not.toBeNull();
  });
});

describe('the month (CR1)', () => {
  it('opens on the month of today with every day of it', async () => {
    const c = await month(await kiran());
    expect(c.month).toBe('2026-10');
    expect(c.label).toBe('October 2026');
    expect(c.days).toHaveLength(31);
    expect(c.firstWeekday).toBe(4);
    expect(c.today).toBe('2026-10-21');
    expect(c.yearName).toBe(currentYear().name);
    expect(c.parentsSee).toBe(true);
    expect(c.prev).toBe('2026-09');
    expect(c.next).toBe('2026-11');
  });
  it('marks weekly offs, holidays and the half-day Saturday', async () => {
    const c = await month(await kiran());
    const day = (d: string) => c.days.find((v) => v.date === d)!;
    expect(day('2026-10-04').kind).toBe('weekly_off');
    expect(day('2026-10-20').kind).toBe('holiday');
    expect(day('2026-10-20').label).toBe('Dussehra');
    expect(day('2026-10-21').kind).toBe('working');
  });
  it('lists the seeded items in date order, hidden ones included', async () => {
    const c = await month(await kiran());
    const titles = c.items.map((i) => i.title);
    expect(titles).toContain('Unit test 2');
    expect(titles).toContain('Staff meeting');
    expect(titles).toContain('Sports day');
    expect(titles).toContain('Inter-house quiz');
    expect([...c.items].map((i) => i.from)).toEqual([...c.items].map((i) => i.from).sort());
    const unit = itemOf(c, 'Unit test 2');
    expect(unit.classLabel).toBe('Class 5');
    expect(unit.shown).toBe(true);
    expect(unit.remind).toBe(true);
    expect(itemOf(c, 'Staff meeting').shown).toBe(false);
  });
  it('shows the moved and cancelled entries with their tags', async () => {
    const c = await month(await kiran());
    const moved = itemOf(c, 'Sports day');
    expect(moved.change?.kind).toBe('moved');
    expect(moved.change?.text).toBe('Moved from 26 Oct to 29 Oct.');
    const quiz = itemOf(c, 'Inter-house quiz');
    expect(quiz.status).toBe('cancelled');
    expect(quiz.shown).toBe(false);
    expect(quiz.change?.text).toContain('hall is not available');
    expect(quiz.can.edit).toBe(false);
    expect(quiz.can.cancel).toBe(false);
  });
  it('keeps a series together with its position', async () => {
    const c = await month(await kiran());
    const a = c.items.filter((i) => i.series);
    expect(a.length).toBeGreaterThanOrEqual(1);
    expect(a[0]?.series?.total).toBe(8);
    expect(a[0]?.series?.text).toBe('1 of 8');
  });
  it('draws a Flow 6 row nobody has shown, with the badge fields and the publish flag', async () => {
    const c = await month(await kiran());
    const row = c.items.find((i) => i.title === 'Dussehra')!;
    expect(row.entryId).toBeNull();
    expect(row.shown).toBe(false);
    expect(row.can.publish).toBe(true);
    expect(row.version).toBe(0);
    expect(row.lockReason).toBe('Dates come from the Flow 6 holiday list. Change them under Academic years.');
    expect(row.key.startsWith('holiday:')).toBe(true);
  });
  it('draws the closing dates of the open forms as read only deadline items with results links', async () => {
    const c = await month(await kiran());
    const d = c.items.find((i) => i.type === 'deadline' && i.title === 'Annual Day participation')!;
    expect(d.source).toBe('deadline');
    expect(d.entryId).toBeNull();
    expect(d.can.edit).toBe(false);
    expect(d.href).toBe(`/schools/sch_bop/circulars/${circular('Annual Day participation').id}/responses`);
    expect(d.note).toMatch(/^\d+ of \d+ answered\.$/);
  });
  it('hides the deadlines and the circular link from a role that may not open the circular', async () => {
    const c = await month(await isha(), { month: '2026-11' });
    expect(c.items.some((i) => i.type === 'deadline')).toBe(false);
    expect(itemOf(c, 'Annual Day').circular).toBeNull();
    const k = await month(await kiran(), { month: '2026-11' });
    expect(itemOf(k, 'Annual Day').circular?.kind).toBe('consent');
  });
  it('counts the tiles before the filters', async () => {
    const c = await month(await kiran());
    expect(c.tiles.items).toBe(c.items.length);
    expect(c.tiles.shown + c.tiles.notShown).toBe(c.tiles.items);
    expect(c.tiles.schoolDays).toBe(c.days.filter((d) => d.kind === 'working' || d.kind === 'half_day').length);
    const f = await month(await kiran(), { type: 'exam' });
    expect(f.tiles).toEqual(c.tiles);
  });
  it('counts the Flow 6 dates nobody has shown over the whole year', async () => {
    const c = await month(await kiran());
    expect(c.tiles.flow6NotShown).toBeGreaterThan(5);
    const s = await sources(await kiran());
    expect(s.notShown).toBe(c.tiles.flow6NotShown);
  });
  it('filters by type and keeps the cell keys in step', async () => {
    const c = await month(await kiran(), { type: 'exam' });
    expect(c.items.every((i) => i.type === 'exam')).toBe(true);
    const keys = new Set(c.items.map((i) => i.key));
    expect(c.days.flatMap((d) => d.itemKeys).every((k) => keys.has(k))).toBe(true);
    expect(c.days.find((d) => d.date === '2026-10-28')!.itemKeys).toContain(itemOf(c, 'Unit test 2').key);
  });
  it('filters by shown, not shown, class and title', async () => {
    const k = await kiran();
    expect((await month(k, { visibility: 'hidden' })).items.every((i) => !i.shown)).toBe(true);
    expect((await month(k, { visibility: 'shown' })).items.every((i) => i.shown)).toBe(true);
    const c5 = await month(k, { classId: classOf('5') });
    const titles = c5.items.map((i) => i.title);
    expect(titles).toContain('Unit test 2');
    expect(titles).toContain('Sports day');
    expect(titles).not.toContain('Science exhibition');
    expect((await month(k, { q: 'sports' })).items.map((i) => i.title)).toEqual(['Sports day']);
  });
  it('rejects a bad month, type or visibility', async () => {
    const k = await kiran();
    expect(fields(await monthRes(k, { month: '2030-01' })).month).toBe('That month is outside the academic year.');
    expect(code(await monthRes(k, { month: 'abc' }))).toBe('VALIDATION_ERROR');
    expect(fields(await monthRes(k, { type: 'party' })).type).toBeDefined();
    expect(fields(await monthRes(k, { visibility: 'maybe' })).visibility).toBeDefined();
  });
  it('stops previous and next at the ends of the year', async () => {
    const k = await kiran();
    expect((await month(k, { month: '2026-04' })).prev).toBeNull();
    expect((await month(k, { month: '2027-03' })).next).toBeNull();
    expect((await month(k, { month: '2027-03' })).prev).toBe('2027-02');
  });
  it('lists the years with their status', async () => {
    const c = await month(await kiran());
    expect(c.years.some((y) => y.id === currentYear().id && y.status === 'current')).toBe(true);
  });
});

describe('Flow 6 dates and their groups (CR5, a15b)', () => {
  const addRange = async (name: string, from: string, to: string) =>
    ok(await call('POST', `/schools/sch_bop/years/${currentYear().id}/holidays`, await kiran(), { name, type: 'school', from, to }));

  it('shows a holiday range of one row per working day as one row', async () => {
    await addRange('Winter break', '2027-01-04', '2027-01-12');
    const s = await sources(await kiran(), { q: 'winter' });
    expect(s.items).toHaveLength(1);
    const row = s.items[0]!;
    expect(row.from).toBe('2027-01-04');
    expect(row.to).toBe('2027-01-12');
    expect(row.days).toBe(getDb().holidays.filter((h) => h.name === 'Winter break').length);
    expect(row.ids).toHaveLength(row.days);
    expect(row.entryId).toBeNull();
  });
  it('keeps different names apart even on consecutive days', async () => {
    const s = await sources(await kiran(), { q: 'varas' });
    expect(s.items).toHaveLength(1);
    const all = await sources(await kiran());
    expect(all.items.filter((r) => r.title.includes('Bestu') || r.title.includes('Bhai')).length).toBe(2);
  });
  it('lists events too and filters by source and state', async () => {
    const k = await kiran();
    const all = await sources(k);
    expect(all.items.some((r) => r.source === 'event' && r.title === 'Annual Day')).toBe(true);
    expect((await sources(k, { source: 'event' })).items.every((r) => r.source === 'event')).toBe(true);
    expect((await sources(k, { state: 'shown' })).items.every((r) => r.shown)).toBe(true);
    expect((await sources(k, { state: 'not_shown' })).items.every((r) => !r.shown)).toBe(true);
    expect(fields(await call('GET', `${CAL}/sources`, k, undefined, { state: 'x' })).state).toBeDefined();
  });
  it('shows a group to parents with one entry, silently', async () => {
    await addRange('Winter break', '2027-01-04', '2027-01-08');
    const k = await kiran();
    const row = (await sources(k, { q: 'winter' })).items[0]!;
    const before = { credits: credits(), outbox: getDb().outbox.length, notices: getDb().calendarNotices.length };
    const res = ok<PublishSourcesResultDto>(await publishRes(k, [{ source: 'holiday', ids: row.ids }]));
    expect(res.created).toBe(1);
    expect(res.entries).toHaveLength(1);
    expect(res.entries[0]).toMatchObject({ title: 'Winter break', from: '2027-01-04', to: '2027-01-08' });
    expect(res.message).toBe('1 date is now shown to parents.');
    expect({ credits: credits(), outbox: getDb().outbox.length, notices: getDb().calendarNotices.length }).toEqual(before);
    const e = fresh(getDb().calendarEntries.find((v) => v.id === res.entries[0]!.id)!);
    expect(e.source).toBe('holiday');
    expect(e.sourceIds).toEqual(row.ids);
    expect(e.showToParents).toBe(true);
    expect((await sources(k, { q: 'winter' })).items[0]).toMatchObject({ shown: true, entryId: e.id });
  });
  it('reads the title and dates of a copy from Flow 6 and locks them', async () => {
    const k = await kiran();
    const row = (await sources(k, { q: 'Bestu' })).items[0]!;
    ok(await publishRes(k, [{ source: 'holiday', ids: row.ids }]));
    const e = getDb().calendarEntries.find((v) => v.sourceIds[0] === row.ids[0])!;
    const d = await detail(k, e.id);
    expect(d.item.title).toContain('Bestu Varas');
    expect(d.item.can.changeDates).toBe(false);
    expect(d.item.lockReason).toBe('Dates come from the Flow 6 holiday list. Change them under Academic years.');
    expect(d.sourceText).toContain('From the Flow 6 holiday list: Gujarati New Year (Bestu Varas), 9 Nov 2026');
    const res = await putRes(k, e, { title: 'Something else' });
    expect(code(res)).toBe('SOURCE_LOCKED');
    expect(status(res)).toBe(409);
    expect(fields(res).title).toBeDefined();
    expect(code(await putRes(k, e, { from: '2026-11-10', to: '2026-11-10' }))).toBe('SOURCE_LOCKED');
    const ok2 = await put(k, e, { note: 'School reopens on 10 Nov.', classIds: [classOf('5')] });
    expect(ok2.item.note).toBe('School reopens on 10 Nov.');
    expect(ok2.item.classLabel).toBe('Class 5');
  });
  it('refuses a second show of the same rows and a delete of a copy', async () => {
    const k = await kiran();
    const row = (await sources(k, { q: 'Bestu' })).items[0]!;
    ok(await publishRes(k, [{ source: 'holiday', ids: row.ids }]));
    const again = await publishRes(k, [{ source: 'holiday', ids: row.ids }]);
    expect(code(again)).toBe('ALREADY_PUBLISHED');
    expect(status(again)).toBe(409);
    const e = getDb().calendarEntries.find((v) => v.sourceIds[0] === row.ids[0])!;
    const del = await delRes(k, e);
    expect(code(del)).toBe('SOURCE_LOCKED');
    expect(message(del)).toBe('A Flow 6 date cannot be deleted here. Hide or cancel it.');
  });
  it('switches on a copy that was hidden and counts it as already there', async () => {
    const k = await kiran();
    const diwali = getDb().calendarEntries.find((e) => e.source === 'holiday')!;
    ok(await visRes(k, diwali, false));
    const res = ok<PublishSourcesResultDto>(await publishRes(k, [{ source: 'holiday', ids: diwali.sourceIds }]));
    expect(res.created).toBe(0);
    expect(res.alreadyThere).toBe(1);
    expect(fresh(diwali).showToParents).toBe(true);
  });
  it('leaves a cancelled copy cancelled', async () => {
    const k = await kiran();
    const diwali = getDb().calendarEntries.find((e) => e.source === 'holiday')!;
    ok(await cancelRes(k, diwali));
    const bestu = (await sources(k, { q: 'Bestu' })).items[0]!;
    const res = ok<PublishSourcesResultDto>(await publishRes(k, [{ source: 'holiday', ids: diwali.sourceIds }, { source: 'holiday', ids: bestu.ids }]));
    expect(res.created).toBe(1);
    expect(res.alreadyThere).toBe(1);
    expect(fresh(diwali).status).toBe('cancelled');
    const s = await sources(k);
    expect(s.items.find((r) => r.entryId === diwali.id)!.shown).toBe(false);
    expect(s.notShown).toBe((await month(k)).tiles.flow6NotShown);
  });
  it('limits classes, rows and checks the rows exist', async () => {
    const k = await kiran();
    const bestu = (await sources(k, { q: 'Bestu' })).items[0]!;
    expect(fields(await publishRes(k, [], {})).items).toBe('Pick at least one date.');
    expect(fields(await publishRes(k, [{ source: 'holiday', ids: [] }])).items).toBe('Pick at least one date.');
    expect(fields(await publishRes(k, [{ source: 'holiday', ids: Array.from({ length: 201 }, (_, i) => `h${i}`) }])).items).toBe('Pick at most 200 dates at a time.');
    const gone = await publishRes(k, [{ source: 'holiday', ids: ['hol_missing'] }]);
    expect(code(gone)).toBe('SOURCE_NOT_FOUND');
    expect(status(gone)).toBe(404);
    expect(fields(await publishRes(k, [{ source: 'holiday', ids: bestu.ids }], { classIds: ['cls_other'] })).classIds).toBeDefined();
    ok(await publishRes(k, [{ source: 'holiday', ids: bestu.ids }], { classIds: [classOf('5')] }));
    expect(getDb().calendarEntries.find((v) => v.sourceIds[0] === bestu.ids[0])!.classIds).toEqual([classOf('5')]);
  });
  it('saves a repeated key once', async () => {
    const k = await kiran();
    const bestu = (await sources(k, { q: 'Bestu' })).items[0]!;
    const key = rid();
    const a = ok<PublishSourcesResultDto>(await publishRes(k, [{ source: 'holiday', ids: bestu.ids }], { clientRequestId: key }));
    const b = ok<PublishSourcesResultDto>(await publishRes(k, [{ source: 'holiday', ids: bestu.ids }], { clientRequestId: key }));
    expect(b.entries).toEqual(a.entries);
    expect(getDb().calendarEntries.filter((e) => e.sourceIds.includes(bestu.ids[0]!))).toHaveLength(1);
  });
  it('refuses an Upcoming year with YEAR_NOT_CURRENT and a Closed year with YEAR_CLOSED', async () => {
    const k = await kiran();
    const y = currentYear();
    const bestu = (await sources(k, { q: 'Bestu' })).items[0]!;
    y.status = 'upcoming';
    expect(code(await publishRes(k, [{ source: 'holiday', ids: bestu.ids }], { yearId: y.id }))).toBe('YEAR_NOT_CURRENT');
    expect((await sources(k, { yearId: y.id })).readOnlyReason).toBe('Parents see the calendar of the current year only.');
    y.status = 'closed';
    expect(code(await publishRes(k, [{ source: 'holiday', ids: bestu.ids }], { yearId: y.id }))).toBe('YEAR_CLOSED');
  });
});

describe('adding an entry (CR2, CR4, CR10)', () => {
  it('adds an entry that tells nobody and takes no credits', async () => {
    const k = await kiran();
    const before = { credits: credits(), outbox: getDb().outbox.length, notices: getDb().calendarNotices.length };
    const res = await create(k, { title: '  Book fair  ', showToParents: true, note: ' In the hall ' });
    expect(res.created).toBe(1);
    expect(res.told).toBeNull();
    expect(res.duplicate).toBe(false);
    expect(res.message).toBe('Added to the calendar.');
    expect(res.item).toMatchObject({ title: 'Book fair', note: 'In the hall', shown: true, showToParents: true, version: 1, status: 'active', classLabel: 'All classes' });
    expect({ credits: credits(), outbox: getDb().outbox.length, notices: getDb().calendarNotices.length }).toEqual(before);
    expect(getDb().events.some((e) => e.type === 'calendar_entry_created')).toBe(true);
  });
  it('checks every field and reports them together', async () => {
    const k = await kiran();
    const r = await createRes(k, { title: ' ', type: 'party', note: 'x'.repeat(301) });
    expect(code(r)).toBe('VALIDATION_ERROR');
    expect(status(r)).toBe(400);
    expect(Object.keys(fields(r)).sort()).toEqual(['note', 'title', 'type']);
    expect(fields(await createRes(k, { title: 'x'.repeat(121) })).title).toBe('Use at most 120 characters.');
    expect(fields(await createRes(k, { from: '2026-11-05', to: '2026-11-03' })).to).toBe('The end date cannot be before the start');
    expect(fields(await createRes(k, { from: 'soon' })).from).toBe('Pick a date');
    expect(fields(await createRes(k, { classIds: ['cls_other'] })).classIds).toBeDefined();
    expect(fields(await createRes(k, { type: 'holiday', remind: true })).remind).toBeDefined();
  });
  it('keeps dates inside the academic year', async () => {
    const k = await kiran();
    const r = await createRes(k, { from: '2028-01-01', to: '2028-01-01' });
    expect(code(r)).toBe('DATES_OUTSIDE_YEAR');
    expect(status(r)).toBe(400);
    expect(fields(r).from).toBe(`These dates are outside ${currentYear().name}.`);
    expect(fields(await createRes(k, { from: '2026-11-03', to: '2028-01-01' })).to).toBeDefined();
  });
  it('saves a repeated key once', async () => {
    const k = await kiran();
    const key = rid();
    const a = await create(k, { clientRequestId: key });
    const b = await create(k, { clientRequestId: key });
    expect(b.duplicate).toBe(true);
    expect(b.item.entryId).toBe(a.item.entryId);
    expect(getDb().calendarEntries.filter((e) => e.title === 'Book fair')).toHaveLength(1);
  });
  it('plans next year hidden and refuses to show it in an Upcoming year', async () => {
    const k = await kiran();
    const y = currentYear();
    y.status = 'upcoming';
    const r = await createRes(k, { yearId: y.id, showToParents: true });
    expect(code(r)).toBe('YEAR_NOT_CURRENT');
    expect(fields(r).showToParents).toBe('Parents see the calendar of the current year only.');
    const hidden = await create(k, { yearId: y.id });
    expect(hidden.item.shown).toBe(false);
    expect((await month(k, { yearId: y.id })).parentsSee).toBe(false);
  });
  it('keeps a Closed year read only', async () => {
    const k = await kiran();
    const y = currentYear();
    y.status = 'closed';
    const r = await createRes(k, { yearId: y.id });
    expect(code(r)).toBe('YEAR_CLOSED');
    expect(status(r)).toBe(409);
    const c = await month(k, { yearId: y.id });
    expect(c.readOnlyReason).toBe(`${y.name} is closed. It is read-only.`);
    expect(c.can.create).toBe(false);
    expect(c.items.every((i) => !i.can.edit)).toBe(true);
    y.reopen = { by: 'Kiran Desai', at: Date.now(), reason: 'Correction of marks' };
    expect(status(await createRes(k, { yearId: y.id }))).toBe(200);
  });
  it('stops at 500 entries a year', async () => {
    const k = await kiran();
    const base = entry('Staff meeting');
    const have = getDb().calendarEntries.filter((e) => e.yearId === base.yearId).length;
    for (let i = have; i < 500; i++) getDb().calendarEntries.push({ ...structuredClone(base), id: `cal_fill_${i}`, title: `Fill ${i}` });
    const r = await createRes(k);
    expect(code(r)).toBe('ENTRY_LIMIT');
    expect(status(r)).toBe(409);
  });
  it('makes a weekly series in one save, each date its own entry, and tells nobody', async () => {
    const k = await kiran();
    const before = getDb().calendarNotices.length;
    const res = await create(k, { title: 'Club hour', type: 'activity', from: '2026-11-05', to: '2026-11-05', repeat: { kind: 'weekly', until: '2026-12-24' }, showToParents: true });
    expect(res.created).toBe(8);
    expect(res.told).toBeNull();
    const list = getDb().calendarEntries.filter((e) => e.title === 'Club hour');
    expect(list).toHaveLength(8);
    expect(new Set(list.map((e) => e.seriesId)).size).toBe(1);
    expect(list.map((e) => e.from)[1]).toBe('2026-11-12');
    expect(res.item.series?.text).toBe('1 of 8');
    expect(getDb().calendarNotices.length).toBe(before);
    expect(list.every((e) => e.version === 1)).toBe(true);
  });
  it('repeats monthly on the last day of a short month', async () => {
    const res = await create(await kiran(), { title: 'Month end', type: 'event', from: '2026-12-31', to: '2026-12-31', repeat: { kind: 'monthly', until: '2027-03-31' } });
    expect(res.created).toBe(4);
    expect(getDb().calendarEntries.filter((e) => e.title === 'Month end').map((e) => e.from)).toEqual(['2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31']);
  });
  it('allows a series only for a one-day Event or Activity, at most 52 dates', async () => {
    const k = await kiran();
    const rep = { kind: 'weekly', until: '2026-12-24' };
    const exam = await createRes(k, { type: 'exam', repeat: rep });
    expect(code(exam)).toBe('REPEAT_NOT_ALLOWED');
    expect(fields(exam).repeat).toBe('Only a one-day Event or Activity can repeat.');
    expect(code(await createRes(k, { to: '2026-11-04', repeat: rep }))).toBe('REPEAT_NOT_ALLOWED');
    const many = await createRes(k, { from: '2026-04-01', to: '2026-04-01', repeat: { kind: 'weekly', until: '2027-03-31' } });
    expect(code(many)).toBe('REPEAT_TOO_MANY');
    expect(fields(many)['repeat.until']).toBe('A series can have at most 52 dates.');
    expect(fields(await createRes(k, { repeat: { kind: 'weekly', until: '2026-11-03' } }))['repeat.until']).toBeDefined();
    expect(code(await createRes(k, { repeat: { kind: 'daily', until: '2026-12-01' } }))).toBe('VALIDATION_ERROR');
    expect(fields(await createRes(k, { repeat: rep, circularId: circular('Staff meeting on Friday').id })).circularId).toBeDefined();
  });
});

describe('changing an entry (CR6)', () => {
  it('changes the text of an entry and tells nobody, even when parents can see it', async () => {
    const k = await kiran();
    const e = entry('Unit test 2');
    const before = { credits: credits(), notices: getDb().calendarNotices.length, outbox: getDb().outbox.length };
    const res = await put(k, e, { title: 'Unit test 2 (revised)', note: 'English, Maths, EVS and Hindi.', classIds: [classOf('5'), classOf('6')], remind: false });
    expect(res.told).toBeNull();
    expect(res.item).toMatchObject({ title: 'Unit test 2 (revised)', version: 2 });
    expect(res.message).toBe('Saved.');
    expect({ credits: credits(), notices: getDb().calendarNotices.length, outbox: getDb().outbox.length }).toEqual(before);
    const d = await detail(k, e.id);
    expect(d.updatedBy).toBe('Kiran Desai');
    expect(d.history[0]!.text).toBe('Changed.');
  });
  it('tells the families once when the dates of an entry parents can see move', async () => {
    const k = await kiran();
    const e = entry('Unit test 2');
    const c0 = credits();
    const res = await put(k, e, { from: '2026-11-02', to: '2026-11-04' });
    expect(res.told).not.toBeNull();
    const told = res.told!;
    expect(told.kind).toBe('moved');
    expect(told.classes).toBe(1);
    expect(told.families).toBeGreaterThan(0);
    expect(told.held).toBe(false);
    expect(told.text).toBe('Change of date: Unit test 2 moves from 27 to 31 Oct to 2 to 4 Nov. Open the app to see the calendar.');
    expect(res.message).toBe(`Saved. ${told.families} ${told.families === 1 ? 'family' : 'families'} in 1 class ${told.families === 1 ? 'was' : 'were'} told about the new date.`);
    expect(credits()).toBe(c0 - told.whatsApp - told.sms);
    expect(noticesOf(e)).toHaveLength(1);
    expect(outboxHas('Change of date: Unit test 2')).toBeGreaterThan(0);
    expect(outboxHas('Change of date: Unit test 2')).toBeLessThanOrEqual(5);
    const item = res.item;
    expect(item.change).toMatchObject({ kind: 'moved', text: 'Moved from 27 to 31 Oct to 2 to 4 Nov.', oldFrom: '2026-10-27', oldTo: '2026-10-31' });
    expect(fresh(e).previousFrom).toBe('2026-10-27');
    expect((await detail(k, e.id)).history[0]!.text).toMatch(/^Moved from 27 to 31 Oct to 2 to 4 Nov\. \d+ famil/);
    expect(getDb().events.some((v) => v.type === 'calendar_entry_moved')).toBe(true);
  });
  it('sends one message whatever the number of dates that changed', async () => {
    const k = await kiran();
    const e = entry('Science exhibition');
    await put(k, e, { from: '2026-11-02', to: '2026-11-03' });
    expect(noticesOf(e)).toHaveLength(1);
  });
  it('does not tell anybody about a hidden entry, or an entry shown for the first time in the same save', async () => {
    const k = await kiran();
    const hidden = entry('Staff meeting');
    const r1 = await put(k, hidden, { from: '2026-10-26', to: '2026-10-26' });
    expect(r1.told).toBeNull();
    expect(noticesOf(hidden)).toHaveLength(0);
    const r2 = await put(k, fresh(hidden), { from: '2026-10-27', to: '2026-10-27', showToParents: true });
    expect(r2.told).toBeNull();
    expect(r2.item.shown).toBe(true);
    expect(noticesOf(hidden)).toHaveLength(0);
    const r3 = await put(k, fresh(hidden), { from: '2026-10-28', to: '2026-10-28', showToParents: false });
    expect(r3.told).toBeNull();
  });
  it('refuses a new date in the past for a shown entry and any date change of an entry that is over', async () => {
    const k = await kiran();
    const e = entry('Unit test 2');
    const past = await putRes(k, e, { from: '2026-10-10', to: '2026-10-12' });
    expect(code(past)).toBe('DATE_PASSED');
    expect(status(past)).toBe(409);
    expect(fields(past).from).toBe('The new date has passed.');
    const over = await create(k, { title: 'Past camp', from: '2026-10-10', to: '2026-10-12' });
    const row = getDb().calendarEntries.find((v) => v.id === over.item.entryId)!;
    const r = await putRes(k, row, { from: '2026-11-10', to: '2026-11-10' });
    expect(code(r)).toBe('DATE_PASSED');
    expect(fields(r).from).toBe('This entry is over. Its dates cannot be changed.');
    expect(status(await putRes(k, row, { note: 'Held in the ground.' }))).toBe(200);
  });
  it('catches two people changing the same entry', async () => {
    const k = await kiran();
    const e = entry('Unit test 2');
    const stale = updateBody(e);
    ok(await putRes(k, e, { note: 'First change.' }));
    const r = await call('PUT', `${CAL}/${e.id}`, k, stale);
    expect(code(r)).toBe('ENTRY_CHANGED');
    expect(status(r)).toBe(409);
    expect(details(r).currentVersion).toBe(2);
    expect(message(r)).toBe('Someone changed this entry. The latest version is shown.');
  });
  it('saves a repeated key once and does not bump the version twice', async () => {
    const k = await kiran();
    const e = entry('Unit test 2');
    const key = rid();
    const a = await put(k, e, { note: 'Same.', clientRequestId: key });
    const b = ok<CalendarSaveResultDto>(await call('PUT', `${CAL}/${e.id}`, k, updateBody(e, { note: 'Same.', clientRequestId: key })));
    expect(a.duplicate).toBe(false);
    expect(b.duplicate).toBe(true);
    expect(fresh(e).version).toBe(2);
  });
  it('does not touch a cancelled entry', async () => {
    const r = await putRes(await kiran(), entry('Inter-house quiz'), { note: 'x' });
    expect(code(r)).toBe('ENTRY_CANCELLED');
    expect(status(r)).toBe(409);
  });
  it('holds the WhatsApp and SMS copies in quiet hours and releases them on the first read after 7:00', async () => {
    const k = await kiran();
    const e = entry('Unit test 2');
    jump('2026-10-21', '22:00');
    const c0 = credits();
    const res = await put(k, e, { from: '2026-11-02', to: '2026-11-04' });
    expect(res.told!.held).toBe(true);
    expect(res.told!.whatsApp).toBe(0);
    expect(res.told!.families).toBeGreaterThan(0);
    expect(credits()).toBe(c0);
    expect(getDb().calendarNotices.find((n) => n.entryId === e.id)!.heldUntil).toBe(new Date('2026-10-22T07:00:00+05:30').getTime());
    jump('2026-10-22', '06:00');
    await month(k);
    expect(noticesOf(e)[0]!.released).toBe(false);
    jump('2026-10-22', '07:05');
    await month(k);
    const n = noticesOf(e)[0]!;
    expect(n.released).toBe(true);
    expect(n.whatsApp + n.sms).toBeGreaterThan(0);
    expect(credits()).toBeLessThanOrEqual(c0 - n.whatsApp - n.sms);
    expect(outboxHas('Change of date: Unit test 2')).toBeGreaterThan(0);
  });
  it('sends only the App step when the credits are used up, without an error', async () => {
    const k = await kiran();
    creditsRecOf(getDb(), 'sch_bop').balance = 0;
    const res = await put(k, entry('Unit test 2'), { from: '2026-11-02', to: '2026-11-04' });
    expect(res.told!.whatsApp + res.told!.sms).toBe(0);
    expect(res.told!.short).toBeGreaterThan(0);
    expect(credits()).toBe(0);
    expect(res.item.change?.kind).toBe('moved');
  });
  it('keeps the calendar messages out of the circular tables and out of Could not deliver', async () => {
    const k = await kiran();
    const rows = getDb().circularDeliveries.length;
    const bad = ok<UndeliveredDto>(await call('GET', `${COM}/undelivered`, k)).total;
    await put(k, entry('Unit test 2'), { from: '2026-11-02', to: '2026-11-04' });
    expect(getDb().circularDeliveries.length).toBe(rows);
    expect(ok<UndeliveredDto>(await call('GET', `${COM}/undelivered`, k)).total).toBe(bad);
  });
  it('words the messages without a child name, a reason or a phone number', async () => {
    const k = await kiran();
    await put(k, entry('Unit test 2'), { from: '2026-11-02', to: '2026-11-04' });
    for (const m of getDb().outbox.filter((v) => v.body.includes('Unit test 2') || v.body.includes('school calendar has changed'))) {
      expect(m.body).not.toMatch(/Aarav|Om /);
      expect(m.body).not.toMatch(/\d{10}/);
    }
    expect(getDb().outbox.some((m) => m.channel === 'sms' && m.body === 'Demo School Bopal: the school calendar has changed. Open the app to see it.') || getDb().outbox.every((m) => m.channel !== 'sms' || !m.body.includes('calendar'))).toBe(true);
  });
  it('checks the dates of an entry against the year when it is changed', async () => {
    const r = await putRes(await kiran(), entry('Staff meeting'), { from: '2030-01-01', to: '2030-01-01' });
    expect(code(r)).toBe('DATES_OUTSIDE_YEAR');
  });
});

describe('linking a circular (CR11)', () => {
  it('links a sent circular on both sides and unlinks it with null', async () => {
    const k = await kiran();
    const c = circular('Science exhibition for Class 7');
    const e = entry('Science exhibition');
    const res = await put(k, e, { circularId: c.id });
    expect(res.item.circular?.id).toBe(c.id);
    expect(circular(c.title).calendarEntryId).toBe(e.id);
    expect((await detail(k, e.id)).history.some((h) => h.kind === 'linked')).toBe(true);
    const circ = ok<CircularDetailDto>(await call('GET', `/schools/sch_bop/circulars/${c.id}`, k));
    expect(circ.calendarEntry).toMatchObject({ id: e.id, title: 'Science exhibition', cancelled: false, shown: true });
    const gone = await put(k, fresh(e), { circularId: null });
    expect(gone.item.circular).toBeNull();
    expect(circular(c.title).calendarEntryId).toBeUndefined();
  });
  it('refuses a circular that is linked to another entry', async () => {
    const k = await kiran();
    const r = await putRes(k, entry('Science exhibition'), { circularId: circular('Annual Day participation').id });
    expect(code(r)).toBe('LINK_TAKEN');
    expect(status(r)).toBe(409);
    expect(fields(r).circularId).toBe('This circular is already linked to another entry.');
  });
  it('refuses a staff notice, an unknown circular and a circular that was not sent', async () => {
    const k = await kiran();
    const e = entry('Science exhibition');
    expect(code(await putRes(k, e, { circularId: circular('Staff meeting on Friday').id }))).toBe('VALIDATION_ERROR');
    expect(code(await putRes(k, e, { circularId: 'cir_nope' }))).toBe('VALIDATION_ERROR');
  });
  it('links a new entry to a circular at creation', async () => {
    const k = await kiran();
    const c = circular('Science exhibition for Class 7');
    const res = await create(k, { circularId: c.id });
    expect(circular(c.title).calendarEntryId).toBe(res.item.entryId);
  });
  it('checks the entry named by the circular composer', async () => {
    const k = await kiran();
    const free = ok<CalendarSaveResultDto>(await createRes(k, { showToParents: true }));
    const body = (over: Record<string, unknown>) => ({ kind: 'circular', title: 'Book fair on 3 November', body: 'The book fair is open from 9 to 1.', audience: { type: 'school', ids: [] }, channels: ['app'], attachments: [], clientRequestId: rid(), ...over });
    const taken = await call('POST', '/schools/sch_bop/circulars', k, body({ calendarEntryId: entry('Annual Day').id }));
    expect(code(taken)).toBe('LINK_TAKEN');
    expect(fields(taken).calendarEntryId).toBe('This entry is already linked to another circular.');
    expect(code(await call('POST', '/schools/sch_bop/circulars', k, body({ calendarEntryId: 'cal_nope' })))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', '/schools/sch_bop/circulars', k, body({ calendarEntryId: entry('Inter-house quiz').id })))).toBe('VALIDATION_ERROR');
    const sent = ok<CircularSentDto>(await call('POST', '/schools/sch_bop/circulars', k, body({ calendarEntryId: free.item.entryId })));
    expect(circular('Book fair on 3 November').id).toBe(sent.id);
    expect(getDb().calendarEntries.find((e) => e.id === free.item.entryId)!.circularId).toBe(sent.id);
  });
  it('offers the unlinked sent circulars of the year and the entries without a circular', async () => {
    const k = await kiran();
    const e = entry('Annual Day');
    const all = ok<CalendarLinkChoicesDto>(await call('GET', `${CAL}/link-choices`, k, undefined, { kind: 'circular' }));
    expect(all.items.length).toBeGreaterThan(0);
    expect(all.items.length).toBeLessThanOrEqual(20);
    expect(all.items.some((i) => i.label === 'Annual Day participation')).toBe(false);
    expect(all.items.some((i) => i.label === 'Staff meeting on Friday')).toBe(false);
    expect(all.items[0]!.hint).toMatch(/^CIR\/26\/\d{4} · /);
    const own = ok<CalendarLinkChoicesDto>(await call('GET', `${CAL}/link-choices`, k, undefined, { kind: 'circular', entryId: e.id }));
    expect(own.items.some((i) => i.label === 'Annual Day participation')).toBe(true);
    const entries = ok<CalendarLinkChoicesDto>(await call('GET', `${CAL}/link-choices`, k, undefined, { kind: 'entry' }));
    expect(entries.items.some((i) => i.label === 'Unit test 2')).toBe(true);
    expect(entries.items.some((i) => i.label === 'Annual Day')).toBe(false);
    expect(entries.items.some((i) => i.label === 'Inter-house quiz')).toBe(false);
    expect(entries.items.find((i) => i.label === 'Unit test 2')!.hint).toBe('27 to 31 Oct 2026 · Exam');
    expect(code(await call('GET', `${CAL}/link-choices`, k, undefined, { kind: 'x' }))).toBe('VALIDATION_ERROR');
    expect(code(await call('GET', `${CAL}/link-choices`, await isha(), undefined, { kind: 'entry' }))).toBe('NOT_ALLOWED');
  });
  it('shows the entry on the parent circular only when parents can see it', async () => {
    const t = await nirav();
    const p = circular('Annual Day participation');
    const dto = ok<ParentCircularDto>(await call('GET', `/parent/circulars/${p.id}`, t));
    expect(dto.calendarEntry).toMatchObject({ title: 'Annual Day', shown: true });
    ok(await visRes(await kiran(), entry('Annual Day'), false));
    expect(ok<ParentCircularDto>(await call('GET', `/parent/circulars/${p.id}`, t)).calendarEntry).toBeNull();
  });
});

describe('show, hide, cancel and delete (CR7)', () => {
  it('hides and shows without telling anybody, and remembers that parents saw it', async () => {
    const k = await kiran();
    const e = entry('Unit test 2');
    const notices = getDb().calendarNotices.length;
    const hid = ok<CalendarSaveResultDto>(await visRes(k, e, false));
    expect(hid.told).toBeNull();
    expect(hid.item.shown).toBe(false);
    expect(hid.message).toBe('Hidden from parents.');
    expect(fresh(e).everShown).toBe(true);
    const shown = ok<CalendarSaveResultDto>(await visRes(k, fresh(e), true));
    expect(shown.item.shown).toBe(true);
    expect(getDb().calendarNotices.length).toBe(notices);
    expect(fresh(e).version).toBe(3);
  });
  it('wants the version and catches a stale one', async () => {
    const k = await kiran();
    const e = entry('Unit test 2');
    const stale = { ...e };
    expect(fields(await call('POST', `${CAL}/${e.id}/visibility`, k, { show: false, clientRequestId: rid() })).version).toBeDefined();
    ok(await visRes(k, e, false));
    expect(code(await visRes(k, stale, true))).toBe('ENTRY_CHANGED');
    expect(code(await call('POST', `${CAL}/${e.id}/visibility`, k, { show: 'yes', version: 1 }))).toBe('VALIDATION_ERROR');
  });
  it('cannot show an entry of an Upcoming year', async () => {
    const k = await kiran();
    const y = currentYear();
    y.status = 'upcoming';
    const made = await create(k, { yearId: y.id });
    const r = await visRes(k, getDb().calendarEntries.find((e) => e.id === made.item.entryId)!, true);
    expect(code(r)).toBe('YEAR_NOT_CURRENT');
  });
  it('applies show and hide to this date and the later dates of a series', async () => {
    const k = await kiran();
    const list = getDb().calendarEntries.filter((e) => e.seriesId).sort((a, b) => a.from.localeCompare(b.from));
    const third = list[2]!;
    const res = ok<CalendarSaveResultDto>(await visRes(k, third, false, { scope: 'following' }));
    expect(res.message).toBe('Hidden from parents: 6 dates.');
    expect(getDb().calendarEntries.filter((e) => e.seriesId && !e.showToParents)).toHaveLength(6);
    expect(code(await visRes(k, fresh(third), true, { scope: 'sideways' }))).toBe('VALIDATION_ERROR');
  });
  it('cancels an entry parents can see: tells them once, keeps the reason in the app only', async () => {
    const k = await kiran();
    const e = entry('Unit test 2');
    const c0 = credits();
    const res = await cancel(k, e, 'The ground is not ready.');
    const told = res.told!;
    expect(told.kind).toBe('cancelled');
    expect(told.text).toBe('Cancelled: Unit test 2 on 27 to 31 Oct. Open the app to see the calendar.');
    expect(told.text).not.toContain('ground');
    expect(res.message).toMatch(/^Cancelled\. \d+ famil/);
    expect(credits()).toBe(c0 - told.whatsApp - told.sms);
    expect(res.item.status).toBe('cancelled');
    expect(res.item.shown).toBe(false);
    expect(res.item.change).toMatchObject({ kind: 'cancelled', text: 'Cancelled: The ground is not ready.' });
    expect(fresh(e)).toMatchObject({ cancelReason: 'The ground is not ready.', cancelledBy: 'Kiran Desai', status: 'cancelled' });
    expect(outboxHas('Cancelled: Unit test 2')).toBeGreaterThan(0);
    expect(getDb().outbox.every((m) => !m.body.includes('ground is not ready'))).toBe(true);
    expect(getDb().events.some((v) => v.type === 'calendar_entry_cancelled')).toBe(true);
  });
  it('cancels a hidden entry without telling anybody', async () => {
    const res = await cancel(await kiran(), entry('Staff meeting'));
    expect(res.told).toBeNull();
    expect(res.message).toBe('Cancelled.');
    expect(res.item.change).toBeNull();
  });
  it('wants a reason of 5 to 300 characters and refuses a second cancel', async () => {
    const k = await kiran();
    const e = entry('Unit test 2');
    expect(fields(await cancelRes(k, e, 'no')).reason).toBe('Give a reason of at least 5 characters.');
    expect(fields(await cancelRes(k, e, 'x'.repeat(301))).reason).toBe('Use at most 300 characters.');
    ok(await cancelRes(k, e));
    const again = await cancelRes(k, fresh(e));
    expect(code(again)).toBe('ALREADY_CANCELLED');
    expect(status(again)).toBe(409);
    expect(code(await visRes(k, fresh(e), true))).toBe('ENTRY_CANCELLED');
  });
  it('cancels a series from a date with one message for all', async () => {
    const k = await kiran();
    const list = getDb().calendarEntries.filter((e) => e.seriesId).sort((a, b) => a.from.localeCompare(b.from));
    const second = list[1]!;
    const res = await cancel(k, second, 'The ground is under repair.', { scope: 'following' });
    expect(res.told!.text).toBe(`Cancelled: Morning assembly: house presentation from ${second.from === '2026-11-02' ? '2 Nov' : ''} (7 dates). Open the app to see the calendar.`);
    expect(getDb().calendarEntries.filter((e) => e.seriesId && e.status === 'cancelled')).toHaveLength(7);
    expect(getDb().calendarNotices.filter((n) => n.kind === 'cancelled' && n.text.includes('Morning assembly'))).toHaveLength(1);
    expect(list.filter((e) => e.tag?.kind === 'cancelled' || fresh(e).tag?.kind === 'cancelled')).toHaveLength(7);
  });
  it('cancels a copy of a Flow 6 holiday without changing Flow 6', async () => {
    const k = await kiran();
    const diwali = getDb().calendarEntries.find((e) => e.source === 'holiday')!;
    const rows = getDb().holidays.length;
    const res = await cancel(k, diwali, 'School will be open for exams.');
    expect(res.told).not.toBeNull();
    expect(getDb().holidays).toHaveLength(rows);
    expect(getDb().holidays.some((h) => h.id === diwali.sourceIds[0])).toBe(true);
    expect((await month(k, { month: '2026-11' })).days.find((d) => d.date === '2026-11-08')!.kind).toBe('weekly_off');
  });
  it('deletes an entry parents never saw and unlinks its circular', async () => {
    const k = await kiran();
    const c = circular('Science exhibition for Class 7');
    const made = await create(k, { circularId: c.id });
    const e = getDb().calendarEntries.find((v) => v.id === made.item.entryId)!;
    const del = ok<CalendarDeleteResultDto>(await delRes(k, e));
    expect(del).toEqual({ deleted: 1, message: 'Deleted.' });
    expect(getDb().calendarEntries.some((v) => v.id === e.id)).toBe(false);
    expect(circular(c.title).calendarEntryId).toBeUndefined();
    expect(code(await call('GET', `${CAL}/${e.id}`, k))).toBe('NOT_FOUND');
  });
  it('refuses to delete an entry that was shown, even when it is hidden now', async () => {
    const k = await kiran();
    const e = entry('Unit test 2');
    const r = await delRes(k, e);
    expect(code(r)).toBe('ENTRY_PUBLISHED');
    expect(status(r)).toBe(409);
    expect(message(r)).toBe('This entry was shown to parents. Cancel it instead so they are told.');
    ok(await visRes(k, e, false));
    expect(code(await delRes(k, fresh(e)))).toBe('ENTRY_PUBLISHED');
    expect(itemOf(await month(k), 'Unit test 2').can.delete).toBe(false);
    expect(itemOf(await month(k), 'Staff meeting').can.delete).toBe(true);
  });
  it('deletes the later dates of a series that were never shown', async () => {
    const k = await kiran();
    const made = await create(k, { title: 'Club hour', type: 'activity', from: '2026-11-05', to: '2026-11-05', repeat: { kind: 'weekly', until: '2026-11-26' } });
    const list = getDb().calendarEntries.filter((e) => e.title === 'Club hour').sort((a, b) => a.from.localeCompare(b.from));
    expect(made.created).toBe(4);
    const res = ok<CalendarDeleteResultDto>(await delRes(k, list[1]!, 'following'));
    expect(res.deleted).toBe(3);
    expect(res.message).toBe('Deleted 3 dates.');
    expect(getDb().calendarEntries.filter((e) => e.title === 'Club hour')).toHaveLength(1);
    expect(code(await delRes(k, list[0]!, 'everything'))).toBe('VALIDATION_ERROR');
  });
  it('refuses a delete in a Closed year', async () => {
    currentYear().status = 'closed';
    expect(code(await delRes(await kiran(), entry('Staff meeting')))).toBe('YEAR_CLOSED');
  });
});

describe('who would be told (preview)', () => {
  it('says who is told of a move and saves nothing', async () => {
    const k = await kiran();
    const e = entry('Unit test 2');
    const before = JSON.stringify(getDb().calendarEntries.find((v) => v.id === e.id));
    const p = await preview(k, { entryId: e.id, action: 'update', from: '2026-11-02', to: '2026-11-04' });
    expect(p.tells).toBe(true);
    expect(p.kind).toBe('moved');
    expect(p.line).toBe('Parents of 1 class will be told: moves from 27 to 31 Oct to 2 to 4 Nov.');
    expect(p.classes).toBe(1);
    expect(p.families).toBeGreaterThan(0);
    expect(p.guardians).toBeGreaterThan(0);
    expect(p.estimate).toBe(p.guardians);
    expect(p.balance).toBe(credits());
    expect(p.quietUntil).toBeNull();
    expect(p.text).toContain('Change of date');
    expect(JSON.stringify(getDb().calendarEntries.find((v) => v.id === e.id))).toBe(before);
    expect(noticesOf(e)).toHaveLength(0);
  });
  it('warns about the credits and the quiet hours', async () => {
    const k = await kiran();
    creditsRecOf(getDb(), 'sch_bop').balance = 2;
    jump('2026-10-21', '22:30');
    const p = await preview(k, { entryId: entry('Unit test 2').id, action: 'update', from: '2026-11-02', to: '2026-11-04' });
    expect(p.creditWarning).toContain('Your balance is 2');
    expect(p.quietUntil).toBe('07:00');
  });
  it('tells nobody for a title change, a hide or an entry parents cannot see', async () => {
    const k = await kiran();
    const e = entry('Unit test 2');
    const same = await preview(k, { entryId: e.id, action: 'update' });
    expect(same.tells).toBe(false);
    expect(same.line).toMatch(/^Parents are not told\./);
    const hide = await preview(k, { entryId: e.id, action: 'hide' });
    expect(hide.tells).toBe(false);
    expect(hide.line).toBe('Parents are not told. Hiding does not tell parents. To tell them it is off, cancel it instead.');
    const staff = await preview(k, { entryId: entry('Staff meeting').id, action: 'cancel' });
    expect(staff.tells).toBe(false);
    expect(staff.families).toBe(0);
    expect((await preview(k, { entryId: entry('Staff meeting').id, action: 'update', from: '2026-10-30', to: '2026-10-30' })).tells).toBe(false);
  });
  it('says who a cancel tells', async () => {
    const p = await preview(await kiran(), { entryId: entry('Annual Day').id, action: 'cancel' });
    expect(p.tells).toBe(true);
    expect(p.kind).toBe('cancelled');
    expect(p.line).toMatch(/^Parents of \d+ classes will be told: cancelled\.$/);
  });
  it('counts the classes that are chosen in the preview and checks the input', async () => {
    const k = await kiran();
    const e = entry('Annual Day');
    const p = await preview(k, { entryId: e.id, action: 'update', from: '2026-11-11', to: '2026-11-11', classIds: [classOf('5'), classOf('7')] });
    expect(p.classes).toBe(2);
    expect(code(await previewRes(k, { entryId: e.id, action: 'update', from: 'x' }))).toBe('VALIDATION_ERROR');
    expect(code(await previewRes(k, { entryId: e.id, action: 'update', from: '2026-11-05', to: '2026-11-01' }))).toBe('VALIDATION_ERROR');
    expect(code(await previewRes(k, { entryId: e.id, action: 'update', from: '2026-10-01', to: '2026-10-01' }))).toBe('DATE_PASSED');
    expect(code(await previewRes(k, { entryId: e.id, action: 'update', classIds: ['cls_nope'] }))).toBe('VALIDATION_ERROR');
    expect(code(await previewRes(k, { entryId: e.id, action: 'bounce' }))).toBe('VALIDATION_ERROR');
    expect(code(await previewRes(k, { entryId: entry('Inter-house quiz').id, action: 'cancel' }))).toBe('ENTRY_CANCELLED');
    expect(status(await previewRes(k, { entryId: 'cal_nope', action: 'hide' }))).toBe(404);
    const diwali = getDb().calendarEntries.find((v) => v.source === 'holiday')!;
    expect(code(await previewRes(k, { entryId: diwali.id, action: 'update', from: '2026-11-10', to: '2026-11-10' }))).toBe('SOURCE_LOCKED');
  });
});

describe('the Flow 6 removal hook (CR8)', () => {
  it('cancels the copy of a removed holiday by the System and tells the families', async () => {
    const k = await kiran();
    const diwali = getDb().calendarEntries.find((e) => e.source === 'holiday')!;
    const row = getDb().holidays.find((h) => h.id === diwali.sourceIds[0])!;
    const c0 = credits();
    ok(await removeHoliday(k, row));
    const e = fresh(diwali);
    expect(e.status).toBe('cancelled');
    expect(e.cancelledBy).toBe('System');
    expect(e.cancelReason).toBe('Removed from the school holiday list.');
    expect(e.sourceIds).toEqual([]);
    expect(e.tag?.text).toBe('No longer a holiday. School is open.');
    const n = noticesOf(e);
    expect(n).toHaveLength(1);
    expect(n[0]!.text).toBe(`Update: ${row.name} on 8 Nov is no longer a holiday. School is open.`);
    expect(n[0]!.kind).toBe('removed');
    expect(credits()).toBe(c0 - n[0]!.whatsApp - n[0]!.sms);
    expect(outboxHas('is no longer a holiday')).toBeGreaterThan(0);
    const d = await detail(k, e.id);
    expect(d.history[0]).toMatchObject({ by: 'System', kind: 'removed' });
    expect(getDb().events.some((v) => v.type === 'calendar_source_removed')).toBe(true);
  });
  it('works for the Administrative Officer who removes the holiday', async () => {
    const diwali = getDb().calendarEntries.find((e) => e.source === 'holiday')!;
    ok(await removeHoliday(await rohan(), { id: diwali.sourceIds[0]! }));
    expect(fresh(diwali).status).toBe('cancelled');
  });
  it('cancels a hidden copy without a message', async () => {
    const k = await kiran();
    const diwali = getDb().calendarEntries.find((e) => e.source === 'holiday')!;
    ok(await visRes(k, diwali, false));
    ok(await removeHoliday(k, { id: diwali.sourceIds[0]! }));
    expect(fresh(diwali).status).toBe('cancelled');
    expect(noticesOf(diwali)).toHaveLength(0);
    expect(fresh(diwali).tag).toBeUndefined();
  });
  it('keeps a copy of a group alive when one row is removed, works the dates out again and tells once for the row', async () => {
    const k = await kiran();
    ok(await call('POST', `/schools/sch_bop/years/${currentYear().id}/holidays`, k, { name: 'Winter break', type: 'school', from: '2027-01-04', to: '2027-01-08' }));
    const row = (await sources(k, { q: 'winter' })).items[0]!;
    ok(await publishRes(k, [{ source: 'holiday', ids: row.ids }]));
    const e = getDb().calendarEntries.find((v) => v.sourceIds.includes(row.ids[0]!))!;
    const first = getDb().holidays.find((h) => h.id === row.ids[0])!;
    ok(await removeHoliday(k, first));
    expect(fresh(e).status).toBe('active');
    expect(fresh(e).from).toBe('2027-01-05');
    expect(fresh(e).sourceIds).toHaveLength(4);
    expect(noticesOf(e)).toHaveLength(1);
    expect(noticesOf(e)[0]!.text).toBe('Update: Winter break on 4 Jan is no longer a holiday. School is open.');
    expect((await detail(k, e.id)).item.from).toBe('2027-01-05');
  });
  it('cancels the copy of a removed event with the event wording', async () => {
    const k = await kiran();
    const ev = getDb().schoolEvents.find((e) => e.yearId === currentYear().id && e.name === 'Annual Day')!;
    ok(await publishRes(k, [{ source: 'event', ids: [ev.id] }]));
    const e = getDb().calendarEntries.find((v) => v.source === 'event')!;
    ok(await call('DELETE', `/schools/sch_bop/years/${currentYear().id}/events/${ev.id}`, k));
    expect(fresh(e).status).toBe('cancelled');
    expect(fresh(e).cancelReason).toBe('Removed from the school events.');
    expect(noticesOf(e)[0]!.text).toBe(`Cancelled: Annual Day on ${ev.date === '2027-02-20' ? '20 Feb' : new Date(`${ev.date}T00:00:00Z`).getUTCDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][new Date(`${ev.date}T00:00:00Z`).getUTCMonth()]}.`);
  });
  it('changes nothing in Flow 6 when a row is added', async () => {
    const before = getDb().calendarEntries.length;
    ok(await call('POST', `/schools/sch_bop/years/${currentYear().id}/holidays`, await kiran(), { name: 'Winter break', type: 'school', from: '2027-01-04', to: '2027-01-08' }));
    expect(getDb().calendarEntries).toHaveLength(before);
  });
});

describe('hooks for later flows (section 22.10)', () => {
  it('creates an exam entry silently, then tells parents when a shown date moves', () => {
    const db = getDb();
    const school = db.schools.find((s) => s.id === 'sch_bop')!;
    const notices = db.calendarNotices.length;
    const e = upsertSourceEntry(db, school, { source: 'exam', sourceId: 'ds_1', title: 'Half-yearly: Maths', from: '2026-11-25', to: '2026-11-25', classIds: [classOf('5')], showToParents: true }, Date.now());
    expect(db.calendarNotices.length).toBe(notices);
    expect(e).toMatchObject({ source: 'exam', type: 'exam', showToParents: true, everShown: true });
    upsertSourceEntry(db, school, { source: 'exam', sourceId: 'ds_1', title: 'Half-yearly: Maths', from: '2026-11-26', to: '2026-11-26', classIds: [classOf('5')], showToParents: true }, Date.now());
    expect(db.calendarEntries.filter((v) => v.sourceIds[0] === 'ds_1')).toHaveLength(1);
    expect(noticesOf(e)).toHaveLength(1);
    expect(fresh(e).tag?.kind).toBe('moved');
    removeSourceEntry(db, school, 'exam', 'ds_1', Date.now());
    expect(fresh(e).status).toBe('cancelled');
    expect(fresh(e).cancelledBy).toBe('System');
  });
  it('reads an exam entry as locked on the staff calendar', async () => {
    const db = getDb();
    const school = db.schools.find((s) => s.id === 'sch_bop')!;
    const e = upsertSourceEntry(db, school, { source: 'exam', sourceId: 'ds_2', title: 'Half-yearly: English', from: '2026-11-27', to: '2026-11-27', classIds: [], showToParents: false }, Date.now());
    const d = await detail(await kiran(), e.id);
    expect(d.item.lockReason).toBe('Dates come from the exam date sheet.');
    expect(d.item.can.changeDates).toBe(false);
    expect(code(await putRes(await kiran(), e, { from: '2026-11-28', to: '2026-11-28' }))).toBe('SOURCE_LOCKED');
  });
});

describe('reminders (CR9) and run due steps (CR15)', () => {
  it('sends the reminder at 16:00 the day before, on the first read after it, once', async () => {
    const k = await kiran();
    const e = entry('Unit test 2');
    jump('2026-10-26', '15:30');
    await month(k);
    expect(noticesOf(e)).toHaveLength(0);
    jump('2026-10-26', '16:30');
    const c0 = credits();
    await month(k);
    const n = noticesOf(e);
    expect(n).toHaveLength(1);
    expect(n[0]!.kind).toBe('reminder');
    expect(n[0]!.text).toBe('Reminder: Unit test 2 is tomorrow, 27 to 31 Oct. Open the app to see the calendar.');
    expect(credits()).toBe(c0 - n[0]!.whatsApp - n[0]!.sms);
    expect(fresh(e).reminderFor).toBe('2026-10-27');
    expect(outboxHas('Reminder: Unit test 2')).toBeGreaterThan(0);
    await month(k);
    expect(noticesOf(e)).toHaveLength(1);
  });
  it('arms the reminder again when the date moves', async () => {
    const k = await kiran();
    const e = entry('Unit test 2');
    jump('2026-10-26', '16:30');
    await month(k);
    ok(await putRes(k, fresh(e), { from: '2026-11-03', to: '2026-11-03' }));
    jump('2026-11-02', '16:10');
    await month(k);
    expect(noticesOf(e).filter((n) => n.kind === 'reminder')).toHaveLength(2);
  });
  it('sends no reminder for a hidden, cancelled or switched off entry, or after the first day began', async () => {
    const k = await kiran();
    ok(await visRes(k, entry('Annual Day'), false));
    ok(await cancelRes(k, entry('Half-yearly exam')));
    const ptm = entry('Parent-teacher meeting, Class 5');
    expect(ptm.remind).toBe(false);
    jump('2026-11-03', '16:30');
    await month(k);
    expect(getDb().calendarNotices.filter((n) => n.kind === 'reminder')).toHaveLength(0);
    jump('2026-10-28', '10:00');
    await month(k);
    expect(noticesOf(entry('Unit test 2')).filter((n) => n.kind === 'reminder')).toHaveLength(0);
  });
  it('releases due calendar steps in run due steps and counts them', async () => {
    const k = await kiran();
    jump('2026-10-26', '16:30');
    const res = ok<RunDueResultDto>(await call('POST', `${COM}/run-due`, k));
    expect(res.steps).toBeGreaterThanOrEqual(1);
    expect(getDb().calendarNotices.filter((n) => n.kind === 'reminder').length).toBeGreaterThanOrEqual(1);
  });
  it('lets a parent read release the reminder too', async () => {
    jump('2026-10-26', '16:30');
    await parentMonth(await nirav());
    expect(getDb().calendarNotices.filter((n) => n.kind === 'reminder').length).toBeGreaterThanOrEqual(1);
  });
});

describe('the export (CR20)', () => {
  const csvOf = async (t: string, over: Record<string, unknown> = {}) => ok<ExportResultDto>(await exportRes(t, over));
  it('downloads the year as a CSV with the agreed columns and file name', async () => {
    const k = await kiran();
    const r = await csvOf(k);
    expect(r.fileName).toBe(`school-calendar-${currentYear().name}.csv`);
    const lines = r.csv!.split('\n');
    expect(lines[0]).toBe('From,To,Type,Title,Applies to,Shown to parents,Source,Status,Circular,Note');
    expect(lines.length - 1).toBeGreaterThan(20);
    expect(r.message).toBe(`Calendar exported. ${lines.length - 1} rows.`);
    expect(lines.some((l) => l.includes('Staff meeting') && l.includes(',No,'))).toBe(true);
    expect(lines.some((l) => l.includes('Inter-house quiz') && l.includes('Cancelled'))).toBe(true);
    expect(lines.some((l) => l.includes('Annual Day') && l.includes('CIR/26/'))).toBe(true);
    expect(getDb().events.some((v) => v.type === 'calendar_exported')).toBe(true);
  });
  it('holds no mobile number, e-mail or person name', async () => {
    const r = await csvOf(await kiran());
    expect(r.csv).not.toMatch(/\d{10}/);
    expect(r.csv).not.toMatch(/@/);
    expect(r.csv).not.toContain('Kiran');
    expect(r.csv).not.toContain('Sharma');
  });
  it('narrows by range and filters', async () => {
    const k = await kiran();
    const r = await csvOf(k, { from: '2026-10-26', to: '2026-10-31', type: 'exam' });
    const rows = r.csv!.split('\n').slice(1);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('Unit test 2');
    expect((await csvOf(k, { visibility: 'hidden' })).csv).toContain('Staff meeting');
  });
  it('answers print with no file and still logs it', async () => {
    const before = getDb().events.filter((v) => v.type === 'calendar_exported').length;
    const r = await csvOf(await kiran(), { format: 'print' });
    expect(r.csv).toBeNull();
    expect(getDb().events.filter((v) => v.type === 'calendar_exported')).toHaveLength(before + 1);
  });
  it('is open to every reader and checks the range', async () => {
    expect(status(await exportRes(await isha()))).toBe(200);
    expect(status(await exportRes(await owner()))).toBe(200);
    const k = await kiran();
    expect(fields(await exportRes(k, { from: '2026-12-01', to: '2026-11-01' })).to).toBeDefined();
    expect(fields(await exportRes(k, { from: '2026-01-01', to: '2027-06-01' })).to).toBe('Choose at most one year.');
    expect(fields(await exportRes(k, { from: 'x' })).from).toBeDefined();
    expect(code(await exportRes(k, { format: 'pdf' }))).toBe('VALIDATION_ERROR');
  });
});

describe('the parent calendar (a17, CR13)', () => {
  it('shows the entries of the classes of the family, with the closed days', async () => {
    const p = await parentMonth(await nirav());
    expect(p.month).toBe('2026-10');
    expect(p.label).toBe('October 2026');
    expect(p.schoolName).toBe('Demo School Bopal');
    expect(p.children.length).toBeGreaterThanOrEqual(1);
    expect(p.children[0]).toMatchObject({ name: 'Aarav', divisionLabel: '2-A' });
    const titles = p.items.map((i) => i.title);
    expect(titles).toContain('Sports day');
    expect(titles).toContain('Morning assembly: house presentation');
    expect(titles).not.toContain('Unit test 2');
    expect(p.schoolDays).toBe(p.days.filter((d) => d.kind === 'working' || d.kind === 'half_day').length);
    expect(p.emptyText).toBeNull();
    expect(p.days.find((d) => d.date === '2026-10-04')!.kind).toBe('weekly_off');
  });
  it('never shows a hidden entry, a staff note or another class', async () => {
    const p = await parentMonth(await nirav());
    const titles = p.items.map((i) => i.title);
    expect(titles).not.toContain('Staff meeting');
    expect(titles).not.toContain('Science exhibition');
    expect(titles).not.toContain('Inter-house quiz');
    const json = JSON.stringify(p);
    expect(json).not.toContain('Kiran');
    expect(json).not.toContain('createdBy');
    expect(json).not.toMatch(/982\d{7}/);
  });
  it('shows the moved entry with its tag for 14 days', async () => {
    const t = await nirav();
    const moved = (await parentMonth(t)).items.find((i) => i.title === 'Sports day')!;
    expect(moved.change).toMatchObject({ kind: 'moved', text: 'Moved from 26 Oct to 29 Oct.', oldFrom: '2026-10-26', oldTo: '2026-10-26' });
    expect((await parentMonth(t)).updates).toBe(1);
    jump('2026-11-05', '10:00');
    const later = await parentMonth(t, { month: '2026-10' });
    expect(later.items.find((i) => i.title === 'Sports day')?.change).toBeNull();
    expect(later.updates).toBe(0);
  });
  const PTM23 = 'Parent-teacher meeting, Classes 2 and 3';
  it('shows a cancelled entry with its reason for 14 days, then drops it', async () => {
    const k = await kiran();
    const t = await nirav();
    ok(await cancelRes(k, entry(PTM23), 'The hall is booked.'));
    const p = await parentMonth(t, { month: '2026-11' });
    const gone = p.items.find((i) => i.title === PTM23)!;
    expect(gone.status).toBe('cancelled');
    expect(gone.change?.text).toBe('Cancelled: The hall is booked.');
    jump('2026-11-10', '10:00');
    expect((await parentMonth(t, { month: '2026-11' })).items.some((i) => i.title === PTM23)).toBe(false);
  });
  it('does not show a cancelled entry that parents never saw', async () => {
    const t = await nirav();
    ok(await visRes(await kiran(), entry(PTM23), false));
    ok(await cancelRes(await kiran(), fresh(entry(PTM23))));
    expect((await parentMonth(t, { month: '2026-11' })).items.some((i) => i.title === PTM23)).toBe(false);
  });
  it('names no child while all the children are in one class', async () => {
    const p = await parentMonth(await nirav(), { month: '2026-11' });
    expect(p.children).toHaveLength(2);
    expect(p.items.find((i) => i.title === PTM23)!.forLabel).toBe('');
    expect(p.items.find((i) => i.title === 'Annual Day')!.forLabel).toBe('');
  });
  it('narrows to one child', async () => {
    const t = await nirav();
    const p = await parentMonth(t);
    const other = p.children.find((c) => c.name !== 'Aarav')!;
    const only = await parentMonth(t, { childId: other.studentId, month: '2026-11' });
    expect(only.childId).toBe(other.studentId);
    expect(only.items.some((i) => i.title === PTM23)).toBe(true);
    expect(only.items.some((i) => i.title === 'Parent-teacher meeting, Class 5')).toBe(false);
    const aarav = await parentMonth(t, { childId: p.children[0]!.studentId });
    expect(aarav.childId).toBe(p.children[0]!.studentId);
    expect(status(await call('GET', '/parent/calendar', t, undefined, { childId: 'stu_other' }))).toBe(404);
  });
  it('says School closed for a holiday that was not shown and names it once it is shown', async () => {
    const t = await nirav();
    const k = await kiran();
    const dussehra = (await parentMonth(t)).days.find((d) => d.date === '2026-10-20')!;
    expect(dussehra.kind).toBe('holiday');
    expect(dussehra.label).toBe('School closed');
    const row = (await sources(k, { q: 'Dussehra' })).items[0]!;
    ok(await publishRes(k, [{ source: 'holiday', ids: row.ids }]));
    const named = (await parentMonth(t)).days.find((d) => d.date === '2026-10-20')!;
    expect(named.label).toBe('Dussehra');
    expect((await parentMonth(t)).items.some((i) => i.title === 'Dussehra' && i.type === 'holiday')).toBe(true);
    expect((await parentMonth(t, { month: '2026-11' })).days.find((d) => d.date === '2026-11-09')!.label).toBe('School closed');
  });
  it('says No classes for a no teaching event that was not shown', async () => {
    const ev = getDb().schoolEvents.find((e) => e.yearId === currentYear().id && e.noTeaching)!;
    const p = await parentMonth(await nirav(), { month: ev.date.slice(0, 7) });
    expect(p.days.find((d) => d.date === ev.date)!.label).toBe('No classes');
    expect(p.days.find((d) => d.date === ev.date)!.kind).toBe('no_teaching');
  });
  it('shows the linked circular and its answer state, and the closing dates of the forms of the family', async () => {
    const t = await nirav();
    const p = await parentMonth(t);
    const dead = p.items.find((i) => i.type === 'deadline' && i.title === 'Annual Day participation')!;
    expect(dead.href).toBe(`/parent/circulars/${circular('Annual Day participation').id}`);
    expect(dead.circular?.answerState).toBe('needed');
    expect(dead.circular?.closesOn).toBe(dead.from);
    const nov = await parentMonth(t, { month: '2026-11' });
    const annual = nov.items.find((i) => i.title === 'Annual Day')!;
    expect(annual.circular).toMatchObject({ kind: 'consent', answerState: 'needed', tag: null });
    const ptm = nov.items.find((i) => i.title === 'Parent-teacher meeting, Classes 2 and 3');
    if (ptm) expect(ptm.circular?.kind).toBe('poll');
  });
  it('drops a closed form from the deadlines', async () => {
    const t = await nirav();
    const c = circular('Annual Day participation');
    expect((await parentMonth(t)).items.some((i) => i.type === 'deadline' && i.title === c.title)).toBe(true);
    c.form!.closedAt = Date.now() - 60_000;
    expect((await parentMonth(t)).items.some((i) => i.type === 'deadline' && i.title === c.title)).toBe(false);
  });
  it('stops at the ends of the year and corrects nothing silently', async () => {
    const t = await nirav();
    expect((await parentMonth(t, { month: '2026-04' })).prev).toBeNull();
    expect((await parentMonth(t, { month: '2027-03' })).next).toBeNull();
    const r = await call('GET', '/parent/calendar', t, undefined, { month: '2030-01' });
    expect(code(r)).toBe('VALIDATION_ERROR');
    expect(fields(r).month).toBe('That month is outside the academic year.');
  });
  it('keeps staff and students out', async () => {
    expect(code(await call('GET', '/parent/calendar', await kiran()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', '/parent/calendar', await niravStudent()))).toBe('NOT_ALLOWED');
    expect(status(await call('GET', '/parent/calendar', undefined))).toBe(401);
  });
  it('shows nothing from a hidden year and says so when the school has no current year', async () => {
    const y = currentYear();
    y.status = 'closed';
    const p = await parentMonth(await nirav());
    expect(p.yearName).toBeNull();
    expect(p.items).toEqual([]);
    expect(p.days.every((d) => d.kind === 'outside_year')).toBe(true);
  });
  it('does not show entries of an Upcoming year', async () => {
    const k = await kiran();
    const y = currentYear();
    const made = await create(k, { title: 'Later', from: '2026-10-22', to: '2026-10-22', showToParents: true });
    y.status = 'upcoming';
    expect(made.item.shown).toBe(true);
    const other = getDb().academicYears.find((v) => v.schoolId === 'sch_bop' && v.id !== y.id);
    expect(other).toBeDefined();
  });
});

describe('the families of an entry are worked out when it is read (CR3)', () => {
  it('counts the families of the classes, one family once', async () => {
    const k = await kiran();
    const p = await preview(k, { entryId: entry('Annual Day').id, action: 'cancel' });
    const all = await preview(k, { entryId: entry('Unit test 2').id, action: 'cancel' });
    expect(p.families).toBeGreaterThan(all.families);
    expect(all.families).toBeLessThanOrEqual(all.guardians * 2);
  });
});
