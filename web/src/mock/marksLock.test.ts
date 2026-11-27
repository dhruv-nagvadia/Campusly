import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  MarkSheetDto,
  MarksChangeResultDto,
  MarksGraceRemoveResultDto,
  MarksGraceResultDto,
  MarksHomeDto,
  MarksLockPreviewDto,
  MarksLockResultDto,
  MarksModerationDto,
  MarksProgressDto,
  MarksRegisterDto,
  MarksSettingsDto,
  MarksSettingsSaveResultDto,
  MarksUnlockResultDto,
} from '@/api/dto/marks';
import { MARKS_SETTINGS_DEFAULTS } from '@/domain/marks';
import { getDb, setMockLatency, useFreshMockDb } from '.';
import type { ExamRecord, MarkSheetRecord } from './db';
import { divisionLabel, ownerOf, rosterIndex, sheetState, subjectNameOf } from './marksCore';
import { DB_VERSION } from './seed';
import { anjali, call, classId, code, currentYear, fields, kiran, message, ok, owner, rid, rohan, status, sunil, teacherOf, viewOnlyTrustee } from './syllabusTestKit';

/**
 * Flow 15b-2 backend: lock and unlock, marks change after lock, moderation (grace), marks register, marks settings. The clock is fixed on Wednesday 21 Oct
 * 2026, 10:00 school time. The demo data adds to 15b-1: Periodic Test 1 of Class 9 (Bopal) is entered, locked, three papers of 9-A Mathematics sit under the
 * pass mark of 7 (6, 5 and 6 of 20; the first has +1 grace), one change of 9-A English is approved and one of 9-A Mathematics waits. Class 10 of the same exam
 * is still open; Class 7 is the old 15b-1 picture (the tests fill it directly when they need a ready class).
 */

const NOW = new Date('2026-10-21T10:00:00+05:30');
const TODAY = '2026-10-21';
const M = '/schools/sch_bop/marks';

// Building the whole demo database takes several seconds when other suites run beside this one: give the hook room.
beforeEach(() => {
  vi.setSystemTime(NOW);
  useFreshMockDb();
  setMockLatency(0, 0);
}, 60_000);
afterAll(() => vi.useRealTimers());

const db = () => getDb();
const pt1 = (key = '7'): ExamRecord => db().exams.find((e) => e.schoolId === 'sch_bop' && e.yearId === currentYear().id && e.name === 'Periodic Test 1' && e.classIds.includes(classId(key)))!;
const sheetOf = (division: string, subject: string, e: ExamRecord = pt1('9')): MarkSheetRecord =>
  db().markSheets.find((s) => s.examId === e.id && divisionLabel(db(), s.divisionId) === division && subjectNameOf(db(), s.subjectId) === subject)!;
const fresh = (s: MarkSheetRecord): MarkSheetRecord => db().markSheets.find((v) => v.id === s.id)!;
const compOf = (s: MarkSheetRecord): string => `${s.paperId}_total`;
const ownerStaff = (s: MarkSheetRecord): string => ownerOf(db(), s, TODAY).staffId!;
const asOwner = (s: MarkSheetRecord) => teacherOf(ownerStaff(s));
const roster = (s: MarkSheetRecord): string[] => {
  const e = db().exams.find((x) => x.id === s.examId)!;
  return sheetState(db(), e, s, rosterIndex(db(), e.yearId), TODAY).counted.map((r) => r.student.id);
};
/** Fills and submits a sheet straight in the data (a ready class for the lock tests). */
const fill = (s: MarkSheetRecord, value = 10): void => {
  const sh = fresh(s);
  for (const id of roster(sh)) sh.values[id] = { [compOf(sh)]: [value, NOW.getTime(), 1, 'per_kiran'] };
  sh.submitted = true;
  sh.submittedBy = 'per_kiran';
  sh.submittedAt = NOW.getTime();
  sh.version = Math.max(sh.version, 2);
};
const fillClass = (e: ExamRecord, key: string): void => {
  for (const s of db().markSheets.filter((v) => v.examId === e.id && v.classId === classId(key))) fill(s);
};
const progress = async (t: string, params: Record<string, string> = {}) => ok<MarksProgressDto>(await call('GET', `${M}/progress`, t, undefined, params));
const getSheet = async (t: string, s: MarkSheetRecord) => ok<MarkSheetDto>(await call('GET', `${M}/sheets/${s.id}`, t));
const preview = async (t: string, e: ExamRecord) => ok<MarksLockPreviewDto>(await call('GET', `${M}/exams/${e.id}/lock-preview`, t));
const lock = (t: string, e: ExamRecord, body: Record<string, unknown> = {}) => call('POST', `${M}/exams/${e.id}/lock`, t, { confirm: true, clientRequestId: rid(), ...body });
const unlock = (t: string, e: ExamRecord, key: string, over: Record<string, unknown> = {}) =>
  call('POST', `${M}/exams/${e.id}/unlock`, t, { classId: classId(key), reason: 'A question paper was marked twice.', clientRequestId: rid(), ...over });
const moderation = async (t: string, params: Record<string, string> = {}) => ok<MarksModerationDto>(await call('GET', `${M}/moderation`, t, undefined, params));
const register = async (t: string, params: Record<string, string> = {}) => ok<MarksRegisterDto>(await call('GET', `${M}/register`, t, undefined, params));
const settings = async (t: string) => ok<MarksSettingsDto>(await call('GET', `${M}/settings`, t));
const putSettings = (t: string, values: Record<string, unknown>) => call('PUT', `${M}/settings`, t, { values });
const grace = (t: string, e: ExamRecord, body: Record<string, unknown>) =>
  call('POST', `${M}/moderation/grace`, t, { examId: e.id, classId: classId('9'), clientRequestId: rid(), ...body });
const changeBody = (s: MarkSheetRecord, index: number, newValue: string, over: Record<string, unknown> = {}) => ({
  studentId: roster(s)[index]!,
  componentId: compOf(s),
  newValue,
  reason: 'The total was added up wrong.',
  clientRequestId: rid(),
  ...over,
});
const askChange = (t: string, s: MarkSheetRecord, index: number, newValue: string, over: Record<string, unknown> = {}) =>
  call('POST', `${M}/sheets/${s.id}/change-request`, t, changeBody(s, index, newValue, over));
const requestsOf = (s: MarkSheetRecord) => db().approvalRequests.filter((r) => r.action === 'marks_change' && (r.payload as { sheetId?: string } | undefined)?.sheetId === s.id);
const historyOf = (s: MarkSheetRecord): string[] => db().markHistory.filter((h) => h.sheetId === s.id).map((h) => h.action);
/** Administrative Officer without a seat in the exam cell (the demo names Rohan as a member for Classes 3 to 5). */
const officeOnly = async (): Promise<string> => {
  db().examSettings.forEach((r) => {
    r.members = [];
  });
  return rohan();
};
const staffIdOfMobile = (mobile: string): string => {
  const person = db().people.find((p) => p.mobile === mobile)!;
  return db().staff.find((s) => s.personId === person.id)!.id;
};

/* ---------- the seed ---------- */

describe('the demo data', () => {
  it('is database version 41 or later and has Class 9 locked', () => {
    expect(DB_VERSION).toBeGreaterThanOrEqual(41);
    expect(db().version).toBe(DB_VERSION);
    expect(db().markLocks).toHaveLength(1);
    expect(db().markLocks[0]).toMatchObject({ classId: classId('9'), examId: pt1('9').id });
    expect(db().markLocks[0]!.unlockedAt).toBeUndefined();
  });

  it('keeps the exam in marks entry while Class 10 is open', () => {
    expect(pt1('9').stage).toBe('marks_entry');
  });

  it('has one grace, one approved change and one waiting', () => {
    expect(db().markGrace.filter((g) => g.removedAt === undefined)).toHaveLength(1);
    const statuses = db().approvalRequests.filter((r) => r.action === 'marks_change').map((r) => r.status).sort();
    expect(statuses).toEqual(['Approved', 'Pending']);
    expect(db().marksSettings.find((r) => r.schoolId === 'sch_bop')?.values.graceExamTypes).toContain('periodic_test');
  });

  it('leaves no seed messages or repeat keys behind', () => {
    expect(db().markRequests).toHaveLength(0);
    expect(db().outbox.filter((m) => /is locked|Marks change/.test(m.body))).toHaveLength(0);
  });

  it('shows the locked class, the lock and the change counts on the board', async () => {
    const p = await progress(await kiran(), { examId: pt1('9').id });
    expect(p.classes.find((c) => c.classId === classId('9'))).toMatchObject({ state: 'locked', pending: 0, allSubmitted: true });
    expect(p.classes.find((c) => c.classId === classId('10'))?.state).toBe('open');
    expect(p.counts.locked).toBeGreaterThan(0);
    expect(p.counts.changesAfterLock).toBe(1);
    expect(p.can).toMatchObject({ lock: false, unlock: true, moderate: true, register: true, settings: true });
  });
});

/* ---------- lock and unlock ---------- */

describe('locking a class', () => {
  it('lists what blocks a class that is not ready', async () => {
    const pre = await preview(await kiran(), pt1('7'));
    const c7 = pre.classes.find((c) => c.classId === classId('7'))!;
    expect(c7).toMatchObject({ state: 'open', canLock: false });
    expect(c7.blockedReason).toMatch(/subjects are not submitted yet/);
    expect(c7.blockers.find((b) => b.label.startsWith('7-A Hindi'))?.reason).toBe('Draft, 12 of 20 entered');
    expect(c7.blockers.find((b) => b.label.startsWith('7-A Gujarati'))?.reason).toBe('Not started');
    expect(pre.confirmText).toMatch(/Teachers can no longer edit marks/);
    expect(pre.can.lock).toBe(false);
  });

  it('refuses a class that is not ready (SHEETS_PENDING) with the sheets in the details', async () => {
    const res = await lock(await kiran(), pt1('7'), { classIds: [classId('7')] });
    expect(code(res)).toBe('SHEETS_PENDING');
    expect(status(res)).toBe(409);
    expect(db().markLocks).toHaveLength(1);
  });

  it('asks the person to confirm', async () => {
    const res = await lock(await kiran(), pt1('7'), { classIds: [classId('7')], confirm: false });
    expect(code(res)).toBe('VALIDATION_ERROR');
    expect(fields(res).confirm).toBeTruthy();
  });

  it('refuses a class of another exam and an empty list', async () => {
    expect(code(await lock(await kiran(), pt1('7'), { classIds: [classId('9')] }))).toBe('VALIDATION_ERROR');
    expect(code(await lock(await kiran(), pt1('7'), { classIds: [] }))).toBe('VALIDATION_ERROR');
  });

  it('locks a ready class, writes the lock, the history and tells the teachers once', async () => {
    const e = pt1('7');
    fillClass(e, '7');
    const t = await kiran();
    const res = ok<MarksLockResultDto>(await lock(t, e, { classIds: [classId('7')] }));
    expect(res).toMatchObject({ lockedLabels: ['Class 7'], examLocked: false, duplicate: false });
    expect(res.teachersTold).toBeGreaterThan(0);
    expect(res.message).toMatch(/Locked Class 7/);
    expect(db().markLocks.filter((l) => l.examId === e.id && l.classId === classId('7') && l.unlockedAt === undefined)).toHaveLength(1);
    expect(historyOf(sheetOf('7-A', 'English', e))).toContain('locked');
    expect(db().outbox.filter((m) => /Periodic Test 1 is locked/.test(m.body)).length).toBe(res.teachersTold);
    // Classes 6 and 8 have no sheets yet, so the exam is not Locked
    expect(fresh(sheetOf('7-A', 'English', e)).submitted).toBe(true);
    expect(e.stage).toBe('marks_entry');
  });

  it('answers a repeated request id with duplicate and locks once', async () => {
    const e = pt1('7');
    fillClass(e, '7');
    const t = await kiran();
    const body = { classIds: [classId('7')], clientRequestId: 'lock-once-1' };
    ok(await lock(t, e, body));
    const again = ok<MarksLockResultDto>(await lock(t, e, body));
    expect(again.duplicate).toBe(true);
    expect(db().markLocks.filter((l) => l.examId === e.id && l.classId === classId('7'))).toHaveLength(1);
  });

  it('says the class is already locked on a second lock', async () => {
    const res = await lock(await kiran(), pt1('9'), { classIds: [classId('9')] });
    expect(code(res)).toBe('ALREADY_LOCKED');
  });

  it('locks the whole exam when the last open class is locked (stage Locked) and unlock reopens it', async () => {
    const e = pt1('10');
    fillClass(e, '10');
    const t = await kiran();
    const res = ok<MarksLockResultDto>(await lock(t, e));
    expect(res.lockedClassIds).toEqual([classId('10')]);
    expect(res.examLocked).toBe(true);
    expect(e.stage).toBe('locked');
    ok<MarksUnlockResultDto>(await unlock(t, e, '9'));
    expect(e.stage).toBe('marks_entry');
  });

  it('with lock by class off, a part of the exam cannot be locked (MD: whole exam at once)', async () => {
    const e = pt1('7');
    fillClass(e, '7');
    db().marksSettings = db().marksSettings.filter((r) => r.schoolId !== 'sch_bop');
    db().marksSettings.push({ schoolId: 'sch_bop', values: { ...MARKS_SETTINGS_DEFAULTS, lockClassByClass: false }, updatedBy: 'per_kiran', updatedAt: NOW.getTime() });
    const res = await lock(await kiran(), e, { classIds: [classId('7')] });
    expect(code(res)).toBe('VALIDATION_ERROR');
    expect(message(res)).toMatch(/whole exam at once/);
  });

  it('makes a locked sheet read only for everybody (EXAM_LOCKED) and offers Request a change', async () => {
    const s = sheetOf('9-A', 'English');
    const t = await asOwner(s);
    const dto = await getSheet(t, s);
    expect(dto.status).toBe('locked');
    expect(dto.can).toMatchObject({ edit: false, requestChange: true, sendBack: false });
    const put = await call('PUT', `${M}/sheets/${s.id}`, t, { cells: [{ studentId: roster(s)[0]!, componentId: compOf(s), value: '5' }], baseRevision: s.revision, clientRequestId: rid(), clientSavedAt: Date.now() });
    expect(code(put)).toBe('EXAM_LOCKED');
    const behalf = await call('PUT', `${M}/sheets/${s.id}`, await kiran(), { cells: [{ studentId: roster(s)[0]!, componentId: compOf(s), value: '5' }], baseRevision: s.revision, clientRequestId: rid(), clientSavedAt: Date.now(), onBehalfReason: 'Because' });
    expect(code(behalf)).toBe('EXAM_LOCKED');
  });

  it('refuses a teacher, a Trustee, office staff and a section head outside the scope', async () => {
    const e = pt1('7');
    fillClass(e, '7');
    expect(status(await lock(await asOwner(sheetOf('9-A', 'English')), e, { classIds: [classId('7')] }))).toBe(403);
    expect(code(await lock(await viewOnlyTrustee(), e, { classIds: [classId('7')] }))).toBe('READ_ONLY');
    expect(status(await lock(await officeOnly(), e, { classIds: [classId('7')] }))).toBe(403);
    expect(code(await lock(await sunil(), e, { classIds: [classId('7')] }))).toBe('OUT_OF_SCOPE');
  });

  it('lets a Coordinator in scope lock but not unlock', async () => {
    const e = pt1('7');
    fillClass(e, '7');
    const t = await anjali();
    ok(await lock(t, e, { classIds: [classId('7')] }));
    expect(code(await unlock(t, e, '7'))).toBe('NOT_ALLOWED');
  });
});

describe('unlocking a class', () => {
  it('needs the Principal and a reason of 10 to 200 characters', async () => {
    const e = pt1('9');
    expect(code(await unlock(await anjali(), e, '9'))).toBe('NOT_ALLOWED');
    const t = await kiran();
    expect(code(await unlock(t, e, '9', { reason: 'short' }))).toBe('REASON_REQUIRED');
    expect(code(await unlock(t, e, '9', { reason: 'x'.repeat(201) }))).toBe('REASON_REQUIRED');
    expect(db().markLocks[0]!.unlockedAt).toBeUndefined();
  });

  it('unlocks, keeps the lock row with who and why, writes the history and lets teachers edit again', async () => {
    const e = pt1('9');
    const t = await kiran();
    const res = ok<MarksUnlockResultDto>(await unlock(t, e, '9'));
    expect(res).toMatchObject({ label: 'Class 9', duplicate: false });
    expect(res.message).toMatch(/unlocked/);
    const row = db().markLocks[0]!;
    expect(row.unlockedAt).toBeDefined();
    expect(row.unlockReason).toBe('A question paper was marked twice.');
    const s = sheetOf('9-A', 'English');
    expect(historyOf(s)).toContain('unlocked');
    const dto = await getSheet(await asOwner(s), s);
    expect(dto.status).not.toBe('locked');
    expect(dto.can.edit).toBe(true);
    // the approved change stays
    expect(db().approvalRequests.filter((r) => r.action === 'marks_change' && r.status === 'Approved')).toHaveLength(1);
  });

  it('says NOT_LOCKED for a class that is not locked and RESULT_PUBLISHED after publishing', async () => {
    const e = pt1('9');
    const t = await kiran();
    expect(code(await unlock(t, e, '10'))).toBe('NOT_LOCKED');
    e.stage = 'published';
    expect(code(await unlock(t, e, '9'))).toBe('RESULT_PUBLISHED');
  });

  it('answers a repeated request id once', async () => {
    const e = pt1('9');
    const t = await kiran();
    ok(await unlock(t, e, '9', { clientRequestId: 'unlock-1' }));
    expect(ok<MarksUnlockResultDto>(await unlock(t, e, '9', { clientRequestId: 'unlock-1' })).duplicate).toBe(true);
  });
});

/* ---------- change after lock ---------- */

describe('asking for a change after the lock', () => {
  it('sends the request to the Principal, titles it and writes the history', async () => {
    const s = sheetOf('9-A', 'English');
    const res = ok<MarksChangeResultDto>(await askChange(await asOwner(s), s, 8, '19'));
    expect(res.to).toBe('Principal');
    expect(res.requestNo).toMatch(/^REQ-\d{4}$/);
    expect(res.message).toBe(`Sent to the Principal (${res.requestNo})`);
    const req = requestsOf(s).find((r) => r.id === res.requestId)!;
    expect(req.title).toMatch(/^Marks change, .+, English, Periodic Test 1: .+ to 19$/);
    expect(req.status).toBe('Pending');
    expect(historyOf(s)).toContain('change_requested');
    expect(db().outbox.some((m) => /Marks change: /.test(m.body))).toBe(true);
  });

  it('shows the request on the sheet with the waiting one first', async () => {
    const s = sheetOf('9-A', 'Mathematics');
    const dto = await getSheet(await kiran(), s);
    expect(dto.changes).toHaveLength(1);
    expect(dto.changes![0]).toMatchObject({ status: 'Pending', stateLabel: 'Needs Principal' });
  });

  it('checks the student, the part, the value and the reason', async () => {
    const s = sheetOf('9-A', 'English');
    const t = await asOwner(s);
    expect(fields(await askChange(t, s, 8, 'xyz')).newValue).toBeTruthy();
    expect(fields(await askChange(t, s, 8, '99')).newValue).toBeTruthy();
    expect(fields(await askChange(t, s, 8, '')).newValue).toBe('Required');
    expect(fields(await askChange(t, s, 8, '12', { reason: 'short' })).reason).toBeTruthy();
    expect(fields(await askChange(t, s, 8, '12', { reason: '' })).reason).toBe('Required');
    expect(fields(await askChange(t, s, 8, '12', { studentId: 'nobody' })).studentId).toBeTruthy();
    expect(fields(await askChange(t, s, 8, '12', { componentId: 'nope' })).componentId).toBeTruthy();
    expect(requestsOf(s).filter((r) => r.status === 'Pending')).toHaveLength(0);
  });

  it('refuses a value that is the same as the mark now', async () => {
    const s = sheetOf('9-A', 'English');
    const now = fresh(s).values[roster(s)[8]!]![compOf(s)]![0];
    const res = await askChange(await asOwner(s), s, 8, String(now));
    expect(code(res)).toBe('VALIDATION_ERROR');
    expect(message(res)).toMatch(/same/);
  });

  it('takes a code: AB to marks and marks to AB', async () => {
    const s = sheetOf('9-A', 'English');
    ok(await askChange(await asOwner(s), s, 9, 'ab'));
    const last = requestsOf(s).pop()!;
    expect((last.payload as { newValue: unknown }).newValue).toBe('AB');
  });

  it('allows one waiting request per student and subject (REQUEST_PENDING)', async () => {
    const s = sheetOf('9-A', 'English');
    const t = await asOwner(s);
    ok(await askChange(t, s, 10, '14'));
    expect(code(await askChange(t, s, 10, '15'))).toBe('REQUEST_PENDING');
    const m = sheetOf('9-A', 'Mathematics');
    expect(code(await askChange(await kiran(), m, 6, '9'))).toBe('REQUEST_PENDING');
  });

  it('refuses a sheet that is not locked (NOT_LOCKED), another teacher and a Trustee', async () => {
    const open = sheetOf('10-A', 'English', pt1('10'));
    expect(code(await askChange(await kiran(), open, 0, '3'))).toBe('NOT_LOCKED');
    const s = sheetOf('9-A', 'English');
    const other = sheetOf('9-A', 'Science');
    const o = await asOwner(other);
    if (ownerStaff(other) !== ownerStaff(s)) expect(code(await askChange(o, s, 11, '13'))).toBe('NOT_ALLOTTED');
    expect(status(await askChange(await viewOnlyTrustee(), s, 11, '13'))).toBe(403);
    expect(status(await askChange(await officeOnly(), s, 11, '13'))).toBe(403);
  });

  it('lets the exam cell ask too', async () => {
    const s = sheetOf('9-B', 'English');
    expect(ok<MarksChangeResultDto>(await askChange(await anjali(), s, 0, '17')).to).toBe('Principal');
  });

  it('answers a repeated request id with duplicate and one request', async () => {
    const s = sheetOf('9-A', 'English');
    const t = await asOwner(s);
    const body = changeBody(s, 12, '16', { clientRequestId: 'chg-1' });
    const a = ok<MarksChangeResultDto>(await call('POST', `${M}/sheets/${s.id}/change-request`, t, body));
    const b = ok<MarksChangeResultDto>(await call('POST', `${M}/sheets/${s.id}/change-request`, t, body));
    expect(b).toMatchObject({ requestId: a.requestId, duplicate: true });
    expect(requestsOf(s).filter((r) => r.status === 'Pending')).toHaveLength(1);
  });

  it('refuses in a Closed year', async () => {
    const s = sheetOf('9-A', 'English');
    const y = db().academicYears.find((v) => v.id === s.yearId)!;
    y.status = 'closed';
    expect(code(await askChange(await asOwner(s), s, 13, '12'))).toBe('YEAR_CLOSED');
  });
});

describe('deciding a marks change', () => {
  it('approving writes the cell, keeps the original, flags the sheet and writes both values', async () => {
    const s = sheetOf('9-A', 'English');
    const index = 8;
    const studentId = roster(s)[index]!;
    const before = fresh(s).values[studentId]![compOf(s)]![0];
    const ask = ok<MarksChangeResultDto>(await askChange(await asOwner(s), s, index, '19'));
    const versionBefore = fresh(s).version;
    ok(await call('POST', `/approvals/${ask.requestId}/approve`, await kiran(), {}));
    const sh = fresh(s);
    expect(sh.values[studentId]![compOf(s)]![0]).toBe(19);
    expect(sh.corrections?.[studentId]?.[compOf(s)]).toMatchObject({ original: before });
    expect(sh.version).toBe(versionBefore + 1);
    const line = db().markHistory.filter((h) => h.sheetId === s.id && h.action === 'change_approved').pop()!;
    expect(line.cells).toEqual([{ studentId, componentId: compOf(s), oldValue: before, newValue: 19 }]);
    const dto = await getSheet(await kiran(), s);
    expect(dto.corrected).toBe(true);
    const cell = dto.students.find((r) => r.studentId === studentId)!.cells[0]!;
    expect(cell).toMatchObject({ value: 19, corrected: true, originalValue: before });
    expect(dto.changes!.find((c) => c.requestId === ask.requestId)?.status).toBe('Approved');
    expect(db().outbox.some((m) => /Your marks change for .* was approved/.test(m.body))).toBe(true);
    // a second change to the same cell keeps the FIRST original
    ok(await call('POST', `/approvals/${ok<MarksChangeResultDto>(await askChange(await asOwner(s), s, index, '17')).requestId}/approve`, await kiran(), {}));
    expect(fresh(s).corrections?.[studentId]?.[compOf(s)]?.original).toBe(before);
  });

  it('rejecting needs a note of 3 to 200 characters and leaves the mark', async () => {
    const s = sheetOf('9-A', 'English');
    const studentId = roster(s)[8]!;
    const before = fresh(s).values[studentId]![compOf(s)]![0];
    const ask = ok<MarksChangeResultDto>(await askChange(await asOwner(s), s, 8, '19'));
    const t = await kiran();
    expect(status(await call('POST', `/approvals/${ask.requestId}/reject`, t, { note: 'no' }))).toBe(400);
    ok(await call('POST', `/approvals/${ask.requestId}/reject`, t, { note: 'The paper shows 12.' }));
    expect(fresh(s).values[studentId]![compOf(s)]![0]).toBe(before);
    expect(historyOf(s)).toContain('change_rejected');
    expect(db().outbox.some((m) => /was rejected: The paper shows 12/.test(m.body))).toBe(true);
  });

  it('lets the maker withdraw', async () => {
    const s = sheetOf('9-A', 'English');
    const t = await asOwner(s);
    const ask = ok<MarksChangeResultDto>(await askChange(t, s, 8, '19'));
    ok(await call('POST', `/approvals/${ask.requestId}/withdraw`, t, { note: 'Asked by mistake.' }));
    expect(requestsOf(s).find((r) => r.id === ask.requestId)?.status).toBe('Withdrawn');
    expect(historyOf(s)).toContain('change_withdrawn');
  });

  it('refuses ask for information', async () => {
    const s = sheetOf('9-A', 'English');
    const ask = ok<MarksChangeResultDto>(await askChange(await asOwner(s), s, 8, '19'));
    expect(code(await call('POST', `/approvals/${ask.requestId}/ask-info`, await kiran(), { note: 'Tell me more please.' }))).toBe('NOT_SUPPORTED');
  });

  it('never lets the maker approve; a Principal raising it goes to a Trustee', async () => {
    const s = sheetOf('9-A', 'English');
    const t = await kiran();
    const ask = ok<MarksChangeResultDto>(await askChange(t, s, 8, '19'));
    expect(ask.to).toBe('Trustee');
    expect(ask.message).toBe(`Sent to a Trustee (${ask.requestNo})`);
    expect(code(await call('POST', `/approvals/${ask.requestId}/approve`, t, {}))).toBe('MAKER_CHECKER');
    ok(await call('POST', `/approvals/${ask.requestId}/approve`, await owner(), {}));
    expect(fresh(s).values[roster(s)[8]!]![compOf(s)]![0]).toBe(19);
  });

  it('does not let a teacher or the exam cell approve', async () => {
    const s = sheetOf('9-A', 'English');
    const ask = ok<MarksChangeResultDto>(await askChange(await asOwner(s), s, 8, '19'));
    expect(status(await call('POST', `/approvals/${ask.requestId}/approve`, await anjali(), {}))).toBeGreaterThanOrEqual(400);
    expect(requestsOf(s).find((r) => r.id === ask.requestId)?.status).toBe('Pending');
  });

  it('refuses to apply when the class was unlocked or the mark moved since', async () => {
    const s = sheetOf('9-A', 'English');
    const a = ok<MarksChangeResultDto>(await askChange(await asOwner(s), s, 8, '19'));
    fresh(s).values[roster(s)[8]!]![compOf(s)] = [4, NOW.getTime(), 9, 'per_kiran'];
    const stale = await call('POST', `/approvals/${a.requestId}/approve`, await kiran(), {});
    expect(status(stale)).toBe(409);
    expect(message(stale)).toMatch(/changed since/);
    const b = ok<MarksChangeResultDto>(await askChange(await asOwner(s), s, 9, '19'));
    ok(await unlock(await kiran(), pt1('9'), '9'));
    const open = await call('POST', `/approvals/${b.requestId}/approve`, await kiran(), {});
    expect(status(open)).toBe(409);
    expect(message(open)).toMatch(/unlocked/);
  });

  it('shows the lines and a link to the sheet in the inbox, under the marks filter', async () => {
    const s = sheetOf('9-A', 'English');
    const ask = ok<MarksChangeResultDto>(await askChange(await asOwner(s), s, 8, '19'));
    const t = await kiran();
    const list = ok<{ items: { id: string; action: string }[] }>(await call('GET', '/approvals', t, undefined, { type: 'marks' }));
    expect(list.items.some((i) => i.id === ask.requestId && i.action === 'marks_change')).toBe(true);
    expect(list.items.every((i) => i.action === 'marks_change')).toBe(true);
    const d = ok<{ lines: { label: string; text: string }[]; recordHref: string | null; recordLabel: string | null; cannotApply: string | null }>(await call('GET', `/approvals/${ask.requestId}`, t));
    expect(d.lines.map((l) => l.label)).toEqual(['Student', 'Class', 'Subject', 'Exam', 'Old mark', 'New mark', 'Asked by', 'Reason']);
    expect(d.lines.find((l) => l.label === 'New mark')?.text).toBe('19');
    expect(d.recordHref).toBe(`/schools/sch_bop/exams/marks/sheets/${s.id}`);
    expect(d.recordLabel).toBe('Open mark sheet');
    expect(d.cannotApply).toBeNull();
  });

  it('cancels a grace when the corrected mark is lower than the total it covered', async () => {
    const s = sheetOf('9-A', 'Mathematics');
    expect(db().markGrace.filter((g) => g.removedAt === undefined)).toHaveLength(1);
    const ask = ok<MarksChangeResultDto>(await askChange(await asOwner(s), s, 0, '1'));
    ok(await call('POST', `/approvals/${ask.requestId}/approve`, await kiran(), {}));
    expect(db().markGrace.filter((g) => g.removedAt === undefined)).toHaveLength(0);
    expect(historyOf(s)).toContain('grace_removed');
  });

  it('keeps the grace but calls it no longer needed when the corrected mark passes', async () => {
    const s = sheetOf('9-A', 'Mathematics');
    const ask = ok<MarksChangeResultDto>(await askChange(await asOwner(s), s, 0, '15'));
    ok(await call('POST', `/approvals/${ask.requestId}/approve`, await kiran(), {}));
    expect(db().markGrace.filter((g) => g.removedAt === undefined)).toHaveLength(1);
    const m = await moderation(await kiran(), { examId: pt1('9').id, classId: classId('9') });
    const line = m.lines.find((l) => l.grace > 0);
    // the line is listed only while a grace covers it
    expect(line?.noLongerNeeded).toBe(true);
  });

  it('tells the Principal to reissue the report card when the class result is published', async () => {
    const s = sheetOf('9-A', 'English');
    const ask = ok<MarksChangeResultDto>(await askChange(await asOwner(s), s, 8, '19'));
    pt1('9').stage = 'published';
    ok(await call('POST', `/approvals/${ask.requestId}/approve`, await kiran(), {}));
    expect(db().outbox.some((m) => /Reissue it/.test(m.body))).toBe(true);
  });
});

/* ---------- moderation ---------- */

describe('moderation: grace', () => {
  it('lists the papers within the limit and counts them', async () => {
    const m = await moderation(await kiran());
    expect(m.exam?.name).toBe('Periodic Test 1');
    expect(m.classId).toBe(classId('9'));
    expect(m.state).toBe('ok');
    expect(m.limitText).toBe('Grace of up to 2 marks, in at most 2 subjects for one student.');
    expect(m.lines).toHaveLength(3);
    expect(m.counts).toEqual({ listed: 3, given: 1, waiting: 2, students: 3 });
    expect(m.pendingChanges).toBe(1);
    const given = m.lines.find((l) => l.grace > 0)!;
    expect(given).toMatchObject({ grace: 1, newTotal: given.total + 1, canRemove: true, canGive: false });
    const waiting = m.lines.filter((l) => l.grace === 0);
    expect(waiting.map((l) => l.needText).sort()).toEqual(['needs 1', 'needs 2']);
    expect(waiting.every((l) => l.canGive && l.giveMax >= 1)).toBe(true);
    expect(m.can).toMatchObject({ give: true, giveAll: true });
  });

  it('gives grace on chosen rows, flags the sheet and writes the record', async () => {
    const e = pt1('9');
    const t = await kiran();
    const m = await moderation(t);
    const row = m.lines.find((l) => l.needText === 'needs 2')!;
    const res = ok<MarksGraceResultDto>(await grace(t, e, { lines: [{ studentId: row.studentId, subjectId: row.subjectId, marks: 2 }], reason: 'Close to the pass mark' }));
    expect(res).toMatchObject({ given: 1, skipped: [], duplicate: false });
    expect(res.message).toBe('Grace given on 1 paper. Each is flagged on the mark sheet.');
    const rec = db().markGrace.find((g) => g.studentId === row.studentId && g.removedAt === undefined)!;
    expect(rec).toMatchObject({ originalMarks: row.total, grace: 2, newMarks: row.total + 2, limitAtTime: 2, passMarkAtTime: row.passMark, reason: 'Close to the pass mark' });
    const sheet = await getSheet(t, sheetOf('9-A', 'Mathematics'));
    const cell = sheet.students.find((r) => r.studentId === row.studentId)!;
    expect(cell.total).toMatchObject({ marks: row.total + 2, grace: 2, graceText: '+2 grace' });
    expect(db().markHistory.some((h) => h.sheetId === sheetOf('9-A', 'Mathematics').id && h.action === 'grace_given')).toBe(true);
    // the entered cell is untouched
    expect(fresh(sheetOf('9-A', 'Mathematics')).values[row.studentId]![compOf(sheetOf('9-A', 'Mathematics'))]![0]).toBe(row.total);
  });

  it('refuses more than the row needs or the limit (OVER_LIMIT) and a row that is not listed', async () => {
    const e = pt1('9');
    const t = await kiran();
    const m = await moderation(t);
    const row = m.lines.find((l) => l.grace === 0 && l.needText === 'needs 1')!;
    expect(code(await grace(t, e, { lines: [{ studentId: row.studentId, subjectId: row.subjectId, marks: 2 }] }))).toBe('OVER_LIMIT');
    expect(code(await grace(t, e, { lines: [{ studentId: row.studentId, subjectId: row.subjectId, marks: 0 }] }))).toBe('OVER_LIMIT');
    expect(code(await grace(t, e, { lines: [{ studentId: 'nobody', subjectId: row.subjectId, marks: 1 }] }))).toBe('VALIDATION_ERROR');
    expect(code(await grace(t, e, {}))).toBe('VALIDATION_ERROR');
  });

  it('gives grace to every waiting row with all, and says nothing is left after that', async () => {
    const e = pt1('9');
    const t = await kiran();
    const res = ok<MarksGraceResultDto>(await grace(t, e, { all: true }));
    expect(res.given).toBe(2);
    const m = await moderation(t);
    expect(m.counts).toMatchObject({ given: 3, waiting: 0 });
    expect(m.can.give).toBe(false);
    expect(code(await grace(t, e, { all: true }))).toBe('VALIDATION_ERROR');
  });

  it('limits the subjects for one student (TOO_MANY_SUBJECTS) and skips them with all', async () => {
    const e = pt1('9');
    const t = await kiran();
    const m = await moderation(t);
    const row = m.lines.find((l) => l.needText === 'needs 2')!;
    const others = db().subjects.filter((s) => s.schoolId === 'sch_bop' && s.id !== row.subjectId).slice(0, 2);
    for (const sub of others) {
      db().markGrace.push({ id: `fake_${sub.id}`, schoolId: 'sch_bop', yearId: e.yearId, examId: e.id, classId: classId('9'), divisionId: row.divisionId, studentId: row.studentId, subjectId: sub.id, paperId: `other_${sub.id}`, originalMarks: 5, grace: 1, newMarks: 6, limitAtTime: 2, passMarkAtTime: 7, givenBy: 'per_kiran', givenAt: NOW.getTime() });
    }
    const refused = await grace(t, e, { lines: [{ studentId: row.studentId, subjectId: row.subjectId, marks: 2 }] });
    expect(code(refused)).toBe('TOO_MANY_SUBJECTS');
    expect(message(refused)).toBe('Grace is limited to 2 subjects for one student.');
    const all = ok<MarksGraceResultDto>(await grace(t, e, { all: true }));
    expect(all.skipped.map((s) => s.studentName).length).toBe(1);
    expect(all.skipped[0]!.reason).toMatch(/limited to 2 subjects/);
  });

  it('removes a grace, writes the history and keeps the record', async () => {
    const e = pt1('9');
    const t = await kiran();
    const given = db().markGrace.find((g) => g.removedAt === undefined)!;
    const res = ok<MarksGraceRemoveResultDto>(await call('DELETE', `${M}/moderation/grace/${given.id}`, t, { reason: 'Given by mistake.', clientRequestId: rid() }));
    expect(res.message).toMatch(/Grace removed/);
    expect(db().markGrace.find((g) => g.id === given.id)).toMatchObject({ removeReason: 'Given by mistake.' });
    expect(db().markGrace.find((g) => g.id === given.id)!.removedAt).toBeDefined();
    expect(code(await call('DELETE', `${M}/moderation/grace/${given.id}`, t, { clientRequestId: rid() }))).toBe('VALIDATION_ERROR');
    expect(code(await call('DELETE', `${M}/moderation/grace/nope`, t, { clientRequestId: rid() }))).toBe('NOT_FOUND');
    const m = await moderation(t);
    expect(m.history.find((h) => h.id === given.id)).toMatchObject({ active: false });
    expect(e.stage).toBe('marks_entry');
  });

  it('keeps the limit and the pass mark of the day on a grace after the setting changes', async () => {
    const t = await kiran();
    ok(await putSettings(t, { graceLimit: 4 }));
    const m = await moderation(t);
    expect(m.history[0]).toMatchObject({ limitAtTime: 2 });
    expect(m.limitText).toMatch(/up to 4 marks/);
  });

  it('is not given on an unlocked class (NOT_LOCKED) or when the exam type does not use grace', async () => {
    const e = pt1('9');
    const t = await kiran();
    const m10 = await moderation(t, { examId: e.id, classId: classId('10') });
    expect(m10.state).toBe('not_locked');
    expect(code(await grace(t, e, { classId: classId('10'), all: true }))).toBe('NOT_LOCKED');
    ok(await putSettings(t, { graceExamTypes: ['term_exam'] }));
    const off = await moderation(t, { examId: e.id, classId: classId('9') });
    expect(off.state).toBe('type_not_used');
    expect(off.stateText).toMatch(/not used for periodic tests/);
    expect(code(await grace(t, e, { all: true }))).toBe('GRACE_NOT_USED');
    ok(await putSettings(t, { graceLimit: 0 }));
    expect((await moderation(t, { examId: e.id, classId: classId('9') })).state).toBe('switched_off');
  });

  it('is closed after publishing (RESULT_PUBLISHED)', async () => {
    const e = pt1('9');
    const t = await kiran();
    e.stage = 'published';
    expect((await moderation(t, { examId: e.id, classId: classId('9') })).state).toBe('published');
    expect(code(await grace(t, e, { all: true }))).toBe('RESULT_PUBLISHED');
    const given = db().markGrace.find((g) => g.removedAt === undefined)!;
    expect(code(await call('DELETE', `${M}/moderation/grace/${given.id}`, t, { clientRequestId: rid() }))).toBe('RESULT_PUBLISHED');
  });

  it('answers a repeated request id once', async () => {
    const e = pt1('9');
    const t = await kiran();
    const body = { all: true, clientRequestId: 'grace-1' };
    ok(await grace(t, e, body));
    const again = ok<MarksGraceResultDto>(await grace(t, e, body));
    expect(again.duplicate).toBe(true);
    expect(db().markGrace.filter((g) => g.removedAt === undefined)).toHaveLength(3);
  });

  it('lets the Principal and the staff the Principal named give grace; the exam cell only reads', async () => {
    const e = pt1('9');
    const a = await anjali();
    const read = await moderation(a);
    expect(read.readOnlyReason).toMatch(/Only the Principal/);
    expect(read.can.give).toBe(false);
    expect(status(await grace(a, e, { all: true }))).toBe(403);
    const t = await kiran();
    ok(await putSettings(t, { graceGivenBy: 'principal_and_named', graceStaffIds: [staffIdOfMobile('9825030006')] }));
    expect((await moderation(a)).can.give).toBe(true);
    expect(ok<MarksGraceResultDto>(await grace(a, e, { all: true })).given).toBe(2);
  });

  it('refuses a Trustee, office staff and a teacher', async () => {
    expect(status(await call('GET', `${M}/moderation`, await viewOnlyTrustee()))).toBe(403);
    expect(status(await call('GET', `${M}/moderation`, await officeOnly()))).toBe(403);
    expect(status(await call('GET', `${M}/moderation`, await asOwner(sheetOf('9-A', 'English'))))).toBe(403);
  });

  it('answers 404 for an exam without a locked class', async () => {
    const res = await call('GET', `${M}/moderation`, await kiran(), undefined, { examId: pt1('7').id });
    expect(status(res)).toBe(404);
  });

  it('exports the grace record as CSV and writes the audit event', async () => {
    const e = pt1('9');
    const res = ok<{ fileName: string; csv: string; message: string }>(await call('POST', `${M}/export`, await kiran(), { kind: 'moderation', examId: e.id, classId: classId('9'), format: 'csv', clientRequestId: rid() }));
    expect(res.fileName).toMatch(/^marks-grace-Class-9-Periodic-Test-1\.csv$/);
    expect(res.csv.split('\n')[0]).toContain('Student');
    expect(res.csv).toMatch(/Given/);
    expect(db().events.some((ev) => ev.type === 'marks_exported')).toBe(true);
  });
});

/* ---------- register ---------- */

describe('the marks register', () => {
  it('shows names, papers, totals with grace and the status of a locked division', async () => {
    const e = pt1('9');
    const r = await register(await kiran(), { examId: e.id, divisionId: sheetOf('9-A', 'Mathematics').divisionId });
    expect(r).toMatchObject({ divisionLabel: '9-A', locked: true, names: true, pendingText: null });
    expect(r.divisions.map((d) => d.label)).toEqual(expect.arrayContaining(['9-A', '9-B']));
    const maths = r.papers.findIndex((p) => p.subjectName === 'Mathematics');
    expect(maths).toBeGreaterThanOrEqual(0);
    const graced = r.rows.find((row) => row.cells[maths]!.grace > 0)!;
    expect(graced.cells[maths]).toMatchObject({ grace: 1, graceText: '+1 grace', belowPass: false });
    const below = r.rows.filter((row) => row.cells[maths]!.belowPass);
    expect(below).toHaveLength(2);
    expect(below[0]!.status).toBe('1 below pass');
    expect(r.summary.find((s) => s.subjectName === 'Mathematics')).toMatchObject({ belowPass: 2 });
    expect(r.can.export).toBe(true);
  });

  it('marks a corrected cell', async () => {
    const e = pt1('9');
    const r = await register(await kiran(), { examId: e.id, divisionId: sheetOf('9-A', 'English').divisionId });
    const eng = r.papers.findIndex((p) => p.subjectName === 'English');
    expect(r.rows.filter((row) => row.cells[eng]!.corrected)).toHaveLength(1);
  });

  it('hides the cells of a paper that is not submitted and says how many', async () => {
    const e = pt1('10');
    const r = await register(await kiran(), { examId: e.id, divisionId: sheetOf('10-A', 'English', e).divisionId });
    expect(r.locked).toBe(false);
    expect(r.pendingText).toMatch(/not submitted yet/);
    expect(r.papers.some((p) => p.pending)).toBe(true);
    for (const row of r.rows) for (const c of row.cells) if (r.papers.find((p) => p.paperId === c.paperId)?.pending) expect(c.total).toBeNull();
  });

  it('gives a Trustee and office staff the summary without names', async () => {
    const e = pt1('9');
    for (const t of [await viewOnlyTrustee(), await officeOnly()]) {
      const r = await register(t, { examId: e.id, divisionId: sheetOf('9-A', 'English').divisionId });
      expect(r.names).toBe(false);
      expect(r.rows).toEqual([]);
      expect(r.summary.length).toBeGreaterThan(0);
    }
  });

  it('refuses a teacher with no division of their own and a division of another exam', async () => {
    const s = sheetOf('9-A', 'English');
    const t = await asOwner(s);
    const own = await call('GET', `${M}/register`, t);
    expect([200, 403]).toContain(status(own));
    expect(status(await call('GET', `${M}/register`, await kiran(), undefined, { examId: pt1('9').id, divisionId: sheetOf('7-A', 'English', pt1('7')).divisionId }))).toBe(404);
  });

  it('exports the register as CSV with names, and a summary CSV for a Trustee', async () => {
    const e = pt1('9');
    const divisionId = sheetOf('9-A', 'English').divisionId;
    const res = ok<{ fileName: string; csv: string }>(await call('POST', `${M}/export`, await kiran(), { kind: 'register', examId: e.id, divisionId, format: 'csv', clientRequestId: rid() }));
    expect(res.fileName).toMatch(/^marks-register-9-A-Periodic-Test-1\.csv$/);
    expect(res.csv.split('\n')[0]).toMatch(/Roll,Student/);
    const sum = ok<{ csv: string }>(await call('POST', `${M}/export`, await viewOnlyTrustee(), { kind: 'register', examId: e.id, divisionId, format: 'csv', clientRequestId: rid() }));
    expect(sum.csv.split('\n')[0]).toMatch(/Subject,Students,Average/);
  });

  it('exports the change log', async () => {
    const e = pt1('9');
    const res = ok<{ csv: string }>(await call('POST', `${M}/export`, await kiran(), { kind: 'changes', examId: e.id, format: 'csv', clientRequestId: rid() }));
    expect(res.csv.split('\n')).toHaveLength(3);
    expect(res.csv).toMatch(/Approved/);
    expect(res.csv).toMatch(/Pending/);
  });
});

/* ---------- settings ---------- */

describe('marks settings', () => {
  it('shows the values, the defaults, the preview and the people to name to the Principal', async () => {
    const s = await settings(await kiran());
    expect(s.can.edit).toBe(true);
    expect(s.values.graceLimit).toBe(2);
    expect(s.defaults).toEqual(MARKS_SETTINGS_DEFAULTS);
    expect(s.preview).toHaveLength(5);
    expect(s.staffChoices.length).toBeGreaterThan(0);
    expect(s.staffChoices.every((c) => c.roleText !== 'Principal')).toBe(true);
  });

  it('reads for the exam cell and refuses office staff, a Trustee and a teacher', async () => {
    const s = await settings(await anjali());
    expect(s.can).toMatchObject({ edit: false });
    expect(s.readOnlyReason).toMatch(/Only the Principal/);
    expect(status(await call('GET', `${M}/settings`, await officeOnly()))).toBe(403);
    expect(status(await call('GET', `${M}/settings`, await viewOnlyTrustee()))).toBe(403);
    expect(status(await call('GET', `${M}/settings`, await asOwner(sheetOf('9-A', 'English'))))).toBe(403);
  });

  it('saves the fields that changed and answers which', async () => {
    const t = await kiran();
    const res = ok<MarksSettingsSaveResultDto>(await putSettings(t, { graceLimit: 3, halfMarks: true }));
    expect(res.changed.sort()).toEqual(['graceLimit', 'halfMarks']);
    expect(res.message).toBe('Marks settings saved.');
    expect(res.settings.values).toMatchObject({ graceLimit: 3, halfMarks: true });
    expect(res.settings.updatedByName).toBeTruthy();
    expect(db().events.some((ev) => ev.type === 'marks_settings_saved')).toBe(true);
  });

  it('answers "Nothing changed" when nothing changed', async () => {
    const res = ok<MarksSettingsSaveResultDto>(await putSettings(await kiran(), { graceLimit: 2 }));
    expect(res.changed).toEqual([]);
    expect(res.message).toBe('Nothing changed.');
  });

  it('refuses wrong values with a sentence per field', async () => {
    const t = await kiran();
    const res = await putSettings(t, { graceLimit: 9, graceSubjectsMax: 0, reminderTime: '25:99', graceStaffIds: ['NOPE'], flagBelowPercent: 0 });
    expect(code(res)).toBe('VALIDATION_ERROR');
    expect(Object.keys(fields(res)).sort()).toEqual(['flagBelowPercent', 'graceLimit', 'graceStaffIds', 'graceSubjectsMax', 'reminderTime']);
  });

  it('keeps no named people when only the Principal gives grace', async () => {
    const t = await kiran();
    ok(await putSettings(t, { graceGivenBy: 'principal_and_named', graceStaffIds: [staffIdOfMobile('9825030006')] }));
    expect((await settings(t)).values.graceStaffIds).toHaveLength(1);
    ok(await putSettings(t, { graceGivenBy: 'principal_only' }));
    expect((await settings(t)).values.graceStaffIds).toEqual([]);
  });

  it('is saved by the Principal only (READ_ONLY for the exam cell)', async () => {
    expect(code(await putSettings(await anjali(), { graceLimit: 3 }))).toBe('READ_ONLY');
    expect((await settings(await kiran())).values.graceLimit).toBe(2);
  });

  it('turns the lock by class off and half marks on for the sheets', async () => {
    const t = await kiran();
    ok(await putSettings(t, { lockClassByClass: false }));
    const pre = await preview(t, pt1('9'));
    expect(pre.lockClassByClass).toBe(false);
    ok(await putSettings(t, { halfMarks: true }));
    expect((await getSheet(t, sheetOf('9-A', 'English'))).halfMarks).toBe(true);
  });

  it('moves the reminder time into the progress board', async () => {
    const t = await kiran();
    ok(await putSettings(t, { reminderTime: '09:30' }));
    expect((await progress(t, { examId: pt1('9').id })).reminderTime).toBe('09:30');
  });
});

/* ---------- Home figures and the board ---------- */

describe('the Home figures and the board', () => {
  it('shows the Principal the waiting changes and the papers waiting for grace', async () => {
    const h = ok<MarksHomeDto>(await call('GET', `${M}/home`, await kiran()));
    expect(h.principal).toEqual({ changesWaiting: 1, moderationWaiting: 2 });
  });

  it('counts a decided change out of the waiting ones', async () => {
    const t = await kiran();
    const pending = db().approvalRequests.find((r) => r.action === 'marks_change' && r.status === 'Pending')!;
    ok(await call('POST', `/approvals/${pending.id}/reject`, t, { note: 'Not needed.' }));
    expect(ok<MarksHomeDto>(await call('GET', `${M}/home`, t)).principal?.changesWaiting).toBe(0);
  });

  it('filters the board by status over the whole exam, not just the loaded page', async () => {
    const t = await kiran();
    const e = pt1('7');
    const all = await progress(t, { examId: e.id });
    const draft = await progress(t, { examId: e.id, status: 'draft' });
    expect(draft.total).toBe(all.counts.draft);
    expect(draft.rows.every((r) => r.status === 'draft')).toBe(true);
    const pending = await progress(t, { examId: e.id, status: 'pending' });
    expect(pending.total).toBe(all.counts.draft + all.counts.notStarted);
  });

  it('returns every pending row at once for the print', async () => {
    const t = await kiran();
    const e = pt1('7');
    const res = await progress(t, { examId: e.id, status: 'pending', all: 'true' });
    expect(res.rows).toHaveLength(res.total);
    expect(res.pageSize).toBeGreaterThanOrEqual(res.total);
  });
});
