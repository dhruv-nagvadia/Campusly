import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlanDto, SpreadResultDto, SyllabusChangesResultDto } from '@/api/dto/syllabus';
import type {
  CheckRunResultDto,
  CoverageReportDto,
  ExportResultDto,
  MineDto,
  ProgressBoardDto,
  ProgressDetailDto,
  SyllabusAlertListDto,
  SyllabusCheckDto,
  SyllabusHomeDto,
  TickResultDto,
  TrustSyllabusDto,
} from '@/api/dto/syllabusProgress';
import { pinWorkingDay } from '@/test/pinWorkingDay';
import { getDb, setMockLatency, useFreshMockDb } from '.';
import type { HolidayRecord, LeaveApplicationRecord } from './db';
import { resetProgressCounter } from './syllabusService';
import {
  anjali,
  call,
  classId,
  code,
  currentYear,
  details,
  divisionId,
  fields,
  isha,
  kiran,
  message,
  ok,
  owner,
  rid,
  rohan,
  status,
  subjectId,
  sunil,
  SYL,
  sylOf,
  teacherOf,
  viewOnlyTrustee,
} from './syllabusTestKit';

/**
 * Flow 14c-2: ticks, My syllabus, progress by class and subject, the division-subject detail, office corrections, the coverage report and
 * exports, lag alerts and the daily check, Home cards, the Trust overview. The demo seed (syllabusProgressSeed.ts) gives Class 4 Mathematics
 * and English dated from the start of the year: 4-A Mathematics (Sunil Trivedi, BOP-0018) is behind by 4, 4-A English (Ishita Goswami,
 * BOP-0029) is on track with one undone tick, 4-B English (Gaurav Iyer, BOP-0026) is one ahead and 4-B Mathematics has no teacher.
 */

pinWorkingDay();
const PINNED = Date.now();
beforeEach(() => {
  vi.setSystemTime(PINNED);
  useFreshMockDb();
  setMockLatency(0, 0);
});
afterEach(() => resetProgressCounter());

const DAY_MS = 86_400_000;
const todayIso = (): string => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
const addDays = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const REASON = 'Syllabus revised by the board this year';

const PROG = (did: string, sid: string): string => `${SYL}/divisions/${did}/subjects/${sid}`;
const MAT = (): string => subjectId('MAT');
const ENG = (): string => subjectId('ENG');
const a4 = (): string => divisionId('4', 'A');
const b4 = (): string => divisionId('4', 'B');

const detailRes = (t: string, did: string, sid: string, params?: Record<string, string>) => call('GET', `${PROG(did, sid)}/progress`, t, undefined, params);
const detail = async (t: string, did: string, sid: string, params?: Record<string, string>) => ok<ProgressDetailDto>(await detailRes(t, did, sid, params));
const tick = (t: string, did: string, sid: string, body: Record<string, unknown>) => call('POST', `${PROG(did, sid)}/ticks`, t, { clientRequestId: rid(), ...body });
const undo = (t: string, did: string, sid: string, body: Record<string, unknown>) => call('POST', `${PROG(did, sid)}/ticks/undo`, t, { clientRequestId: rid(), ...body });
const correct = (t: string, did: string, sid: string, body: Record<string, unknown>) => call('POST', `${PROG(did, sid)}/ticks/correct`, t, { clientRequestId: rid(), ...body });
const board = async (t: string, params?: Record<string, string>) => ok<ProgressBoardDto>(await call('GET', `${SYL}/progress`, t, undefined, params));

/** Sunil Trivedi (BOP-0018) teaches 4-A Mathematics and is also the Section Head of Primary: his one workspace is the Section Head one. */
const sunilTeacher = sunil;
const ishitaTeacher = () => teacherOf('BOP-0029');
const gauravTeacher = () => teacherOf('BOP-0026');
const diptiTeacher = () => teacherOf('BOP-0017');
const mobileOf = (staffCode: string): string => {
  const db = getDb();
  return db.people.find((p) => p.id === db.staff.find((s) => s.id === staffCode)?.personId)?.mobile ?? '';
};

/** The Flow 13 leave seed can put Sunil Trivedi on approved leave on the day the tests run; the tests that need him at school call this. */
const atSchool = (staffCode: string): void => {
  const db = getDb();
  db.leaveApplications = db.leaveApplications.filter((a) => !(a.staffId === staffCode && a.status === 'Approved' && a.from <= todayIso() && (a.endedOn ?? a.to) >= todayIso()));
};

/** The first chapter of 4-A Mathematics that is not done: "Now teaching". */
const nowChapter = (d: ProgressDetailDto) => d.chapters.find((c) => c.isNow)!;

describe('14c-2 demo seed', () => {
  it('shows every status on the board: behind, on track, ahead, no plan and no teacher', async () => {
    const b = await board(await kiran());
    const row = (label: string, subject: string) => b.rows.find((r) => r.divisionLabel === label && r.subjectName === subject)!;
    expect(row('4-A', 'Mathematics').figures).toMatchObject({ chaptersDone: 2, chaptersActive: 10, lag: 4, status: 'behind', statusLabel: 'Behind by 4' });
    expect(row('4-A', 'English').figures).toMatchObject({ lag: 0, status: 'on_track' });
    expect(row('4-B', 'English').figures).toMatchObject({ lag: -1, status: 'ahead', statusLabel: 'Ahead' });
    expect(row('6-B', 'Mathematics').figures).toMatchObject({ status: 'no_plan', statusLabel: 'No plan' });
    expect(row('7-A', 'Mathematics').figures).toMatchObject({ chaptersDone: 0, status: 'on_track' });
    expect(b.noTeacher.map((n) => [n.divisionLabel, n.subjectName, n.chapters, n.datedChapters])).toEqual([['4-B', 'Mathematics', 10, 0]]);
    // rows are sorted by lag, the largest first
    expect(b.rows[0]).toMatchObject({ divisionLabel: '4-A', subjectName: 'Mathematics' });
    expect(b.rows.every((r, i) => i === 0 || (b.rows[i - 1]!.figures.lag >= r.figures.lag))).toBe(true);
  });

  it('has a past check with its alerts, and one undone tick with its reason', async () => {
    const db = getDb();
    expect(db.syllabusRuns).toHaveLength(1);
    expect(db.syllabusRuns[0]).toMatchObject({ triggeredBy: 'system', triggeredByName: 'System', rowsChecked: 6, behind: 1, alertsSent: 2, summariesSent: 1, remindersSent: 0, notSubmittedSent: 0 });
    expect(db.syllabusRuns[0]!.date < todayIso()).toBe(true);
    // 14c-3 adds the plan reminders and notices of the week most recently due to the same table
    expect(db.syllabusAlerts.map((a) => a.kind).filter((k) => !k.startsWith('plan_')).sort()).toEqual(['daily_summary', 'principal_lag', 'teacher_lag']);
    const undone = db.topicProgress.filter((t) => t.undone);
    expect(undone.length).toBeGreaterThan(0);
    expect(undone.every((t) => t.undoReason && t.undoReason.length >= 10 && t.undoneByKind === 'teacher')).toBe(true);
    const d = await detail(await ishitaTeacher(), a4(), ENG());
    expect(d.activity.filter((e) => e.kind === 'undo')).toHaveLength(1);
    expect(d.activity.find((e) => e.kind === 'undo')?.reason).toMatch(/wrong chapter/);
  });

  it('keeps the progress tables small', () => {
    const db = getDb();
    const size = [db.topicProgress, db.syllabusAlerts, db.syllabusRuns].reduce((n, t) => n + JSON.stringify(t).length, 0);
    expect(size).toBeLessThan(20_000);
  });
});

describe('14c-2 My syllabus (c7)', () => {
  it('gives the teacher a card per own division-subject with the chapter being taught', async () => {
    const m = ok<MineDto>(await call('GET', `${SYL}/mine`, await sunilTeacher()));
    expect(m).toMatchObject({ yearStatus: 'current', backDateDays: 7, readOnlyReason: null, reason: null });
    const card = m.items.find((i) => i.divisionLabel === '4-A' && i.subjectName === 'Mathematics')!;
    expect(card).toMatchObject({ syllabusState: 'published', can: { tick: true }, readOnlyReason: null, teacher: { id: 'BOP-0018', name: 'Sunil Trivedi' } });
    expect(card.figures).toMatchObject({ chaptersDone: 2, chaptersActive: 10, status: 'behind', lag: 4, stage: 'teaching' });
    expect(card.figures?.nowTeaching?.number).toBe(3);
    expect(card.current).toMatchObject({ number: 3, isNow: true, can: { tick: true } });
    expect(card.current?.topics).toHaveLength(2);
    expect(m.items.some((i) => i.syllabusState === 'not_published')).toBe(true);
  });

  it('shows a class teacher the own division with every subject, read only unless the subject is theirs', async () => {
    const m = ok<MineDto>(await call('GET', `${SYL}/mine`, await ishitaTeacher()));
    expect(m.myClass).toMatchObject({ divisionLabel: '4-A', classLabel: 'Class 4' });
    const maths = m.myClass!.items.find((i) => i.subjectName === 'Mathematics')!;
    expect(maths).toMatchObject({ can: { tick: false }, readOnlyReason: 'Only the teacher of 4-A Mathematics ticks progress.' });
    const english = m.myClass!.items.find((i) => i.subjectName === 'English')!;
    expect(english).toMatchObject({ can: { tick: true }, readOnlyReason: null });
    expect(m.items.some((i) => i.subjectName === 'English' && i.divisionLabel === '4-A')).toBe(true);
  });

  it('has no My syllabus page for the office, a leader who teaches nothing or a Trustee, and gives a leader who teaches the cards', async () => {
    expect(code(await call('GET', `${SYL}/mine`, await rohan()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${SYL}/mine`, await owner()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${SYL}/mine`, await kiran()))).toBe('NOT_ALLOWED');
    // the Coordinator teaches too: she has cards for her own division-subjects
    const m = ok<MineDto>(await call('GET', `${SYL}/mine`, await anjali()));
    expect(m.items.length).toBeGreaterThan(0);
    expect(m.items.every((i) => i.teacher?.id === 'BOP-0021')).toBe(true);
  });
});

describe('14c-2 the division-subject detail (c9)', () => {
  it('lists the chapters with dates, who ticked, outcomes and the activity of the division-subject', async () => {
    const d = await detail(await sunilTeacher(), a4(), MAT());
    expect(d).toMatchObject({ divisionLabel: '4-A', classLabel: 'Class 4', subjectName: 'Mathematics', syllabusState: 'published', yearStatus: 'current', can: { tick: true, correct: true, export: true }, readOnlyReason: null });
    expect(d.teacher).toEqual({ id: 'BOP-0018', name: 'Sunil Trivedi' });
    expect(d.figures).toMatchObject({ lag: 4, status: 'behind' });
    expect(d.chapters).toHaveLength(10);
    expect(d.chapters.slice(0, 2).map((c) => [c.status, c.completedBy, c.completedByKind])).toEqual([['done', 'Sunil Trivedi', 'teacher'], ['done', 'Sunil Trivedi', 'teacher']]);
    expect(d.chapters[0]!.completedOn).toBeTruthy();
    expect(d.chapters[2]).toMatchObject({ status: 'planned', isNow: true, number: 3 });
    expect(d.chapters[2]!.plannedStart).toBeTruthy();
    expect(d.chapters[0]!.outcomes.length).toBeGreaterThan(0);
    expect(d.chapters.filter((c) => c.isNow)).toHaveLength(1);
    // a done chapter cannot be ticked again, the topics of a ticked chapter are all ticked
    expect(d.chapters[0]).toMatchObject({ can: { tick: false, undo: true, correct: true } });
    expect(d.chapters[0]!.topics.every((t) => t.ticked && t.undoNeedsReason)).toBe(true);
    expect(d.chapters[0]!.undoNeedsReason).toBe(true);
    expect(d.activity.length).toBeGreaterThan(0);
    expect(d.limits).toEqual({ backDateDays: 7, reasonMin: 10, reasonMax: 200 });
  });

  it('is for the teacher, the class teacher (read only), the office in scope and the Trustee (read only)', async () => {
    expect(code(await detailRes(await isha(), a4(), MAT()))).toBe('NOT_ALLOTTED');
    expect(code(await detailRes(await rohan(), a4(), MAT()))).toBe('NOT_ALLOWED');
    const ct = await detail(await ishitaTeacher(), a4(), MAT());
    expect(ct).toMatchObject({ can: { tick: false, correct: false }, readOnlyReason: 'Only the teacher of 4-A Mathematics ticks progress.' });
    const trustee = await detail(await owner(), a4(), MAT());
    expect(trustee).toMatchObject({ can: { tick: false, correct: false }, readOnlyReason: 'Trustees can read the syllabus but not change it.' });
    const outside = await detail(await anjali(), a4(), MAT());
    expect(outside).toMatchObject({ can: { tick: false, correct: false }, readOnlyReason: 'This class is outside your section.' });
    // Sunil is the teacher and the Section Head: he may tick and correct
    const head = await detail(await sunil(), a4(), MAT());
    expect(head).toMatchObject({ can: { tick: true, correct: true }, readOnlyReason: null });
    expect(await detail(await kiran(), a4(), MAT())).toMatchObject({ can: { tick: false, correct: true }, readOnlyReason: null });
    expect(await detail(await gauravTeacher(), b4(), ENG())).toMatchObject({ can: { tick: true, correct: false } });
  });

  it('answers a division-subject with no teacher without figures, and a Draft or missing syllabus as the contract says', async () => {
    const t = await kiran();
    const none = await detail(t, b4(), MAT());
    expect(none).toMatchObject({ teacher: null, figures: null, syllabusState: 'published' });
    expect(none.chapters).toHaveLength(10);
    const draft = await detail(t, divisionId('9', 'A'), subjectId('SCI'));
    expect(draft).toMatchObject({ syllabusState: 'not_published', syllabusId: null, chapters: [], figures: null, readOnlyReason: 'The syllabus is not published yet.' });
    expect(code(await detailRes(t, divisionId('5', 'A'), MAT()))).toBe('NO_SYLLABUS');
    expect(code(await detailRes(t, a4(), 'sub_nothing'))).toBe('NOT_A_CLASS_SUBJECT');
    expect(code(await detailRes(t, 'div_nothing', MAT()))).toBe('NOT_FOUND');
  });

  it('recomputes chapters done and planned by the date of the page and refuses a future date or one before the year', async () => {
    const t = await kiran();
    const y = currentYear();
    const early = await detail(t, a4(), MAT(), { asOf: y.start });
    expect(early.figures).toMatchObject({ asOf: y.start, chaptersDone: 0, plannedByToday: 0, status: 'on_track' });
    expect(early.chapters.every((c) => c.status !== 'done')).toBe(true);
    expect(early.can.correct).toBe(false);
    const future = await detailRes(t, a4(), MAT(), { asOf: addDays(todayIso(), 1) });
    expect([status(future), code(future), Object.keys(fields(future))]).toEqual([400, 'FUTURE_DATE', ['asOf']]);
    const before = await detailRes(t, a4(), MAT(), { asOf: addDays(y.start, -1) });
    expect([code(before), Object.keys(fields(before))]).toEqual(['BEFORE_YEAR_START', ['asOf']]);
    expect(code(await detailRes(t, a4(), MAT(), { asOf: 'tomorrow' }))).toBe('VALIDATION_ERROR');
  });
});

describe('14c-2 ticks (R17 to R19, R36)', () => {
  it('ticks the topics one by one: the chapter is done only with the last topic and the lag falls then', async () => {
    const t = await sunilTeacher();
    const ch = nowChapter(await detail(t, a4(), MAT()));
    const first = ok<TickResultDto>(await tick(t, a4(), MAT(), { chapterId: ch.chapterId, topicId: ch.topics[0]!.topicId }));
    expect(first).toMatchObject({ message: 'Topic ticked.', chapterCompleted: false, duplicate: false });
    expect(first.detail.figures).toMatchObject({ chaptersDone: 2, lag: 4 });
    expect(first.detail.chapters[2]).toMatchObject({ status: 'in_progress', completedOn: null });
    expect(first.detail.chapters[2]!.topics.map((x) => x.ticked)).toEqual([true, false]);
    const last = ok<TickResultDto>(await tick(t, a4(), MAT(), { chapterId: ch.chapterId, topicId: ch.topics[1]!.topicId }));
    expect(last).toMatchObject({ message: 'Chapter 3 marked done.', chapterCompleted: true });
    expect(last.detail.figures).toMatchObject({ chaptersDone: 3, lag: 3, status: 'behind' });
    expect(last.detail.chapters[2]).toMatchObject({ status: 'done', completedOn: todayIso(), completedBy: 'Sunil Trivedi' });
    expect(last.detail.chapters[3]!.isNow).toBe(true);
  });

  it('marks a chapter done with one press, ticking only the topics that are not ticked, in one group', async () => {
    const t = await sunilTeacher();
    const ch = nowChapter(await detail(t, a4(), MAT()));
    await tick(t, a4(), MAT(), { chapterId: ch.chapterId, topicId: ch.topics[0]!.topicId });
    const before = getDb().topicProgress.length;
    const r = ok<TickResultDto>(await tick(t, a4(), MAT(), { chapterId: ch.chapterId }));
    expect(r).toMatchObject({ message: 'Chapter 3 marked done.', chapterCompleted: true });
    const added = getDb().topicProgress.slice(before);
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ topicId: ch.topics[1]!.topicId, viaChapter: true, byKind: 'teacher', undone: false });
    expect(code(await tick(t, a4(), MAT(), { chapterId: ch.chapterId }))).toBe('ALREADY_DONE');
    expect(code(await tick(t, a4(), MAT(), { chapterId: ch.chapterId, topicId: ch.topics[0]!.topicId }))).toBe('ALREADY_DONE');
    // the activity list merges the rows of one press into one line
    const d = await detail(t, a4(), MAT());
    expect(d.chapters[2]!.activity.filter((e) => e.kind === 'tick')).toHaveLength(2);
    expect(d.chapters[2]!.activity.find((e) => e.topicId === null)?.topicName).toBeNull();
  });

  it('may tick out of order and a topic before the last changes no figure (R18)', async () => {
    const t = await sunilTeacher();
    const d = await detail(t, a4(), MAT());
    const later = d.chapters[5]!;
    const r = ok<TickResultDto>(await tick(t, a4(), MAT(), { chapterId: later.chapterId, topicId: later.topics[0]!.topicId }));
    expect(r.detail.figures).toMatchObject({ chaptersDone: 2, lag: 4 });
    expect(r.detail.chapters[5]!.status).toBe('in_progress');
    expect(r.detail.chapters[2]!.isNow).toBe(true);
    const whole = ok<TickResultDto>(await tick(t, a4(), MAT(), { chapterId: later.chapterId }));
    expect(whole.detail.figures).toMatchObject({ chaptersDone: 3, lag: 3 });
  });

  it('saves a request that is sent twice once and answers it as a duplicate (R36)', async () => {
    const t = await sunilTeacher();
    const ch = nowChapter(await detail(t, a4(), MAT()));
    const body = { chapterId: ch.chapterId, topicId: ch.topics[0]!.topicId, clientRequestId: 'tick-once-1', clientTickedAt: PINNED - 60_000 };
    const first = ok<TickResultDto>(await tick(t, a4(), MAT(), body));
    const count = getDb().topicProgress.length;
    const second = ok<TickResultDto>(await tick(t, a4(), MAT(), body));
    expect(second).toMatchObject({ duplicate: true, chapterCompleted: false });
    expect(getDb().topicProgress).toHaveLength(count);
    expect(first.duplicate).toBe(false);
    expect(getDb().topicProgress.find((r) => r.clientRequestId === 'tick-once-1')?.clientTickedAt).toBe(PINNED - 60_000);
    expect(code(await tick(t, a4(), MAT(), { chapterId: ch.chapterId, clientRequestId: '' }))).toBe('VALIDATION_ERROR');
  });

  it('dates a tick back by the setting, never into the future or before the year, and the teacher only', async () => {
    const t = await sunilTeacher();
    const ch = nowChapter(await detail(t, a4(), MAT()));
    const at = (completedOn: string) => tick(t, a4(), MAT(), { chapterId: ch.chapterId, topicId: ch.topics[0]!.topicId, completedOn });
    const future = await at(addDays(todayIso(), 1));
    expect([status(future), code(future), Object.keys(fields(future))]).toEqual([400, 'FUTURE_DATE', ['completedOn']]);
    const old = await at(addDays(todayIso(), -8));
    expect([code(old), fields(old).completedOn]).toEqual(['DATE_TOO_OLD', 'A tick can be dated back up to 7 days. Ask the office for an older date.']);
    expect(code(await at(addDays(currentYear().start, -1)))).toBe('BEFORE_YEAR_START');
    expect(code(await at('not a date'))).toBe('VALIDATION_ERROR');
    const week = ok<TickResultDto>(await at(addDays(todayIso(), -7)));
    expect(week.detail.chapters[2]!.topics[0]).toMatchObject({ ticked: true, completedOn: addDays(todayIso(), -7) });
    const other = ok<TickResultDto>(await tick(t, a4(), MAT(), { chapterId: ch.chapterId, topicId: ch.topics[1]!.topicId, completedOn: todayIso() }));
    // the chapter date is the latest tick date
    expect(other.detail.chapters[2]!.completedOn).toBe(todayIso());
  });

  it('refuses people who are not allotted, the office, the Trustee and unknown chapters or topics', async () => {
    const t = await sunilTeacher();
    const ch = nowChapter(await detail(t, a4(), MAT()));
    const body = { chapterId: ch.chapterId };
    expect(code(await tick(await isha(), a4(), MAT(), body))).toBe('NOT_ALLOTTED');
    expect(code(await tick(await ishitaTeacher(), a4(), MAT(), body))).toBe('NOT_ALLOTTED');
    const office = await tick(await kiran(), a4(), MAT(), body);
    expect([status(office), code(office)]).toEqual([403, 'NOT_ALLOTTED']);
    expect(message(office)).toContain('office corrects a tick with a reason');
    expect(code(await tick(await owner(), a4(), MAT(), body))).toBe('READ_ONLY');
    expect(code(await tick(await rohan(), a4(), MAT(), body))).toBe('NOT_ALLOWED');
    expect(code(await tick(t, a4(), MAT(), { chapterId: 'chapter_nothing' }))).toBe('CHAPTER_NOT_FOUND');
    expect(code(await tick(t, a4(), MAT(), { chapterId: ch.chapterId, topicId: 'topic_nothing' }))).toBe('TOPIC_NOT_FOUND');
    expect(getDb().topicProgress.filter((r) => r.chapterId === ch.chapterId)).toHaveLength(0);
  });

  it('records a tick taught by a substitute and writes an audit event for each action', async () => {
    const t = await sunilTeacher();
    const ch = nowChapter(await detail(t, a4(), MAT()));
    const events = getDb().events.length;
    const r = ok<TickResultDto>(await tick(t, a4(), MAT(), { chapterId: ch.chapterId, topicId: ch.topics[0]!.topicId, bySubstitute: true }));
    expect(r.detail.chapters[2]!.topics[0]).toMatchObject({ ticked: true, bySubstitute: true, substituteName: null });
    expect(r.detail.chapters[2]!.bySubstitute).toBe(true);
    expect(getDb().events.length).toBe(events + 1);
    expect(getDb().events[getDb().events.length - 1]!.type).toBe('syllabus_tick');
  });

  it('keeps a tick for a year that has not started or has closed out, and for a school that is suspended', async () => {
    const t = await sunilTeacher();
    const ch = nowChapter(await detail(t, a4(), MAT()));
    const body = { chapterId: ch.chapterId };
    currentYear().status = 'upcoming';
    const upcoming = await tick(t, a4(), MAT(), body);
    expect([status(upcoming), code(upcoming), message(upcoming)]).toEqual([409, 'YEAR_NOT_CURRENT', 'Ticks start when the year starts.']);
    currentYear().status = 'closed';
    expect([status(await tick(t, a4(), MAT(), body)), code(await tick(t, a4(), MAT(), body))]).toEqual([409, 'YEAR_CLOSED']);
    const closed = await detail(t, a4(), MAT());
    expect(closed).toMatchObject({ can: { tick: false }, readOnlyReason: 'This year is closed.' });
    currentYear().status = 'current';
    getDb().schools.find((s) => s.id === 'sch_bop')!.status = 'suspended';
    expect(status(await tick(t, a4(), MAT(), body))).toBe(403);
  });
});

describe('14c-2 undo (R19)', () => {
  it('undoes a tick made today without a reason and the chapter goes back to planned', async () => {
    const t = await sunilTeacher();
    const ch = nowChapter(await detail(t, a4(), MAT()));
    await tick(t, a4(), MAT(), { chapterId: ch.chapterId });
    const d = await detail(t, a4(), MAT());
    expect(d.chapters[2]).toMatchObject({ status: 'done', undoNeedsReason: false, can: { undo: true } });
    const r = ok<TickResultDto>(await undo(t, a4(), MAT(), { chapterId: ch.chapterId }));
    expect(r.message).toBe('Tick undone.');
    expect(r.detail.chapters[2]).toMatchObject({ status: 'planned', completedOn: null, can: { tick: true, undo: false } });
    expect(r.detail.figures?.chaptersDone).toBe(2);
    expect(r.detail.activity.slice(0, 2).map((e) => e.kind)).toEqual(['undo', 'tick']);
    expect(code(await undo(t, a4(), MAT(), { chapterId: ch.chapterId }))).toBe('NOT_DONE');
    // the rows are kept with a flag, never deleted
    expect(getDb().topicProgress.filter((x) => x.chapterId === ch.chapterId && x.undone)).toHaveLength(2);
  });

  it('undoes one topic and leaves the others', async () => {
    const t = await sunilTeacher();
    const ch = nowChapter(await detail(t, a4(), MAT()));
    await tick(t, a4(), MAT(), { chapterId: ch.chapterId });
    const r = ok<TickResultDto>(await undo(t, a4(), MAT(), { chapterId: ch.chapterId, topicId: ch.topics[1]!.topicId }));
    expect(r.detail.chapters[2]).toMatchObject({ status: 'in_progress' });
    expect(r.detail.chapters[2]!.topics.map((x) => x.ticked)).toEqual([true, false]);
    expect(code(await undo(t, a4(), MAT(), { chapterId: ch.chapterId, topicId: ch.topics[1]!.topicId }))).toBe('NOT_DONE');
  });

  it('needs a reason of 10 to 200 characters for a tick recorded on an earlier day and tells the Section Head of the class', async () => {
    const t = await sunilTeacher();
    const d = await detail(t, a4(), MAT());
    const first = d.chapters[0]!;
    expect(first.undoNeedsReason).toBe(true);
    const missing = await undo(t, a4(), MAT(), { chapterId: first.chapterId });
    expect([status(missing), code(missing), Object.keys(fields(missing))]).toEqual([400, 'REASON_REQUIRED', ['reason']]);
    const short = await undo(t, a4(), MAT(), { chapterId: first.chapterId, reason: 'oops' });
    expect([code(short), Object.keys(fields(short))]).toEqual(['VALIDATION_ERROR', ['reason']]);
    expect(code(await undo(t, a4(), MAT(), { chapterId: first.chapterId, reason: 'x'.repeat(201) }))).toBe('VALIDATION_ERROR');
    expect(d.figures?.chaptersDone).toBe(2);
    const sms = getDb().outbox.length;
    const r = ok<TickResultDto>(await undo(t, a4(), MAT(), { chapterId: first.chapterId, reason: 'Entered against the wrong division' }));
    expect(r.detail.figures).toMatchObject({ chaptersDone: 1, lag: 5 });
    const e = r.detail.activity.find((x) => x.kind === 'undo')!;
    expect(e).toMatchObject({ reason: 'Entered against the wrong division', by: 'Sunil Trivedi', byKind: 'teacher', chapterId: first.chapterId });
    expect(getDb().outbox.length).toBeGreaterThanOrEqual(Math.min(sms, 29));
    const told = getDb().outbox.find((m) => m.to === mobileOf('BOP-0018') && /undid/.test(m.body));
    expect(told?.body).toBe(`Sunil Trivedi undid ${first.name} of 4-A Mathematics: Entered against the wrong division.`);
  });

  it('lets a teacher allotted today undo a tick of a former teacher, and nobody else', async () => {
    const db = getDb();
    const alloc = db.subjectAllocations.find((r) => r.divisionId === a4() && r.subjectId === MAT() && r.staffId === 'BOP-0018')!;
    alloc.staffId = 'BOP-0017';
    const t = await diptiTeacher();
    const d = await detail(t, a4(), MAT());
    expect(d.can.tick).toBe(true);
    const r = ok<TickResultDto>(await undo(t, a4(), MAT(), { chapterId: d.chapters[1]!.chapterId, reason: 'Former teacher ticked it early' }));
    expect(r.detail.figures?.chaptersDone).toBe(1);
    expect(code(await undo(await sunilTeacher(), a4(), MAT(), { chapterId: d.chapters[0]!.chapterId, reason: 'No longer allotted here' }))).toBe('NOT_ALLOTTED');
  });
});

describe('14c-2 office corrections (R36)', () => {
  it('lets the office add a tick of any date with a reason, marked by the office, without a message', async () => {
    const t = await sunil();
    const ch = nowChapter(await detail(t, a4(), MAT()));
    const sms = getDb().outbox.length;
    const day = addDays(currentYear().start, 40);
    const r = ok<TickResultDto>(await correct(t, a4(), MAT(), { chapterId: ch.chapterId, action: 'add', completedOn: day, reason: 'Teacher forgot to tick, register shows it' }));
    expect(r).toMatchObject({ message: 'Tick saved by the office.', chapterCompleted: true });
    expect(r.detail.chapters[2]).toMatchObject({ status: 'done', completedOn: day, completedBy: 'Sunil Trivedi', completedByKind: 'office' });
    expect(r.detail.activity.find((e) => e.kind === 'office_add')).toMatchObject({ reason: 'Teacher forgot to tick, register shows it', byKind: 'office', completedOn: day });
    expect(getDb().outbox).toHaveLength(sms);
    expect(getDb().topicProgress.filter((x) => x.chapterId === ch.chapterId).every((x) => x.byKind === 'office' && x.reason)).toBe(true);
    expect(code(await correct(t, a4(), MAT(), { chapterId: ch.chapterId, action: 'add', reason: 'Second try for the same thing' }))).toBe('ALREADY_DONE');
  });

  it('always needs a reason and a valid date', async () => {
    const t = await kiran();
    const ch = nowChapter(await detail(t, a4(), MAT()));
    const base = { chapterId: ch.chapterId, action: 'add' };
    const none = await correct(t, a4(), MAT(), base);
    expect([code(none), Object.keys(fields(none))]).toEqual(['REASON_REQUIRED', ['reason']]);
    expect(code(await correct(t, a4(), MAT(), { ...base, reason: 'short' }))).toBe('VALIDATION_ERROR');
    const future = await correct(t, a4(), MAT(), { ...base, reason: 'Future date by mistake', completedOn: addDays(todayIso(), 1) });
    expect([code(future), Object.keys(fields(future))]).toEqual(['FUTURE_DATE', ['completedOn']]);
    expect(code(await correct(t, a4(), MAT(), { ...base, reason: 'Before the year began', completedOn: addDays(currentYear().start, -1) }))).toBe('BEFORE_YEAR_START');
    expect(code(await correct(t, a4(), MAT(), { chapterId: ch.chapterId, action: 'delete', reason: 'Not a real action' }))).toBe('VALIDATION_ERROR');
  });

  it('undoes a teacher tick with a reason, whatever the day it was made', async () => {
    const t = await kiran();
    const d = await detail(t, a4(), MAT());
    const first = d.chapters[0]!;
    expect(code(await correct(t, a4(), MAT(), { chapterId: first.chapterId, action: 'undo' }))).toBe('REASON_REQUIRED');
    const r = ok<TickResultDto>(await correct(t, a4(), MAT(), { chapterId: first.chapterId, action: 'undo', reason: 'Not taught, found in the class diary' }));
    expect(r.detail.figures?.chaptersDone).toBe(1);
    expect(r.detail.activity.find((e) => e.kind === 'office_undo')).toMatchObject({ reason: 'Not taught, found in the class diary', byKind: 'office', by: 'Kiran Desai' });
    expect(code(await correct(t, a4(), MAT(), { chapterId: first.chapterId, action: 'undo', reason: 'Nothing is left to undo' }))).toBe('NOT_DONE');
  });

  it('is for the Coordinator in scope, the Vice Principal and the Principal only', async () => {
    const ch = nowChapter(await detail(await kiran(), a4(), MAT()));
    const body = { chapterId: ch.chapterId, action: 'add', reason: 'Register shows the chapter was taught' };
    const outside = await correct(await anjali(), a4(), MAT(), body);
    expect([status(outside), code(outside)]).toEqual([403, 'OUT_OF_SCOPE']);
    expect(code(await correct(await ishitaTeacher(), a4(), MAT(), body))).toBe('NOT_ALLOWED');
    expect(code(await correct(await owner(), a4(), MAT(), body))).toBe('READ_ONLY');
    expect(code(await correct(await rohan(), a4(), MAT(), body))).toBe('NOT_ALLOWED');
    ok(await correct(await kiran(), a4(), MAT(), body));
  });
});

describe('14c-2 answers of 14c-1 that carry progress now', () => {
  it('fills the progress of the planner, the status and completed date of the plan, and the drop count from real ticks', async () => {
    const t = await kiran();
    const planner = ok<{ classes: { classId: string; subjects: { subjectId: string; progress: { chaptersDone: number; chaptersActive: number; percent: number } | null }[] }[] }>(await call('GET', `${SYL}/planner`, t));
    const m4 = planner.classes.find((c) => c.classId === classId('4'))!.subjects.find((s) => s.subjectId === MAT())!;
    // only the divisions that have a teacher are summed: 4-B has none
    expect(m4.progress).toEqual({ chaptersDone: 2, chaptersActive: 10, percent: 20 });
    const draft = planner.classes.find((c) => c.classId === classId('9'))!.subjects.find((s) => s.subjectId === subjectId('SCI'))!;
    expect(draft.progress).toBeNull();
    const plan = ok<PlanDto>(await call('GET', `${PROG(a4(), MAT())}/plan`, t));
    expect(plan.chapters.slice(0, 3).map((c) => c.status)).toEqual(['done', 'done', 'planned']);
    expect(plan.chapters[0]!.completedOn).toBeTruthy();
    expect(plan.chapters[2]!.completedOn).toBeNull();
    const mine = ok<{ items: { divisionId: string; subjectId: string; progress: unknown }[] }>(await call('GET', `${SYL}/my-plans`, await sunilTeacher()));
    expect(mine.items.find((i) => i.divisionId === a4() && i.subjectId === MAT())?.progress).toEqual({ chaptersDone: 2, chaptersActive: 10, percent: 20 });
    // dropping a chapter with a tick asks to confirm and names the one division
    const s = sylOf('4', 'MAT')!;
    const ch = s.units[0]!.chapters[0]!;
    const drop = [{ op: 'drop_chapter', chapterId: ch.id }];
    const ask = await call('POST', `${SYL}/syllabi/${s.id}/changes`, t, { reason: REASON, ops: drop, clientRequestId: rid() });
    expect([status(ask), code(ask)]).toEqual([409, 'CONFIRM_REQUIRED']);
    expect(details(ask).chapters).toEqual([{ chapterId: ch.id, chapterName: ch.name, divisions: 1 }]);
    const done = ok<SyllabusChangesResultDto>(await call('POST', `${SYL}/syllabi/${s.id}/changes`, t, { reason: REASON, ops: drop, confirm: true, clientRequestId: rid() }));
    expect(done.touched).toEqual([{ chapterId: ch.id, chapterName: ch.name, divisions: 1 }]);
    // the chapter is kept as Dropped: the figures leave it out and a tick for it is refused
    const d = await detail(await sunilTeacher(), a4(), MAT());
    expect(d.figures).toMatchObject({ chaptersDone: 1, chaptersActive: 9 });
    expect(d.chapters.find((c) => c.chapterId === ch.id)).toBeUndefined();
    const late = await tick(await sunilTeacher(), a4(), MAT(), { chapterId: ch.id });
    expect([status(late), code(late), message(late)]).toEqual([409, 'CHAPTER_DROPPED', 'This chapter was removed from the syllabus. Your tick was not saved.']);
    expect(d.changes.some((c) => c.kind === 'dropped_chapter' && c.divisionsWithProgress === 1)).toBe(true);
  });

  it('leaves done chapters out of Spread evenly and starts after the last completed chapter', async () => {
    const t = await kiran();
    const st = await sunilTeacher();
    const ch = nowChapter(await detail(st, a4(), MAT()));
    ok(await tick(st, a4(), MAT(), { chapterId: ch.chapterId }));
    const preview = ok<SpreadResultDto>(await call('POST', `${PROG(a4(), MAT())}/plan/spread`, t, { apply: false, clientRequestId: rid() }));
    const part = preview.divisions[0]!;
    expect(preview.start).toBe(addDays(todayIso(), 1));
    expect(part.leftOut).toBe(3);
    expect(part.chapters).toHaveLength(7);
    expect(part.chapters.map((c) => c.chapterId)).not.toContain(ch.chapterId);
    // a start that is given is kept
    const asked = ok<SpreadResultDto>(await call('POST', `${PROG(a4(), MAT())}/plan/spread`, t, { apply: false, start: todayIso(), clientRequestId: rid() }));
    expect(asked.start).toBe(todayIso());
  });
});

describe('14c-2 progress by class and subject (c8)', () => {
  it('gives the Principal tiles, class chips, filters and the last check', async () => {
    const b = await board(await kiran());
    expect(b).toMatchObject({ yearStatus: 'current', today: todayIso(), asOf: todayIso(), scopeLine: null, readOnlyReason: null, can: { export: true, runCheck: true } });
    expect(b.tiles).toMatchObject({ covered: { done: 11, active: 56, percent: 19 }, planned: { planned: 14, active: 56, percent: 25 }, behind: 1, plansMissing: 1, noTeacher: 1 });
    // 14c-3 fills the lesson plan tile (numbers are in lessonPlan.test.ts)
    expect(b.tiles.lessonPlans).toMatchObject({ week: expect.any(String), required: expect.any(Number), submitted: expect.any(Number), toReview: expect.any(Number) });
    expect(b.classChips.map((c) => [c.classLabel, c.behind, c.rows, c.label])).toEqual([['Class 4', 1, 3, '1 behind'], ['Class 6', 0, 2, 'on track'], ['Class 7', 0, 2, 'on track']]);
    expect(b.filters.groups.map((g) => g.id)).toEqual(['primary', 'middle_secondary']);
    expect(b.filters.classes.map((c) => c.label)).toEqual(['Class 4', 'Class 6', 'Class 7']);
    expect(b.filters.subjects.map((s) => s.label)).toEqual(['English', 'Mathematics']);
    expect(b.filters.teachers.some((x) => x.id === 'BOP-0018')).toBe(true);
    expect(b.lastCheck).toMatchObject({ behind: 1, alertsSent: 2, summariesSent: 1 });
    expect(b.rows.every((r) => r.groupId === (r.classLabel === 'Class 4' ? 'primary' : 'middle_secondary'))).toBe(true);
  });

  it('filters by class, division, subject, teacher and status; the chips stay for the other classes', async () => {
    const t = await kiran();
    const four = await board(t, { classId: classId('4') });
    expect(four.rows).toHaveLength(3);
    expect(four.tiles.noTeacher).toBe(1);
    expect(four.classChips).toHaveLength(3);
    const behind = await board(t, { status: 'behind' });
    expect(behind.rows.map((r) => [r.divisionLabel, r.subjectName])).toEqual([['4-A', 'Mathematics']]);
    expect(behind.noTeacher).toEqual([]);
    expect(behind.tiles.behind).toBe(1);
    expect((await board(t, { status: 'no_plan' })).rows.map((r) => r.divisionLabel)).toEqual(['6-B']);
    expect((await board(t, { status: 'ahead' })).rows.map((r) => r.divisionLabel)).toEqual(['4-B']);
    expect((await board(t, { teacherId: 'BOP-0029' })).rows.map((r) => [r.divisionLabel, r.subjectName])).toEqual([['4-A', 'English']]);
    expect((await board(t, { divisionId: b4(), subjectId: MAT() })).noTeacher).toHaveLength(1);
    expect((await board(t, { subjectId: ENG() })).rows).toHaveLength(2);
    expect((await board(t, { status: 'all' })).rows).toHaveLength(7);
    expect(code(await call('GET', `${SYL}/progress`, t, undefined, { status: 'late' }))).toBe('VALIDATION_ERROR');
  });

  it('recomputes the figures for a date and refuses a future date or one before the year', async () => {
    const t = await kiran();
    const y = currentYear();
    const early = await board(t, { asOf: y.start });
    expect(early.asOf).toBe(y.start);
    expect(early.rows.every((r) => r.figures.chaptersDone === 0 && r.figures.plannedByToday === 0)).toBe(true);
    expect(early.tiles.behind).toBe(0);
    const future = await call('GET', `${SYL}/progress`, t, undefined, { asOf: addDays(todayIso(), 1) });
    expect([code(future), Object.keys(fields(future))]).toEqual(['FUTURE_DATE', ['asOf']]);
    const before = await call('GET', `${SYL}/progress`, t, undefined, { asOf: addDays(y.start, -1) });
    expect([code(before), Object.keys(fields(before))]).toEqual(['BEFORE_YEAR_START', ['asOf']]);
  });

  it('limits a Coordinator and a Section Head to their scope and gives the Trustee a read only view', async () => {
    const co = await board(await anjali());
    expect(co.scopeLine).toMatch(/^Your scope: /);
    expect(co.rows.every((r) => r.classLabel !== 'Class 4')).toBe(true);
    expect(co.rows).toHaveLength(4);
    expect(co.noTeacher).toEqual([]);
    expect(co.can.runCheck).toBe(false);
    const head = await board(await sunil());
    expect(head.rows.every((r) => r.classLabel === 'Class 4')).toBe(true);
    expect(head.noTeacher).toHaveLength(1);
    const trustee = await board(await owner());
    expect(trustee).toMatchObject({ readOnlyReason: 'Trustees can read the syllabus but not change it.', can: { export: true, runCheck: false } });
    expect(trustee.rows).toHaveLength(7);
    expect(code(await call('GET', `${SYL}/progress`, await ishitaTeacher()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${SYL}/progress`, await rohan()))).toBe('NOT_ALLOWED');
  });

  it('shows a teacher on approved leave in the rows with the away flag', async () => {
    const db = getDb();
    const staff = db.staff.find((s) => s.id === 'BOP-0018')!;
    db.leaveApplications.push({ id: 'lv_demo', staffId: staff.id, staffPersonId: staff.personId, schoolId: 'sch_bop', status: 'Approved', from: addDays(todayIso(), -1), to: addDays(todayIso(), 1), parts: [{ from: addDays(todayIso(), -1), to: addDays(todayIso(), 1), half: 'none', typeCode: 'CL' }] } as unknown as LeaveApplicationRecord);
    const b = await board(await kiran());
    expect(b.rows.find((r) => r.divisionLabel === '4-A' && r.subjectName === 'Mathematics')?.teacherAway).toBe(true);
    expect(b.rows.filter((r) => r.teacherAway)).toHaveLength(1);
  });
});

describe('14c-2 coverage report and exports (c10)', () => {
  it('gives rows, totals per class and for the school, with the header lines of the filters', async () => {
    const r = ok<CoverageReportDto>(await call('GET', `${SYL}/report`, await kiran()));
    expect(r).toMatchObject({ schoolName: 'Demo School Bopal', asOf: todayIso(), generatedBy: 'Kiran Desai', filterLines: [], can: { export: true }, readOnlyReason: null });
    expect(r.rows).toHaveLength(7);
    expect(r.classTotals.map((c) => [c.label, c.rows, c.behind])).toEqual([['Class 4', 3, 1], ['Class 6', 2, 0], ['Class 7', 2, 0]]);
    expect(r.total).toMatchObject({ label: 'Whole school', classId: null, rows: 7, chaptersDone: 11, chaptersActive: 56, percent: 19, plannedByToday: 14, plannedPercent: 25, behind: 1 });
    expect(r.noTeacher).toHaveLength(1);
    const f = ok<CoverageReportDto>(await call('GET', `${SYL}/report`, await kiran(), undefined, { classId: classId('4'), status: 'behind' }));
    expect(f.filterLines).toEqual(['Class 4', 'Behind by 2 or more']);
    expect(f.rows).toHaveLength(1);
    const head = ok<CoverageReportDto>(await call('GET', `${SYL}/report`, await sunil()));
    expect(head.rows).toHaveLength(3);
    expect(code(await call('GET', `${SYL}/report`, await ishitaTeacher()))).toBe('NOT_ALLOWED');
  });

  it('exports the report as CSV with an audit event, and logs a printed sheet without a file', async () => {
    atSchool('BOP-0018');
    const t = await kiran();
    const events = getDb().events.length;
    const csv = ok<ExportResultDto>(await call('POST', `${SYL}/report/export`, t, { format: 'csv', clientRequestId: rid() }));
    expect(csv).toMatchObject({ fileName: `syllabus-coverage-${todayIso()}.csv`, message: 'Report exported. 7 rows.' });
    const lines = csv.csv!.split('\n');
    expect(lines[0]).toBe('Class,Division,Subject,Teacher,Chapters done,Chapters total,Percent covered,Planned by date,Planned percent,Lag,Status,Current chapter');
    expect(lines.some((l) => l.startsWith('Class 4,4-A,Mathematics,Sunil Trivedi,2,10,20%,6,60%,4,Behind by 4,Chapter 3 '))).toBe(true);
    expect(lines.filter((l) => l.includes(',Total,'))).toHaveLength(4);
    const some = ok<ExportResultDto>(await call('POST', `${SYL}/report/export`, t, { format: 'csv', classId: classId('4'), clientRequestId: rid() }));
    expect(some.message).toBe('Report exported. 3 rows.');
    const print = ok<ExportResultDto>(await call('POST', `${SYL}/report/export`, t, { format: 'print', clientRequestId: rid() }));
    expect(print).toMatchObject({ csv: null, fileName: `syllabus-coverage-${todayIso()}.csv` });
    expect(getDb().events.slice(events).map((e) => e.type)).toEqual(['syllabus_report_exported', 'syllabus_report_exported', 'syllabus_report_printed']);
    expect(code(await call('POST', `${SYL}/report/export`, t, { format: 'pdf' }))).toBe('VALIDATION_ERROR');
    expect(code(await call('POST', `${SYL}/report/export`, t, { format: 'csv', asOf: addDays(todayIso(), 1) }))).toBe('FUTURE_DATE');
    ok(await call('POST', `${SYL}/report/export`, await owner(), { format: 'csv', clientRequestId: rid() }));
    expect(code(await call('POST', `${SYL}/report/export`, await rohan(), { format: 'csv', clientRequestId: rid() }))).toBe('NOT_ALLOWED');
  });

  it('exports the subject detail sheet and the syllabus sheet', async () => {
    const st = await sunilTeacher();
    const d = ok<ExportResultDto>(await call('POST', `${PROG(a4(), MAT())}/progress/export`, st, { format: 'csv', clientRequestId: rid() }));
    expect(d.fileName).toBe(`syllabus-detail-4A-Mathematics-${todayIso()}.csv`);
    const lines = d.csv!.split('\n');
    expect(lines[0]).toMatch(/^No,Unit,Chapter,Periods,Planned start,Planned end,Status,Completed on,Ticked by/);
    expect(lines).toHaveLength(11);
    expect(lines[1]).toMatch(/,done,/);
    expect(d.message).toBe('Sheet exported. 10 chapters.');
    expect(code(await call('POST', `${PROG(a4(), MAT())}/progress/export`, await isha(), { format: 'csv' }))).toBe('NOT_ALLOTTED');
    expect(ok<ExportResultDto>(await call('POST', `${PROG(a4(), MAT())}/progress/export`, st, { format: 'print', clientRequestId: rid() })).csv).toBeNull();
    expect(code(await call('POST', `${PROG(a4(), MAT())}/progress/export`, st, { format: 'xls' }))).toBe('VALIDATION_ERROR');
    const s = sylOf('4', 'MAT')!;
    const sheet = ok<ExportResultDto>(await call('POST', `${SYL}/syllabi/${s.id}/export`, await kiran(), { format: 'csv', clientRequestId: rid() }));
    expect(sheet.fileName).toBe('syllabus-sheet-Class4-Mathematics.csv');
    expect(sheet.csv!.split('\n')[0]).toBe('Unit,Chapter,Periods,Status,Topic,Outcome code,Outcome');
    expect(getDb().events.some((e) => e.type === 'syllabus_sheet_exported')).toBe(true);
    ok(await call('POST', `${SYL}/syllabi/${s.id}/export`, await owner(), { format: 'print', clientRequestId: rid() }));
    expect(code(await call('POST', `${SYL}/syllabi/${s.id}/export`, await anjali(), { format: 'csv' }))).toBe('OUT_OF_SCOPE');
    expect(code(await call('POST', `${SYL}/syllabi/${s.id}/export`, await ishitaTeacher(), { format: 'csv' }))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${SYL}/syllabi/syl_nothing/export`, await kiran(), { format: 'csv' }))).toBe('NOT_FOUND');
  });
});

/** Moves the planned dates of the first `count` chapters of a division-subject into the past so the division is `count` chapters behind. */
function makeBehind(label: string, count: number): void {
  const db = getDb();
  const syl = sylOf(label.split('-')[0]!, 'MAT')!;
  const rows = db.chapterPlans.filter((r) => r.syllabusId === syl.id && r.divisionId === divisionId(label.split('-')[0]!, label.split('-')[1]!));
  const order = syl.units.flatMap((u) => u.chapters.map((c) => c.id));
  const start = currentYear().start;
  rows.sort((a, b) => order.indexOf(a.chapterId) - order.indexOf(b.chapterId)).slice(0, count).forEach((r, i) => {
    r.start = addDays(start, i * 10);
    r.end = addDays(start, i * 10 + 9);
  });
}

describe('14c-2 the daily check and the alerts (R30)', () => {
  it('shows the last run and that today is not due before the check time', async () => {
    const c = ok<SyllabusCheckDto>(await call('GET', `${SYL}/check`, await kiran()));
    expect(c).toMatchObject({ today: todayIso(), checkTime: '16:00', workingDay: true, dueNow: false, can: { run: true }, readOnlyReason: null });
    expect(c.lastRun).toMatchObject({ rowsChecked: 6, behind: 1, triggeredByName: 'System' });
    expect(c.lastRun!.noTeacher).toEqual([{ divisionLabel: '4-B', classLabel: 'Class 4', subjectName: 'Mathematics' }]);
    expect(c.lastRun!.noPlan).toEqual([{ divisionLabel: '6-B', classLabel: 'Class 6', subjectName: 'Mathematics' }]);
    expect(c.recent).toHaveLength(1);
    const co = ok<SyllabusCheckDto>(await call('GET', `${SYL}/check`, await anjali()));
    expect(co).toMatchObject({ can: { run: false }, readOnlyReason: 'Only the Principal or the Vice Principal runs the check.' });
    expect(ok<SyllabusCheckDto>(await call('GET', `${SYL}/check`, await owner())).readOnlyReason).toBe('Trustees can read the syllabus but not change it.');
    expect(code(await call('GET', `${SYL}/check`, await ishitaTeacher()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${SYL}/check`, await rohan()))).toBe('NOT_ALLOWED');
  });

  it('sends only the daily summary on a repeat day and nothing new when the lag did not grow', async () => {
    const r = ok<CheckRunResultDto>(await call('POST', `${SYL}/check/run`, await kiran()));
    expect(r.message).toBe('Check done. 1 alert sent.');
    expect(r.run).toMatchObject({ date: todayIso(), triggeredBy: 'person', triggeredByName: 'Kiran Desai', rowsChecked: 6, behind: 1, alertsSent: 0, summariesSent: 1 });
    const again = ok<CheckRunResultDto>(await call('POST', `${SYL}/check/run`, await kiran()));
    expect(again.message).toBe('Check done. No new alerts.');
    expect(again.run.id).toBe(r.run.id);
    expect(getDb().syllabusRuns).toHaveLength(2);
    expect(getDb().syllabusAlerts.filter((a) => !a.kind.startsWith('plan_'))).toHaveLength(4);
  });

  it('alerts the teacher at the teacher level and the Principal at the Principal level, and sends a summary to each leader of the scope', async () => {
    makeBehind('7-A', 4);
    const sms = getDb().outbox.length;
    const r = ok<CheckRunResultDto>(await call('POST', `${SYL}/check/run`, await kiran()));
    expect(r.run).toMatchObject({ behind: 2, alertsSent: 2, summariesSent: 2 });
    const mine = getDb().syllabusAlerts.filter((a) => a.date === todayIso() && a.divisionId === divisionId('7', 'A'));
    expect(mine.map((a) => [a.kind, a.lag, a.message]).sort()).toEqual([
      ['principal_lag', 4, '7-A Mathematics is behind by 4 chapters.'],
      ['teacher_lag', 4, '7-A Mathematics is behind by 4 chapters against the plan.'],
    ]);
    const outbox = getDb().outbox.slice(0, getDb().outbox.length);
    expect(outbox.length).toBeGreaterThan(0);
    expect(getDb().outbox.length).toBeGreaterThanOrEqual(Math.min(30, sms));
    const toDipti = getDb().outbox.find((m) => m.to === mobileOf('BOP-0017') && /behind by 4 chapters against the plan/.test(m.body));
    expect(toDipti).toBeTruthy();
    const summaries = getDb().syllabusAlerts.filter((a) => a.date === todayIso() && a.kind === 'daily_summary');
    expect(summaries.map((a) => [a.lag, a.message]).sort()).toEqual([[1, '1 class-subject is behind by 2 or more chapters.'], [1, '1 class-subject is behind by 2 or more chapters.']]);
    expect(new Set(summaries.map((a) => a.personId)).size).toBe(2);
  });

  it('sends no lag alert to a teacher on approved leave, but the Principal alert and the row stay', async () => {
    makeBehind('7-A', 4);
    const db = getDb();
    const staff = db.staff.find((s) => s.id === 'BOP-0017')!;
    db.leaveApplications.push({ id: 'lv_dipti', staffId: staff.id, staffPersonId: staff.personId, schoolId: 'sch_bop', status: 'Approved', from: todayIso(), to: todayIso(), parts: [{ from: todayIso(), to: todayIso(), half: 'none', typeCode: 'CL' }] } as unknown as LeaveApplicationRecord);
    ok(await call('POST', `${SYL}/check/run`, await kiran()));
    const kinds = getDb().syllabusAlerts.filter((a) => a.date === todayIso() && a.divisionId === divisionId('7', 'A')).map((a) => a.kind);
    expect(kinds).toEqual(['principal_lag']);
    const b = await board(await kiran());
    expect(b.rows.find((r) => r.divisionLabel === '7-A' && r.subjectName === 'Mathematics')).toMatchObject({ teacherAway: true });
  });

  it('repeats an alert after the repeat days or when the lag grew, and not before', async () => {
    atSchool('BOP-0018');
    const t = await kiran();
    const first = getDb().syllabusAlerts.find((a) => a.kind === 'teacher_lag')!;
    // the demo alert is one teaching day old with lag 4: the same lag is not alerted again
    ok(await call('POST', `${SYL}/check/run`, t));
    expect(getDb().syllabusAlerts.filter((a) => a.kind === 'teacher_lag')).toHaveLength(1);
    // the lag grows: a tick of the demo is undone by the office, so 4-A Mathematics is 5 behind and is alerted again, next day
    getDb().syllabusRuns.length = 0;
    const d = await detail(t, a4(), MAT());
    ok(await correct(t, a4(), MAT(), { chapterId: d.chapters[0]!.chapterId, action: 'undo', reason: 'Not taught, found in the class diary' }));
    ok(await call('POST', `${SYL}/check/run`, t));
    const alerts = getDb().syllabusAlerts.filter((a) => a.kind === 'teacher_lag').sort((a, b) => a.queuedAt - b.queuedAt);
    expect(alerts.map((a) => a.lag)).toEqual([4, 5]);
    expect(first.divisionId).toBe(a4());
  });

  it('refuses the run to everyone but the Principal and the Vice Principal, on a holiday and in a locked school', async () => {
    expect(code(await call('POST', `${SYL}/check/run`, await anjali()))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${SYL}/check/run`, await sunilTeacher()))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${SYL}/check/run`, await owner()))).toBe('READ_ONLY');
    const db = getDb();
    db.holidays.push({ id: 'hol_demo', yearId: currentYear().id, date: todayIso(), name: 'Demo holiday', type: 'school', source: 'manual' } as unknown as HolidayRecord);
    const off = await call('POST', `${SYL}/check/run`, await kiran());
    expect([status(off), code(off)]).toEqual([409, 'NOT_WORKING_DAY']);
    const c = ok<SyllabusCheckDto>(await call('GET', `${SYL}/check`, await kiran()));
    expect(c).toMatchObject({ workingDay: false, dueNow: false });
    expect(ok<ProgressBoardDto>(await call('GET', `${SYL}/progress`, await kiran())).can.runCheck).toBe(false);
  });

  it('releases the due check on the first read after the check time, once', async () => {
    const t = await kiran();
    ok(await call('GET', `${SYL}/progress`, t));
    expect(getDb().syllabusRuns).toHaveLength(1);
    vi.setSystemTime(PINNED + 7 * 3_600_000);
    const home = ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, t));
    expect(home.kind).toBe('leader');
    const runs = getDb().syllabusRuns.filter((r) => r.date === todayIso());
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ triggeredBy: 'system', triggeredByName: 'System', summariesSent: 1 });
    ok(await call('GET', `${SYL}/alerts`, t));
    ok(await call('GET', `${SYL}/check`, t));
    expect(getDb().syllabusRuns.filter((r) => r.date === todayIso())).toHaveLength(1);
    const c = ok<SyllabusCheckDto>(await call('GET', `${SYL}/check`, t));
    expect(c).toMatchObject({ dueNow: false, recent: expect.any(Array) });
    expect(c.lastRun?.date).toBe(todayIso());
    // a suspended school is not touched by a read
    getDb().syllabusRuns.length = 0;
    getDb().schools.find((s) => s.id === 'sch_bop')!.status = 'suspended';
    await call('GET', `${SYL}/check`, await owner());
    expect(getDb().syllabusRuns).toHaveLength(0);
  });

  it('lists the alerts newest first with filters and scope', async () => {
    const t = await kiran();
    const all = ok<SyllabusAlertListDto>(await call('GET', `${SYL}/alerts`, t));
    // the lag alerts; the plan reminders of 14c-3 are in the same list (see lessonPlan.test.ts)
    const lag = (r: SyllabusAlertListDto): number => (r.counts.teacher_lag ?? 0) + (r.counts.principal_lag ?? 0) + (r.counts.daily_summary ?? 0);
    expect(lag(all)).toBe(3);
    expect(all.total).toBe(Object.values(all.counts).reduce((n, v) => n + (v ?? 0), 0));
    expect(all.counts).toMatchObject({ teacher_lag: 1, principal_lag: 1, daily_summary: 1 });
    expect(all.to).toBe(todayIso());
    expect(all.from).toBe(addDays(todayIso(), -30));
    expect(all.items.every((a, i) => i === 0 || all.items[i - 1]!.queuedAt >= a.queuedAt)).toBe(true);
    const teacher = all.items.find((a) => a.kind === 'teacher_lag')!;
    expect(teacher).toMatchObject({ divisionLabel: '4-A', classLabel: 'Class 4', subjectName: 'Mathematics', personName: 'Sunil Trivedi', personRole: 'Teacher', lag: 4, message: '4-A Mathematics is behind by 4 chapters against the plan.' });
    expect(teacher.sentAt).not.toBeNull();
    expect(all.items.find((a) => a.kind === 'principal_lag')).toMatchObject({ personName: 'Kiran Desai', personRole: 'Principal' });
    expect(all.items.find((a) => a.kind === 'daily_summary')).toMatchObject({ personRole: 'Section Head', divisionId: null, subjectName: null, lag: 1 });
    const kind = ok<SyllabusAlertListDto>(await call('GET', `${SYL}/alerts`, t, undefined, { kind: 'teacher_lag' }));
    expect([kind.total, kind.counts.principal_lag]).toEqual([1, 1]);
    expect(lag(ok<SyllabusAlertListDto>(await call('GET', `${SYL}/alerts`, t, undefined, { classId: classId('4') })))).toBe(2);
    expect(lag(ok<SyllabusAlertListDto>(await call('GET', `${SYL}/alerts`, t, undefined, { classId: classId('7') })))).toBe(0);
    expect(ok<SyllabusAlertListDto>(await call('GET', `${SYL}/alerts`, t, undefined, { to: addDays(todayIso(), -60) })).total).toBe(0);
    const bad = await call('GET', `${SYL}/alerts`, t, undefined, { from: todayIso(), to: addDays(todayIso(), -1) });
    expect([code(bad), Object.keys(fields(bad))]).toEqual(['VALIDATION_ERROR', ['from']]);
    expect(code(await call('GET', `${SYL}/alerts`, t, undefined, { kind: 'sms' }))).toBe('VALIDATION_ERROR');
    expect(lag(ok<SyllabusAlertListDto>(await call('GET', `${SYL}/alerts`, await sunil())))).toBe(3);
    expect(lag(ok<SyllabusAlertListDto>(await call('GET', `${SYL}/alerts`, await anjali())))).toBe(0);
    expect(lag(ok<SyllabusAlertListDto>(await call('GET', `${SYL}/alerts`, await owner())))).toBe(3);
    expect(code(await call('GET', `${SYL}/alerts`, await ishitaTeacher()))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${SYL}/alerts`, await rohan()))).toBe('NOT_ALLOWED');
  });
});

describe('14c-2 Home cards and the Trust overview (c15)', () => {
  it('gives a teacher one line per own division-subject with a Published syllabus', async () => {
    const t = await ishitaTeacher();
    const h = ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, t));
    expect(h).toMatchObject({ kind: 'teacher', leader: null, lessonPlans: { toReview: null } });
    const line = h.now.find((n) => n.divisionLabel === '4-A' && n.subjectName === 'English')!;
    expect(line).toMatchObject({ stage: 'teaching', status: 'on_track', statusLabel: 'On track', chapterName: nowChapter(await detail(t, a4(), ENG())).name });
    const g = ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await gauravTeacher()));
    expect(g.now.map((n) => [n.divisionLabel, n.subjectName, n.status])).toContainEqual(['4-B', 'English', 'ahead']);
    // a leader who also teaches gets the leader card
    expect(ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await sunilTeacher())).kind).toBe('leader');
  });

  it('gives leaders the covered and behind figures of their scope and the Principal the unpublished count', async () => {
    const p = ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await kiran()));
    expect(p).toMatchObject({ kind: 'leader', now: [], lessonPlans: { toReview: expect.any(Number), mine: null } });
    expect(p.leader).toMatchObject({ coveredPercent: 19, plannedPercent: 25, behind: 1, plansMissing: 1 });
    expect(p.leader!.unpublished).toBeGreaterThan(10);
    const co = ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await anjali()));
    expect(co.leader).toMatchObject({ behind: 0, plansMissing: 1, unpublished: null });
    expect(ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await sunil())).leader).toMatchObject({ behind: 1, unpublished: null });
    expect(ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await rohan())).kind).toBe('none');
    expect(ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await owner())).kind).toBe('none');
  });

  it('gives the Trustee one card per school with a Published syllabus and refuses a school workspace', async () => {
    const trust = ok<TrustSyllabusDto>(await call('GET', '/trust/syllabus', await owner()));
    expect(trust.reason).toBeNull();
    expect(trust.schools).toEqual([{ schoolId: 'sch_bop', schoolName: 'Demo School Bopal', board: 'CBSE', yearLabel: '2026-27', coveredPercent: 19, plannedPercent: 25, behind: 1, plansMissing: 1, noTeacher: 1, lessonPlans: expect.objectContaining({ toReview: 0, required: expect.any(Number), submitted: expect.any(Number) }) }]);
    expect(ok<TrustSyllabusDto>(await call('GET', '/trust/syllabus', await viewOnlyTrustee())).schools).toHaveLength(1);
    const school = await call('GET', '/trust/syllabus', await kiran());
    expect([status(school), code(school)]).toEqual([403, 'NOT_ALLOWED']);
    expect(status(await call('GET', '/trust/syllabus', undefined))).toBe(401);
  });

  it('says so when no school of the Trust has a Published syllabus', async () => {
    const db = getDb();
    for (const s of db.syllabi) s.status = 'draft';
    const trust = ok<TrustSyllabusDto>(await call('GET', '/trust/syllabus', await owner()));
    expect(trust).toEqual({ schools: [], reason: 'No school of the Trust has a published syllabus yet.' });
  });
});
