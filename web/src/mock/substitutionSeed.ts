import { isOpen } from '@/domain/approvals';
import { CellBook } from '@/domain/timetable';
import { decide } from './approvalService';
import { dayOf } from './collectionService';
import type { MockDb, PersonRecord, StaffRecord } from './db';
import { createApplication, currentLeaveYear, ensureCredits, ensureLeaveDefaults, evaluateLeave, personOf, principalsOf, type ApplyContext, type LeaveInput } from './leaveService';
import { calendarKind } from './staffAttendanceService';
import {
  assignTeacher,
  awayOnDate,
  candidateCtx,
  candidatesFor,
  deriveNeeds,
  liveRowFor,
  proxyRulesRec,
  publishedCells,
  weekMatches,
  weekOfDate,
  type SubX,
} from './substitutionCore';
import { teachersOf, ttDayOf } from './timetableService';
import { id } from '@/lib/ids';

/**
 * Demo data of flow 13e. Demo School Bopal has a morning with three teachers away (one on approved leave, one on duty for exams, one
 * marked absent by HR), about ten periods to cover and five already given to substitutes. The leave is made when the data is seeded; the other
 * two parts are made again by the demo catch-up whenever a new day opens (only for the demo school), so the board is never empty.
 * The rules start as the starter values (2 a day, 4 a week, allowance off).
 */

const DEMO_SCHOOL = 'sch_bop';
const DAY = 86_400_000;
/** The demo follows Isha Menon's own story elsewhere, so she is never picked here. */
const KEEP_OUT = new Set(['BOP-0014']);
const ASSIGNED = 5;
const MIN_PERIODS = 2;

/** Teachers with the most published periods on a date (busiest first). */
function busiest(x: SubX, date: string): { staff: StaffRecord; slots: string[] }[] {
  const day = ttDayOf(date);
  if (!day) return [];
  const week = weekOfDate(x.db, x.school, date);
  const book = new CellBook(publishedCells(x.db, x.school, date));
  const away = awayOnDate(x, date);
  const out: { staff: StaffRecord; slots: string[] }[] = [];
  for (const st of teachersOf(x.db, x.school.id)) {
    if (KEEP_OUT.has(st.id) || away.has(st.id)) continue;
    const cells = book.ofStaff(st.id).filter((c) => c.day === day && weekMatches(c.week, week));
    if (cells.length >= MIN_PERIODS) out.push({ staff: st, slots: cells.sort((a, b) => a.start - b.start).map((c) => c.slot) });
  }
  return out.sort((a, b) => b.slots.length - a.slots.length || a.staff.id.localeCompare(b.staff.id));
}

/** Approved casual leave for today, made the way a person would have applied yesterday. Anything the rules refuse is skipped. */
function approvedLeaveToday(db: MockDb, x: SubX, staff: StaffRecord): boolean {
  const year = currentLeaveYear(db, x.school.id, x.today);
  const person = personOf(db, staff.personId);
  if (!year || !person) return false;
  ensureLeaveDefaults(db, x.school, x.today);
  const at = x.now - DAY;
  const appliedOn = dayOf(at);
  const cx: ApplyContext = { school: x.school, staff, today: appliedOn, now: at };
  try {
    ensureCredits(db, staff, year, appliedOn, at);
    const input: LeaveInput = { typeCode: 'CL', from: x.today, to: x.today, half: 'none', reason: 'Medical check-up.', attachments: [] };
    const ev = evaluateLeave(db, cx, input, person.id);
    if (ev.problems.length > 0 || !ev.steps) return false;
    const app = createApplication(db, cx, input, ev, person, undefined);
    const req = db.approvalRequests.find((r) => r.id === app.requestId);
    if (!req) return false;
    const trustee = db.assignments.find((a) => a.kind === 'trust' && a.orgId === x.school.orgId && a.level === 'Owner');
    for (let n = 0; n < (req.steps?.length ?? 1) && isOpen(req.status); n++) {
      const step = req.steps?.[req.stepIndex ?? 0];
      let who: PersonRecord | undefined;
      if (step?.kind === 'reporting_head') who = personOf(db, step.personIds[0] ?? '');
      else if (step?.kind === 'trustee' || req.approverRole === 'trustee') who = trustee ? personOf(db, trustee.personId) : undefined;
      else who = personOf(db, principalsOf(db, x.school.id, appliedOn)[0] ?? '');
      if (who) decide(db, req, who, 'Approved', {}, at + (n + 1) * 3_600_000, appliedOn);
    }
    return app.status === 'Approved';
  } catch {
    return false;
  }
}

/** The exam duty, the HR mark and five proxies for today; made once per day for the demo school. */
export function catchUpProxyDemo(x: SubX): void {
  if (x.school.id !== DEMO_SCHOOL) return;
  const rec = proxyRulesRec(x.db, x.school);
  if (rec.demoKey === x.today) return;
  rec.demoKey = x.today;
  if (calendarKind(x.db, x.school.id, x.today).kind !== 'working' || !ttDayOf(x.today)) return;
  const { db } = x;
  const pool = busiest(x, x.today);
  const duty = pool[0];
  if (duty && !db.onDutyEntries.some((e) => e.schoolId === x.school.id && e.staffId === duty.staff.id && !e.removedAt && e.from <= x.today && x.today <= e.to)) {
    db.onDutyEntries.push({ id: id('dty'), schoolId: x.school.id, staffId: duty.staff.id, from: x.today, to: x.today, periods: duty.slots.slice(0, 2), kind: 'Exam duty', reason: 'Supervising the unit test of Class 10.', by: 'Demo data', at: x.now - 3_600_000 });
  }
  const absent = pool[1];
  if (absent && !db.staffAbsentMarks.some((m) => m.schoolId === x.school.id && m.staffId === absent.staff.id && m.date === x.today && !m.undoneAt)) {
    db.staffAbsentMarks.push({ id: id('sam'), schoolId: x.school.id, staffId: absent.staff.id, date: x.today, reason: 'No message from the teacher; HR marked absent.', by: 'Demo data', at: x.now - 1_800_000 });
  }
  const by = personOf(db, principalsOf(db, x.school.id, x.today)[0] ?? '');
  if (!by) return;
  const derived = deriveNeeds(x, x.today);
  let given = db.substitutions.filter((r) => r.schoolId === x.school.id && r.date === x.today && r.status !== 'Removed').length;
  for (const n of derived.needs) {
    if (given >= ASSIGNED) break;
    if (n.wholeDay || liveRowFor(db, x.school.id, n.key)) continue;
    const c = candidateCtx(x, x.today, awayOnDate(x, x.today));
    const pick = c ? candidatesFor(c, n, false).all[0] : undefined;
    if (!pick) continue;
    try {
      assignTeacher(x, { key: n.key, substituteId: pick.staffId, by });
      given++;
    } catch {
      /* the next period */
    }
  }
}

export function seedProxyDemo(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === DEMO_SCHOOL);
  if (!school) return;
  const today = dayOf(now);
  const x: SubX = { db, school, now, today };
  proxyRulesRec(db, school);
  if (calendarKind(db, school.id, today).kind === 'working' && ttDayOf(today)) {
    const leave = busiest(x, today)[0];
    if (leave) approvedLeaveToday(db, x, leave.staff);
  }
  catchUpProxyDemo(x);
}
