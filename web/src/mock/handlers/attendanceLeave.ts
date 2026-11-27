import type { CancelLeaveInput, DecideLeaveResultDto, FollowupDto, LeaveDto, LowExportDto, ParentLeaveResultDto } from '@/api/dto/attendanceLeave';
import { dateLabel } from '@/domain/attendance';
import { FOLLOWUP_STATUSES, isLongLeave, leaveKindOf, type FollowupStatus } from '@/domain/attendanceLeave';
import { cancelLeaveSchema, closeFollowupSchema, decideLeaveSchema, leavePreviewSchema, logCallSchema, parentLeaveSchema, recordLeaveSchema } from '@/lib/validationLeaveStudent';
import { attendanceAccess, rulesOf, type AttAccess } from '../attendanceService';
import { alertsDto, canOpenAlerts, canOpenLow, lowDto, lowRows, sendAlertsNow, type AlertX } from '../attendanceAlertService';
import { classTeacherPerson, guardiansOf, tellStaff } from '../attendanceNotify';
import {
  canOpenLeaves,
  canRecordFor,
  canSeeLeave,
  cancelLeave,
  checkNewLeave,
  createLeave,
  decideLeave,
  leaveDto,
  leaveListDto,
  markDocument,
  parentLeaveDto,
  previewLeave,
  previewOfLeave,
  recordReasonOf,
  searchStudents,
  type LeaveX,
} from '../attendanceLeaveService';
import { parentAttendanceDto, parentCalendarDto, parentLeavesDto } from '../attendanceParentService';
import { getDb, type MockDb, type PersonRecord, type SchoolRecord, type StudentLeaveRecord, type StudentRecord } from '../db';
import { canOpenFollowups, canSeeFollowup, closeByHand, followupDto, followupsDto, logCall, type FollowX } from '../followupService';
import { forbidden, HttpError, notFound } from '../http';
import { childrenOfParent } from '../onlineService';
import { requireSession, route, type RequestCtx } from '../server';
import { logEvent, sendMessage } from '../services';
import { schoolLock } from './academicYears';
import { validate } from './auth';
import { caller, findSchool, type Caller } from './schools';

/**
 * Flow 13c routes: student leave (staff and parent), follow-ups, absent alerts, low attendance and the parent's attendance pages.
 * Screen docs c1 to c8; contract src/api/dto/attendanceLeave.ts. Rules and records are in the *Service files.
 */

interface Ctx {
  c: Caller;
  s: SchoolRecord;
  acc: AttAccess;
  x: LeaveX & FollowX & AlertX;
}

function open(ctx: RequestCtx): Ctx {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const acc = attendanceAccess(c, s);
  return { c, s, acc, x: { db: c.db, school: s, person: c.person, acc, today: c.today, now: ctx.now } };
}

function guard(c: Caller, s: SchoolRecord): void {
  const lock = schoolLock(c, s);
  if (lock) throw forbidden(lock.code, lock.message);
}

const leaveOf = (x: Ctx, lid: string | undefined): StudentLeaveRecord => {
  const l = x.c.db.studentLeaves.find((v) => v.id === lid && v.schoolId === x.s.id);
  if (!l || !canSeeLeave(x.x, l)) throw notFound('This leave request was not found.');
  return l;
};

const NO_LEAVE_PAGE = 'Your role cannot open leave requests.';
const isDate = (v: string | undefined): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

/* ---------- leave: staff ---------- */

route('GET', '/schools/:id/attendance/leaves', (ctx) => {
  const x = open(ctx);
  if (!canOpenLeaves(x.acc)) throw forbidden('NOT_ALLOWED', NO_LEAVE_PAGE);
  const t = ctx.query.tab;
  const tab = t === 'decided' || t === 'past' ? t : 'pending';
  return leaveListDto(x.x, tab, ctx.query.divisionId || undefined);
});

route('GET', '/schools/:id/attendance/leave-students', (ctx) => {
  const x = open(ctx);
  if (recordReasonOf(x.acc)) throw forbidden('NOT_ALLOWED', recordReasonOf(x.acc) ?? NO_LEAVE_PAGE);
  return { items: searchStudents(x.x, ctx.query.q ?? '') };
});

route('GET', '/schools/:id/attendance/leaves/:lid', (ctx) => {
  const x = open(ctx);
  return leaveDto(x.x, leaveOf(x, ctx.params.lid)) satisfies LeaveDto;
});

route('GET', '/schools/:id/attendance/leaves/:lid/preview', (ctx) => {
  const x = open(ctx);
  return previewOfLeave(x.x, leaveOf(x, ctx.params.lid));
});

route('POST', '/schools/:id/attendance/leaves/:lid/decision', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  const l = leaveOf(x, ctx.params.lid);
  const body = validate(decideLeaveSchema, ctx.body);
  const r = decideLeave(x.x, l, body.decision, body.note);
  return { leave: leaveDto(x.x, r.leave), message: r.message } satisfies DecideLeaveResultDto;
});

route('POST', '/schools/:id/attendance/leaves/:lid/document', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  const l = leaveOf(x, ctx.params.lid);
  if (!canRecordFor(x.acc, l.divisionId)) throw forbidden('NOT_ALLOWED', 'Only the class teacher, the Administrative Officer and the Principal can do this.');
  return leaveDto(x.x, markDocument(x.x, l));
});

route('POST', '/schools/:id/attendance/leaves/:lid/cancel', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  const l = leaveOf(x, ctx.params.lid);
  if (!canRecordFor(x.acc, l.divisionId)) throw forbidden('NOT_ALLOWED', 'Only the class teacher, the Administrative Officer and the Principal can cancel leave.');
  const body: CancelLeaveInput = validate(cancelLeaveSchema, ctx.body);
  const r = cancelLeave(x.x, l, body.note);
  const st = x.c.db.students.find((v) => v.id === r.studentId);
  const pg = st ? guardiansOf(x.c.db, st).find((v) => v.primary) : undefined;
  if (st && pg?.mobile) sendMessage('sms', pg.mobile, `Leave ${r.no} for ${st.firstName} is cancelled by the school.`);
  return leaveDto(x.x, r);
});

route('POST', '/schools/:id/attendance/leave-preview', (ctx) => {
  const x = open(ctx);
  if (recordReasonOf(x.acc)) throw forbidden('NOT_ALLOWED', recordReasonOf(x.acc) ?? NO_LEAVE_PAGE);
  const body = validate(leavePreviewSchema, ctx.body);
  const ck = checkNewLeave(x.x, body.studentId, body.from, body.to);
  if (!canRecordFor(x.acc, ck.division.id)) throw forbidden('NOT_ALLOWED', 'You cannot record leave for this child.');
  const long = isLongLeave(ck.workingDays, rulesOf(x.c.db, x.s.id));
  return previewLeave(x.x, { studentId: ck.st.id, divisionId: ck.division.id, kind: leaveKindOf(body.from, x.c.today), from: body.from, to: body.to }, long && x.acc.role !== 'principal');
});

route('POST', '/schools/:id/attendance/leaves', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  if (recordReasonOf(x.acc)) throw forbidden('NOT_ALLOWED', recordReasonOf(x.acc) ?? NO_LEAVE_PAGE);
  const body = validate(recordLeaveSchema, ctx.body);
  if (body.receivedOn > x.c.today) throw new HttpError(400, 'VALIDATION_ERROR', 'The date cannot be in the future.', { fields: { receivedOn: 'The date cannot be in the future.' } });
  const ck = checkNewLeave(x.x, body.studentId, body.from, body.to);
  if (!canRecordFor(x.acc, ck.division.id)) throw forbidden('NOT_ALLOWED', 'You cannot record leave for this child.');
  const r = createLeave(x.x, {
    studentId: body.studentId,
    from: body.from,
    to: body.to,
    reasonType: body.reasonType,
    reason: body.reason,
    files: body.files,
    channel: body.channel,
    receivedOn: body.receivedOn,
    requestedBy: { kind: 'staff', id: x.c.person.id, name: x.c.person.name, relation: 'Staff' },
  });
  return { leave: leaveDto(x.x, r.leave), message: r.message } satisfies DecideLeaveResultDto;
});

/* ---------- follow-ups ---------- */

const followupOf = (x: Ctx, fid: string | undefined) => {
  const f = x.c.db.attendanceFollowups.find((v) => v.id === fid && v.schoolId === x.s.id);
  if (!f || !canSeeFollowup(x.x, f)) throw notFound('This follow-up was not found.');
  return f;
};

route('GET', '/schools/:id/attendance/followups', (ctx) => {
  const x = open(ctx);
  if (!canOpenFollowups(x.acc)) throw forbidden('NOT_ALLOWED', 'Your role cannot open follow-ups.');
  const st = ctx.query.status as FollowupStatus | undefined;
  return followupsDto(x.x, st && (FOLLOWUP_STATUSES as readonly string[]).includes(st) ? st : undefined, ctx.query.divisionId || undefined);
});

route('POST', '/schools/:id/attendance/followups/:fid/notes', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  const f = followupOf(x, ctx.params.fid);
  const body = validate(logCallSchema, ctx.body);
  return followupDto(x.x, logCall(x.x, f, body.text, body.outcome)) satisfies FollowupDto;
});

route('POST', '/schools/:id/attendance/followups/:fid/close', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  const f = followupOf(x, ctx.params.fid);
  const body = validate(closeFollowupSchema, ctx.body);
  return followupDto(x.x, closeByHand(x.x, f, body.reason)) satisfies FollowupDto;
});

/* ---------- absent alerts ---------- */

route('GET', '/schools/:id/attendance/alerts', (ctx) => {
  const x = open(ctx);
  if (!canOpenAlerts(x.acc)) throw forbidden('NOT_ALLOWED', 'Your role cannot open absent alerts.');
  const date = isDate(ctx.query.date) ? ctx.query.date : x.c.today;
  if (date > x.c.today) throw new HttpError(400, 'FUTURE_DATE', 'You cannot look at a future date.', { fields: { date: 'You cannot look at a future date.' } });
  return alertsDto(x.x, date);
});

route('POST', '/schools/:id/attendance/alerts/send-now', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  if (!canOpenAlerts(x.acc)) throw forbidden('NOT_ALLOWED', 'Your role cannot open absent alerts.');
  return sendAlertsNow(x.x);
});

/* ---------- low attendance ---------- */

route('GET', '/schools/:id/attendance/low', (ctx) => {
  const x = open(ctx);
  if (!canOpenLow(x.acc)) throw forbidden('NOT_ALLOWED', 'Your role cannot open low attendance.');
  return lowDto(x.x, ctx.query.classId || undefined, ctx.query.divisionId || undefined);
});

route('POST', '/schools/:id/attendance/low/export', (ctx) => {
  const x = open(ctx);
  if (!canOpenLow(x.acc) || x.acc.kind !== 'school') throw forbidden('NOT_ALLOWED', 'Your role cannot export the shortage worksheet.');
  const body = (ctx.body ?? {}) as { classId?: string; divisionId?: string };
  const { rows } = lowRows(x.x, body.classId || undefined, body.divisionId || undefined);
  logEvent('attendance_low_exported', `${rows.length} row(s), by ${x.c.person.name}`, x.c.person.id);
  return { fileName: `shortage-worksheet-${x.c.today}.csv`, rows } satisfies LowExportDto;
});

/* ---------- the parent ---------- */

interface ParentCtx {
  db: MockDb;
  person: PersonRecord;
  school: SchoolRecord;
  children: StudentRecord[];
  today: string;
  now: number;
}

function parentOpen(ctx: RequestCtx): ParentCtx {
  const { session, person } = requireSession(ctx);
  const db = getDb();
  const a = db.assignments.find((x) => x.id === session.activeWorkspaceId);
  if (!a || a.kind !== 'parent' || !a.schoolId) throw forbidden('NOT_PARENT', 'Open a Parent workspace to do this.');
  const school = db.schools.find((s) => s.id === a.schoolId && s.orgId === a.orgId);
  if (!school) throw notFound('This school was not found.');
  const today = new Date(ctx.now + 5.5 * 3_600_000).toISOString().slice(0, 10);
  return { db, person, school, children: childrenOfParent(db, school, person.mobile, a.studentId), today, now: ctx.now };
}

/** A parent acts as a guardian: no staff access, so the leave rules see an empty role. */
const parentX = (p: ParentCtx): LeaveX => ({
  db: p.db,
  school: p.school,
  person: p.person,
  acc: { kind: 'school', role: 'parent', staffId: null, markAll: false, readAll: false, scope: null, own: new Map(), countsOnly: false, studentCountsOnly: false },
  today: p.today,
  now: p.now,
});

route('GET', '/parent/attendance', (ctx) => {
  const p = parentOpen(ctx);
  return parentAttendanceDto(p.db, p.school, p.children, p.today);
});

route('GET', '/parent/attendance/calendar', (ctx) => {
  const p = parentOpen(ctx);
  const st = p.children.find((c) => c.id === ctx.query.studentId);
  if (!st) throw notFound('This student was not found.');
  return parentCalendarDto(p.db, p.school, st, ctx.query.month, p.today);
});

route('GET', '/parent/leaves', (ctx) => {
  const p = parentOpen(ctx);
  return parentLeavesDto(p.db, p.school, p.children, p.today);
});

route('POST', '/parent/leaves', (ctx) => {
  const p = parentOpen(ctx);
  const body = validate(parentLeaveSchema, ctx.body);
  const st = p.children.find((c) => c.id === body.studentId);
  if (!st) throw notFound('This student was not found.');
  const g = guardiansOf(p.db, st).find((v) => v.mobile === p.person.mobile);
  const r = createLeave(parentX(p), {
    studentId: st.id,
    from: body.from,
    to: body.to,
    reasonType: body.reasonType,
    reason: body.reason,
    files: body.files,
    channel: 'app',
    receivedOn: null,
    requestedBy: { kind: 'guardian', id: g?.id ?? '', name: g?.name ?? p.person.name, relation: g?.relation ?? 'Guardian' },
  });
  return { leave: parentLeaveDto(p.db, r.leave, p.today), message: r.message } satisfies ParentLeaveResultDto;
});

route('POST', '/parent/leaves/:lid/cancel', (ctx) => {
  const p = parentOpen(ctx);
  const ids = new Set(p.children.map((c) => c.id));
  const l = p.db.studentLeaves.find((v) => v.id === ctx.params.lid && v.schoolId === p.school.id && ids.has(v.studentId));
  if (!l) throw notFound('This leave request was not found.');
  const r = cancelLeave(parentX(p), l, 'Cancelled by the parent');
  const d = p.db.divisions.find((v) => v.id === r.divisionId);
  const st = p.db.students.find((v) => v.id === r.studentId);
  if (d && st) tellStaff(classTeacherPerson(p.db, d, p.today), `Leave ${r.no} for ${st.firstName} (${dateLabel(r.from)}) was cancelled by the parent.`);
  return { leave: parentLeaveDto(p.db, r, p.today), message: `Leave ${r.no} cancelled.` } satisfies ParentLeaveResultDto;
});
