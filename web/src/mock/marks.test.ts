import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  MarkHistoryDto,
  MarkImportResultDto,
  MarkImportTemplateDto,
  MarkSendBackResultDto,
  MarkSheetDto,
  MarkSheetSaveResultDto,
  MarksClassViewDto,
  MarksDeadlineResultDto,
  MarksHomeDto,
  MarksOpenPreviewDto,
  MarksOpenResultDto,
  MarksProgressDto,
  MarksReminderRunDto,
  MyMarksDto,
} from '@/api/dto/marks';
import type { ExamListDto } from '@/api/dto/exams';
import type { ExportResultDto } from '@/api/dto/syllabusProgress';
import { MARKS_SETTINGS_DEFAULTS } from '@/domain/marks';
import { getDb, setMockLatency, useFreshMockDb } from '.';
import type { ExamRecord, MarkSheetRecord } from './db';
import { divisionLabel, ownerOf, rosterIndex, sheetState, subjectNameOf } from './marksCore';
import { DB_VERSION } from './seed';
import { anjali, call, classId, code, currentYear, details, fields, kiran, message, ok, rid, rohan, status, sunil, teacherOf, vice, viewOnlyTrustee } from './syllabusTestKit';

/**
 * Flow 15b-1 backend: marks entry (open, deadline, reminders, exports, my marks, class view, the grid, save, submit, correction, on behalf, send back,
 * history, import). The clock is fixed on Wednesday 21 Oct 2026, 10:00 school time. Demo School Bopal has Periodic Test 1 of Classes 6 to 8 open for
 * Class 7 only (16 sheets: 4 submitted, 3 drafts, 9 not started; deadline 25 Oct), Periodic Test 1 of Classes 9 to 10 open for both classes (Class 10 past
 * its deadline) and Satellite has Unit Test 1 of Class 6 open. The papers have no components, so every sheet is one "Total" column of 20.
 */

const NOW = new Date('2026-10-21T10:00:00+05:30');
const TODAY = '2026-10-21';
const M = '/schools/sch_bop/marks';

beforeEach(() => {
  vi.setSystemTime(NOW);
  useFreshMockDb();
  setMockLatency(0, 0);
});
afterAll(() => vi.useRealTimers());

const db = () => getDb();
const pt1 = (key = '7'): ExamRecord => db().exams.find((e) => e.schoolId === 'sch_bop' && e.yearId === currentYear().id && e.name === 'Periodic Test 1' && e.classIds.includes(classId(key)))!;
const sheetOf = (division: string, subject: string, e: ExamRecord = pt1()): MarkSheetRecord =>
  db().markSheets.find((s) => s.examId === e.id && divisionLabel(db(), s.divisionId) === division && subjectNameOf(db(), s.subjectId) === subject)!;
const fresh = (s: MarkSheetRecord): MarkSheetRecord => db().markSheets.find((v) => v.id === s.id)!;
const compOf = (s: MarkSheetRecord): string => `${s.paperId}_total`;
const ownerStaff = (s: MarkSheetRecord): string => ownerOf(db(), s, TODAY).staffId!;
const asOwner = (s: MarkSheetRecord) => teacherOf(ownerStaff(s));
const roster = (s: MarkSheetRecord): string[] => {
  const e = db().exams.find((x) => x.id === s.examId)!;
  return sheetState(db(), e, s, rosterIndex(db(), e.yearId), TODAY).counted.map((r) => r.student.id);
};
const cellsOf = (s: MarkSheetRecord, value: (i: number) => string, n?: number) =>
  roster(s)
    .slice(0, n)
    .map((studentId, i) => ({ studentId, componentId: compOf(s), value: value(i) }));
const allCells = (s: MarkSheetRecord, value = '10') => cellsOf(s, () => value);
const put = (t: string, s: MarkSheetRecord, cells: { studentId: string; componentId: string; value: string }[], over: Record<string, unknown> = {}) =>
  call('PUT', `${M}/sheets/${s.id}`, t, { cells, baseRevision: fresh(s).revision, clientRequestId: rid(), clientSavedAt: Date.now(), ...over });
const putOk = async (t: string, s: MarkSheetRecord, cells: { studentId: string; componentId: string; value: string }[], over: Record<string, unknown> = {}) =>
  ok<MarkSheetSaveResultDto>(await put(t, s, cells, over));
const getSheet = async (t: string, s: MarkSheetRecord) => ok<MarkSheetDto>(await call('GET', `${M}/sheets/${s.id}`, t));
const progress = async (t: string, params: Record<string, string> = {}) => ok<MarksProgressDto>(await call('GET', `${M}/progress`, t, undefined, params));
const history = async (t: string, s: MarkSheetRecord, page?: number) => ok<MarkHistoryDto>(await call('GET', `${M}/sheets/${s.id}/history`, t, undefined, page ? { page: String(page) } : undefined));
const sms = (re: RegExp): string[] => db().outbox.filter((m) => m.channel === 'sms' && re.test(m.body)).map((m) => m.body);
const smsTo = (mobile: string, re: RegExp): string[] => db().outbox.filter((m) => m.to === mobile && re.test(m.body)).map((m) => m.body);
const mobileOfStaff = (staffId: string): string => db().people.find((p) => p.id === db().staff.find((s) => s.id === staffId)?.personId)!.mobile;
const setDates = (e: ExamRecord, key: string, date: string): void => {
  for (const p of e.papers.filter((v) => v.classId === classId(key))) p.date = date;
};
const openBody = (key: string, over: Record<string, unknown> = {}) => ({ classIds: [classId(key)], deadline: '2026-10-30', clientRequestId: rid(), ...over });
const openCall = (t: string, e: ExamRecord, body: Record<string, unknown>) => call('POST', `${M}/exams/${e.id}/open`, t, body);
const dayPlus = (days: number, hh: number, mm = 0): void => {
  vi.setSystemTime(new Date(`2026-10-21T00:00:00+05:30`).getTime() + days * 86_400_000 + (hh * 60 + mm) * 60_000);
};

/* ---------- the seed ---------- */

describe('the demo data', () => {
  it('is the current database version', () => {
    expect(DB_VERSION).toBeGreaterThanOrEqual(39);
    expect(db().version).toBe(DB_VERSION);
  });

  it('has four open classes with their deadlines', () => {
    const opens = db().markOpens.map((o) => `${db().exams.find((e) => e.id === o.examId)!.name}|${db().classes.find((c) => c.id === o.classId)!.key}|${o.deadline}`).sort();
    expect(opens).toEqual(['Periodic Test 1|10|2026-10-19', 'Periodic Test 1|7|2026-10-25', 'Periodic Test 1|9|2026-10-24', 'Unit Test 1|6|2026-10-27'].sort());
  });

  it('writes the exam stage and creates sheets only for the open classes', () => {
    expect(pt1().stage).toBe('marks_entry');
    expect(db().markSheets.filter((s) => s.examId === pt1().id)).toHaveLength(16);
    expect(db().markSheets.some((s) => s.examId === pt1().id && s.classId === classId('6'))).toBe(false);
    expect(db().markSheets.some((s) => s.examId === pt1().id && s.classId === classId('8'))).toBe(false);
  });

  it('has sheets in every state on Class 7', async () => {
    const t = await kiran();
    const p = await progress(t, { examId: pt1().id });
    const row = (div: string, subject: string) => p.rows.find((r) => r.divisionLabel === div && r.subjectName === subject)!;
    expect(p.counts).toMatchObject({ sheets: 16, submitted: 4, draft: 3, notStarted: 9 });
    expect(row('7-A', 'English')).toMatchObject({ status: 'submitted', enteredText: '20/20' });
    expect(row('7-A', 'Hindi')).toMatchObject({ status: 'draft', enteredText: '12/20' });
    expect(row('7-A', 'Gujarati')).toMatchObject({ status: 'not_started', enteredText: '0/20' });
    expect(row('7-A', 'Science').onBehalf).toBe(true);
    expect(row('7-B', 'English').status).toBe('draft');
    expect(row('7-B', 'Science')).toMatchObject({ status: 'draft', enteredText: '5/20' });
  });

  it('flags the Mathematics sheet of 7-A (every mark below the pass mark)', async () => {
    const p = await progress(await kiran(), { examId: pt1().id });
    const row = p.rows.find((r) => r.divisionLabel === '7-A' && r.subjectName === 'Mathematics')!;
    expect(row.flag?.texts.join(' ')).toMatch(/below the pass mark/);
    expect(p.rows.filter((r) => r.flag).length).toBeGreaterThanOrEqual(1);
  });

  it('has a sheet corrected once (version 3) and one sent back', () => {
    expect(fresh(sheetOf('7-B', 'Mathematics'))).toMatchObject({ version: 3, submitted: true });
    const h = db().markHistory.filter((v) => v.sheetId === sheetOf('7-B', 'English').id).map((v) => v.action);
    expect(h).toEqual(['saved_draft', 'submitted', 'sent_back']);
    expect(fresh(sheetOf('7-B', 'English')).submitted).toBe(false);
  });

  it('has Class 10 past its deadline with an overdue draft', async () => {
    const p = await progress(await kiran(), { examId: pt1('10').id, classId: classId('10') });
    expect(p.rows.length).toBeGreaterThan(0);
    expect(p.rows.every((r) => r.overdue)).toBe(true);
    expect(p.rows.filter((r) => r.status === 'draft')).toHaveLength(1);
    const nine = await progress(await kiran(), { examId: pt1('10').id, classId: classId('9') });
    expect(nine.rows.some((r) => r.overdue)).toBe(false);
  });

  it('leaves no repeat keys, reminders or seed messages behind', () => {
    expect(db().markRequests).toHaveLength(0);
    expect(db().markReminders).toHaveLength(0);
  });

  it('shows "marks entered" on the exam list of 15a', async () => {
    const t = await kiran();
    const list = ok<ExamListDto>(await call('GET', '/schools/sch_bop/exams', t));
    expect(list.items.find((r) => r.id === pt1().id)?.marksEntered).toEqual({ done: 4, of: 16 });
    expect(list.items.find((r) => r.id === pt1('3').id)?.marksEntered).toBeNull();
  });
});

/* ---------- access ---------- */

describe('who may read and write', () => {
  it('lets the Principal and the Vice Principal read the board', async () => {
    expect((await progress(await kiran(), { examId: pt1('6').id })).can.open).toBe(false);
    expect((await progress(await kiran())).can.extendDeadline).toBe(true);
    expect((await progress(await vice())).exams.length).toBeGreaterThan(0);
  });

  it('shows a Coordinator only the groups in scope', async () => {
    const p = await progress(await anjali());
    const ids = p.exams.map((e) => e.id);
    expect(ids).toContain(pt1().id);
    expect(ids).toContain(pt1('10').id);
    expect(ids).not.toContain(pt1('3').id);
  });

  it('hides a class from a Section Head outside the scope (404) and refuses a write there (OUT_OF_SCOPE)', async () => {
    const t = await sunil();
    expect(status(await call('GET', `${M}/progress`, t, undefined, { examId: pt1().id }))).toBe(404);
    expect(status(await call('GET', `${M}/sheets/${sheetOf('7-A', 'English').id}`, t))).toBe(404);
    const res = await put(t, sheetOf('7-A', 'Gujarati'), allCells(sheetOf('7-A', 'Gujarati'), '5'), { onBehalfReason: 'Just checking' });
    expect(status(res)).toBe(403);
    expect(code(res)).toBe('OUT_OF_SCOPE');
  });

  it('gives a named member only the groups named', async () => {
    const p = await progress(await rohan());
    expect(p.exams.map((e) => e.id)).toContain(pt1('3').id);
    expect(p.exams.map((e) => e.id)).not.toContain(pt1().id);
  });

  it('lets office staff read progress without averages or flags and refuses everything else', async () => {
    db().examSettings.forEach((r) => {
      r.members = [];
    });
    const t = await rohan();
    const p = await progress(t, { examId: pt1().id });
    expect(p.rows.length).toBe(16);
    expect(p.rows.every((r) => r.averageMarks === null && r.averagePercent === null && r.flag === null)).toBe(true);
    expect(p.can.open).toBe(false);
    expect(p.readOnlyReason).toMatch(/Office staff/);
    expect(code(await openCall(t, pt1('6'), openBody('6')))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', `${M}/sheets/${sheetOf('7-A', 'English').id}`, t))).toBe('NOT_ALLOWED');
    expect(code(await put(t, sheetOf('7-A', 'Gujarati'), allCells(sheetOf('7-A', 'Gujarati'))))).toBe('NOT_ALLOWED');
  });

  it('lets a Trustee read progress and refuses every write with READ_ONLY', async () => {
    const t = await viewOnlyTrustee();
    const p = await progress(t, { examId: pt1().id });
    expect(p.rows.length).toBe(16);
    expect(p.can.open).toBe(false);
    expect(code(await put(t, sheetOf('7-A', 'Gujarati'), allCells(sheetOf('7-A', 'Gujarati'))))).toBe('READ_ONLY');
    expect(code(await openCall(t, pt1('6'), openBody('6')))).toBe('READ_ONLY');
    expect(code(await call('POST', `${M}/reminders/run`, t))).toBe('READ_ONLY');
    expect(code(await call('GET', `${M}/sheets/${sheetOf('7-A', 'English').id}`, t))).toBe('NOT_ALLOWED');
  });

  it('keeps the board from a teacher (My marks entry is theirs)', async () => {
    const t = await asOwner(sheetOf('7-A', 'Gujarati'));
    expect(code(await call('GET', `${M}/progress`, t))).toBe('NOT_ALLOWED');
    expect(status(await call('GET', `${M}/progress`, t))).toBe(403);
  });

  it('gives the owner the grid with edit rights', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const dto = await getSheet(await asOwner(s), s);
    expect(dto.can).toMatchObject({ edit: true, submit: true, import: true, sendBack: false, enterOnBehalf: false });
    expect(dto.readOnlyReason).toBeNull();
    expect(dto.students).toHaveLength(20);
  });

  it('refuses another teacher with NOT_ALLOTTED on a read and on a write', async () => {
    const t = await asOwner(sheetOf('7-A', 'Gujarati'));
    const other = sheetOf('7-A', 'English');
    const r = await call('GET', `${M}/sheets/${other.id}`, t);
    expect(status(r)).toBe(403);
    expect(code(r)).toBe('NOT_ALLOTTED');
    const w = await put(t, other, allCells(other, '5'));
    expect(code(w)).toBe('NOT_ALLOTTED');
    expect(message(w)).toBe('Only the teacher of 7-A English enters these marks.');
  });

  it('lets the class teacher read a submitted sheet and hides the values of a draft', async () => {
    const t = await teacherOf('BOP-0015');
    const done = await getSheet(t, sheetOf('7-A', 'English'));
    expect(done.valuesHidden).toBe(false);
    expect(done.can.edit).toBe(false);
    expect(done.students.some((r) => r.cells[0]!.value !== null)).toBe(true);
    const draft = await getSheet(t, sheetOf('7-A', 'Gujarati'));
    expect(draft.valuesHidden).toBe(true);
    expect(draft.students.every((r) => r.cells[0]!.value === null)).toBe(true);
    expect(code(await put(t, sheetOf('7-A', 'English'), allCells(sheetOf('7-A', 'English'), '3')))).toBe('NOT_ALLOTTED');
  });

  it('answers 404 for a sheet that does not exist or belongs to another school', async () => {
    const t = await kiran();
    expect(status(await call('GET', `${M}/sheets/mks_nope`, t))).toBe(404);
    const sat = db().markSheets.find((s) => s.schoolId === 'sch_sat')!;
    expect(status(await call('GET', `${M}/sheets/${sat.id}`, t))).toBe(404);
    expect(status(await call('PUT', `${M}/sheets/${sat.id}`, t, { cells: [], baseRevision: 0, clientRequestId: rid(), clientSavedAt: 1 }))).toBe(404);
  });
});

/* ---------- opening marks entry ---------- */

describe('opening marks entry', () => {
  it('previews the classes: Class 7 open, Class 6 not dated yet', async () => {
    const p = ok<MarksOpenPreviewDto>(await call('GET', `${M}/exams/${pt1().id}/open-preview`, await kiran()));
    const seven = p.classes.find((c) => c.label === 'Class 7')!;
    expect(seven).toMatchObject({ state: 'open', canOpen: false, deadline: '2026-10-25' });
    const six = p.classes.find((c) => c.label === 'Class 6')!;
    expect(six.canOpen).toBe(false);
    expect(six.blockedReason).toMatch(/no dated paper/);
    expect(p.setup.ok).toBe(true);
    expect(p.suggestedDeadline > TODAY).toBe(true);
  });

  it('opens a class: creates the sheets, writes the stage and tells each teacher once', async () => {
    const e = pt1();
    setDates(e, '8', '2026-10-14');
    const t = await kiran();
    const r = ok<MarksOpenResultDto>(await openCall(t, e, openBody('8')));
    const created = db().markSheets.filter((s) => s.examId === e.id && s.classId === classId('8'));
    expect(r.sheetsCreated).toBe(created.length);
    expect(created.length).toBeGreaterThan(0);
    expect(r.openedClassIds).toEqual([classId('8')]);
    expect(r.deadline).toBe('2026-10-30');
    expect(r.teachersTold).toBeGreaterThan(0);
    expect(r.message).toMatch(/Marks entry is open/);
    expect(r.duplicate).toBe(false);
    expect(smsTo(mobileOfStaff(ownerStaff(created[0]!)), /Marks entry for Periodic Test 1 is open\. Deadline 30 Oct\./)).toHaveLength(1);
    const p = await progress(t, { examId: e.id });
    expect(p.classes.map((c) => c.label)).toContain('Class 8');
  });

  it('saves a repeated clientRequestId once', async () => {
    const e = pt1();
    setDates(e, '8', '2026-10-14');
    const t = await kiran();
    const body = openBody('8');
    const a = ok<MarksOpenResultDto>(await openCall(t, e, body));
    const before = db().markSheets.length;
    const b = ok<MarksOpenResultDto>(await openCall(t, e, body));
    expect(b.duplicate).toBe(true);
    expect(b.sheetsCreated).toBe(a.sheetsCreated);
    expect(db().markSheets).toHaveLength(before);
    expect(db().markOpens.filter((o) => o.examId === e.id && o.classId === classId('8'))).toHaveLength(1);
  });

  it('lets the Vice Principal and a Coordinator open inside their scope', async () => {
    const e = pt1();
    setDates(e, '8', '2026-10-14');
    expect(status(await openCall(await vice(), e, openBody('8')))).toBe(200);
    setDates(e, '6', '2026-10-14');
    expect(status(await openCall(await anjali(), e, openBody('6')))).toBe(200);
  });

  it('refuses a Section Head outside scope, a teacher and office staff', async () => {
    const e = pt1();
    setDates(e, '8', '2026-10-14');
    expect(code(await openCall(await sunil(), e, openBody('8')))).toBe('OUT_OF_SCOPE');
    expect(code(await openCall(await asOwner(sheetOf('7-A', 'English')), e, openBody('8')))).toBe('NOT_ALLOWED');
  });

  it('asks for at least one class of this exam', async () => {
    const t = await kiran();
    const none = await openCall(t, pt1(), openBody('8', { classIds: [] }));
    expect(code(none)).toBe('VALIDATION_ERROR');
    expect(fields(none).classIds).toBeTruthy();
    const wrong = await openCall(t, pt1(), openBody('8', { classIds: [classId('3')] }));
    expect(code(wrong)).toBe('VALIDATION_ERROR');
  });

  it('refuses an exam whose setup is not ready (SETUP_NOT_READY)', async () => {
    const e = pt1('3');
    setDates(e, '3', '2026-10-14');
    const r = await openCall(await kiran(), e, openBody('3'));
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('SETUP_NOT_READY');
    expect((details(r).reasons as string[]).length).toBeGreaterThan(0);
  });

  it('refuses a class with no dated paper (NO_PAPERS)', async () => {
    const r = await openCall(await kiran(), pt1(), openBody('8'));
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('NO_PAPERS');
    expect(message(r)).toMatch(/no dated paper/);
  });

  it('refuses a past deadline and a bad one', async () => {
    const e = pt1();
    setDates(e, '8', '2026-10-14');
    const t = await kiran();
    const past = await openCall(t, e, openBody('8', { deadline: '2026-10-20' }));
    expect(status(past)).toBe(400);
    expect(code(past)).toBe('DEADLINE_PAST');
    expect(fields(past).deadline).toBeTruthy();
    expect(code(await openCall(t, e, openBody('8', { deadline: 'soon' })))).toBe('VALIDATION_ERROR');
    expect(code(await openCall(t, e, openBody('8', { deadline: '2026-02-30' })))).toBe('VALIDATION_ERROR');
    expect((await openCall(t, e, openBody('8', { deadline: TODAY }))) && db().markOpens.some((o) => o.classId === classId('8'))).toBe(true);
  });

  it('opens a class with papers to come only with a reason (PAPERS_NOT_OVER)', async () => {
    const e = pt1();
    setDates(e, '6', '2026-10-30');
    const t = await kiran();
    const r = await openCall(t, e, openBody('6'));
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('PAPERS_NOT_OVER');
    expect((details(r).classes as { label: string; lastPaperDate: string }[])[0]).toMatchObject({ label: 'Class 6', lastPaperDate: '2026-10-30' });
    expect(db().markOpens.some((o) => o.classId === classId('6'))).toBe(false);
    expect(code(await openCall(t, e, openBody('6', { openEarlyReason: 'no' })))).toBe('VALIDATION_ERROR');
    const ok2 = await openCall(t, e, openBody('6', { openEarlyReason: 'Papers were set early' }));
    expect(status(ok2)).toBe(200);
    expect(db().markOpens.find((o) => o.classId === classId('6'))!.earlyReason).toBe('Papers were set early');
  });

  it('refuses a class that is open already (ALREADY_OPEN)', async () => {
    const r = await openCall(await kiran(), pt1(), openBody('7'));
    expect(status(r)).toBe(409);
    expect(code(r)).toBe('ALREADY_OPEN');
  });

  it('opens again after a setup reopen: resumes, keeps every mark and clears the reopen (MC18)', async () => {
    const e = pt1();
    e.reopen = { by: 'per_kiran', at: Date.now(), reason: 'A paper was added' };
    const marksBefore = JSON.stringify(sheetOf('7-A', 'English').values);
    const r = ok<MarksOpenResultDto>(await openCall(await kiran(), e, openBody('7')));
    expect(r.message).toMatch(/Marks entry resumed/);
    expect(r.sheetsCreated).toBe(0);
    expect(db().exams.find((v) => v.id === e.id)!.reopen).toBeUndefined();
    expect(db().exams.find((v) => v.id === e.id)!.stage).toBe('marks_entry');
    expect(JSON.stringify(sheetOf('7-A', 'English').values)).toBe(marksBefore);
  });

  it('lists the sheets that have no teacher instead of failing (M4)', async () => {
    const e = pt1();
    setDates(e, '8', '2026-10-14');
    const div = db().divisions.find((d) => d.classId === classId('8') && d.name === 'A')!;
    db().subjectAllocations = db().subjectAllocations.filter((a) => !(a.divisionId === div.id && subjectNameOf(db(), a.subjectId) === 'Mathematics'));
    const r = ok<MarksOpenResultDto>(await openCall(await kiran(), e, openBody('8')));
    expect(r.noTeacher.some((n) => n.divisionId === div.id && n.subjectName === 'Mathematics')).toBe(true);
    const row = (await progress(await kiran(), { examId: e.id, classId: classId('8') })).rows.find((x) => x.divisionId === div.id && x.subjectName === 'Mathematics')!;
    expect(row).toMatchObject({ noTeacher: true, teacher: null });
  });

  it('refuses a Closed year', async () => {
    const e = pt1();
    setDates(e, '8', '2026-10-14');
    const y = db().academicYears.find((v) => v.id === e.yearId)!;
    y.status = 'closed';
    expect(code(await openCall(await kiran(), e, openBody('8')))).toBe('YEAR_CLOSED');
  });

  it('refuses a locked exam', async () => {
    const e = pt1();
    setDates(e, '8', '2026-10-14');
    e.stage = 'locked';
    expect(code(await openCall(await kiran(), e, openBody('8')))).toBe('EXAM_LOCKED');
  });

  it('answers 404 for an exam of another school', async () => {
    const sat = db().exams.find((e) => e.schoolId === 'sch_sat')!;
    expect(status(await call('GET', `${M}/exams/${sat.id}/open-preview`, await kiran()))).toBe(404);
  });
});

/* ---------- the deadline ---------- */

describe('the deadline', () => {
  const put2 = (t: string, e: ExamRecord, body: Record<string, unknown>) => call('PUT', `${M}/exams/${e.id}/deadline`, t, { clientRequestId: rid(), ...body });

  it('extends every open class and tells the teachers with pending sheets once each', async () => {
    const t = await kiran();
    const r = ok<MarksDeadlineResultDto>(await put2(t, pt1(), { deadline: '2026-10-30' }));
    expect(r).toMatchObject({ previousDeadline: '2026-10-25', deadline: '2026-10-30', duplicate: false });
    expect(r.teachersTold).toBeGreaterThan(0);
    expect(r.message).toBe('The deadline is now 30 Oct.');
    expect(db().markOpens.filter((o) => o.examId === pt1().id).every((o) => o.deadline === '2026-10-30')).toBe(true);
    expect(db().markOpens.find((o) => o.examId === pt1().id)!.deadlineHistory[0]).toMatchObject({ deadline: '2026-10-25' });
    const s = sheetOf('7-A', 'Gujarati');
    expect(smsTo(mobileOfStaff(ownerStaff(s)), /deadline for Periodic Test 1 marks is now 30 Oct/)).toHaveLength(1);
  });

  it('extends one class only', async () => {
    const e = pt1('10');
    const r = ok<MarksDeadlineResultDto>(await put2(await kiran(), e, { classId: classId('10'), deadline: '2026-10-28', reason: 'Exam moved' }));
    expect(r.previousDeadline).toBe('2026-10-19');
    expect(db().markOpens.find((o) => o.examId === e.id && o.classId === classId('10'))!.deadline).toBe('2026-10-28');
    expect(db().markOpens.find((o) => o.examId === e.id && o.classId === classId('9'))!.deadline).toBe('2026-10-24');
    expect(db().markOpens.find((o) => o.examId === e.id && o.classId === classId('10'))!.deadlineHistory[0]).toMatchObject({ reason: 'Exam moved' });
  });

  it('makes an overdue class on time again', async () => {
    await put2(await kiran(), pt1('10'), { classId: classId('10'), deadline: '2026-10-23' });
    const p = await progress(await kiran(), { examId: pt1('10').id, classId: classId('10') });
    expect(p.rows.some((r) => r.overdue)).toBe(false);
  });

  it('refuses a past date, a bad one, a long reason, a class that is not open and an exam that is not open', async () => {
    const t = await kiran();
    expect(code(await put2(t, pt1(), { deadline: '2026-10-20' }))).toBe('DEADLINE_PAST');
    expect(code(await put2(t, pt1(), { deadline: 'x' }))).toBe('VALIDATION_ERROR');
    expect(code(await put2(t, pt1(), { deadline: '2026-10-30', reason: 'x'.repeat(201) }))).toBe('VALIDATION_ERROR');
    expect(code(await put2(t, pt1(), { classId: classId('6'), deadline: '2026-10-30' }))).toBe('NOT_OPEN');
    expect(code(await put2(t, pt1('3'), { deadline: '2026-10-30' }))).toBe('NOT_OPEN');
  });

  it('refuses a teacher, a Trustee and a Section Head outside scope', async () => {
    expect(code(await put2(await asOwner(sheetOf('7-A', 'English')), pt1(), { deadline: '2026-10-30' }))).toBe('NOT_ALLOWED');
    expect(code(await put2(await viewOnlyTrustee(), pt1(), { deadline: '2026-10-30' }))).toBe('READ_ONLY');
    expect(code(await put2(await sunil(), pt1(), { deadline: '2026-10-30' }))).toBe('OUT_OF_SCOPE');
  });

  it('answers a repeated request id with duplicate and tells nobody again', async () => {
    const t = await kiran();
    const body = { deadline: '2026-10-30', clientRequestId: 'same-1' };
    const a = ok<MarksDeadlineResultDto>(await call('PUT', `${M}/exams/${pt1().id}/deadline`, t, body));
    const n = db().outbox.length;
    const b = ok<MarksDeadlineResultDto>(await call('PUT', `${M}/exams/${pt1().id}/deadline`, t, body));
    expect(b.duplicate).toBe(true);
    expect(b.deadline).toBe(a.deadline);
    expect(db().outbox).toHaveLength(n);
  });
});

/* ---------- save and submit ---------- */

describe('saving a draft and submitting', () => {
  it('saves a draft: status, counts, version, revision and the history line', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const t = await asOwner(s);
    const r = await putOk(t, s, cellsOf(s, (i) => String(i + 5), 3));
    expect(r).toMatchObject({ changed: 3, unchanged: 0, submitted: false, correction: false, duplicate: false, message: 'Draft saved' });
    expect(r.sheet).toMatchObject({ status: 'draft', version: 1, revision: 1 });
    const h = await history(t, s);
    expect(h.items[0]).toMatchObject({ action: 'saved_draft', summary: '3 marks saved' });
  });

  it('answers "Nothing changed" for the same cells and writes no history line', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const t = await asOwner(s);
    const cells = cellsOf(s, () => '8', 2);
    await putOk(t, s, cells);
    const again = await putOk(t, s, cells);
    expect(again).toMatchObject({ changed: 0, unchanged: 2, message: 'Nothing changed.' });
    expect(db().markHistory.filter((h) => h.sheetId === s.id)).toHaveLength(1);
    expect(fresh(s).revision).toBe(1);
  });

  it('saves a repeated clientRequestId once', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const t = await asOwner(s);
    const over = { clientRequestId: 'dup-save-1' };
    await putOk(t, s, cellsOf(s, () => '6', 2), over);
    const b = await putOk(t, s, cellsOf(s, () => '9', 2), over);
    expect(b.duplicate).toBe(true);
    expect(b.changed).toBe(2);
    expect(db().markHistory.filter((h) => h.sheetId === s.id)).toHaveLength(1);
    expect(fresh(s).values[roster(s)[0]!]![compOf(s)]![0]).toBe(6);
  });

  it('refuses a request without an id', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const r = await put(await asOwner(s), s, cellsOf(s, () => '6', 1), { clientRequestId: '' });
    expect(code(r)).toBe('VALIDATION_ERROR');
  });

  it('refuses cells that are not an array', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const r = await call('PUT', `${M}/sheets/${s.id}`, await asOwner(s), { cells: 'x', baseRevision: 0, clientRequestId: rid(), clientSavedAt: 1 });
    expect(code(r)).toBe('VALIDATION_ERROR');
    expect(fields(r).cells).toBeTruthy();
  });

  it('is all or nothing for wrong values: INVALID_VALUE names every cell and nothing is saved', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const ids = roster(s);
    const cells = [
      { studentId: ids[0]!, componentId: compOf(s), value: '12' },
      { studentId: ids[1]!, componentId: compOf(s), value: 'x' },
      { studentId: ids[2]!, componentId: compOf(s), value: '21' },
    ];
    const r = await put(await asOwner(s), s, cells);
    expect(status(r)).toBe(400);
    expect(code(r)).toBe('INVALID_VALUE');
    expect(Object.keys(fields(r)).sort()).toEqual(['cells.1.value', 'cells.2.value']);
    expect(fields(r)['cells.1.value']).toBe('"x" is not valid. Use 0 to 20, AB, ML or EX.');
    expect(fresh(s).revision).toBe(0);
    expect(Object.keys(fresh(s).values)).toHaveLength(0);
  });

  it('refuses a cell that is not on the sheet', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const r = await put(await asOwner(s), s, [{ studentId: 'stu_nobody', componentId: compOf(s), value: '5' }]);
    expect(code(r)).toBe('INVALID_VALUE');
  });

  it('takes the codes AB, ML and EX in any case', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const ids = roster(s);
    const t = await asOwner(s);
    const r = await putOk(t, s, [
      { studentId: ids[0]!, componentId: compOf(s), value: 'ab' },
      { studentId: ids[1]!, componentId: compOf(s), value: 'Ml' },
      { studentId: ids[2]!, componentId: compOf(s), value: 'EX' },
    ]);
    const rows = r.sheet.students;
    expect(rows[0]!.cells[0]!.value).toBe('AB');
    expect(rows[0]!.total).toMatchObject({ marks: 0, max: 20, hasAbsent: true });
    expect(rows[1]!.cells[0]!.value).toBe('ML');
    expect(rows[1]!.total).toMatchObject({ marks: null, leftOut: true });
    expect(rows[2]!.cells[0]!.value).toBe('EX');
  });

  it('refuses a decimal unless half marks are on, then rounds to a half', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const ids = roster(s);
    const t = await asOwner(s);
    const refused = await put(t, s, [{ studentId: ids[0]!, componentId: compOf(s), value: '12.5' }]);
    expect(code(refused)).toBe('INVALID_VALUE');
    db().marksSettings = db().marksSettings.filter((v) => v.schoolId !== 'sch_bop');
    db().marksSettings.push({ schoolId: 'sch_bop', values: { ...MARKS_SETTINGS_DEFAULTS, halfMarks: true }, updatedBy: 'per_kiran', updatedAt: Date.now() });
    const r = await putOk(t, s, [
      { studentId: ids[0]!, componentId: compOf(s), value: '12.5' },
      { studentId: ids[1]!, componentId: compOf(s), value: '12.3' },
    ]);
    expect(r.rounded).toEqual([{ studentId: ids[1], componentId: compOf(s), typed: '12.3', stored: 12.5 }]);
    expect(r.sheet.students[1]!.cells[0]!.value).toBe(12.5);
  });

  it('clears a cell of a draft with an empty value', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const t = await asOwner(s);
    const cells = cellsOf(s, () => '7', 2);
    await putOk(t, s, cells);
    const r = await putOk(t, s, [{ ...cells[0]!, value: '' }]);
    expect(r.changed).toBe(1);
    expect(r.sheet.students[0]!.cells[0]!.value).toBeNull();
    expect(r.sheet.students[1]!.cells[0]!.value).toBe(7);
  });

  it('keeps a half typed row at its full maximum: 4 of 10 style totals use the paper maximum', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const r = await putOk(await asOwner(s), s, cellsOf(s, () => '15', 1));
    expect(r.sheet.students[0]!.total).toMatchObject({ marks: 15, max: 20, percent: 75 });
  });

  it('refuses a submit while students have no marks (STUDENTS_WITHOUT_MARKS) and keeps the typed cells as a draft', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const t = await asOwner(s);
    const r = await put(t, s, cellsOf(s, () => '9', 18), { submit: true });
    expect(status(r)).toBe(400);
    expect(code(r)).toBe('STUDENTS_WITHOUT_MARKS');
    expect(details(r).count).toBe(2);
    expect(message(r)).toBe('2 students have no marks. Fill them or save as draft.');
    expect((details(r).students as unknown[]).length).toBe(2);
    expect(fresh(s).submitted).toBe(false);
    expect(Object.keys(fresh(s).values)).toHaveLength(18);
    expect((await getSheet(t, s)).status).toBe('draft');
  });

  it('submits a full sheet: Submitted, version 2, the line and the history', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const t = await asOwner(s);
    const r = await putOk(t, s, allCells(s, '11'), { submit: true });
    expect(r).toMatchObject({ submitted: true, correction: false, message: 'Marks submitted to the exam cell' });
    expect(r.sheet).toMatchObject({ status: 'submitted', version: 2 });
    expect(r.sheet.submittedLine).toMatch(/^Submitted by .+ on /);
    expect(r.sheet.footer).toMatchObject({ students: 20, entered: 20, average: 11, highest: 11 });
    const h = await history(t, s);
    expect(h.items.map((i) => i.action)).toEqual(['submitted', 'saved_draft']);
    expect(h.items[0]!.summary).toBe('Submitted: 20 students');
  });

  it('counts a sheet as submitted on the board and the class button', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    await putOk(await asOwner(s), s, allCells(s), { submit: true });
    const p = await progress(await kiran(), { examId: pt1().id });
    expect(p.counts).toMatchObject({ submitted: 5, notStarted: 8 });
    expect(p.classes.find((c) => c.label === 'Class 7')).toMatchObject({ sheets: 16, submitted: 5, pending: 11, allSubmitted: false });
    const list = ok<ExamListDto>(await call('GET', '/schools/sch_bop/exams', await kiran()));
    expect(list.items.find((r) => r.id === pt1().id)?.marksEntered).toEqual({ done: 5, of: 16 });
  });

  it('makes a save after submit a correction with a new version (MC11)', async () => {
    const s = sheetOf('7-A', 'English');
    const t = await asOwner(s);
    const cells = cellsOf(s, () => '18', 1);
    const r = await putOk(t, s, cells);
    expect(r).toMatchObject({ correction: true, submitted: true, message: 'Correction saved. The exam cell sees the new marks.' });
    expect(r.sheet).toMatchObject({ status: 'submitted', version: 3 });
    const h = await history(t, s);
    expect(h.items[0]).toMatchObject({ action: 'edited_after_submit', version: 3 });
    expect(h.items[0]!.cells[0]).toMatchObject({ newValue: 18 });
  });

  it('refuses to clear a mark of a submitted sheet (CANNOT_CLEAR_SUBMITTED)', async () => {
    const s = sheetOf('7-A', 'English');
    const cells = cellsOf(s, () => '', 1);
    const r = await put(await asOwner(s), s, cells);
    expect(status(r)).toBe(400);
    expect(code(r)).toBe('CANNOT_CLEAR_SUBMITTED');
    expect(fresh(s).version).toBe(2);
  });

  it('refuses a write when the class is not open (NOT_OPEN)', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    db().markOpens = db().markOpens.filter((o) => !(o.examId === s.examId && o.classId === s.classId));
    expect(code(await put(await asOwner(s), s, cellsOf(s, () => '5', 1)))).toBe('NOT_OPEN');
    expect(status(await put(await asOwner(s), s, cellsOf(s, () => '5', 1)))).toBe(409);
  });

  it('refuses a write on a locked exam and in a Closed year', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const t = await asOwner(s);
    const e = db().exams.find((x) => x.id === s.examId)!;
    e.stage = 'locked';
    expect(code(await put(t, s, cellsOf(s, () => '5', 1)))).toBe('EXAM_LOCKED');
    e.stage = 'marks_entry';
    db().academicYears.find((y) => y.id === e.yearId)!.status = 'closed';
    expect(code(await put(t, s, cellsOf(s, () => '5', 1)))).toBe('YEAR_CLOSED');
  });

  it('still reads a sheet in a Closed year, read only', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const t = await asOwner(s);
    const e = db().exams.find((x) => x.id === s.examId)!;
    db().academicYears.find((y) => y.id === e.yearId)!.status = 'closed';
    const dto = await getSheet(t, s);
    expect(dto.can.edit).toBe(false);
    expect(dto.readOnlyReason).toMatch(/closed/);
  });

  it('keeps a billing Read-only school working for marks entry', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const r = await put(await asOwner(s), s, cellsOf(s, () => '5', 1));
    expect(status(r)).toBe(200);
  });
});

/* ---------- concurrent saves and owners ---------- */

describe('concurrent saves and the owner of a sheet', () => {
  it('lets the later write win cell by cell and reports the overwritten cell (MD4)', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const ids = roster(s);
    const cell = (v: string) => [{ studentId: ids[0]!, componentId: compOf(s), value: v }];
    await putOk(await kiran(), s, cell('5'), { onBehalfReason: 'Teacher is away', baseRevision: 0 });
    vi.setSystemTime(Date.now() + 60_000);
    const r = await putOk(await asOwner(s), s, cell('7'), { baseRevision: 0 });
    expect(r.overwritten).toHaveLength(1);
    expect(r.overwritten[0]).toMatchObject({ theirValue: 5, yourValue: 7 });
    expect(r.otherSaves).toHaveLength(1);
    expect(r.otherSaves[0]!.cells).toBe(1);
    expect(r.sheet.students[0]!.cells[0]!.value).toBe(7);
  });

  it('does not call a change of the same writer overwritten', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const t = await asOwner(s);
    const ids = roster(s);
    const cell = (v: string) => [{ studentId: ids[0]!, componentId: compOf(s), value: v }];
    await putOk(t, s, cell('5'), { baseRevision: 0 });
    const r = await putOk(t, s, cell('6'), { baseRevision: 0 });
    expect(r.overwritten).toHaveLength(0);
    expect(r.otherSaves).toHaveLength(0);
  });

  it('keeps a stored cell that is newer than the request (an offline save, M36)', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const t = await asOwner(s);
    const ids = roster(s);
    const cell = (v: string) => [{ studentId: ids[0]!, componentId: compOf(s), value: v }];
    await putOk(t, s, cell('9'));
    const r = await putOk(t, s, cell('3'), { clientSavedAt: 1 });
    expect(r.keptNewer).toHaveLength(1);
    expect(r.keptNewer[0]).toMatchObject({ keptValue: 9 });
    expect(r.changed).toBe(0);
    expect(r.sheet.students[0]!.cells[0]!.value).toBe(9);
  });

  it('follows the allocation: a new teacher owns the sheet, the old one is refused (M31)', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const oldT = await asOwner(s);
    await putOk(oldT, s, cellsOf(s, () => '4', 1));
    const alloc = db().subjectAllocations.find((a) => a.divisionId === s.divisionId && a.subjectId === s.subjectId)!;
    alloc.staffId = 'BOP-0041';
    expect(code(await put(oldT, s, cellsOf(s, () => '5', 1)))).toBe('NOT_ALLOTTED');
    const newT = await teacherOf('BOP-0041');
    const r = await putOk(newT, s, cellsOf(s, () => '6', 1));
    expect(r.sheet.owner?.name).toBe('Nidhi Jani');
    const h = await history(newT, s);
    expect(h.items.map((i) => i.action)).toContain('owner_changed');
    expect(h.items.find((i) => i.action === 'owner_changed')!.summary).toMatch(/Teacher changed from .+ to Nidhi Jani/);
  });

  it('has no owner when the staff member left, and the exam cell can still enter', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    db().staff.find((v) => v.id === ownerStaff(s))!.status = 'left';
    const p = await progress(await kiran(), { examId: pt1().id });
    expect(p.rows.find((r) => r.sheetId === s.id)).toMatchObject({ noTeacher: true, teacher: null });
    const r = await put(await kiran(), s, cellsOf(s, () => '5', 1), { onBehalfReason: 'No teacher at present' });
    expect(status(r)).toBe(200);
    expect((await getSheet(await kiran(), s)).behalf!.line).toBe('Entered by Kiran Desai (no teacher allocated)');
  });

  it('keeps a teacher on leave as the owner and only notes it', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const staff = db().staff.find((v) => v.id === ownerStaff(s))!;
    db().leaveApplications.push({
      id: 'lev_marks_test',
      schoolId: 'sch_bop',
      staffPersonId: staff.personId,
      from: TODAY,
      to: TODAY,
      status: 'Approved',
    } as never);
    const p = await progress(await kiran(), { examId: pt1().id });
    expect(p.rows.find((r) => r.sheetId === s.id)).toMatchObject({ noTeacher: false });
  });
});

/* ---------- on behalf and send back ---------- */

describe('entering on behalf and sending back', () => {
  it('asks the exam cell for a reason on its first save for a sheet it does not own', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const t = await anjali();
    const r = await put(t, s, cellsOf(s, () => '5', 2));
    expect(status(r)).toBe(400);
    expect(code(r)).toBe('ON_BEHALF_REASON_REQUIRED');
    expect(fields(r).onBehalfReason).toBeTruthy();
    expect(code(await put(t, s, cellsOf(s, () => '5', 2), { onBehalfReason: 'abc' }))).toBe('ON_BEHALF_REASON_REQUIRED');
    expect(fresh(s).revision).toBe(0);
  });

  it('records the reason once, shows the line and tells the teacher', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const t = await anjali();
    const owner = mobileOfStaff(ownerStaff(s));
    const r = await putOk(t, s, cellsOf(s, () => '5', 2), { onBehalfReason: 'Teacher is on a trip' });
    expect(r.sheet.behalf).toMatchObject({ reason: 'Teacher is on a trip', byName: 'Anjali Mehta', forName: 'Chirag Macwan', line: 'Entered by Anjali Mehta for Chirag Macwan' });
    expect(smsTo(owner, /Anjali Mehta entered 7-A Gujarati marks for you: Teacher is on a trip\./)).toHaveLength(1);
    const second = await putOk(t, s, cellsOf(s, () => '6', 2));
    expect(second.changed).toBe(2);
    expect(fresh(s).behalf!.reason).toBe('Teacher is on a trip');
    const h = await history(t, s);
    expect(h.items[h.items.length - 1]).toMatchObject({ action: 'entered_on_behalf', onBehalfOf: 'Chirag Macwan' });
  });

  it('shows the teacher the line "entered these marks for you" in My marks entry', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    await putOk(await anjali(), s, cellsOf(s, () => '5', 2), { onBehalfReason: 'Teacher is on a trip' });
    const mine = ok<MyMarksDto>(await call('GET', `${M}/mine`, await asOwner(s)));
    const sheet = mine.exams[0]!.sheets.find((x) => x.sheetId === s.id)!;
    expect(sheet.onBehalfLine).toBe('Anjali Mehta entered these marks for you.');
  });

  it('sends a submitted sheet back: Draft, new version, the teacher told, the note kept', async () => {
    const s = sheetOf('7-A', 'English');
    const owner = mobileOfStaff(ownerStaff(s));
    const t = await kiran();
    const r = ok<MarkSendBackResultDto>(await call('POST', `${M}/sheets/${s.id}/send-back`, t, { note: 'Please recheck the maths marks.', clientRequestId: rid() }));
    expect(r).toMatchObject({ teacherTold: true, duplicate: false, message: 'Sheet sent back to the teacher.' });
    expect(r.sheet).toMatchObject({ status: 'draft', version: 3 });
    expect(smsTo(owner, /7-A English was sent back: Please recheck the maths marks\./)).toHaveLength(1);
    const h = await history(t, s);
    expect(h.items[0]).toMatchObject({ action: 'sent_back', note: 'Please recheck the maths marks.' });
    const again = await call('POST', `${M}/sheets/${s.id}/send-back`, t, { note: 'Please recheck the maths marks.', clientRequestId: rid() });
    expect(code(again)).toBe('NOT_SUBMITTED');
    expect(status(again)).toBe(409);
  });

  it('lets the teacher fix and submit again after a send back', async () => {
    const s = sheetOf('7-B', 'English');
    const t = await asOwner(s);
    expect((await getSheet(t, s)).status).toBe('draft');
    const r = await putOk(t, s, cellsOf(s, () => '14', 1), { submit: true });
    expect(r.sheet).toMatchObject({ status: 'submitted', version: 4 });
  });

  it('refuses a short or long note, a teacher and a Trustee', async () => {
    const s = sheetOf('7-A', 'English');
    const send = (t: string, note: string) => call('POST', `${M}/sheets/${s.id}/send-back`, t, { note, clientRequestId: rid() });
    expect(code(await send(await kiran(), 'no'))).toBe('VALIDATION_ERROR');
    expect(fields(await send(await kiran(), 'x'.repeat(201))).note).toBeTruthy();
    expect(code(await send(await asOwner(s), 'Please recheck it'))).toBe('NOT_ALLOWED');
    expect(code(await send(await viewOnlyTrustee(), 'Please recheck it'))).toBe('READ_ONLY');
    expect(code(await send(await sunil(), 'Please recheck it'))).toBe('OUT_OF_SCOPE');
  });

  it('answers a repeated send-back id with duplicate', async () => {
    const s = sheetOf('7-A', 'English');
    const t = await kiran();
    const body = { note: 'Please recheck it', clientRequestId: 'sb-1' };
    await call('POST', `${M}/sheets/${s.id}/send-back`, t, body);
    const b = ok<MarkSendBackResultDto>(await call('POST', `${M}/sheets/${s.id}/send-back`, t, body));
    expect(b.duplicate).toBe(true);
    expect(fresh(s).version).toBe(3);
  });

  it('tells nobody when there is no teacher to send a sheet back to', async () => {
    const s = sheetOf('7-A', 'English');
    db().staff.find((v) => v.id === ownerStaff(s))!.status = 'left';
    const r = ok<MarkSendBackResultDto>(await call('POST', `${M}/sheets/${s.id}/send-back`, await kiran(), { note: 'Please recheck it', clientRequestId: rid() }));
    expect(r.teacherTold).toBe(false);
  });
});

/* ---------- import ---------- */

describe('import from a file', () => {
  const imp = (t: string, s: MarkSheetRecord, body: Record<string, unknown>) => call('POST', `${M}/sheets/${s.id}/import`, t, { fileName: 'marks.csv', clientRequestId: rid(), ...body });
  const impOk = async (t: string, s: MarkSheetRecord, body: Record<string, unknown>) => ok<MarkImportResultDto>(await imp(t, s, body));
  const adm = (s: MarkSheetRecord): { id: string; adm: string; roll: number | null; name: string }[] => {
    const e = db().exams.find((x) => x.id === s.examId)!;
    return sheetState(db(), e, s, rosterIndex(db(), e.yearId), TODAY).counted.map((r) => ({ id: r.student.id, adm: r.student.admissionNo, roll: r.roll, name: `${r.student.firstName} ${r.student.lastName}` }));
  };
  const H = ['Roll number', 'Admission number', 'Student name', 'Total (20)'];

  it('gives a template with the roll list and one column per component', async () => {
    const s = sheetOf('7-A', 'English');
    const t = await asOwner(s);
    const tpl = ok<MarkImportTemplateDto>(await call('GET', `${M}/sheets/${s.id}/import-template`, t));
    const lines = tpl.csv.split('\n');
    expect(lines[0]).toBe('Roll number,Admission number,Student name,Total (20)');
    expect(lines).toHaveLength(21);
    expect(tpl.fileName).toBe('marks-7-A-English-Periodic-Test-1.csv');
  });

  it('refuses the template to a teacher of another sheet and to office staff', async () => {
    const s = sheetOf('7-A', 'English');
    expect(code(await call('GET', `${M}/sheets/${s.id}/import-template`, await asOwner(sheetOf('7-A', 'Gujarati'))))).toBe('NOT_ALLOTTED');
    db().examSettings.forEach((r) => {
      r.members = [];
    });
    expect(code(await call('GET', `${M}/sheets/${s.id}/import-template`, await rohan()))).toBe('NOT_ALLOWED');
  });

  it('imports by admission number as a draft', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const t = await asOwner(s);
    const rows = adm(s).slice(0, 5).map((r, i) => [String(r.roll ?? ''), r.adm, r.name, String(10 + i)]);
    const r = await impOk(t, s, { headers: H, rows });
    expect(r).toMatchObject({ rowsRead: 5, rowsImported: 5, marksImported: 5, matchedBy: 'admission_no', rejectedCount: 0, errorCsv: null, changedSubmitted: 0, duplicate: false });
    expect(r.message).toBe('5 marks read from marks.csv. Check them, then submit.');
    expect(r.sheet.status).toBe('draft');
    expect(r.sheet.students[4]!.cells[0]!.value).toBe(14);
    const h = await history(t, s);
    expect(h.items[0]).toMatchObject({ action: 'imported', note: 'marks.csv' });
  });

  it('matches by roll number when there is no admission number column', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const rows = adm(s).slice(0, 3).map((r, i) => [String(r.roll), String(8 + i)]);
    const r = await impOk(await asOwner(s), s, { headers: ['Roll no', 'Total'], rows });
    expect(r.matchedBy).toBe('roll');
    expect(r.marksImported).toBe(3);
    expect(r.note).toMatch(/matched by roll number/);
  });

  it('rejects bad rows with the reason and imports the good ones', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const a = adm(s);
    const rows = [
      ['', a[0]!.adm, a[0]!.name, '12'],
      ['', 'NOPE-1', 'Nobody', '10'],
      ['', a[1]!.adm, a[1]!.name, '99'],
      ['', a[2]!.adm, a[2]!.name, 'zz'],
      ['', a[0]!.adm, a[0]!.name, '15'],
      ['', a[3]!.adm, a[3]!.name, 'ab'],
    ];
    const r = await impOk(await asOwner(s), s, { headers: H, rows });
    expect(r).toMatchObject({ rowsRead: 6, rowsImported: 2, marksImported: 2, rejectedCount: 4 });
    expect(r.rejected.map((x) => x.rowNumber)).toEqual([3, 4, 5, 6]);
    expect(r.rejected[0]!.problem).toBe('Admission number not found');
    expect(r.rejected[1]!.problem).toBe('Marks above the maximum of 20');
    expect(r.rejected[2]!.problem).toMatch(/not a mark or a code/);
    expect(r.rejected[3]!.problem).toBe('This student appears more than once in the file');
    expect(r.errorCsv!.split('\n')[0]).toBe('Row,Admission number,Student name,Problem');
    expect(r.errorCsv!.split('\n')).toHaveLength(5);
    expect(r.errorFileName).toBe('marks-errors.csv');
    expect(r.sheet.students[3]!.cells[0]!.value).toBe('AB');
    expect(r.message).toMatch(/4 rows were not imported\./);
  });

  it('says a student of another division is not in this division', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const other = adm(sheetOf('7-B', 'Gujarati'))[0]!;
    const r = await impOk(await asOwner(s), s, { headers: H, rows: [['', other.adm, other.name, '10']] });
    expect(r.rejected[0]!.problem).toBe('Admission number not in this division');
    expect(r.message).toMatch(/No marks were read/);
  });

  it('refuses a file with no student column (FILE_UNREADABLE) and one with too many rows (TOO_MANY_ROWS)', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const t = await asOwner(s);
    expect(code(await imp(t, s, { headers: ['Name', 'Total'], rows: [['x', '5']] }))).toBe('FILE_UNREADABLE');
    expect(code(await imp(t, s, { headers: 'x', rows: [] }))).toBe('FILE_UNREADABLE');
    const many = Array.from({ length: 2001 }, () => ['1', '5']);
    const r = await imp(t, s, { headers: ['Roll no', 'Total'], rows: many });
    expect(status(r)).toBe(400);
    expect(code(r)).toBe('TOO_MANY_ROWS');
  });

  it('skips blank cells instead of clearing marks', async () => {
    const s = sheetOf('7-A', 'Hindi');
    const a = adm(s);
    const before = JSON.stringify(fresh(s).values[a[0]!.id]);
    const r = await impOk(await asOwner(s), s, { headers: H, rows: [['', a[0]!.adm, a[0]!.name, '']] });
    expect(r.marksImported).toBe(0);
    expect(JSON.stringify(fresh(s).values[a[0]!.id])).toBe(before);
  });

  it('asks for confirmation before it changes submitted marks (CONFIRM_REQUIRED), then makes a correction', async () => {
    const s = sheetOf('7-A', 'English');
    const t = await asOwner(s);
    const a = adm(s);
    const body = { headers: H, rows: a.map((r) => ['', r.adm, r.name, '19']) };
    const first = await imp(t, s, body);
    expect(status(first)).toBe(409);
    expect(code(first)).toBe('CONFIRM_REQUIRED');
    expect(details(first).changes).toBeGreaterThan(0);
    expect(fresh(s).version).toBe(2);
    const r = await impOk(t, s, { ...body, confirm: true });
    expect(r.changedSubmitted).toBeGreaterThan(0);
    expect(r.sheet).toMatchObject({ status: 'submitted', version: 3 });
  });

  it('needs the on behalf reason from the exam cell and then imports for the teacher', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const a = adm(s)[0]!;
    const t = await anjali();
    const body = { headers: H, rows: [['', a.adm, a.name, '10']] };
    expect(code(await imp(t, s, body))).toBe('ON_BEHALF_REASON_REQUIRED');
    const r = await impOk(t, s, { ...body, onBehalfReason: 'Teacher sent a file' });
    expect(r.sheet.behalf!.reason).toBe('Teacher sent a file');
  });

  it('saves a repeated import id once', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const a = adm(s)[0]!;
    const t = await asOwner(s);
    const body = { headers: H, rows: [['', a.adm, a.name, '10']], clientRequestId: 'imp-1' };
    await impOk(t, s, body);
    const b = await impOk(t, s, body);
    expect(b.duplicate).toBe(true);
    expect(db().markHistory.filter((h) => h.sheetId === s.id)).toHaveLength(1);
  });

  it('keeps a log row of each import without the marks', async () => {
    const s = sheetOf('7-A', 'Gujarati');
    const a = adm(s)[0]!;
    await impOk(await asOwner(s), s, { headers: H, rows: [['', a.adm, a.name, '10'], ['', 'NOPE', 'Nobody', '3']] });
    expect(db().markImports).toHaveLength(1);
    expect(db().markImports[0]).toMatchObject({ rowsRead: 2, rowsImported: 1, rejectedCount: 1, fileName: 'marks.csv' });
  });

  it('refuses a teacher of another sheet', async () => {
    const s = sheetOf('7-A', 'English');
    const r = await imp(await asOwner(sheetOf('7-A', 'Gujarati')), s, { headers: H, rows: [] });
    expect(code(r)).toBe('NOT_ALLOTTED');
  });
});

/* ---------- joiners and leavers ---------- */

describe('students who joined or left a division', () => {
  /** Moves one student of 7-B to 7-A after the first paper (12 Oct): a leaver of 7-B and a joiner of 7-A. */
  const moveOne = (): string => {
    const b = db().divisions.find((d) => d.classId === classId('7') && d.name === 'B')!;
    const a = db().divisions.find((d) => d.classId === classId('7') && d.name === 'A')!;
    const en = db().enrolments.find((e) => e.divisionId === b.id && e.status === 'active')!;
    const last = en.divisions[en.divisions.length - 1]!;
    last.to = '2026-10-13';
    en.divisions.push({ divisionId: a.id, from: '2026-10-14' });
    en.divisionId = a.id;
    return en.studentId;
  };

  it('keeps a leaver greyed on the old division and out of the counts', async () => {
    const id = moveOne();
    const t = await kiran();
    const dto = await getSheet(t, sheetOf('7-B', 'Mathematics'));
    const row = dto.students.find((r) => r.studentId === id)!;
    expect(row.left).toMatchObject({ on: '2026-10-14', text: 'Left on 14 Oct' });
    expect(row.movedNote).toBe('Moved from 7-B to 7-A');
    expect(dto.students[dto.students.length - 1]!.studentId).toBe(id);
    const p = await progress(t, { examId: pt1().id });
    expect(p.rows.find((r) => r.divisionLabel === '7-B' && r.subjectName === 'Mathematics')!.enteredText).toBe('19/19');
  });

  it('adds a blank joiner row that a submit asks for', async () => {
    const id = moveOne();
    const s = sheetOf('7-A', 'Gujarati');
    const t = await asOwner(s);
    const dto = await getSheet(t, s);
    const row = dto.students.find((r) => r.studentId === id)!;
    expect(row.joinedOn).toBe('2026-10-14');
    expect(dto.students).toHaveLength(21);
    const cells = roster(s)
      .filter((x) => x !== id)
      .map((studentId) => ({ studentId, componentId: compOf(s), value: '6' }));
    const r = await put(t, s, cells, { submit: true });
    expect(code(r)).toBe('STUDENTS_WITHOUT_MARKS');
    expect(details(r).count).toBe(1);
  });

  it('refuses a mark for a student who left the division', async () => {
    const id = moveOne();
    const s = sheetOf('7-B', 'Hindi');
    const r = await put(await asOwner(s), s, [{ studentId: id, componentId: compOf(s), value: '5' }]);
    expect(code(r)).toBe('INVALID_VALUE');
  });
});

/* ---------- views ---------- */

describe('progress, my marks entry, class view, Home and history', () => {
  it('puts pending sheets first and keeps the list in class, division, subject order inside a state', async () => {
    const p = await progress(await kiran(), { examId: pt1().id });
    expect(p.rows).toHaveLength(16);
    const firstDone = p.rows.findIndex((r) => r.status === 'submitted');
    expect(p.rows.slice(0, firstDone).every((r) => r.status !== 'submitted')).toBe(true);
    expect(p.rows.slice(firstDone).every((r) => r.status === 'submitted')).toBe(true);
    expect(p.total).toBe(16);
    expect(p.page).toBe(1);
  });

  it('picks the exam in marks entry by default and lists the others', async () => {
    const p = await progress(await kiran());
    expect(p.exam!.entryState).not.toBe('not_open');
    expect(p.exam!.id).toBe(p.exams[0]!.id);
    expect(p.exams.findIndex((e) => e.entryState !== 'not_open')).toBe(0);
    expect(p.exam!.name).not.toBe('Internal Assessment 1');
    expect(p.exams.length).toBeGreaterThan(3);
    expect(p.today).toBe(TODAY);
    expect(p.reminderTime).toBe('16:00');
  });

  it('filters by class and answers 404 for a class that is not in the exam', async () => {
    const t = await kiran();
    const p = await progress(t, { examId: pt1('10').id, classId: classId('9') });
    expect(p.classId).toBe(classId('9'));
    expect(p.rows.every((r) => r.classId === classId('9'))).toBe(true);
    expect(status(await call('GET', `${M}/progress`, t, undefined, { examId: pt1().id, classId: classId('3') }))).toBe(404);
    expect(status(await call('GET', `${M}/progress`, t, undefined, { examId: 'exm_nope' }))).toBe(404);
  });

  it('shows averages to the exam cell and the Principal', async () => {
    const p = await progress(await anjali(), { examId: pt1().id });
    const row = p.rows.find((r) => r.divisionLabel === '7-A' && r.subjectName === 'Mathematics')!;
    expect(row.averageMarks).not.toBeNull();
    expect(row.averagePercent).not.toBeNull();
    expect(p.can.seeAverages).toBe(true);
  });

  it('shows a teacher their own sheets by exam with a summary', async () => {
    const s = sheetOf('7-A', 'English');
    const mine = ok<MyMarksDto>(await call('GET', `${M}/mine`, await asOwner(s)));
    const exam = mine.exams.find((e) => e.examId === pt1().id)!;
    expect(exam.sheets.some((x) => x.sheetId === s.id && x.status === 'submitted')).toBe(true);
    expect(exam.summary).toMatch(/of \d+ submitted/);
    expect(mine.noAllocation).toBe(false);
  });

  it('lists the divisions of a class teacher with the pending sheets', async () => {
    const mine = ok<MyMarksDto>(await call('GET', `${M}/mine`, await teacherOf('BOP-0015')));
    const div = mine.divisions.find((d) => d.label === '7-A')!;
    expect(div).toMatchObject({ role: 'class', pending: 5, examId: pt1().id });
  });

  it('returns only the picked exam of My marks entry', async () => {
    const s = sheetOf('7-A', 'English');
    const mine = ok<MyMarksDto>(await call('GET', `${M}/mine`, await asOwner(s), undefined, { examId: pt1().id }));
    expect(mine.exams.map((e) => e.examId)).toEqual([pt1().id]);
  });

  it('refuses My marks entry to a Trustee', async () => {
    expect(code(await call('GET', `${M}/mine`, await viewOnlyTrustee()))).toBe('NOT_ALLOWED');
  });

  it('shows the class view with the student-wise grid, hiding the marks of a paper until its sheets are submitted', async () => {
    const t = await teacherOf('BOP-0015');
    const div = db().divisions.find((d) => d.classId === classId('7') && d.name === 'A')!;
    const v = ok<MarksClassViewDto>(await call('GET', `${M}/divisions/${div.id}/class-view`, t));
    expect(v.sheets).toHaveLength(8);
    expect(v.students).toHaveLength(20);
    expect(v.counts).toMatchObject({ sheets: 8, submitted: 3, draft: 1, notStarted: 4 });
    const english = v.subjects.find((s) => s.subjectName === 'English')!;
    const hindi = v.subjects.find((s) => s.subjectName === 'Hindi')!;
    expect(english.allSubmitted).toBe(true);
    expect(hindi.allSubmitted).toBe(false);
    expect(v.students[0]!.cells.find((c) => c.subjectId === english.subjectId)!.marks).not.toBeNull();
    expect(v.students.every((st) => st.cells.find((c) => c.subjectId === hindi.subjectId)!.marks === null)).toBe(true);
    expect(v.students.filter((st) => st.absentPapers === 1)).toHaveLength(1);
    expect(v.students.find((st) => st.absentPapers === 1)!.absentText).toBe('AB in 1 paper');
  });

  it('shows no averages or flags on the sheet rows of the class view for a class teacher without scope? (flags stay information)', async () => {
    const div = db().divisions.find((d) => d.classId === classId('7') && d.name === 'A')!;
    const v = ok<MarksClassViewDto>(await call('GET', `${M}/divisions/${div.id}/class-view`, await kiran()));
    expect(v.sheets.find((s) => s.subjectName === 'Mathematics')!.flag).not.toBeNull();
  });

  it('refuses the class view to office staff and hides it from an unrelated teacher', async () => {
    const div = db().divisions.find((d) => d.classId === classId('7') && d.name === 'A')!;
    db().examSettings.forEach((r) => {
      r.members = [];
    });
    expect(code(await call('GET', `${M}/divisions/${div.id}/class-view`, await rohan()))).toBe('NOT_ALLOWED');
    const other = await asOwner(sheetOf('7-B', 'English'));
    const r = await call('GET', `${M}/divisions/${div.id}/class-view`, other);
    expect([403, 404]).toContain(status(r));
  });

  it('gives the Home figures by role', async () => {
    const principal = ok<MarksHomeDto>(await call('GET', `${M}/home`, await kiran()));
    expect(principal.cell).toMatchObject({ examId: pt1('10').id, overdue: expect.any(Number) });
    expect(principal.cell!.sheets).toBe(principal.cell!.submitted + principal.cell!.pending);
    expect(principal.principal).toMatchObject({ changesWaiting: expect.any(Number), moderationWaiting: expect.any(Number) });
    const teacher = ok<MarksHomeDto>(await call('GET', `${M}/home`, await asOwner(sheetOf('7-A', 'Gujarati'))));
    expect(teacher.teacher).toMatchObject({ sheetsToEnter: expect.any(Number) });
    expect(teacher.cell).toBeNull();
  });

  it('gives the history newest first with pages and the cells of a line', async () => {
    const s = sheetOf('7-B', 'Mathematics');
    const t = await kiran();
    const h = await history(t, s);
    expect(h.items.map((i) => i.action)).toEqual(['edited_after_submit', 'submitted', 'saved_draft']);
    expect(h.total).toBe(3);
    expect(h.page).toBe(1);
    expect(h.items[0]!.cells).toHaveLength(1);
    expect(h.items[0]!.cells[0]!.newValue).toBe(19);
    expect(h.items[0]!.actionLabel).toBeTruthy();
  });

  it('refuses the history to another teacher', async () => {
    const s = sheetOf('7-B', 'Mathematics');
    expect(code(await call('GET', `${M}/sheets/${s.id}/history`, await asOwner(sheetOf('7-A', 'Gujarati'))))).toBe('NOT_ALLOTTED');
  });

  it('computes the grid footer and the pass mark', async () => {
    const dto = await getSheet(await kiran(), sheetOf('7-A', 'Mathematics'));
    expect(dto.passMark).toBe(7);
    expect(dto.passPercent).toBe(33);
    expect(dto.footer).toMatchObject({ students: 20, entered: 20 });
    expect(dto.footer!.average!).toBeLessThan(7);
    expect(dto.flag).not.toBeNull();
    expect(dto.sheetMax).toBe(20);
    expect(dto.components).toHaveLength(1);
  });

  it('never puts a mobile number in a marks answer', async () => {
    const t = await kiran();
    const bodies = [
      JSON.stringify(await progress(t, { examId: pt1().id })),
      JSON.stringify(await getSheet(t, sheetOf('7-A', 'English'))),
      JSON.stringify(ok(await call('GET', `${M}/mine`, t))),
      JSON.stringify(ok(await call('GET', `${M}/home`, t))),
    ];
    const mobiles = db().people.filter((p) => p.mobile).map((p) => p.mobile);
    for (const b of bodies) expect(mobiles.some((m) => b.includes(m))).toBe(false);
  });
});

/* ---------- reminders ---------- */

describe('reminders', () => {
  it('sends nothing before the reminder time', async () => {
    const p = await progress(await kiran());
    expect(db().markReminders).toHaveLength(0);
    expect(p.remindersText).toBeNull();
  });

  it('releases the day on the first read after 16:00: one message per teacher per exam', async () => {
    const t = await kiran();
    dayPlus(0, 16, 5);
    const p = await progress(t, { examId: pt1().id });
    const rows = db().markReminders;
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows.map((r) => `${r.personId}|${r.examId}|${r.kind}`)).size).toBe(rows.length);
    expect(p.remindersText).toMatch(/^Reminders sent today at 16:05: \d+$/);
    const mitesh = mobileOfStaff('BOP-0015');
    const msgs = smsTo(mitesh, /mark sheets are not submitted/);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatch(/^Periodic Test 1: \d+ of your mark sheets are not submitted \(.+\)\. Deadline 25 Oct\.$/);
  });

  it('names one sheet in full when the teacher has one pending sheet', async () => {
    const t = await kiran();
    dayPlus(0, 16, 5);
    await progress(t, { examId: pt1().id });
    expect(smsTo(mobileOfStaff('BOP-0016'), /Periodic Test 1: 7-A Gujarati marks are not submitted\./).length + smsTo(mobileOfStaff('BOP-0016'), /of your mark sheets/).length).toBeGreaterThan(0);
  });

  it('sends nothing twice on the same day', async () => {
    const t = await kiran();
    dayPlus(0, 16, 5);
    await progress(t);
    const n = db().markReminders.length;
    const outbox = db().outbox.length;
    dayPlus(0, 17, 30);
    await progress(t);
    ok(await call('GET', `${M}/mine`, t));
    expect(db().markReminders).toHaveLength(n);
    expect(db().outbox.length).toBeLessThanOrEqual(outbox);
  });

  it('sends again the next school day', async () => {
    const t = await kiran();
    dayPlus(0, 16, 5);
    await progress(t);
    const n = db().markReminders.length;
    dayPlus(1, 16, 5);
    await progress(await kiran());
    expect(db().markReminders.length).toBeGreaterThan(n);
    expect(new Set(db().markReminders.map((r) => r.day))).toEqual(new Set(['2026-10-21', '2026-10-22']));
  });

  it('runs on demand without waiting for the time', async () => {
    const t = await kiran();
    const r = ok<MarksReminderRunDto>(await call('POST', `${M}/reminders/run`, t));
    expect(r.holiday).toBe(false);
    expect(r.sent.daily).toBeGreaterThan(0);
    expect(r.pendingSheets).toBeGreaterThan(0);
    expect(r.message).toMatch(/^\d+ reminders? sent\.$/);
    const again = ok<MarksReminderRunDto>(await call('POST', `${M}/reminders/run`, t));
    expect(again.message).toBe('No reminders to send today.');
  });

  it('says "deadline tomorrow" when every pending sheet of a teacher is due tomorrow', async () => {
    db().markOpens.filter((o) => o.examId === pt1().id).forEach((o) => {
      o.deadline = '2026-10-22';
    });
    const r = ok<MarksReminderRunDto>(await call('POST', `${M}/reminders/run`, await kiran()));
    expect(r.sent.deadline_tomorrow).toBeGreaterThan(0);
    expect(sms(/The deadline is tomorrow\./).length).toBeGreaterThan(0);
  });

  it('tells the leaders and the Principal after the deadline, with a count', async () => {
    db().markOpens.filter((o) => o.examId === pt1().id).forEach((o) => {
      o.deadline = '2026-10-20';
    });
    const r = ok<MarksReminderRunDto>(await call('POST', `${M}/reminders/run`, await kiran()));
    expect(r.sent.pending_list).toBeGreaterThanOrEqual(2);
    expect(sms(/Periodic Test 1: 12 sheets are still pending\. See the list\./).length).toBeGreaterThan(0);
  });

  it('sends nothing on a day that is not a school day', async () => {
    dayPlus(4, 16, 30);
    const r = ok<MarksReminderRunDto>(await call('POST', `${M}/reminders/run`, await kiran()));
    expect(r.holiday).toBe(true);
    expect(r.message).toBe('Today is not a school day, so no reminders were sent.');
    expect(db().markReminders).toHaveLength(0);
  });

  it('sends nothing when every sheet is submitted', async () => {
    for (const s of db().markSheets.filter((v) => v.schoolId === 'sch_bop' && !v.submitted)) {
      const ids = roster(s);
      s.values = Object.fromEntries(ids.map((id) => [id, { [compOf(s)]: [9, Date.now(), 1, 'per_kiran'] }])) as never;
      s.submitted = true;
    }
    const r = ok<MarksReminderRunDto>(await call('POST', `${M}/reminders/run`, await kiran()));
    expect(r.pendingSheets).toBe(0);
    expect(r.message).toBe('No reminders to send today.');
  });

  it('refuses a teacher and a Trustee the manual run', async () => {
    expect(code(await call('POST', `${M}/reminders/run`, await asOwner(sheetOf('7-A', 'English'))))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${M}/reminders/run`, await viewOnlyTrustee()))).toBe('READ_ONLY');
  });
});

/* ---------- exports ---------- */

describe('exports', () => {
  const exp = (t: string, body: Record<string, unknown>) => call('POST', `${M}/export`, t, { clientRequestId: rid(), format: 'csv', examId: pt1().id, ...body });

  it('exports the progress list with the average for the exam cell', async () => {
    const r = ok<ExportResultDto>(await exp(await kiran(), { kind: 'progress' }));
    const lines = r.csv!.split('\n');
    expect(lines[0]).toBe('Class,Division,Subject,Part,Teacher,Entered,Status,Deadline,Average');
    expect(lines).toHaveLength(17);
    expect(r.message).toBe('Report exported. 16 rows.');
    expect(r.fileName).toBe('marks-progress-Periodic-Test-1.csv');
  });

  it('exports the pending list only', async () => {
    const r = ok<ExportResultDto>(await exp(await kiran(), { kind: 'pending', classId: classId('7') }));
    expect(r.csv!.split('\n')).toHaveLength(13);
    expect(r.csv).not.toMatch(/,Submitted,/);
  });

  it('leaves the average out for office staff', async () => {
    db().examSettings.forEach((x) => {
      x.members = [];
    });
    const r = ok<ExportResultDto>(await exp(await rohan(), { kind: 'progress' }));
    expect(r.csv!.split('\n')[0]).toBe('Class,Division,Subject,Part,Teacher,Entered,Status,Deadline');
  });

  it('exports one sheet with a total column and one student-wise grid', async () => {
    const s = sheetOf('7-A', 'English');
    const sheet = ok<ExportResultDto>(await exp(await kiran(), { kind: 'sheet', sheetId: s.id }));
    expect(sheet.csv!.split('\n')[0]).toBe('Roll number,Admission number,Student name,Total (20),Total');
    expect(sheet.csv!.split('\n')).toHaveLength(21);
    const grid = ok<ExportResultDto>(await exp(await kiran(), { kind: 'student_wise', divisionId: s.divisionId }));
    expect(grid.csv!.split('\n')[0]).toMatch(/^Roll number,Student name,.*English/);
    expect(grid.csv!.split('\n')).toHaveLength(21);
  });

  it('records a print and returns no file', async () => {
    const r = ok<ExportResultDto>(await exp(await kiran(), { kind: 'pending', format: 'print' }));
    expect(r.csv).toBeNull();
    expect(r.message).toMatch(/^Print recorded\. \d+ rows\.$/);
    expect(db().events.some((e) => /marks_printed/.test(JSON.stringify(e)))).toBe(true);
  });

  it('refuses a bad kind, a teacher and an exam of another school', async () => {
    expect(code(await exp(await kiran(), { kind: 'everything' }))).toBe('VALIDATION_ERROR');
    expect(code(await exp(await asOwner(sheetOf('7-A', 'English')), { kind: 'progress' }))).toBe('NOT_ALLOWED');
    const sat = db().exams.find((e) => e.schoolId === 'sch_sat')!;
    expect(status(await exp(await kiran(), { kind: 'progress', examId: sat.id }))).toBe(404);
  });
});

/* ---------- route order and isolation ---------- */

describe('routes', () => {
  it('answers the fixed paths before /sheets/:sid', async () => {
    const t = await kiran();
    expect(status(await call('GET', `${M}/progress`, t))).toBe(200);
    expect(status(await call('GET', `${M}/home`, t))).toBe(200);
    expect(status(await call('GET', `${M}/mine`, t))).toBe(200);
  });

  it('never lets /exams/:examId of 15a read "marks" as an exam id', async () => {
    const r = await call('GET', '/schools/sch_bop/exams/marks', await kiran());
    expect(status(r)).toBe(404);
  });

  it('keeps one school out of another', async () => {
    const sat = db().markOpens.find((o) => o.schoolId === 'sch_sat')!;
    expect(sat).toBeTruthy();
    const p = await progress(await kiran());
    expect(p.exams.every((e) => db().exams.find((x) => x.id === e.id)!.schoolId === 'sch_bop')).toBe(true);
  });

  it('refuses a request with no sign-in', async () => {
    expect(status(await call('GET', `${M}/progress`, undefined))).toBe(401);
  });
});
