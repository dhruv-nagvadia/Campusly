import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  DateSheetDto,
  DateSheetPostponeResultDto,
  DateSheetSaveResultDto,
  DateSheetSendPreviewDto,
  DateSheetSendResultDto,
  DateSheetSuggestDto,
  ExamFamilyDto,
  ExamHomeDto,
  ExamJobsResultDto,
  HallTicketCheckDto,
  HallTicketDto,
  HallTicketGenerateResultDto,
  HallTicketsDto,
  PaperSyllabusDto,
} from '@/api/dto/examSheet';
import type { ExportResultDto } from '@/api/dto/syllabusProgress';
import { getDb, setMockLatency, useFreshMockDb } from '.';
import type { ExamPaperRecord, ExamRecord } from './db';
import { teachersOf } from './attendanceService';
import { DB_VERSION } from './seed';
import { anjali, call, classId, code, currentYear, details, fields, isha, kiran, message, ok, rohan, signIn, status, teacherCodeOf, teacherOf, vice, viewOnlyTrustee } from './syllabusTestKit';

/**
 * Flow 15a-2 backend: the date sheet (a7 to a9), hall tickets (a10, a11 and the public check), the parent and student Exams tab (a12, a13), the Home
 * cards (a14) and the jobs. The clock is fixed on Wednesday 21 Oct 2026, 10:00 school time. Demo School Bopal: Half-yearly of Classes 6 to 8 starts on
 * 2 Nov (12 days): Class 7 is Sent (version 2: one paper moved two days ago, hall tickets replaced), Classes 6 and 8 are Planned. Half-yearly of Classes
 * 3 to 5: Class 5 is a Draft with a holiday and a same-day pair. Half-yearly of Classes 9 and 10: Class 9 is Sent with hall tickets. Periodic Test 1 of
 * Classes 7, 9 and 10 (dated by 15b-1 in the past) is Sent history.
 */

const NOW = new Date('2026-10-21T10:00:00+05:30');
const X = '/schools/sch_bop/exams';

beforeEach(() => {
  vi.setSystemTime(NOW);
  useFreshMockDb();
  setMockLatency(0, 0);
});
afterAll(() => vi.useRealTimers());

const db = () => getDb();
const jump = (date: string, time: string): void => {
  vi.setSystemTime(new Date(`${date}T${time}:00+05:30`));
  for (const s of getDb().sessions) if (s.status === 'active') s.idleExpiresAt = Date.now() + 3_600_000;
};

const hy = (key: string): ExamRecord =>
  db().exams.find((e) => e.schoolId === 'sch_bop' && e.yearId === currentYear().id && e.name === 'Half-yearly' && e.classIds.includes(classId(key)))!;
const pt1 = (key: string): ExamRecord =>
  db().exams.find((e) => e.schoolId === 'sch_bop' && e.yearId === currentYear().id && e.name === 'Periodic Test 1' && e.classIds.includes(classId(key)))!;
const papers = (e: ExamRecord, key: string): ExamPaperRecord[] => e.papers.filter((p) => p.classId === classId(key) && p.kind === 'marks');
const fresh = (e: ExamRecord): ExamRecord => db().exams.find((v) => v.id === e.id)!;
const sheetRec = (e: ExamRecord, key: string) => db().examDateSheets.find((s) => s.examId === e.id && s.classId === classId(key));
const nameOf = (p: ExamPaperRecord): string => db().subjects.find((s) => s.id === p.subjectId)!.name;

const getSheet = async (t: string, e: ExamRecord, key?: string) => ok<DateSheetDto>(await call('GET', `${X}/${e.id}/datesheet`, t, undefined, key ? { classId: classId(key) } : undefined));
const rowsOf = (e: ExamRecord, key: string, over: Record<string, Record<string, unknown>> = {}) =>
  papers(e, key).map((p) => ({ paperId: p.id, date: p.date ?? null, start: p.start ?? null, end: p.end ?? null, reporting: p.reporting ?? '', room: p.room ?? '', ...(over[p.id] ?? {}) }));
const put = (t: string, e: ExamRecord, key: string, rows: unknown[], extra: Record<string, unknown> = {}) => call('PUT', `${X}/${e.id}/datesheet/${classId(key)}`, t, { rows, ...extra });
const putOk = async (t: string, e: ExamRecord, key: string, rows: unknown[], extra: Record<string, unknown> = {}) => ok<DateSheetSaveResultDto>(await put(t, e, key, rows, extra));
const suggest = async (t: string, e: ExamRecord, keys: string[], twoPapersADay = false) => ok<DateSheetSuggestDto>(await call('POST', `${X}/${e.id}/datesheet/suggest`, t, { classIds: keys.map(classId), twoPapersADay }));
const preview = async (t: string, e: ExamRecord, key: string) => ok<DateSheetSendPreviewDto>(await call('GET', `${X}/${e.id}/datesheet/${classId(key)}/send-preview`, t));
const send = (t: string, e: ExamRecord, key: string, body: Record<string, unknown> = {}) => call('POST', `${X}/${e.id}/datesheet/${classId(key)}/send`, t, body);
const tickets = async (t: string, e: ExamRecord, key?: string) => ok<HallTicketsDto>(await call('GET', `${X}/${e.id}/tickets`, t, undefined, key ? { classId: classId(key) } : undefined));
const jobs = async (t: string) => ok<ExamJobsResultDto>(await call('POST', `${X}/jobs/run`, t));
const home = (t: string) => call('GET', `${X}/home`, t);

/** Fills the Planned Class 6 of the Half-yearly with the suggested dates and saves them as a Draft. */
async function draftClass6(t: string): Promise<ExamRecord> {
  const e = hy('6');
  const s = await suggest(t, e, ['6']);
  const rows = s.classes[0]!.rows.map((r) => ({ paperId: r.paperId, date: r.date, start: r.start, end: r.end, reporting: '', room: '' }));
  await putOk(t, e, '6', rows);
  return e;
}

/** The family of a Class 7 child: the demo has no parent login in a class with a Sent date sheet, so a test moves the child of the demo parent there. */
function moveNiravChildToClass7(): string {
  const d = db();
  const kid = d.students.find((s) => s.id === 'stu_72f6f29028f7') ?? d.students.find((s) => d.guardians.some((g) => g.mobile === '9825070001' && g.familyId === s.familyId))!;
  const en = d.enrolments.find((v) => v.studentId === kid.id && v.yearId === currentYear().id && v.status === 'active')!;
  const div = d.divisions.find((v) => v.classId === classId('7'))!;
  en.classId = classId('7');
  en.divisionId = div.id;
  en.roll = 99;
  return kid.id;
}
/** The Administrative Officer of the demo is also an exam cell member for Classes 3 to 5; without that row he is the office (print only). */
const makeOffice = (): void => {
  db().examSettings.find((s) => s.schoolId === 'sch_bop')!.members = [];
};
const nirav = () => signIn('9825070001', (w) => w.roleKey === 'parent');
const niravStudent = () => signIn('9825070001', (w) => w.roleKey === 'student');

describe('15a-2 seed and contract', () => {
  it('raises the version and seeds the date sheets', async () => {
    expect(DB_VERSION).toBeGreaterThanOrEqual(40);
    const k = await kiran();
    const e7 = hy('7');
    const d7 = await getSheet(k, e7, '7');
    expect(d7.publication).toMatchObject({ status: 'sent', version: 2, allowTwo: false });
    expect(d7.publication.sentLine).toMatch(/^Sent to parents and students on \d+ \w+ by /);
    expect(d7.rows).toHaveLength(8);
    expect(d7.classes.map((c) => [c.label, c.status])).toEqual([
      ['Class 6', 'none'],
      ['Class 7', 'sent'],
      ['Class 8', 'none'],
    ]);
    expect(d7.rows.filter((r) => r.changedTag?.startsWith('Moved from'))).toHaveLength(1);
    expect(d7.changes).toHaveLength(1);
    expect(d7.changes[0]).toMatchObject({ field: 'date', version: 2, reason: 'Clash with the sports day practice' });
    expect(d7.exam.from).toBe('2026-11-02');
    const d5 = await getSheet(k, hy('5'), '5');
    expect(d5.publication.status).toBe('draft');
    expect(d5.rows.filter((r) => r.check.state === 'fail').length).toBeGreaterThanOrEqual(2);
    expect(d5.banner).toMatch(/^The date sheet is a draft\. Parents cannot see it yet\./);
    expect((await getSheet(k, pt1('7'), '7')).publication.status).toBe('sent');
  });

  it('keeps the 15b-1 papers dated and makes the history rows clean', async () => {
    const k = await kiran();
    const d = await getSheet(k, pt1('7'), '7');
    expect(d.rows.every((r) => r.date !== null && r.start !== null)).toBe(true);
    expect(d.rows.some((r) => r.check.state === 'fail')).toBe(false);
  });

  it('answers an internal assessment with no date sheet', async () => {
    const ia = db().exams.find((e) => e.schoolId === 'sch_bop' && e.type === 'internal_assessment')!;
    const d = await getSheet(await kiran(), ia);
    expect(d.noSheetText).toBe('An internal assessment has no date sheet. Marks entry opens when the school decides.');
    expect(d.rows).toHaveLength(0);
    expect(d.can.edit).toBe(false);
    expect(code(await put(await kiran(), ia, '9', []))).toBe('NO_DATE_SHEET');
  });
});

describe('15a-2 save a Draft and suggest dates', () => {
  it('suggests teaching days in the order of the class, one paper a day', async () => {
    const k = await kiran();
    const e = hy('6');
    const s = await suggest(k, e, ['6']);
    const rows = s.classes[0]!.rows;
    expect(rows).toHaveLength(8);
    expect(s.classes[0]!.unplaced).toHaveLength(0);
    expect(new Set(rows.map((r) => r.date)).size).toBe(8);
    const off = new Set(db().holidays.filter((h) => h.yearId === currentYear().id).map((h) => h.date));
    expect(rows.every((r) => !off.has(r.date) && r.date >= '2026-11-02' && r.date <= '2026-11-22')).toBe(true);
    expect(rows[0]).toMatchObject({ start: '09:00', end: '11:00' });
    expect(fresh(e).papers.some((p) => p.classId === classId('6') && p.date)).toBe(false);
  });

  it('lists the papers that do not fit', async () => {
    const e = hy('6');
    fresh(e).to = '2026-11-04';
    const s = await suggest(await kiran(), e, ['6']);
    expect(s.classes[0]!.rows.length).toBeLessThan(8);
    expect(s.classes[0]!.unplaced.length).toBeGreaterThan(0);
    expect(s.classes[0]!.text).toMatch(/do not fit before 4 Nov\. Extend the exam or choose Two papers a day\.$/);
  });

  it('saves a Draft as typed without telling anyone', async () => {
    const k = await kiran();
    const e = hy('6');
    const before = db().examNotices.length;
    const ps = papers(e, '6');
    const res = await putOk(k, e, '6', rowsOf(e, '6', { [ps[0]!.id]: { date: '2026-11-03', start: '09:00', end: '11:00', room: '6-A' }, [ps[1]!.id]: { date: '2026-11-03', start: '10:00', end: '12:00' } }));
    expect(res).toMatchObject({ version: 0, changes: 0, told: null, ticketsReplaced: 0 });
    expect(res.message).toBe('Draft saved. Parents cannot see it yet.');
    const d = await getSheet(k, e, '6');
    expect(d.publication.status).toBe('draft');
    expect(d.rows[0]).toMatchObject({ date: '2026-11-03', day: 'Tue', start: '09:00', reporting: '08:45', room: '6-A' });
    expect(d.rows[0]!.check).toMatchObject({ state: 'fail', code: 'time_clash' });
    expect(db().examNotices.length).toBe(before);
    expect(db().examChanges).toHaveLength(1);
    expect(db().calendarEntries.some((c) => c.source === 'exam' && c.sourceIds.includes(`${e.id}:${classId('6')}`))).toBe(false);
  });

  it('refuses a bad row', async () => {
    const k = await kiran();
    const e = hy('6');
    const p = papers(e, '6')[0]!;
    const bad = async (over: Record<string, unknown>) => put(k, e, '6', [{ paperId: p.id, date: '2026-11-03', start: '09:00', end: '11:00', reporting: '', room: '', ...over }]);
    expect(fields(await bad({ date: '2026-02-30' }))['rows.0.date']).toBeTruthy();
    expect(fields(await bad({ start: '9am' }))['rows.0.start']).toBeTruthy();
    expect(fields(await bad({ end: '08:00' }))['rows.0.end']).toBe('The end time must be after the start time.');
    expect(fields(await bad({ reporting: '09:30' }))['rows.0.reporting']).toBe('The reporting time must be before the start time.');
    expect(fields(await bad({ room: 'x'.repeat(41) }))['rows.0.room']).toBe('Room can be up to 40 characters.');
    expect(fields(await put(k, e, '6', [{ paperId: 'nope', date: null, start: null, end: null, reporting: '', room: '' }]))['rows.0.paperId']).toBeTruthy();
    expect(status(await put(k, e, '7', rowsOf(e, '6')))).toBe(400);
  });

  it('keeps dates when the exam setup is saved again', async () => {
    const k = await kiran();
    const e = hy('7');
    const body = { rows: e.papers.map((p) => ({ classId: p.classId, stream: p.stream, subjectId: p.subjectId, max: p.max, countsInTerm: p.countsInTerm, components: [] })) };
    const res = await call('PUT', `${X}/${e.id}/papers`, k, body);
    expect(status(res)).toBe(200);
    expect(papers(fresh(e), '7').every((p) => !!p.date && !!p.start)).toBe(true);
    const less = { rows: body.rows.filter((r) => r.classId !== classId('7')) };
    expect(code(await call('PUT', `${X}/${e.id}/papers`, k, less))).toBe('PAPER_ON_SENT_SHEET');
  });
});

describe('15a-2 send the date sheet', () => {
  it('shows the counts and the syllabus warning before it sends', async () => {
    const k = await kiran();
    const e = await draftClass6(k);
    const p = await preview(k, e, '6');
    expect(p).toMatchObject({ label: 'Class 6', examName: 'Half-yearly', noSyllabus: 8, shortNotice: false, blocked: false, canSend: true, reason: null, daysToFirst: 12, noticeDays: 7 });
    expect(p.families).toBeGreaterThan(0);
    expect(p.students).toBeGreaterThan(0);
    expect(p.text).toMatch(/^Half-yearly starts on \d+ Nov\. The date sheet and syllabus are in Exams\.$/);
    expect(p.warnings.map((w) => w.code)).toEqual(['NO_SYLLABUS']);
  });

  it('asks to confirm papers without a syllabus, then sends and puts the Exam on the calendar silently', async () => {
    const k = await kiran();
    const e = await draftClass6(k);
    const notices = db().calendarNotices.length;
    const r1 = await send(k, e, '6');
    expect(code(r1)).toBe('NO_SYLLABUS_CONFIRM');
    expect(details(r1)).toMatchObject({ count: 8 });
    const res = ok<DateSheetSendResultDto>(await send(k, e, '6', { confirmNoSyllabus: true }));
    expect(res.version).toBe(1);
    expect(res.families).toBeGreaterThan(0);
    expect(res.message).toMatch(/^Date sheet sent to \d+ families and to \d+ students in the app\.$/);
    expect(sheetRec(e, '6')).toMatchObject({ status: 'sent', version: 1, sentBy: 'Kiran Desai' });
    const entry = db().calendarEntries.find((c) => c.source === 'exam' && c.sourceIds.includes(`${e.id}:${classId('6')}`))!;
    expect(entry).toMatchObject({ title: 'Half-yearly', showToParents: true, classIds: [classId('6')] });
    expect(db().calendarNotices.length).toBe(notices);
    expect(fresh(e).from).toBe('2026-11-02');
    expect(code(await send(k, e, '6', { confirmNoSyllabus: true }))).toBe('ALREADY_SENT');
    const notice = db().examNotices.at(-1)!;
    expect(notice).toMatchObject({ kind: 'sent', version: 1, urgent: false });
  });

  it('refuses a sheet with a failed check, an undated paper and a closed year', async () => {
    const k = await kiran();
    expect(code(await send(k, hy('5'), '5', { confirmNoSyllabus: true }))).toBe('CHECKS_FAILED');
    expect((await preview(k, hy('5'), '5')).reason).toBe('Fix the dates marked in red first.');
    expect(code(await send(k, hy('8'), '8'))).toBe('NOTHING_TO_SEND');
    const e = hy('8');
    const p0 = papers(e, '8')[0]!;
    await putOk(k, e, '8', [{ paperId: p0.id, date: '2026-11-03', start: '09:00', end: '11:00', reporting: '', room: '' }]);
    expect(code(await send(k, e, '8'))).toBe('NOT_ALL_DATED');
    currentYear().status = 'closed';
    expect(code(await put(k, e, '8', rowsOf(e, '8')))).toBe('YEAR_CLOSED');
  });

  it('asks for a reason with short notice and lets only the Principal send in Block mode', async () => {
    const k = await kiran();
    const e = await draftClass6(k);
    jump('2026-10-29', '10:00');
    const p = await preview(k, e, '6');
    expect(p).toMatchObject({ shortNotice: true, daysToFirst: 4 });
    const r = await send(k, e, '6', { confirmNoSyllabus: true });
    expect(code(r)).toBe('SHORT_NOTICE');
    expect(message(r)).toBe('The first paper is in 4 days; the school asks for 7 days notice.');
    expect(fields(await send(k, e, '6', { confirmNoSyllabus: true, shortNoticeReason: 'No' }))['shortNoticeReason']).toBeTruthy();
    db().examSettings.find((s) => s.schoolId === 'sch_bop')!.values.noticeMode = 'block';
    const a = await anjali();
    const blocked = await send(a, e, '6', { confirmNoSyllabus: true, shortNoticeReason: 'Clash with sports week' });
    expect(code(blocked)).toBe('SHORT_NOTICE');
    expect(details(blocked)).toMatchObject({ mode: 'block' });
    expect((await preview(a, e, '6')).blocked).toBe(true);
    ok<DateSheetSendResultDto>(await send(k, e, '6', { confirmNoSyllabus: true, shortNoticeReason: 'Clash with sports week' }));
    expect(sheetRec(e, '6')!.shortNoticeReason).toBe('Clash with sports week');
  });
});

describe('15a-2 change after Sent', () => {
  it('saves a change, tells the class once, replaces the tickets and writes the change log', async () => {
    const k = await kiran();
    const e = hy('7');
    const ps = papers(e, '7');
    const notices = db().examNotices.length;
    const res = await putOk(k, e, '7', rowsOf(e, '7', { [ps[0]!.id]: { room: '7-C' } }), { reason: 'Hall is booked' });
    expect(res).toMatchObject({ version: 3, changes: 1, ticketsReplaced: 40 });
    expect(res.told!.families).toBeGreaterThan(0);
    expect(res.told!.urgent).toBe(false);
    expect(res.message).toMatch(/families told\.$/);
    expect(db().examNotices.length).toBe(notices + 2);
    const n = db().examNotices.filter((v) => v.kind === 'changed').at(-1)!;
    expect(n.text).toBe(`Class 7 ${nameOf(ps[0]!)} room is now 7-C. Please check Exams.`);
    const d = await getSheet(k, e, '7');
    expect(d.changes[0]).toMatchObject({ field: 'room', new: '7-C', version: 3, reason: 'Hall is booked', ticketVersion: 3 });
    expect(db().hallTickets.filter((t) => t.examId === e.id && t.classId === classId('7') && t.status === 'current')).toHaveLength(40);
    expect(db().hallTickets.filter((t) => t.examId === e.id && t.classId === classId('7') && t.status === 'current').every((t) => t.version === 3)).toBe(true);
    expect((await putOk(k, e, '7', rowsOf(e, '7'))).changes).toBe(0);
  });

  it('writes one message for several edits and follows the last date on the calendar', async () => {
    const k = await kiran();
    const e = hy('7');
    const ps = papers(e, '7');
    const last = ps.find((p) => p.date === '2026-11-21')!;
    const res = await putOk(k, e, '7', rowsOf(e, '7', { [ps[0]!.id]: { start: '10:00', end: '12:00', reporting: '' }, [last.id]: { date: '2026-11-18' } }));
    expect(res.changes).toBe(4);
    expect(db().examNotices.filter((v) => v.kind === 'changed' && v.version === res.version)).toHaveLength(1);
    const entry = db().calendarEntries.find((c) => c.source === 'exam' && c.sourceIds.includes(`${e.id}:${classId('7')}`))!;
    expect(entry.to).toBe('2026-11-18');
  });

  it('does not save a Sent date sheet that fails a check', async () => {
    const k = await kiran();
    const e = hy('7');
    const ps = papers(e, '7');
    const before = sheetRec(e, '7')!.version;
    const res = await put(k, e, '7', rowsOf(e, '7', { [ps[1]!.id]: { date: '2026-11-09' } }));
    expect(code(res)).toBe('CHECKS_FAILED');
    expect(message(res)).toBe('Fix the dates marked in red first.');
    expect((details(res).rows as { text: string }[])[0]!.text).toBe('Holiday: Gujarati New Year (Bestu Varas)');
    expect(sheetRec(e, '7')!.version).toBe(before);
    expect(papers(fresh(e), '7')[1]!.date).not.toBe('2026-11-09');
  });

  it('refuses a change to a paper already held', async () => {
    const k = await kiran();
    const e = pt1('7');
    const p = papers(e, '7')[0]!;
    const res = await put(k, e, '7', rowsOf(e, '7', { [p.id]: { room: '7-Z' } }));
    expect(code(res)).toBe('PAPER_OVER');
  });

  it('holds the WhatsApp and SMS copies in quiet hours but not an urgent change', async () => {
    const k = await kiran();
    const e = hy('7');
    const ps = papers(e, '7');
    jump('2026-10-21', '22:00');
    const quiet = await putOk(k, e, '7', rowsOf(e, '7', { [ps[2]!.id]: { room: '7-D' } }));
    expect(quiet.told!.heldUntil).not.toBeNull();
    expect(new Date(quiet.told!.heldUntil!).toISOString()).toBe('2026-10-22T01:30:00.000Z');
    jump('2026-11-01', '22:00');
    const first = ps.find((p) => p.date === '2026-11-02')!;
    const urgent = await putOk(k, e, '7', rowsOf(e, '7', { [first.id]: { start: '10:00', end: '12:00', reporting: '' } }));
    expect(urgent.told).toMatchObject({ urgent: true, heldUntil: null });
    const sms = db().outbox.filter((m) => m.channel === 'sms' && /Half-yearly|Please check Exams/.test(m.body));
    expect(sms.length).toBeGreaterThan(0);
  });

  it('releases a held message after quiet hours, by a read or by the jobs button', async () => {
    const k = await kiran();
    const e = hy('7');
    const ps = papers(e, '7');
    jump('2026-10-21', '22:00');
    await putOk(k, e, '7', rowsOf(e, '7', { [ps[2]!.id]: { room: '7-D' } }));
    const held = db().examNotices.filter((n) => n.heldUntil !== undefined && !n.released);
    expect(held.length).toBeGreaterThan(0);
    expect((await jobs(k)).released).toBe(0);
    jump('2026-10-22', '07:30');
    const r = await jobs(k);
    expect(r.released).toBeGreaterThan(0);
    expect(db().examNotices.filter((n) => n.heldUntil !== undefined && !n.released)).toHaveLength(0);
    expect((await jobs(k)).message).toBe('Nothing to do now.');
  });
});

describe('15a-2 postpone a whole day', () => {
  it('moves the papers of a date in every class and tells the sent classes', async () => {
    const k = await kiran();
    const e = hy('7');
    const res = ok<DateSheetPostponeResultDto>(await call('POST', `${X}/${e.id}/datesheet/postpone`, k, { fromDate: '2026-11-02', toDate: '2026-11-16', reason: 'Strike' }));
    expect(res).toMatchObject({ papers: 1, classes: 1 });
    expect(res.message).toBe('Moved 1 paper of 2 Nov to 16 Nov.');
    expect(papers(fresh(e), '7').filter((p) => p.date === '2026-11-16')).toHaveLength(1);
    expect(sheetRec(e, '7')!.version).toBe(3);
    expect(db().examChanges.filter((c) => c.version === 3)).toHaveLength(1);
  });

  it('saves nothing when a moved paper fails a check', async () => {
    const k = await kiran();
    const e = hy('7');
    const res = await call('POST', `${X}/${e.id}/datesheet/postpone`, k, { fromDate: '2026-11-02', toDate: '2026-11-12' });
    expect(code(res)).toBe('CHECKS_FAILED');
    expect((details(res).rows as { text: string }[])[0]!.text).toBe('No teaching: Sports Day');
    expect(papers(fresh(e), '7').filter((p) => p.date === '2026-11-02')).toHaveLength(1);
    expect(sheetRec(e, '7')!.version).toBe(2);
    expect(code(await call('POST', `${X}/${e.id}/datesheet/postpone`, k, { fromDate: '2026-12-30', toDate: '2026-12-31' }))).toBe('NOTHING_TO_MOVE');
    expect(fields(await call('POST', `${X}/${e.id}/datesheet/postpone`, k, { fromDate: '2026-11-02', toDate: '2026-11-02' }))['toDate']).toBe('Choose a different date.');
  });
});

describe('15a-2 syllabus of a paper', () => {
  it('reads the picker, saves free text on a Draft and as a change notice on a Sent sheet', async () => {
    const k = await kiran();
    const e6 = hy('6');
    const p6 = papers(e6, '6')[0]!;
    const picker = ok<PaperSyllabusDto>(await call('GET', `${X}/${e6.id}/papers/${p6.id}/syllabus`, k));
    expect(picker).toMatchObject({ paperId: p6.id, classLabel: 'Class 6', textMax: 600 });
    expect(picker.can).toMatchObject({ edit: true, accept: false });
    const saved = ok<{ message: string }>(await call('PUT', `${X}/${e6.id}/papers/${p6.id}/syllabus`, k, { chapterIds: [], text: '  Chapters 1 to 4  ' }));
    expect(saved.message).toBe('Syllabus saved.');
    expect(papers(fresh(e6), '6')[0]!.syllabus!.text).toBe('Chapters 1 to 4');
    expect(db().examChanges).toHaveLength(1);
    const e7 = hy('7');
    const p7 = papers(e7, '7')[0]!;
    const changed = ok<{ message: string }>(await call('PUT', `${X}/${e7.id}/papers/${p7.id}/syllabus`, k, { chapterIds: [], text: 'Units 1 and 2' }));
    expect(changed.message).toMatch(/^Syllabus saved\. \d+ families told\.$/);
    expect(db().examChanges.at(-1)).toMatchObject({ field: 'syllabus', subject: nameOf(p7) });
    expect(fields(await call('PUT', `${X}/${e7.id}/papers/${p7.id}/syllabus`, k, { chapterIds: [], text: 'x'.repeat(601) }))['text']).toBeTruthy();
    expect(fields(await call('PUT', `${X}/${e7.id}/papers/${p7.id}/syllabus`, k, { chapterIds: ['nope'], text: '' }))['chapterIds']).toBe('Choose chapters of the published syllabus.');
  });

  it('lets the subject teacher suggest and the exam cell accept', async () => {
    const e = hy('7');
    const p = papers(e, '7').find((v) => nameOf(v) === 'English')!;
    const code7 = teacherCodeOf('7', 'A', 'ENG');
    expect(code7).toBeTruthy();
    const t = await teacherOf(code7!);
    const res = ok<{ message: string }>(await call('POST', `${X}/${e.id}/papers/${p.id}/suggest-syllabus`, t, { chapterIds: [], text: 'Unit 1 and the poems' }));
    expect(res.message).toBe('Suggestion sent to the exam cell.');
    const k = await kiran();
    const picker = ok<PaperSyllabusDto>(await call('GET', `${X}/${e.id}/papers/${p.id}/syllabus`, k));
    expect(picker.suggestion).toMatchObject({ text: 'Unit 1 and the poems' });
    expect(picker.can.accept).toBe(true);
    const accepted = ok<{ message: string }>(await call('POST', `${X}/${e.id}/papers/${p.id}/accept-syllabus`, k));
    expect(accepted.message).toMatch(/Syllabus saved/);
    expect(papers(fresh(e), '7').find((v) => v.id === p.id)!.syllabus!.text).toBe('Unit 1 and the poems');
    expect(papers(fresh(e), '7').find((v) => v.id === p.id)!.suggested).toBeUndefined();
    expect(code(await call('POST', `${X}/${e.id}/papers/${p.id}/accept-syllabus`, k))).toBe('NO_SUGGESTION');
  });

  it('keeps a teacher who does not teach the paper out', async () => {
    const e = hy('7');
    const p = papers(e, '7')[0]!;
    const divisions = new Set(db().divisions.filter((d) => d.classId === classId('7')).map((d) => d.id));
    const teaching = new Set(db().subjectAllocations.filter((a) => a.subjectId === p.subjectId && divisions.has(a.divisionId)).map((a) => a.staffId));
    const inClass7 = new Set(db().subjectAllocations.filter((a) => divisions.has(a.divisionId)).map((a) => a.staffId));
    const other = db().staff.find((s) => s.status !== 'left' && inClass7.has(s.id) && !teaching.has(s.id) && db().assignments.some((a) => a.personId === s.personId && a.roleKey === 'teacher' && a.schoolId === 'sch_bop'));
    expect(other).toBeTruthy();
    const t = await teacherOf(other!.id);
    const res = await call('POST', `${X}/${e.id}/papers/${p.id}/suggest-syllabus`, t, { chapterIds: [], text: 'Anything' });
    expect(status(res)).toBe(403);
    expect(message(res)).toBe('Only the subject teacher of this paper or the exam cell can suggest a syllabus.');
  });
});

describe('15a-2 hall tickets', () => {
  it('lists the students of a class with their ticket state', async () => {
    const k = await kiran();
    const e = hy('9');
    const t = await tickets(k, e, '9');
    expect(t.classLabel).toBe('Class 9');
    expect(t.counts).toMatchObject({ students: 40, tickets: 40, notMade: 0 });
    // the Final seating plan of the first sitting (15a-3 seed) put a seat on every ticket of Class 9: version 2
    expect(t.rows.every((r) => r.ready && r.version === 2)).toBe(true);
    expect(t.rows.some((r) => r.missing.includes('Photo missing'))).toBe(true);
    expect(t.missingList.length).toBeGreaterThan(0);
    expect(t.can).toMatchObject({ generate: true, print: true, lookup: true, exportList: true });
    const c6 = await tickets(k, hy('7'), '6');
    expect(c6.notSentText).toBe('Hall tickets are made after the date sheet is sent.');
    expect(c6.can.generate).toBe(false);
  });

  it('makes only the missing tickets when generated again and skips a student without a roll number', async () => {
    const k = await kiran();
    const e = hy('9');
    const all = ok<HallTicketGenerateResultDto>(await call('POST', `${X}/${e.id}/tickets/generate`, k, {}));
    expect(all).toMatchObject({ created: 0, existing: 40, notReady: 0 });
    const gone = db().hallTickets.find((t) => t.examId === e.id && t.status === 'current')!;
    db().hallTickets.splice(db().hallTickets.indexOf(gone), 1);
    const en = db().enrolments.find((v) => v.id === gone.enrolmentId)!;
    en.roll = undefined;
    const res = ok<HallTicketGenerateResultDto>(await call('POST', `${X}/${e.id}/tickets/generate`, k, { classIds: [classId('9')] }));
    expect(res).toMatchObject({ created: 0, existing: 39, notReady: 1 });
    expect(res.message).toBe('Made 0 hall tickets, 39 already existed, 1 student has no roll number.');
    expect((await tickets(k, e, '9')).missingList.some((m) => m.missing.includes('Roll number missing'))).toBe(true);
  });

  it('refuses tickets for a class whose date sheet is not sent, and never holds one for fees', async () => {
    const k = await kiran();
    expect(code(await call('POST', `${X}/${hy('7').id}/tickets/generate`, k, { classIds: [classId('6')] }))).toBe('DATE_SHEET_NOT_SENT');
    const d = db();
    const fee = d.students.find((s) => s.schoolId === 'sch_bop')!;
    expect(fee).toBeTruthy();
    const t = await tickets(k, hy('9'), '9');
    expect(t.rows.every((r) => r.ready)).toBe(true);
  });

  it('shows one ticket with the date sheet, the exam and the school', async () => {
    const k = await kiran();
    const t = await tickets(k, hy('9'), '9');
    const row = t.rows[0]!;
    const one = ok<HallTicketDto>(await call('GET', `${X}/tickets/${row.ticketId}`, k));
    expect(one).toMatchObject({ version: 2, versionText: 'Hall ticket version 2', status: 'current', showPhoto: true });
    expect(one.code).toHaveLength(24);
    expect(one.exam).toMatchObject({ name: 'Half-yearly' });
    expect(one.student.name).toBe(row.name);
    expect(one.papers).toHaveLength(7);
    expect(one.papers[0]).toMatchObject({ start: '09:00', reporting: '08:45' });
    // the first sitting has a Final seating plan (15a-3 seed); the other papers keep the room text of the date sheet
    expect(one.papers[0]!.room).toMatch(/^Room .+, seat \d+$/);
    expect(one.papers[3]).toMatchObject({ room: 'Own classroom' });
    expect(one.instructions).toMatch(/^Report by the time printed on this ticket\./);
    ok(await call('POST', `${X}/tickets/${row.ticketId}/log`, k, { kind: 'print' }));
    expect(db().hallTickets.find((v) => v.id === row.ticketId)!.log.at(-1)).toMatchObject({ role: 'staff', kind: 'print' });
  });

  it('finds a student by name or admission number', async () => {
    const k = await kiran();
    const t = await tickets(k, hy('9'), '9');
    const row = t.rows[3]!;
    const found = ok<{ matches: { studentId: string; ready: boolean }[] }>(await call('GET', `${X}/${hy('9').id}/tickets/lookup`, k, undefined, { q: row.admissionNo }));
    expect(found.matches.map((m) => m.studentId)).toContain(row.studentId);
    expect(ok<{ matches: unknown[] }>(await call('GET', `${X}/${hy('9').id}/tickets/lookup`, k, undefined, { q: 'x' })).matches).toHaveLength(0);
  });

  it('checks a code on the public page without a name, and marks a replaced version', async () => {
    const k = await kiran();
    const e = hy('7');
    const t = await tickets(k, e, '7');
    const one = ok<HallTicketDto>(await call('GET', `${X}/tickets/${t.rows[0]!.ticketId}`, k));
    const valid = ok<HallTicketCheckDto>(await call('GET', `/public/hall-ticket/${one.code}`, undefined));
    expect(valid).toEqual({ valid: true, examName: 'Half-yearly', classLabel: 'Class 7', version: 2, text: 'Valid, version 2' });
    expect(JSON.stringify(valid)).not.toContain(one.student.name);
    await putOk(k, e, '7', rowsOf(e, '7', { [papers(e, '7')[0]!.id]: { room: '7-B' } }));
    const old = ok<HallTicketCheckDto>(await call('GET', `/public/hall-ticket/${one.code}`, undefined));
    expect(old).toMatchObject({ valid: false, text: 'Replaced by a newer version' });
    expect(ok<HallTicketCheckDto>(await call('GET', '/public/hall-ticket/abc', undefined))).toMatchObject({ valid: false, text: 'Not a valid hall ticket' });
    const oldTicket = ok<HallTicketDto>(await call('GET', `${X}/tickets/${t.rows[0]!.ticketId}`, k));
    expect(oldTicket.status).toBe('replaced');
    expect(oldTicket.replacedText).toMatch(/^Replaced by version 3\./);
  });

  it('lets the office print but not make tickets, the class teacher see only the division, and keeps the Trustee out', async () => {
    const e = hy('9');
    makeOffice();
    const r = await rohan();
    const office = await tickets(r, e, '9');
    expect(office.can).toMatchObject({ generate: false, print: true });
    expect(office.readOnlyReason).toBe('Only the exam cell makes hall tickets. You can print them.');
    expect(status(await call('POST', `${X}/${e.id}/tickets/generate`, r, {}))).toBe(403);
    const tr = await viewOnlyTrustee();
    expect(status(await call('GET', `${X}/${e.id}/tickets`, tr))).toBe(403);
    const div = db().divisions.filter((d) => d.classId === classId('9'))[0]!;
    const cls = teachersOf(db(), div, '2026-10-21').cls;
    expect(cls).toBeTruthy();
    const t = await teacherOf(cls!.id);
    const own = await tickets(t, e, '9');
    expect(own.counts.students).toBeLessThan(40);
    expect(own.rows.every((v) => v.divisionLabel === `9-${div.name}`)).toBe(true);
    expect(own.can.generate).toBe(false);
  });
});

describe('15a-2 parent and student', () => {
  it('shows the next exam of the child with the papers, the countdown and the ticket', async () => {
    const kid = moveNiravChildToClass7();
    const t = await nirav();
    const res = ok<ExamFamilyDto>(await call('GET', '/parent/exams', t));
    expect(res.state).toBe('ok');
    expect(res.children.map((c) => c.studentId)).toContain(kid);
    const x = res.exam!;
    expect(x).toMatchObject({ name: 'Half-yearly', from: '2026-11-02', daysText: '12 days to go', daysState: 'before' });
    expect(x.papers).toHaveLength(8);
    expect(x.papers[0]).toMatchObject({ day: 'Mon', date: '2026-11-02', start: '09:00', reporting: '08:45' });
    expect(x.papers.filter((p) => p.changedTag?.startsWith('Moved from'))).toHaveLength(1);
    expect(x.versionText).toMatch(/^Date sheet version 2, sent \d+ \w+$/);
    expect(x.ticket).toMatchObject({ ticketId: null, ready: false });
    expect(x.ticket.text).toBe('The hall ticket is not ready yet.');
    expect(res.resultsText).toBe('No results published yet.');
  });

  it('marks the date sheet read once per version and shows the "Covered so far" fallback', async () => {
    moveNiravChildToClass7();
    const t = await nirav();
    const e = hy('7');
    const ps = papers(e, '7');
    delete ps[0]!.syllabus;
    const first = ok<ExamFamilyDto>(await call('GET', '/parent/exams', t));
    expect(['Syllabus', 'Covered so far']).toContain(first.exam!.papers[0]!.syllabusLabel);
    expect(first.exam!.papers.at(-1)!.syllabusLabel).toBe('Syllabus');
    ok(await call('GET', '/parent/exams', t));
    expect(db().examReads.filter((r) => r.examId === e.id && r.version === 2)).toHaveLength(1);
  });

  it('opens the hall ticket of the child only and logs the download', async () => {
    const kid = moveNiravChildToClass7();
    const k = await kiran();
    const e = hy('7');
    const en = db().enrolments.find((v) => v.studentId === kid && v.yearId === currentYear().id)!;
    ok(await call('POST', `${X}/${e.id}/tickets/generate`, k, { classIds: [classId('7')] }));
    expect(en.roll).toBe(99);
    const t = await nirav();
    const res = ok<ExamFamilyDto>(await call('GET', '/parent/exams', t));
    expect(res.exam!.ticket).toMatchObject({ ready: true });
    const id = res.exam!.ticket.ticketId!;
    const one = ok<HallTicketDto>(await call('GET', `/parent/exams/tickets/${id}`, t));
    expect(one.student.roll).toBe(99);
    ok(await call('POST', `/parent/exams/tickets/${id}/log`, t, { kind: 'download' }));
    expect(db().hallTickets.find((v) => v.id === id)!.log.at(-1)).toMatchObject({ role: 'parent', kind: 'download' });
    const other = (await tickets(k, hy('9'), '9')).rows[0]!.ticketId!;
    expect(status(await call('GET', `/parent/exams/tickets/${other}`, t))).toBe(404);
    expect(status(await call('GET', '/parent/exams', t, undefined, { childId: 'stu_nobody' }))).toBe(404);
  });

  it('answers each empty state in a sentence', async () => {
    const t = await nirav();
    const none = ok<ExamFamilyDto>(await call('GET', '/parent/exams', t));
    expect(none).toMatchObject({ state: 'no_exam', emptyText: 'No exam is scheduled for your class yet.', exam: null });
    moveNiravChildToClass7();
    sheetRec(hy('7'), '7')!.status = 'draft';
    const draft = ok<ExamFamilyDto>(await call('GET', '/parent/exams', t));
    // Periodic Test 1 stays the latest Sent exam of the class: it shows as Over
    expect(draft.state).toBe('ok');
    expect(draft.exam).toMatchObject({ name: 'Periodic Test 1', daysState: 'over', daysText: 'Over' });
    sheetRec(pt1('7'), '7')!.status = 'draft';
    expect(ok<ExamFamilyDto>(await call('GET', '/parent/exams', t))).toMatchObject({ state: 'not_shared', emptyText: "The next exam's date sheet has not been shared yet." });
  });

  it('gives a student the same read from the class the school chose', async () => {
    moveNiravChildToClass7();
    const t = await niravStudent();
    const res = ok<ExamFamilyDto>(await call('GET', '/student/exams', t));
    expect(res.state).toBe('ok');
    expect(res.self).not.toBeNull();
    expect(res.exam!.name).toBe('Half-yearly');
    db().examSettings.find((s) => s.schoolId === 'sch_bop')!.values.studentFromClass = '8';
    const below = ok<ExamFamilyDto>(await call('GET', '/student/exams', t));
    expect(below).toMatchObject({ state: 'not_yet', emptyText: 'Your date sheet is shared with your parents.' });
  });

  it('keeps a parent and a student out of the staff pages and the other way round', async () => {
    const e = hy('7');
    const p = await nirav();
    expect(status(await call('GET', `${X}/${e.id}/datesheet`, p))).toBe(403);
    expect(status(await call('GET', `${X}/home`, p))).toBe(403);
    expect(status(await call('GET', '/parent/exams', await kiran()))).toBe(403);
    expect(status(await call('GET', '/student/exams', p))).toBe(403);
    expect(status(await call('GET', '/parent/exams', undefined))).toBe(401);
  });
});

describe('15a-2 jobs and Home', () => {
  it('sends the evening reminder once per class and day', async () => {
    const k = await kiran();
    jump('2026-11-01', '18:30');
    const first = await jobs(k);
    expect(first.reminders).toBe(40);
    const n = db().examNotices.find((v) => v.kind === 'reminder' && v.examId === hy('7').id)!;
    expect(n.text).toMatch(/^Tomorrow: .+, report by 08:45, .+\. Bring the hall ticket\.$/);
    expect(db().examJobs.filter((j) => j.kind === 'reminder')).toHaveLength(1);
    const again = await jobs(k);
    expect(again.reminders).toBe(0);
  });

  it('sends the late-send alert once a day to the Principal and the exam cell', async () => {
    const k = await kiran();
    expect((await jobs(k)).alerts).toBe(0);
    jump('2026-10-30', '10:00');
    const res = await jobs(k);
    expect(res.alerts).toBeGreaterThan(0);
    const alerts = db().outbox.filter((m) => m.channel === 'sms' && /The date sheet is not sent yet\./.test(m.body));
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts.some((m) => /starts in 3 days/.test(m.body))).toBe(true);
    expect((await jobs(k)).alerts).toBe(0);
    expect(res.message).toMatch(/late-send/);
  });

  it('reads the Home card for the exam cell and the teacher and keeps others out', async () => {
    const k = await kiran();
    const h = ok<ExamHomeDto>(await home(k));
    expect(h.kind).toBe('cell');
    expect(h.exam).toMatchObject({ name: 'Half-yearly', first: '2026-11-02', daysText: '12 days to go' });
    expect(h).toMatchObject({ classesSent: 1, classesNone: 2, classesDraft: 0, notSentSoon: 0 });
    expect(h.lines[0]).toBe('Half-yearly starts in 12 days. 2 date sheets are not sent.');
    expect(ok<ExamHomeDto>(await home(await isha())).kind).toBe('teacher');
    expect(ok<ExamHomeDto>(await home(await rohan())).kind).toBe('cell');
    makeOffice();
    expect(status(await home(await rohan()))).toBe(403);
    expect(status(await home(await viewOnlyTrustee()))).toBe(403);
    expect(status(await call('POST', `${X}/jobs/run`, await isha()))).toBe(403);
  });

  it('counts a draft and the classes that need sending soon', async () => {
    const k = await kiran();
    await draftClass6(k);
    jump('2026-10-29', '10:00');
    const h = ok<ExamHomeDto>(await home(k));
    expect(h.classesDraft).toBe(1);
    expect(h.notSentSoon).toBe(2);
  });
});

describe('15a-2 who may change what', () => {
  it('keeps the teacher, the office and the Trustee from changing a date sheet', async () => {
    const e = hy('7');
    const rows = rowsOf(e, '7');
    makeOffice();
    for (const t of [await isha(), await rohan(), await viewOnlyTrustee()]) {
      expect(status(await put(t, e, '7', rows))).toBe(403);
      expect(status(await send(t, e, '6'))).toBe(403);
    }
    const d = await getSheet(await rohan(), e, '7');
    expect(d.can.edit).toBe(false);
    expect(d.readOnlyReason).not.toBeNull();
  });

  it('keeps a coordinator and an exam cell member to the groups of their scope', async () => {
    expect((await getSheet(await anjali(), hy('7'), '7')).can.edit).toBe(true);
    expect((await getSheet(await anjali(), hy('5'), '5')).can.edit).toBe(false);
    expect((await getSheet(await vice(), hy('5'), '5')).can.edit).toBe(true);
    const own = await getSheet(await rohan(), hy('5'), '5');
    expect(own.can.edit).toBe(true);
    const other = await getSheet(await rohan(), hy('7'), '7');
    expect(other.can.edit).toBe(false);
    expect(code(await put(await rohan(), hy('7'), '7', rowsOf(hy('7'), '7')))).toBe('OUT_OF_SCOPE');
  });

  it('freezes a school with a lock but still reads', async () => {
    const k = await kiran();
    db().schools.find((s) => s.id === 'sch_bop')!.status = 'archived';
    expect(status(await call('GET', `${X}/${hy('7').id}/datesheet`, k))).toBe(200);
    expect(code(await put(k, hy('7'), '7', rowsOf(hy('7'), '7')))).toBe('SCHOOL_ARCHIVED');
  });
});

describe('15a-2 exports', () => {
  it('exports the date sheet, the change log and the missing details as CSV', async () => {
    const k = await kiran();
    const e = hy('7');
    const sheet = ok<ExportResultDto>(await call('POST', `${X}/${e.id}/datesheet/export`, k, { kind: 'datesheet' }));
    expect(sheet.csv!.split('\n')[0]).toBe('Class,Subject,Date,Day,Start,End,Reporting,Room,Syllabus,Check');
    expect(sheet.csv!.split('\n')).toHaveLength(25);
    const one = ok<ExportResultDto>(await call('POST', `${X}/${e.id}/datesheet/export`, k, { kind: 'datesheet', classId: classId('7') }));
    expect(one.csv!.split('\n')).toHaveLength(9);
    expect(sheet.fileName).toBe('Half-yearly-date-sheet.csv');
    const changes = ok<ExportResultDto>(await call('POST', `${X}/${e.id}/datesheet/export`, k, { kind: 'changes' }));
    expect(changes.csv!.split('\n')).toHaveLength(2);
    const missing = ok<ExportResultDto>(await call('POST', `${X}/${hy('9').id}/datesheet/export`, k, { kind: 'missing' }));
    expect(missing.csv!.split('\n')[0]).toBe('Class,Student,Admission number,Roll,Missing');
    expect(missing.csv!.split('\n').length).toBeGreaterThan(1);
    expect(db().events.some((v) => v.type === 'exam_datesheet_exported')).toBe(true);
    expect(status(await call('POST', `${X}/${e.id}/datesheet/export`, await isha(), { kind: 'datesheet' }))).toBe(404);
  });
});
