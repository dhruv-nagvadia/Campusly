import type { LeaveDto, LeaveListDto, LeavePreviewDto, LeaveStudentDto, LeaveTab, ParentLeaveDto } from '@/api/dto/attendanceLeave';
import type { RegisterLeaveCardDto, StudentAttendanceDto } from '@/api/dto/attendance';
import { daysBetween } from '@/domain/academic';
import { dateLabel, dayMonthLabel, MARKER_LABELS } from '@/domain/attendance';
import {
  CHANNEL_LABELS,
  DOCUMENT_HINT,
  DOCUMENT_LABELS,
  FOLLOWUP_LABELS,
  isLongLeave,
  LEAVE_MAX_PENDING,
  LEAVE_TEXT,
  leaveDateProblem,
  leaveKindOf,
  leaveNumber,
  LEVEL_LABELS,
  MESSAGES,
  needsDocument,
  rangesOverlap,
  REASON_TYPE_LABELS,
  fileProblem,
  STEP_LABELS,
  type LeaveChannel,
  type LeaveStep,
  type ReasonType,
} from '@/domain/attendanceLeave';
import { scopeCovers } from '@/domain/school';
import { id } from '@/lib/ids';
import {
  classOf,
  currentYear,
  dayOfMs,
  fireRegisterChanged,
  istTime,
  labelOf,
  registerOf,
  rulesOf,
  schoolDates,
  teachersOf,
  windowFor,
  type AttAccess,
} from './attendanceService';
import type { AttendanceCorrectionLineRecord, AcademicYearRecord, DivisionRecord, MockDb, PersonRecord, SchoolRecord, StudentLeaveRecord, StudentRecord } from './db';
import { raiseRequest } from './approvalService';
import { classTeacherPerson, guardiansOf, isGuardianOf, principalPersonOf, tellStaff } from './attendanceNotify';
import { closeFollowupsForLeave } from './followupService';
import { HttpError } from './http';
import { logEvent, sendMessage } from './services';
import { studentName } from './studentService';

/**
 * Flow 13c student leave on the mock server: apply (parent) and record (staff), who decides, the two steps of a long leave, what an
 * approval changes in the registers (R7, R26, R29), and the lists for the staff and the parent. Pure rules are in
 * src/domain/attendanceLeave.ts. Brief: docs/flows/13-attendance-leave-proxy/0-requirements-student-attendance.md; screens c1 to c3, c8.
 */

export interface LeaveX {
  db: MockDb;
  school: SchoolRecord;
  person: PersonRecord;
  acc: AttAccess;
  today: string;
  now: number;
}

const SELF_TEXT = LEAVE_TEXT.selfApproval;
const nameOf = (st: StudentRecord): string => studentName(st);

/* ---------- people ---------- */

/** The guardian a message about the leave goes to: whoever asked, else the primary guardian. */
function tellGuardian(db: MockDb, st: StudentRecord, l: StudentLeaveRecord, text: string): void {
  const asked = l.requestedBy.kind === 'guardian' ? db.guardians.find((g) => g.id === l.requestedBy.id) : undefined;
  const g = asked ?? guardiansOf(db, st).find((x) => x.primary) ?? guardiansOf(db, st)[0];
  if (g && g.mobile) sendMessage('sms', g.mobile, text);
}

/* ---------- access ---------- */

/** Who may open the list at all: the class teachers, the Principal and the Administrative Officer, and leaders in scope (reason type only). */
export const canOpenLeaves = (a: AttAccess): boolean => a.kind === 'school' && (a.markAll || a.own.size > 0 || !!a.scope);

export function canSeeLeave(x: LeaveX, l: StudentLeaveRecord): boolean {
  const { acc, db } = x;
  if (acc.kind !== 'school') return false;
  if (acc.markAll || acc.own.has(l.divisionId)) return true;
  const d = db.divisions.find((v) => v.id === l.divisionId);
  const cls = d ? classOf(db, d) : undefined;
  return !!acc.scope && !!cls && scopeCovers(acc.scope, cls.key);
}

export const canReadReason = (acc: AttAccess, divisionId: string): boolean => acc.kind === 'school' && (acc.markAll || acc.own.has(divisionId));
export const canRecordFor = (acc: AttAccess, divisionId: string): boolean => acc.kind === 'school' && (acc.markAll || acc.own.has(divisionId));

const NO_RECORD = 'Only the class teacher, the Administrative Officer and the Principal record leave.';

export function recordReasonOf(acc: AttAccess): string | null {
  if (acc.kind !== 'school') return 'Trustees can read attendance but not change it.';
  return acc.markAll || acc.own.size > 0 ? null : NO_RECORD;
}

export interface DecideState {
  can: boolean;
  reason: string | null;
}

/** Who decides (R25). The reason is shown on the disabled Decide button. */
export function decideState(x: LeaveX, l: StudentLeaveRecord): DecideState {
  const { acc, db, today } = x;
  if (l.status !== 'Pending') return { can: false, reason: null };
  if (acc.kind !== 'school') return { can: false, reason: 'Trustees can read attendance but not change it.' };
  const st = db.students.find((s) => s.id === l.studentId);
  if (st && isGuardianOf(db, x.person, st)) return { can: false, reason: SELF_TEXT };
  if (l.kind === 'advance' && l.to < today) return { can: false, reason: 'The last day of this leave has gone.' };
  if (l.step === 'principal') return acc.role === 'principal' ? { can: true, reason: null } : { can: false, reason: STEP_LABELS.principal + '.' };
  if (acc.markAll || acc.own.has(l.divisionId)) return { can: true, reason: null };
  const d = db.divisions.find((v) => v.id === l.divisionId);
  const cls = d ? classOf(db, d) : undefined;
  if (d && cls && acc.scope && scopeCovers(acc.scope, cls.key)) {
    const t = teachersOf(db, d, today);
    if (!t.cls && t.co.length === 0) return { can: true, reason: null };
  }
  return { can: false, reason: 'Only the class teacher decides this request.' };
}

/* ---------- reads ---------- */

const expiredOf = (l: StudentLeaveRecord, today: string): boolean => l.status === 'Pending' && l.kind === 'advance' && l.to < today;
const tabOf = (l: StudentLeaveRecord, today: string): LeaveTab => (l.status === 'Cancelled' || expiredOf(l, today) ? 'past' : l.status === 'Pending' ? 'pending' : 'decided');
const rangeText = (l: Pick<StudentLeaveRecord, 'from' | 'to'>): string => (l.from === l.to ? dayMonthLabel(l.from) : `${dayMonthLabel(l.from)} to ${dayMonthLabel(l.to)}`);

function statusTextOf(l: StudentLeaveRecord, today: string): string {
  if (l.status === 'Pending') return expiredOf(l, today) ? 'Not decided in time' : STEP_LABELS[l.step];
  if (l.status === 'Approved') return l.kind === 'after' ? 'Approved (explained)' : 'Approved';
  if (l.status === 'Rejected') return 'Rejected';
  return 'Cancelled';
}

const stepName = (s: LeaveStep): string => (s === 'principal' ? 'Principal' : 'Class teacher');
const stamp = (at: number): string => `${dateLabel(dayOfMs(at))} ${istTime(at)}`;

function canCancelLeave(l: StudentLeaveRecord, today: string): boolean {
  if (l.status === 'Pending') return true;
  return l.status === 'Approved' && l.from > today;
}

export function leaveDto(x: LeaveX, l: StudentLeaveRecord): LeaveDto {
  const { db, acc, today } = x;
  const st = db.students.find((s) => s.id === l.studentId);
  const d = db.divisions.find((v) => v.id === l.divisionId);
  const reads = canReadReason(acc, l.divisionId);
  const dec = decideState(x, l);
  const recorded = l.requestedBy.kind === 'staff';
  const mine = canRecordFor(acc, l.divisionId);
  return {
    id: l.id,
    no: l.no,
    studentId: l.studentId,
    studentName: st ? nameOf(st) : l.studentId,
    admissionNo: st?.admissionNo ?? '',
    divisionId: l.divisionId,
    divisionLabel: d ? labelOf(db, d) : '',
    kind: l.kind,
    explanation: l.kind === 'after',
    from: l.from,
    to: l.to,
    rangeText: rangeText(l),
    workingDays: l.workingDays,
    reasonType: l.reasonType,
    reasonTypeLabel: REASON_TYPE_LABELS[l.reasonType],
    reason: reads ? l.reason : null,
    attachments: reads ? l.attachments.map((a) => ({ ...a })) : null,
    requestedByName: l.requestedBy.name,
    requestedByRelation: recorded ? 'Staff' : l.requestedBy.relation,
    recorded,
    channel: l.channel,
    channelLabel: CHANNEL_LABELS[l.channel],
    receivedOnText: l.receivedOn ? dateLabel(l.receivedOn) : null,
    status: l.status,
    step: l.step,
    statusText: statusTextOf(l, today),
    long: l.long,
    document: l.document,
    documentLabel: DOCUMENT_LABELS[l.document],
    documentHint: l.document === 'pending' ? DOCUMENT_HINT : null,
    decisions: l.decisions.map((e) => ({ stepLabel: stepName(e.step), verdict: e.decision === 'approved' ? 'Approved' : 'Rejected', byName: e.byName, atText: stamp(e.at), note: e.note })),
    cancelledText: l.cancelled ? `Cancelled by ${l.cancelled.byName}, ${stamp(l.cancelled.at)}${l.cancelled.note ? `: ${l.cancelled.note}` : ''}` : null,
    createdAt: l.createdAt,
    createdText: stamp(l.createdAt),
    tab: tabOf(l, today),
    can: { decide: dec.can, cancel: mine && canCancelLeave(l, today), document: mine && l.document === 'pending' && (l.status === 'Pending' || l.status === 'Approved') },
    decideReason: dec.can ? null : dec.reason,
    effects: l.effects ? { ...l.effects } : null,
  };
}

export function leaveListDto(x: LeaveX, tab: LeaveTab, divisionId: string | undefined): LeaveListDto {
  const { db, school, acc, today } = x;
  const year = currentYear(db, school.id);
  const visible = db.studentLeaves.filter((l) => l.schoolId === school.id && canSeeLeave(x, l) && (!divisionId || l.divisionId === divisionId));
  const counts: Record<LeaveTab, number> = { pending: 0, decided: 0, past: 0 };
  for (const l of visible) counts[tabOf(l, today)] += 1;
  const items = visible
    .filter((l) => tabOf(l, today) === tab)
    .sort((a, b) => (tab === 'pending' ? a.createdAt - b.createdAt : b.createdAt - a.createdAt))
    .map((l) => leaveDto(x, l));
  const divisionIds = new Set(db.studentLeaves.filter((l) => l.schoolId === school.id && canSeeLeave(x, l)).map((l) => l.divisionId));
  if (year) {
    for (const d of db.divisions) {
      const cls = classOf(db, d);
      if (d.schoolId === school.id && d.yearId === year.id && cls && (acc.markAll || acc.own.has(d.id) || (!!acc.scope && scopeCovers(acc.scope, cls.key)))) divisionIds.add(d.id);
    }
  }
  const divisions = [...divisionIds]
    .map((did) => db.divisions.find((d) => d.id === did))
    .filter((d): d is DivisionRecord => !!d)
    .map((d) => ({ id: d.id, label: labelOf(db, d) }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  const rr = recordReasonOf(acc);
  return {
    items,
    counts,
    mine: visible.filter((l) => tabOf(l, today) === 'pending' && decideState(x, l).can).length,
    divisions,
    can: { record: rr === null },
    recordReason: rr,
    readsReason: acc.kind === 'school' && (acc.markAll || acc.own.size > 0),
  };
}

/** The number on the teacher's menu and Home card. */
export function leaveWaitingFor(x: LeaveX): number {
  if (!canOpenLeaves(x.acc)) return 0;
  return x.db.studentLeaves.filter((l) => l.schoolId === x.school.id && l.status === 'Pending' && canSeeLeave(x, l) && !expiredOf(l, x.today) && decideState(x, l).can).length;
}

/** Pending leave of the division that touches a date, for the cards on the register. */
export function registerLeaveCards(x: LeaveX, division: DivisionRecord, date: string): RegisterLeaveCardDto[] {
  const { db } = x;
  return db.studentLeaves
    .filter((l) => l.divisionId === division.id && l.status === 'Pending' && l.from <= date && date <= l.to && !expiredOf(l, x.today))
    .map((l) => {
      const st = db.students.find((s) => s.id === l.studentId);
      return { id: l.id, no: l.no, studentName: st ? nameOf(st) : l.studentId, rangeText: rangeText(l), workingDays: l.workingDays, reasonTypeLabel: REASON_TYPE_LABELS[l.reasonType], stepLabel: STEP_LABELS[l.step], canDecide: decideState(x, l).can };
    });
}

export function searchStudents(x: LeaveX, q: string): LeaveStudentDto[] {
  const { db, school, acc } = x;
  const year = currentYear(db, school.id);
  if (!year) return [];
  const needle = q.trim().toLowerCase();
  const out: LeaveStudentDto[] = [];
  for (const en of db.enrolments) {
    if (en.schoolId !== school.id || en.yearId !== year.id || !en.divisionId || !canRecordFor(acc, en.divisionId)) continue;
    const st = db.students.find((s) => s.id === en.studentId);
    const d = db.divisions.find((v) => v.id === en.divisionId);
    if (!st || !d || (st.status !== 'active' && st.status !== 'detained')) continue;
    const full = nameOf(st);
    if (needle && !full.toLowerCase().includes(needle) && !st.admissionNo.toLowerCase().includes(needle)) continue;
    out.push({ id: st.id, name: full, admissionNo: st.admissionNo, divisionLabel: labelOf(db, d) });
    if (out.length >= 20) break;
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/* ---------- what a leave changes ---------- */

interface Span {
  studentId: string;
  divisionId: string;
  kind: 'advance' | 'after';
  from: string;
  to: string;
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** The effect of a leave on the registers: counts only, nothing is changed (screens C2 and C3). */
export function previewLeave(x: LeaveX, s: Span, principalNext: boolean): LeavePreviewDto {
  const { db, school, today, now } = x;
  const year = currentYear(db, school.id);
  const division = db.divisions.find((d) => d.id === s.divisionId);
  const cls = division ? classOf(db, division) : undefined;
  const out: LeavePreviewDto = { leaveDays: 0, changeNow: 0, locked: 0, explained: 0, principalNext, lines: [] };
  if (year && division && cls) {
    for (const date of schoolDates(db, year, s.from, s.to)) {
      const reg = registerOf(db, division.id, date);
      const entry = reg?.entries.find((e) => e.studentId === s.studentId);
      if (s.kind === 'after') {
        if (entry?.status === 'A') out.explained += 1;
        continue;
      }
      if (date > today || (date === today && !reg)) {
        out.leaveDays += 1;
        continue;
      }
      if (entry?.status !== 'A') continue;
      const w = windowFor({ db, school, year, division, cls, date, today, nowTime: istTime(now) }).window;
      if (w === 'free' || w === 'same_day' || w === 'direct') out.changeNow += 1;
      else out.locked += 1;
    }
  }
  if (out.leaveDays > 0) out.lines.push(`${plural(out.leaveDays, 'day', 'days')} will show as Leave in the registers.`);
  if (out.changeNow > 0) out.lines.push(`${plural(out.changeNow, 'day', 'days')} already marked Absent ${out.changeNow === 1 ? 'changes' : 'change'} to Leave now.`);
  if (out.locked > 0) out.lines.push(`${plural(out.locked, 'day is', 'days are')} already marked Absent and locked. The Principal will be asked to change ${out.locked === 1 ? 'it' : 'them'} to Leave.`);
  if (out.explained > 0) out.lines.push(`${plural(out.explained, 'Absent day becomes', 'Absent days become')} Explained. ${out.explained === 1 ? 'It stays' : 'They stay'} Absent.`);
  if (principalNext) out.lines.push('The Principal will be asked next.');
  if (out.lines.length === 0) out.lines.push('No register changes now.');
  return out;
}

export function previewOfLeave(x: LeaveX, l: StudentLeaveRecord): LeavePreviewDto {
  return previewLeave(x, l, l.status === 'Pending' && l.long && l.step === 'class_teacher' && x.acc.role !== 'principal');
}

/** Applies an approved leave: today's open register, locked Absent days (a correction), and explained days. Returns what happened. */
function applyApproval(x: LeaveX, l: StudentLeaveRecord): NonNullable<StudentLeaveRecord['effects']> {
  const { db, school, today, now } = x;
  const effects = { leaveDays: 0, explainedDays: 0, conversions: 0 };
  const year = db.academicYears.find((y) => y.id === l.yearId);
  const division = db.divisions.find((d) => d.id === l.divisionId);
  const cls = division ? classOf(db, division) : undefined;
  if (!year || !division || !cls) return effects;
  const actor = { id: x.person.id, name: x.person.name };
  for (const date of schoolDates(db, year, l.from, l.to)) {
    const reg = registerOf(db, division.id, date);
    const entry = reg?.entries.find((e) => e.studentId === l.studentId);
    if (l.kind === 'after') {
      if (reg && entry?.status === 'A') {
        entry.explained = true;
        entry.leaveId = l.id;
        effects.explainedDays += 1;
      }
      continue;
    }
    if (date > today || (date === today && !reg)) {
      effects.leaveDays += 1;
      continue;
    }
    if (!reg || entry?.status !== 'A') continue;
    const w = windowFor({ db, school, year, division, cls, date, today, nowTime: istTime(now) }).window;
    if (w === 'free' || w === 'same_day' || w === 'direct') {
      entry.status = 'LV';
      entry.leaveId = l.id;
      delete entry.explained;
      delete entry.arrivedAt;
      reg.version += 1;
      reg.history.push({ id: id('ah'), studentId: l.studentId, from: 'A', to: 'LV', byName: x.person.name, role: MARKER_LABELS[x.acc.role === 'principal' || x.acc.role === 'administrative_officer' ? 'office' : 'class'], at: now, kind: 'leave', reason: `Approved leave ${l.no}` });
      effects.leaveDays += 1;
      fireRegisterChanged({ db, school, year, division, register: reg, date, changes: [{ studentId: l.studentId, from: 'A', to: 'LV' }], created: false, now, today, actor });
    } else if (raiseConversion(x, l, division, date)) effects.conversions += 1;
  }
  return effects;
}

/** One correction of kind leave_conversion per locked register (it goes to the Principal, or a Trustee when the Principal decides). */
function raiseConversion(x: LeaveX, l: StudentLeaveRecord, division: DivisionRecord, date: string): boolean {
  const { db, school, now, today } = x;
  const open = db.attendanceCorrections.find((k) => k.divisionId === division.id && k.date === date && db.approvalRequests.some((r) => r.id === k.requestId && (r.status === 'Pending' || r.status === 'Info requested')));
  const line: AttendanceCorrectionLineRecord = { studentId: l.studentId, from: 'A', to: 'LV' };
  if (open) {
    if (open.kind !== 'leave_conversion') return false;
    if (!open.lines.some((e) => e.studentId === l.studentId)) open.lines.push(line);
    return true;
  }
  const st = db.students.find((s) => s.id === l.studentId);
  const corrId = id('acr');
  const label = labelOf(db, division);
  const reason = `Approved leave ${l.no} covers this day.`;
  const req = raiseRequest(
    db,
    {
      orgId: school.orgId,
      action: 'attendance_correction',
      schoolId: school.id,
      recordKind: 'attendance_correction',
      recordId: corrId,
      amount: 0,
      title: `Attendance correction, ${label}, ${dateLabel(date)}`,
      detail: `${reason}${st ? ` (${st.firstName})` : ''}`,
      maker: x.person,
      payload: { divisionId: division.id, date, leaveId: l.id },
    },
    now,
    today,
  );
  db.attendanceCorrections.push({ id: corrId, schoolId: school.id, divisionId: division.id, date, kind: 'leave_conversion', lines: [line], reason, requestId: req.id, raisedBy: x.person.id, raisedByName: x.person.name, createdAt: now, leaveId: l.id });
  logEvent('attendance_correction_requested', `${label} ${date}: leave conversion, ${l.no}`, x.person.id);
  return true;
}

/* ---------- applying and recording ---------- */

export interface NewLeave {
  studentId: string;
  from: string;
  to: string;
  reasonType: ReasonType;
  reason: string;
  files: { name: string; size: number }[];
  channel: LeaveChannel;
  receivedOn: string | null;
  requestedBy: StudentLeaveRecord['requestedBy'];
}

export interface Checked {
  st: StudentRecord;
  year: AcademicYearRecord;
  division: DivisionRecord;
  workingDays: number;
}

const field = (name: string, message: string): { fields: Record<string, string> } => ({ fields: { [name]: message } });

/** The checks every new leave passes (R24): student, year, dates, overlap and the pending limit. */
export function checkNewLeave(x: LeaveX, studentId: string, from: string, to: string): Checked {
  const { db, school, today } = x;
  const st = db.students.find((s) => s.id === studentId && s.schoolId === school.id);
  if (!st) throw new HttpError(404, 'NOT_FOUND', 'This student was not found.');
  if (st.status !== 'active' && st.status !== 'detained') throw new HttpError(409, 'STUDENT_LEFT', LEAVE_TEXT.left);
  const year = currentYear(db, school.id);
  if (!year) throw new HttpError(409, 'YEAR_CLOSED', LEAVE_TEXT.closed);
  const en = db.enrolments.find((e) => e.studentId === st.id && e.yearId === year.id);
  const division = en?.divisionId ? db.divisions.find((d) => d.id === en.divisionId) : undefined;
  if (!en || !division) throw new HttpError(409, 'NO_DIVISION', 'This child is not in a division yet.');
  const rules = rulesOf(db, school.id);
  const okShape = /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to);
  const calendarDays = okShape && to >= from ? daysBetween(from, to) + 1 : 1;
  const workingDays = okShape && to >= from ? schoolDates(db, year, from < year.start ? year.start : from, to > year.end ? year.end : to).length : 0;
  const problem = leaveDateProblem({ from, to, today, workingDays, calendarDays, rules });
  if (problem) throw new HttpError(400, problem.code, problem.message, field(problem.field, problem.message));
  if (from < year.start || to > year.end) throw new HttpError(400, 'VALIDATION_ERROR', `Choose dates inside ${year.name}.`, field(from < year.start ? 'from' : 'to', `Choose dates inside ${year.name}.`));
  const mine = db.studentLeaves.filter((l) => l.studentId === st.id && l.yearId === year.id && (l.status === 'Pending' || l.status === 'Approved'));
  if (mine.some((l) => rangesOverlap(from, to, l.from, l.to))) throw new HttpError(409, 'LEAVE_OVERLAP', LEAVE_TEXT.overlap, field('from', LEAVE_TEXT.overlap));
  if (mine.filter((l) => l.status === 'Pending').length >= LEAVE_MAX_PENDING) throw new HttpError(409, 'LEAVE_LIMIT', LEAVE_TEXT.limit);
  return { st, year, division, workingDays };
}

export function createLeave(x: LeaveX, i: NewLeave): { leave: StudentLeaveRecord; message: string } {
  const { db, school, today, now } = x;
  const { st, year, division, workingDays } = checkNewLeave(x, i.studentId, i.from, i.to);
  i.files.forEach((f, n) => {
    const p = fileProblem(f.name, f.size);
    if (p) throw new HttpError(400, 'VALIDATION_ERROR', p, field(`files.${n}`, p));
  });
  const rules = rulesOf(db, school.id);
  const seq = db.studentLeaves.filter((l) => l.schoolId === school.id && l.yearId === year.id).reduce((m, l) => Math.max(m, l.seq), 0) + 1;
  const long = isLongLeave(workingDays, rules);
  const staff = i.requestedBy.kind === 'staff';
  const l: StudentLeaveRecord = {
    id: id('lvr'),
    schoolId: school.id,
    yearId: year.id,
    seq,
    no: leaveNumber(year.start, seq),
    studentId: st.id,
    divisionId: division.id,
    kind: leaveKindOf(i.from, today),
    from: i.from,
    to: i.to,
    workingDays,
    reasonType: i.reasonType,
    reason: i.reason.trim(),
    attachments: i.files.map((f) => ({ name: f.name, size: f.size })),
    requestedBy: i.requestedBy,
    channel: i.channel,
    receivedOn: i.receivedOn,
    status: 'Pending',
    step: 'class_teacher',
    long,
    document: needsDocument(i.reasonType, workingDays) ? 'pending' : 'none',
    decisions: [],
    cancelled: null,
    effects: null,
    createdAt: now,
  };
  db.studentLeaves.push(l);
  logEvent(staff ? 'student_leave_recorded' : 'student_leave_requested', `${l.no} ${nameOf(st)} ${l.from} to ${l.to}`, x.person.id);
  const teacher = classTeacherPerson(db, division, today);
  if (!staff) {
    tellStaff(teacher, MESSAGES.leaveReceived(st.firstName, dayMonthLabel(l.from), dayMonthLabel(l.to)));
    return { leave: l, message: `Leave request ${l.no} sent to the class teacher.` };
  }
  // a leave typed by staff for the parent is Approved at once; a long one still goes to the Principal (R30)
  l.decisions.push({ step: 'class_teacher', decision: 'approved', byId: x.person.id, byName: x.person.name, at: now, note: `Recorded by ${x.person.name}` });
  if (long && x.acc.role !== 'principal') {
    l.step = 'principal';
    tellStaff(principalPersonOf(db, school.id), MESSAGES.leaveWaitingPrincipal(st.firstName));
    return { leave: l, message: `Leave ${l.no} saved. The Principal will be asked next.` };
  }
  if (long) l.decisions.push({ step: 'principal', decision: 'approved', byId: x.person.id, byName: x.person.name, at: now, note: '' });
  finishApproval(x, l, st);
  return { leave: l, message: `Leave ${l.no} saved.` };
}

function finishApproval(x: LeaveX, l: StudentLeaveRecord, st: StudentRecord): void {
  l.status = 'Approved';
  l.effects = applyApproval(x, l);
  const year = x.db.academicYears.find((y) => y.id === l.yearId);
  if (year) closeFollowupsForLeave(x.db, x.school, year, st, l, x.now, x.today);
  tellGuardian(x.db, st, l, MESSAGES.leaveApproved(st.firstName, rangeText(l)));
  logEvent('student_leave_approved', `${l.no} ${l.from} to ${l.to}`, x.person.id);
}

/* ---------- decide, cancel, document ---------- */

export function decideLeave(x: LeaveX, l: StudentLeaveRecord, decision: 'approve' | 'reject', rawNote: string | undefined): { leave: StudentLeaveRecord; message: string } {
  const { db, now } = x;
  if (l.status !== 'Pending') throw new HttpError(409, 'ALREADY_DECIDED', 'This request was already decided.');
  const state = decideState(x, l);
  if (!state.can) {
    const self = state.reason === SELF_TEXT;
    throw new HttpError(403, self ? 'SELF_APPROVAL' : 'NOT_ALLOWED', state.reason ?? 'You cannot decide this request.');
  }
  const st = db.students.find((s) => s.id === l.studentId);
  if (!st) throw new HttpError(404, 'NOT_FOUND', 'This student was not found.');
  const note = rawNote?.trim() ?? '';
  if (decision === 'reject') {
    if (note.length < 3) throw new HttpError(400, 'VALIDATION_ERROR', LEAVE_TEXT.noteRequired, field('note', LEAVE_TEXT.noteRequired));
    l.decisions.push({ step: l.step, decision: 'rejected', byId: x.person.id, byName: x.person.name, at: now, note });
    l.status = 'Rejected';
    tellGuardian(db, st, l, MESSAGES.leaveRejected(st.firstName, rangeText(l), note.replace(/[.\s]+$/, '')));
    logEvent('student_leave_rejected', `${l.no} ${note}`, x.person.id);
    return { leave: l, message: `Leave for ${st.firstName} (${rangeText(l)}) is not approved: ${note.replace(/[.\s]+$/, '')}.` };
  }
  l.decisions.push({ step: l.step, decision: 'approved', byId: x.person.id, byName: x.person.name, at: now, note });
  if (l.long && l.step === 'class_teacher') {
    if (x.acc.role === 'principal') {
      l.decisions.push({ step: 'principal', decision: 'approved', byId: x.person.id, byName: x.person.name, at: now, note: '' });
    } else {
      l.step = 'principal';
      tellStaff(principalPersonOf(db, x.school.id), MESSAGES.leaveWaitingPrincipal(st.firstName));
      tellGuardian(db, st, l, MESSAGES.leaveWaitingPrincipal(st.firstName));
      logEvent('student_leave_step_approved', `${l.no} waits for the Principal`, x.person.id);
      return { leave: l, message: `Approved. Leave ${l.no} is waiting for the Principal.` };
    }
  }
  finishApproval(x, l, st);
  return { leave: l, message: `Leave for ${st.firstName} (${rangeText(l)}) is approved.` };
}

export function cancelLeave(x: LeaveX, l: StudentLeaveRecord, note: string): StudentLeaveRecord {
  if (l.status === 'Cancelled') throw new HttpError(409, 'ALREADY_DECIDED', 'This request was already cancelled.');
  if (l.status === 'Rejected') throw new HttpError(409, 'ALREADY_DECIDED', 'This request was already decided.');
  if (!canCancelLeave(l, x.today)) throw new HttpError(409, 'LEAVE_STARTED', 'A leave that has started cannot be cancelled.');
  l.status = 'Cancelled';
  l.cancelled = { byName: x.person.name, at: x.now, note };
  logEvent('student_leave_cancelled', `${l.no} ${note}`, x.person.id);
  return l;
}

export function markDocument(x: LeaveX, l: StudentLeaveRecord): StudentLeaveRecord {
  if (l.document !== 'pending') throw new HttpError(409, 'NOT_PENDING', 'No certificate is waiting for this leave.');
  l.document = 'received';
  logEvent('student_leave_document_received', l.no, x.person.id);
  return l;
}

/* ---------- the parent ---------- */

export function parentLeaveDto(db: MockDb, l: StudentLeaveRecord, today: string): ParentLeaveDto {
  const st = db.students.find((s) => s.id === l.studentId);
  const rejected = [...l.decisions].reverse().find((e) => e.decision === 'rejected');
  return {
    id: l.id,
    no: l.no,
    studentId: l.studentId,
    studentName: st ? nameOf(st) : l.studentId,
    rangeText: rangeText(l),
    workingDays: l.workingDays,
    reasonTypeLabel: REASON_TYPE_LABELS[l.reasonType],
    status: l.status,
    statusText: statusTextOf(l, today),
    explanation: l.kind === 'after',
    note: l.status === 'Rejected' && rejected ? rejected.note : null,
    documentHint: l.document === 'pending' && l.status !== 'Rejected' && l.status !== 'Cancelled' ? DOCUMENT_HINT : null,
    createdText: stamp(l.createdAt),
    canCancel: canCancelLeave(l, today),
  };
}

/* ---------- the student tab (B7) ---------- */

/** The child's leave, open follow-up and explained days for the roles that may read them (empty for counts-only roles). */
export function studentExtras(x: LeaveX, st: StudentRecord, divisionId: string | null): Pick<StudentAttendanceDto, 'leaves' | 'followup' | 'explainedDays'> {
  const { db, acc } = x;
  const d = divisionId ? db.divisions.find((v) => v.id === divisionId) : undefined;
  const cls = d ? classOf(db, d) : undefined;
  const reads = !acc.countsOnly && !acc.studentCountsOnly && (acc.readAll || acc.markAll || (!!divisionId && acc.own.has(divisionId)) || (!!acc.scope && !!cls && scopeCovers(acc.scope, cls.key)));
  if (!reads) return { leaves: [], followup: null, explainedDays: [] };
  const leaves = db.studentLeaves
    .filter((l) => l.studentId === st.id)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((l) => ({ id: l.id, no: l.no, rangeText: rangeText(l), workingDays: l.workingDays, reasonTypeLabel: REASON_TYPE_LABELS[l.reasonType], status: l.status as string, statusText: statusTextOf(l, x.today) }));
  const open = db.attendanceFollowups.find((f) => f.studentId === st.id && f.status !== 'closed');
  const explainedDays: StudentAttendanceDto['explainedDays'] = [];
  for (const reg of db.attendanceRegisters) {
    const e = reg.entries.find((v) => v.studentId === st.id && v.explained && v.leaveId);
    const l = e?.leaveId ? db.studentLeaves.find((v) => v.id === e.leaveId) : undefined;
    if (e && l) explainedDays.push({ date: reg.date, dateText: dateLabel(reg.date), reasonTypeLabel: REASON_TYPE_LABELS[l.reasonType], documentLabel: DOCUMENT_LABELS[l.document], leaveNo: l.no });
  }
  explainedDays.sort((a, b) => a.date.localeCompare(b.date));
  return {
    leaves,
    followup: open ? { id: open.id, levelLabel: LEVEL_LABELS[open.level], sinceText: dateLabel(open.since), days: open.days, statusLabel: FOLLOWUP_LABELS[open.status] } : null,
    explainedDays,
  };
}
