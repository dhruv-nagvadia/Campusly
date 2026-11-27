import type { FollowupDto, FollowupGuardianDto, FollowupsDto } from '@/api/dto/attendanceLeave';
import { dateLabel } from '@/domain/attendance';
import { addDaysIso } from '@/domain/academic';
import {
  absentRun,
  FOLLOWUP_CLOSE_LABELS,
  FOLLOWUP_LABELS,
  followLevelOf,
  LEVEL_LABELS,
  MESSAGES,
  OUTCOME_LABELS,
  type CallOutcome,
  type FollowupCloseReason,
  type FollowupStatus,
} from '@/domain/attendanceLeave';
import { id } from '@/lib/ids';
import { classOf, classTeacherName, dayOfMs, istTime, labelOf, onRegisterChanged, rulesOf, schoolDates, statusByDate, type AttAccess } from './attendanceService';
import { classTeacherPerson, guardiansOf, principalPersonOf, tellStaff } from './attendanceNotify';
import type { AcademicYearRecord, AttendanceFollowupRecord, DivisionRecord, MockDb, PersonRecord, SchoolRecord, StudentLeaveRecord, StudentRecord } from './db';
import { HttpError } from './http';
import { logEvent } from './services';
import { maskMobile, studentName } from './studentService';
import { scopeCovers } from '@/domain/school';

/**
 * Flow 13c follow-up of a long absence (R36, R37): opens when a save leaves a child Absent for the set number of working days in a
 * row, grows to level 2 and 3, escalates when no call is logged, and closes when the child returns or a leave starts. The system
 * never marks a child Left. Brief: section 3.8; screen doc c4.
 */

const openOf = (db: MockDb, studentId: string, yearId: string): AttendanceFollowupRecord | undefined =>
  db.attendanceFollowups.find((f) => f.studentId === studentId && f.yearId === yearId && f.status !== 'closed');

function close(f: AttendanceFollowupRecord, reason: FollowupCloseReason, now: number): void {
  f.status = 'closed';
  f.closedReason = reason;
  f.closedAt = now;
}

function raiseLevel(db: MockDb, school: SchoolRecord, f: AttendanceFollowupRecord, st: StudentRecord, division: DivisionRecord | undefined, level: 1 | 2 | 3, days: number, now: number): void {
  f.level = level;
  if (level > f.toldLevel) {
    f.toldLevel = level;
    f.escalatedAt = f.escalatedAt ?? now;
    const label = division ? labelOf(db, division) : '';
    tellStaff(principalPersonOf(db, school.id), level === 3 ? MESSAGES.followReview(st.firstName, days) : MESSAGES.followEscalated(st.firstName, label, days));
    logEvent('attendance_followup_escalated', `${studentName(st)} ${days} days, ${LEVEL_LABELS[level]}`);
  }
}

/** Opens, grows or closes the follow-up of each child from the registers as they stand now. */
export function evaluateFollowups(db: MockDb, school: SchoolRecord, year: AcademicYearRecord, studentIds: Iterable<string>, now: number, today: string): void {
  const rules = rulesOf(db, school.id);
  for (const sid of new Set(studentIds)) {
    const st = db.students.find((s) => s.id === sid);
    if (!st) continue;
    const en = db.enrolments.find((e) => e.studentId === sid && e.yearId === year.id);
    const division = en?.divisionId ? db.divisions.find((d) => d.id === en.divisionId) : undefined;
    const days = [...statusByDate(db, st, year).entries()].sort(([a], [b]) => b.localeCompare(a)).map(([date, status]) => ({ date, status }));
    const run = absentRun(days, rules.followCountsLeave);
    const open = openOf(db, sid, year.id);
    if (open && !rules.followCountsLeave && days[0]?.status === 'LV') {
      close(open, 'leave_started', now);
      continue;
    }
    if (run.length >= rules.followDays && run.since) {
      const level = followLevelOf(run.length, rules);
      if (open) {
        open.days = run.length;
        open.since = run.since;
        if (level > open.level) raiseLevel(db, school, open, st, division, level, run.length, now);
      } else if (division && !db.attendanceFollowups.some((f) => f.studentId === sid && f.yearId === year.id && f.since === run.since && f.status === 'closed' && f.closedReason !== 'returned')) {
        const f: AttendanceFollowupRecord = {
          id: id('afu'),
          schoolId: school.id,
          yearId: year.id,
          studentId: sid,
          divisionId: division.id,
          since: run.since,
          days: run.length,
          level,
          status: 'to_call',
          closedReason: null,
          notes: [],
          ownerName: classTeacherName(db, division, today),
          createdAt: now,
          escalatedAt: level >= 2 ? now : null,
          toldLevel: level,
          closedAt: null,
        };
        db.attendanceFollowups.push(f);
        tellStaff(classTeacherPerson(db, division, today), MESSAGES.followCreated(st.firstName, labelOf(db, division), run.length));
        if (level >= 2) tellStaff(principalPersonOf(db, school.id), level === 3 ? MESSAGES.followReview(st.firstName, run.length) : MESSAGES.followEscalated(st.firstName, labelOf(db, division), run.length));
        logEvent('attendance_followup_opened', `${studentName(st)} absent ${run.length} days since ${run.since}`);
      }
    } else if (open) close(open, 'returned', now);
  }
}

/** A leave was approved: an open follow-up closes when the leave covers today, else the run is read again. */
export function closeFollowupsForLeave(db: MockDb, school: SchoolRecord, year: AcademicYearRecord, st: StudentRecord, leave: StudentLeaveRecord, now: number, today: string): void {
  const open = openOf(db, st.id, year.id);
  if (open && leave.from <= today && today <= leave.to) {
    close(open, 'leave_started', now);
    return;
  }
  evaluateFollowups(db, school, year, [st.id], now, today);
}

/** No call within the set working days: the Principal is told (R37). Run by the first read after the time. */
export function sweepFollowups(db: MockDb, school: SchoolRecord, now: number, today: string): void {
  const rules = rulesOf(db, school.id);
  for (const f of db.attendanceFollowups) {
    if (f.schoolId !== school.id || f.status !== 'to_call' || f.escalatedAt) continue;
    const year = db.academicYears.find((y) => y.id === f.yearId);
    if (!year) continue;
    const created = dayOfMs(f.createdAt);
    if (schoolDates(db, year, addDaysIso(created, 1), today).length < rules.followCallDays) continue;
    f.escalatedAt = now;
    const st = db.students.find((s) => s.id === f.studentId);
    const d = db.divisions.find((v) => v.id === f.divisionId);
    if (st) tellStaff(principalPersonOf(db, school.id), MESSAGES.followEscalated(st.firstName, d ? labelOf(db, d) : '', f.days));
    logEvent('attendance_followup_escalated', `${st ? studentName(st) : f.studentId}: no call logged`);
  }
}

onRegisterChanged((e) => {
  const ids = new Set(e.changes.map((c) => c.studentId));
  // a child who came back has no row in a new register: the open follow-ups of the division are read again
  if (e.created) for (const f of e.db.attendanceFollowups) if (f.status !== 'closed' && f.divisionId === e.division.id) ids.add(f.studentId);
  evaluateFollowups(e.db, e.school, e.year, ids, e.now, e.today);
});

/* ---------- reads and actions ---------- */

export interface FollowX {
  db: MockDb;
  school: SchoolRecord;
  person: PersonRecord;
  acc: AttAccess;
  today: string;
  now: number;
}

const seesAll = (a: AttAccess): boolean => a.kind === 'school' && (a.markAll || a.countsOnly);

export function canSeeFollowup(x: FollowX, f: AttendanceFollowupRecord): boolean {
  const { acc, db } = x;
  if (acc.kind !== 'school') return false;
  if (seesAll(acc) || acc.own.has(f.divisionId)) return true;
  const d = db.divisions.find((v) => v.id === f.divisionId);
  const cls = d ? classOf(db, d) : undefined;
  return !!acc.scope && !!cls && scopeCovers(acc.scope, cls.key);
}

export const canOpenFollowups = (a: AttAccess): boolean => a.kind === 'school' && (a.markAll || a.countsOnly || a.own.size > 0 || !!a.scope);
const canCloseFollowup = (a: AttAccess, f: AttendanceFollowupRecord): boolean => a.kind === 'school' && (a.markAll || a.own.has(f.divisionId));

export function followupsToCallFor(x: FollowX): number {
  if (!canOpenFollowups(x.acc)) return 0;
  return x.db.attendanceFollowups.filter((f) => f.schoolId === x.school.id && f.status === 'to_call' && canSeeFollowup(x, f)).length;
}

function guardianDto(x: FollowX, g: { name: string; relation: string; mobile: string } | undefined): FollowupGuardianDto | null {
  if (!g) return null;
  const full = x.acc.role === 'principal' || x.acc.role === 'administrative_officer';
  return { name: g.name, relation: g.relation, mobile: full ? g.mobile : maskMobile(g.mobile) };
}

export function followupDto(x: FollowX, f: AttendanceFollowupRecord): FollowupDto {
  const { db } = x;
  const st = db.students.find((s) => s.id === f.studentId);
  const d = db.divisions.find((v) => v.id === f.divisionId);
  const gs = st ? guardiansOf(db, st) : [];
  const primary = gs.find((g) => g.primary) ?? gs[0];
  const second = gs.find((g) => g.id !== primary?.id && g.emergency) ?? gs.find((g) => g.id !== primary?.id);
  const closed = f.status === 'closed';
  const last = f.notes[f.notes.length - 1];
  return {
    id: f.id,
    studentId: f.studentId,
    studentName: st ? studentName(st) : f.studentId,
    divisionId: f.divisionId,
    divisionLabel: d ? labelOf(db, d) : '',
    since: f.since,
    sinceText: dateLabel(f.since),
    days: f.days,
    level: f.level,
    levelLabel: LEVEL_LABELS[f.level],
    status: f.status,
    statusLabel: FOLLOWUP_LABELS[f.status],
    closedReason: f.closedReason,
    closedLabel: f.closedReason ? FOLLOWUP_CLOSE_LABELS[f.closedReason] : null,
    primary: guardianDto(x, primary),
    second: guardianDto(x, second),
    ownerName: f.ownerName,
    lastNote: last ? last.text : null,
    notes: f.notes.map((n) => ({ id: n.id, text: n.text, outcome: n.outcome, outcomeLabel: OUTCOME_LABELS[n.outcome], byName: n.byName, atText: `${dateLabel(dayOfMs(n.at))} ${istTime(n.at)}` })),
    escalated: !!f.escalatedAt,
    reviewHref: f.level === 3 && !closed && x.acc.role === 'principal' ? `/schools/${x.school.id}/students/${f.studentId}` : null,
    createdText: `${dateLabel(dayOfMs(f.createdAt))} ${istTime(f.createdAt)}`,
    can: { log: !closed, close: !closed && canCloseFollowup(x.acc, f) },
  };
}

export function followupsDto(x: FollowX, status: FollowupStatus | undefined, divisionId: string | undefined): FollowupsDto {
  const { db, school } = x;
  sweepFollowups(db, school, x.now, x.today);
  const visible = db.attendanceFollowups.filter((f) => f.schoolId === school.id && canSeeFollowup(x, f));
  const counts = { to_call: 0, contacted: 0, closed: 0 };
  for (const f of visible) counts[f.status] += 1;
  const tab = status ?? 'to_call';
  const items = visible
    .filter((f) => f.status === tab && (!divisionId || f.divisionId === divisionId))
    .sort((a, b) => (tab === 'closed' ? (b.closedAt ?? 0) - (a.closedAt ?? 0) : b.level - a.level || b.days - a.days))
    .map((f) => followupDto(x, f));
  const divs = [...new Set(visible.map((f) => f.divisionId))]
    .map((did) => db.divisions.find((d) => d.id === did))
    .filter((d): d is DivisionRecord => !!d)
    .map((d) => ({ id: d.id, label: labelOf(db, d) }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  return { items, counts, divisions: divs };
}

export function logCall(x: FollowX, f: AttendanceFollowupRecord, text: string, outcome: CallOutcome): AttendanceFollowupRecord {
  if (f.status === 'closed') throw new HttpError(409, 'FOLLOWUP_CLOSED', 'This follow-up is closed.');
  f.notes.push({ id: id('afn'), text: text.trim(), outcome, byName: x.person.name, at: x.now });
  if (f.status === 'to_call' && outcome !== 'not_reachable') f.status = 'contacted';
  logEvent('attendance_followup_call', `${f.studentId}: ${OUTCOME_LABELS[outcome]}`, x.person.id);
  return f;
}

export function closeByHand(x: FollowX, f: AttendanceFollowupRecord, reason: FollowupCloseReason): AttendanceFollowupRecord {
  if (f.status === 'closed') throw new HttpError(409, 'FOLLOWUP_CLOSED', 'This follow-up is already closed.');
  if (!canCloseFollowup(x.acc, f)) throw new HttpError(403, 'NOT_ALLOWED', 'Your role cannot close this follow-up.');
  close(f, reason, x.now);
  logEvent('attendance_followup_closed', `${f.studentId}: ${FOLLOWUP_CLOSE_LABELS[reason]}`, x.person.id);
  return f;
}
