import { addDaysIso } from '@/domain/academic';
import type { ReasonType } from '@/domain/attendanceLeave';
import { id } from '@/lib/ids';
import { seedAlerts } from './attendanceAlertService';
import { createLeave, decideLeave, type LeaveX } from './attendanceLeaveService';
import { classTeacherPerson } from './attendanceNotify';
import { registerOf, rosterOf, schoolDates, type AttAccess } from './attendanceService';
import type { AcademicYearRecord, DivisionRecord, MockDb, SchoolRecord, StudentRecord } from './db';
import { evaluateFollowups } from './followupService';

/**
 * Demo of Flow 13c on Demo School Bopal: leave in every state (Aarav Sharma's parent has an Approved, a Rejected and a waiting one), an
 * explained absence, a long leave waiting for the Principal, a medical leave with the certificate pending, two follow-ups, the Absent
 * alerts of the last two school days and today, and the low-attendance messages already sent.
 */

const HOUR = 3_600_000;

export interface LeaveDemo {
  db: MockDb;
  school: SchoolRecord;
  year: AcademicYearRecord;
  today: string;
  now: number;
  window: string[];
  aarav: StudentRecord | undefined;
  below: StudentRecord | undefined;
  watch: StudentRecord | undefined;
  target5: DivisionRecord | undefined;
}

const accOf = (role: string, own: string[] = []): AttAccess => ({
  kind: 'school',
  role,
  staffId: null,
  markAll: false,
  readAll: false,
  scope: null,
  own: new Map(own.map((d) => [d, 'class' as const])),
  countsOnly: false,
  studentCountsOnly: false,
});

export function seedLeaveDemo(d: LeaveDemo): void {
  const { db, school, year, today, now, window, aarav, below, watch, target5 } = d;
  const upcoming = schoolDates(db, year, addDaysIso(today, 1), addDaysIso(today, 45));
  const base = { db, school, today, now };
  const put = (l: { createdAt: number; decisions: { at: number }[] }, hoursAgo: number): void => {
    l.createdAt = now - hoursAgo * HOUR;
    l.decisions.forEach((e, n) => {
      e.at = now - Math.max(0, hoursAgo - 1 - n) * HOUR;
    });
  };
  const attempt = (fn: () => void): void => {
    try {
      fn();
    } catch {
      // a demo row that no longer fits the calendar is skipped
    }
  };
  const guardianOf = (st: StudentRecord, name?: string) => {
    const gs = db.guardians.filter((g) => g.familyId === st.familyId);
    return gs.find((g) => name && g.name.startsWith(name)) ?? gs.find((g) => g.primary) ?? gs[0];
  };
  const divisionOfStudent = (st: StudentRecord): DivisionRecord | undefined => {
    const en = db.enrolments.find((e) => e.studentId === st.id && e.yearId === year.id);
    return en?.divisionId ? db.divisions.find((v) => v.id === en.divisionId) : undefined;
  };
  const asTeacher = (div: DivisionRecord | undefined): LeaveX | null => {
    const person = div ? classTeacherPerson(db, div, today) : undefined;
    return div && person ? { ...base, person, acc: accOf('teacher', [div.id]) } : null;
  };
  const apply = (st: StudentRecord, from: string, to: string, reasonType: ReasonType, reason: string, parent?: string) => {
    const g = guardianOf(st, parent);
    const person = db.people.find((p) => g && p.mobile === g.mobile) ?? db.people[0];
    if (!person) throw new Error('no person');
    const x: LeaveX = { ...base, person, acc: accOf('parent') };
    return createLeave(x, { studentId: st.id, from, to, reasonType, reason, files: [], channel: 'app', receivedOn: null, requestedBy: { kind: 'guardian', id: g?.id ?? '', name: g?.name ?? 'Parent', relation: g?.relation ?? 'Guardian' } }).leave;
  };
  const day = (n: number): string => upcoming[n] ?? (upcoming[upcoming.length - 1] as string);

  if (aarav) {
    const t = asTeacher(divisionOfStudent(aarav));
    attempt(() => {
      const l = apply(aarav, day(2), day(3), 'travel', 'Family wedding in Surat.', 'Nirav');
      if (t) decideLeave(t, l, 'approve', '');
      put(l, 30);
    });
    attempt(() => {
      const l = apply(aarav, day(0), day(0), 'sports', 'Inter-school chess match.', 'Nirav');
      if (t) decideLeave(t, l, 'reject', 'Unit test is on this day, please attend.');
      put(l, 20);
    });
    attempt(() => put(apply(aarav, day(8), day(9), 'medical', 'Dental treatment.', 'Nirav'), 4));
  }

  const roster = target5 ? rosterOf(db, target5, window[window.length - 1] as string).filter((r) => r.student.id !== aarav?.id && r.student.id !== below?.id && r.student.id !== watch?.id) : [];
  const teacher = asTeacher(target5);
  const explainDay = window[window.length - 2];
  const pupil = roster[2]?.student;
  if (target5 && pupil && explainDay) {
    attempt(() => {
      const reg = registerOf(db, target5.id, explainDay);
      if (reg) {
        reg.entries = reg.entries.filter((e) => e.studentId !== pupil.id);
        reg.entries.push({ studentId: pupil.id, status: 'A' });
      }
      put(apply(pupil, explainDay, explainDay, 'medical', 'Fever and cold.'), 6);
    });
  }
  const longPupil = roster[4]?.student;
  if (longPupil && teacher) {
    attempt(() => {
      const l = apply(longPupil, day(3), day(9), 'family', 'Visiting grandparents out of town.');
      decideLeave(teacher, l, 'approve', '');
      put(l, 10);
    });
  }
  const sickPupil = roster[6]?.student;
  if (sickPupil && teacher) {
    attempt(() => {
      const l = apply(sickPupil, day(0), day(2), 'medical', 'Viral fever, doctor advised rest.');
      decideLeave(teacher, l, 'approve', '');
      put(l, 8);
    });
  }
  const spare = roster[8]?.student;
  if (spare && teacher) attempt(() => put(apply(spare, day(1), day(1), 'religious', 'Festival at the family temple.'), 3));

  // two follow-ups: 4 and 8 absent working days in a row
  const runOf = (st: StudentRecord | undefined, n: number): void => {
    if (!st) return;
    const en = db.enrolments.find((e) => e.studentId === st.id && e.yearId === year.id);
    // today's register counts too: a child Present today would end the run
    for (const date of [...window.slice(-n), today]) {
      const reg = en?.divisionId ? registerOf(db, en.divisionId, date) : undefined;
      if (!reg) continue;
      reg.entries = reg.entries.filter((e) => e.studentId !== st.id);
      reg.entries.push({ studentId: st.id, status: 'A' });
    }
  };
  const pool = db.divisions
    .filter((v) => v.schoolId === school.id && v.yearId === year.id && v.id !== target5?.id)
    .flatMap((v) => rosterOf(db, v, window[window.length - 1] as string).map((r) => r.student))
    .filter((st) => st.id !== aarav?.id && st.id !== below?.id && st.id !== watch?.id);
  const f1 = pool[5];
  const f2 = pool[Math.min(40, pool.length - 1)];
  runOf(f1, 4);
  runOf(f2, 8);
  evaluateFollowups(db, school, year, [f1?.id, f2?.id].filter((v): v is string => !!v), now, today);
  const second = db.attendanceFollowups.find((f) => f.studentId === f2?.id);
  if (second) {
    second.createdAt = now - 3 * 24 * HOUR;
    second.notes.push({ id: id('afn'), text: 'Called the father: the child has typhoid, back in a week.', outcome: 'reached', byName: 'Class teacher', at: now - 2 * 24 * HOUR });
    second.status = 'contacted';
  }

  // the Absent alerts of the last two school days and today, and the low-attendance messages already sent
  seedAlerts(db, school, [...window.slice(-2), today], now);
  for (const st of [below, watch]) if (st) db.attendanceLowNotices.push({ studentId: st.id, state: st === below ? 'below' : 'watch', at: now - 3 * 24 * HOUR });
}
