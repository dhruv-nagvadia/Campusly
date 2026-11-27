import type {
  OpeningAttendanceDto,
  OpeningRowDto,
  PeriodRegisterDto,
  PeriodRole,
  PeriodRowDto,
  PeriodsDto,
  PeriodState,
  PeriodStudentDto,
  StudentSubjectsDto,
  SubjectCellDto,
  SubjectReportDto,
  UnmarkedPeriodDto,
} from '@/api/dto/attendancePeriod';
import { countsOf, dateLabel, HOLIDAY_TEXT, MARKER_LABELS, stateOf, type MarkerKind } from '@/domain/attendance';
import {
  addSubjectTally,
  EMPTY_SUBJECT_TALLY,
  OPENING_COLUMNS,
  openingRowProblems,
  OPENING_ERRORS,
  PERIOD_NO_CLASS_TEXT,
  PERIOD_NOT_YOURS_TEXT,
  PERIOD_OFF_TEXT,
  PERIOD_PAST_TEXT,
  periodRegisterIdOf,
  periodWiseFor,
  subjectPercent,
  subjectPercentText,
  type PeriodDayStatus,
  type SubjectTally,
} from '@/domain/attendancePeriod';
import { daysBetween } from '@/domain/academic';
import { needKeyOf } from '@/domain/substitution';
import { scopeCovers } from '@/domain/school';
import { fromMinutes, type PlacedCell } from '@/domain/timetable';
import { id } from '@/lib/ids';
import type { AcademicYearRecord, AttendanceEntryRecord, AttendancePeriodRegisterRecord, DivisionRecord, MockDb, PersonRecord, SchoolRecord, StudentRecord } from './db';
import { HttpError } from './http';
import { logEvent } from './services';
import {
  approvedLeaveOn,
  canReadDivision,
  classOf,
  currentYear,
  divisionsOfYear,
  freezeCovering,
  inDivisionOn,
  istTime,
  labelOf,
  neighbourDay,
  noSchoolReason,
  registerOf,
  rosterOf,
  rulesRecordOf,
  saveRegister,
  type AttAccess,
  type RosterRow,
} from './attendanceService';
import { staffName } from './leaveService';
import { istMinutes } from './staffAttendanceService';
import { deriveNeeds, liveRowFor, publishedCells, weekMatches, weekOfDate, type SubX } from './substitutionCore';
import { divisionsOf, ttDayOf, type DivInfo } from './timetableService';
import { REASON_TYPE_LABELS } from '@/domain/attendanceLeave';

/**
 * Flow 13f on the mock server: the periods of a day, the register of one period (the first period also writes the daily register),
 * subject-wise attendance and the opening attendance totals. Rules and texts are in src/domain/attendancePeriod.ts.
 * Brief: docs/flows/13-attendance-leave-proxy/0-requirements-student-attendance.md (R14, R18, 3.11, screens 17 to 19).
 */

export interface PX {
  db: MockDb;
  school: SchoolRecord;
  today: string;
  now: number;
  acc: AttAccess;
  person: PersonRecord;
}

const sub = (x: PX): SubX => ({ db: x.db, school: x.school, now: x.now, today: x.today });
const subjectNameOf = (db: MockDb, subjectId: string | null | undefined): string => db.subjects.find((s) => s.id === subjectId)?.name ?? 'Subject';
const personNameOfStaff = (db: MockDb, staffId: string | null | undefined): string | null => {
  const st = staffId ? db.staff.find((s) => s.id === staffId) : undefined;
  return st ? staffName(db, st) : null;
};
const officeOf = (acc: AttAccess): boolean => acc.kind === 'school' && (acc.markAll || !!acc.scope);
const officeCovers = (acc: AttAccess, classKey: DivInfo['cls']['key']): boolean => acc.kind === 'school' && (acc.markAll || (!!acc.scope && scopeCovers(acc.scope, classKey)));

export const periodRegOf = (db: MockDb, divisionId: string, date: string, slot: string): AttendancePeriodRegisterRecord | undefined =>
  db.attendancePeriodRegisters.find((r) => r.id === periodRegisterIdOf(divisionId, date, slot));

/* ---------- the periods of a division on a day ---------- */

export interface Slot {
  info: DivInfo;
  slot: string;
  cell: PlacedCell;
  start: string;
  end: string;
  startMin: number;
  first: boolean;
  /** The teacher the timetable gives the period to. */
  scheduledId: string | null;
  /** The substitute, when a teacher covers the period. */
  coveredById: string | null;
  /** Who marks it: the substitute when there is one, else the scheduled teacher unless they are away. */
  holderId: string | null;
  /** Every teacher of the cells of the slot (an elective block has several). */
  staffIds: string[];
}

/** The period-wise divisions with a published timetable and their periods on a date, earliest first. */
export function slotsOn(x: PX, date: string, only?: ReadonlySet<string>): Slot[] {
  const { db, school } = x;
  const year = currentYear(db, school.id);
  const rules = rulesRecordOf(db, school.id).rules;
  const day = ttDayOf(date);
  if (!year || !day || rules.periodGroups.length === 0 || date < year.start || date > year.end) return [];
  const infos = divisionsOf(db, year.id).filter((i) => !i.pre && periodWiseFor(rules, i.cls.key) && (!only || only.has(i.division.id)));
  if (infos.length === 0) return [];
  const week = weekOfDate(db, school, date);
  const byDivision = new Map(infos.map((i) => [i.division.id, i]));
  const cells = publishedCells(db, school, date).filter((c) => byDivision.has(c.divisionId) && c.day === day && weekMatches(c.week, week));
  const derived = deriveNeeds(sub(x), date);
  const needKeys = new Set(derived.needs.map((n) => n.key));
  const groups = new Map<string, PlacedCell[]>();
  for (const c of cells) {
    const k = `${c.divisionId}|${c.slot}`;
    const g = groups.get(k);
    if (g) g.push(c);
    else groups.set(k, [c]);
  }
  const firstStart = new Map<string, number>();
  for (const c of cells) firstStart.set(c.divisionId, Math.min(firstStart.get(c.divisionId) ?? 1e9, c.start));
  const out: Slot[] = [];
  for (const [, list] of groups) {
    const cell = list.find((c) => c.staffId !== null && c.staffId === x.acc.staffId) ?? list[0];
    const info = cell ? byDivision.get(cell.divisionId) : undefined;
    if (!cell || !info) continue;
    const key = needKeyOf(date, info.division.id, cell.slot);
    const row = liveRowFor(db, school.id, key);
    const coveredById = row && row.cover === 'Teacher' && row.substituteId ? row.substituteId : null;
    const holderId = coveredById ?? (needKeys.has(key) ? null : cell.staffId);
    out.push({
      info,
      slot: cell.slot,
      cell,
      start: fromMinutes(cell.start),
      end: fromMinutes(cell.end),
      startMin: cell.start,
      first: cell.start === firstStart.get(cell.divisionId),
      scheduledId: cell.staffId,
      coveredById,
      holderId,
      staffIds: [...new Set(list.map((c) => c.staffId).filter((s): s is string => !!s))],
    });
  }
  return out.sort((a, b) => a.startMin - b.startMin || a.info.label.localeCompare(b.info.label));
}

/* ---------- who may mark ---------- */

interface Marking {
  can: boolean;
  kind: MarkerKind | null;
  role: PeriodRole | null;
  reason: string | null;
}

function markingOf(x: PX, s: Slot, date: string, year: AcademicYearRecord): Marking {
  const { acc, db } = x;
  const label = s.info.label;
  const staffId = acc.staffId;
  let kind: MarkerKind | null = null;
  let role: PeriodRole | null = null;
  if (acc.kind === 'school' && staffId && s.holderId === staffId) {
    kind = s.coveredById === staffId ? 'covering' : 'subject';
    role = s.coveredById === staffId ? 'cover' : 'mine';
  } else if (officeCovers(acc, s.info.cls.key)) {
    kind = 'office';
    role = 'office';
  } else if (acc.kind === 'school' && staffId && (s.scheduledId === staffId || s.staffIds.includes(staffId))) {
    role = 'mine';
  }
  if (!kind) {
    const reason = acc.kind === 'trust' ? 'Trustees can read attendance but not change it.' : role === 'mine' && s.coveredById ? `${personNameOfStaff(db, s.coveredById) ?? 'A substitute'} covers this period and marks it.` : role === 'mine' && !s.holderId ? 'You are away for this period and nobody covers it yet.' : PERIOD_NOT_YOURS_TEXT(label, s.slot);
    return { can: false, kind: null, role, reason };
  }
  if (year.status !== 'current') return { can: false, kind, role, reason: 'This academic year is closed. Attendance cannot be changed.' };
  const off = noSchoolReason(db, year, date);
  if (off) return { can: false, kind, role, reason: HOLIDAY_TEXT(off) };
  if (date > x.today) return { can: false, kind, role, reason: 'You cannot take attendance for a future date.' };
  const freeze = freezeCovering(db, x.school.id, s.info.cls.id, date);
  if (freeze) return { can: false, kind, role, reason: `Attendance up to ${dateLabel(freeze.until)} is locked by the Principal: ${freeze.reason}` };
  if (date < x.today) return { can: false, kind, role, reason: PERIOD_PAST_TEXT };
  return { can: true, kind, role, reason: null };
}

/** The person may open the register of the period: a marker, a teacher of the slot, or whoever reads the division. */
function canRead(x: PX, s: Slot, mk: Marking): boolean {
  return mk.can || mk.kind !== null || mk.role !== null || canReadDivision(x.acc, s.info.division, s.info.cls.key);
}

/* ---------- my periods (screen f2) ---------- */

function stateOfSlot(x: PX, date: string, s: Slot, reg: AttendancePeriodRegisterRecord | undefined): PeriodState {
  if (reg) return 'marked';
  if (date > x.today) return 'upcoming';
  if (date < x.today) return 'missed';
  return istMinutes(x.now) < s.startMin ? 'upcoming' : 'open';
}

export function periodsDto(x: PX, date: string, divisionId: string | undefined): PeriodsDto {
  const { db, school, acc } = x;
  const year = currentYear(db, school.id);
  const office = officeOf(acc);
  const base: PeriodsDto = { date, dateText: dateLabel(date), yearName: year?.name ?? null, noSchool: null, note: null, office, divisionId: null, divisions: [], periods: [], prev: null, next: null };
  if (!year) return { ...base, note: 'There is no current academic year.' };
  if (date < year.start || date > year.end) throw new HttpError(400, 'DATE_OUTSIDE_YEAR', `Choose a date inside ${year.name}.`, { fields: { date: `Choose a date inside ${year.name}.` } });
  const rules = rulesRecordOf(db, school.id).rules;
  const prev = neighbourDay(db, year, date, -1, x.today);
  const next = neighbourDay(db, year, date, 1, x.today);
  const noSchool = noSchoolReason(db, year, date);
  const divisions = office
    ? divisionsOfYear(db, school.id, year.id)
        .filter((d) => {
          const cls = classOf(db, d);
          return !!cls && periodWiseFor(rules, cls.key) && officeCovers(acc, cls.key);
        })
        .map((d) => ({ id: d.id, label: labelOf(db, d) }))
    : [];
  const pick = divisionId && divisions.some((d) => d.id === divisionId) ? divisionId : null;
  const head = { ...base, noSchool, divisions, divisionId: pick, prev, next };
  if (noSchool) return head;
  if (rules.periodGroups.length === 0) return { ...head, note: 'Attendance is daily in this school. The Principal can switch classes to period-wise attendance in Attendance rules.' };
  const rows: PeriodRowDto[] = [];
  for (const s of slotsOn(x, date, pick ? new Set([pick]) : undefined)) {
    const mk = markingOf(x, s, date, year);
    if (mk.role === null) continue;
    const reg = periodRegOf(db, s.info.division.id, date, s.slot);
    const covered = s.coveredById ? personNameOfStaff(db, s.coveredById) : null;
    rows.push({
      divisionId: s.info.division.id,
      label: s.info.label,
      classLabel: s.info.label,
      slot: s.slot,
      subjectName: subjectNameOf(db, s.cell.subjectId),
      start: s.start,
      end: s.end,
      teacherName: personNameOfStaff(db, s.scheduledId),
      coveredBy: covered,
      role: mk.role,
      first: s.first,
      state: stateOfSlot(x, date, s, reg),
      markedBy: reg?.markedBy.name ?? null,
      markedAt: reg ? istTime(reg.markedAt) : null,
      counts: reg ? { total: reg.total, absent: reg.entries.filter((e) => e.status === 'A').length, late: reg.entries.filter((e) => e.status === 'L').length, leave: reg.entries.filter((e) => e.status === 'LV').length } : null,
      canMark: mk.can,
      reason: mk.can ? null : mk.reason,
    });
  }
  let note: string | null = null;
  if (rows.length === 0) note = office ? (divisions.length === 0 ? 'No class in your area takes attendance period by period.' : 'No period-wise class has a period on this date.') : 'You have no period of a period-wise class on this date.';
  return { ...head, periods: rows, note };
}

/* ---------- the register of one period (screen f3) ---------- */

function slotOrFail(x: PX, divisionId: string, slot: string, date: string): Slot {
  const d = x.db.divisions.find((v) => v.id === divisionId && v.schoolId === x.school.id);
  if (!d) throw new HttpError(404, 'NOT_FOUND', 'This division was not found.');
  const cls = classOf(x.db, d);
  const rules = rulesRecordOf(x.db, x.school.id).rules;
  if (!cls || !periodWiseFor(rules, cls.key)) throw new HttpError(409, 'PERIOD_OFF', PERIOD_OFF_TEXT(labelOf(x.db, d)));
  const s = slotsOn(x, date, new Set([divisionId])).find((v) => v.slot === slot);
  if (!s) throw new HttpError(404, 'NO_PERIOD', PERIOD_NO_CLASS_TEXT(labelOf(x.db, d), slot));
  return s;
}

const entryMap = (reg: AttendancePeriodRegisterRecord | undefined): Map<string, AttendanceEntryRecord> => new Map((reg?.entries ?? []).map((e) => [e.studentId, e]));

export function periodRegisterDto(x: PX, divisionId: string, slot: string, date: string): PeriodRegisterDto {
  const { db } = x;
  const year = currentYear(db, x.school.id);
  if (!year) throw new HttpError(404, 'NOT_FOUND', 'There is no current academic year.');
  if (date < year.start || date > year.end) throw new HttpError(400, 'DATE_OUTSIDE_YEAR', `Choose a date inside ${year.name}.`, { fields: { date: `Choose a date inside ${year.name}.` } });
  const s = slotOrFail(x, divisionId, slot, date);
  const mk = markingOf(x, s, date, year);
  if (!canRead(x, s, mk)) throw new HttpError(403, 'NOT_ALLOWED', 'You cannot open this period register.');
  const reg = periodRegOf(db, divisionId, date, slot);
  const roster = rosterOf(db, s.info.division, date);
  const entries = entryMap(reg);
  const firstReg = s.first ? undefined : periodRegOf(db, divisionId, date, slotsOn(x, date, new Set([divisionId])).find((v) => v.first)?.slot ?? '');
  const firstEntries = entryMap(firstReg);
  const prefill = new Map<string, string>();
  if (!reg && date <= x.today) for (const r of roster) if (approvedLeaveOn(db, r.student.id, date)) prefill.set(r.student.id, r.student.id);
  const students: PeriodStudentDto[] = roster.map((r) => {
    const e = entries.get(r.student.id);
    const leave = e?.status === 'LV' ? (e.leaveId ? db.studentLeaves.find((l) => l.id === e.leaveId) : undefined) : prefill.has(r.student.id) ? approvedLeaveOn(db, r.student.id, date) : undefined;
    const status: PeriodDayStatus = e ? (e.status === 'A' || e.status === 'L' || e.status === 'LV' ? e.status : 'P') : prefill.has(r.student.id) ? 'LV' : 'P';
    return {
      studentId: r.student.id,
      name: [r.student.firstName, r.student.middleName, r.student.lastName].filter(Boolean).join(' '),
      admissionNo: r.student.admissionNo,
      roll: r.roll,
      status,
      arrivedAt: e?.arrivedAt ?? '',
      medical: !!r.student.medicalAlert,
      leaveNo: leave ? leave.no : null,
      leaveReason: leave ? REASON_TYPE_LABELS[leave.reasonType] : null,
      absentInFirst: firstEntries.get(r.student.id)?.status === 'A',
    };
  });
  const live = countsOf(roster.length, students.flatMap((v) => (v.status === 'P' ? [] : [{ status: v.status }])));
  const order = slotsOn(x, date, new Set([divisionId]));
  const at = order.findIndex((v) => v.slot === slot);
  return {
    id: periodRegisterIdOf(divisionId, date, slot),
    divisionId,
    label: s.info.label,
    classLabel: s.info.label,
    slot,
    subjectName: subjectNameOf(db, s.cell.subjectId),
    start: s.start,
    end: s.end,
    teacherName: personNameOfStaff(db, s.scheduledId),
    coveredBy: s.coveredById ? personNameOfStaff(db, s.coveredById) : null,
    first: s.first,
    firstNote: s.first ? 'This is the first period of the day. Saving it also marks the day for the class.' : null,
    date,
    dateText: dateLabel(date),
    yearName: year.name,
    noSchool: noSchoolReason(db, year, date),
    future: date > x.today,
    rollsApplied: roster.some((r) => r.roll !== null),
    students,
    counts: { total: live.total, present: live.present, absent: live.absent, late: live.late, leave: live.leave },
    marked: reg ? { byName: reg.markedBy.name, kind: reg.markedBy.kind, kindLabel: MARKER_LABELS[reg.markedBy.kind], at: istTime(reg.markedAt), version: reg.version } : null,
    prevSlot: at > 0 ? (order[at - 1]?.slot ?? null) : null,
    nextSlot: at >= 0 && at < order.length - 1 ? (order[at + 1]?.slot ?? null) : null,
    can: { mark: mk.can, read: true },
    readOnlyReason: mk.can ? null : mk.reason,
  };
}

export interface SavePeriodInputX {
  date: string;
  entries: { studentId: string; status: 'P' | 'A' | 'L'; arrivedAt?: string | undefined }[];
  clientRequestId: string;
}

/** Saves a period register. The first period of the day also writes the daily register; a later one can turn an Absent of the first period into Late. */
export function savePeriod(x: PX, divisionId: string, slot: string, body: SavePeriodInputX): { register: AttendancePeriodRegisterRecord; changed: boolean } {
  const { db, school, today, now } = x;
  const year = currentYear(db, school.id);
  if (!year) throw new HttpError(409, 'YEAR_NOT_CURRENT', 'There is no current academic year.');
  const date = body.date;
  if (date < year.start || date > year.end) throw new HttpError(409, 'YEAR_NOT_CURRENT', `Choose a date inside ${year.name}.`);
  const s = slotOrFail(x, divisionId, slot, date);
  const mk = markingOf(x, s, date, year);
  if (!mk.kind) throw new HttpError(403, 'NOT_MARKER', mk.reason ?? PERIOD_NOT_YOURS_TEXT(s.info.label, slot));
  if (!mk.can) {
    const code = date > today ? 'FUTURE_DATE' : date < today ? 'PERIOD_LOCKED' : 'NO_SCHOOL_DAY';
    throw new HttpError(date > today ? 400 : 409, code, mk.reason ?? PERIOD_PAST_TEXT);
  }
  const label = s.info.label;
  const roster = rosterOf(db, s.info.division, date);
  const onList = new Set(roster.map((r) => r.student.id));
  const seen = new Set<string>();
  body.entries.forEach((e, n) => {
    if (!onList.has(e.studentId)) throw new HttpError(400, 'STUDENT_NOT_IN_DIVISION', `This student is not in ${label} on ${dateLabel(date)}.`, { fields: { [`entries.${n}.studentId`]: `This student is not in ${label} on ${dateLabel(date)}.` } });
    if (seen.has(e.studentId)) throw new HttpError(400, 'VALIDATION_ERROR', 'A student is listed twice.', { fields: { [`entries.${n}.studentId`]: 'A student is listed twice.' } });
    seen.add(e.studentId);
  });
  const existing = periodRegOf(db, divisionId, date, slot);
  if (existing && existing.clientRequestId === body.clientRequestId) return { register: existing, changed: false };

  const next = new Map<string, AttendanceEntryRecord>();
  const cameToSchool = new Set<string>();
  for (const e of body.entries) {
    if (e.status === 'P') cameToSchool.add(e.studentId);
    else next.set(e.studentId, e.status === 'L' ? { studentId: e.studentId, status: 'L', arrivedAt: e.arrivedAt || s.start } : { studentId: e.studentId, status: 'A' });
  }
  // a child with an approved leave that covers the date is Leave unless the teacher turned them Present
  for (const r of roster) {
    if (next.has(r.student.id) || cameToSchool.has(r.student.id)) continue;
    const l = approvedLeaveOn(db, r.student.id, date);
    if (l) next.set(r.student.id, { studentId: r.student.id, status: 'LV', leaveId: l.id });
  }
  const rows = [...next.values()];
  const before = entryMap(existing);
  const same = rows.length === before.size && rows.every((e) => before.get(e.studentId)?.status === e.status && before.get(e.studentId)?.arrivedAt === e.arrivedAt);
  const actor = { id: x.person.id, name: x.person.name, kind: mk.kind };
  let reg: AttendancePeriodRegisterRecord;
  if (!existing) {
    reg = {
      id: periodRegisterIdOf(divisionId, date, slot),
      schoolId: school.id,
      yearId: year.id,
      divisionId,
      date,
      slot,
      subjectId: s.cell.subjectId,
      staffId: s.scheduledId,
      start: s.start,
      end: s.end,
      first: s.first,
      total: roster.length,
      entries: rows,
      markedBy: { personId: actor.id, name: actor.name, kind: actor.kind },
      markedAt: now,
      version: 1,
      clientRequestId: body.clientRequestId,
    };
    db.attendancePeriodRegisters.push(reg);
  } else {
    reg = existing;
    reg.clientRequestId = body.clientRequestId;
    if (same) return { register: reg, changed: false };
    reg.entries = rows;
    reg.total = Math.max(reg.total, roster.length);
    reg.version += 1;
    reg.markedBy = { personId: actor.id, name: actor.name, kind: actor.kind };
    reg.markedAt = now;
  }
  const absent = rows.filter((e) => e.status === 'A').length;
  logEvent(existing ? 'attendance_period_edited' : 'attendance_period_marked', `${label} ${slot} ${date}: ${roster.length - absent} present, ${absent} absent`, x.person.id);
  if (s.first) writeDaily(x, s, reg, roster, [...cameToSchool], actor);
  else turnLate(x, s, reg, actor);
  return { register: reg, changed: true };
}

/** The first period of a day writes the daily register: Absent and Late go across, a child who is Absent in the first period but in a later one is Late. */
function writeDaily(x: PX, s: Slot, reg: AttendancePeriodRegisterRecord, roster: RosterRow[], cameToSchool: string[], actor: { id: string; name: string; kind: MarkerKind }): void {
  const { db, school } = x;
  const year = currentYear(db, school.id);
  if (!year) return;
  const later = db.attendancePeriodRegisters.filter((r) => r.divisionId === s.info.division.id && r.date === reg.date && !r.first);
  const entries: { studentId: string; status: 'A' | 'L' | 'P'; arrivedAt?: string | undefined }[] = [];
  for (const e of reg.entries) {
    if (e.status === 'LV') continue;
    if (e.status === 'L') {
      entries.push({ studentId: e.studentId, status: 'L', arrivedAt: e.arrivedAt ?? s.start });
      continue;
    }
    const arrival = laterArrival(later, e.studentId, roster);
    entries.push(arrival ? { studentId: e.studentId, status: 'L', arrivedAt: arrival } : { studentId: e.studentId, status: 'A' });
  }
  for (const sid of cameToSchool) entries.push({ studentId: sid, status: 'P' });
  saveRegister({ db, school, year, division: s.info.division, cls: s.info.cls, date: reg.date, today: x.today, now: x.now, entries, clientRequestId: `${reg.clientRequestId ?? id('pr')}:daily`, actor });
}

/** The start of the earliest later period where the child is in the room, or null (the child is Absent in every later register, or none exists). */
function laterArrival(later: AttendancePeriodRegisterRecord[], studentId: string, roster: RosterRow[]): string | null {
  if (!roster.some((r) => r.student.id === studentId)) return null;
  let best: string | null = null;
  for (const r of later) {
    const e = r.entries.find((v) => v.studentId === studentId);
    if (e && (e.status === 'A' || e.status === 'LV')) continue;
    if (!best || r.start < best) best = r.start;
  }
  return best;
}

/** A later period: a child Absent in the first period but present here becomes Late in the daily register, with the period start as the arrival. */
function turnLate(x: PX, s: Slot, reg: AttendancePeriodRegisterRecord, actor: { id: string; name: string; kind: MarkerKind }): void {
  const { db, school } = x;
  const division = s.info.division;
  const first = db.attendancePeriodRegisters.find((r) => r.divisionId === division.id && r.date === reg.date && r.first);
  const daily = registerOf(db, division.id, reg.date);
  const year = currentYear(db, school.id);
  if (!first || !daily || !year) return;
  const flips = new Set<string>();
  for (const e of first.entries) {
    if (e.status !== 'A') continue;
    const here = reg.entries.find((v) => v.studentId === e.studentId);
    const dailyRow = daily.entries.find((v) => v.studentId === e.studentId);
    if ((!here || here.status === 'L') && dailyRow?.status === 'A' && !dailyRow.explained) flips.add(e.studentId);
  }
  if (flips.size === 0) return;
  const entries: { studentId: string; status: 'A' | 'L' | 'H' | 'P'; remark?: string | undefined; arrivedAt?: string | undefined }[] = [];
  for (const e of daily.entries) {
    if (e.status === 'LV') continue;
    entries.push(flips.has(e.studentId) ? { studentId: e.studentId, status: 'L', arrivedAt: s.start } : { studentId: e.studentId, status: e.status, remark: e.remark, arrivedAt: e.arrivedAt });
  }
  try {
    saveRegister({ db, school, year, division, cls: s.info.cls, date: reg.date, today: x.today, now: x.now, entries, clientRequestId: `${reg.clientRequestId ?? id('pr')}:late`, actor });
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
  }
}

/* ---------- subject-wise attendance (screen f4) ---------- */

const tallyKey = (studentId: string, subjectId: string): string => `${studentId}|${subjectId}`;

function addRegister(tallies: Map<string, SubjectTally>, reg: AttendancePeriodRegisterRecord, roster: RosterRow[]): void {
  const byStudent = entryMap(reg);
  for (const r of roster) {
    const e = byStudent.get(r.student.id);
    const t = { ...(tallies.get(tallyKey(r.student.id, reg.subjectId)) ?? EMPTY_SUBJECT_TALLY) };
    t.marked += 1;
    if (e?.status === 'A') t.absent += 1;
    else if (e?.status === 'L') t.late += 1;
    else if (e?.status === 'LV') t.leave += 1;
    tallies.set(tallyKey(r.student.id, reg.subjectId), t);
  }
}

const cellOf = (t: SubjectTally, subjectId: string, rules: { leaveCountsPresent: boolean; minPercent: number; warnPercent: number; minDays: number }): SubjectCellDto => ({
  subjectId,
  marked: t.marked,
  absent: t.absent,
  leave: t.leave,
  late: t.late,
  percent: subjectPercentText(t, rules.leaveCountsPresent),
  state: stateOf(subjectPercent(t, rules.leaveCountsPresent), t.marked, rules),
});

/** Divisions the caller may open the subject report of: office in scope, class teachers, trustees and teachers of the division. */
export function reportDivisions(x: PX): DivisionRecord[] {
  const { db, school, acc } = x;
  const year = currentYear(db, school.id);
  if (!year) return [];
  const rules = rulesRecordOf(db, school.id).rules;
  const teaches = new Set<string>();
  if (acc.staffId) for (const c of publishedCells(db, school, x.today)) if (c.staffId === acc.staffId) teaches.add(c.divisionId);
  return divisionsOfYear(db, school.id, year.id).filter((d) => {
    const cls = classOf(db, d);
    if (!cls || !periodWiseFor(rules, cls.key)) return false;
    return canReadDivision(acc, d, cls.key) || teaches.has(d.id);
  });
}

export function subjectReportDto(x: PX, divisionId: string | undefined, fromRaw: string | undefined, toRaw: string | undefined): SubjectReportDto {
  const { db, school } = x;
  const year = currentYear(db, school.id);
  const rules = rulesRecordOf(db, school.id).rules;
  const divisions = reportDivisions(x);
  const to = toRaw && toRaw <= x.today ? toRaw : x.today;
  const from = fromRaw ?? `${to.slice(0, 7)}-01`;
  const head = { from, to, fromText: dateLabel(from), toText: dateLabel(to), minPercent: rules.minPercent, divisions: divisions.map((d) => ({ id: d.id, label: labelOf(db, d) })) };
  const empty = (note: string): SubjectReportDto => ({ ...head, divisionId: null, label: null, classLabel: null, subjects: [], rows: [], periodDays: 0, unmarked: [], unmarkedTotal: 0, note });
  if (from > to) throw new HttpError(400, 'VALIDATION_ERROR', 'The start date must not be after the end date.', { fields: { from: 'The start date must not be after the end date.' } });
  if (daysBetween(from, to) > 366) throw new HttpError(400, 'VALIDATION_ERROR', 'Choose a range of one year or less.', { fields: { from: 'Choose a range of one year or less.' } });
  if (!year) return empty('There is no current academic year.');
  if (rules.periodGroups.length === 0) return empty('Attendance is daily in this school. Subject-wise attendance appears when classes are switched to period-wise attendance.');
  if (divisions.length === 0) return empty(x.acc.kind === 'trust' || officeOf(x.acc) ? 'No class takes attendance period by period.' : 'You can open the subject-wise attendance of the period-wise classes you teach or lead.');
  const d = divisions.find((v) => v.id === divisionId) ?? divisions[0];
  if (!d) return empty('No class takes attendance period by period.');
  const regs = db.attendancePeriodRegisters.filter((r) => r.divisionId === d.id && r.date >= from && r.date <= to);
  const rosters = new Map<string, RosterRow[]>();
  const rosterOn = (date: string): RosterRow[] => {
    let r = rosters.get(date);
    if (!r) {
      r = rosterOf(db, d, date);
      rosters.set(date, r);
    }
    return r;
  };
  const tallies = new Map<string, SubjectTally>();
  for (const r of regs) addRegister(tallies, r, rosterOn(r.date));
  const subjectIds = [...new Set(regs.map((r) => r.subjectId))].sort((a, b) => subjectNameOf(db, a).localeCompare(subjectNameOf(db, b)));
  const base = rosterOn(to);
  const seenIds = new Set(base.map((r) => r.student.id));
  const extra = regs.flatMap((r) => rosterOn(r.date)).filter((r) => !seenIds.has(r.student.id) && seenIds.add(r.student.id));
  const rows = [...base, ...extra].map((r) => {
    const cells = subjectIds.map((sid) => cellOf(tallies.get(tallyKey(r.student.id, sid)) ?? EMPTY_SUBJECT_TALLY, sid, rules));
    const total = subjectIds.reduce((t, sid) => addSubjectTally(t, tallies.get(tallyKey(r.student.id, sid)) ?? EMPTY_SUBJECT_TALLY), EMPTY_SUBJECT_TALLY);
    return { studentId: r.student.id, name: [r.student.firstName, r.student.lastName].join(' '), roll: r.roll, cells, overall: cellOf(total, 'all', rules) };
  });
  // periods of days that have a register, which nobody marked
  const days = [...new Set(regs.map((r) => r.date))].sort();
  const unmarked: UnmarkedPeriodDto[] = [];
  const nowMin = istMinutes(x.now);
  for (const date of [...days].reverse()) {
    for (const s of slotsOn(x, date, new Set([d.id]))) {
      if (periodRegOf(db, d.id, date, s.slot)) continue;
      if (date === x.today && nowMin < s.startMin) continue;
      unmarked.push({ date, dateText: dateLabel(date), slot: s.slot, subjectName: subjectNameOf(db, s.cell.subjectId), teacherName: personNameOfStaff(db, s.coveredById ?? s.scheduledId), start: s.start });
    }
  }
  const note = regs.length === 0 ? 'No period has been marked for this class in these dates.' : null;
  return {
    ...head,
    divisionId: d.id,
    label: labelOf(db, d),
    classLabel: classOf(db, d) ? labelOf(db, d) : null,
    subjects: subjectIds.map((sid) => ({ id: sid, name: subjectNameOf(db, sid) })),
    rows,
    periodDays: days.length,
    unmarked: unmarked.slice(0, 100),
    unmarkedTotal: unmarked.length,
    note,
  };
}

export function studentSubjectsDto(x: PX, st: StudentRecord): StudentSubjectsDto {
  const { db, school } = x;
  const year = currentYear(db, school.id);
  const rules = rulesRecordOf(db, school.id).rules;
  const en = year ? db.enrolments.find((e) => e.studentId === st.id && e.yearId === year.id) : undefined;
  const division = en?.divisionId ? db.divisions.find((d) => d.id === en.divisionId) : undefined;
  const cls = division ? classOf(db, division) : undefined;
  const periodWise = !!cls && periodWiseFor(rules, cls.key);
  const none = (note: string | null): StudentSubjectsDto => ({ studentId: st.id, periodWise, subjects: [], overall: null, note });
  if (!year || !en || !periodWise) return none(null);
  const tallies = new Map<string, SubjectTally>();
  for (const reg of db.attendancePeriodRegisters) {
    if (reg.yearId !== year.id || !inDivisionOn(st, en, reg.divisionId, reg.date)) continue;
    const e = reg.entries.find((v) => v.studentId === st.id);
    const t = { ...(tallies.get(reg.subjectId) ?? EMPTY_SUBJECT_TALLY) };
    t.marked += 1;
    if (e?.status === 'A') t.absent += 1;
    else if (e?.status === 'L') t.late += 1;
    else if (e?.status === 'LV') t.leave += 1;
    tallies.set(reg.subjectId, t);
  }
  if (tallies.size === 0) return none('No period has been marked for this student yet.');
  const subjects = [...tallies.entries()]
    .map(([sid, t]) => ({ sid, t }))
    .sort((a, b) => subjectNameOf(db, a.sid).localeCompare(subjectNameOf(db, b.sid)))
    .map(({ sid, t }) => ({ ...cellOf(t, sid, rules), name: subjectNameOf(db, sid) }));
  const total = [...tallies.values()].reduce(addSubjectTally, EMPTY_SUBJECT_TALLY);
  return { studentId: st.id, periodWise, subjects, overall: cellOf(total, 'all', rules), note: null };
}

/* ---------- opening attendance totals (screen f5) ---------- */

const norm = (v: string): string => v.toLowerCase().replace(/[^a-z0-9]/g, '');
export const OPENING_ROWS_MAX = 5000;
export const OPENING_FILE_ERROR = 'Upload a .csv or .xlsx file.';

export function openingDto(x: PX): OpeningAttendanceDto {
  const { db, school, acc } = x;
  const year = currentYear(db, school.id);
  const can = acc.kind === 'school' && acc.markAll && !!year;
  const rows = year ? db.attendanceOpening.filter((o) => o.yearId === year.id && db.students.some((s) => s.id === o.studentId && s.schoolId === school.id)) : [];
  const first = year ? db.attendanceRegisters.filter((r) => r.yearId === year.id && r.schoolId === school.id).reduce<string | null>((m, r) => (m === null || r.date < m ? r.date : m), null) : null;
  const lastAsOf = rows.reduce<string | null>((m, o) => (m === null || o.asOf > m ? o.asOf : m), null);
  return {
    schoolId: school.id,
    yearName: year?.name ?? null,
    yearStart: year?.start ?? null,
    firstRegister: first,
    firstRegisterText: first ? dateLabel(first) : null,
    students: new Set(rows.map((o) => o.studentId)).size,
    lastAsOf,
    lastAsOfText: lastAsOf ? dateLabel(lastAsOf) : null,
    batches: db.attendanceOpeningBatches
      .filter((b) => b.schoolId === school.id)
      .sort((a, b) => b.importedAt - a.importedAt)
      .slice(0, 10)
      .map((b) => ({ id: b.id, fileName: b.fileName, importedAt: b.importedAt, importedAtText: `${dateLabel(new Date(b.importedAt + 5.5 * 3600_000).toISOString().slice(0, 10))} ${istTime(b.importedAt)}`, importedBy: b.importedBy, rows: b.rows, replaced: b.replaced })),
    can: { import: can },
    reason: !year ? 'Create the current academic year first.' : can ? null : acc.kind === 'trust' ? 'Trustees can read attendance but not import it.' : 'Only the Principal and the Administrative Officer import opening attendance.',
  };
}

export interface OpeningKeep {
  studentId: string;
  admissionNo: string;
  asOf: string;
  marked: number;
  absent: number;
  leave: number;
  half: number;
  late: number;
  replaces: boolean;
}

export interface OpeningAnalysis {
  rows: OpeningRowDto[];
  keep: OpeningKeep[];
}

/** Reads the uploaded rows, checks each one and says what an import would do. Throws only for a file that cannot be read at all. */
export function analyseOpening(x: PX, body: { fileName: string; headers: string[]; rows: (string | null)[][] }): OpeningAnalysis {
  const { db, school, today } = x;
  const year = currentYear(db, school.id);
  if (!year) throw new HttpError(409, 'NO_CURRENT_YEAR', 'Create the current academic year first.');
  if (!/\.(xlsx|csv)$/i.test(body.fileName)) throw new HttpError(400, 'FILE_TYPE', OPENING_FILE_ERROR, { fields: { fileName: OPENING_FILE_ERROR } });
  const find = (...words: string[]): number => body.headers.findIndex((h) => words.some((w) => h.toLowerCase().includes(w)));
  const col = { adm: find('admission'), asOf: find('as of', 'asof', 'date'), marked: find('marked'), absent: find('absent'), leave: find('leave'), half: find('half'), late: find('late') };
  const missing = [col.adm < 0 && 'Admission No', col.asOf < 0 && 'As of', col.marked < 0 && 'Marked days'].filter(Boolean);
  if (missing.length > 0) throw new HttpError(400, 'MISSING_COLUMNS', `The file needs these columns: ${missing.join(', ')}. The template has all of ${OPENING_COLUMNS.join(', ')}.`);
  const used = body.rows.filter((r) => r.some((cell) => (cell ?? '').trim() !== ''));
  if (used.length === 0) throw new HttpError(400, 'NO_ROWS', 'The file has no rows.');
  if (used.length > OPENING_ROWS_MAX) throw new HttpError(400, 'TOO_MANY_ROWS', `The file has more than ${OPENING_ROWS_MAX.toLocaleString('en-IN')} rows.`);
  const students = new Map(db.students.filter((s) => s.schoolId === school.id).map((s) => [norm(s.admissionNo), s]));
  const regDates = new Map<string, string[]>();
  for (const r of db.attendanceRegisters) {
    if (r.yearId !== year.id) continue;
    const list = regDates.get(r.divisionId);
    if (list) list.push(r.date);
    else regDates.set(r.divisionId, [r.date]);
  }
  const existing = new Set(db.attendanceOpening.filter((o) => o.yearId === year.id).map((o) => o.studentId));
  const seen = new Set<string>();
  const out: OpeningRowDto[] = [];
  const keep: OpeningKeep[] = [];
  used.forEach((r, n) => {
    const cell = (i: number): string => (i >= 0 ? (r[i] ?? '').trim() : '');
    const text = { admissionNo: cell(col.adm), asOf: cell(col.asOf).slice(0, 10), marked: cell(col.marked), absent: cell(col.absent) || '0', leave: cell(col.leave) || '0', half: cell(col.half) || '0', late: cell(col.late) || '0' };
    const num = (v: string): number => (/^\d+$/.test(v) ? Number(v) : Number.NaN);
    const values = { admissionNo: text.admissionNo, asOf: text.asOf, marked: num(text.marked), absent: num(text.absent), leave: num(text.leave), half: num(text.half), late: num(text.late) };
    const st = students.get(norm(text.admissionNo));
    const en = st ? db.enrolments.find((e) => e.studentId === st.id && e.yearId === year.id) : undefined;
    const problems = openingRowProblems(values, year, today);
    let error: string | null = Object.values(problems)[0] ?? null;
    if (!error && !st) error = OPENING_ERRORS.unknownStudent;
    if (!error && st && !en) error = OPENING_ERRORS.notInYear;
    if (!error && st && seen.has(st.id)) error = OPENING_ERRORS.twice;
    if (!error && st && en && en.divisions.some((sp) => !!sp.divisionId && (regDates.get(sp.divisionId) ?? []).some((dt) => dt <= values.asOf && inDivisionOn(st, en, sp.divisionId ?? '', dt)))) error = OPENING_ERRORS.registers;
    if (st) seen.add(st.id);
    const replaces = !!st && existing.has(st.id);
    out.push({ row: n + 2, admissionNo: text.admissionNo, studentName: st ? [st.firstName, st.lastName].join(' ') : null, asOf: text.asOf, marked: text.marked, absent: text.absent, leave: text.leave, half: text.half, late: text.late, error, replaces });
    if (!error && st) keep.push({ studentId: st.id, admissionNo: st.admissionNo, asOf: values.asOf, marked: values.marked, absent: values.absent, leave: values.leave, half: values.half, late: values.late, replaces });
  });
  return { rows: out, keep };
}

export function importOpening(x: PX, fileName: string, keep: OpeningKeep[]): { batchId: string; replaced: number } {
  const { db, school } = x;
  const year = currentYear(db, school.id);
  if (!year) throw new HttpError(409, 'NO_CURRENT_YEAR', 'Create the current academic year first.');
  let replaced = 0;
  for (const k of keep) {
    const before = db.attendanceOpening.length;
    db.attendanceOpening = db.attendanceOpening.filter((o) => !(o.studentId === k.studentId && o.yearId === year.id));
    if (db.attendanceOpening.length < before) replaced++;
    db.attendanceOpening.push({ studentId: k.studentId, yearId: year.id, asOf: k.asOf, marked: k.marked, absent: k.absent, leave: k.leave, half: k.half, late: k.late });
  }
  const batchId = id('aob');
  db.attendanceOpeningBatches.push({ id: batchId, schoolId: school.id, yearId: year.id, fileName, rows: keep.length, replaced, importedBy: x.person.name, importedAt: x.now });
  logEvent('attendance_opening_imported', `${fileName}: ${keep.length} students at ${school.name} by ${x.person.name}`, x.person.id);
  return { batchId, replaced };
}
