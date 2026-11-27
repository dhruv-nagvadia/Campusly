import { addDaysIso } from '@/domain/academic';
import { MARKER_LABELS, dateLabel, registerIdOf, type EntryStatus, type MarkerKind } from '@/domain/attendance';
import { id } from '@/lib/ids';
import type { AttendanceEntryRecord, AttendanceHistoryRecord, AttendanceRegisterRecord, DivisionRecord, MockDb, StudentRecord } from './db';
import { raiseRequest } from './approvalService';
import { dayOf } from './collectionService';
import { awayOn } from './leaveService';
import { seedLeaveDemo } from './attendanceLeaveSeed';
import { seedPeriodDemo } from './attendancePeriodSeed';
import {
  classOf,
  divisionsOfYear,
  holidayNames,
  labelOf,
  noSchoolReason,
  registerOf,
  rosterOf,
  rulesRecordOf,
  schoolDates,
  teachersOf,
} from './attendanceService';

/**
 * Demo data of flow 13b. Demo School Bopal gets the registers of the last 30 school days for every division (exceptions only), totals before
 * that window as an opening row per child, today's registers (three divisions still not marked), Aarav Sharma with 2 absent days, 1 late and
 * 1 half day, one child Below and one on Watch, a correction waiting for the Principal and one frozen date for Class 12.
 */

const IST_MS = 5.5 * 60 * 60 * 1000;
const HOUR = 3_600_000;
const WINDOW_DAYS = 30;

/** A repeatable number from 0 to 999 for two keys (no random numbers, so the seed is the same every time). */
function pick(a: string, b: string): number {
  let h = 2166136261;
  for (const ch of `${a}|${b}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) % 1000;
}

/** The moment of a local (IST) time on a date. */
const atOn = (date: string, minutes: number): number => Date.parse(`${date}T00:00:00Z`) - IST_MS + minutes * 60_000;

export function seedAttendance(db: MockDb, now: number): void {
  const school = db.schools.find((s) => s.id === 'sch_bop');
  const year = school ? db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current') : undefined;
  if (!school || !year) return;
  const today = dayOf(now);
  rulesRecordOf(db, school.id);
  const hol = holidayNames(db, year.id);
  const principal = db.assignments.find((a) => a.roleKey === 'principal' && a.schoolId === school.id);
  const principalPerson = principal ? db.people.find((p) => p.id === principal.personId) : undefined;

  // the last 30 school days before today
  const window: string[] = [];
  for (let d = addDaysIso(today, -1); window.length < WINDOW_DAYS && d >= year.start; d = addDaysIso(d, -1)) if (!noSchoolReason(db, year, d, hol)) window.unshift(d);
  if (window.length === 0) return;
  const first = window[0] as string;
  const divisions = divisionsOfYear(db, school.id, year.id);

  /* ---------- opening totals before the window ---------- */
  const asOf = addDaysIso(first, -1);
  const students = db.students.filter((s) => s.schoolId === school.id);
  const enrolled = new Map(db.enrolments.filter((e) => e.yearId === year.id).map((e) => [e.studentId, e]));
  const opening = new Map<string, { marked: number; absent: number; leave: number; half: number; late: number }>();
  for (const st of students) {
    const en = enrolled.get(st.id);
    if (!en?.divisionId) continue;
    const from = st.joinedOn > year.start ? st.joinedOn : year.start;
    const marked = schoolDates(db, year, from, asOf).length;
    if (marked === 0) continue;
    const n = pick(st.id, 'opening');
    const absent = Math.round((marked * (2 + (n % 60) / 10)) / 100); // 2 to 8 percent of the days
    opening.set(st.id, { marked, absent, leave: 0, half: n % 7 === 0 ? 1 : 0, late: n % 5 });
  }

  /* ---------- the people the demo follows ---------- */
  const aarav = students.find((s) => s.firstName === 'Aarav' && s.lastName === 'Sharma' && enrolled.get(s.id)?.divisionId);
  const aaravDates = new Map<string, EntryStatus>([
    [window[3] as string, 'A'],
    [window[Math.min(11, window.length - 1)] as string, 'A'],
    [window[Math.min(17, window.length - 1)] as string, 'L'],
    [window[Math.min(23, window.length - 1)] as string, 'H'],
  ]);
  const boardDivision = divisions.find((d) => classOf(db, d)?.key === '10') ?? divisions[divisions.length - 1];
  const below = boardDivision ? rosterOf(db, boardDivision, window[window.length - 1] as string)[5]?.student : undefined;
  const watchDivision = divisions.find((d) => classOf(db, d)?.key === '9') ?? boardDivision;
  const watch = watchDivision ? rosterOf(db, watchDivision, window[window.length - 1] as string)[3]?.student : undefined;
  const forced = new Map<string, number>(); // student -> absent days wanted inside the window
  if (below) forced.set(below.id, 7);
  if (watch) forced.set(watch.id, 3);
  const target = (st: StudentRecord | undefined, percent: number): void => {
    const o = st ? opening.get(st.id) : undefined;
    if (!st || !o) return;
    const total = o.marked + window.length;
    o.absent = Math.max(0, Math.round(total * (1 - percent / 100)) - (forced.get(st.id) ?? 0));
    o.half = 0;
    o.late = 0;
  };
  target(below, 68.4);
  target(watch, 78.6);
  if (aarav) {
    const o = opening.get(aarav.id);
    if (o) {
      o.absent = Math.round(o.marked * 0.03);
      o.half = 0;
    }
  }
  for (const [studentId, o] of opening) db.attendanceOpening.push({ studentId, yearId: year.id, asOf, ...o });

  /* ---------- registers ---------- */
  const away = (date: string): Map<string, string> => awayOn(db, school.id, date);
  const live = (d: DivisionRecord, date: string, at: number, notMarked: boolean): void => {
    if (notMarked) return;
    const roster = rosterOf(db, d, date);
    if (roster.length === 0) return;
    const t = teachersOf(db, d, date);
    const cls = t.cls ?? t.co[0];
    const person = cls ? db.people.find((p) => p.id === cls.personId) : principalPerson;
    if (!person) return;
    const kind: MarkerKind = t.cls ? 'class' : t.co.length > 0 ? 'co_class' : 'office';
    const entries: AttendanceEntryRecord[] = [];
    for (const r of roster) {
      const st = r.student;
      let status: EntryStatus | null = null;
      if (aarav && st.id === aarav.id) status = aaravDates.get(date) ?? null;
      else if (forced.has(st.id)) {
        const k = window.indexOf(date);
        const spread = [2, 5, 9, 13, 16, 20, 26].slice(0, forced.get(st.id));
        status = k >= 0 && spread.includes(k) ? 'A' : null;
      } else {
        const n = pick(st.id, date);
        status = n < 45 ? 'A' : n < 62 ? 'L' : n < 70 ? 'H' : null;
      }
      if (!status) continue;
      const row: AttendanceEntryRecord = { studentId: st.id, status };
      if (status === 'L') row.arrivedAt = `0${8 + (pick(st.id, date) % 2)}:${String(10 + (pick(date, st.id) % 45)).padStart(2, '0')}`;
      if (status === 'A' && pick(date, st.id) % 4 === 0) row.remark = 'Fever';
      entries.push(row);
    }
    const reg: AttendanceRegisterRecord = {
      id: registerIdOf(d.id, date),
      schoolId: school.id,
      yearId: year.id,
      divisionId: d.id,
      date,
      total: roster.length,
      entries,
      markedBy: { personId: person.id, name: person.name, kind },
      markedAt: at,
      markedLate: false,
      changedAfterCutoff: false,
      corrected: false,
      version: 1,
      history: [],
    };
    reg.history = entries.map<AttendanceHistoryRecord>((e) => ({ id: id('ah'), studentId: e.studentId, from: 'P', to: e.status, byName: person.name, role: MARKER_LABELS[kind], at, kind: 'first' }));
    db.attendanceRegisters.push(reg);
  };

  for (const date of window) {
    for (const d of divisions) live(d, date, atOn(date, 7 * 60 + 30 + (pick(d.id, date) % 120)), false);
  }

  // today: most divisions are marked, three are not, and a late register shows the "Marked late" tag
  const todayOff = noSchoolReason(db, year, today, hol);
  const todayAway = away(today);
  const notMarkedToday = new Set(divisions.filter((_, i) => i === 3 || i === 9 || i === 15).map((d) => d.id));
  if (!todayOff) {
    divisions.forEach((d) => {
      const minutes = 7 * 60 + 40 + (pick(d.id, today) % 100);
      const at = Math.min(atOn(today, minutes), now - 5 * 60_000);
      const t = teachersOf(db, d, today);
      const people = [t.cls, ...t.co].filter((x): x is NonNullable<typeof x> => !!x).map((x) => x.personId);
      const noOne = people.length > 0 && people.every((p) => todayAway.has(p));
      live(d, today, at, notMarkedToday.has(d.id) || noOne);
    });
  }

  // one frozen date for Class 12 (the shortage list went to the board)
  const class12 = db.classes.find((k) => k.schoolId === school.id && k.yearId === year.id && k.key === '12');
  if (class12) {
    db.attendanceFreezes.push({ id: id('afz'), schoolId: school.id, classId: class12.id, until: addDaysIso(first, 2), reason: 'Shortage list for Class 12 was sent to the Board.', byName: principalPerson?.name ?? 'Principal', at: now - 20 * 24 * HOUR });
  }

  // one correction waiting in the Principal's inbox: a teacher asks to mark a child Absent on a locked day
  const ishaRow = db.classTeachers.find((r) => r.staffId === 'BOP-0014' && r.role === 'class' && !r.to);
  const target5 = divisions.find((d) => d.id === ishaRow?.divisionId) ?? divisions.find((d) => teachersOf(db, d, window[0] as string).cls);
  const day = window[window.length - 3];
  if (target5 && day) {
    const t = teachersOf(db, target5, day);
    const maker = t.cls ? db.people.find((p) => p.id === t.cls?.personId) : undefined;
    const reg = registerOf(db, target5.id, day);
    const roster = rosterOf(db, target5, day);
    const row = roster.find((r) => !reg?.entries.some((e) => e.studentId === r.student.id) && !(aarav && r.student.id === aarav.id));
    if (maker && row) {
      const corrId = id('acr');
      const req = raiseRequest(
        db,
        {
          orgId: school.orgId,
          action: 'attendance_correction',
          schoolId: school.id,
          recordKind: 'attendance_correction',
          recordId: corrId,
          amount: 0,
          title: `Attendance correction, ${labelOf(db, target5)}, ${dateLabel(day)}`,
          detail: `The parent called after school: the child was absent that day (${row.student.firstName}).`,
          maker,
          payload: { divisionId: target5.id, date: day },
        },
        now - 3 * HOUR,
        today,
      );
      db.attendanceCorrections.push({
        id: corrId,
        schoolId: school.id,
        divisionId: target5.id,
        date: day,
        kind: 'change',
        lines: [{ studentId: row.student.id, from: 'P', to: 'A', remark: 'Parent called' }],
        reason: 'The parent called after school: the child was absent that day.',
        requestId: req.id,
        raisedBy: maker.id,
        raisedByName: maker.name,
        createdAt: now - 3 * HOUR,
      });
    }
  }

  seedLeaveDemo({ db, school, year, today, now, window, aarav, below, watch, target5 });
  // Primary takes attendance period by period in the demo (Flow 13f); the periods copy the daily registers made above
  seedPeriodDemo(db, school, year, today, now, window);
}
