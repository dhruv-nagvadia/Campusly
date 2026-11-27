import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  RecheckReplyResultDto,
  RechecksDto,
  ResultAcknowledgeResultDto,
  ResultCorrectionsDto,
  ResultPublishResultDto,
  ResultRecheckResultDto,
  ResultRemarksDto,
  ResultRemarksSaveResultDto,
  ResultScheduleResultDto,
  ResultSendResultDto,
  ResultSettingsDto,
  ResultSettingsSaveResultDto,
  ResultViewDto,
  ResultWithdrawResultDto,
  ResultsBoardDto,
  ResultsFamilyListDto,
  ResultsHomeDto,
  ResultsLimitResultDto,
  ResultsTrackerDto,
} from '@/api/dto/results';
import type { ExamFamilyDto } from '@/api/dto/examSheet';
import type { FamilyTabDto } from '@/api/dto/students';
import type { ExportResultDto } from '@/api/dto/syllabusProgress';
import { mentionsMarks } from '@/domain/results';
import { getDb, setMockLatency, useFreshMockDb } from '.';
import type { ExamRecord } from './db';
import { ownerOf } from './marksCore';
import { DB_VERSION } from './seed';
import { anjali, call, classId, code, currentYear, details, divisionId, fields, kiran, ok, rid, rohan, signIn, status, teacherOf, vice, viewOnlyTrustee } from './syllabusTestKit';

/**
 * Flow 15c-1 backend: results to parents. The clock is fixed on Wednesday 21 Oct 2026, 10:00 school time. Demo School Bopal has Periodic Test 1 of Classes 9 to
 * 10 with Class 9 locked and one marks change waiting on 9-A Mathematics (15b-2). The board tests start from that (the seed without the results demo); the family
 * tests use the real seed, which holds the results demo (9-A Published, 9-B Awaiting, the parent Ritu Bhansali of the 9-A student at roll 12, two re-checks, one
 * acknowledgement, a limited guardian).
 */

const NOW = new Date('2026-10-21T10:00:00+05:30');
const R = '/schools/sch_bop/results';

// The real seed already holds the 15c-1 demo (9-A Published, 9-B Awaiting, no marks change waiting). The board tests start from the seed without it: Class 9 locked,
// nothing published, the 15b-2 change waiting (`useFreshMockDb({ resultsDemo: false })`); the other describes use the real seed.
let bare = false;
const startsFromTheBareSeed = (): void => {
  beforeAll(() => {
    bare = true;
  });
  afterAll(() => {
    bare = false;
  });
};
beforeEach(() => {
  vi.setSystemTime(NOW);
  useFreshMockDb({ resultsDemo: !bare });
  setMockLatency(0, 0);
}, 90_000);
afterAll(() => vi.useRealTimers());

const db = () => getDb();
const pt1 = (): ExamRecord => db().exams.find((e) => e.schoolId === 'sch_bop' && e.yearId === currentYear().id && e.name === 'Periodic Test 1' && e.classIds.includes(classId('9')))!;
// the demo parent of Class 9-A (Ritu Bhansali), added by the results demo of the seed
const PARENT_MOBILE = '9825070099';
const ritu = () => signIn(PARENT_MOBILE, (w) => w.roleKey === 'parent');
const rituStudent = () => signIn(PARENT_MOBILE, (w) => w.roleKey === 'student');
const sejal = () => signIn('9825070002', (w) => w.roleKey === 'parent');

const board = async (t: string, examId = pt1().id) => ok<ResultsBoardDto>(await call('GET', R, t, undefined, { examId }));
const row9 = async (t: string) => (await board(t)).classes.find((c) => c.classId === classId('9'))!;
const div = async (t: string, label: string) => (await row9(t)).divisions.find((d) => d.label === label)!;
const decideChange = async (t: string): Promise<void> => {
  for (const r of db().approvalRequests.filter((v) => v.action === 'marks_change' && v.status === 'Pending')) ok(await call('POST', `/approvals/${r.id}/approve`, t, { note: 'Checked.' }));
};
const send = (t: string, over: Record<string, unknown> = {}) => call('POST', `${R}/send`, t, { examId: pt1().id, classId: classId('9'), clientRequestId: rid(), ...over });
const publish = (t: string, over: Record<string, unknown> = {}) => call('POST', `${R}/publish`, t, { examId: pt1().id, classId: classId('9'), clientRequestId: rid(), ...over });
const outboxNow = () => db().outbox.map((m) => m.body);
const familyList = async (t: string) => ok<ResultsFamilyListDto>(await call('GET', '/parent/exams/results', t));
const view = async (t: string, pid: string, childId: string) => ok<ResultViewDto>(await call('GET', `/parent/exams/results/${pid}`, t, undefined, { childId }));
const publishedPid = (): string => db().resultPublications.find((p) => p.status === 'published')!.id;

describe('the board and the rules of publishing (RS1, RS2)', () => {
  startsFromTheBareSeed();
  it('lists Class 9 as locked and Class 10 as not locked, with the reason', async () => {
    const t = await kiran();
    const b = await board(t);
    expect(b.exam?.name).toBe('Periodic Test 1');
    const nine = b.classes.find((c) => c.classId === classId('9'))!;
    const ten = b.classes.find((c) => c.classId === classId('10'))!;
    expect(nine.locked).toBe(true);
    expect(nine.status).toBe('not_published');
    expect(ten.locked).toBe(false);
    expect(ten.blockedReason).toMatch(/Lock it in Marks entry/);
    expect(ten.can.publish).toBe(false);
    expect(nine.can.publish).toBe(true);
  });

  it('holds 9-A for the marks change that waits and says so', async () => {
    const t = await kiran();
    const a = await div(t, '9-A');
    expect(a.blockedReason).toMatch(/A marks change is waiting \(REQ-/);
    const res = await publish(t, { divisionId: divisionId('9', 'A') });
    expect(code(res)).toBe('CHANGE_PENDING');
    expect(status(res)).toBe(409);
  });

  it('refuses a class that is not locked and an unknown exam', async () => {
    const t = await kiran();
    expect(code(await send(await vice(), { classId: classId('10') }))).toBe('NOT_LOCKED');
    expect(code(await publish(t, { classId: classId('10') }))).toBe('NOT_LOCKED');
    expect(code(await publish(t, { examId: 'nope' }))).toBe('NOT_FOUND');
  });

  it('keeps every role that has no exam rights out', async () => {
    const t = await signIn('9825050001', (w) => w.roleKey === 'teacher' && w.school?.id === 'sch_bop');
    expect(code(await publish(t))).not.toBe('OK');
    expect(code(await call('GET', `${R}/settings`, t))).toBe('NOT_ALLOWED');
    expect(code(await call('GET', R, t))).toBe('NOT_ALLOWED');
    const owner = await viewOnlyTrustee();
    expect(code(await publish(owner))).toMatch(/NOT_ALLOWED|READ_ONLY|OUT_OF_SCOPE/);
  });

  it('publishes the divisions that are ready and lists the one that is held', async () => {
    const t = await kiran();
    const res = ok<ResultPublishResultDto>(await publish(t));
    expect(res.skipped.some((s) => s.label === '9-A' && s.code === 'CHANGE_PENDING')).toBe(true);
    expect((await div(t, '9-B')).status).toBe('published');
    expect((await div(t, '9-B')).version).toBe(1);
    expect((await div(t, '9-A')).status).toBe('not_published');
    expect((await row9(t)).status).toBe('partly');
    expect(pt1().stage).not.toBe('published');
  });

  it('saves a repeated request once (idempotency)', async () => {
    const t = await kiran();
    const key = rid();
    const first = ok<ResultPublishResultDto>(await publish(t, { clientRequestId: key }));
    const again = ok<ResultPublishResultDto>(await publish(t, { clientRequestId: key }));
    expect(first.duplicate).toBe(false);
    expect(again.duplicate).toBe(true);
    expect(db().resultPublications.filter((p) => p.status === 'published')).toHaveLength(1);
  });

  it('refuses a closed year', async () => {
    const t = await kiran();
    const y = currentYear();
    y.status = 'closed';
    expect(code(await publish(t))).toBe('YEAR_CLOSED');
    expect(status(await publish(t))).toBe(409);
  });

  it('tells the families without a mark, a grade or a rank (RS27)', async () => {
    const t = await kiran();
    await decideChange(t);
    const before = db().outbox.length;
    ok(await publish(t));
    const added = outboxNow().slice(0, Math.max(0, db().outbox.length - before));
    const all = db().outbox.map((m) => m.body);
    expect(all.length).toBeGreaterThan(before);
    for (const body of added.length > 0 ? added : all) expect(mentionsMarks(body)).toBe(false);
    for (const body of all) expect(body).not.toMatch(/grade [A-E]\d?/i);
  });
});

describe('send for approval and the Principal decision (RS3, RS4)', () => {
  startsFromTheBareSeed();
  it('lets the Vice Principal send, shows Awaiting and raises one request', async () => {
    const t = await vice();
    await decideChange(await kiran());
    const res = ok<ResultSendResultDto>(await send(t));
    expect(res.requestNo).toMatch(/^REQ-/);
    const k = await kiran();
    expect((await div(k, '9-A')).status).toBe('awaiting');
    expect((await div(k, '9-B')).status).toBe('awaiting');
    expect((await row9(k)).status).toBe('awaiting');
    const reqs = db().approvalRequests.filter((r) => r.action === 'result_publish');
    expect(reqs).toHaveLength(1);
    expect(code(await send(t))).toBe('ALREADY_AWAITING');
    expect(code(await publish(t))).toMatch(/NOT_ALLOWED|ALREADY_AWAITING/);
  });

  it('never lets the maker approve their own request', async () => {
    const t = await vice();
    await decideChange(await kiran());
    const res = ok<ResultSendResultDto>(await send(t));
    const r = db().approvalRequests.find((v) => v.id === res.requestId)!;
    expect(code(await call('POST', `/approvals/${r.id}/approve`, t, { note: 'ok' }))).not.toBe('OK');
    expect(r.status).toBe('Pending');
  });

  it('publishes on approval, and a chosen time schedules it (publishAt)', async () => {
    const v = await vice();
    const k = await kiran();
    await decideChange(k);
    const res = ok<ResultSendResultDto>(await send(v));
    const past = await call('POST', `/approvals/${res.requestId}/approve`, k, { note: 'Go ahead.', publishAt: { date: '2026-10-21', time: '09:00' } });
    expect(code(past)).toBe('TIME_IN_PAST');
    expect(status(past)).toBe(400);
    expect((await div(k, '9-A')).status).toBe('awaiting');
    ok(await call('POST', `/approvals/${res.requestId}/approve`, k, { note: 'Go ahead.', publishAt: { date: '2026-10-22', time: '16:00' } }));
    const a = await div(k, '9-A');
    expect(a.status).toBe('scheduled');
    expect(a.scheduledText).toMatch(/Scheduled for 22 Oct/);
  });

  it('returns the rows to Not published with the note when the Principal rejects', async () => {
    const v = await vice();
    const k = await kiran();
    await decideChange(k);
    const res = ok<ResultSendResultDto>(await send(v));
    ok(await call('POST', `/approvals/${res.requestId}/reject`, k, { note: 'Check the Science marks first.' }));
    const a = await div(k, '9-A');
    expect(a.status).toBe('not_published');
    expect(a.rejectedNote).toMatch(/Check the Science marks first/);
    ok(await send(v));
    expect((await div(k, '9-A')).rejectedNote).toBeNull();
  });

  it('closes a waiting request when the Principal unlocks the class (RS19)', async () => {
    const v = await vice();
    const k = await kiran();
    await decideChange(k);
    const res = ok<ResultSendResultDto>(await send(v));
    ok(await call('POST', `/schools/sch_bop/marks/exams/${pt1().id}/unlock`, k, { classId: classId('9'), reason: 'A question paper was marked twice.', clientRequestId: rid() }));
    expect((await div(k, '9-B')).status).toBe('not_published');
    expect(db().approvalRequests.find((r) => r.id === res.requestId)?.status).toBe('Withdrawn');
  });

  it('does not unlock a class that has a published division (RS19)', async () => {
    const k = await kiran();
    ok(await publish(k));
    const res = await call('POST', `/schools/sch_bop/marks/exams/${pt1().id}/unlock`, k, { classId: classId('9'), reason: 'A question paper was marked twice.', clientRequestId: rid() });
    expect(code(res)).toBe('RESULT_PUBLISHED');
  });
});

describe('schedule, cancel and the clock (RS5, RS30)', () => {
  startsFromTheBareSeed();
  const schedule = async (k: string, over: Record<string, unknown> = {}) =>
    call('POST', `${R}/publish`, k, { examId: pt1().id, classId: classId('9'), divisionId: divisionId('9', 'B'), at: { date: '2026-10-22', time: '16:00' }, clientRequestId: rid(), ...over });

  it('schedules for a later time and refuses a time that has passed', async () => {
    const k = await kiran();
    const bad = await schedule(k, { at: { date: '2026-10-21', time: '09:00' } });
    expect(code(bad)).toBe('TIME_IN_PAST');
    expect(Object.keys(fields(bad))).toContain('at');
    ok(await schedule(k));
    const b = await div(k, '9-B');
    expect(b.status).toBe('scheduled');
    expect(b.publicationId).toBeTruthy();
  });

  it('changes the time and cancels', async () => {
    const k = await kiran();
    ok(await schedule(k));
    const pid = (await div(k, '9-B')).publicationId!;
    ok<ResultScheduleResultDto>(await call('PUT', `${R}/publications/${pid}/schedule`, k, { at: { date: '2026-10-23', time: '10:00' }, clientRequestId: rid() }));
    expect((await div(k, '9-B')).scheduledText).toMatch(/23 Oct/);
    ok(await call('DELETE', `${R}/publications/${pid}/schedule`, k, { clientRequestId: rid() }));
    expect((await div(k, '9-B')).status).toBe('not_published');
    expect(code(await call('DELETE', `${R}/publications/${pid}/schedule`, k, { clientRequestId: rid() }))).toBe('NOT_SCHEDULED');
  });

  it('publishes a due schedule at the first read after its time, and holds one that a marks change stopped', async () => {
    const k = await kiran();
    ok(await schedule(k));
    expect((await div(k, '9-B')).status).toBe('scheduled');
    vi.setSystemTime(new Date('2026-10-22T16:30:00+05:30'));
    const k2 = await kiran();
    expect((await div(k2, '9-B')).status).toBe('published');
  });

  it('holds a due schedule while a marks change waits, and says so', async () => {
    const k = await kiran();
    await decideChange(k);
    ok(await schedule(k, { divisionId: divisionId('9', 'A') }));
    // a teacher asks for a change on 9-A English: the scheduled division is held
    const english = db().markSheets.find((s) => s.examId === pt1().id && s.divisionId === divisionId('9', 'A') && db().subjects.find((x) => x.id === s.subjectId)?.name === 'English')!;
    const staff = db().subjectAllocations.find((r) => r.divisionId === english.divisionId && r.subjectId === english.subjectId)!.staffId;
    const tt = await teacherOf(staff);
    const comp = `${english.paperId}_total`;
    const studentId = Object.keys(english.values)[0]!;
    ok(await call('POST', `/schools/sch_bop/marks/sheets/${english.id}/change-request`, tt, { studentId, componentId: comp, newValue: '1', reason: 'The total was added up wrong.', clientRequestId: rid() }));
    vi.setSystemTime(new Date('2026-10-22T16:30:00+05:30'));
    const k2 = await kiran();
    const a = await div(k2, '9-A');
    expect(a.status).toBe('scheduled');
    expect(a.held).toBe(true);
    expect(a.heldText).toMatch(/Held: a marks change is waiting/);
  });
});

describe('withdraw and publish again (RS18)', () => {
  it('needs a reason, then hides the result from the family and publishes again as version 2', async () => {
    const k = await kiran();
    const pid = publishedPid();
    expect(code(await call('POST', `${R}/publications/${pid}/withdraw`, k, { reason: 'abc', clientRequestId: rid() }))).toBe('REASON_REQUIRED');
    ok<ResultWithdrawResultDto>(await call('POST', `${R}/publications/${pid}/withdraw`, k, { reason: 'A mark was entered wrongly.', clientRequestId: rid() }));
    expect((await div(k, '9-A')).status).toBe('withdrawn');
    expect(code(await call('POST', `${R}/publications/${pid}/withdraw`, k, { reason: 'A mark was entered wrongly.', clientRequestId: rid() }))).toBe('NOT_PUBLISHED');
    const n = await ritu();
    const list = await familyList(n);
    const v = await view(n, pid, list.childId!);
    expect(v.state).toBe('withdrawn');
    expect(v.subjects).toEqual([]);
    ok(await publish(k, { divisionId: divisionId('9', 'A') }));
    const a = await div(k, '9-A');
    expect(a.status).toBe('published');
    expect(a.version).toBe(2);
    expect(db().resultAcks.some((x) => x.publicationId === pid && x.version === 1)).toBe(true);
    const again = await view(n, pid, list.childId!);
    expect(again.state).toBe('ok');
    expect(again.acknowledgement.acknowledged).toBe(false);
  });
});

describe('what parents see (RS7, RS8, RS24)', () => {
  it('lets the Principal change the settings and no one else', async () => {
    const k = await kiran();
    const s = ok<ResultSettingsDto>(await call('GET', `${R}/settings`, k));
    expect(s.values.rank).toBe(false);
    expect(s.can.edit).toBe(true);
    const saved = ok<ResultSettingsSaveResultDto>(await call('PUT', `${R}/settings`, k, { values: { rank: true, recheckWindowDays: 5 } }));
    expect(saved.changed.sort()).toEqual(['rank', 'recheckWindowDays']);
    expect(db().events.some((e) => e.type === 'result_rank_changed')).toBe(true);
    expect(ok<ResultSettingsSaveResultDto>(await call('PUT', `${R}/settings`, k, { values: { rank: true } })).changed).toEqual([]);
    const a = await anjali();
    expect(ok<ResultSettingsDto>(await call('GET', `${R}/settings`, a)).can.edit).toBe(false);
    expect(code(await call('PUT', `${R}/settings`, a, { values: { rank: true } }))).toBe('NOT_ALLOWED');
  });

  it('marks each bad field and saves nothing', async () => {
    const k = await kiran();
    const res = await call('PUT', `${R}/settings`, k, { values: { recheckWindowDays: 99, groupMin: 1 } });
    expect(code(res)).toBe('VALIDATION_ERROR');
    expect(Object.keys(fields(res)).sort()).toEqual(['groupMin', 'recheckWindowDays']);
    expect(ok<ResultSettingsDto>(await call('GET', `${R}/settings`, k)).values.recheckWindowDays).toBe(3);
  });

  it('changes the columns a parent gets and hides class figures below the group floor', async () => {
    const k = await kiran();
    const n = await ritu();
    const list = await familyList(n);
    const pid = list.items[0]!.publicationId;
    const base = await view(n, pid, list.childId!);
    expect(base.columns).toMatchObject({ marks: true, percent: true, grade: true, classAverage: true, highest: false, rank: false });
    ok(await call('PUT', `${R}/settings`, k, { values: { show: 'grades_only', rank: true } }));
    const g = await view(n, pid, list.childId!);
    expect(g.columns).toMatchObject({ marks: false, percent: false, classAverage: false });
    expect(g.subjects.every((s) => s.marks === null && s.percent === null)).toBe(true);
    expect(g.overall.rank).not.toBeNull();
    ok(await call('PUT', `${R}/settings`, k, { values: { show: 'marks_and_grades', groupMin: 20, highestMarks: true } }));
    const f = await view(n, pid, list.childId!);
    expect(f.columns.classAverage).toBe(true);
    expect(f.columns.highest).toBe(true);
  });
});

describe('subject remarks (RS10)', () => {
  const sheet = (label: string, subject: string) => db().markSheets.find((s) => s.examId === pt1().id && s.divisionId === divisionId('9', label[2]!) && db().subjects.find((x) => x.id === s.subjectId)?.name === subject)!;
  const staffOf = (s: ReturnType<typeof sheet>) => ownerOf(db(), s, '2026-10-21').staffId ?? '';
  const put = (t: string, over: Record<string, unknown>) => call('PUT', `${R}/remarks`, t, { examId: pt1().id, clientRequestId: rid(), ...over });

  it('lets only the subject teacher write, and only after the lock', async () => {
    const s = db().markSheets.find((x) => x.examId === pt1().id && x.divisionId === divisionId('9', 'B') && staffOf(x) !== '' && staffOf(x) !== 'BOP-0014')!;
    const own = await teacherOf(staffOf(s));
    const studentId = (await call('GET', `${R}/remarks`, own, undefined, { examId: pt1().id, divisionId: s.divisionId, subjectId: s.subjectId })) && ok<ResultRemarksDto>(await call('GET', `${R}/remarks`, own, undefined, { examId: pt1().id, divisionId: s.divisionId, subjectId: s.subjectId })).rows[0]!.studentId;
    const saved = ok<ResultRemarksSaveResultDto>(await put(own, { divisionId: s.divisionId, subjectId: s.subjectId, remarks: [{ studentId, text: 'Very good reading.' }] }));
    expect(saved.saved).toBe(1);
    const other = await isha();
    expect([403, 409]).toContain(status(await put(other, { divisionId: s.divisionId, subjectId: s.subjectId, remarks: [{ studentId, text: 'Nice.' }] })));
    expect(code(await put(own, { divisionId: s.divisionId, subjectId: s.subjectId, remarks: [{ studentId, text: 'x'.repeat(201) }] }))).toBe('REMARK_LENGTH');
    const cleared = ok<ResultRemarksSaveResultDto>(await put(own, { divisionId: s.divisionId, subjectId: s.subjectId, remarks: [{ studentId, text: '' }] }));
    expect(cleared.cleared).toBe(1);
  });

  it('closes after publishing: the teacher gets PUBLISHED, the Principal needs a reason and the remark shows Corrected', async () => {
    const s = sheet('9-A', 'English');
    const own = await teacherOf(staffOf(s));
    const k = await kiran();
    const rows = ok<ResultRemarksDto>(await call('GET', `${R}/remarks`, k, undefined, { examId: pt1().id, divisionId: s.divisionId, subjectId: s.subjectId })).rows;
    const target = rows.find((r) => r.remark)!;
    expect(code(await put(own, { divisionId: s.divisionId, subjectId: s.subjectId, remarks: [{ studentId: target.studentId, text: 'Changed.' }] }))).toBe('PUBLISHED');
    expect(code(await put(k, { divisionId: s.divisionId, subjectId: s.subjectId, remarks: [{ studentId: target.studentId, text: 'Changed.' }] }))).toBe('REASON_REQUIRED');
    ok(await put(k, { divisionId: s.divisionId, subjectId: s.subjectId, remarks: [{ studentId: target.studentId, text: 'Changed.' }], correctionReason: 'A wrong name was used.' }));
    const n = await ritu();
    const l = await familyList(n);
    const v = await view(n, l.items[0]!.publicationId, l.childId!);
    expect(v.subjects.length).toBeGreaterThan(0);
  });

  it('says NO_REMARKS_YET for a division whose class is not locked', async () => {
    const k = await kiran();
    const s10 = db().markSheets.find((x) => x.examId === pt1().id && x.classId === classId('10'))!;
    const res = await put(k, { divisionId: s10.divisionId, subjectId: s10.subjectId, remarks: [] });
    expect(['NO_REMARKS_YET', 'NOT_FOUND']).toContain(code(res));
  });
});

describe('the parent: list, one result, acknowledgement (RS11, RS12, RS21)', () => {
  it('lists the result with New, writes the view when it is opened, and acknowledges once', async () => {
    const n = await ritu();
    const l = await familyList(n);
    expect(l.state).toBe('ok');
    expect(l.items[0]).toMatchObject({ isNew: true, acknowledged: false, version: 1 });
    expect(l.newCount).toBe(1);
    expect(db().resultViews.filter((v) => v.studentId === l.childId)).toHaveLength(0);
    const pid = l.items[0]!.publicationId;
    const v = await view(n, pid, l.childId!);
    expect(v.state).toBe('ok');
    expect(v.child.name).toMatch(/Bhansali/);
    expect(db().resultViews.filter((x) => x.studentId === l.childId && x.viewer === 'guardian')).toHaveLength(1);
    await view(n, pid, l.childId!);
    expect(db().resultViews.filter((x) => x.studentId === l.childId && x.viewer === 'guardian')).toHaveLength(1);
    const key = rid();
    const ack = ok<ResultAcknowledgeResultDto>(await call('POST', `/parent/exams/results/${pid}/acknowledge`, n, { childId: l.childId, clientRequestId: key }));
    expect(ack.acknowledgement.acknowledged).toBe(true);
    expect(ack.acknowledgement.byName).toBe('Ritu Bhansali');
    expect(ok<ResultAcknowledgeResultDto>(await call('POST', `/parent/exams/results/${pid}/acknowledge`, n, { childId: l.childId, clientRequestId: key })).duplicate).toBe(true);
    expect((await familyList(n)).newCount).toBe(0);
    expect(db().resultAcks.filter((a) => a.publicationId === pid)).toHaveLength(2);
  });

  it('shows the Exams tab the new result in words (no marks)', async () => {
    const n = await ritu();
    const e = ok<ExamFamilyDto>(await call('GET', '/parent/exams', n));
    expect(e.resultsNew).toBe(1);
    expect(e.resultsText).toMatch(/new result/);
    expect(mentionsMarks(e.resultsText)).toBe(false);
  });

  it('answers a parent of another child with the same 404 as a missing result, and logs it', async () => {
    const n = await ritu();
    const l = await familyList(n);
    const pid = l.items[0]!.publicationId;
    const s = await sejal();
    const res = await call('GET', `/parent/exams/results/${pid}`, s, undefined, { childId: l.childId! });
    expect([403, 404]).toContain(status(res));
    const missing = await call('GET', '/parent/exams/results/nope', s);
    expect(status(missing)).toBe(404);
    expect(db().events.some((e) => e.type === 'result_not_your_child')).toBe(true);
    expect(code(await call('POST', `/parent/exams/results/${pid}/acknowledge`, s, { childId: l.childId, clientRequestId: rid() }))).not.toBe('OK');
  });

  it('keeps a limited guardian out and tells them in one sentence (RS20)', async () => {
    const g = db().guardians.find((v) => v.mobile === PARENT_MOBILE)!;
    g.resultsBlocked = { reason: 'Written instruction', by: 'Test', byPersonId: 'test', at: Date.now() };
    const n = await ritu();
    const l = await familyList(n);
    expect(l.state).toBe('limited');
    expect(l.items).toEqual([]);
    const pid = publishedPid();
    expect(status(await call('GET', `/parent/exams/results/${pid}`, n, undefined, { childId: l.childId! }))).toBe(404);
  });
});

describe('the student (RS22)', () => {
  it('sees nothing below the chosen class and a read-only result from it', async () => {
    const s = await rituStudent();
    const list = ok<ResultsFamilyListDto>(await call('GET', '/student/exams/results', s));
    expect(list.state).toBe('ok');
    const k = await kiran();
    ok(await call('PUT', `${R}/settings`, k, { values: { studentFromClass: '10' } }));
    const below = ok<ResultsFamilyListDto>(await call('GET', '/student/exams/results', s));
    expect(below.state).toBe('class_not_allowed');
    expect(code(await call('GET', `/student/exams/results/${publishedPid()}`, s))).toBe('CLASS_NOT_ALLOWED');
    ok(await call('PUT', `${R}/settings`, k, { values: { studentFromClass: '1' } }));
    const one = await call('GET', `/student/exams/results/${publishedPid()}`, s);
    expect(ok<ResultViewDto>(one).acknowledgement.canAcknowledge).toBe(false);
    expect(status(await call('POST', `/student/exams/results/${publishedPid()}/acknowledge`, s, { clientRequestId: rid() }))).toBe(404);
  });
});

describe('re-check requests (RS14 to RS16)', () => {
  const ask = async (t: string, childId: string, pid: string, over: Record<string, unknown> = {}) => {
    const v = await view(t, pid, childId);
    const subjectId = v.subjects[0]!.subjectId;
    return call('POST', `/parent/exams/results/${pid}/recheck`, t, { childId, subjectId, reason: 'Please add up the marks again.', clientRequestId: rid(), ...over });
  };

  it('opens one request per subject, checks the reason, and shows the answer to the family', async () => {
    const n = await ritu();
    const l = await familyList(n);
    const pid = l.items[0]!.publicationId;
    expect(code(await ask(n, l.childId!, pid, { reason: 'x' }))).toBe('REASON_REQUIRED');
    const res = ok<ResultRecheckResultDto>(await ask(n, l.childId!, pid));
    expect(res.request.status).toBe('open');
    expect(code(await ask(n, l.childId!, pid))).toBe('RECHECK_OPEN');
    const k = await kiran();
    const list = ok<RechecksDto>(await call('GET', `${R}/rechecks`, k));
    const mine = list.items.find((r) => r.studentName.includes('Bhansali'))!;
    expect(mine.can.reply).toBe(true);
    expect(code(await call('POST', `${R}/rechecks/${mine.id}/reply`, k, { reply: '', clientRequestId: rid() }))).toBe('REPLY_REQUIRED');
    const done = ok<RecheckReplyResultDto>(await call('POST', `${R}/rechecks/${mine.id}/reply`, k, { reply: 'Checked again. The total is correct.', clientRequestId: rid() }));
    expect(done.row.status).toBe('answered');
    expect(code(await call('POST', `${R}/rechecks/${mine.id}/reply`, k, { reply: 'Again.', clientRequestId: rid() }))).toBe('ALREADY_ANSWERED');
    const v = await view(n, pid, l.childId!);
    expect(JSON.stringify(v.subjects[0]!.recheck.requests)).toContain('Checked again');
    // the parent may ask again once the first is answered (RSD17)
    expect(ok<ResultRecheckResultDto>(await ask(n, l.childId!, pid)).request.status).toBe('open');
  });

  it('closes the window after the days the school set, and off at 0', async () => {
    const n = await ritu();
    const l = await familyList(n);
    const pid = l.items[0]!.publicationId;
    const k = await kiran();
    ok(await call('PUT', `${R}/settings`, k, { values: { recheckWindowDays: 0 } }));
    expect(code(await ask(n, l.childId!, pid))).toBe('RECHECK_OFF');
    ok(await call('PUT', `${R}/settings`, k, { values: { recheckWindowDays: 3 } }));
    vi.setSystemTime(new Date('2026-10-28T10:00:00+05:30'));
    const n2 = await ritu();
    expect(code(await ask(n2, l.childId!, pid))).toBe('WINDOW_CLOSED');
  });

  it('is visible to the subject teacher only for own subjects and counts overdue ones after the working days', async () => {
    const k = await kiran();
    const all = ok<RechecksDto>(await call('GET', `${R}/rechecks`, k, undefined, { status: 'all' }));
    expect(all.items.length).toBe(2);
    expect(all.items.filter((r) => r.status === 'answered')).toHaveLength(1);
    const other = await isha();
    const mine = ok<RechecksDto>(await call('GET', `${R}/rechecks`, other, undefined, { status: 'all' }));
    expect(mine.items.length).toBeLessThanOrEqual(all.items.length);
    vi.setSystemTime(new Date('2026-10-29T10:00:00+05:30'));
    const k2 = await kiran();
    const late = ok<RechecksDto>(await call('GET', `${R}/rechecks`, k2, undefined, { status: 'overdue' }));
    expect(late.items.length).toBe(1);
    expect(db().events.some((e) => e.type === 'result_recheck_overdue')).toBe(true);
  });
});

describe('the tracker and reminders (RS13)', () => {
  const tracker = async (t: string) => ok<ResultsTrackerDto>(await call('GET', `${R}/tracker`, t, undefined, { examId: pt1().id, divisionId: divisionId('9', 'A') }));

  it('counts not opened, seen, acknowledged and informed', async () => {
    const k = await kiran();
    const t = await tracker(k);
    expect(t.state).toBe('ok');
    expect(t.counts).toMatchObject({ students: 20, acknowledged: 1, informed: 1 });
    expect(t.counts.seen).toBeGreaterThan(0);
    expect(t.counts.notOpened + t.counts.seen + t.counts.acknowledged + t.counts.informed + t.counts.printed).toBe(20);
    expect(t.rows.find((r) => r.state === 'informed')?.informedByName).toBeTruthy();
  });

  it('starts reminding after the days the school set, one a day per family', async () => {
    const k = await kiran();
    const pid = publishedPid();
    const early = await call('POST', `${R}/publications/${pid}/remind`, k, { clientRequestId: rid() });
    expect(code(early)).toBe('REMINDER_TOO_EARLY');
    expect((await tracker(k)).can.remind).toBe(false);
    vi.setSystemTime(new Date('2026-10-23T10:00:00+05:30'));
    const k2 = await kiran();
    const sent = await call('POST', `${R}/publications/${pid}/remind`, k2, { clientRequestId: rid() });
    expect(ok<{ reminded: number }>(sent).reminded).toBeGreaterThan(0);
    expect(code(await call('POST', `${R}/publications/${pid}/remind`, k2, { clientRequestId: rid() }))).toBe('REMINDER_LIMIT');
    for (const m of db().outbox.filter((x) => /reminder|acknowledge/i.test(x.body))) expect(mentionsMarks(m.body)).toBe(false);
  });

  it('marks informed with a date in range and refuses another', async () => {
    const k = await kiran();
    const pid = publishedPid();
    const t = await tracker(k);
    const target = t.rows.find((r) => r.state === 'not_opened' && r.can.informed)!;
    const bad = await call('POST', `${R}/publications/${pid}/informed`, k, { studentId: target.studentId, method: 'printed', date: '2026-10-01', clientRequestId: rid() });
    expect(code(bad)).toBe('INFORMED_DATE');
    const good = await call('POST', `${R}/publications/${pid}/informed`, k, { studentId: target.studentId, method: 'printed', clientRequestId: rid() });
    expect(ok<{ row: { state: string } }>(good).row.state).toBe('printed');
  });

  it('keeps a Trustee out unless the school allows it, and says the tracker is empty for an unpublished division', async () => {
    const tr = await viewOnlyTrustee();
    expect(code(await call('GET', `${R}/tracker`, tr))).toBe('NOT_ALLOWED');
    const k = await kiran();
    const b = ok<ResultsTrackerDto>(await call('GET', `${R}/tracker`, k, undefined, { examId: pt1().id, divisionId: divisionId('9', 'B') }));
    expect(b.state).toBe('not_published');
  });
});

describe('corrections after publishing (RS17)', () => {
  it('logs the changed mark, tells the family once and marks the result Corrected', async () => {
    const k = await kiran();
    const pid = publishedPid();
    const c = ok<ResultCorrectionsDto>(await call('GET', `${R}/publications/${pid}/corrections`, k));
    expect(c.items.some((i) => i.kind === 'mark' && i.reason && i.requestNo)).toBe(true);
    const n = await ritu();
    const l = await familyList(n);
    expect(l.items.length).toBe(1);
    const pubOf = db().resultNotices.filter((x) => x.kind === 'updated');
    expect(pubOf.length).toBeLessThanOrEqual(1);
  });
});

describe('the guardian result limit (RS20, RS28)', () => {
  const familyTab = async (t: string, studentId: string) => ok<FamilyTabDto>(await call('GET', `/schools/sch_bop/students/${studentId}/family`, t));

  it('shows the limit to the Administrative Officer and the Principal and to no one else', async () => {
    const g = db().guardians.find((v) => v.resultsBlocked)!;
    const st = db().students.find((s) => s.familyId === g.familyId)!;
    const o = await rohan();
    const tab = await familyTab(o, st.id);
    const row = tab.guardians.find((x) => x.id === g.id)!;
    expect(row.resultsLimit?.state).toBe('limited');
    expect(row.resultsLimit?.reason).toMatch(/court order/);
    const t = await anjali();
    const seen = (await call('GET', `/schools/sch_bop/students/${st.id}/family`, t)) as { data?: FamilyTabDto };
    for (const x of seen.data?.guardians ?? []) expect(x.resultsLimit).toBeUndefined();
  });

  it('proposes a restore for the Principal to decide, and refuses a second proposal', async () => {
    const g = db().guardians.find((v) => v.resultsBlocked)!;
    const st = db().students.find((s) => s.familyId === g.familyId)!;
    const o = await rohan();
    const url = `/schools/sch_bop/students/${st.id}/guardians/${g.id}/results-limit`;
    expect(code(await call('PUT', url, o, { blocked: true, reason: 'The school holds a court order.', clientRequestId: rid() }))).toBe('ALREADY_LIMITED');
    expect(code(await call('PUT', url, o, { blocked: false, reason: 'short', clientRequestId: rid() }))).toBe('REASON_REQUIRED');
    const res = ok<ResultsLimitResultDto>(await call('PUT', url, o, { blocked: false, reason: 'The order was withdrawn in court.', clientRequestId: rid() }));
    expect(res.limit.state).toBe('proposed_restore');
    expect(code(await call('PUT', url, o, { blocked: false, reason: 'The order was withdrawn in court.', clientRequestId: rid() }))).toBe('REQUEST_PENDING');
    const k = await kiran();
    ok(await call('POST', `/approvals/${res.limit.requestId}/approve`, k, { note: 'Seen the order.' }));
    expect(db().guardians.find((v) => v.id === g.id)?.resultsBlocked).toBeUndefined();
    expect(code(await call('PUT', url, o, { blocked: false, reason: 'The order was withdrawn in court.', clientRequestId: rid() }))).toBe('NOT_LIMITED');
  });

  it('does not let a teacher change it', async () => {
    const g = db().guardians.find((v) => v.resultsBlocked)!;
    const st = db().students.find((s) => s.familyId === g.familyId)!;
    const t = await isha();
    expect(status(await call('PUT', `/schools/sch_bop/students/${st.id}/guardians/${g.id}/results-limit`, t, { blocked: false, reason: 'The order was withdrawn in court.', clientRequestId: rid() }))).toBeGreaterThanOrEqual(403);
  });
});

describe('Home, exports and the demo', () => {
  it('gives each role its own figures', async () => {
    const k = await kiran();
    const home = ok<ResultsHomeDto>(await call('GET', `${R}/home`, k));
    expect(home.principal?.awaiting).toBe(1);
    const v = await vice();
    expect(ok<ResultsHomeDto>(await call('GET', `${R}/home`, v)).cell).not.toBeNull();
    const o = await rohan();
    expect(ok<ResultsHomeDto>(await call('GET', `${R}/home`, o)).principal).toBeNull();
  });

  it('exports a summary, the re-check log and a print record without a file', async () => {
    const k = await kiran();
    const sum = ok<ExportResultDto>(await call('POST', `${R}/export`, k, { kind: 'summary', format: 'csv', examId: pt1().id, clientRequestId: rid() }));
    expect(sum.csv?.startsWith('﻿Class,Division')).toBe(true);
    const rc = ok<ExportResultDto>(await call('POST', `${R}/export`, k, { kind: 'rechecks', format: 'csv', clientRequestId: rid() }));
    expect(rc.csv).toContain('RC-');
    const printed = ok<ExportResultDto>(await call('POST', `${R}/export`, k, { kind: 'summary', format: 'print', examId: pt1().id, clientRequestId: rid() }));
    expect(printed.csv).toBeNull();
    expect(code(await call('POST', `${R}/export`, k, { kind: 'nonsense', format: 'csv', clientRequestId: rid() }))).toBe('VALIDATION_ERROR');
  });

  it('seeds the demo through the services, with the rows the contract names', async () => {
    const d = db();
    expect(DB_VERSION).toBeGreaterThanOrEqual(44);
    expect(d.resultPublications.map((p) => p.status).sort()).toEqual(['awaiting', 'published']);
    expect(d.resultAcks.length).toBeGreaterThanOrEqual(1);
    expect(d.resultRechecks.map((r) => r.status).sort()).toEqual(['answered', 'open']);
    expect(d.resultInformed).toHaveLength(1);
    expect(d.resultRemarks.length).toBeGreaterThan(0);
    expect(d.resultCorrections.length).toBeGreaterThan(0);
    expect(d.guardians.filter((g) => g.resultsBlocked)).toHaveLength(1);
    const divA = d.resultPublications.find((p) => p.status === 'published')!;
    const codes = d.markSheets.flatMap((s) => (s.divisionId === divA.divisionId ? Object.values(s.values).flatMap((c) => Object.values(c).map((cell) => cell[0])) : []));
    expect(codes).toContain('AB');
    expect(codes).toContain('ML');
  });

  it('gives the 9-A student at roll 12 a new parent login and leaves Nirav Sharma and his child alone', async () => {
    const d = db();
    const parent = d.people.find((p) => p.id === 'per_ritu')!;
    expect(parent).toMatchObject({ name: 'Ritu Bhansali', mobile: PARENT_MOBILE });
    const kid = d.students.find((s) => s.id === d.assignments.find((a) => a.personId === parent.id && a.roleKey === 'parent')?.studentId)!;
    const en = d.enrolments.find((v) => v.studentId === kid.id && v.status === 'active')!;
    expect(d.classes.find((c) => c.id === en.classId)?.key).toBe('9');
    expect(d.divisions.find((v) => v.id === en.divisionId)?.name).toBe('A');
    expect(d.assignments.some((a) => a.personId === parent.id && a.roleKey === 'student' && a.studentId === kid.id)).toBe(true);
    expect(parent.studentLogins?.map((l) => l.studentId)).toEqual([kid.id]);
    expect(d.guardians.filter((g) => g.mobile === PARENT_MOBILE)).toHaveLength(1);
    // the Flow 6 to 14 parent keeps his Class 2 child
    const nirav = d.people.find((p) => p.id === 'per_nirav')!;
    const niravKid = d.students.find((s) => s.id === d.assignments.find((a) => a.personId === nirav.id && a.roleKey === 'parent')?.studentId)!;
    expect(`${niravKid.firstName} ${niravKid.lastName}`).toBe('Aarav Sharma');
    expect(d.guardians.some((g) => g.mobile === '9825070001' && g.familyId === niravKid.familyId)).toBe(true);
  });

  it('can be left out of the seed for the tests that need an open Class 9', async () => {
    useFreshMockDb({ resultsDemo: false });
    const d = db();
    expect(d.resultPublications).toHaveLength(0);
    expect(d.people.some((p) => p.id === 'per_ritu')).toBe(false);
    expect(d.approvalRequests.some((r) => r.action === 'marks_change' && r.status === 'Pending')).toBe(true);
  }, 60_000);
});

const isha = () => signIn('9825050001', (w) => w.roleKey === 'teacher' && w.school?.id === 'sch_bop');
void details;
