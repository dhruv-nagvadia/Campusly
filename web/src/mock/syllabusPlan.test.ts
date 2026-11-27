import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type {
  MyPlansDto,
  PlanChapterDto,
  PlanLockResultDto,
  PlanRequestListDto,
  PlanRequestResultDto,
  PlanSaveResultDto,
  PlanWarningDto,
  SpreadResultDto,
} from '@/api/dto/syllabus';
import { pinWorkingDay } from '@/test/pinWorkingDay';
import { getDb, setMockLatency, useFreshMockDb } from '.';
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
  plan,
  planUrl,
  rid,
  rohan,
  status,
  subjectId,
  sunil,
  SYL,
  sylOf,
  teacherCodeOf,
  teacherOf,
  vice,
} from './syllabusTestKit';

pinWorkingDay();
beforeEach(() => {
  useFreshMockDb();
  setMockLatency(0, 0);
});
afterEach(() => resetProgressCounter());

const MAT = (): string => subjectId('MAT');
const idA = (): string => divisionId('7', 'A');
const idB = (): string => divisionId('7', 'B');
const dipti = () => teacherOf(teacherCodeOf('7', 'A', 'MAT')!);
const other = () => teacherOf(teacherCodeOf('7', 'B', 'MAT')!);
const addDays = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const nextSunday = (iso: string): string => {
  let d = iso;
  while (new Date(`${d}T00:00:00Z`).getUTCDay() !== 0) d = addDays(d, 1);
  return d;
};
const today = (): string => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

const entry = (c: PlanChapterDto, over: Record<string, unknown> = {}) => ({ chapterId: c.chapterId, start: c.start, end: c.end, order: c.order, ...over });
const putPlan = (t: string, did: string, chapters: unknown[], over: Record<string, unknown> = {}) => call('PUT', planUrl(did, MAT()), t, { chapters, acknowledged: [], clientRequestId: rid(), ...over });
const warningsOf = (r: Parameters<typeof details>[0]): PlanWarningDto[] => (details(r).warnings ?? []) as PlanWarningDto[];
const spread = (t: string, did: string, body: Record<string, unknown>) => call('POST', `${planUrl(did, MAT())}/spread`, t, { apply: false, clientRequestId: rid(), ...body });
const lock = (t: string, over: Record<string, unknown> = {}) => call('PUT', `${SYL}/locks`, t, { classId: classId('7'), subjectId: MAT(), stream: '', termId: currentYear().terms[1]!.id, locked: true, ...over });
const requests = async (t: string, params: Record<string, string> = {}) => ok<PlanRequestListDto>(await call('GET', `${SYL}/plan-requests`, t, undefined, params));
const sms = (needle: RegExp): number => getDb().outbox.filter((m) => needle.test(m.body)).length;
const raise = (t: string, c: PlanChapterDto, over: Record<string, unknown> = {}) =>
  call('POST', `${SYL}/plan-requests`, t, { divisionId: idA(), subjectId: MAT(), chapterId: c.chapterId, start: addDays(c.start!, 1), end: addDays(c.end!, 1), reason: 'Unit test moved, need a week more', clientRequestId: rid(), ...over });
const decide = (t: string, id: string, body: Record<string, unknown>) => call('POST', `${SYL}/plan-requests/${id}/decision`, t, body);
const seeded = () => getDb().planChangeRequests[0]!;

describe('14c-1 my plans (the teacher entry to planned dates)', () => {
  it('lists the division-subjects of a teacher with the dates, the lock and the open request', async () => {
    const r = ok<MyPlansDto>(await call('GET', `${SYL}/my-plans`, await dipti()));
    const a = r.items.find((i) => i.divisionId === idA() && i.subjectId === MAT())!;
    expect(a).toMatchObject({ divisionLabel: '7-A', classLabel: 'Class 7', syllabusState: 'published', chapters: 10, withDates: 10, locked: true, openRequests: 1, progress: { chaptersDone: 0, chaptersActive: 10, percent: 0 } });
    const six = r.items.find((i) => i.divisionId === divisionId('6', 'A') && i.subjectId === MAT())!;
    expect(six).toMatchObject({ syllabusState: 'published', withDates: 10, locked: false, openRequests: 0 });
    expect(r.items.some((i) => i.syllabusState === 'not_published')).toBe(true);
    expect(r.reason).toBeNull();
  });

  it('says so when a person has no subject allotted', async () => {
    expect(ok<MyPlansDto>(await call('GET', `${SYL}/my-plans`, await rohan()))).toEqual({ items: [], reason: 'You have no subject allotted yet.' });
    expect(ok<MyPlansDto>(await call('GET', `${SYL}/my-plans`, await owner())).items).toEqual([]);
    expect(status(await call('GET', `${SYL}/my-plans`, undefined))).toBe(401);
  });
});

describe('14c-1 read a plan (R10, R13)', () => {
  it('shows the Principal the chapters in order with dates, locks, warnings and capacity', async () => {
    const p = await plan(await kiran(), idA(), MAT());
    expect(p).toMatchObject({ divisionLabel: '7-A', classLabel: 'Class 7', subjectName: 'Mathematics', syllabusVersion: 1, readOnlyReason: null });
    expect(p.chapters.map((c) => c.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(p.chapters.every((c) => c.status === 'planned' && c.start && c.end && !c.excluded)).toBe(true);
    expect(p.chapters.map((c) => c.locked)).toEqual([true, true, true, true, true, true, true, true, false, false]);
    expect(p.chapters[0]).toMatchObject({ number: 1, unitName: 'Numbers', completedOn: null });
    expect(p.locks).toHaveLength(1);
    expect(p.locks[0]).toMatchObject({ termName: 'Term 1', lockedBy: 'Anjali Mehta' });
    expect(p.requests).toHaveLength(1);
    expect(p.chapters[0]!.openRequestId).toBe(seeded().id);
    expect(p.teacher?.name).toBeTruthy();
    expect(p.terms.map((t) => t.name)).toEqual(['Term 1', 'Term 2']);
    expect(p.finishDate.slice(0, 7)).toBe(`${currentYear().end.slice(0, 4)}-02`);
    expect(p.capacity).toMatchObject({ noPeriods: false, plannedPeriods: 81 });
    expect(p.capacity.periodsPerWeek).toBeGreaterThan(0);
    expect(p.can).toEqual({ edit: true, spread: true, reorder: true, exclude: true, request: false, lock: true, decide: true });
    // the seed spreads to the last teaching date, so the plan carries no warning
    expect(p.warnings.filter((w) => w.code !== 'capacity')).toEqual([]);
  });

  it('lets the teacher change the open chapters and raise a request for the locked ones', async () => {
    const p = await plan(await dipti(), idA(), MAT());
    expect(p.can).toEqual({ edit: true, spread: false, reorder: true, exclude: true, request: true, lock: false, decide: false });
    expect(p.readOnlyReason).toBeNull();
    expect(p.requests[0]).toMatchObject({ number: 'PCR/26/0001', can: { withdraw: true, decide: false } });
  });

  it('keeps a division to its own teacher and a closed list to the roles that cannot open it', async () => {
    expect(code(await call('GET', planUrl(idA(), MAT()), await other()))).toBe('NOT_ALLOTTED');
    expect(code(await call('GET', planUrl(idA(), MAT()), await isha()))).toBe('NOT_ALLOTTED');
    expect(code(await call('GET', planUrl(idA(), MAT()), await rohan()))).toBe('NOT_ALLOWED');
    const tr = await plan(await owner(), idA(), MAT());
    expect(tr).toMatchObject({ readOnlyReason: 'Trustees can read the syllabus but not change it.', can: { edit: false, spread: false, request: false, lock: false, decide: false } });
    const out = await plan(await sunil(), idA(), MAT());
    expect(out).toMatchObject({ readOnlyReason: 'This class is outside your section.', can: { edit: false, lock: false } });
    const sc = await plan(await anjali(), idA(), MAT());
    expect(sc.can).toMatchObject({ edit: true, lock: true, decide: true });
  });

  it('answers NO_SYLLABUS, NOT_PUBLISHED, NOT_A_CLASS_SUBJECT and not found', async () => {
    const t = await kiran();
    const free = getDb().classSubjects.find((s) => s.classId === classId('8') && s.subjectId !== MAT() && !sylOf('8', getDb().subjects.find((x) => x.id === s.subjectId)!.code))!;
    const none = await call('GET', planUrl(divisionId('8', 'A'), free.subjectId), t);
    expect([status(none), code(none)]).toEqual([404, 'NO_SYLLABUS']);
    const draft = await call('GET', planUrl(divisionId('9', 'A'), subjectId('SCI')), t);
    expect([status(draft), code(draft)]).toEqual([409, 'NOT_PUBLISHED']);
    expect(code(await call('GET', planUrl(idA(), 'sub_nope'), t))).toBe('NOT_A_CLASS_SUBJECT');
    expect(status(await call('GET', planUrl('div_nope', MAT()), t))).toBe(404);
  });

  it('shows a plan that was never saved as chapters without dates in the class order', async () => {
    const p = await plan(await kiran(), divisionId('6', 'B'), MAT());
    expect(p.chapters.every((c) => c.status === 'no_date' && c.start === null && c.end === null)).toBe(true);
    expect(p.warnings).toEqual([]);
    expect(p.chapters.map((c) => c.order)).toEqual(p.chapters.map((_, i) => i + 1));
  });
});

describe('14c-1 save dates, order and "Not for this division" (R13, R15)', () => {
  it('saves a change, keeps who and when, and writes the old and new dates to the history', async () => {
    const t = await dipti();
    const p = await plan(t, idA(), MAT());
    const last = p.chapters[9]!;
    const res = ok<PlanSaveResultDto>(await putPlan(t, idA(), [entry(last, { end: last.start })]));
    expect(res).toMatchObject({ message: 'Dates saved.', saved: true });
    const c = res.plan.chapters[9]!;
    expect(c).toMatchObject({ start: last.start, end: last.start });
    expect(c.setBy).toBe(getDb().people.find((x) => x.id === getDb().planChangeRequests[0]!.raisedByPersonId)!.name);
    // the first entry is the spread of the seed
    expect(c.history).toHaveLength(2);
    expect(c.history[1]).toMatchObject({ by: c.setBy, oldStart: last.start, oldEnd: last.end, newStart: last.start, newEnd: last.start });
    expect(res.plan.chapters.slice(0, 9).map((x) => [x.start, x.end])).toEqual(p.chapters.slice(0, 9).map((x) => [x.start, x.end]));
    // another division is not touched
    expect((await plan(await kiran(), idB(), MAT())).chapters[9]!.history).toHaveLength(1);
  });

  it('asks to confirm each warning by key and saves once the keys are sent back', async () => {
    const t = await dipti();
    const last = (await plan(t, idA(), MAT())).chapters[9]!;
    const sunday = nextSunday(last.start!);
    const body = [entry(last, { start: sunday, end: addDays(sunday, 3) })];
    const ask = await putPlan(t, idA(), body);
    expect([status(ask), code(ask)]).toEqual([409, 'CONFIRM_REQUIRED']);
    const ws = warningsOf(ask);
    const holiday = ws.find((w) => w.key === `holiday:${last.chapterId}:start`)!;
    expect(holiday).toMatchObject({ code: 'holiday', chapterId: last.chapterId, field: 'start' });
    expect(holiday.suggestedDate).toBe(addDays(sunday, 1));
    expect(new Set(ws.map((w) => w.key)).size).toBe(ws.length);
    expect((await plan(t, idA(), MAT())).chapters[9]!.start).toBe(last.start);
    const done = ok<PlanSaveResultDto>(await putPlan(t, idA(), body, { acknowledged: ws.map((w) => w.key) }));
    expect(done.saved).toBe(true);
    expect(done.plan.chapters[9]!.start).toBe(sunday);
    expect(getDb().chapterPlans.find((r) => r.chapterId === last.chapterId && r.divisionId === idA())!.acknowledged).toEqual(ws.map((w) => w.key));
    // a key that was not asked for does not help
    const partial = await putPlan(t, idA(), [entry(last, { start: addDays(sunday, 7), end: addDays(sunday, 8) })], { acknowledged: ['overlap:nothing'] });
    expect(code(partial)).toBe('CONFIRM_REQUIRED');
  });

  it('checks only, answering the warnings and saving nothing, with dryRun', async () => {
    const t = await dipti();
    const last = (await plan(t, idA(), MAT())).chapters[9]!;
    const sunday = nextSunday(last.start!);
    const res = ok<PlanSaveResultDto>(await putPlan(t, idA(), [entry(last, { start: sunday, end: addDays(sunday, 3) })], { dryRun: true }));
    expect(res).toMatchObject({ message: 'Checked. Nothing saved.', saved: false });
    expect(res.plan.warnings.some((w) => w.code === 'holiday')).toBe(true);
    expect((await plan(t, idA(), MAT())).chapters[9]!.start).toBe(last.start);
    expect(getDb().chapterPlans.find((r) => r.chapterId === last.chapterId && r.divisionId === idA())!.history).toHaveLength(1);
  });

  it('warns about two chapters on the same days and about an end after the finish date', async () => {
    const t = await kiran();
    const p = await plan(t, idB(), MAT());
    const [c8, c9] = [p.chapters[8]!, p.chapters[9]!];
    const res = ok<PlanSaveResultDto>(await putPlan(t, idB(), [entry(c9, { start: c8.start, end: c8.end })], { dryRun: true }));
    expect(res.plan.warnings.map((w) => w.code)).toContain('overlap');
    const late = ok<PlanSaveResultDto>(await putPlan(t, idB(), [entry(c9, { start: c9.start, end: addDays(p.finishDate, 14) })], { dryRun: true }));
    expect(late.plan.warnings.map((w) => w.code)).toContain('after_finish');
  });

  it('refuses dates the server cannot accept, each with its field path', async () => {
    const t = await kiran();
    const p = await plan(t, idB(), MAT());
    const [a, b, c] = [p.chapters[0]!, p.chapters[1]!, p.chapters[2]!];
    const back = await putPlan(t, idB(), [entry(a, { start: '2026-12-10', end: '2026-12-01' })]);
    expect([status(back), code(back)]).toEqual([400, 'DATE_RANGE']);
    expect(fields(back)['chapters.0.end']).toBe('The end date cannot be before the start date');
    const outside = await putPlan(t, idB(), [entry(a, { start: addDays(currentYear().start, -3), end: currentYear().start })]);
    expect(code(outside)).toBe('DATE_RANGE');
    expect(fields(outside)['chapters.0.start']).toMatch(/inside the year/);
    const one = await putPlan(t, idB(), [entry(a, { end: null })]);
    expect([status(one), code(one)]).toEqual([400, 'VALIDATION_ERROR']);
    expect(fields(one)['chapters.0.end']).toBe('Enter both dates or leave both blank');
    const text = await putPlan(t, idB(), [entry(b), entry(c, { start: '12/11/2026' })]);
    expect(Object.keys(fields(text))).toEqual(['chapters.1.start']);
    const unknown = await putPlan(t, idB(), [{ chapterId: 'syc_nope', start: null, end: null, order: 1 }]);
    expect(fields(unknown)['chapters.0.chapterId']).toBeTruthy();
    const twice = await putPlan(t, idB(), [entry(a), entry(a)]);
    expect(fields(twice)['chapters.1.chapterId']).toBe('This chapter is listed twice');
  });

  it('clears the dates of a chapter when both are sent blank', async () => {
    const t = await kiran();
    const p = await plan(t, idB(), MAT());
    const res = ok<PlanSaveResultDto>(await putPlan(t, idB(), [entry(p.chapters[9]!, { start: null, end: null })]));
    expect(res.plan.chapters[9]).toMatchObject({ start: null, end: null, status: 'no_date' });
    expect(res.plan.chapters[9]!.history.at(-1)).toMatchObject({ newStart: null, newEnd: null });
  });

  it('blocks a teacher from changing a locked chapter and lets the office do it', async () => {
    const dt = await dipti();
    const p = await plan(dt, idA(), MAT());
    const first = p.chapters[0]!;
    const r = await putPlan(dt, idA(), [entry(first, { end: addDays(first.end!, -1) })]);
    expect([status(r), code(r)]).toEqual([409, 'PLAN_LOCKED']);
    expect(details(r).chapterIds).toEqual([first.chapterId]);
    expect(message(r)).toBe('Planned dates are locked for Term 1. Send a request to the Coordinator.');
    // the same dates (nothing changed) are accepted together with an open chapter
    const ok1 = ok<PlanSaveResultDto>(await putPlan(dt, idA(), [entry(first), entry(p.chapters[9]!, { end: p.chapters[9]!.start })]));
    expect(ok1.saved).toBe(true);
    const res = ok<PlanSaveResultDto>(await putPlan(await kiran(), idA(), [entry(first, { end: addDays(first.end!, -1) })]));
    expect(res.plan.chapters[0]!.end).toBe(addDays(first.end!, -1));
  });

  it('marks a chapter "Not for this division" with a reason and leaves it out of the capacity check', async () => {
    const t = await dipti();
    const p = await plan(t, idA(), MAT());
    const last = p.chapters[9]!;
    const bare = await putPlan(t, idA(), [entry(last, { excluded: true })]);
    expect(fields(bare)['chapters.0.reason']).toBe('Write 10 to 200 characters');
    const short = await putPlan(t, idA(), [entry(last, { excluded: true, reason: 'too short' })]);
    expect(code(short)).toBe('VALIDATION_ERROR');
    const res = ok<PlanSaveResultDto>(await putPlan(t, idA(), [entry(last, { excluded: true, reason: 'Covered in the Class 6 bridge course' })]));
    expect(res.plan.chapters[9]).toMatchObject({ excluded: true, excludeReason: 'Covered in the Class 6 bridge course' });
    expect(res.plan.capacity.plannedPeriods).toBe(p.capacity.plannedPeriods - (last.periods ?? 0));
    // the class syllabus still has it
    expect(sylOf('7', 'MAT')!.units[2]!.chapters[1]!.status).toBe('active');
    const back = ok<PlanSaveResultDto>(await putPlan(t, idA(), [entry(res.plan.chapters[9]!, { excluded: false })]));
    expect(back.plan.chapters[9]).toMatchObject({ excluded: false, excludeReason: null });
  });

  it('keeps an order of its own for a division only and asks to check the dates after a reorder', async () => {
    const t = await kiran();
    const p = await plan(t, idB(), MAT());
    const [c8, c9] = [p.chapters[8]!, p.chapters[9]!];
    const swap = [entry(c8, { order: 10 }), entry(c9, { order: 9 })];
    const ask = await putPlan(t, idB(), swap);
    expect([status(ask), code(ask)]).toEqual([409, 'CONFIRM_REQUIRED']);
    expect(warningsOf(ask).map((w) => w.key)).toEqual(['order_changed']);
    const res = ok<PlanSaveResultDto>(await putPlan(t, idB(), swap, { acknowledged: ['order_changed'] }));
    expect(res.plan.chapters.map((c) => c.chapterId).slice(8)).toEqual([c9.chapterId, c8.chapterId]);
    expect(res.plan.chapters.map((c) => c.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    // division A and the class order are unchanged
    expect((await plan(t, idA(), MAT())).chapters.map((c) => c.chapterId).slice(8)).toEqual([c8.chapterId, c9.chapterId]);
    expect(sylOf('7', 'MAT')!.units[2]!.chapters.map((c) => c.id)).toEqual([c8.chapterId, c9.chapterId]);
    // the order is read back on a later visit
    expect((await plan(await other(), idB(), MAT())).chapters[8]!.chapterId).toBe(c9.chapterId);
  });

  it('asks for the capacity to be confirmed when more periods are planned than the timetable has', async () => {
    const t = await kiran();
    const s = sylOf('7', 'MAT')!;
    const ops = s.units.flatMap((u) => u.chapters).map((c) => ({ op: 'set_periods', chapterId: c.id, periods: 99 }));
    ok(await call('POST', `${SYL}/syllabi/${s.id}/changes`, t, { reason: 'Revised periods for the new term', ops, clientRequestId: rid() }));
    const p = await plan(t, idB(), MAT());
    expect(p.capacity).toMatchObject({ short: true, plannedPeriods: 990 });
    const cap = p.warnings.find((w) => w.code === 'capacity')!;
    expect(cap).toMatchObject({ key: 'capacity', chapterId: null, field: null });
    expect(cap.message).toMatch(/990 periods planned, \d+ available before .*Shorten some chapters or confirm\./);
    const last = p.chapters[9]!;
    const ask = await putPlan(t, idB(), [entry(last, { end: last.start })]);
    expect([status(ask), code(ask)]).toEqual([409, 'CONFIRM_REQUIRED']);
    expect(warningsOf(ask).map((w) => w.key)).toEqual(['capacity']);
    expect(ok<PlanSaveResultDto>(await putPlan(t, idB(), [entry(last, { end: last.start })], { acknowledged: ['capacity'] })).saved).toBe(true);
  });

  it('keeps the dates of a chapter that was dropped from the syllabus and no longer lists it', async () => {
    const t = await kiran();
    const s = sylOf('7', 'MAT')!;
    const gone = s.units[1]!.chapters[3]!;
    ok(await call('POST', `${SYL}/syllabi/${s.id}/changes`, t, { reason: 'Chapter removed by the board', ops: [{ op: 'drop_chapter', chapterId: gone.id }], clientRequestId: rid() }));
    const p = await plan(t, idB(), MAT());
    expect(p.chapters).toHaveLength(9);
    expect(p.chapters.some((c) => c.chapterId === gone.id)).toBe(false);
    expect(getDb().chapterPlans.some((r) => r.chapterId === gone.id && r.divisionId === idB() && r.start)).toBe(true);
  });

  it('refuses a Trustee, a Coordinator out of scope, a teacher who is not allotted, a closed year and a suspended school', async () => {
    const t = await kiran();
    const c = (await plan(t, idB(), MAT())).chapters[9]!;
    const body = [entry(c, { end: c.start })];
    expect(code(await putPlan(await owner(), idB(), body))).toBe('READ_ONLY');
    expect(code(await putPlan(await sunil(), idB(), body))).toBe('OUT_OF_SCOPE');
    expect(code(await putPlan(await dipti(), idB(), body))).toBe('NOT_ALLOTTED');
    expect(code(await putPlan(await rohan(), idB(), body))).toBe('NOT_ALLOWED');
    const school = getDb().schools.find((s) => s.id === 'sch_bop')!;
    const was = school.status;
    school.status = 'suspended';
    expect(code(await putPlan(t, idB(), body))).toBe('SCHOOL_SUSPENDED');
    school.status = was;
    currentYear().status = 'closed';
    const closed = await call('PUT', planUrl(idB(), MAT()), t, { chapters: body, acknowledged: [], clientRequestId: rid() });
    expect([status(closed), code(closed)]).toEqual([409, 'YEAR_CLOSED']);
  });
});

describe('14c-1 Spread evenly (R12)', () => {
  const sixB = (): string => divisionId('6', 'B');
  const sixBTeacher = () => teacherOf(teacherCodeOf('6', 'B', 'MAT')!);

  it('previews the proposed dates without saving and defaults to today and the finish date of the settings', async () => {
    const t = await kiran();
    const res = ok<SpreadResultDto>(await spread(t, sixB(), {}));
    const p = await plan(t, sixB(), MAT());
    expect(res).toMatchObject({ applied: false, message: 'Preview: nothing saved.', start: today() > currentYear().start ? today() : currentYear().start, finish: p.finishDate });
    const d = res.divisions[0]!;
    expect(d.divisionLabel).toBe('6-B');
    expect(d.chapters).toHaveLength(10);
    expect(d.leftOut).toBe(0);
    expect(d.teachingDates).toBeGreaterThan(50);
    expect(d.chapters[0]).toMatchObject({ previousStart: null, previousEnd: null });
    expect(d.chapters.every((c) => c.teachingDays >= 1)).toBe(true);
    expect(d.chapters.reduce((n, c) => n + c.teachingDays, 0)).toBe(d.teachingDates);
    expect(d.chapters[9]!.end <= p.finishDate).toBe(true);
    expect(d.capacity.plannedPeriods).toBe(p.capacity.plannedPeriods);
    expect(getDb().chapterPlans.filter((r) => r.divisionId === sixB())).toEqual([]);
  });

  it('gives each chapter days in proportion to its periods and ends on the last teaching date', async () => {
    const res = ok<SpreadResultDto>(await spread(await kiran(), sixB(), {}));
    const d = res.divisions[0]!;
    const total = d.chapters.reduce((n, c) => n + (c.periods ?? 0), 0);
    d.chapters.forEach((c) => expect(Math.abs(c.teachingDays - (d.teachingDates * (c.periods ?? 0)) / total)).toBeLessThan(2.01));
    d.chapters.forEach((c, i) => {
      if (i > 0) expect(c.start > d.chapters[i - 1]!.end).toBe(true);
    });
  });

  it('saves for the teacher of the division and answers the saved plan on the next read', async () => {
    const t = await sixBTeacher();
    const preview = ok<SpreadResultDto>(await spread(t, sixB(), {}));
    const keys = preview.divisions.flatMap((d) => d.warnings.map((w) => w.key));
    const res = ok<SpreadResultDto>(await spread(t, sixB(), { apply: true, acknowledged: keys }));
    expect(res).toMatchObject({ applied: true, message: 'Dates saved for 6-B.' });
    const p = await plan(t, sixB(), MAT());
    expect(p.chapters.map((c) => [c.start, c.end])).toEqual(preview.divisions[0]!.chapters.map((c) => [c.start, c.end]));
    const staffId = teacherCodeOf('6', 'B', 'MAT');
    const name = getDb().people.find((x) => x.id === getDb().staff.find((r) => r.id === staffId)!.personId)!.name;
    expect(p.chapters.every((c) => c.setBy === name)).toBe(true);
    // the next spread shows the earlier dates as the "was" columns
    const again = ok<SpreadResultDto>(await spread(t, sixB(), {}));
    expect(again.divisions[0]!.chapters[0]).toMatchObject({ previousStart: p.chapters[0]!.start, previousEnd: p.chapters[0]!.end });
  });

  it('spreads other divisions of the class in the same step', async () => {
    const t = await kiran();
    const res = ok<SpreadResultDto>(await spread(t, divisionId('6', 'A'), { apply: true, alsoDivisionIds: [sixB()] }));
    expect(res.message).toBe('Dates saved for 6-A and 6-B.');
    expect(res.divisions.map((d) => d.divisionLabel)).toEqual(['6-A', '6-B']);
    expect((await plan(t, sixB(), MAT())).chapters.every((c) => c.start && c.end)).toBe(true);
    // a division of another class is refused
    expect(status(await spread(t, sixB(), { alsoDivisionIds: [idA()] }))).toBe(404);
  });

  it('uses the dates and the finish date of the request and refuses dates that do not work', async () => {
    const t = await kiran();
    const year = currentYear();
    const before = await spread(t, sixB(), { start: '2027-01-20', finish: '2027-01-10' });
    expect([status(before), code(before)]).toEqual([400, 'FINISH_BEFORE_START']);
    expect(code(await spread(t, sixB(), { start: addDays(year.start, -5), finish: '2026-12-01' }))).toBe('DATE_RANGE');
    expect(code(await spread(t, sixB(), { finish: addDays(year.end, 5) }))).toBe('DATE_RANGE');
    const sunday = nextSunday(addDays(year.start, 120));
    const none = await spread(t, sixB(), { start: sunday, finish: sunday });
    expect([status(none), code(none)]).toEqual([400, 'NO_TEACHING_DATES']);
    const few = await spread(t, sixB(), { start: addDays(sunday, 1), finish: addDays(sunday, 4) });
    expect(code(few)).toBe('NO_TEACHING_DATES');
    expect(message(few)).toMatch(/Move the finish date later/);
    expect(fields(await spread(t, sixB(), { start: 'soon' })).start).toBe('Choose a date');
    const short = ok<SpreadResultDto>(await spread(t, sixB(), { start: '2026-12-01', finish: '2027-01-29' }));
    expect(short.start).toBe('2026-12-01');
    expect(short.divisions[0]!.chapters[9]!.end <= '2027-01-29').toBe(true);
    expect(short.divisions[0]!.chapters[0]!.start >= '2026-12-01').toBe(true);
  });

  it('asks to confirm the warnings of a spread before saving it', async () => {
    const t = await kiran();
    const p = await plan(t, sixB(), MAT());
    const late = { finish: currentYear().end };
    const preview = ok<SpreadResultDto>(await spread(t, sixB(), late));
    expect(preview.divisions[0]!.warnings.map((w) => w.code)).toContain('after_finish');
    const ask = await spread(t, sixB(), { ...late, apply: true });
    expect([status(ask), code(ask)]).toEqual([409, 'CONFIRM_REQUIRED']);
    expect(getDb().chapterPlans.filter((r) => r.divisionId === sixB())).toEqual([]);
    const keys = warningsOf(ask).map((w) => w.key);
    expect(ok<SpreadResultDto>(await spread(t, sixB(), { ...late, apply: true, acknowledged: keys })).applied).toBe(true);
    expect(p.finishDate < currentYear().end).toBe(true);
  });

  it('leaves out chapters that are not for the division and keeps their dates', async () => {
    const t = await kiran();
    const p = await plan(t, idB(), MAT());
    const c = p.chapters[4]!;
    ok(await putPlan(t, idB(), [entry(c, { excluded: true, reason: 'Taught in the bridge course' })]));
    const res = ok<SpreadResultDto>(await spread(t, idB(), { apply: true, acknowledged: [] }));
    expect(res.divisions[0]).toMatchObject({ leftOut: 1 });
    expect(res.divisions[0]!.chapters).toHaveLength(9);
    const after = await plan(t, idB(), MAT());
    expect(after.chapters[4]).toMatchObject({ excluded: true, start: c.start, end: c.end });
  });

  it('refuses a teacher when a lock covers a chapter and always lets the office spread', async () => {
    const dt = await dipti();
    const r = await spread(dt, idA(), { apply: true });
    expect([status(r), code(r)]).toEqual([409, 'PLAN_LOCKED']);
    expect(ok<SpreadResultDto>(await spread(await kiran(), idA(), {})).applied).toBe(false);
    expect(code(await spread(await owner(), idA(), {}))).toBe('READ_ONLY');
    expect(code(await spread(await sunil(), idA(), {}))).toBe('OUT_OF_SCOPE');
    expect(code(await spread(await other(), idA(), {}))).toBe('NOT_ALLOTTED');
  });
});

describe('14c-1 locks (R14)', () => {
  it('locks a term for the class subject, tells the teachers and shows it in every division', async () => {
    const t = await anjali();
    const before = sms(/are locked for Term 2/);
    const res = ok<PlanLockResultDto>(await lock(t));
    expect(res.message).toBe('Planned dates are locked for Term 2.');
    expect(res.locks.map((l) => l.termName)).toEqual(['Term 1', 'Term 2']);
    expect(sms(/Planned dates of Class 7 Mathematics are locked for Term 2/)).toBeGreaterThan(before);
    const p = await plan(await dipti(), idA(), MAT());
    expect(p.chapters.every((c) => c.locked)).toBe(true);
    expect(p.can).toMatchObject({ edit: false, spread: false, reorder: false, exclude: false, request: true });
    expect(p.readOnlyReason).toBe('Planned dates are locked for Term 1 and Term 2. Send a request to the Coordinator.');
    expect((await plan(await other(), idB(), MAT())).can.edit).toBe(false);
    // the office is not locked out
    expect((await plan(await kiran(), idA(), MAT())).can.edit).toBe(true);
  });

  it('is idempotent, unlocks one term at a time and tells the teachers', async () => {
    const t = await anjali();
    ok(await lock(t));
    expect(ok<PlanLockResultDto>(await lock(t)).locks).toHaveLength(2);
    expect(getDb().planLocks).toHaveLength(2);
    const un = ok<PlanLockResultDto>(await lock(t, { termId: currentYear().terms[0]!.id, locked: false }));
    expect(un.message).toBe('Planned dates are unlocked for Term 1.');
    expect(un.locks.map((l) => l.termName)).toEqual(['Term 2']);
    expect(sms(/Planned dates of Class 7 Mathematics are unlocked for Term 1/)).toBeGreaterThan(0);
    expect(ok<PlanLockResultDto>(await lock(t, { termId: currentYear().terms[0]!.id, locked: false })).locks).toHaveLength(1);
    const p = await plan(await dipti(), idA(), MAT());
    expect(p.chapters.map((c) => c.locked)).toEqual([false, false, false, false, false, false, false, false, true, true]);
  });

  it('locks the whole year with a blank term', async () => {
    const res = ok<PlanLockResultDto>(await lock(await kiran(), { termId: null }));
    expect(res.locks.map((l) => l.termName)).toContain('Whole year');
    expect(res.message).toBe('Planned dates are locked for the whole year.');
    const p = await plan(await dipti(), idA(), MAT());
    expect(p.chapters.every((c) => c.locked)).toBe(true);
  });

  it('is for the Coordinator in scope, the Vice Principal and the Principal', async () => {
    expect(ok<PlanLockResultDto>(await lock(await vice())).locks).toHaveLength(2);
    expect(code(await lock(await sunil()))).toBe('OUT_OF_SCOPE');
    expect(code(await lock(await dipti()))).toBe('NOT_ALLOWED');
    expect(code(await lock(await owner()))).toBe('READ_ONLY');
    expect(code(await lock(await rohan()))).toBe('NOT_ALLOWED');
    const c11 = getDb().classSubjects.find((s) => s.classId === classId('11'))!;
    expect(code(await lock(await anjali(), { classId: classId('11'), subjectId: c11.subjectId, stream: c11.stream }))).toBe('OUT_OF_SCOPE');
  });

  it('refuses a draft, a term of another year, a subject the class does not take and a closed year', async () => {
    const t = await kiran();
    expect(code(await lock(t, { classId: classId('9'), subjectId: subjectId('SCI') }))).toBe('NOT_PUBLISHED');
    const bad = await lock(t, { termId: 'trm_nope' });
    expect(code(bad)).toBe('VALIDATION_ERROR');
    expect(fields(bad).termId).toBeTruthy();
    expect(code(await lock(t, { subjectId: 'sub_nope' }))).toBe('NOT_A_CLASS_SUBJECT');
    expect(status(await lock(t, { classId: 'cls_nope' }))).toBe(404);
    currentYear().status = 'closed';
    expect(code(await lock(t))).toBe('YEAR_CLOSED');
  });
});

describe('14c-1 date-change requests (R14, 3.5)', () => {
  it('shows each person the requests they may see, with what they can do', async () => {
    const mine = await requests(await dipti());
    expect(mine).toMatchObject({ total: 1, counts: { pending: 1, decided: 0 } });
    expect(mine.items[0]).toMatchObject({ number: 'PCR/26/0001', status: 'pending', divisionLabel: '7-A', classLabel: 'Class 7', subjectName: 'Mathematics', can: { withdraw: true, decide: false }, readOnlyReason: 'You cannot decide your own request.' });
    const p = await requests(await kiran());
    expect(p.items[0]).toMatchObject({ can: { withdraw: false, decide: true }, readOnlyReason: null });
    expect(p.items[0]!.chapterName).toBeTruthy();
    expect((await requests(await anjali())).total).toBe(1);
    expect((await requests(await sunil())).total).toBe(0);
    expect((await requests(await isha())).total).toBe(0);
    expect((await requests(await other())).total).toBe(0);
    const tr = await requests(await owner());
    expect(tr.items[0]).toMatchObject({ can: { withdraw: false, decide: false }, readOnlyReason: 'Trustees can read requests but not decide them.' });
  });

  it('filters by status, division and subject', async () => {
    const t = await kiran();
    expect((await requests(t, { status: 'pending' })).total).toBe(1);
    expect((await requests(t, { status: 'decided' })).total).toBe(0);
    expect((await requests(t, { divisionId: idB() })).total).toBe(0);
    expect((await requests(t, { divisionId: idA(), subjectId: MAT() })).total).toBe(1);
    expect((await requests(t, { subjectId: subjectId('SCI') })).total).toBe(0);
  });

  it('raises a request for a locked chapter, numbers it and tells the people who decide', async () => {
    const t = await dipti();
    const p = await plan(t, idA(), MAT());
    const chapter = p.chapters[1]!;
    const before = sms(/asks to change the dates of/);
    const res = ok<PlanRequestResultDto>(await raise(t, chapter));
    expect(res.message).toBe('Request sent to the Coordinator.');
    expect(res.request).toMatchObject({ number: 'PCR/26/0002', status: 'pending', oldStart: chapter.start, oldEnd: chapter.end, newStart: addDays(chapter.start!, 1), chapterId: chapter.chapterId, can: { withdraw: true, decide: false } });
    expect(sms(/asks to change the dates of/)).toBeGreaterThan(before);
    expect((await plan(t, idA(), MAT())).chapters[1]!.openRequestId).toBe(res.request.id);
    expect((await requests(await kiran())).total).toBe(2);
  });

  it('answers the same request for the same request id and refuses a second open one for a chapter', async () => {
    const t = await dipti();
    const p = await plan(t, idA(), MAT());
    const chapter = p.chapters[1]!;
    const cid = rid();
    const a = ok<PlanRequestResultDto>(await raise(t, chapter, { clientRequestId: cid }));
    const b = ok<PlanRequestResultDto>(await raise(t, chapter, { clientRequestId: cid }));
    expect(b.request.id).toBe(a.request.id);
    expect(getDb().planChangeRequests).toHaveLength(2);
    const dup = await raise(t, chapter);
    expect([status(dup), code(dup)]).toEqual([409, 'REQUEST_OPEN']);
    expect(code(await raise(t, p.chapters[0]!))).toBe('REQUEST_OPEN');
  });

  it('refuses an unlocked chapter, a short reason, bad dates and a chapter that is not there', async () => {
    const t = await dipti();
    const p = await plan(t, idA(), MAT());
    const open = p.chapters[9]!;
    expect(code(await raise(t, open, { start: addDays(open.start!, 1), end: addDays(open.end!, 1) }))).toBe('NOT_LOCKED');
    const locked = p.chapters[2]!;
    const short = await raise(t, locked, { reason: 'later' });
    expect([status(short), code(short)]).toEqual([400, 'VALIDATION_ERROR']);
    expect(fields(short).reason).toBe('Write 10 to 200 characters');
    const back = await raise(t, locked, { start: '2026-12-10', end: '2026-12-01' });
    expect(code(back)).toBe('DATE_RANGE');
    expect(code(await raise(t, locked, { start: addDays(currentYear().end, 1), end: addDays(currentYear().end, 2) }))).toBe('DATE_RANGE');
    expect(fields(await raise(t, locked, { start: 'next week' })).start).toBe('Choose a date');
    expect(status(await raise(t, locked, { chapterId: 'syc_nope' }))).toBe(404);
    expect(getDb().planChangeRequests).toHaveLength(1);
  });

  it('is for the teacher of the division only', async () => {
    const p = await plan(await kiran(), idA(), MAT());
    const c = p.chapters[1]!;
    expect(code(await raise(await kiran(), c))).toBe('NOT_ALLOWED');
    expect(message(await raise(await kiran(), c))).toBe('You can change these dates directly.');
    expect(code(await raise(await other(), c))).toBe('NOT_ALLOTTED');
    expect(code(await raise(await owner(), c))).toBe('READ_ONLY');
    expect(code(await raise(await rohan(), c))).toBe('NOT_ALLOWED');
    currentYear().status = 'closed';
    expect(code(await raise(await dipti(), c))).toBe('YEAR_CLOSED');
  });

  it('lets only the teacher who sent a request withdraw it, once', async () => {
    const id = seeded().id;
    expect(status(await call('POST', `${SYL}/plan-requests/${id}/withdraw`, await other()))).toBe(404);
    expect(code(await call('POST', `${SYL}/plan-requests/${id}/withdraw`, await kiran()))).toBe('NOT_ALLOWED');
    const res = ok<PlanRequestResultDto>(await call('POST', `${SYL}/plan-requests/${id}/withdraw`, await dipti()));
    expect(res).toMatchObject({ message: 'Request withdrawn.', request: { status: 'withdrawn', can: { withdraw: false, decide: false } } });
    const again = await call('POST', `${SYL}/plan-requests/${id}/withdraw`, await dipti());
    expect([status(again), code(again)]).toEqual([409, 'ALREADY_DECIDED']);
    expect(code(await decide(await kiran(), id, { decision: 'approve' }))).toBe('ALREADY_DECIDED');
    expect((await plan(await dipti(), idA(), MAT())).chapters[0]!.openRequestId).toBeNull();
    // a withdrawn request frees the chapter for a new one
    const c = (await plan(await dipti(), idA(), MAT())).chapters[0]!;
    expect(ok<PlanRequestResultDto>(await raise(await dipti(), c)).request.number).toBe('PCR/26/0002');
    expect((await requests(await kiran(), { status: 'decided' })).total).toBe(1);
  });

  it('changes the dates at once when the Principal approves and writes the history', async () => {
    const r = seeded();
    const before = (await plan(await kiran(), idA(), MAT())).chapters[0]!;
    const told = sms(/Your date change for .* is approved/);
    const res = ok<PlanRequestResultDto>(await decide(await kiran(), r.id, { decision: 'approve', note: 'Fine, revision week added' }));
    expect(res).toMatchObject({ message: 'Approved: the dates changed.', request: { status: 'approved', decidedBy: 'Kiran Desai', note: 'Fine, revision week added', can: { withdraw: false, decide: false } } });
    expect(sms(/Your date change for .* is approved/)).toBeGreaterThan(told);
    const after = (await plan(await kiran(), idA(), MAT())).chapters[0]!;
    expect([after.start, after.end]).toEqual([r.newStart, r.newEnd]);
    expect(after.setBy).toBe('Kiran Desai');
    expect(after.history.at(-1)).toMatchObject({ by: 'Kiran Desai', oldStart: before.start, oldEnd: before.end, newStart: r.newStart, newEnd: r.newEnd });
    expect(after.openRequestId).toBeNull();
    // the lock stays: the teacher still cannot change that chapter directly
    const dt = await dipti();
    expect(code(await putPlan(dt, idA(), [entry(after, { end: addDays(after.end!, -1) })]))).toBe('PLAN_LOCKED');
    const twice = await decide(await kiran(), r.id, { decision: 'approve' });
    expect([status(twice), code(twice)]).toEqual([409, 'ALREADY_DECIDED']);
  });

  it('needs a note of 3 to 200 characters to reject and leaves the dates as they were', async () => {
    const r = seeded();
    const t = await anjali();
    const bare = await decide(t, r.id, { decision: 'reject' });
    expect([status(bare), code(bare)]).toEqual([400, 'NOTE_REQUIRED']);
    expect(fields(bare).note).toBe('Write 3 to 200 characters');
    expect(code(await decide(t, r.id, { decision: 'reject', note: 'no' }))).toBe('NOTE_REQUIRED');
    expect(code(await decide(t, r.id, { decision: 'reject', note: 'x'.repeat(201) }))).toBe('NOTE_REQUIRED');
    const told = sms(/was not approved: Exam week is fixed/);
    const res = ok<PlanRequestResultDto>(await decide(t, r.id, { decision: 'reject', note: 'Exam week is fixed' }));
    expect(res.request).toMatchObject({ status: 'rejected', note: 'Exam week is fixed', decidedBy: 'Anjali Mehta' });
    expect(res.message).toBe('Request not approved. The teacher is told.');
    expect(sms(/was not approved: Exam week is fixed/)).toBeGreaterThan(told);
    const c = (await plan(t, idA(), MAT())).chapters[0]!;
    expect([c.start, c.end]).toEqual([r.oldStart, r.oldEnd]);
    expect(code(await decide(t, r.id, { decision: 'maybe' }))).toBe('ALREADY_DECIDED');
  });

  it('never lets a person decide their own request', async () => {
    const own = { ...seeded(), id: 'pcr_own', number: 'PCR/26/0009', seq: 9, raisedByPersonId: 'per_anjali', raisedByName: 'Anjali Mehta', clientRequestId: 'own' };
    getDb().planChangeRequests.push(own);
    const mine = (await requests(await anjali())).items.find((i) => i.id === 'pcr_own')!;
    expect(mine).toMatchObject({ can: { decide: false }, readOnlyReason: 'You cannot decide your own request.' });
    const r = await decide(await anjali(), 'pcr_own', { decision: 'approve' });
    expect([status(r), code(r)]).toEqual([403, 'NOT_ALLOWED']);
    expect(message(r)).toBe('You cannot decide your own request.');
    expect(ok<PlanRequestResultDto>(await decide(await kiran(), 'pcr_own', { decision: 'reject', note: 'Not now' })).request.status).toBe('rejected');
  });

  it('is decided by builders in scope only', async () => {
    const id = seeded().id;
    expect(code(await decide(await dipti(), id, { decision: 'approve' }))).toBe('NOT_ALLOWED');
    expect(code(await decide(await owner(), id, { decision: 'approve' }))).toBe('READ_ONLY');
    expect(status(await decide(await sunil(), id, { decision: 'approve' }))).toBe(404);
    expect(status(await decide(await kiran(), 'pcr_nope', { decision: 'approve' }))).toBe(404);
    expect(ok<PlanRequestResultDto>(await decide(await vice(), id, { decision: 'approve' })).request.decidedBy).toBeTruthy();
  });

  it('keeps requests and decisions out of a closed year and a suspended school', async () => {
    const id = seeded().id;
    const [kt, dt] = [await kiran(), await dipti()];
    const school = getDb().schools.find((s) => s.id === 'sch_bop')!;
    const was = school.status;
    school.status = 'suspended';
    expect(code(await decide(kt, id, { decision: 'approve' }))).toBe('SCHOOL_SUSPENDED');
    expect(code(await call('POST', `${SYL}/plan-requests/${id}/withdraw`, dt))).toBe('SCHOOL_SUSPENDED');
    school.status = was;
    currentYear().status = 'closed';
    const r = await decide(kt, id, { decision: 'approve' });
    expect([status(r), code(r)]).toEqual([409, 'YEAR_CLOSED']);
    expect(seeded().status).toBe('pending');
  });
});
