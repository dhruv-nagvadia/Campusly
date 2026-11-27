import { addDaysIso } from '@/domain/academic';
import { isOpen } from '@/domain/approvals';
import { countLeave } from '@/domain/leave';
import { decide, withdraw } from './approvalService';
import { dayOf } from './collectionService';
import type { LeaveApplicationRecord, MockDb, PersonRecord, StaffRecord } from './db';
import {
  type ApplyContext,
  calendarOf,
  cancelApproved,
  createApplication,
  currentLeaveYear,
  ensureCredits,
  ensureLeaveDefaults,
  evaluateLeave,
  personOf,
  principalsOf,
  settingsOf,
  type LeaveInput,
} from './leaveService';

/**
 * Demo data of flow 13a. Demo School Bopal gets the starter leave policy and about forty applications in every state: taken, coming up,
 * waiting at step 1 and at step 2, rejected, withdrawn, cancelled after approval and one question to the applicant. Isha Menon has used
 * 9 of her 12 casual leave and has one more request waiting; the Principal's own leave waits for the Owner.
 */

const DAY = 86_400_000;
const CERT = [{ name: 'medical-certificate.pdf', size: 214_000 }];

type Plan = 'approved' | 'step1' | 'step2' | 'rejected' | 'withdrawn' | 'cancelled' | 'question';

export function seedLeave(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === 'sch_bop');
  if (!school) return;
  const today = dayOf(now);
  const year = currentLeaveYear(db, school.id, today);
  if (!year) return;
  ensureLeaveDefaults(db, school, today);
  const cal = calendarOf(db, year);
  const settings = settingsOf(db, school.id);

  /** The first working day on or after `offset` days from today. */
  const workday = (offset: number): string => {
    let d = addDaysIso(today, offset);
    for (let n = 0; n < 10; n++) {
      if (countLeave(d, d, cal, { sandwich: false, saturdayHalf: settings.saturdayHalf, half: 'none' }).days > 0) return d;
      d = addDaysIso(d, 1);
    }
    return d;
  };

  // Bopal has no one with the Coordinator designation, so HR named Anjali Mehta (Coordinator, Middle and Secondary) as the first approver
  // for the teachers who report to a Coordinator. Everyone else goes straight to the Principal.
  const anjali = db.staff.find((s) => s.id === 'BOP-0021' && s.schoolId === school.id);
  const coordinator = db.designations.find((d) => d.schoolId === school.id && d.templateKey === 'coordinator');
  if (anjali && coordinator) {
    for (const st of db.staff) {
      if (st.schoolId !== school.id || st.id === anjali.id || db.leaveProfiles.some((p) => p.staffId === st.id)) continue;
      if (db.designations.find((d) => d.id === st.designationId)?.reportsToId !== coordinator.id) continue;
      db.leaveProfiles.push({ staffId: st.id, schoolId: school.id, approverPersonId: anjali.personId, note: 'Reports to the Coordinator, Middle and Secondary', updatedBy: 'HR Executive', updatedAt: now - 60 * DAY });
    }
  }

  const trustee = db.assignments.find((a) => a.kind === 'trust' && a.orgId === school.orgId && a.level === 'Owner');
  const decider = (a: LeaveApplicationRecord, on: string): PersonRecord | undefined => {
    const req = db.approvalRequests.find((r) => r.id === a.requestId);
    if (!req) return undefined;
    const step = req.steps?.[req.stepIndex ?? 0];
    if (step?.kind === 'reporting_head') return personOf(db, step.personIds[0] ?? '');
    if (step?.kind === 'trustee' || req.approverRole === 'trustee') return trustee ? personOf(db, trustee.personId) : undefined;
    return personOf(db, principalsOf(db, school.id, on)[0] ?? '');
  };

  /** Applies on a past day and settles the request the way the plan says; anything the rules refuse is skipped. */
  const apply = (staff: StaffRecord | undefined, typeCode: string, from: number, span: number, reason: string, plan: Plan, appliedDaysBefore = 5, extra: Partial<LeaveInput> = {}): LeaveApplicationRecord | undefined => {
    if (!staff) return undefined;
    const person = personOf(db, staff.personId);
    if (!person) return undefined;
    const start = workday(from);
    const end = span <= 1 ? start : workday(from + span - 1);
    const at = now - appliedDaysBefore * DAY;
    const appliedOn = dayOf(at);
    if (appliedOn < year.start || end > year.end) return undefined;
    const cx: ApplyContext = { school, staff, today: appliedOn, now: at };
    ensureCredits(db, staff, year, appliedOn, at);
    const input: LeaveInput = { typeCode, from: start, to: end, half: 'none', reason, attachments: typeCode === 'SL' ? CERT : [], ...extra };
    try {
      const ev = evaluateLeave(db, cx, input, person.id);
      if (ev.problems.length > 0 || !ev.steps) return undefined;
      const app = createApplication(db, cx, input, ev, person, undefined);
      const req = db.approvalRequests.find((r) => r.id === app.requestId);
      if (!req) return app;
      const step = (n: number): void => {
        const who = decider(app, appliedOn);
        if (who) decide(db, req, who, 'Approved', {}, at + (n + 1) * 3_600_000, appliedOn);
      };
      const total = req.steps?.length ?? 1;
      if (plan === 'approved' || plan === 'cancelled') {
        for (let n = 0; n < total && isOpen(req.status); n++) step(n);
        if (plan === 'cancelled' && app.status === 'Approved') cancelApproved(db, app, person, 'Plan changed', false, now - DAY);
      } else if (plan === 'step2') {
        if (total > 1) step(0);
      } else if (plan === 'rejected') {
        const who = decider(app, appliedOn);
        if (who) decide(db, req, who, 'Rejected', { note: 'Exams are on those days. Please pick another date.' }, at + 3_600_000, appliedOn);
      } else if (plan === 'withdrawn') {
        withdraw(db, req, person, 'Withdrawn by the applicant.', at + 2 * 3_600_000);
        app.cancel = { byName: person.name, at: at + 2 * 3_600_000, reason: 'Withdrawn before a decision', recall: false };
      } else if (plan === 'question') {
        const who = decider(app, appliedOn);
        if (who) decide(db, req, who, 'Asked for information', { note: 'Please tell me who will take your classes.' }, at + 3_600_000, appliedOn);
      }
      return app;
    } catch {
      return undefined;
    }
  };

  const staffAt = (code: string): StaffRecord | undefined => db.staff.find((s) => s.id === code && s.schoolId === school.id);

  /* ---------- the people the demo follows ---------- */

  const isha = staffAt('BOP-0014');
  // 4 + 3 + 2 days of casual leave taken, one more request of 3 days waiting at step 1
  apply(isha, 'CL', -75, 4, 'Cousin wedding in Surat.', 'approved', 82);
  apply(isha, 'CL', -41, 3, 'Parents visiting from Nashik.', 'approved', 48);
  apply(isha, 'CL', -18, 2, 'Home repair work.', 'approved', 24);
  apply(isha, 'CL', 9, 3, 'Family function in Udaipur.', 'step1', 2);
  apply(staffAt('BOP-0001'), 'CL', 12, 2, 'Education conference in Pune.', 'step1', 1);
  apply(staffAt('BOP-0021'), 'SL', -3, 2, 'Fever and cold.', 'approved', 4, { docLater: false });
  apply(staffAt('BOP-0021'), 'CL', 20, 1, 'Passport appointment.', 'step1', 1);

  /* ---------- everyone else: a spread over the year ---------- */

  const everyone = db.staff
    .filter((s) => s.schoolId === school.id && s.status !== 'left' && !['BOP-0001', 'BOP-0014', 'BOP-0021'].includes(s.id))
    .sort((a, b) => a.id.localeCompare(b.id));
  const kinds: { plan: Plan; type: string; from: number; span: number; ago: number; reason: string }[] = [
    { plan: 'approved', type: 'CL', from: -60, span: 2, ago: 66, reason: 'Family function.' },
    { plan: 'approved', type: 'SL', from: -33, span: 3, ago: 34, reason: 'Viral fever, doctor advised rest.' },
    { plan: 'approved', type: 'CL', from: -12, span: 1, ago: 17, reason: 'Bank work.' },
    { plan: 'approved', type: 'CL', from: 6, span: 2, ago: 5, reason: 'Sister engagement.' },
    { plan: 'step1', type: 'CL', from: 8, span: 1, ago: 1, reason: 'Child school function.' },
    { plan: 'step1', type: 'SL', from: 1, span: 2, ago: 0, reason: 'Back pain.' },
    { plan: 'step2', type: 'CL', from: 15, span: 3, ago: 3, reason: 'Visit to native place.' },
    { plan: 'rejected', type: 'CL', from: 4, span: 2, ago: 6, reason: 'Personal work.' },
    { plan: 'withdrawn', type: 'CL', from: 11, span: 1, ago: 4, reason: 'Plan changed before approval.' },
    { plan: 'cancelled', type: 'CL', from: 25, span: 2, ago: 9, reason: 'Trip planned with family.' },
    { plan: 'question', type: 'CL', from: 22, span: 2, ago: 2, reason: 'Wedding of a friend.' },
  ];
  let n = 0;
  for (const staff of everyone) {
    if (n >= 36) break;
    const k = kinds[n % kinds.length];
    if (!k) break;
    // the later rounds shift the dates a little so the calendar does not stack every leave on the same days
    const shift = Math.floor(n / kinds.length) * 4;
    apply(staff, k.type, k.from + (k.from < 0 ? -shift : shift), k.span, k.reason, k.plan, k.ago + (k.from < 0 ? shift : 0));
    n++;
  }
}
