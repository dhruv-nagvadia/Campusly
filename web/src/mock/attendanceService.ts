import {
  ATTENDANCE_GROUP_HINTS,
  ATTENDANCE_GROUP_LABELS,
  ATTENDANCE_GROUPS,
  attendanceGroupOf,
  countsOf,
  dateLabel,
  EMPTY_TALLY,
  HISTORY_LABELS,
  HOLIDAY_TEXT,
  MARKER_LABELS,
  NO_MARK_TEXT,
  registerIdOf,
  STATUS_LABELS,
  windowOf,
  windowText,
  withDefaultRules,
  type AttendanceRules,
  type DayStatus,
  type EntryStatus,
  type MarkerKind,
  type RegisterWindow,
  type Tally,
} from '@/domain/attendance';
import { PERIOD_WISE_TEXT, periodWiseFor } from '@/domain/attendancePeriod';
import { addDaysIso, daysBetween, dayKindOf, eachDate } from '@/domain/academic';
import { classIndex, scopeCovers, type ClassKey, type LeaderScope } from '@/domain/school';
import type {
  CountsDto,
  DivisionState,
  HistoryItemDto,
  RegisterDto,
  RegisterStudentDto,
} from '@/api/dto/attendance';
import { REASON_TYPE_LABELS } from '@/domain/attendanceLeave';
import { id } from '@/lib/ids';
import type {
  AcademicYearRecord,
  AssignmentRecord,
  AttendanceCorrectionRecord,
  AttendanceEntryRecord,
  AttendanceFreezeRecord,
  AttendanceHistoryRecord,
  AttendanceRegisterRecord,
  AttendanceRulesRecord,
  ClassRecord,
  DivisionRecord,
  EnrolmentRecord,
  MockDb,
  PersonRecord,
  SchoolRecord,
  StaffRecord,
  StudentLeaveRecord,
  StudentRecord,
} from './db';
import { HttpError } from './http';
import { logEvent } from './services';
import { registerAction } from './approvalService';
import { awayOn, staffOfPerson } from './leaveService';
import { classText, divisionLabelOf } from './studentRules';

/**
 * Flow 13b student attendance on the mock server: who may mark, the roll list of a division on a date, the register and its edit
 * windows, history, corrections through the approvals engine, and each child's tally for the percentage.
 * Rules are in src/domain/attendance.ts. Brief: docs/flows/13-attendance-leave-proxy/0-requirements-student-attendance.md.
 */

const IST_MS = 5.5 * 60 * 60 * 1000;
export const istTime = (now: number): string => new Date(now + IST_MS).toISOString().slice(11, 16);
/** The IST date of a moment. */
export const dayOfMs = (now: number): string => new Date(now + IST_MS).toISOString().slice(0, 10);

/* ---------- access (R5) ---------- */

export interface AttCaller {
  db: MockDb;
  person: PersonRecord;
  kind: 'trust' | 'school';
  assignment: AssignmentRecord;
  today: string;
}

export interface AttAccess {
  kind: 'trust' | 'school';
  role: string;
  staffId: string | null;
  /** Principal and Administrative Officer mark any division. */
  markAll: boolean;
  /** Reads every division without marking (trustees). */
  readAll: boolean;
  /** A leader's scope (Vice Principal: the whole school): reads and marks the classes in it. */
  scope: LeaderScope | null;
  /** Divisions the person is class teacher or co-class teacher of today. */
  own: Map<string, 'class' | 'co'>;
  /** Receptionist and Admission Counsellor: counts only. */
  countsOnly: boolean;
  /** Fee roles and the front desk: the student tab shows counts only. */
  studentCountsOnly: boolean;
}

export function attendanceAccess(c: AttCaller, s: SchoolRecord): AttAccess {
  const base: AttAccess = { kind: c.kind, role: '', staffId: null, markAll: false, readAll: false, scope: null, own: new Map(), countsOnly: false, studentCountsOnly: false };
  if (c.kind === 'trust') return { ...base, readAll: true };
  const role = c.assignment.roleKey;
  const out: AttAccess = { ...base, role };
  switch (role) {
    case 'principal':
    case 'administrative_officer':
      return { ...out, markAll: true };
    case 'vice_principal':
    case 'coordinator':
    case 'section_head': {
      const lead = c.db.leaders.find((l) => l.schoolId === s.id && l.personId === c.person.id && l.role === role && l.since <= c.today && (!l.until || l.until > c.today));
      return { ...out, scope: lead ? lead.scope : role === 'vice_principal' ? { kind: 'whole' } : null };
    }
    case 'teacher': {
      const staff = staffOfPerson(c.db, s.id, c.person.id);
      const year = currentYear(c.db, s.id);
      const own = new Map<string, 'class' | 'co'>();
      if (staff && year) {
        for (const r of c.db.classTeachers) {
          if (r.yearId === year.id && r.staffId === staff.id && r.from <= c.today && (!r.to || r.to > c.today)) own.set(r.divisionId, r.role === 'class' ? 'class' : own.get(r.divisionId) === 'class' ? 'class' : 'co');
        }
      }
      // Flow 13e (R58): a teacher who covers a period of a division today may take that division's register.
      if (staff) {
        for (const r of c.db.substitutions) {
          if (r.schoolId === s.id && r.date === c.today && r.substituteId === staff.id && r.cover === 'Teacher' && r.status !== 'Removed' && !own.has(r.divisionId)) own.set(r.divisionId, 'co');
        }
      }
      return { ...out, staffId: staff?.id ?? null, own };
    }
    case 'receptionist':
    case 'counsellor':
      return { ...out, countsOnly: true, studentCountsOnly: true };
    case 'accountant':
    case 'cashier':
      return { ...out, studentCountsOnly: true };
    default:
      return out;
  }
}

/** The person may take or change the register of this division (one function, like the other flows). */
export function canMarkDivision(a: AttAccess, d: DivisionRecord, key: ClassKey): boolean {
  if (a.kind === 'trust') return false;
  return a.markAll || a.own.has(d.id) || (!!a.scope && scopeCovers(a.scope, key));
}

/** The person may open the register of this division (read). */
export function canReadDivision(a: AttAccess, d: DivisionRecord, key: ClassKey): boolean {
  return a.readAll || canMarkDivision(a, d, key);
}

/** The person sees the daily dashboard at all. */
export const canReadDaily = (a: AttAccess): boolean => a.readAll || a.markAll || a.countsOnly || !!a.scope;

export function markerKindOf(a: AttAccess, divisionId: string): MarkerKind {
  const own = a.own.get(divisionId);
  return own === 'class' ? 'class' : own === 'co' ? 'co_class' : 'office';
}

/* ---------- lookups ---------- */

export const currentYear = (db: MockDb, schoolId: string): AcademicYearRecord | undefined => db.academicYears.find((y) => y.schoolId === schoolId && y.status === 'current');
export const classOf = (db: MockDb, d: DivisionRecord): ClassRecord | undefined => db.classes.find((c) => c.id === d.classId);
export const labelOf = (db: MockDb, d: DivisionRecord): string => divisionLabelOf(db, d.id) ?? d.name;

export function divisionsOfYear(db: MockDb, schoolId: string, yearId: string): DivisionRecord[] {
  return db.divisions
    .filter((d) => d.schoolId === schoolId && d.yearId === yearId)
    .sort((a, b) => classIndex(classOf(db, a)?.key ?? '1') - classIndex(classOf(db, b)?.key ?? '1') || a.name.localeCompare(b.name));
}

const personName = (db: MockDb, personId: string | undefined): string | null => (personId ? (db.people.find((p) => p.id === personId)?.name ?? null) : null);
const staffNameOf = (db: MockDb, staffId: string | undefined): string | null => {
  const st = staffId ? db.staff.find((x) => x.id === staffId) : undefined;
  return st ? personName(db, st.personId) : null;
};

/** Class teacher and co-class teachers of a division on a date. */
export function teachersOf(db: MockDb, d: DivisionRecord, date: string): { cls: StaffRecord | undefined; co: StaffRecord[] } {
  const live = (r: { yearId: string; divisionId: string; from: string; to?: string }): boolean => r.yearId === d.yearId && r.divisionId === d.id && r.from <= date && (!r.to || r.to > date);
  const rows = db.classTeachers.filter(live);
  const find = (sid: string): StaffRecord | undefined => db.staff.find((x) => x.id === sid);
  const cls = rows.find((r) => r.role === 'class');
  return { cls: cls ? find(cls.staffId) : undefined, co: rows.filter((r) => r.role === 'co').map((r) => find(r.staffId)).filter((x): x is StaffRecord => !!x) };
}

export const classTeacherName = (db: MockDb, d: DivisionRecord, date: string): string | null => {
  const t = teachersOf(db, d, date);
  return t.cls ? staffNameOf(db, t.cls.id) : null;
};

/* ---------- rules and freeze ---------- */

export function rulesRecordOf(db: MockDb, schoolId: string): AttendanceRulesRecord {
  let r = db.attendanceRules.find((x) => x.schoolId === schoolId);
  if (!r) {
    r = { schoolId, rules: withDefaultRules(undefined), overrides: [], saved: false, updatedBy: null, updatedAt: null };
    db.attendanceRules.push(r);
  }
  return r;
}

/* ---------- leave and register hooks (13c) ---------- */

/** The approved "advance" leave of a child that covers a date, or undefined. Leave rows are pre-filled from it (R7). */
export function approvedLeaveOn(db: MockDb, studentId: string, date: string): StudentLeaveRecord | undefined {
  return db.studentLeaves.find((l) => l.studentId === studentId && l.status === 'Approved' && l.kind === 'advance' && l.from <= date && date <= l.to);
}

export interface RegisterChange {
  studentId: string;
  from: DayStatus;
  to: DayStatus;
}

export interface RegisterEvent {
  db: MockDb;
  school: SchoolRecord;
  year: AcademicYearRecord;
  division: DivisionRecord;
  register: AttendanceRegisterRecord;
  date: string;
  changes: RegisterChange[];
  created: boolean;
  now: number;
  today: string;
  actor: { id: string; name: string };
}

const registerHooks: ((e: RegisterEvent) => void)[] = [];

/** The alert, follow-up and low-attendance services listen here, so this file does not import them (no circular import). */
export const onRegisterChanged = (h: (e: RegisterEvent) => void): void => {
  registerHooks.push(h);
};

export const fireRegisterChanged = (e: RegisterEvent): void => {
  if (e.changes.length === 0) return;
  for (const h of registerHooks) h(e);
};

export const rulesOf = (db: MockDb, schoolId: string): AttendanceRules => rulesRecordOf(db, schoolId).rules;

/** The cut-off for a class: the override of its group, else the school default. */
export function cutoffFor(rec: AttendanceRulesRecord, key: ClassKey): string {
  const group = attendanceGroupOf(key);
  return rec.overrides.find((o) => o.group === group)?.cutoff ?? rec.rules.cutoff;
}

/** The freeze with the latest date that covers this class, or null. */
export function freezeCovering(db: MockDb, schoolId: string, classId: string, date: string): AttendanceFreezeRecord | null {
  let best: AttendanceFreezeRecord | null = null;
  for (const f of db.attendanceFreezes) {
    if (f.schoolId !== schoolId || (f.classId !== null && f.classId !== classId) || date > f.until) continue;
    if (!best || f.until > best.until) best = f;
  }
  return best;
}

/* ---------- the school calendar ---------- */

export function holidayNames(db: MockDb, yearId: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const h of db.holidays) if (h.yearId === yearId) m.set(h.date, h.name);
  return m;
}

/** Why there is no school on a date ("Diwali", "Weekly off"), or null for a school day (R3). */
export function noSchoolReason(db: MockDb, year: AcademicYearRecord, date: string, holidays = holidayNames(db, year.id)): string | null {
  const kind = dayKindOf(date, year.workingDays, year.saturdayRule);
  if (kind.kind !== 'working') return kind.label;
  return holidays.get(date) ?? null;
}

/** School days from start to end (both inclusive). */
export function schoolDates(db: MockDb, year: AcademicYearRecord, from: string, to: string): string[] {
  const hol = holidayNames(db, year.id);
  return from > to ? [] : eachDate(from, to).filter((d) => !noSchoolReason(db, year, d, hol));
}

export function neighbourDay(db: MockDb, year: AcademicYearRecord, date: string, step: 1 | -1, today: string): string | null {
  const hol = holidayNames(db, year.id);
  let d = addDaysIso(date, step);
  for (let i = 0; i < 40; i++, d = addDaysIso(d, step)) {
    if (d < year.start || d > year.end || d > today) return null;
    if (!noSchoolReason(db, year, d, hol)) return d;
  }
  return null;
}

/* ---------- the roll list (R4) ---------- */

export interface RosterRow {
  student: StudentRecord;
  enrolment: EnrolmentRecord;
  roll: number | null;
}

/** The first day a child counts in a division: the later of the spell start and the joining date. */
const spellStart = (st: StudentRecord, from: string): string => (st.joinedOn > from ? st.joinedOn : from);

export function inDivisionOn(st: StudentRecord, en: EnrolmentRecord, divisionId: string, date: string): boolean {
  return en.divisions.some((sp) => sp.divisionId === divisionId && spellStart(st, sp.from) <= date && (!sp.to || sp.to >= date));
}

export function rosterOf(db: MockDb, d: DivisionRecord, date: string): RosterRow[] {
  const out: RosterRow[] = [];
  for (const en of db.enrolments) {
    if (en.yearId !== d.yearId || en.schoolId !== d.schoolId) continue;
    const st = db.students.find((x) => x.id === en.studentId);
    if (!st || !inDivisionOn(st, en, d.id, date)) continue;
    out.push({ student: st, enrolment: en, roll: en.roll ?? null });
  }
  return out.sort((a, b) => (a.roll ?? 1e9) - (b.roll ?? 1e9) || a.student.admissionNo.localeCompare(b.student.admissionNo));
}

const nameOf = (st: StudentRecord): string => [st.firstName, st.middleName, st.lastName].filter(Boolean).join(' ');

/* ---------- registers ---------- */

export const registerOf = (db: MockDb, divisionId: string, date: string): AttendanceRegisterRecord | undefined => db.attendanceRegisters.find((r) => r.id === registerIdOf(divisionId, date));

export function countsOfRegister(r: AttendanceRegisterRecord): CountsDto {
  return countsOf(r.total, r.entries);
}

export const emptyCounts = (total: number): CountsDto => countsOf(total, []);

export function dayStateOf(db: MockDb, d: DivisionRecord, date: string, reg: AttendanceRegisterRecord | undefined, away: Map<string, string>, noSchool: string | null): DivisionState {
  if (noSchool) return 'no_school';
  if (reg) return reg.markedLate ? 'marked_late' : 'marked';
  const t = teachersOf(db, d, date);
  const people = [t.cls, ...t.co].filter((x): x is StaffRecord => !!x).map((x) => x.personId);
  return people.length > 0 && people.every((p) => away.has(p)) ? 'no_one' : 'not_marked';
}

export interface WindowCtx {
  db: MockDb;
  school: SchoolRecord;
  year: AcademicYearRecord;
  division: DivisionRecord;
  cls: ClassRecord;
  date: string;
  today: string;
  nowTime: string;
}

export function windowFor(x: WindowCtx): { window: RegisterWindow; cutoff: string; freeze: AttendanceFreezeRecord | null } {
  const rec = rulesRecordOf(x.db, x.school.id);
  const cutoff = cutoffFor(rec, x.cls.key);
  const freeze = freezeCovering(x.db, x.school.id, x.cls.id, x.date);
  const window = windowOf({
    date: x.date,
    today: x.today,
    nowTime: x.nowTime,
    cutoff,
    approval: rec.rules.approval,
    directDays: rec.rules.directDays,
    frozenUntil: freeze ? freeze.until : null,
    daysBack: Math.max(0, daysBetween(x.date, x.today)),
  });
  return { window, cutoff, freeze };
}

const freezeLine = (f: AttendanceFreezeRecord): string => `Attendance up to ${dateLabel(f.until)} is locked by the Principal: ${f.reason}`;

/** Everything a register page needs for one division and date (screens B1 and B2). */
export function registerDto(x: WindowCtx & { acc: AttAccess; away: Map<string, string> }): RegisterDto {
  const { db, year, division, cls, date, today, acc } = x;
  const label = labelOf(db, division);
  const holidays = holidayNames(db, year.id);
  const noSchool = noSchoolReason(db, year, date, holidays);
  const future = date > today;
  const reg = registerOf(db, division.id, date);
  const roster = rosterOf(db, division, date);
  const { window, cutoff, freeze } = windowFor(x);
  const entries = new Map<string, AttendanceEntryRecord>((reg?.entries ?? []).map((e) => [e.studentId, e]));
  // an unmarked register lists every child with an approved leave that covers the date as Leave (R7)
  const prefill = new Map<string, StudentLeaveRecord>();
  if (!reg && !noSchool && !future) for (const r of roster) { const l = approvedLeaveOn(db, r.student.id, date); if (l) prefill.set(r.student.id, l); }
  const students: RegisterStudentDto[] = roster.map((r) => {
    const e = entries.get(r.student.id);
    const leave = e?.status === 'LV' ? (e.leaveId ? db.studentLeaves.find((l) => l.id === e.leaveId) : undefined) : prefill.get(r.student.id);
    const joined = r.student.joinedOn.slice(0, 7) === date.slice(0, 7) && r.student.joinedOn >= date.slice(0, 7) + '-01' && spellStart(r.student, r.enrolment.divisions[0]?.from ?? r.student.joinedOn) === date ? `Joined ${dayMonth(r.student.joinedOn)}` : null;
    return {
      studentId: r.student.id,
      name: nameOf(r.student),
      admissionNo: r.student.admissionNo,
      roll: r.roll,
      status: e?.status ?? (prefill.has(r.student.id) ? 'LV' : 'P'),
      remark: e?.remark ?? '',
      arrivedAt: e?.arrivedAt ?? '',
      medical: !!r.student.medicalAlert,
      joined,
      leaveNo: leave && (e?.status === 'LV' || prefill.has(r.student.id)) ? leave.no : null,
      leaveReason: leave && (e?.status === 'LV' || prefill.has(r.student.id)) ? REASON_TYPE_LABELS[leave.reasonType] : null,
      explained: !!e?.explained,
    };
  });
  const counts = reg ? countsOfRegister(reg) : countsOf(roster.length, [...prefill.keys()].map(() => ({ status: 'LV' as const })));
  // the live list may differ from the list when it was first saved (a child joined): show the live total
  const live = reg ? countsOf(roster.length, reg.entries.filter((e) => roster.some((r) => r.student.id === e.studentId))) : counts;
  const state = dayStateOf(db, division, date, reg, x.away, noSchool);
  const open = db.attendanceCorrections.filter((c) => c.divisionId === division.id && c.date === date).sort((a, b) => b.createdAt - a.createdAt)[0];
  const req = open ? db.approvalRequests.find((r) => r.id === open.requestId) : undefined;
  const reqNo = req ? `REQ-${String(req.seq).padStart(4, '0')}` : '';
  const isOpen = !!req && (req.status === 'Pending' || req.status === 'Info requested');
  const rejected = req?.status === 'Rejected' ? ([...req.history].reverse().find((h) => h.kind === 'Rejected')?.note ?? null) : null;
  const correction = req && (isOpen || req.status === 'Rejected')
    ? { requestId: req.id, requestNo: reqNo, status: req.status, waitingFor: isOpen ? (req.approverRole === 'trustee' ? 'a Trustee' : 'the Principal') : null, note: rejected }
    : null;

  const marker = canMarkDivision(acc, division, cls.key);
  // a period-wise division is marked from its periods: the daily register is written by the first one (13f)
  const periodWise = periodWiseFor(rulesRecordOf(db, x.school.id).rules, cls.key);
  const readable = canReadDivision(acc, division, cls.key);
  const closed = year.status !== 'current';
  const editable = window === 'free' || window === 'same_day' || window === 'direct';
  const usable = !noSchool && !future && !closed;
  let readOnlyReason: string | null = null;
  if (!marker) readOnlyReason = acc.kind === 'trust' ? 'Trustees can read attendance but not change it.' : NO_MARK_TEXT(label);
  else if (periodWise) readOnlyReason = PERIOD_WISE_TEXT(label);
  else if (closed) readOnlyReason = 'This academic year is closed. Attendance cannot be changed.';
  else if (noSchool) readOnlyReason = HOLIDAY_TEXT(noSchool);
  else if (future) readOnlyReason = 'You cannot take attendance for a future date.';
  else if (window === 'frozen' && freeze) readOnlyReason = freezeLine(freeze);
  else if (!editable) readOnlyReason = reg ? 'This register is locked. Request a correction to change it.' : `Attendance was not taken on ${dateLabel(date)}.`;
  const canMark = marker && usable && editable && !periodWise;
  let correctReason: string | null = null;
  if (!marker) correctReason = readOnlyReason;
  else if (closed) correctReason = 'This academic year is closed. Attendance cannot be changed.';
  else if (noSchool) correctReason = HOLIDAY_TEXT(noSchool);
  else if (future) correctReason = 'You cannot correct a future date.';
  else if (window === 'frozen' && freeze) correctReason = freezeLine(freeze);
  else if (editable) correctReason = periodWise ? PERIOD_WISE_TEXT(label) : reg ? 'This register can still be changed. Use Submit.' : 'Take the register instead.';
  else if (isOpen) correctReason = `Correction ${reqNo} is waiting for ${req?.approverRole === 'trustee' ? 'a Trustee' : 'the Principal'}.`;
  const canCorrect = marker && usable && !editable && window !== 'frozen' && !isOpen;

  const shownWindow: RegisterDto['window'] = !usable ? 'none' : window;
  const wText = noSchool
    ? HOLIDAY_TEXT(noSchool)
    : future
      ? 'This date has not come yet.'
      : window === 'locked' && !reg
        ? `Attendance was not taken on ${dateLabel(date)}.`
        : windowText(window, { cutoff, ...(reg ? { markedAt: istTime(reg.markedAt), markedBy: reg.markedBy.name } : {}), ...(freeze ? { frozenText: freezeLine(freeze) } : {}) });

  return {
    id: registerIdOf(division.id, date),
    divisionId: division.id,
    label,
    classLabel: classText(cls),
    classTeacher: classTeacherName(db, division, date),
    date,
    dateText: dateLabel(date),
    yearName: year.name,
    state,
    window: shownWindow,
    windowText: wText,
    cutoff,
    noSchool,
    future,
    rollsApplied: roster.some((r) => r.roll !== null),
    students,
    counts: live,
    marked: reg
      ? { byName: reg.markedBy.name, kind: reg.markedBy.kind, kindLabel: MARKER_LABELS[reg.markedBy.kind], at: istTime(reg.markedAt), late: reg.markedLate, changedAfterCutoff: reg.changedAfterCutoff, corrected: reg.corrected, version: reg.version }
      : null,
    correction,
    hasHistory: !!reg && reg.history.length > 0,
    prev: neighbourDay(db, year, date, -1, today),
    next: neighbourDay(db, year, date, 1, today),
    can: { mark: canMark, correct: canCorrect, read: readable },
    readOnlyReason: canMark ? null : readOnlyReason,
    correctReason: canCorrect ? null : correctReason,
    freezeText: freeze ? freezeLine(freeze) : null,
    leaves: [],
    periodWise,
  };
}

const dayMonth = (iso: string): string => dateLabel(iso).split(' ').slice(0, 2).join(' ');

/* ---------- saving ---------- */

export interface SaveInput {
  db: MockDb;
  school: SchoolRecord;
  year: AcademicYearRecord;
  division: DivisionRecord;
  cls: ClassRecord;
  date: string;
  today: string;
  now: number;
  /** 'P' comes only for a child pre-filled as Leave who came to school: the Leave row goes, the leave stays on record. */
  entries: { studentId: string; status: Exclude<EntryStatus, 'LV'> | 'P'; remark?: string | undefined; arrivedAt?: string | undefined }[];
  clientRequestId: string;
  actor: { id: string; name: string; kind: MarkerKind };
}

const statusName = (s: DayStatus): string => STATUS_LABELS[s];

const addHistory = (r: AttendanceRegisterRecord, h: Omit<AttendanceHistoryRecord, 'id'>): void => {
  r.history.push({ id: id('ah'), ...h });
};

/** Saves a register (first save or an edit) and returns it with what changed. Every refusal is an HttpError. */
export function saveRegister(i: SaveInput): { register: AttendanceRegisterRecord; changed: boolean; created: boolean; changes: RegisterChange[] } {
  const { db, year, division, cls, date, today, now } = i;
  const label = labelOf(db, division);
  if (year.status !== 'current') throw new HttpError(409, 'YEAR_NOT_CURRENT', 'This academic year is closed. Attendance cannot be changed.');
  const holidays = holidayNames(db, year.id);
  const noSchool = noSchoolReason(db, year, date, holidays);
  if (date > today) throw new HttpError(400, 'FUTURE_DATE', 'You cannot take attendance for a future date.');
  if (date < year.start || date > year.end) throw new HttpError(409, 'YEAR_NOT_CURRENT', `Choose a date inside ${year.name}.`);
  if (noSchool) throw new HttpError(409, 'NO_SCHOOL_DAY', HOLIDAY_TEXT(noSchool), { details: { reason: noSchool } });
  const ctx: WindowCtx = { db, school: i.school, year, division, cls, date, today, nowTime: istTime(now) };
  const { window, cutoff, freeze } = windowFor(ctx);
  if (window === 'frozen' && freeze) throw new HttpError(409, 'ATTENDANCE_FROZEN', freezeLine(freeze));

  const roster = rosterOf(db, division, date);
  const onList = new Set(roster.map((r) => r.student.id));
  const seen = new Set<string>();
  i.entries.forEach((e, n) => {
    if (!onList.has(e.studentId)) throw new HttpError(400, 'STUDENT_NOT_IN_DIVISION', `This student is not in ${label} on ${dateLabel(date)}.`, { fields: { [`entries.${n}.studentId`]: `This student is not in ${label} on ${dateLabel(date)}.` } });
    if (seen.has(e.studentId)) throw new HttpError(400, 'VALIDATION_ERROR', 'A student is listed twice.', { fields: { [`entries.${n}.studentId`]: 'A student is listed twice.' } });
    seen.add(e.studentId);
  });

  const existing = registerOf(db, division.id, date);
  if (existing && existing.clientRequestId === i.clientRequestId) return { register: existing, changed: false, created: false, changes: [] };
  const editable = window === 'free' || window === 'same_day' || window === 'direct';
  if (!editable) {
    throw new HttpError(409, 'REGISTER_LOCKED', existing ? 'This register is locked. Request a correction to change it.' : `Attendance was not taken on ${dateLabel(date)}. Request a correction (Missed day).`, { details: { missedDay: !existing } });
  }

  const next = new Map<string, AttendanceEntryRecord>();
  const cameToSchool = new Set<string>();
  const wasBefore = new Map((existing?.entries ?? []).map((e) => [e.studentId, e]));
  for (const e of i.entries) {
    if (e.status === 'P') {
      cameToSchool.add(e.studentId);
      continue;
    }
    const row: AttendanceEntryRecord = { studentId: e.studentId, status: e.status };
    const remark = e.remark?.trim();
    if (remark) row.remark = remark;
    if (e.status === 'L' && e.arrivedAt) row.arrivedAt = e.arrivedAt;
    // an Absent day that an approved explanation covers stays explained when the teacher saves it again
    const old = wasBefore.get(e.studentId);
    if (e.status === 'A' && old?.status === 'A' && old.explained) {
      row.explained = true;
      if (old.leaveId) row.leaveId = old.leaveId;
    }
    next.set(e.studentId, row);
  }
  const lateEdit = window !== 'free';
  const actor = { id: i.actor.id, name: i.actor.name };

  if (!existing) {
    // children with an approved leave that covers the date are Leave unless the teacher turned them Present or marked them otherwise
    const leaveRows: AttendanceEntryRecord[] = [];
    for (const r of roster) {
      if (next.has(r.student.id) || cameToSchool.has(r.student.id)) continue;
      const l = approvedLeaveOn(db, r.student.id, date);
      if (l) leaveRows.push({ studentId: r.student.id, status: 'LV', leaveId: l.id });
    }
    const reg: AttendanceRegisterRecord = {
      id: registerIdOf(division.id, date),
      schoolId: i.school.id,
      yearId: year.id,
      divisionId: division.id,
      date,
      total: roster.length,
      entries: [...next.values(), ...leaveRows],
      markedBy: { personId: i.actor.id, name: i.actor.name, kind: i.actor.kind },
      markedAt: now,
      markedLate: date !== today || ctx.nowTime >= cutoff,
      changedAfterCutoff: false,
      corrected: false,
      version: 1,
      clientRequestId: i.clientRequestId,
      history: [],
    };
    for (const e of reg.entries) {
      if (e.status === 'LV') {
        const l = e.leaveId ? db.studentLeaves.find((x) => x.id === e.leaveId) : undefined;
        addHistory(reg, { studentId: e.studentId, from: 'P', to: 'LV', byName: i.actor.name, role: MARKER_LABELS[i.actor.kind], at: now, kind: 'leave', ...(l ? { reason: `Approved leave ${l.no}` } : {}) });
      } else addHistory(reg, { studentId: e.studentId, from: 'P', to: e.status, byName: i.actor.name, role: MARKER_LABELS[i.actor.kind], at: now, kind: 'first' });
    }
    db.attendanceRegisters.push(reg);
    const absent = reg.entries.filter((e) => e.status === 'A').length;
    logEvent('attendance_marked', `${label} ${date}: ${roster.length - absent} present, ${absent} absent`, i.actor.id);
    const created = reg.entries.map<RegisterChange>((e) => ({ studentId: e.studentId, from: 'P', to: e.status }));
    fireRegisterChanged({ db, school: i.school, year, division, register: reg, date, changes: created, created: true, now, today, actor });
    return { register: reg, changed: true, created: true, changes: created };
  }

  // an edit: only rows whose status really changed go to the history
  const before = new Map(existing.entries.map((e) => [e.studentId, e]));
  // Leave rows come from an approved leave: an edit never removes them unless the teacher turned the child Present
  const keptLeave = existing.entries.filter((e) => e.status === 'LV' && !next.has(e.studentId) && !cameToSchool.has(e.studentId));
  const finalRows = [...next.values(), ...keptLeave];
  const finalMap = new Map(finalRows.map((e) => [e.studentId, e]));
  const changes: RegisterChange[] = [];
  for (const sid of new Set([...before.keys(), ...finalMap.keys()])) {
    const from: DayStatus = before.get(sid)?.status ?? 'P';
    const to: DayStatus = finalMap.get(sid)?.status ?? 'P';
    if (from !== to) changes.push({ studentId: sid, from, to });
  }
  const sameNotes = finalRows.every((e) => before.get(e.studentId)?.remark === e.remark && before.get(e.studentId)?.arrivedAt === e.arrivedAt) && finalRows.length === before.size;
  existing.clientRequestId = i.clientRequestId;
  if (changes.length === 0 && sameNotes) return { register: existing, changed: false, created: false, changes: [] };
  existing.entries = finalRows;
  existing.total = Math.max(existing.total, roster.length);
  existing.version += 1;
  if (lateEdit && changes.length > 0) existing.changedAfterCutoff = true;
  for (const ch of changes) addHistory(existing, { studentId: ch.studentId, from: ch.from, to: ch.to, byName: i.actor.name, role: MARKER_LABELS[i.actor.kind], at: now, kind: lateEdit ? 'late_edit' : 'edit' });
  logEvent(lateEdit ? 'attendance_late_edit' : 'attendance_edited', `${label} ${date}: ${changes.length} change(s), version ${existing.version}`, i.actor.id);
  fireRegisterChanged({ db, school: i.school, year, division, register: existing, date, changes, created: false, now, today, actor });
  return { register: existing, changed: true, created: false, changes };
}

/* ---------- history ---------- */

export function historyOf(db: MockDb, reg: AttendanceRegisterRecord): HistoryItemDto[] {
  return [...reg.history]
    .sort((a, b) => b.at - a.at)
    .map((h) => {
      const st = db.students.find((s) => s.id === h.studentId);
      return {
        id: h.id,
        at: h.at,
        atText: `${dateLabel(new Date(h.at + IST_MS).toISOString().slice(0, 10))} ${istTime(h.at)}`,
        byName: h.byName,
        role: h.role,
        studentName: st ? nameOf(st) : h.studentId,
        from: h.from === 'P' ? 'Present' : statusName(h.from),
        to: statusName(h.to),
        kind: h.kind,
        kindLabel: HISTORY_LABELS[h.kind],
        reason: h.reason ?? null,
        requestNo: h.requestNo ?? null,
      };
    });
}

/* ---------- corrections applied by the approvals engine (R12) ---------- */

const reqNo = (seq: number): string => `REQ-${String(seq).padStart(4, '0')}`;

/** The apply and close hooks of an approved or rejected correction. */
registerAction('attendance_correction', {
  apply(db, req, now, actor) {
    const c = db.attendanceCorrections.find((x) => x.id === req.recordId);
    if (!c) throw new HttpError(409, 'NOT_FOUND', 'This correction no longer exists.');
    const division = db.divisions.find((d) => d.id === c.divisionId);
    const cls = division ? classOf(db, division) : undefined;
    const year = division ? db.academicYears.find((y) => y.id === division.yearId) : undefined;
    if (!division || !cls || !year) throw new HttpError(409, 'NOT_FOUND', 'This division no longer exists.');
    if (year.status !== 'current') throw new HttpError(409, 'YEAR_NOT_CURRENT', 'This academic year is closed. Attendance cannot be changed.');
    const freeze = freezeCovering(db, c.schoolId, cls.id, c.date);
    if (freeze) throw new HttpError(409, 'ATTENDANCE_FROZEN', freezeLine(freeze));
    const roster = rosterOf(db, division, c.date);
    let reg = registerOf(db, division.id, c.date);
    if (!reg) {
      reg = {
        id: registerIdOf(division.id, c.date),
        schoolId: c.schoolId,
        yearId: year.id,
        divisionId: division.id,
        date: c.date,
        total: roster.length,
        entries: [],
        markedBy: { personId: c.raisedBy, name: c.raisedByName, kind: 'office' },
        markedAt: now,
        markedLate: true,
        changedAfterCutoff: false,
        corrected: false,
        version: 0,
        history: [],
      };
      db.attendanceRegisters.push(reg);
    }
    for (const line of c.lines) {
      reg.entries = reg.entries.filter((e) => e.studentId !== line.studentId);
      if (line.to !== 'P') {
        const row: AttendanceEntryRecord = { studentId: line.studentId, status: line.to as EntryStatus };
        if (line.remark) row.remark = line.remark;
        if (line.to === 'LV' && c.leaveId) row.leaveId = c.leaveId;
        reg.entries.push(row);
      }
      addHistory(reg, { studentId: line.studentId, from: line.from, to: line.to, byName: actor.name, role: 'Principal', at: now, kind: 'correction', reason: c.reason, requestNo: reqNo(req.seq) });
    }
    reg.total = Math.max(reg.total, roster.length);
    reg.corrected = true;
    reg.version += 1;
    logEvent('attendance_corrected', `${labelOf(db, division)} ${c.date}: ${c.lines.length} line(s), ${reqNo(req.seq)}`, actor.id);
    const school = db.schools.find((s) => s.id === c.schoolId);
    if (school) {
      const day = dayOfMs(now);
      fireRegisterChanged({ db, school, year, division, register: reg, date: c.date, changes: c.lines.map((l) => ({ studentId: l.studentId, from: l.from, to: l.to })), created: false, now, today: day, actor: { id: actor.id, name: actor.name } });
    }
  },
  closed(db, req, kind) {
    const c = db.attendanceCorrections.find((x) => x.id === req.recordId);
    if (c) logEvent(kind === 'Rejected' ? 'attendance_correction_rejected' : 'attendance_correction_closed', `${reqNo(req.seq)} ${c.date}`);
  },
});

export function correctionOf(db: MockDb, requestId: string): AttendanceCorrectionRecord | undefined {
  return db.attendanceCorrections.find((c) => c.requestId === requestId);
}

/* ---------- the percentage (R18) ---------- */

/** One child's tally for a year from the registers, plus opening totals. Days nobody marked and days outside the child's divisions are left out. */
export function tallyOf(db: MockDb, st: StudentRecord, year: AcademicYearRecord, upTo?: string): Tally {
  const en = db.enrolments.find((e) => e.studentId === st.id && e.yearId === year.id);
  const t: Tally = { ...EMPTY_TALLY };
  for (const o of db.attendanceOpening) {
    if (o.studentId !== st.id || o.yearId !== year.id) continue;
    t.marked += o.marked;
    t.absent += o.absent;
    t.leave += o.leave;
    t.half += o.half;
    t.late += o.late;
  }
  if (!en) return t;
  for (const reg of db.attendanceRegisters) {
    if (reg.yearId !== year.id || (upTo && reg.date > upTo) || !inDivisionOn(st, en, reg.divisionId, reg.date)) continue;
    t.marked += 1;
    const e = reg.entries.find((x) => x.studentId === st.id);
    if (!e) continue;
    if (e.status === 'A') t.absent += 1;
    else if (e.status === 'L') t.late += 1;
    else if (e.status === 'H') t.half += 1;
    else t.leave += 1;
  }
  return t;
}

/** Statuses of one child by date for a month (calendar and monthly register). */
export function statusByDate(db: MockDb, st: StudentRecord, year: AcademicYearRecord): Map<string, DayStatus> {
  const en = db.enrolments.find((e) => e.studentId === st.id && e.yearId === year.id);
  const out = new Map<string, DayStatus>();
  if (!en) return out;
  for (const reg of db.attendanceRegisters) {
    if (reg.yearId !== year.id || !inDivisionOn(st, en, reg.divisionId, reg.date)) continue;
    out.set(reg.date, reg.entries.find((x) => x.studentId === st.id)?.status ?? 'P');
  }
  return out;
}

export const ruleGroups = (): { group: (typeof ATTENDANCE_GROUPS)[number]; label: string; hint: string }[] =>
  ATTENDANCE_GROUPS.map((g) => ({ group: g, label: ATTENDANCE_GROUP_LABELS[g], hint: ATTENDANCE_GROUP_HINTS[g] }));

export { awayOn };
