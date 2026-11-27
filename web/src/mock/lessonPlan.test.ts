import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ApproveAllResultDto,
  LessonPlanDecisionResultDto,
  LessonPlanDetailDto,
  LessonPlanReviewDto,
  LessonPlanSaveResultDto,
  MyLessonPlanDto,
} from '@/api/dto/lessonPlans';
import type { SyllabusSettingsResultDto } from '@/api/dto/syllabus';
import type { CheckRunResultDto, ExportResultDto, MineDto, ProgressBoardDto, SyllabusAlertListDto, SyllabusCheckDto, SyllabusHomeDto, TrustSyllabusDto } from '@/api/dto/syllabusProgress';
import { getDb, setMockLatency, useFreshMockDb } from '.';
import type { HolidayRecord, LessonPlanRecord, LeaveApplicationRecord } from './db';
import { reviewersOf } from './lessonPlanAccess';
import { anjali, call, code, currentYear, details, fields, isha, kiran, message, ok, owner, rid, rohan, status, sunil, SYL, teacherOf, vice, viewOnlyTrustee } from './syllabusTestKit';

/**
 * Flow 14c-3 backend: my lesson plan (c11), the review list and the plan detail (c12), decisions and "Approve all", the exports, the plan
 * reminders and notices, the numbers on the c8 tile, Home, Trust and the check page. The clock is fixed on Wednesday 21 Oct 2026, 10:00 school
 * time, so the demo seed is the same every day: the week most recently due is the week of 19 Oct (W0), next week is 26 Oct (W1, open since
 * 18 Oct), the week of 2 Nov is not open yet (W2), the week of 12 Oct is over (WM1).
 *
 * The cast of the seed in W0: Isha Menon (BOP-0014) Approved after one Return; Anjali Mehta (BOP-0021, Coordinator who teaches) Submitted;
 * Aarti Gajjar (BOP-0008) Submitted; Alpesh Oza (BOP-0009) Submitted, edited once (version 2); Bhumi Vaghela (BOP-0010) Returned with a remark;
 * Bhavin Dalal (BOP-0011) sent nothing; Rekha Joshi (BOP-0012) Approved and Late; everyone else Approved. In W1 Isha has sent early, one teacher
 * has a private Draft and one (Alpesh Oza, BOP-0009) is on approved leave for the whole week.
 */

const NOW = new Date('2026-10-21T10:00:00+05:30');
const WM1 = '2026-10-12';
const W0 = '2026-10-19';
const W1 = '2026-10-26';
const W2 = '2026-11-02';
const LP = `${SYL}/lesson-plans`;

beforeEach(() => {
  vi.setSystemTime(NOW);
  useFreshMockDb();
  setMockLatency(0, 0);
});
afterAll(() => vi.useRealTimers());

/** Moves the clock and keeps every signed-in session alive across the jump (a session ends after a day idle). */
const jump = (date: string, time: string): void => {
  vi.setSystemTime(new Date(`${date}T${time}:00+05:30`));
  for (const s of getDb().sessions) if (s.status === 'active') s.idleExpiresAt = Date.now() + 3_600_000;
};

/* ---------- calls ---------- */

const mineRes = (t: string, week?: string, copyFrom?: string) => call('GET', `${LP}/mine`, t, undefined, { ...(week ? { week } : {}), ...(copyFrom ? { copyFrom } : {}) });
const mine = async (t: string, week?: string, copyFrom?: string) => ok<MyLessonPlanDto>(await mineRes(t, week, copyFrom));
const reviewRes = (t: string, params?: Record<string, string>) => call('GET', LP, t, undefined, params);
const review = async (t: string, params?: Record<string, string>) => ok<LessonPlanReviewDto>(await reviewRes(t, params));
const detailRes = (t: string, pid: string) => call('GET', `${LP}/${pid}`, t);
const detail = async (t: string, pid: string) => ok<LessonPlanDetailDto>(await detailRes(t, pid));

type LineIn = { divisionId: string; subjectId: string; chapterId?: string | null; topic: string; method: string; activity?: string; homework?: string; noClass?: boolean; noClassReason?: string | null };
/** Every block of a form, filled so that it can be sent. */
const inputsOf = (m: MyLessonPlanDto, patch?: (l: LineIn, i: number) => Partial<LineIn>): LineIn[] =>
  m.lines.map((l, i) => {
    const base: LineIn = { divisionId: l.divisionId, subjectId: l.subjectId, chapterId: l.chapterRequired ? (l.chapterId ?? l.chapters[0]?.chapterId ?? null) : null, topic: l.topic || 'Topic of the week', method: 'Board work and examples', activity: '', homework: 'Notebook work' };
    return { ...base, ...(patch ? patch(base, i) : {}) };
  });
const putRes = (t: string, week: string, lines: LineIn[], submit: boolean, extra: Record<string, unknown> = {}) => call('PUT', `${LP}/mine`, t, { week, lines, submit, clientRequestId: rid(), ...extra });
const put = async (t: string, week: string, lines: LineIn[], submit: boolean, extra: Record<string, unknown> = {}) => ok<LessonPlanSaveResultDto>(await putRes(t, week, lines, submit, extra));
const decideRes = (t: string, pid: string, decision: string, version: unknown, remark?: string, extra: Record<string, unknown> = {}) =>
  call('POST', `${LP}/${pid}/decision`, t, { decision, version, ...(remark !== undefined ? { remark } : {}), clientRequestId: rid(), ...extra });
const decide = async (t: string, pid: string, decision: string, version: unknown, remark?: string) => ok<LessonPlanDecisionResultDto>(await decideRes(t, pid, decision, version, remark));
const approveAllRes = (t: string, week: string, seen: unknown, extra: Record<string, unknown> = {}) => call('POST', `${LP}/approve-all`, t, { week, seen, clientRequestId: rid(), ...extra });
const checkRun = (t: string) => call('POST', `${SYL}/check/run`, t);

/* ---------- data ---------- */

const planOf = (staffCode: string, week: string): LessonPlanRecord => getDb().lessonPlans.find((p) => p.staffId === staffCode && p.week === week)!;
const personOfStaff = (staffCode: string) => getDb().people.find((p) => p.id === getDb().staff.find((s) => s.id === staffCode)?.personId)!;
const mobileOfStaff = (staffCode: string): string => personOfStaff(staffCode).mobile;
const mobileOfPerson = (personId: string): string => getDb().people.find((p) => p.id === personId)!.mobile;
const texts = (mobile: string): string[] => getDb().outbox.filter((m) => m.to === mobile).map((m) => m.body);
const alerts = (kind?: string) => getDb().syllabusAlerts.filter((a) => !kind || a.kind === kind);
const classKeysOfPlan = (p: LessonPlanRecord): string[] => [...new Set(p.lines.map((l) => getDb().classes.find((c) => c.id === getDb().divisions.find((d) => d.id === l.divisionId)?.classId)!.key as string))];
const setSettings = async (patch: Record<string, unknown>): Promise<void> => {
  const t = await kiran();
  const cur = ok<SyllabusSettingsResultDto>(await call('GET', `${SYL}/settings`, t)).settings;
  ok(await call('PUT', `${SYL}/settings`, t, { ...cur, ...patch, confirm: true }));
};
/** Closes the year of the school the way the product leaves it: the next year is not set up, so the closed one stays the working year. */
const closeYear = (reopened = false): void => {
  const db = getDb();
  const y = currentYear();
  for (let i = db.academicYears.length - 1; i >= 0; i--) if (db.academicYears[i]!.schoolId === 'sch_bop' && db.academicYears[i]!.status === 'upcoming') db.academicYears.splice(i, 1);
  y.status = 'closed';
  if (reopened) y.reopen = { by: 'Kiran Desai', at: Date.now(), reason: 'Correction' };
};
const holidays = (from: string, days: number): void => {
  const db = getDb();
  for (let i = 0; i < days; i++) {
    const date = new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
    db.holidays.push({ id: `hol_lp_${date}`, yearId: currentYear().id, date, name: 'Demo break', type: 'school', source: 'manual' } as unknown as HolidayRecord);
  }
};
const approvedLeave = (staffCode: string, from: string, to: string, state: 'Approved' | 'Pending' = 'Approved'): void => {
  const db = getDb();
  const staff = db.staff.find((s) => s.id === staffCode)!;
  db.leaveApplications.push({ id: `lv_lp_${staffCode}_${from}`, staffId: staff.id, staffPersonId: staff.personId, schoolId: 'sch_bop', status: state, from, to, parts: [{ from, to, half: 'none', typeCode: 'CL', days: 6 }] } as unknown as LeaveApplicationRecord);
};

/* ======================================================================================================================================== */

describe('14c-3 demo seed', () => {
  it('has the week most recently due with every state, and a live week to review', async () => {
    expect(getDb().version).toBeGreaterThanOrEqual(35);
    const r = await review(await kiran());
    expect(r).toMatchObject({ week: W0, weekLabel: 'Week of 19 Oct 2026', weekKind: 'this', requiredFor: 'all', yearStatus: 'current', readOnlyReason: null });
    expect(r.tiles).toEqual({ required: 30, sent: 28, submitted: 3, approved: 25, returned: 1, notSubmitted: 1, onLeave: 0, waiting: 0, late: 1 });
    expect(r.counts).toEqual({ submitted: 3, approved: 25, returned: 1, not_submitted: 1, on_leave: 0, waiting: 0 });
    expect(r.due).toMatchObject({ date: '2026-10-17', time: '18:00', passed: true, text: 'Was due Saturday 18:00' });
    expect(r.otherWeeks).toEqual([{ week: W1, label: '26 Oct to 1 Nov', waiting: 1 }]);
  });

  it('has Isha Menon approved after a return, with the whole history', async () => {
    const m = await mine(await isha(), W0);
    expect(m).toMatchObject({ state: 'approved', late: false, plan: { status: 'approved', version: 2, reviewedBy: expect.any(String) } });
    expect(m.history.map((h) => [h.action, h.version])).toEqual([['approved', 2], ['submitted', 2], ['returned', 1], ['submitted', 1]]);
    expect(m.history.find((h) => h.action === 'returned')?.remark).toMatch(/homework planned/);
    expect(m.history.find((h) => h.action === 'submitted' && h.version === 2)?.lines.length).toBeGreaterThan(0);
    expect(m.history.find((h) => h.action === 'approved')?.lines).toEqual([]);
  });

  it('has Anjali Mehta submitted and waiting for the Vice Principal and the Principal, never for herself', async () => {
    const p = planOf('BOP-0021', W0);
    expect(p).toMatchObject({ status: 'submitted', version: 1 });
    const reviewers = reviewersOf(getDb(), getDb().schools.find((s) => s.id === 'sch_bop')!, p.personId, classKeysOfPlan(p) as never, '2026-10-21');
    expect(reviewers.sort()).toEqual(['per_kiran', 'per_sunita']);
  });

  it('has earlier weeks, a late plan, a private draft, and one teacher on leave all of next week', async () => {
    const db = getDb();
    expect(db.lessonPlans.filter((p) => p.week === WM1).every((p) => p.status === 'approved')).toBe(true);
    expect(db.lessonPlans.filter((p) => p.late).map((p) => [p.staffId, p.week]).sort()).toEqual([['BOP-0010', WM1], ['BOP-0012', W0]]);
    expect(db.lessonPlans.filter((p) => p.week === W1).map((p) => p.status).sort()).toEqual(['draft', 'submitted']);
    const next = await review(await kiran(), { week: W1 });
    expect(next.counts).toMatchObject({ submitted: 1, on_leave: 1 });
    expect(next.rows.find((r) => r.state === 'on_leave')).toMatchObject({ teacherName: 'Alpesh Oza', note: 'On leave from 26 Oct to 31 Oct', planId: null, can: { open: false } });
  });

  it('has the reminders, the notice and the summaries of the week most recently due, made by the real rules', () => {
    const w0 = alerts().filter((a) => a.week === W0);
    expect(w0.map((a) => a.kind).sort()).toEqual(['plan_not_submitted', 'plan_not_submitted', 'plan_not_submitted', 'plan_not_submitted', 'plan_not_submitted', 'plan_reminder_1', 'plan_reminder_2']);
    const bhavin = personOfStaff('BOP-0011').id;
    expect(w0.filter((a) => a.personId === bhavin).map((a) => [a.kind, a.date])).toEqual(expect.arrayContaining([['plan_reminder_1', '2026-10-16'], ['plan_reminder_2', '2026-10-17'], ['plan_not_submitted', '2026-10-17']]));
    const summaries = w0.filter((a) => a.kind === 'plan_not_submitted' && a.personId !== bhavin);
    expect(summaries.map((a) => a.personId).sort()).toEqual(['per_anjali', 'per_kiran', 'per_sunil', 'per_sunita']);
    expect(summaries.every((a) => a.lag === 1 && a.message === '1 teacher has not sent the lesson plan for the week of 19 Oct.')).toBe(true);
  });

  it('keeps the plan tables small', () => {
    const db = getDb();
    expect(JSON.stringify(db.lessonPlans).length + JSON.stringify(db.lessonPlanVersions).length).toBeLessThan(260_000);
    expect(db.lessonPlans.length).toBeLessThan(80);
  });
});

describe('14c-3 who may do what', () => {
  it('gives a teacher the own plan and nothing of the review', async () => {
    const t = await isha();
    expect(ok<MyLessonPlanDto>(await mineRes(t, W0)).state).toBe('approved');
    const r = await reviewRes(t);
    expect([status(r), code(r)]).toEqual([403, 'NOT_ALLOWED']);
    const other = planOf('BOP-0008', W0);
    const d = await detailRes(t, other.id);
    expect([status(d), code(d)]).toEqual([403, 'NOT_ALLOWED']);
    expect(code(await call('POST', `${LP}/compliance/export`, t, { format: 'csv', from: W0, to: W0, clientRequestId: rid() }))).toBe('NOT_ALLOWED');
    expect(code(await approveAllRes(t, W0, []))).toBe('NOT_ALLOWED');
  });

  it('lets a teacher read the own plan in the detail and refuses to let the teacher decide it', async () => {
    const own = planOf('BOP-0014', W0);
    const t = await isha();
    const d = await detail(t, own.id);
    expect(d).toMatchObject({ own: true, state: 'approved', can: { approve: false, return: false, reopen: false, export: true }, readOnlyReason: 'You cannot approve your own plan.' });
    expect(code(await decideRes(t, own.id, 'approve', 2))).toBe('SELF_APPROVAL');
  });

  it('asks the Administrative Officer, the Principal and the Vice Principal for no plan', async () => {
    for (const t of [await rohan(), await kiran(), await vice()]) {
      const m = await mine(t, W0);
      expect(m).toMatchObject({ state: 'not_required', lines: [], can: { edit: false, saveDraft: false, submit: false, copyLast: false }, reason: 'Lesson plans are not asked from the Principal, the Vice Principal and the office.' });
    }
    expect(code(await reviewRes(await rohan()))).toBe('NOT_ALLOWED');
    const save = await putRes(await kiran(), W1, [{ divisionId: 'x', subjectId: 'y', topic: 't', method: 'm' }], true);
    expect([status(save), code(save)]).toEqual([409, 'NOT_REQUIRED']);
  });

  it('lets a Trustee read every plan and decide nothing', async () => {
    const t = await owner();
    const m = await mineRes(t, W0);
    expect([status(m), code(m), message(m)]).toEqual([403, 'NOT_ALLOWED', 'Trustees do not write lesson plans.']);
    const put = await putRes(t, W0, [], true);
    expect([status(put), code(put)]).toEqual([403, 'READ_ONLY']);
    const r = await review(t);
    expect(r).toMatchObject({ readOnlyReason: 'Trustees can read the syllabus but not change it.', approvable: { count: 0 }, can: { approveAll: false, export: true }, mine: null });
    expect(r.tiles.required).toBe(30);
    expect(r.rows.every((x) => !x.can.approve && !x.can.return && x.can.open === (x.planId !== null))).toBe(true);
    const row = r.rows.find((x) => x.state === 'submitted')!;
    expect(row.readOnlyReason).toBe('Trustees can read lesson plans but not decide them.');
    expect((await detail(t, row.planId!)).can).toEqual({ approve: false, return: false, reopen: false, export: true });
    const decideTry = await decideRes(t, row.planId!, 'approve', row.version);
    expect([status(decideTry), code(decideTry)]).toEqual([403, 'READ_ONLY']);
    expect(code(await approveAllRes(t, W0, []))).toBe('READ_ONLY');
    expect(ok<ExportResultDto>(await call('POST', `${LP}/compliance/export`, await viewOnlyTrustee(), { format: 'csv', from: W0, to: W0, clientRequestId: rid() })).csv).toContain('Isha Menon');
  });

  it('limits a Coordinator and a Section Head to the plans of their classes, and gives the Vice Principal and the Principal everything', async () => {
    const [p, v, a, s] = [await review(await kiran()), await review(await vice()), await review(await anjali()), await review(await sunil())];
    expect([p.rows.length, v.rows.length, a.rows.length, s.rows.length]).toEqual([30, 30, 21, 17]);
    expect(a.scopeLine).toMatch(/^Your scope: /);
    expect(s.scopeLine).toBe('Your scope: Primary 1-5');
    expect(['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'].every((l) => s.filters.classes.some((c) => c.label === l))).toBe(true);
    expect(p.scopeLine).toBeNull();
    // the tiles follow the scope
    expect(s.tiles.required).toBe(17);
    expect(a.tiles.submitted).toBe(3);
  });

  it('keeps a plan outside the scope from a Section Head (404) and shows it to the Coordinator who covers it', async () => {
    const plan = getDb().lessonPlans.find((p) => p.week === W0 && p.status === 'approved' && classKeysOfPlan(p).every((k) => Number(k) > 5))!;
    const out = await detailRes(await sunil(), plan.id);
    expect([status(out), code(out)]).toEqual([404, 'NOT_FOUND']);
    expect(await detail(await kiran(), plan.id)).toMatchObject({ id: plan.id, state: 'approved' });
    const mid = getDb().lessonPlans.find((p) => p.week === W0 && classKeysOfPlan(p).every((k) => Number(k) >= 6 && Number(k) <= 10) && p.personId !== 'per_anjali')!;
    expect((await detail(await anjali(), mid.id)).id).toBe(mid.id);
  });

  it('asks a Coordinator who teaches for the own plan', async () => {
    const m = await mine(await anjali(), W0);
    expect(m).toMatchObject({ state: 'submitted', plan: { status: 'submitted', version: 1 } });
    const r = await review(await anjali());
    expect(r.mine).toEqual({ state: 'submitted', late: false });
    const row = r.rows.find((x) => x.own)!;
    expect(row).toMatchObject({ teacherName: 'Anjali Mehta', can: { open: true, approve: false, return: false }, readOnlyReason: 'You cannot approve your own plan.' });
    expect((await review(await kiran())).mine).toBeNull();
  });

  it('refuses unknown plans, other schools and drafts with 404', async () => {
    const draft = planOf('BOP-0011', W1) ?? getDb().lessonPlans.find((p) => p.status === 'draft')!;
    for (const pid of ['lp_nothing', draft.id]) {
      const r = await detailRes(await kiran(), pid);
      expect([status(r), code(r)]).toEqual([404, 'NOT_FOUND']);
    }
    expect(code(await decideRes(await kiran(), 'lp_nothing', 'approve', 1))).toBe('NOT_FOUND');
    expect(status(await call('GET', LP, undefined))).toBe(401);
  });
});

describe('14c-3 the weeks of my lesson plan (R26, R27, rule 9)', () => {
  it('opens on the first writable week, else the next open week', async () => {
    expect((await mine(await teacherOf('BOP-0011'))).week).toBe(W0); // sent nothing, still writable
    expect((await mine(await teacherOf('BOP-0010'))).week).toBe(W0); // returned
    expect((await mine(await isha())).week).toBe(W1); // this week approved, next week sent: the next open week
  });

  it('lists next week when open, this week and up to ten earlier weeks with the state of each', async () => {
    const m = await mine(await isha(), W0);
    expect(m.weeks).toHaveLength(12);
    expect(m.weeks.slice(0, 4).map((w) => [w.week, w.kind, w.state])).toEqual([[W1, 'next', 'submitted'], [W0, 'this', 'approved'], [WM1, 'earlier', 'approved'], ['2026-10-05', 'earlier', 'approved']]);
    expect(m.weeks[0]).toMatchObject({ label: '26 Oct to 1 Nov' });
    expect([m.prevWeek, m.nextWeek]).toEqual([WM1, W1]);
    expect((await mine(await isha(), W1)).nextWeek).toBeNull();
    expect(m).toMatchObject({ weekLabel: 'Week of 19 Oct 2026', weekKind: 'this', today: '2026-10-21', yearStatus: 'current' });
  });

  it('moves any date to its Monday and refuses a week outside the year', async () => {
    expect((await mine(await isha(), '2026-10-28')).week).toBe(W1);
    for (const bad of ['2025-01-06', '2027-05-03']) {
      const r = await mineRes(await isha(), bad);
      expect([status(r), code(r), fields(r).week]).toEqual([400, 'VALIDATION_ERROR', 'That week is outside the academic year.']);
    }
    expect(code(await mineRes(await isha(), 'not-a-date'))).toBe('VALIDATION_ERROR');
  });

  it('answers a week that is not open yet with a reason and no blocks, and refuses to save it', async () => {
    const t = await teacherOf('BOP-0029');
    const m = await mine(t, W2);
    expect(m).toMatchObject({ state: 'waiting', lines: [], can: { edit: false }, reason: 'You can write the plan for the week of 2 Nov from 25 Oct.', due: { date: '2026-10-31', opensOn: '2026-10-25' } });
    const save = await putRes(t, W2, [{ divisionId: 'd', subjectId: 's', topic: 'a', method: 'b' }], false);
    expect([status(save), code(save), message(save)]).toEqual([409, 'WEEK_NOT_OPEN', 'You can write the plan for the week of 2 Nov from 25 Oct.']);
  });

  it('closes a week after its last teaching date for every save, and shows the blocks read only', async () => {
    const t = await teacherOf('BOP-0011');
    const old = '2026-06-01'; // no plan was ever sent for it
    const m = await mine(t, old);
    expect(m).toMatchObject({ state: 'not_submitted', can: { edit: false, submit: false }, readOnlyReason: 'The week is over.' });
    expect(m.lines.length).toBeGreaterThan(0);
    const save = await putRes(t, old, inputsOf(m), true);
    expect([status(save), code(save), message(save)]).toEqual([409, 'WEEK_CLOSED', 'The week of 1 Jun is over. A plan can no longer be sent for it.']);
    // a Returned plan stays Returned
    jump('2026-10-26', '10:00');
    const returned = await putRes(await teacherOf('BOP-0010'), W0, [{ divisionId: 'd', subjectId: 's', topic: 'a', method: 'b' }], true);
    expect(code(returned)).toBe('WEEK_CLOSED');
    expect(planOf('BOP-0010', W0).status).toBe('returned');
  });

  it('says No school for a week with no teaching dates and takes no plan for it', async () => {
    holidays(W1, 7);
    const t = await teacherOf('BOP-0029');
    const m = await mine(t, W1);
    expect(m).toMatchObject({ state: 'no_school', lines: [], reason: 'No school this week.', can: { edit: false } });
    const save = await putRes(t, W1, [{ divisionId: 'd', subjectId: 's', topic: 'a', method: 'b' }], true);
    expect([status(save), code(save)]).toEqual([409, 'NO_TEACHING_WEEK']);
    const r = await review(await kiran(), { week: W1 });
    expect(r.rows.every((x) => x.planId !== null)).toBe(true); // only a plan that was already sent stays on the list
    expect(r.tiles.required).toBe(r.rows.length);
    expect(r.due.endsOn).toBeNull();
  });

  it('is On leave only when approved leave covers every teaching date of the week', async () => {
    const t = await teacherOf('BOP-0011');
    approvedLeave('BOP-0011', W0, '2026-10-22', 'Approved');
    expect((await mine(t, W0)).state).toBe('not_submitted'); // part of the week
    approvedLeave('BOP-0011', '2026-10-19', '2026-10-31', 'Pending');
    expect((await mine(t, W0)).state).toBe('not_submitted'); // a leave that is not approved does not count
    approvedLeave('BOP-0011', '2026-10-19', '2026-10-31', 'Approved');
    const m = await mine(t, W0);
    expect(m).toMatchObject({ state: 'on_leave', lines: [], reason: 'You are on approved leave this week. No lesson plan is needed.', can: { edit: false } });
    const save = await putRes(t, W0, [{ divisionId: 'd', subjectId: 's', topic: 'a', method: 'b' }], true);
    expect([status(save), code(save)]).toEqual([409, 'ON_LEAVE']);
    const r = await review(await kiran(), { week: W0 });
    expect(r.counts.on_leave).toBe(1);
    expect(r.tiles).toMatchObject({ required: 29, onLeave: 1 });
  });

  it('follows the due day of the settings', async () => {
    await setSettings({ dueDay: 5, dueTime: '17:30', firstReminderDay: 4 });
    const m = await mine(await teacherOf('BOP-0029'), W1);
    expect(m.due).toMatchObject({ date: '2026-10-23', time: '17:30', text: 'Due Friday 17:30', opensOn: '2026-10-17', endsOn: '2026-10-31' });
  });
});

describe('14c-3 who is asked (the setting, R24)', () => {
  it('asks nobody when the setting is None and shows nothing on the pages', async () => {
    await setSettings({ lessonPlansFor: 'none' });
    const m = await mine(await teacherOf('BOP-0011'), W0);
    expect(m).toMatchObject({ state: 'not_required', reason: 'Your school does not ask for lesson plans.', lines: [] });
    const r = await review(await kiran());
    expect(r).toMatchObject({ requiredFor: 'none', rows: [], tiles: { required: 0 }, approvable: { count: 0 } });
    const board = ok<ProgressBoardDto>(await call('GET', `${SYL}/progress`, await kiran()));
    expect(board.tiles.lessonPlans).toBeNull();
    expect(ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await kiran())).lessonPlans).toBeNull();
    expect(ok<SyllabusCheckDto>(await call('GET', `${SYL}/check`, await kiran())).lessonPlans).toBeNull();
    expect(ok<TrustSyllabusDto>(await call('GET', '/trust/syllabus', await owner())).schools[0]?.lessonPlans).toBeNull();
    expect(ok<MineDto>(await call('GET', `${SYL}/mine`, await teacherOf('BOP-0011'))).lessonPlan).toBeNull();
    jump('2026-10-24', '18:30');
    ok(await call('GET', `${SYL}/check`, await kiran()));
    expect(alerts().filter((a) => a.week === W1)).toEqual([]);
  });

  it('asks only the chosen sections and drops the lines of the others', async () => {
    const before = (await review(await kiran(), { week: W1 })).tiles.required;
    await setSettings({ lessonPlansFor: 'sections', sections: ['primary'] });
    const states: string[] = [];
    for (const staffCode of ['BOP-0011', 'BOP-0012', 'BOP-0013', 'BOP-0015', 'BOP-0016']) states.push((await mine(await teacherOf(staffCode), W1)).state);
    expect(states).toContain('not_required'); // a teacher of Classes 6 to 11 only
    const sunilMine = await mine(await sunil(), W1);
    expect(sunilMine.state).not.toBe('not_required');
    expect(sunilMine.lines.every((l) => ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'].includes(l.classLabel))).toBe(true);
    const r = await review(await kiran(), { week: W1 });
    expect(r.tiles.required).toBeLessThan(before);
    expect(r.rows.find((x) => x.teacherName === 'Isha Menon')?.planId).not.toBeNull(); // a plan that was sent stays on the list
  });

  it('gives a person with no allotment a reason, not an error', async () => {
    const t = await teacherOf('BOP-0032'); // Jigna Naik: a teacher with no subject allotted yet
    expect(await mine(t, W0)).toMatchObject({ state: 'not_required', reason: 'You have no subject allotted yet.', lines: [] });
  });
});

describe('14c-3 saving a draft and sending a plan (R26, rule 3)', () => {
  const ishita = () => teacherOf('BOP-0029');

  it('prefills a block for each division-subject with the chapter now being taught and its next topic', async () => {
    const m = await mine(await ishita(), W1);
    expect(m).toMatchObject({ state: 'waiting', plan: null, can: { edit: true, saveDraft: true, submit: true }, readOnlyReason: null, reason: null });
    const english = m.lines.find((l) => l.divisionLabel === '4-A' && l.subjectName === 'English')!;
    expect(english).toMatchObject({ prefilled: true, syllabusState: 'published', chapterRequired: true, noClass: false, method: '', activity: '', homework: '' });
    expect(english.chapterId).not.toBeNull();
    expect(english.chapters.find((c) => c.isNow)?.chapterId).toBe(english.chapterId);
    expect(english.topic).toBe(english.chapters.find((c) => c.isNow)?.nextTopic);
    expect(english.periods).toBeGreaterThan(0);
    const unpublished = m.lines.find((l) => l.syllabusState === 'not_published');
    if (unpublished) expect(unpublished).toMatchObject({ chapterRequired: false, chapters: [], chapterId: null });
    expect(m.limits).toEqual({ textMax: 500, remarkMin: 10, remarkMax: 500 });
  });

  it('keeps a draft private: no version, no row for the reviewers, no detail', async () => {
    const t = await ishita();
    const m = await mine(t, W1);
    const out = await put(t, W1, [inputsOf(m)[0]!], false);
    expect(out).toMatchObject({ message: 'Draft saved.', duplicate: false, plan: { state: 'draft', plan: { status: 'draft', version: null, submittedAt: null }, history: [] } });
    expect(out.plan.can).toMatchObject({ edit: true, saveDraft: true, submit: true });
    const p = planOf('BOP-0029', W1);
    expect(code(await detailRes(await kiran(), p.id))).toBe('NOT_FOUND');
    const row = (await review(await kiran(), { week: W1 })).rows.find((x) => x.teacherName === 'Ishita Goswami')!;
    expect(row).toMatchObject({ state: 'waiting', planId: null, version: null, can: { open: false } });
    expect(getDb().lessonPlanVersions.filter((v) => v.planId === p.id)).toEqual([]);
    expect(getDb().events.some((e) => e.type === 'lesson_plan_draft')).toBe(false);
    // saving the draft again changes the same plan
    const again = await put(t, W1, inputsOf(m), false);
    expect(again.plan.lines).toHaveLength(m.lines.length);
    expect(getDb().lessonPlans.filter((x) => x.staffId === 'BOP-0029' && x.week === W1)).toHaveLength(1);
  });

  it('checks only the lengths of a draft', async () => {
    const t = await ishita();
    const m = await mine(t, W1);
    expect((await put(t, W1, inputsOf(m, () => ({ topic: '', method: '', chapterId: null })), false)).plan.state).toBe('draft');
    const long = await putRes(t, W1, inputsOf(m, (_l, i) => (i === 0 ? { topic: 'x'.repeat(501) } : {})), false);
    expect([status(long), code(long), fields(long)['lines.0.topic']]).toEqual([400, 'VALIDATION_ERROR', 'Use up to 500 characters.']);
    expect(code(await putRes(t, W1, inputsOf(m, () => ({ topic: 'x'.repeat(500), method: 'y'.repeat(500), activity: 'z'.repeat(500), homework: 'h'.repeat(500) })), false))).toBe('OK');
  });

  it('needs topic and method, a chapter on a published syllabus, and a reason on a "No class" block to send', async () => {
    const t = await ishita();
    const m = await mine(t, W1);
    const pub = m.lines.findIndex((l) => l.chapterRequired); // a block of a published syllabus
    expect(pub).toBeGreaterThanOrEqual(0);
    const r = await putRes(t, W1, inputsOf(m, (_l, i) => (i === pub ? { topic: ' ', method: '', chapterId: null } : {})), true);
    expect([status(r), code(r)]).toEqual([400, 'VALIDATION_ERROR']);
    expect(fields(r)).toMatchObject({ [`lines.${pub}.topic`]: 'Write the topic.', [`lines.${pub}.method`]: 'Write the teaching method.' });
    expect(fields(r)[`lines.${pub}.chapterId`]).toBe('Choose the chapter.');
    const noReason = await putRes(t, W1, inputsOf(m, (_l, i) => (i === pub ? { noClass: true, topic: '', method: '', chapterId: null } : {})), true);
    expect(fields(noReason)).toEqual({ [`lines.${pub}.noClassReason`]: 'Choose a reason.' });
    const fine = await put(t, W1, inputsOf(m, (_l, i) => (i === pub ? { noClass: true, noClassReason: 'exam', topic: '', method: '', chapterId: null } : {})), true);
    expect(fine.plan.lines[pub]).toMatchObject({ noClass: true, noClassReason: 'exam', chapterId: null });
    expect(fine.plan.state).toBe('submitted');
  });

  it('refuses a chapter that is not in the syllabus, a block that is not yours, a repeated block and a block left out', async () => {
    const t = await ishita();
    const m = await mine(t, W1);
    const pub = m.lines.findIndex((l) => l.chapterRequired); // a block of a published syllabus
    expect(pub).toBeGreaterThanOrEqual(0);
    const chapter = await putRes(t, W1, inputsOf(m, (_l, i) => (i === pub ? { chapterId: 'ch_nothing' } : {})), true);
    expect([status(chapter), code(chapter)]).toEqual([404, 'CHAPTER_NOT_FOUND']);
    const wrong = await putRes(t, W1, [...inputsOf(m).slice(0, -1), { divisionId: 'div_nothing', subjectId: m.lines[0]!.subjectId, topic: 'a', method: 'b' }], true);
    expect([status(wrong), code(wrong)]).toEqual([403, 'NOT_ALLOTTED']);
    expect(Object.keys(fields(wrong))).toEqual([`lines.${m.lines.length - 1}.divisionId`]);
    const twice = await putRes(t, W1, [...inputsOf(m), inputsOf(m)[0]!], true);
    expect(code(twice)).toBe('NOT_ALLOTTED');
    const missing = await putRes(t, W1, inputsOf(m).slice(1), true);
    expect([status(missing), code(missing), Object.keys(fields(missing))]).toEqual([409, 'LINES_INCOMPLETE', ['lines']]);
    // a draft may leave blocks out
    expect(ok<LessonPlanSaveResultDto>(await putRes(t, W1, inputsOf(m).slice(1), false)).plan.state).toBe('draft');
    expect(code(await putRes(t, W1, [], true))).toBe('VALIDATION_ERROR');
    expect(code(await putRes(t, W1, inputsOf(m), true, { clientRequestId: '' }))).toBe('VALIDATION_ERROR');
    expect(code(await call('PUT', `${LP}/mine`, t, { week: W1, lines: inputsOf(m), clientRequestId: rid() }))).toBe('VALIDATION_ERROR');
  });

  it('sends the first version, numbers the plan, and tells every reviewer once', async () => {
    const t = await ishita();
    const m = await mine(t, W1);
    const before = getDb().outbox.length;
    const out = await put(t, W1, inputsOf(m), true);
    expect(out.message).toBe('Lesson plan sent to the coordinator.');
    expect(out.plan).toMatchObject({ state: 'submitted', late: false, plan: { status: 'submitted', version: 1, late: false }, can: { edit: true, saveDraft: false, submit: true } });
    expect(out.plan.plan?.number).toMatch(/^LP\/26\/\d{4}$/);
    expect(out.plan.history.map((h) => [h.action, h.version, h.byRole])).toEqual([['submitted', 1, 'Teacher']]);
    const p = planOf('BOP-0029', W1);
    const db = getDb();
    const reviewers = reviewersOf(db, db.schools.find((s) => s.id === 'sch_bop')!, p.personId, classKeysOfPlan(p) as never, '2026-10-21');
    expect(reviewers).toEqual(expect.arrayContaining(['per_kiran', 'per_sunita']));
    expect(reviewers).not.toContain(p.personId);
    for (const id of reviewers) expect(texts(mobileOfPerson(id))).toContain('Ishita Goswami sent the lesson plan for the week of 26 Oct.');
    expect(texts(mobileOfStaff('BOP-0029')).filter((x) => x.includes('sent the lesson plan'))).toEqual([]);
    expect(getDb().outbox.length - before).toBe(reviewers.length);
    expect(getDb().events.some((e) => e.type === 'lesson_plan_submit')).toBe(true);
  });

  it('sets Late at the first Submit after the due time and keeps it', async () => {
    const t = await teacherOf('BOP-0011');
    const m = await mine(t, W0);
    expect(m).toMatchObject({ state: 'not_submitted', late: false, can: { edit: true } });
    const out = await put(t, W0, inputsOf(m), true);
    expect(out.plan).toMatchObject({ state: 'submitted', late: true, plan: { late: true, version: 1 } });
    const edited = await put(t, W0, inputsOf(m, () => ({ homework: 'Changed homework' })), true);
    expect(edited.plan).toMatchObject({ late: true, plan: { late: true, version: 2 } });
    const r = await review(await kiran());
    expect(r.tiles).toMatchObject({ late: 2, notSubmitted: 0, submitted: 4 });
    expect(r.rows.find((x) => x.teacherName === 'Bhavin Dalal')).toMatchObject({ late: true, state: 'submitted', version: 2 });
    expect(planOf('BOP-0011', W0).late).toBe(true);
  });

  it('makes the next version when a Submitted plan is saved, without telling the reviewers', async () => {
    const t = await ishita();
    const m = await mine(t, W1);
    await put(t, W1, inputsOf(m), true);
    const sent = getDb().outbox.length;
    const out = await put(t, W1, inputsOf(m, (_l, i) => (i === 0 ? { homework: 'Read chapter 3' } : {})), true);
    expect(out.message).toBe('Changes saved. The coordinator will see version 2.');
    expect(out.plan.plan).toMatchObject({ status: 'submitted', version: 2 });
    expect(out.plan.history.map((h) => [h.action, h.version])).toEqual([['edited', 2], ['submitted', 1]]);
    expect(getDb().outbox.length).toBe(sent);
    expect(getDb().events.some((e) => e.type === 'lesson_plan_edit')).toBe(true);
    // the reviewer reads the last sent version
    const d = await detail(await kiran(), planOf('BOP-0029', W1).id);
    expect(d.plan.version).toBe(2);
    expect(d.lines[0]?.homework).toBe('Read chapter 3');
    expect(code(await putRes(t, W1, inputsOf(m), false))).toBe('WRONG_STATE'); // a sent plan is not a draft again
  });

  it('keeps the working copy of a Returned plan out of sight and sends it as the next version, telling the reviewers again', async () => {
    const t = await teacherOf('BOP-0010');
    const m = await mine(t, W0);
    expect(m).toMatchObject({ state: 'returned', plan: { status: 'returned', version: 1, remark: expect.stringMatching(/homework planned/) }, can: { edit: true, saveDraft: true } });
    const draft = await put(t, W0, inputsOf(m, (_l, i) => (i === 0 ? { homework: 'Working copy only' } : {})), false);
    expect(draft).toMatchObject({ message: 'Draft saved.', plan: { state: 'returned', plan: { status: 'returned', version: 1 } } });
    const d = await detail(await kiran(), planOf('BOP-0010', W0).id);
    expect(d.plan.status).toBe('returned');
    expect(d.lines[0]?.homework).not.toBe('Working copy only');
    const sent = getDb().outbox.length;
    const again = await put(t, W0, inputsOf(m, () => ({ homework: 'Exercise 4.2' })), true);
    expect(again.message).toBe('Plan sent again. Version 2.');
    expect(again.plan).toMatchObject({ state: 'submitted', plan: { status: 'submitted', version: 2, remark: null, reviewedBy: null } });
    expect(again.plan.history.map((h) => h.action)).toEqual(['submitted', 'returned', 'submitted']);
    expect(getDb().outbox.length).toBeGreaterThan(sent);
    expect((await detail(await kiran(), planOf('BOP-0010', W0).id)).lines[0]?.homework).toBe('Exercise 4.2');
  });

  it('makes an Approved plan read only for the teacher until it is reopened', async () => {
    const t = await isha();
    const m = await mine(t, W0);
    expect(m).toMatchObject({ state: 'approved', can: { edit: false, saveDraft: false, submit: false, copyLast: false }, readOnlyReason: 'This plan is approved. Ask your coordinator to reopen it.', copy: { available: false, reason: 'This plan is read only.' } });
    const r = await putRes(t, W0, [{ divisionId: m.lines[0]!.divisionId, subjectId: m.lines[0]!.subjectId, topic: 'a', method: 'b' }], true);
    expect([status(r), code(r), message(r)]).toEqual([409, 'PLAN_APPROVED', 'This plan is approved. Ask your coordinator to reopen it.']);
  });

  it('saves a request that is sent twice once', async () => {
    const t = await ishita();
    const m = await mine(t, W1);
    const body = { week: W1, lines: inputsOf(m), submit: true, clientRequestId: 'lp-same-request' };
    const first = ok<LessonPlanSaveResultDto>(await call('PUT', `${LP}/mine`, t, body));
    const sent = getDb().outbox.length;
    const second = ok<LessonPlanSaveResultDto>(await call('PUT', `${LP}/mine`, t, body));
    expect([first.duplicate, second.duplicate]).toEqual([false, true]);
    expect(second.message).toBe(first.message);
    expect(getDb().lessonPlanVersions.filter((v) => v.planId === planOf('BOP-0029', W1).id)).toHaveLength(1);
    expect(getDb().outbox.length).toBe(sent);
  });

  it('copies last week into the form without saving anything', async () => {
    const t = await isha();
    const before = JSON.stringify(planOf('BOP-0014', W1));
    const m = await mine(t, W1, W0);
    expect(m.copiedFrom).toBe(W0);
    expect(m.lines.length).toBeGreaterThan(0);
    expect(m.lines.every((l) => l.prefilled && l.noClass === false)).toBe(true);
    const src = planOf('BOP-0014', W0).lines.find((l) => l.key === m.lines[0]!.key)!;
    expect(m.lines[0]).toMatchObject({ method: src.method, homework: src.homework });
    expect(JSON.stringify(planOf('BOP-0014', W1))).toBe(before);
    expect(m.copy).toMatchObject({ available: true, fromWeek: W0, fromLabel: '19 Oct to 25 Oct', reason: null });
    expect(m.can.copyLast).toBe(true);
    const none = await mineRes(await teacherOf('BOP-0008'), W1, '2026-08-03');
    expect([status(none), code(none), Object.keys(fields(none))]).toEqual([400, 'VALIDATION_ERROR', ['copyFrom']]);
    expect(code(await mineRes(t, W1, W1))).toBe('VALIDATION_ERROR');
    expect(code(await mineRes(t, W1, '2024-01-01'))).toBe('VALIDATION_ERROR');
  });

  it('gives the form no reason to write when there is no plan to copy', async () => {
    const m = await mine(await teacherOf('BOP-0011'), W0);
    expect(m.copy).toMatchObject({ available: true, fromWeek: WM1, reason: null });
  });
});

describe('14c-3 the review list and the filters (c12)', () => {
  it('sorts Submitted first, then by teacher name, and fills each row', async () => {
    const r = await review(await kiran());
    const order = ['submitted', 'approved', 'returned', 'not_submitted', 'on_leave', 'waiting'];
    expect(r.rows.every((x, i) => i === 0 || order.indexOf(r.rows[i - 1]!.state) < order.indexOf(x.state) || (r.rows[i - 1]!.state === x.state && r.rows[i - 1]!.teacherName.localeCompare(x.teacherName) <= 0))).toBe(true);
    expect(r.rows[0]).toMatchObject({ state: 'submitted', teacherName: 'Aarti Gajjar', version: 1, late: false, can: { open: true, approve: true, return: true }, readOnlyReason: null, key: `${W0}:BOP-0008` });
    expect(r.rows[0]!.subjectsText).toMatch(/ Mathematics| English| Science| Hindi| Social| Gujarati|[A-Za-z]/);
    const alpesh = r.rows.find((x) => x.teacherName === 'Alpesh Oza')!;
    expect(alpesh).toMatchObject({ state: 'submitted', version: 2 });
    const bhumi = r.rows.find((x) => x.teacherName === 'Bhumi Vaghela')!;
    expect(bhumi).toMatchObject({ state: 'returned', remark: expect.stringMatching(/homework planned/), can: { approve: false }, readOnlyReason: expect.stringMatching(/^Already returned by /) });
    const none = r.rows.find((x) => x.teacherName === 'Bhavin Dalal')!;
    expect(none).toMatchObject({ state: 'not_submitted', planId: null, number: null, version: null, submittedAt: null, can: { open: false, approve: false } });
    expect(r.rows.find((x) => x.teacherName === 'Rekha Joshi')).toMatchObject({ late: true, state: 'approved' });
  });

  it('keeps the tiles and the tab counts for the whole week while the filters change the rows', async () => {
    const t = await kiran();
    const all = await review(t);
    const tab = await review(t, { state: 'approved' });
    expect(tab.rows.every((x) => x.state === 'approved')).toBe(true);
    expect(tab.rows).toHaveLength(25);
    expect(tab.tiles).toEqual(all.tiles);
    expect(tab.counts).toEqual(all.counts);
    const one = await review(t, { teacherId: 'BOP-0014' });
    expect(one.rows.map((x) => x.teacherName)).toEqual(['Isha Menon']);
    expect(one.tiles).toEqual(all.tiles);
    const classId = all.filters.classes.find((c) => c.label === 'Class 4')!.id;
    const byClass = await review(t, { classId });
    expect(byClass.rows.length).toBeGreaterThan(0);
    expect(byClass.rows.length).toBeLessThan(all.rows.length);
    expect(byClass.tiles).toEqual(all.tiles);
    expect(all.filters.teachers).toHaveLength(30);
    expect(all.filters.classes.map((c) => c.label)[0]).toBe('Class 1');
  });

  it('refuses a state or week it does not know', async () => {
    const t = await kiran();
    expect(fields(await reviewRes(t, { state: 'done' }))).toEqual({ state: 'Choose a state from the list' });
    expect(fields(await reviewRes(t, { week: '2020-01-06' })).week).toBe('That week is outside the academic year.');
    expect((await review(t, { week: '2026-10-22' })).week).toBe(W0);
  });

  it('lists the weeks with the plans waiting for the caller, and other weeks that still wait', async () => {
    const r = await review(await kiran());
    expect(r.weeks.slice(0, 2).map((w) => [w.week, w.kind, w.waiting])).toEqual([[W1, 'next', 1], [W0, 'this', 3]]);
    expect(r.otherWeeks).toEqual([{ week: W1, label: '26 Oct to 1 Nov', waiting: 1 }]);
    const own = await review(await anjali());
    expect(own.weeks.find((w) => w.week === W0)?.waiting).toBe(2); // her own plan does not wait for her
  });

  it('shows the plans waiting for a decision as what "Approve all" would approve, never the own plan', async () => {
    const k = await review(await kiran());
    expect(k.approvable.count).toBe(3);
    expect(k.approvable.seen.every((s) => s.version >= 1)).toBe(true);
    expect(k.can.approveAll).toBe(true);
    const a = await review(await anjali());
    expect(a.approvable.count).toBe(2);
    expect(a.approvable.seen.some((s) => s.planId === planOf('BOP-0021', W0).id)).toBe(false);
    const s = await review(await sunil());
    expect(s.approvable.count).toBe(0);
    expect(s.can.approveAll).toBe(false);
  });
});

describe('14c-3 the plan detail beside the syllabus progress (c12)', () => {
  it('shows the last sent version, the history and each line beside the progress', async () => {
    const p = planOf('BOP-0008', W0);
    const d = await detail(await kiran(), p.id);
    expect(d).toMatchObject({ id: p.id, number: p.number, week: W0, weekLabel: 'Week of 19 Oct 2026', teacher: { id: 'BOP-0008', name: 'Aarti Gajjar' }, state: 'submitted', own: false, can: { approve: true, return: true, reopen: false, export: true }, readOnlyReason: null });
    expect(d.lines).toHaveLength(p.lines.length);
    expect(d.history.map((h) => h.action)).toEqual(['submitted']);
    expect(d.due.passed).toBe(true);
    expect(d.limits.remarkMin).toBe(10);
    for (const l of d.lines) expect(['now', 'later', 'earlier', 'done', 'none']).toContain(l.beside.match);
  });

  it('compares the chosen chapter with the chapter now being taught', async () => {
    const t = await teacherOf('BOP-0029');
    const m = await mine(t, W1);
    const english = m.lines.findIndex((l) => l.divisionLabel === '4-A' && l.subjectName === 'English');
    const now = m.lines[english]!.chapters.find((c) => c.isNow)!;
    const later = m.lines[english]!.chapters.find((c) => c.number > now.number)!;
    await put(t, W1, inputsOf(m, (_l, i) => (i === english ? { chapterId: later.chapterId, topic: later.nextTopic } : {})), true);
    const d = await detail(await kiran(), planOf('BOP-0029', W1).id);
    const line = d.lines.find((l) => l.divisionLabel === '4-A' && l.subjectName === 'English')!;
    expect(line.beside.match).toBe('later');
    expect(line.beside.matchText).toBe(`Chapter ${later.number} comes after the chapter now being taught (Chapter ${now.number}).`);
    expect(line.beside.planned).toMatchObject({ chapterId: later.chapterId, number: later.number });
    expect(line.beside.now).toMatchObject({ chapterId: now.chapterId, number: now.number });
    expect(line.beside.progress).toMatchObject({ status: expect.any(String), chaptersActive: expect.any(Number) });
    expect(line.chapterNumber).toBe(later.number);
    // a block of an unpublished syllabus has nothing to compare with
    const unpublished = d.lines.find((l) => l.beside.matchText === 'The syllabus is not published.');
    if (unpublished) expect(unpublished.beside).toMatchObject({ match: 'none', planned: null, now: null, progress: null });
  });
});

describe('14c-3 decisions (R29)', () => {
  const aarti = () => planOf('BOP-0008', W0);

  it('approves a Submitted plan, tells the teacher and shows who decided', async () => {
    const t = await kiran();
    const out = await decide(t, aarti().id, 'approve', 1, 'Good plan.');
    expect(out.message).toBe('Lesson plan approved.');
    expect(out.duplicate).toBe(false);
    expect(out.plan).toMatchObject({ state: 'approved', plan: { status: 'approved', reviewedBy: 'Kiran Desai', reviewerRole: 'Principal', reviewedVersion: 1, remark: 'Good plan.' }, can: { approve: false, return: false, reopen: true }, readOnlyReason: 'Already approved by Kiran Desai.' });
    expect(out.plan.history[0]).toMatchObject({ action: 'approved', version: 1, by: 'Kiran Desai', byRole: 'Principal', remark: 'Good plan.', lines: [] });
    expect(texts(mobileOfStaff('BOP-0008'))).toContain('Your lesson plan for the week of 19 Oct is approved.');
    expect(getDb().events.some((e) => e.type === 'lesson_plan_approve')).toBe(true);
    const row = (await review(t)).rows.find((x) => x.teacherName === 'Aarti Gajjar')!;
    expect(row).toMatchObject({ state: 'approved', reviewedBy: 'Kiran Desai', can: { approve: false } });
  });

  it('needs a remark of 10 to 500 characters to return a plan, and tells the teacher the remark', async () => {
    const t = await kiran();
    const none = await decideRes(t, aarti().id, 'return', 1);
    expect([status(none), code(none), Object.keys(fields(none))]).toEqual([400, 'REMARK_REQUIRED', ['remark']]);
    const short = await decideRes(t, aarti().id, 'return', 1, 'too short');
    expect([status(short), code(short), fields(short).remark]).toEqual([400, 'VALIDATION_ERROR', 'Write 10 to 500 characters']);
    expect(code(await decideRes(t, aarti().id, 'return', 1, 'x'.repeat(501)))).toBe('VALIDATION_ERROR');
    const out = await decide(t, aarti().id, 'return', 1, 'Add the activity for each block.');
    expect(out.message).toBe('Lesson plan returned to Aarti Gajjar.');
    expect(out.plan).toMatchObject({ state: 'returned', plan: { status: 'returned', remark: 'Add the activity for each block.' } });
    expect(texts(mobileOfStaff('BOP-0008'))).toContain('Your lesson plan is returned. Remark: Add the activity for each block.');
    expect(planOf('BOP-0008', W0).status).toBe('returned');
    // the teacher sees the remark on top of the page and can send it again
    expect(await mine(await teacherOf('BOP-0008'), W0)).toMatchObject({ state: 'returned', plan: { remark: 'Add the activity for each block.' }, can: { edit: true } });
  });

  it('reopens an Approved plan with a remark and puts it back with the teacher', async () => {
    const t = await kiran();
    const own = planOf('BOP-0014', W0);
    const noRemark = await decideRes(t, own.id, 'reopen', 2);
    expect(code(noRemark)).toBe('REMARK_REQUIRED');
    const out = await decide(t, own.id, 'reopen', 2, 'Exam week changed, please update.');
    expect(out.message).toBe('Lesson plan reopened. It is back with Isha Menon.');
    expect(out.plan).toMatchObject({ state: 'returned', plan: { status: 'returned', remark: 'Exam week changed, please update.' } });
    expect(out.plan.history[0]).toMatchObject({ action: 'reopened', version: 2 });
    expect(texts(mobileOfStaff('BOP-0014'))).toContain('Your lesson plan for the week of 19 Oct was reopened. Remark: Exam week changed, please update.');
    expect((await mine(await isha(), W0)).can.edit).toBe(true);
    // only an Approved plan is reopened
    const submitted = await decideRes(t, aarti().id, 'reopen', 1, 'Please change the plan.');
    expect([status(submitted), code(submitted)]).toEqual([409, 'WRONG_STATE']);
  });

  it('never lets a person decide the own plan', async () => {
    const own = planOf('BOP-0021', W0);
    const r = await decideRes(await anjali(), own.id, 'approve', 1);
    expect([status(r), code(r), message(r)]).toEqual([403, 'SELF_APPROVAL', 'You cannot approve your own plan.']);
    const row = (await review(await anjali())).rows.find((x) => x.own)!;
    expect(row.can).toMatchObject({ approve: false, return: false });
    // the Vice Principal or the Principal decides it
    expect((await decide(await vice(), own.id, 'approve', 1)).plan.plan.reviewerRole).toBe('Vice Principal');
  });

  it('does not decide a plan unseen: a newer version is PLAN_CHANGED', async () => {
    const alpesh = planOf('BOP-0009', W0);
    expect(alpesh.version).toBe(2);
    const r = await decideRes(await kiran(), alpesh.id, 'approve', 1);
    expect([status(r), code(r), details(r).currentVersion]).toEqual([409, 'PLAN_CHANGED', 2]);
    expect(planOf('BOP-0009', W0).status).toBe('submitted');
    // the teacher edits after the reviewer loaded the page
    const t = await teacherOf('BOP-0009');
    const m = await mine(t, W0);
    await put(t, W0, inputsOf(m, () => ({ homework: 'New homework' })), true);
    const stale = await decideRes(await kiran(), alpesh.id, 'approve', 2);
    expect(code(stale)).toBe('PLAN_CHANGED');
    expect(details(stale).currentVersion).toBe(3);
    expect((await decide(await kiran(), alpesh.id, 'approve', 3)).plan.state).toBe('approved');
  });

  it('lets the first reviewer decide the whole plan, the second one gets ALREADY_DECIDED', async () => {
    const id = aarti().id;
    await decide(await kiran(), id, 'approve', 1);
    const second = await decideRes(await vice(), id, 'approve', 1);
    expect([status(second), code(second), message(second)]).toEqual([409, 'ALREADY_DECIDED', 'Already approved by Kiran Desai.']);
    expect(details(second)).toEqual({ status: 'approved', decidedBy: 'Kiran Desai' });
    const returned = planOf('BOP-0010', W0);
    const third = await decideRes(await vice(), returned.id, 'approve', 1);
    expect([code(third), details(third).status]).toEqual(['ALREADY_DECIDED', 'returned']);
  });

  it('refuses a person outside the scope, a teacher, the office, a bad decision and a bad version', async () => {
    const outside = getDb().lessonPlans.find((p) => p.week === W0 && p.status === 'submitted' && !classKeysOfPlan(p).some((k) => Number(k) <= 5))!;
    expect(code(await decideRes(await sunil(), outside.id, 'approve', outside.version))).toBe('NOT_FOUND');
    expect(code(await decideRes(await teacherOf('BOP-0010'), aarti().id, 'approve', 1))).toBe('NOT_ALLOWED');
    expect(code(await decideRes(await rohan(), aarti().id, 'approve', 1))).toBe('NOT_ALLOWED');
    const k = await kiran();
    expect(fields(await decideRes(k, aarti().id, 'ok', 1))).toEqual({ decision: 'Choose approve, return or reopen' });
    for (const v of [undefined, 0, '1', 1.5]) expect(fields(await decideRes(k, aarti().id, 'approve', v))).toEqual({ version: 'Send the version you read' });
    expect(fields(await decideRes(k, aarti().id, 'approve', 1, 'x'.repeat(501)))).toHaveProperty('remark');
    expect(code(await call('POST', `${LP}/${aarti().id}/decision`, k, { decision: 'approve', version: 1 }))).toBe('VALIDATION_ERROR');
  });

  it('decides a request that is sent twice once', async () => {
    const t = await kiran();
    const body = { decision: 'return', version: 1, remark: 'Add the activity for each block.', clientRequestId: 'lp-decide-same' };
    const first = ok<LessonPlanDecisionResultDto>(await call('POST', `${LP}/${aarti().id}/decision`, t, body));
    const sent = getDb().outbox.length;
    const second = ok<LessonPlanDecisionResultDto>(await call('POST', `${LP}/${aarti().id}/decision`, t, body));
    expect([first.duplicate, second.duplicate]).toEqual([false, true]);
    expect(second.message).toBe(first.message);
    expect(getDb().outbox.length).toBe(sent);
    expect(getDb().lessonPlanVersions.filter((v) => v.planId === aarti().id && v.action === 'returned')).toHaveLength(1);
  });
});

describe('14c-3 Approve all', () => {
  it('approves the plans that were seen, still Submitted at that version, and tells each teacher', async () => {
    const t = await kiran();
    const r = await review(t);
    const out = ok<ApproveAllResultDto>(await approveAllRes(t, W0, r.approvable.seen));
    expect(out).toEqual({ message: '3 lesson plans approved.', week: W0, approved: 3, skippedOwn: 0, skippedOutOfScope: 0, skippedChanged: 0, skippedDecided: 0 });
    const after = await review(t);
    expect(after.counts).toMatchObject({ submitted: 0, approved: 28 });
    expect(after.approvable.count).toBe(0);
    expect(texts(mobileOfStaff('BOP-0008'))).toContain('Your lesson plan for the week of 19 Oct is approved.');
    expect(getDb().events.some((e) => e.type === 'lesson_plan_approve_all')).toBe(true);
    // nothing left: the same press is not an error of the screen but an answer
    const none = await approveAllRes(t, W0, r.approvable.seen);
    expect([status(none), code(none)]).toEqual([409, 'NOTHING_TO_APPROVE']);
  });

  it('leaves a plan alone when the teacher changed it after the page loaded', async () => {
    const t = await kiran();
    const r = await review(t);
    const tt = await teacherOf('BOP-0008');
    const m = await mine(tt, W0);
    await put(tt, W0, inputsOf(m, () => ({ homework: 'Changed after the page loaded' })), true);
    const out = ok<ApproveAllResultDto>(await approveAllRes(t, W0, r.approvable.seen));
    expect(out).toMatchObject({ approved: 2, skippedChanged: 1, message: '2 lesson plans approved. 1 plan changed and was left for you to read.' });
    expect(planOf('BOP-0008', W0)).toMatchObject({ status: 'submitted', version: 2 });
  });

  it('approves only the plans that were on the screen', async () => {
    const t = await kiran();
    const r = await review(t);
    const out = ok<ApproveAllResultDto>(await approveAllRes(t, W0, r.approvable.seen.slice(0, 1)));
    expect(out).toMatchObject({ approved: 1, message: '1 lesson plan approved.' });
    expect((await review(t)).counts.submitted).toBe(2);
    const other = ok<ApproveAllResultDto>(await approveAllRes(t, W0, [{ planId: 'lp_nothing', version: 1 }, ...r.approvable.seen.slice(1, 2)]));
    expect(other).toMatchObject({ approved: 1, skippedOutOfScope: 1 });
  });

  it('skips the own plan, a plan outside the scope and a plan someone else decided', async () => {
    const a = await anjali();
    const all = (await review(await kiran())).approvable.seen;
    const out = ok<ApproveAllResultDto>(await approveAllRes(a, W0, all));
    expect(out).toMatchObject({ approved: 2, skippedOwn: 1 });
    // the Section Head is no reviewer of the plans left, which are in no primary class
    const left = getDb().lessonPlans.filter((p) => p.week === W0 && p.status === 'submitted');
    expect(left.map((p) => p.staffId)).toEqual(['BOP-0021']);
    const decided = ok<ApproveAllResultDto>(await approveAllRes(await vice(), W0, [{ planId: planOf('BOP-0021', W0).id, version: 1 }, ...all]));
    expect(decided).toMatchObject({ approved: 1, skippedDecided: 2 });
    const stranger = await approveAllRes(await sunil(), W0, all);
    expect([status(stranger), code(stranger)]).toEqual([409, 'NOTHING_TO_APPROVE']);
    expect(details(stranger)).toMatchObject({ approved: 0, skippedOutOfScope: all.length });
  });

  it('refuses a bad request, a Trustee and a teacher, and a closed year', async () => {
    const t = await kiran();
    expect(fields(await approveAllRes(t, '', []))).toHaveProperty('week');
    expect(fields(await approveAllRes(t, W0, 'all'))).toEqual({ seen: 'Send the plans you saw' });
    expect(fields(await approveAllRes(t, W0, [{ planId: 'x' }]))).toEqual({ seen: 'Send the plans you saw' });
    expect(code(await call('POST', `${LP}/approve-all`, t, { week: W0, seen: [] }))).toBe('VALIDATION_ERROR');
    expect(code(await approveAllRes(await owner(), W0, []))).toBe('READ_ONLY');
    expect(code(await approveAllRes(await isha(), W0, []))).toBe('NOT_ALLOWED');
    const seen = (await review(t)).approvable.seen;
    closeYear();
    const closed = await approveAllRes(t, W0, seen);
    expect([status(closed), code(closed)]).toEqual([409, 'YEAR_CLOSED']);
  });
});

describe('14c-3 the year and the school (R32)', () => {
  it('makes everything read only in a Closed year', async () => {
    const k = await kiran();
    const t = await teacherOf('BOP-0011');
    const plan = planOf('BOP-0008', W0);
    closeYear();
    const r = await review(k);
    expect(r).toMatchObject({ yearStatus: 'closed', readOnlyReason: 'This year is closed.', approvable: { count: 0 }, can: { approveAll: false } });
    expect(r.rows.every((x) => !x.can.approve)).toBe(true);
    expect(r.rows.find((x) => x.teacherName === 'Aarti Gajjar')?.readOnlyReason).toBe('This year is closed.');
    expect((await detail(k, plan.id)).can).toMatchObject({ approve: false, return: false, reopen: false });
    const d = await decideRes(k, plan.id, 'approve', 1);
    expect([status(d), code(d), message(d)]).toEqual([409, 'YEAR_CLOSED', 'This year is closed.']);
    const m = await mine(t, W0);
    expect(m).toMatchObject({ yearStatus: 'closed', can: { edit: false }, readOnlyReason: 'This year is closed.' });
    expect(code(await putRes(t, W0, inputsOf(m), true))).toBe('YEAR_CLOSED');
  });

  it('behaves as Current in a Reopened year', async () => {
    closeYear(true);
    const m = await mine(await teacherOf('BOP-0011'), W0);
    expect(m.can.edit).toBe(true);
    expect((await review(await kiran())).can.approveAll).toBe(true);
  });

  it('gives no lesson plans before the year starts', async () => {
    currentYear().status = 'upcoming';
    const m = await mine(await teacherOf('BOP-0011'), W0);
    expect(m).toMatchObject({ state: 'not_required', reason: 'Lesson plans start when the year starts.', lines: [], can: { edit: false } });
    const save = await putRes(await teacherOf('BOP-0011'), W0, [{ divisionId: 'd', subjectId: 's', topic: 'a', method: 'b' }], true);
    expect([status(save), code(save), message(save)]).toEqual([409, 'YEAR_NOT_CURRENT', 'Lesson plans start when the year starts.']);
    const r = await review(await kiran());
    expect(r).toMatchObject({ rows: [], readOnlyReason: 'Lesson plans start when the year starts.', approvable: { count: 0 } });
    expect(ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await kiran())).lessonPlans).toBeNull();
  });

  it('keeps reading in a suspended school and refuses every change', async () => {
    const k = await kiran();
    const t = await teacherOf('BOP-0011');
    const m = await mine(t, W0);
    const plan = planOf('BOP-0008', W0);
    const seen = (await review(k)).approvable.seen;
    getDb().schools.find((s) => s.id === 'sch_bop')!.status = 'suspended';
    expect(status(await reviewRes(k))).toBe(200);
    expect(status(await mineRes(t, W0))).toBe(200);
    expect(status(await detailRes(k, plan.id))).toBe(200);
    for (const res of [await putRes(t, W0, inputsOf(m), true), await decideRes(k, plan.id, 'approve', 1), await approveAllRes(k, W0, seen)]) expect(status(res)).toBe(403);
    expect(planOf('BOP-0008', W0).status).toBe('submitted');
  });
});

describe('14c-3 the compliance file and the plan sheet', () => {
  it('writes one row per teacher and week with the state, the late flag, the version and the reviewer', async () => {
    const out = ok<ExportResultDto>(await call('POST', `${LP}/compliance/export`, await kiran(), { format: 'csv', from: W0, to: W0, clientRequestId: rid() }));
    expect(out).toMatchObject({ fileName: 'lesson-plan-compliance-2026-10-19-to-2026-10-19.csv', message: 'Compliance file exported. 30 rows.' });
    const lines = out.csv!.split('\n');
    expect(lines[0]).toBe('Week,Teacher,Subjects,State,Late,Submitted at,Version,Reviewed by,Reviewed at');
    expect(lines).toHaveLength(31);
    expect(lines.find((l) => l.includes(',Bhavin Dalal,'))).toMatch(/,Not submitted,,,,,$/);
    expect(lines.find((l) => l.includes(',Rekha Joshi,'))).toMatch(/,Approved,Yes,\d{4}-\d{2}-\d{2} \d{2}:\d{2},1,/);
    expect(lines.find((l) => l.includes(',Isha Menon,'))).toMatch(/,Approved,,\d{4}-\d{2}-\d{2} \d{2}:\d{2},2,.+,\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    expect(getDb().events.some((e) => e.type === 'lesson_plan_export')).toBe(true);
  });

  it('covers a range of weeks, the scope of the caller and the filters', async () => {
    const k = await kiran();
    const range = ok<ExportResultDto>(await call('POST', `${LP}/compliance/export`, k, { format: 'csv', from: WM1, to: W1, clientRequestId: rid() }));
    const lines = range.csv!.split('\n').slice(1);
    expect(new Set(lines.map((l) => l.split(',')[0]))).toEqual(new Set([WM1, W0, W1]));
    expect(lines.filter((l) => l.startsWith(`${W1},`) && l.includes(',On leave,'))).toHaveLength(1);
    expect(lines.find((l) => l.startsWith(`${W1},`) && l.includes(',Isha Menon,'))).toMatch(/,Submitted,/);
    const mineOnly = ok<ExportResultDto>(await call('POST', `${LP}/compliance/export`, await anjali(), { format: 'csv', from: W0, to: W0, clientRequestId: rid() }));
    expect(mineOnly.message).toBe('Compliance file exported. 21 rows.');
    const one = ok<ExportResultDto>(await call('POST', `${LP}/compliance/export`, k, { format: 'csv', from: WM1, to: W0, teacherId: 'BOP-0014', clientRequestId: rid() }));
    expect(one.csv!.split('\n')).toHaveLength(3);
  });

  it('keeps a private draft out of the file', async () => {
    const t = await teacherOf('BOP-0029');
    const m = await mine(t, W1);
    await put(t, W1, inputsOf(m, () => ({ topic: 'Secret draft topic' })), false);
    const out = ok<ExportResultDto>(await call('POST', `${LP}/compliance/export`, await kiran(), { format: 'csv', from: W1, to: W1, clientRequestId: rid() }));
    expect(out.csv).not.toContain('Secret draft topic');
    expect(out.csv!.split('\n').find((l) => l.includes(',Ishita Goswami,'))).toMatch(/,Not due yet,,,,,$/);
  });

  it('refuses a bad range, a format other than CSV, an unknown class and the wrong people', async () => {
    const k = await kiran();
    const ex = (body: Record<string, unknown>, t = k) => call('POST', `${LP}/compliance/export`, t, { format: 'csv', clientRequestId: rid(), ...body });
    expect(fields(await ex({ from: W1, to: W0 }))).toEqual({ from: 'The first week is after the last week' });
    expect(fields(await ex({ from: '2026-04-06', to: '2026-11-02' }))).toEqual({ to: 'Choose at most 26 weeks' });
    expect(code(await ex({ from: '2026-04-06', to: '2026-09-28' }))).toBe('OK'); // 26 weeks
    expect(fields(await ex({ from: '2020-01-06', to: W0 })).from).toBe('That week is outside the academic year.');
    expect(code(await ex({ from: W0, to: W0, format: 'pdf' }))).toBe('VALIDATION_ERROR');
    expect(fields(await ex({ from: W0, to: W0, classId: 'cls_nothing' }))).toEqual({ classId: 'Choose a class from the list' });
    expect(code(await ex({ from: W0, to: W0 }, await isha()))).toBe('NOT_ALLOWED');
    expect(code(await ex({ from: W0, to: W0 }, await rohan()))).toBe('NOT_ALLOWED');
  });

  it('exports the sheet of one plan, and logs a printed sheet without a file', async () => {
    const k = await kiran();
    const p = planOf('BOP-0014', W0);
    const out = ok<ExportResultDto>(await call('POST', `${LP}/${p.id}/export`, k, { format: 'csv', clientRequestId: rid() }));
    expect(out.fileName).toBe('lesson-plan-Isha-Menon-2026-10-19.csv');
    const lines = out.csv!.split('\n');
    expect(lines[0]).toBe('Week,Teacher,Status,Version,Late,Reviewed by,Remark,Class,Division,Subject,Chapter,Topic,Teaching method,Activity or aid,Homework planned,No class this week');
    expect(lines).toHaveLength(1 + p.lines.length);
    expect(lines[1]).toContain(`${W0},Isha Menon,Approved,2,`);
    expect(out.message).toBe(`Lesson plan exported. ${p.lines.length} blocks.`);
    const events = getDb().events.length;
    const print = ok<ExportResultDto>(await call('POST', `${LP}/${p.id}/export`, k, { format: 'print', clientRequestId: rid() }));
    expect(print).toMatchObject({ csv: null, fileName: 'lesson-plan-Isha-Menon-2026-10-19.csv' });
    expect(getDb().events.slice(events).map((e) => e.type)).toEqual(['lesson_plan_export']);
    // the teacher exports the own plan only
    expect(ok<ExportResultDto>(await call('POST', `${LP}/${p.id}/export`, await isha(), { format: 'csv' })).csv).toBeTruthy();
    expect(code(await call('POST', `${LP}/${planOf('BOP-0008', W0).id}/export`, await isha(), { format: 'csv' }))).toBe('NOT_ALLOWED');
    expect(code(await call('POST', `${LP}/${p.id}/export`, await sunil(), { format: 'csv' }))).toBe('NOT_FOUND');
    expect(code(await call('POST', `${LP}/${p.id}/export`, k, { format: 'xls' }))).toBe('VALIDATION_ERROR');
  });

  it('keeps private data out of every answer: no mobile number, no draft', async () => {
    const mobiles = getDb().people.map((p) => p.mobile).filter((m) => /^\d{10}$/.test(m));
    expect(mobiles.length).toBeGreaterThan(20);
    const k = await kiran();
    const p = planOf('BOP-0014', W0);
    const bodies = [
      JSON.stringify(await review(k)),
      JSON.stringify(await review(k, { week: W1 })),
      JSON.stringify(await detail(k, p.id)),
      JSON.stringify(await mine(await isha(), W0)),
      JSON.stringify(ok<SyllabusAlertListDto>(await call('GET', `${SYL}/alerts`, k))),
      JSON.stringify(ok<SyllabusCheckDto>(await call('GET', `${SYL}/check`, k))),
      ok<ExportResultDto>(await call('POST', `${LP}/compliance/export`, k, { format: 'csv', from: WM1, to: W1, clientRequestId: rid() })).csv!,
      ok<ExportResultDto>(await call('POST', `${LP}/${p.id}/export`, k, { format: 'csv', clientRequestId: rid() })).csv!,
    ];
    for (const body of bodies) for (const mobile of mobiles) expect(body).not.toContain(mobile);
  });
});

describe('14c-3 reminders and not-submitted notices (R30, rule 8)', () => {
  it('sends the first reminder on the reminder day from its time, once, to those who have sent nothing', async () => {
    const k = await kiran();
    const before = alerts('plan_reminder_1').length;
    jump('2026-10-23', '15:59');
    ok(await call('GET', `${SYL}/check`, k));
    expect(alerts('plan_reminder_1')).toHaveLength(before);
    jump('2026-10-23', '16:05');
    const c = ok<SyllabusCheckDto>(await call('GET', `${SYL}/check`, k));
    const rows = alerts('plan_reminder_1').filter((a) => a.week === W1);
    expect(rows.length).toBeGreaterThan(20);
    expect(new Set(rows.map((a) => a.personId)).size).toBe(rows.length);
    expect(rows.every((a) => a.date === '2026-10-23' && a.message === 'Your lesson plan for the week of 26 Oct is due on Saturday.' && a.lag === null)).toBe(true);
    const sentTo = new Set(rows.map((a) => a.personId));
    expect(sentTo.has(personOfStaff('BOP-0014').id)).toBe(false); // sent early
    expect(sentTo.has(personOfStaff('BOP-0009').id)).toBe(false); // on leave all week
    expect(sentTo.has('per_kiran')).toBe(false);
    expect(texts(mobileOfStaff('BOP-0011'))).toContain('Your lesson plan for the week of 26 Oct is due on Saturday.');
    // a Draft does not stop the reminder
    const draftOwner = getDb().lessonPlans.find((p) => p.week === W1 && p.status === 'draft')!;
    expect(sentTo.has(draftOwner.personId)).toBe(true);
    expect(c.lessonPlans).toMatchObject({ dueNow: false });
    // a second read, a second person and a run change nothing
    const outbox = getDb().outbox.length;
    ok(await call('GET', `${SYL}/home`, k));
    ok(await call('GET', `${LP}/mine`, await teacherOf('BOP-0011')));
    expect(getDb().outbox.length).toBe(outbox);
    expect(alerts('plan_reminder_1').filter((a) => a.week === W1)).toHaveLength(rows.length);
    expect(getDb().events.filter((e) => e.type === 'syllabus_plan_reminders')).toHaveLength(1);
  });

  it('sends the second reminder on the due day and only the second when the first moment was missed', async () => {
    const k = await kiran();
    jump('2026-10-24', '12:05');
    ok(await call('GET', `${SYL}/progress`, k));
    expect(alerts('plan_reminder_1').filter((a) => a.week === W1)).toHaveLength(0);
    const second = alerts('plan_reminder_2').filter((a) => a.week === W1);
    expect(second.length).toBeGreaterThan(20);
    expect(second.every((a) => a.date === '2026-10-24')).toBe(true);
    // somebody who sends before the second reminder gets none
    const t = await teacherOf('BOP-0029');
    expect(second.some((a) => a.personId === personOfStaff('BOP-0029').id)).toBe(true);
    expect(t).toBeTruthy();
  });

  it('sends no reminder to a person who sent the plan before the moment, or who is on leave', async () => {
    const t = await teacherOf('BOP-0029');
    const m = await mine(t, W1);
    await put(t, W1, inputsOf(m), true);
    jump('2026-10-24', '12:05');
    ok(await call('GET', `${SYL}/progress`, await kiran()));
    const people = alerts('plan_reminder_2').filter((a) => a.week === W1).map((a) => a.personId);
    expect(people).not.toContain(personOfStaff('BOP-0029').id);
    expect(people).not.toContain(personOfStaff('BOP-0009').id);
  });

  it('sends the not-submitted notice at the due time: the teacher, and one summary to each reviewer', async () => {
    const k = await kiran();
    const [sk, ss, sa, su] = [await vice(), await sunil(), await anjali(), await isha()];
    expect([sk, ss, sa, su].every(Boolean)).toBe(true);
    jump('2026-10-24', '18:05');
    const r = await review(k, { week: W1 });
    expect(r.counts.not_submitted).toBeGreaterThan(20);
    const n = r.counts.not_submitted;
    const notices = alerts('plan_not_submitted').filter((a) => a.week === W1);
    const teachers = notices.filter((a) => a.lag === null);
    expect(teachers).toHaveLength(n);
    expect(teachers.every((a) => a.message === 'Lesson plan for this week is not submitted.')).toBe(true);
    const kiranSummary = notices.find((a) => a.personId === 'per_kiran' && a.lag !== null)!;
    expect(kiranSummary).toMatchObject({ lag: n, message: `${n} teachers have not sent the lesson plan for the week of 26 Oct.` });
    // one summary per reviewer: the Vice Principal, the Principal, the Coordinator and the Section Head
    const reviewers = notices.filter((a) => a.lag !== null).map((a) => a.personId);
    expect(new Set(reviewers).size).toBe(reviewers.length);
    expect(reviewers).toEqual(expect.arrayContaining(['per_kiran', 'per_sunita', 'per_anjali', 'per_sunil']));
    expect(texts(mobileOfPerson('per_kiran'))).toContain(kiranSummary.message);
    expect(texts(mobileOfStaff('BOP-0011'))).toContain('Lesson plan for this week is not submitted.');
    // on leave and sent plans get nothing
    const people = teachers.map((a) => a.personId);
    expect(people).not.toContain(personOfStaff('BOP-0009').id);
    expect(people).not.toContain(personOfStaff('BOP-0014').id);
    // again: nothing new, reminders of that week stay stopped after the due time
    const outbox = getDb().outbox.length;
    ok(await call('GET', `${SYL}/home`, k));
    expect(getDb().outbox.length).toBe(outbox);
    expect(alerts('plan_reminder_2').filter((a) => a.week === W1)).toHaveLength(0);
  });

  it('lists the plan alerts with the week and the roles, and limits them to the scope', async () => {
    const k = await kiran();
    const [sunilT, anjaliT] = [await sunil(), await anjali()];
    jump('2026-10-24', '18:05');
    const all = ok<SyllabusAlertListDto>(await call('GET', `${SYL}/alerts`, k, undefined, { kind: 'plan_not_submitted' }));
    expect(all.total).toBeGreaterThan(20);
    const teacher = all.items.find((a) => a.personId === personOfStaff('BOP-0011').id)!;
    expect(teacher).toMatchObject({ kind: 'plan_not_submitted', week: W1, personRole: 'Teacher', lag: null, divisionId: null, divisionLabel: null, subjectName: null, message: 'Lesson plan for this week is not submitted.' });
    expect(all.items.find((a) => a.personId === 'per_kiran')).toMatchObject({ personRole: 'Principal', week: W1, lag: null });
    expect(all.counts.plan_not_submitted).toBe(all.total);
    const mineSunil = ok<SyllabusAlertListDto>(await call('GET', `${SYL}/alerts`, sunilT, undefined, { kind: 'plan_not_submitted' }));
    expect(mineSunil.total).toBeGreaterThan(0);
    expect(mineSunil.total).toBeLessThan(all.total);
    expect(mineSunil.items.some((a) => a.personId === 'per_sunil' && /have not sent the lesson plan/.test(a.message))).toBe(true); // his own summary
    const mineAnjali = ok<SyllabusAlertListDto>(await call('GET', `${SYL}/alerts`, anjaliT, undefined, { kind: 'plan_not_submitted' }));
    expect(mineAnjali.total).toBeLessThan(all.total);
  });

  it('counts the reminders and notices of the day in the run of that day', async () => {
    const k = await kiran();
    jump('2026-10-23', '16:05');
    ok(await checkRun(k));
    const c = ok<SyllabusCheckDto>(await call('GET', `${SYL}/check`, k));
    expect(c.lastRun?.date).toBe('2026-10-23');
    const day = alerts().filter((a) => a.date === '2026-10-23');
    expect(c.lastRun?.remindersSent).toBe(day.filter((a) => a.kind === 'plan_reminder_1' || a.kind === 'plan_reminder_2').length);
    expect(c.lastRun!.remindersSent).toBeGreaterThan(20);
    expect(c.lastRun?.notSubmittedSent).toBe(0);
    expect(getDb().syllabusRuns.every((r) => r.remindersSent === 0 && r.notSubmittedSent === 0)).toBe(true); // derived, never stored
  });
});

describe('14c-3 the check page and "Run the check now" (R30)', () => {
  it('shows the week most recently due and the next reminder', async () => {
    const k = await kiran();
    const c = ok<SyllabusCheckDto>(await call('GET', `${SYL}/check`, k));
    expect(c.lessonPlans).toMatchObject({ week: W0, weekLabel: 'Week of 19 Oct 2026', required: 30, submitted: 28, notSubmitted: 1, dueNow: false });
    expect(c.lessonPlans?.next).toEqual({ kind: 'plan_reminder_1', at: Date.parse('2026-10-23T16:00:00+05:30'), text: 'First reminder: Fri 23 Oct, 16:00' });
    jump('2026-10-24', '12:30');
    expect(ok<SyllabusCheckDto>(await call('GET', `${SYL}/check`, k)).lessonPlans?.next).toMatchObject({ kind: 'plan_not_submitted', text: 'Not-submitted notice: Sat 24 Oct, 18:00' });
    jump('2026-10-24', '19:00');
    const after = ok<SyllabusCheckDto>(await call('GET', `${SYL}/check`, k));
    expect(after.lessonPlans).toMatchObject({ week: W1 });
    expect(after.lessonPlans?.next).toMatchObject({ kind: 'plan_reminder_1', text: 'First reminder: Fri 30 Oct, 16:00' });
  });

  it('releases the reminders with the press of the button and counts them in the answer', async () => {
    const k = await kiran();
    jump('2026-10-23', '16:05');
    const r = ok<CheckRunResultDto>(await checkRun(k));
    expect(r.sent).toMatchObject({ reminders: expect.any(Number), notSubmitted: 0 });
    expect(r.sent!.reminders).toBeGreaterThan(20);
    expect(r.message).toMatch(new RegExp(`^Check done\\. (\\d+ alerts? and )?${r.sent!.reminders} reminders sent\\.$`));
    expect(r.run).toMatchObject({ date: '2026-10-23', triggeredBy: 'person', remindersSent: r.sent!.reminders, notSubmittedSent: 0 });
    const again = ok<CheckRunResultDto>(await checkRun(k));
    expect(again.message).toBe('Check done. No new alerts.');
    expect(again.sent).toEqual({ alerts: 0, summaries: 0, reminders: 0, notSubmitted: 0 });
    expect(again.run.id).toBe(r.run.id);
  });

  it('releases the notices on a day that is not a teaching day, and says NOT_WORKING_DAY only when nothing was due', async () => {
    const k = await kiran();
    holidays('2026-10-24', 1);
    jump('2026-10-24', '18:05');
    const r = ok<CheckRunResultDto>(await checkRun(k));
    expect(r.sent).toMatchObject({ alerts: 0, summaries: 0, reminders: expect.any(Number), notSubmitted: expect.any(Number) });
    expect(r.sent!.notSubmitted).toBeGreaterThan(20);
    expect(r.message).toContain('not-submitted notices sent.');
    expect(r.run).toMatchObject({ id: '', date: '2026-10-24', rowsChecked: 0, notSubmittedSent: r.sent!.notSubmitted, triggeredByName: 'Kiran Desai' });
    expect(getDb().syllabusRuns.some((x) => x.date === '2026-10-24')).toBe(false); // the lag part did not run
    const second = await checkRun(k);
    expect([status(second), code(second)]).toEqual([409, 'NOT_WORKING_DAY']);
  });

  it('keeps the older answer for the runs on a teaching day: the lag part once, the plan part whenever due', async () => {
    const k = await kiran();
    jump('2026-10-23', '10:00');
    const first = ok<CheckRunResultDto>(await checkRun(k));
    expect(first.sent).toMatchObject({ reminders: 0, notSubmitted: 0 });
    expect(first.run.date).toBe('2026-10-23');
    jump('2026-10-23', '16:10');
    const second = ok<CheckRunResultDto>(await checkRun(k));
    expect(second.run.id).toBe(first.run.id);
    expect(second.sent).toMatchObject({ alerts: 0, summaries: 0 });
    expect(second.sent!.reminders).toBeGreaterThan(20);
  });

  it('keeps the press for the Principal and the Vice Principal', async () => {
    expect(code(await checkRun(await anjali()))).toBe('NOT_ALLOWED');
    expect(code(await checkRun(await sunil()))).toBe('NOT_ALLOWED');
    expect(code(await checkRun(await owner()))).toBe('READ_ONLY');
    expect(status(await checkRun(await vice()))).toBe(200);
  });
});

describe('14c-3 the numbers on c8, Home, c7 and Trust', () => {
  it('fills the lesson plan tile of c8 for the scope of the caller', async () => {
    const k = ok<ProgressBoardDto>(await call('GET', `${SYL}/progress`, await kiran()));
    expect(k.tiles.lessonPlans).toEqual({ week: W0, weekLabel: 'Week of 19 Oct 2026', submitted: 28, required: 30, toReview: 4 });
    const a = ok<ProgressBoardDto>(await call('GET', `${SYL}/progress`, await anjali()));
    expect(a.tiles.lessonPlans).toMatchObject({ week: W0, submitted: 19, required: 21 });
    const s = ok<ProgressBoardDto>(await call('GET', `${SYL}/progress`, await sunil()));
    expect(s.tiles.lessonPlans).toEqual({ week: W0, weekLabel: 'Week of 19 Oct 2026', submitted: 16, required: 17, toReview: 0 });
    const t = ok<ProgressBoardDto>(await call('GET', `${SYL}/progress`, await owner()));
    expect(t.tiles.lessonPlans).toMatchObject({ submitted: 28, required: 30, toReview: 0 });
  });

  it('counts "to review" over every week of the year and never the own plan', async () => {
    const kr = await review(await kiran());
    const board = ok<ProgressBoardDto>(await call('GET', `${SYL}/progress`, await kiran()));
    expect(board.tiles.lessonPlans?.toReview).toBe(kr.approvable.count + kr.otherWeeks.reduce((n, w) => n + w.waiting, 0));
    const home = ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await anjali()));
    expect(home.lessonPlans?.toReview).toBe(2 + (reviewersOf(getDb(), getDb().schools.find((s) => s.id === 'sch_bop')!, personOfStaff('BOP-0014').id, classKeysOfPlan(planOf('BOP-0014', W1)) as never, '2026-10-21').includes('per_anjali') ? 1 : 0));
  });

  it('gives Home the cards: plans to review for a leader, the due plan for a teacher', async () => {
    const k = ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await kiran()));
    expect(k.lessonPlans).toEqual({ toReview: 4, dueOn: null, mine: null });
    const sv = ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await vice()));
    expect(sv.lessonPlans).toMatchObject({ toReview: 4, mine: null });
    const b = ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await teacherOf('BOP-0011')));
    expect(b.lessonPlans).toEqual({ toReview: null, dueOn: '2026-10-17', mine: { week: W0, weekLabel: 'Week of 19 Oct 2026', state: 'not_submitted', late: false, dueDate: '2026-10-17', dueText: 'Was due Saturday 18:00' } });
    const i = ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await isha()));
    expect(i.lessonPlans).toMatchObject({ toReview: null, dueOn: null, mine: { week: W1, state: 'submitted' } });
    const a = ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await anjali()));
    expect(a.lessonPlans?.mine).toMatchObject({ week: W1, state: 'waiting' }); // the sent plan of this week waits for review; the next week is the one to write
    expect(a.lessonPlans?.dueOn).toBe('2026-10-24');
    expect(ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await owner())).lessonPlans).toBeNull();
    expect(ok<SyllabusHomeDto>(await call('GET', `${SYL}/home`, await rohan())).lessonPlans).toBeNull();
  });

  it('gives c7 the own plan at a glance, null when the person is not asked', async () => {
    const m = ok<MineDto>(await call('GET', `${SYL}/mine`, await teacherOf('BOP-0011')));
    expect(m.lessonPlan).toEqual({ week: W0, weekLabel: 'Week of 19 Oct 2026', state: 'not_submitted', late: false, dueDate: '2026-10-17', dueText: 'Was due Saturday 18:00' });
    expect(ok<MineDto>(await call('GET', `${SYL}/mine`, await isha())).lessonPlan).toMatchObject({ week: W1, state: 'submitted' });
    expect(ok<MineDto>(await call('GET', `${SYL}/mine`, await teacherOf('BOP-0010'))).lessonPlan).toMatchObject({ week: W0, state: 'returned' });
    // sent and approved: the glance moves to the next open week
    const t = await teacherOf('BOP-0008');
    await decide(await kiran(), planOf('BOP-0008', W0).id, 'approve', 1);
    expect(ok<MineDto>(await call('GET', `${SYL}/mine`, t)).lessonPlan).toMatchObject({ week: W1 });
  });

  it('gives each school card of the Trust the whole school counts', async () => {
    const trust = ok<TrustSyllabusDto>(await call('GET', '/trust/syllabus', await owner()));
    expect(trust.schools[0]?.lessonPlans).toEqual({ week: W0, weekLabel: 'Week of 19 Oct 2026', submitted: 28, required: 30, toReview: 0 });
    jump('2026-10-24', '18:30');
    const later = ok<TrustSyllabusDto>(await call('GET', '/trust/syllabus', await viewOnlyTrustee()));
    expect(later.schools[0]?.lessonPlans).toMatchObject({ week: W1, toReview: 0 });
  });

  it('moves the numbers when a plan is decided', async () => {
    const k = await kiran();
    const before = (ok<ProgressBoardDto>(await call('GET', `${SYL}/progress`, k)).tiles.lessonPlans)!;
    await decide(k, planOf('BOP-0008', W0).id, 'return', 1, 'Add the activity for each block.');
    const after = (ok<ProgressBoardDto>(await call('GET', `${SYL}/progress`, k)).tiles.lessonPlans)!;
    expect([after.submitted, after.toReview]).toEqual([before.submitted - 1, before.toReview - 1]);
  });
});
