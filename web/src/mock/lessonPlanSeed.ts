import { isOpen } from '@/domain/approvals';
import {
  addWeeks,
  dayOfMoment,
  dueAtOf,
  firstReminderAtOf,
  lessonPlanNumber,
  mostRecentlyDueWeek,
  secondReminderAtOf,
  weekInYear,
} from '@/domain/lessonPlan';
import { ALERT_ROLE_LABELS } from '@/domain/syllabusProgress';
import { id } from '@/lib/ids';
import { decide } from './approvalService';
import type { AcademicYearRecord, LessonPlanLineRecord, LessonPlanRecord, MockDb, PersonRecord, SchoolRecord, StaffRecord } from './db';
import { createApplication, ensureCredits, ensureLeaveDefaults, evaluateLeave, personOf, principalsOf, type ApplyContext, type LeaveInput } from './leaveService';
import { activeLeaders, principalsOf as schoolPrincipals, reviewersOf, vicePrincipalsOf } from './lessonPlanAccess';
import { classKeysOfLines, leaveCover, planEnv, prefilledRecord, staffOfSchool, staffWeek, weekCtx, type Block, type PlanBase, type PlanEnv } from './lessonPlanCore';
import { releasePlanAlerts } from './lessonPlanService';
import { syllabusAccess, type SylX } from './syllabusAccess';

/**
 * Demo of Flow 14c-3 on Demo School Bopal (relative to the build day, so it always has a live week). R is the plan week most recently due:
 *  - R (this week): every asked teacher has a plan. Isha Menon (5-A) was returned once, sent again and approved; Anjali Mehta (Coordinator
 *    who teaches) is Submitted and waits for the Vice Principal; two teachers are Submitted; one is Returned with a remark; one sent nothing
 *    (Not submitted: the reminders, the notice and the summaries to the reviewers were released by the real rules at their moments);
 *    everyone else is Approved.
 *  - R-2 and R-1: a small group is Approved, one of them Late; R+1 (next week): Isha Menon has sent early, one teacher has a private Draft
 *    and one teacher is On leave for the whole week (an approved leave made by the real leave rules).
 * Plans are written as records (history rows included); the leave and the alerts come from the real services.
 */

const DEMO_SCHOOL = 'sch_bop';
const HOUR = 3_600_000;

const METHODS = ['Explain with examples on the board', 'Group work and class discussion', 'Demonstration with objects', 'Worksheet practice in pairs', 'Story and questions', 'Quick quiz and correction'];
const ACTIVITIES = ['Chart paper and markers', 'Flash cards', 'Short video clip', 'Concept map in notebooks', '', 'Models made from waste material'];
const HOMEWORK = ['Exercise at the end of the chapter', 'Five questions in the notebook', 'Read the next topic', '', 'Draw and label the diagram', 'Learn the new words'];
const RETURN_REMARK = 'Please add the homework planned and the activity for 7-B before sending again.';

interface Ctx {
  db: MockDb;
  school: SchoolRecord;
  year: AcademicYearRecord;
  now: number;
  today: string;
  env: PlanEnv;
  seq: number;
}

interface Reviewer {
  person: PersonRecord;
  role: string;
}

const textOf = (list: readonly string[], n: number): string => list[n % list.length] as string;

/** The role a reviewer decides in, as the history shows it. */
function roleOf(c: Ctx, personId: string): string {
  if (schoolPrincipals(c.db, c.school, c.today).includes(personId)) return ALERT_ROLE_LABELS.principal ?? 'Principal';
  if (vicePrincipalsOf(c.db, c.school, c.today).includes(personId)) return ALERT_ROLE_LABELS.vice_principal ?? 'Vice Principal';
  const lead = activeLeaders(c.db, c.school.id, c.today).find((l) => l.personId === personId);
  return (lead && ALERT_ROLE_LABELS[lead.role]) || 'Staff';
}

function reviewerOf(c: Ctx, authorId: string, lines: readonly LessonPlanLineRecord[]): Reviewer | undefined {
  const first = reviewersOf(c.db, c.school, authorId, classKeysOfLines(c.db, lines), c.today)[0];
  const person = first ? c.db.people.find((p) => p.id === first) : undefined;
  return person ? { person, role: roleOf(c, person.id) } : undefined;
}

function linesOf(c: Ctx, blocks: readonly Block[], seed: number, opts: { weak?: boolean } = {}): LessonPlanLineRecord[] {
  return blocks.map((b, i) => {
    const base = prefilledRecord(c.env, b);
    const n = seed + i;
    return {
      ...base,
      topic: base.topic || 'Revision of the work done so far',
      method: textOf(METHODS, n),
      activity: opts.weak && i === 0 ? '' : textOf(ACTIVITIES, n),
      homework: opts.weak && i === 0 ? '' : textOf(HOMEWORK, n),
    };
  });
}

interface PlanSpec {
  staff: StaffRecord;
  week: string;
  blocks: readonly Block[];
  seed: number;
  /** The path the plan went through. */
  path: 'draft' | 'submitted' | 'approved' | 'returned' | 'edited' | 'returned_then_approved';
  /** Sent after the due time. */
  late?: boolean;
  /** Hours before the due time the first Submit was made (default 10). */
  early?: number;
}

/** Writes one plan with its history. Times stay in the past and strictly increase. */
function writePlan(c: Ctx, s: PlanSpec): LessonPlanRecord | undefined {
  const person = c.db.people.find((p) => p.id === s.staff.personId);
  if (!person || s.blocks.length === 0) return undefined;
  const cap = c.now - 60_000;
  const due = dueAtOf(s.week, c.env.settings);
  let t = Math.min(s.late ? due + 3 * HOUR : due - (s.early ?? 10 + (s.seed % 4) * 2) * HOUR, cap - 30 * HOUR);
  if (s.late) t = Math.min(due + 3 * HOUR, cap - 2 * HOUR);
  const next = (hours: number): number => {
    t = Math.max(t + 1, Math.min(t + hours * HOUR, cap));
    return t;
  };
  c.seq += 1;
  const lines = linesOf(c, s.blocks, s.seed, { weak: s.path === 'returned' || s.path === 'returned_then_approved' });
  const created = Math.min(t - 6 * HOUR, cap);
  const plan: LessonPlanRecord = {
    id: id('lp'),
    schoolId: c.school.id,
    yearId: c.year.id,
    seq: c.seq,
    number: lessonPlanNumber(c.year.start, c.seq),
    staffId: s.staff.id,
    personId: person.id,
    week: s.week,
    status: 'draft',
    version: null,
    late: false,
    submittedAt: null,
    firstSubmittedAt: null,
    reviewedByPersonId: null,
    reviewedBy: null,
    reviewerRole: null,
    reviewedAt: null,
    reviewedVersion: null,
    remark: null,
    lines,
    createdAt: created,
    updatedAt: created,
    requestIds: [],
  };
  c.db.lessonPlans.push(plan);
  if (s.path === 'draft') return plan;
  const row = (version: number | null, action: 'submitted' | 'edited' | 'returned' | 'approved' | 'reopened', by: Pick<Reviewer, 'person' | 'role'> | null, at: number, remark: string | null, withLines: LessonPlanLineRecord[]): void => {
    c.db.lessonPlanVersions.push({
      id: id('lpv'),
      planId: plan.id,
      schoolId: c.school.id,
      version,
      action,
      byPersonId: by ? by.person.id : person.id,
      by: by ? by.person.name : person.name,
      byRole: by ? by.role : roleOf(c, person.id) === 'Staff' ? 'Teacher' : roleOf(c, person.id),
      at,
      remark,
      lines: withLines,
    });
  };
  const submit = (version: number, action: 'submitted' | 'edited', withLines: LessonPlanLineRecord[]): void => {
    const at = next(1);
    plan.status = 'submitted';
    plan.version = version;
    plan.submittedAt = at;
    plan.updatedAt = at;
    if (plan.firstSubmittedAt === null) {
      plan.firstSubmittedAt = at;
      plan.late = at >= due;
    }
    plan.lines = withLines;
    row(version, action, null, at, null, withLines);
  };
  const decideRow = (decision: 'approved' | 'returned', remark: string | null): void => {
    const by = reviewerOf(c, person.id, plan.lines);
    if (!by) return;
    const at = next(7);
    plan.status = decision;
    plan.reviewedByPersonId = by.person.id;
    plan.reviewedBy = by.person.name;
    plan.reviewerRole = by.role;
    plan.reviewedAt = at;
    plan.reviewedVersion = plan.version;
    plan.remark = remark;
    plan.updatedAt = at;
    row(plan.version, decision, by, at, remark, []);
  };
  submit(1, 'submitted', lines);
  if (s.path === 'approved') decideRow('approved', null);
  else if (s.path === 'returned') decideRow('returned', RETURN_REMARK);
  else if (s.path === 'edited') {
    submit(2, 'edited', lines.map((l, i) => (i === 0 ? { ...l, homework: 'Exercise at the end of the chapter and the notebook work' } : l)));
  } else if (s.path === 'returned_then_approved') {
    decideRow('returned', RETURN_REMARK);
    submit(2, 'submitted', linesOf(c, s.blocks, s.seed + 3));
    decideRow('approved', null);
  }
  return plan;
}

/** An approved leave for the whole week, made by the real rules; returns true when the staff member is On leave all week. */
function leaveForWeek(c: Ctx, staff: StaffRecord, week: string): boolean {
  const ctx = weekCtx(c.env, week);
  const from = ctx.dates[0];
  const to = ctx.endsOn;
  const person = personOf(c.db, staff.personId);
  if (!from || !to || !person) return false;
  const base: ApplyContext = { school: c.school, staff, today: c.today, now: c.now };
  try {
    ensureLeaveDefaults(c.db, c.school, c.today);
    const year = c.db.academicYears.find((y) => y.id === c.year.id);
    if (year) ensureCredits(c.db, staff, year, c.today, c.now);
    const input: LeaveInput = { typeCode: 'CL', from, to, half: 'none', reason: 'Family function out of town.', attachments: [] };
    const ev = evaluateLeave(c.db, base, input, person.id);
    if (ev.problems.length > 0 || !ev.steps) return false;
    const app = createApplication(c.db, base, input, ev, person, undefined);
    const req = c.db.approvalRequests.find((r) => r.id === app.requestId);
    if (!req) return false;
    for (let n = 0; n < (req.steps?.length ?? 1) && isOpen(req.status); n++) {
      const step = req.steps?.[req.stepIndex ?? 0];
      const who = step?.kind === 'reporting_head' ? personOf(c.db, step.personIds[0] ?? '') : personOf(c.db, principalsOf(c.db, c.school.id, c.today)[0] ?? '');
      if (!who) break;
      decide(c.db, req, who, 'Approved', {}, c.now - HOUR, c.today);
    }
    return leaveCover(c.db, staff.id, ctx.dates).on;
  } catch {
    return false;
  }
}

export function seedLessonPlanDemo(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === DEMO_SCHOOL);
  const year = school && db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  if (!school || !year) return;
  const day = dayOfMoment(now);
  const today = day > year.end ? year.end : day;
  if (today <= year.start) return;
  const base: PlanBase = { db, school, today, now };
  const env = planEnv(base, year);
  if (env.settings.lessonPlansFor === 'none') return;
  const c: Ctx = { db, school, year, now, today, env, seq: 0 };
  const R = mostRecentlyDueWeek(now, today, env.settings, year);
  const askedIn = (week: string): { staff: StaffRecord; blocks: Block[] }[] =>
    staffOfSchool(db, school.id)
      .map((staff) => ({ staff, sw: staffWeek(env, staff, week) }))
      .filter((r) => r.sw.blocks.length > 0 && r.sw.state !== 'not_required' && r.sw.state !== 'no_school' && r.sw.state !== 'on_leave')
      .map((r) => ({ staff: r.staff, blocks: r.sw.blocks }));
  const inYear = (w: string): boolean => weekInYear(w, year) && weekCtx(env, w).dates.length > 0;
  const week0 = R;
  const asked = askedIn(week0);
  const pick = (code: string) => asked.find((a) => a.staff.id === code);
  const isha = pick('BOP-0014');
  const anjali = pick('BOP-0021');
  const rest = asked.filter((a) => !['BOP-0014', 'BOP-0021'].includes(a.staff.id)).sort((a, b) => a.staff.id.localeCompare(b.staff.id));
  const [s1, s2, returned, missing, lateOne, ...others] = rest;

  /* ---- the week most recently due ---- */
  if (inYear(week0)) {
    if (isha) writePlan(c, { staff: isha.staff, week: week0, blocks: isha.blocks, seed: 1, path: 'returned_then_approved' });
    if (anjali) writePlan(c, { staff: anjali.staff, week: week0, blocks: anjali.blocks, seed: 2, path: 'submitted' });
    if (s1) writePlan(c, { staff: s1.staff, week: week0, blocks: s1.blocks, seed: 3, path: 'submitted' });
    if (s2) writePlan(c, { staff: s2.staff, week: week0, blocks: s2.blocks, seed: 4, path: 'edited' });
    if (returned) writePlan(c, { staff: returned.staff, week: week0, blocks: returned.blocks, seed: 5, path: 'returned' });
    if (lateOne) writePlan(c, { staff: lateOne.staff, week: week0, blocks: lateOne.blocks, seed: 6, path: 'approved', late: true });
    others.forEach((o, i) => writePlan(c, { staff: o.staff, week: week0, blocks: o.blocks, seed: 7 + i, path: 'approved' }));
    void missing;
  }

  /* ---- earlier weeks: a small group, one Late ---- */
  for (const back of [1, 2]) {
    const w = addWeeks(week0, -back);
    if (!inYear(w)) continue;
    const group = askedIn(w);
    const hasMore = (code: string) => group.find((g) => g.staff.id === code);
    let n = 0;
    for (const code of ['BOP-0014', 'BOP-0021', 'BOP-0018']) {
      const g = hasMore(code);
      if (g) writePlan(c, { staff: g.staff, week: w, blocks: g.blocks, seed: 20 + back * 5 + n++, path: 'approved' });
    }
    group
      .filter((g) => !['BOP-0014', 'BOP-0021', 'BOP-0018'].includes(g.staff.id))
      .sort((a, b) => a.staff.id.localeCompare(b.staff.id))
      .slice(0, 6)
      .forEach((g, i) => writePlan(c, { staff: g.staff, week: w, blocks: g.blocks, seed: 40 + back * 7 + i, path: 'approved', late: back === 1 && i === 2 }));
  }

  /* ---- the coming week: an early plan, a private Draft and one teacher on leave ---- */
  const next = addWeeks(week0, 1);
  if (inYear(next)) {
    const coming = askedIn(next);
    const ish = coming.find((g) => g.staff.id === 'BOP-0014');
    if (ish) writePlan(c, { staff: ish.staff, week: next, blocks: ish.blocks, seed: 60, path: 'submitted', early: 40 });
    const spare = coming.filter((g) => !['BOP-0014', 'BOP-0021', 'BOP-0018'].includes(g.staff.id)).sort((a, b) => a.staff.id.localeCompare(b.staff.id));
    const drafter = spare[0];
    if (drafter) writePlan(c, { staff: drafter.staff, week: next, blocks: drafter.blocks, seed: 61, path: 'draft', early: 30 });
    for (const cand of spare.slice(1, 7)) {
      if (leaveForWeek(c, cand.staff, next)) break;
    }
  }

  /* ---- the reminders and notices of the week most recently due, released at their moments by the real rules ---- */
  const actor = db.people.find((p) => p.id === (schoolPrincipals(db, school, today)[0] ?? ''));
  const assignment = actor && db.assignments.find((a) => a.personId === actor.id && a.roleKey === 'principal' && a.schoolId === school.id);
  if (actor && assignment) {
    const at = (moment: number): SylX => ({ db, school, person: actor, acc: syllabusAccess({ kind: 'school', assignment, person: actor, db, today: dayOfMoment(moment) }, school), now: moment, today: dayOfMoment(moment), lock: null });
    for (const moment of [firstReminderAtOf(week0, env.settings), secondReminderAtOf(week0, env.settings), dueAtOf(week0, env.settings) + 60_000, now]) {
      if (moment <= now) releasePlanAlerts(at(moment), false, moment === now ? undefined : week0);
    }
  }
}
