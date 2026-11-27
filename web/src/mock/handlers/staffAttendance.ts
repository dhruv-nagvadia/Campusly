import type {
  BlockerItemDto,
  BlockersDto,
  DeviceDto,
  DevicesDto,
  DeviceUserDto,
  ImportCheckDto,
  ImportResultDto,
  ImportSampleDto,
  LateWaiverCheckDto,
  MonthActionResultDto,
  MonthExportDto,
  MonthRowDto,
  MonthsDto,
  MyAttendanceDto,
  MyDayDto,
  MyTotalsDto,
  OfflinePunchResultDto,
  PunchCardDto,
  PunchImportDto,
  PunchResultDto,
  RegRowDto,
  RegularisationResultDto,
  ReviewDto,
  SettingsDto,
  ShiftDto,
  ShiftsDto,
  StaffAttCan,
  StaffAttHomeDto,
  TodayDto,
  TodayKind,
  TodayRowDto,
  TodayTilesDto,
  UnmappedDto,
} from '@/api/dto/staffAttendance';
import { eachDate } from '@/domain/academic';
import { dateText } from '@/domain/leave';
import {
  autoLockDate,
  BLOCKER_LABELS,
  lateRuleProblems,
  minText,
  monthFirst,
  monthLabel,
  monthLast,
  monthOf,
  MONTH_LOCKED_TEXT,
  nextMonth,
  outsideShiftWindow,
  parseDeviceCsv,
  prevMonth,
  regProblem,
  REG_REASON_MIN,
  settingsProblems,
  shiftProblems,
  STARTER_NOTE,
  toMin,
  type BlockerKind,
  type DayStatus,
  type SettingsFacts,
} from '@/domain/staffAttendance';
import {
  deviceSchema,
  importSchema,
  keepOpenSchema,
  manualPunchSchema,
  mapDeviceUserSchema,
  markAbsentSchema,
  monthExportSchema,
  offlinePunchSchema,
  punchReviewSchema,
  punchSchema,
  regularisationSchema,
  reopenSchema,
  settingsSchema,
  shiftSchema,
  undoAbsentSchema,
  waiverCheckSchema,
  waiverSchema,
} from '@/lib/validationStaffAtt';
import { id } from '@/lib/ids';
import type { MockDb, RegularisationRecord, SchoolRecord, StaffRecord } from '../db';
import { raiseRequest } from '../approvalService';
import { categoryOf, personOf, staffName } from '../leaveService';
import {
  afterChange,
  assertOpen,
  blockerCounts,
  blockersOf,
  calendarCode,
  calendarKind,
  ensureStaffAtt,
  evalDay,
  expectedOn,
  hrPeople,
  indexPunches,
  lateMarksIn,
  monthEvals,
  monthOfRecord,
  payrollCsv,
  punchesOn,
  raiseRegularisation,
  recordPunch,
  regRequestNo,
  registerCsv,
  selfPunch,
  sendOffline,
  settingsOf,
  shiftFor,
  sourceLabelOf,
  staffOf,
  staffOfSchool,
  statusText,
  syncLateRule,
  tell,
  totalsOf,
  usedRegularisations,
  waivedKeys,
  type DayEval,
  type SaX,
} from '../staffAttendanceService';
import { lockedOn, monthRecordOf } from '../staffMonth';
import { catchUpStaffAttendance } from '../staffAttendanceSeed';
import { departmentOfId, designationOf } from '../staffService';
import { HttpError, forbidden, notFound } from '../http';
import { route, type RequestCtx } from '../server';
import { logEvent } from '../services';
import { schoolLock } from './academicYears';
import { validate } from './auth';
import { caller, findSchool, type Caller } from './schools';

/**
 * Flow 13d routes: My attendance and the punch, Today and what HR does on it, shifts and settings, devices and the CSV import, months.
 * Contract: src/api/dto/staffAttendance.ts. Brief: docs/flows/13-attendance-leave-proxy/0-requirements-staff-leave-proxy.md sections 4D, 4E.
 */

const PAGE = 25;
const READ_ROLES = ['hr_executive', 'principal', 'vice_principal', 'administrative_officer'];
const SETTINGS_ROLES = ['hr_executive', 'administrative_officer'];
const NO_READ = 'Your role cannot open staff attendance.';
const NO_MANAGE = 'Only the HR Executive can do this.';
const NO_SETTINGS = 'Only the HR Executive and the Administrative Officer can change this.';
const NO_STAFF = 'You have no staff record in this school.';

interface Ctx {
  c: Caller;
  s: SchoolRecord;
  staff: StaffRecord | undefined;
  can: StaffAttCan;
  x: SaX;
}

function open(ctx: RequestCtx): Ctx {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  ensureStaffAtt(c.db, s, c.today);
  catchUpStaffAttendance({ db: c.db, school: s, now: ctx.now, today: c.today });
  const role = c.kind === 'school' ? c.assignment.roleKey : '';
  const staff = c.kind === 'school' ? staffOf(c.db, c.person.id, s.id) : undefined;
  const can: StaffAttCan = {
    self: !!staff && staff.status !== 'left',
    readAll: READ_ROLES.includes(role) || c.kind === 'trust',
    manage: role === 'hr_executive',
    settings: SETTINGS_ROLES.includes(role),
  };
  return { c, s, staff, can, x: { db: c.db, school: s, now: ctx.now, today: c.today } };
}

function guard(c: Caller, s: SchoolRecord): void {
  const lock = schoolLock(c, s);
  if (lock) throw forbidden(lock.code, lock.message);
}

const needRead = (x: Ctx): void => {
  if (!x.can.readAll) throw forbidden('NOT_ALLOWED', NO_READ);
};
const needManage = (x: Ctx): void => {
  if (x.c.kind === 'trust') throw forbidden('READ_ONLY', NO_MANAGE);
  if (!x.can.manage) throw forbidden('NOT_ALLOWED', NO_MANAGE);
};
const needSettings = (x: Ctx): void => {
  if (x.c.kind === 'trust') throw forbidden('READ_ONLY', NO_SETTINGS);
  if (!x.can.settings) throw forbidden('NOT_ALLOWED', NO_SETTINGS);
};
const needStaff = (x: Ctx): StaffRecord => {
  if (!x.staff || x.staff.status === 'left') throw forbidden('NO_STAFF', NO_STAFF);
  return x.staff;
};

const fieldsError = (fields: Record<string, string>): HttpError => new HttpError(400, 'VALIDATION_ERROR', Object.values(fields)[0] ?? 'Check the highlighted fields.', { fields });
const timeText = (m: number | null): string | null => (m === null ? null : minText(m));

/* ---------- the punch card and the month of a person ---------- */

function cardOf(x: Ctx, st: StaffRecord): PunchCardDto {
  const { db } = x.c;
  const set = settingsOf(db, x.s, x.c.today);
  const ix = indexPunches(db, x.s.id, x.c.today, x.c.today, st.id);
  const e = evalDay(x.x, ix, waivedKeys(db, x.s.id), st, x.c.today);
  const cat = categoryOf(db, st);
  let blocked: string | null = null;
  if (st.status === 'left' || !expectedOn(st, x.c.today)) blocked = 'You are not on the staff list for today.';
  else if (!set.facts.appPunch[cat]) blocked = "Your attendance comes from the school's device.";
  else if (lockedOn(db, x.s.id, x.c.today, x.c.today, set.facts.closeCutoffDay)) blocked = MONTH_LOCKED_TEXT(monthOf(x.c.today));
  else if (!e.shift) blocked = 'No shift is set for you yet. Ask HR.';
  const mine = e.punches.filter((p) => p.review !== 'rejected');
  let dayNote: string | null = null;
  if (e.kind === 'off' || e.kind === 'holiday') dayNote = `Today is ${e.note ?? 'a day off'}. A punch is kept as work on a holiday.`;
  else if (e.res.status === 'On leave') dayNote = `You are on leave today${e.leaveCode ? ` (${e.leaveCode})` : ''}.`;
  else if (e.res.status === 'On duty') dayNote = 'You are on duty today.';
  else if (e.kind === 'before') dayNote = 'Attendance is not kept yet.';
  return {
    date: x.c.today,
    dateText: dateText(x.c.today),
    shiftName: e.shift?.name ?? null,
    shiftText: e.shift ? `${e.shift.facts.reportTime} to ${e.shift.facts.endTime}` : null,
    appPunch: set.facts.appPunch[cat],
    blocked,
    dayNote,
    inTime: timeText(e.res.inMin),
    outTime: timeText(e.res.outMin),
    status: e.res.status,
    statusText: statusText(e),
    lateMin: e.res.lateMin,
    flags: e.res.flags,
    canPunchIn: !blocked && mine.length === 0 && e.kind !== 'before',
    canPunchOut: !blocked && mine.length >= 1 && e.kind !== 'before',
  };
}

function regRow(db: MockDb, r: RegularisationRecord): RegRowDto {
  const st = db.staff.find((s) => s.id === r.staffId);
  return { id: r.id, date: r.date, dateText: dateText(r.date), inTime: r.inTime, outTime: r.outTime, reason: r.reason, status: r.status, requestNo: regRequestNo(db, r), staffName: st ? staffName(db, st) : r.staffId };
}

function myDto(x: Ctx, st: StaffRecord | undefined, monthParam: string | undefined): MyAttendanceDto {
  const { db } = x.c;
  const set = settingsOf(db, x.s, x.c.today);
  const thisMonth = monthOf(x.c.today);
  const firstMonth = monthOf(set.startsOn) < thisMonth ? monthOf(set.startsOn) : thisMonth;
  let month = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : thisMonth;
  if (month < firstMonth) month = firstMonth;
  if (month > thisMonth) month = thisMonth;
  const empty: MyTotalsDto = { present: 0, late: 0, halfDay: 0, absent: 0, notPunched: 0, leave: [], lwp: 0, onDuty: 0, lateMarks: 0, lateDeductions: 0 };
  const campusSet = set.saved || set.facts.lat !== 0;
  if (!st) {
    return { staff: null, today: null, month, monthText: monthLabel(month), prev: null, next: null, firstWeekday: 0, days: [], totals: empty, locked: false, startsOn: set.startsOn, regs: { used: 0, limit: set.facts.regLimit, windowDays: set.facts.regWindowDays }, requests: [], campusSet };
  }
  const ix = indexPunches(db, x.s.id, monthFirst(month), monthLast(month), st.id);
  const waived = waivedKeys(db, x.s.id);
  const evs = monthEvals(x.x, ix, waived, st, month);
  const regs = db.regularisations.filter((r) => r.staffId === st.id);
  const days: MyDayDto[] = evs.map((e) => {
    const reg = regs.filter((r) => r.date === e.date).sort((a, b) => b.createdAt - a.createdAt)[0];
    const eligible = e.res.status === 'Not punched' || e.res.status === 'Absent' || e.res.flags.includes('Out missing');
    const problem = regProblem({ date: e.date, today: x.c.today, windowDays: set.facts.regWindowDays, usedThisMonth: usedRegularisations(db, st.id, monthOf(e.date)), limit: set.facts.regLimit, locked: lockedOn(db, x.s.id, e.date, x.c.today, set.facts.closeCutoffDay), inTime: '09:00', outTime: null, working: e.kind === 'working' });
    const kind: MyDayDto['kind'] = e.kind === 'none' ? 'before' : e.kind;
    return {
      date: e.date,
      day: Number(e.date.slice(8)),
      kind,
      note: e.note,
      status: e.res.status,
      code: calendarCode(e),
      statusText: statusText(e),
      inTime: timeText(e.res.inMin),
      outTime: timeText(e.res.outMin),
      hours: e.res.hours,
      lateMin: e.res.lateMin,
      leaveCode: e.leaveCode,
      flags: e.res.flags,
      canRegularise: eligible && !problem && !regs.some((r) => r.date === e.date && r.status === 'Pending'),
      regularisation: reg && reg.status !== 'Withdrawn' ? reg.status : null,
    };
  });
  const t = totalsOf(x.x, st, month, evs);
  const first = monthFirst(month);
  return {
    staff: { id: st.id, name: staffName(db, st), designation: designationOf(db, st)?.name ?? '', department: departmentOfId(db, st.departmentId)?.name ?? '' },
    today: cardOf(x, st),
    month,
    monthText: monthLabel(month),
    prev: month > firstMonth ? prevMonth(month) : null,
    next: month < thisMonth ? nextMonth(month) : null,
    firstWeekday: new Date(`${first}T00:00:00Z`).getUTCDay(),
    days,
    totals: { present: t.present, late: t.late, halfDay: t.halfDay, absent: t.absent, notPunched: t.notPunched, leave: [...t.leave.entries()].map(([code, d]) => ({ code, days: d })), lwp: t.lwp, onDuty: t.onDuty, lateMarks: t.lateMarks, lateDeductions: t.lateDeductions },
    locked: lockedOn(db, x.s.id, monthLast(month), x.c.today, set.facts.closeCutoffDay),
    startsOn: set.startsOn,
    regs: { used: usedRegularisations(db, st.id, month), limit: set.facts.regLimit, windowDays: set.facts.regWindowDays },
    requests: regs.sort((a, b) => b.createdAt - a.createdAt).slice(0, 10).map((r) => regRow(db, r)),
    campusSet,
  };
}

route('GET', '/schools/:id/staff-attendance/me', (ctx) => {
  const x = open(ctx);
  const st = x.staff && x.staff.status !== 'left' ? x.staff : undefined;
  return myDto(x, st, ctx.query.month);
});

route('POST', '/schools/:id/staff-attendance/me/punch', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  const st = needStaff(x);
  const b = validate(punchSchema, ctx.body);
  const r = selfPunch(x.x, st, { action: b.action, phone: b.phone.distanceM === undefined ? { location: b.phone.location } : { location: b.phone.location, distanceM: b.phone.distanceM }, phoneTime: b.phoneTime, confirm: !!b.confirm });
  const out: PunchResultDto = { message: r.message, today: cardOf(x, st), needsReview: r.needsReview };
  return out;
});

route('POST', '/schools/:id/staff-attendance/me/punch/offline', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  const st = needStaff(x);
  const b = validate(offlinePunchSchema, ctx.body);
  const r = sendOffline(x.x, st, b.punches.map((p) => ({ at: p.at, skewMin: p.skewMin, direction: p.direction, phone: p.phone.distanceM === undefined ? { location: p.phone.location } : { location: p.phone.location, distanceM: p.phone.distanceM } })));
  const parts = [`${r.saved} saved`];
  if (r.duplicates > 0) parts.push(`${r.duplicates} already there`);
  if (r.needsReview > 0) parts.push(`${r.needsReview} waiting for HR`);
  if (r.rejected > 0) parts.push(`${r.rejected} not accepted`);
  const out: OfflinePunchResultDto = { message: `Punches sent: ${parts.join(', ')}.`, ...r, today: cardOf(x, st) };
  return out;
});

route('POST', '/schools/:id/staff-attendance/me/regularisations', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  const st = needStaff(x);
  const b = validate(regularisationSchema, ctx.body);
  const rec = raiseRegularisation(x.x, st, x.c.person, { date: b.date, inTime: b.inTime ?? null, outTime: b.outTime ?? null, reason: b.reason });
  const out: RegularisationResultDto = { message: `Missed punch for ${dateText(b.date)} sent as ${regRequestNo(x.c.db, rec)}.`, request: regRow(x.c.db, rec) };
  return out;
});

/* ---------- Today (screen 9) ---------- */

const emptyTiles = (): TodayTilesDto => ({ total: 0, present: 0, late: 0, halfDay: 0, onLeave: 0, leavePending: 0, notPunched: 0, notYet: 0, absent: 0, onDuty: 0, noShift: 0 });

function todayRows(x: Ctx, date: string): { rows: TodayRowDto[]; tiles: TodayTilesDto; evs: Map<string, DayEval> } {
  const { db } = x.c;
  const ix = indexPunches(db, x.s.id, date, date);
  const waived = waivedKeys(db, x.s.id);
  const tiles = emptyTiles();
  const rows: TodayRowDto[] = [];
  const evs = new Map<string, DayEval>();
  for (const st of staffOfSchool(db, x.s.id).sort((a, b) => staffName(db, a).localeCompare(staffName(db, b)))) {
    const e = evalDay(x.x, ix, waived, st, date);
    evs.set(st.id, e);
    if (e.kind === 'none' || e.kind === 'before') continue;
    const s = e.res.status;
    if (e.kind === 'working' || s) tiles.total += 1;
    if (s === 'Present') tiles.present += 1;
    else if (s === 'Late') {
      tiles.present += 1;
      tiles.late += 1;
    } else if (s === 'Half day') {
      tiles.present += 1;
      tiles.halfDay += 1;
    } else if (s === 'On leave') tiles.onLeave += 1;
    else if (s === 'Leave pending') tiles.leavePending += 1;
    else if (s === 'Not punched') tiles.notPunched += 1;
    else if (s === 'Not yet') tiles.notYet += 1;
    else if (s === 'Absent') tiles.absent += 1;
    else if (s === 'On duty') tiles.onDuty += 1;
    else if (s === 'No shift') tiles.noShift += 1;
    rows.push({
      staffId: st.id,
      name: staffName(db, st),
      code: st.id,
      designation: designationOf(db, st)?.name ?? '',
      department: departmentOfId(db, st.departmentId)?.name ?? '',
      shiftName: e.shift?.name ?? null,
      inTime: timeText(e.res.inMin),
      outTime: timeText(e.res.outMin),
      source: sourceLabelOf(e),
      status: s,
      statusText: statusText(e),
      flags: e.res.flags,
      absentMarked: e.absentMarked,
      reviewCount: e.reviewCount,
    });
  }
  return { rows, tiles, evs };
}

const kindOfDate = (db: MockDb, x: Ctx, date: string, startsOn: string): TodayKind => {
  if (date < startsOn) return 'before';
  if (date > x.c.today) return 'future';
  const k = calendarKind(db, x.s.id, date);
  return k.kind === 'off' ? 'off' : k.kind === 'holiday' ? 'holiday' : 'working';
};

function reviewCountOf(db: MockDb, schoolId: string): number {
  return db.staffPunches.filter((p) => p.schoolId === schoolId && p.review === 'needs_review').length;
}
function unmappedCountOf(db: MockDb, schoolId: string): number {
  return new Set(db.staffPunches.filter((p) => p.schoolId === schoolId && p.staffId === null).map((p) => `${p.deviceId}|${p.deviceUserId}`)).size;
}

route('GET', '/schools/:id/staff-attendance/today', (ctx) => {
  const x = open(ctx);
  needRead(x);
  const set = settingsOf(x.c.db, x.s, x.c.today);
  const date = ctx.query.date && /^\d{4}-\d{2}-\d{2}$/.test(ctx.query.date) ? ctx.query.date : x.c.today;
  const { rows, tiles } = todayRows(x, date);
  const q = (ctx.query.q ?? '').trim().toLowerCase();
  const status = ctx.query.status ?? 'all';
  const dept = ctx.query.departmentId ?? '';
  const filtered = rows.filter((r) => {
    if (q && !r.name.toLowerCase().includes(q) && !r.code.toLowerCase().includes(q)) return false;
    if (status !== 'all' && r.status !== (status as DayStatus)) return false;
    if (dept) {
      const st = x.c.db.staff.find((s) => s.id === r.staffId);
      if (!st || (st.departmentId !== dept && st.secondDepartmentId !== dept)) return false;
    }
    return true;
  });
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const page = Math.min(pages, Math.max(1, Number(ctx.query.page ?? 1) || 1));
  const kind = kindOfDate(x.c.db, x, date, set.startsOn);
  const out: TodayDto = {
    date,
    dateText: dateText(date),
    kind,
    note: calendarKind(x.c.db, x.s.id, date).note,
    tiles,
    rows: filtered.slice((page - 1) * PAGE, page * PAGE),
    total: filtered.length,
    page,
    pages,
    departments: x.c.db.departments.filter((d) => d.schoolId === x.s.id).map((d) => ({ id: d.id, name: d.name })),
    reviewCount: reviewCountOf(x.c.db, x.s.id),
    unmappedCount: unmappedCountOf(x.c.db, x.s.id),
    locked: lockedOn(x.c.db, x.s.id, date, x.c.today, set.facts.closeCutoffDay),
    startsOn: set.startsOn,
    can: x.can,
  };
  return out;
});

function staffInSchool(x: Ctx, staffId: string): StaffRecord {
  const st = x.c.db.staff.find((s) => s.id === staffId && s.schoolId === x.s.id);
  if (!st) throw notFound('This staff member was not found.');
  return st;
}

route('POST', '/schools/:id/staff-attendance/mark-absent', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needManage(x);
  const b = validate(markAbsentSchema, ctx.body);
  const st = staffInSchool(x, b.staffId);
  if (b.date > x.c.today) throw new HttpError(400, 'FUTURE_DATE', 'Pick today or an earlier day.', { fields: { date: 'Pick today or an earlier day.' } });
  assertOpen(x.x, b.date);
  const ix = indexPunches(x.c.db, x.s.id, b.date, b.date, st.id);
  const e = evalDay(x.x, ix, waivedKeys(x.c.db, x.s.id), st, b.date);
  if (e.kind !== 'working' || !expectedOn(st, b.date)) throw new HttpError(409, 'NOT_WORKING', 'This day is not a working day for this person.');
  if (e.res.inMin !== null) throw new HttpError(409, 'HAS_PUNCH', 'This person punched in that day.');
  if (e.res.status === 'On leave' || e.res.status === 'On duty') throw new HttpError(409, 'ON_LEAVE', 'This person is on leave that day.');
  if (e.absentMarked) throw new HttpError(409, 'ALREADY_MARKED', 'This day is already marked Absent.');
  x.c.db.staffAbsentMarks.push({ id: id('sam'), schoolId: x.s.id, staffId: st.id, date: b.date, reason: b.reason, by: x.c.person.name, at: x.x.now });
  logEvent('staff_marked_absent', `${st.id} ${b.date}`, x.c.person.id);
  return { message: `${staffName(x.c.db, st)} is marked Absent for ${dateText(b.date)}.` };
});

route('POST', '/schools/:id/staff-attendance/mark-absent/undo', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needManage(x);
  const b = validate(undoAbsentSchema, ctx.body);
  const st = staffInSchool(x, b.staffId);
  assertOpen(x.x, b.date);
  const m = x.c.db.staffAbsentMarks.find((v) => v.schoolId === x.s.id && v.staffId === st.id && v.date === b.date && !v.undoneAt);
  if (!m) throw new HttpError(409, 'NOT_MARKED', 'This day is not marked Absent.');
  m.undoneAt = x.x.now;
  m.undoneBy = x.c.person.name;
  if (b.reason) m.undoReason = b.reason;
  logEvent('staff_absent_undone', `${st.id} ${b.date}`, x.c.person.id);
  return { message: `The Absent mark of ${staffName(x.c.db, st)} for ${dateText(b.date)} is undone.` };
});

route('POST', '/schools/:id/staff-attendance/manual-punch', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needManage(x);
  const b = validate(manualPunchSchema, ctx.body);
  const st = staffInSchool(x, b.staffId);
  if (b.date > x.c.today) throw new HttpError(400, 'FUTURE_DATE', 'Pick today or an earlier day.', { fields: { date: 'Pick today or an earlier day.' } });
  if (b.date < settingsOf(x.c.db, x.s, x.c.today).startsOn) throw new HttpError(409, 'BEFORE_START', 'Attendance is not kept for this date.');
  assertOpen(x.x, b.date);
  if (!expectedOn(st, b.date)) throw new HttpError(409, 'NOT_EXPECTED', 'This person was not on the staff list that day.');
  recordPunch(x.x, { staffId: st.id, date: b.date, minutes: toMin(b.time), seconds: 0, direction: b.direction, source: 'manual', enteredBy: x.c.person.name, reason: b.reason });
  afterChange(x.x, st.id, b.date);
  logEvent('staff_manual_punch', `${st.id} ${b.date} ${b.time} ${b.direction}`, x.c.person.id);
  return { message: `Punch ${b.direction === 'in' ? 'In' : 'Out'} at ${b.time} added for ${staffName(x.c.db, st)}.` };
});

route('GET', '/schools/:id/staff-attendance/review', (ctx) => {
  const x = open(ctx);
  needRead(x);
  const items = x.c.db.staffPunches
    .filter((p) => p.schoolId === x.s.id && p.review === 'needs_review')
    .sort((a, b) => b.date.localeCompare(a.date) || b.minutes - a.minutes)
    .map((p) => {
      const st = p.staffId ? x.c.db.staff.find((s) => s.id === p.staffId) : undefined;
      return { id: p.id, staffId: p.staffId, name: st ? staffName(x.c.db, st) : `Device user ${p.deviceUserId ?? ''}`, date: p.date, dateText: dateText(p.date), time: minText(p.minutes), source: p.source, flags: p.flags ?? [], reason: p.reason ?? '' };
    });
  const out: ReviewDto = { items };
  return out;
});

route('POST', '/schools/:id/staff-attendance/punches/:pid/review', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needManage(x);
  const b = validate(punchReviewSchema, ctx.body);
  const p = x.c.db.staffPunches.find((v) => v.id === ctx.params.pid && v.schoolId === x.s.id);
  if (!p) throw notFound('This punch was not found.');
  if (p.review !== 'needs_review') throw new HttpError(409, 'NOT_WAITING', 'This punch is not waiting for review.');
  assertOpen(x.x, p.date);
  p.review = b.decision === 'accept' ? 'accepted' : 'rejected';
  if (b.note) p.reason = b.note;
  if (p.staffId) afterChange(x.x, p.staffId, p.date);
  logEvent(b.decision === 'accept' ? 'staff_punch_accepted' : 'staff_punch_rejected', `${p.staffId ?? p.deviceUserId} ${p.date}`, x.c.person.id);
  return { message: b.decision === 'accept' ? 'Punch accepted. It counts now.' : 'Punch rejected. It stays on record and does not count.' };
});

route('POST', '/schools/:id/staff-attendance/late-waivers/check', (ctx) => {
  const x = open(ctx);
  needManage(x);
  const b = validate(waiverCheckSchema, ctx.body);
  if (b.from > b.to) throw new HttpError(400, 'VALIDATION_ERROR', 'The first date must not be after the last.', { fields: { to: 'The first date must not be after the last.' } });
  const marks = lateMarksIn(x.x, b.staffId, b.from, b.to);
  const out: LateWaiverCheckDto = { count: marks.length, people: new Set(marks.map((m) => m.staffId)).size, sample: marks.slice(0, 8).map((m) => ({ staffName: m.staffName, dateText: dateText(m.date) })) };
  return out;
});

route('POST', '/schools/:id/staff-attendance/late-waivers', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needManage(x);
  const b = validate(waiverSchema, ctx.body);
  if (b.from > b.to) throw new HttpError(400, 'VALIDATION_ERROR', 'The first date must not be after the last.', { fields: { to: 'The first date must not be after the last.' } });
  if (b.staffId) staffInSchool(x, b.staffId);
  const marks = lateMarksIn(x.x, b.staffId, b.from, b.to);
  if (marks.length === 0) throw new HttpError(409, 'NO_LATE_MARKS', 'There are no late marks to waive in these dates.');
  for (const m of marks) assertOpen(x.x, m.date);
  const wid = id('lwv');
  const req = raiseRequest(
    x.c.db,
    {
      orgId: x.s.orgId,
      action: 'late_waiver',
      schoolId: x.s.id,
      recordKind: 'late_waiver',
      recordId: wid,
      amount: 0,
      title: `Late mark waiver, ${marks.length} ${marks.length === 1 ? 'mark' : 'marks'}`,
      detail: b.reason,
      maker: x.c.person,
      payload: { count: marks.length, from: b.from, to: b.to },
    },
    x.x.now,
    x.c.today,
  );
  x.c.db.lateWaivers.push({ id: wid, schoolId: x.s.id, reason: b.reason, marks: marks.map((m) => ({ staffId: m.staffId, date: m.date })), requestId: req.id, status: 'Pending', createdBy: x.c.person.id, createdByName: x.c.person.name, createdAt: x.x.now });
  logEvent('staff_late_waiver_raised', `${marks.length} marks REQ-${String(req.seq).padStart(4, '0')}`, x.c.person.id);
  const no = `REQ-${String(req.seq).padStart(4, '0')}`;
  return { message: `Waiver for ${marks.length} late ${marks.length === 1 ? 'mark' : 'marks'} sent as ${no}.`, requestNo: no, count: marks.length };
});

/* ---------- shifts, late rules and settings (screen 14) ---------- */

const settingsDto = (db: MockDb, s: SchoolRecord, today: string): SettingsDto => {
  const r = settingsOf(db, s, today);
  const f = r.facts;
  return { lat: f.lat, lng: f.lng, radiusM: f.radiusM, appPunchTeaching: f.appPunch.Teaching, appPunchNonTeaching: f.appPunch['Non-teaching'], punchOutRequired: f.punchOutRequired, regLimit: f.regLimit, regWindowDays: f.regWindowDays, summaryTime: f.summaryTime, closeCutoffDay: f.closeCutoffDay, startsOn: r.startsOn, saved: r.saved };
};

function shiftDtos(db: MockDb, s: SchoolRecord, today: string): ShiftDto[] {
  const staff = staffOfSchool(db, s.id).filter((st) => expectedOn(st, today));
  return db.shifts
    .filter((sh) => sh.schoolId === s.id)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((sh) => {
      const names = sh.staffIds.map((sid) => db.staff.find((st) => st.id === sid)).filter((st): st is StaffRecord => !!st).map((st) => staffName(db, st));
      return {
        id: sh.id,
        name: sh.name,
        category: sh.category,
        staffIds: sh.staffIds,
        staffNames: names,
        ...sh.facts,
        lateCount: sh.late.count,
        lateEffect: sh.late.effect,
        effectiveFrom: sh.effectiveFrom,
        appliesText: sh.staffIds.length > 0 ? `${sh.staffIds.length} named ${sh.staffIds.length === 1 ? 'person' : 'people'}` : sh.category === 'Teaching' ? 'Teaching staff' : sh.category === 'Non-teaching' ? 'Non-teaching staff' : 'Nobody yet',
        staffCount: staff.filter((st) => shiftFor(db, st, today)?.id === sh.id).length,
      };
    });
}

const staffOptions = (db: MockDb, schoolId: string): { id: string; name: string; code: string }[] =>
  staffOfSchool(db, schoolId).filter((st) => st.status !== 'left').map((st) => ({ id: st.id, name: staffName(db, st), code: st.id })).sort((a, b) => a.name.localeCompare(b.name));

function shiftsDto(x: Ctx): ShiftsDto {
  const { db } = x.c;
  const staff = staffOfSchool(db, x.s.id).filter((st) => expectedOn(st, x.c.today));
  return {
    shifts: shiftDtos(db, x.s, x.c.today),
    settings: settingsDto(db, x.s, x.c.today),
    staffOptions: staffOptions(db, x.s.id),
    staffWithoutShift: staff.filter((st) => !shiftFor(db, st, x.c.today)).length,
    starterNote: STARTER_NOTE,
    can: x.can,
  };
}

route('GET', '/schools/:id/staff-attendance/shifts', (ctx) => {
  const x = open(ctx);
  needRead(x);
  return shiftsDto(x);
});

function readShift(x: Ctx, body: unknown, existingId?: string) {
  const b = validate(shiftSchema, body);
  const fields = { ...shiftProblems({ name: b.name, reportTime: b.reportTime, endTime: b.endTime, graceMin: b.graceMin, cutoffTime: b.cutoffTime, halfIfFirstAfter: b.halfIfFirstAfter, halfIfLastBefore: b.halfIfLastBefore }), ...lateRuleProblems({ count: b.lateCount, effect: b.lateEffect }) };
  if (b.category === null && b.staffIds.length === 0) fields.category = 'Choose a category or name the staff.';
  // a dated change leaves a row of the same name behind (its earlier days), so the rows of the shift being edited are not "another shift"
  const own = existingId ? x.c.db.shifts.find((s) => s.id === existingId)?.name.toLowerCase() : undefined;
  if (x.c.db.shifts.some((s) => s.schoolId === x.s.id && s.id !== existingId && s.name.toLowerCase() !== own && s.name.toLowerCase() === b.name.trim().toLowerCase())) fields.name = 'A shift with this name already exists.';
  for (const sid of b.staffIds) if (!x.c.db.staff.some((st) => st.id === sid && st.schoolId === x.s.id)) fields.staffIds = 'One of the people is not on this school staff list.';
  if (Object.keys(fields).length > 0) throw fieldsError(fields);
  return b;
}

route('POST', '/schools/:id/staff-attendance/shifts', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needManage(x);
  const b = readShift(x, ctx.body);
  x.c.db.shifts.push({ id: id('shf'), schoolId: x.s.id, name: b.name.trim(), category: b.category, staffIds: b.staffIds, facts: { reportTime: b.reportTime, endTime: b.endTime, graceMin: b.graceMin, cutoffTime: b.cutoffTime, halfIfFirstAfter: b.halfIfFirstAfter, halfIfLastBefore: b.halfIfLastBefore }, late: { count: b.lateCount, effect: b.lateEffect }, effectiveFrom: b.effectiveFrom, createdAt: x.x.now });
  logEvent('staff_shift_created', b.name, x.c.person.id);
  return shiftsDto(x);
});

route('PUT', '/schools/:id/staff-attendance/shifts/:sid', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needManage(x);
  const sh = x.c.db.shifts.find((v) => v.id === ctx.params.sid && v.schoolId === x.s.id);
  if (!sh) throw notFound('This shift was not found.');
  const b = readShift(x, ctx.body, sh.id);
  // a change applies from its effective date and never touches earlier days (R43): a changed time makes a new row from that date
  const changed = JSON.stringify([sh.facts, sh.late, sh.category, sh.staffIds]) !== JSON.stringify([{ reportTime: b.reportTime, endTime: b.endTime, graceMin: b.graceMin, cutoffTime: b.cutoffTime, halfIfFirstAfter: b.halfIfFirstAfter, halfIfLastBefore: b.halfIfLastBefore }, { count: b.lateCount, effect: b.lateEffect }, b.category, b.staffIds]);
  if (changed && b.effectiveFrom > sh.effectiveFrom) {
    x.c.db.shifts.push({ id: id('shf'), schoolId: x.s.id, name: b.name.trim(), category: b.category, staffIds: b.staffIds, facts: { reportTime: b.reportTime, endTime: b.endTime, graceMin: b.graceMin, cutoffTime: b.cutoffTime, halfIfFirstAfter: b.halfIfFirstAfter, halfIfLastBefore: b.halfIfLastBefore }, late: { count: b.lateCount, effect: b.lateEffect }, effectiveFrom: b.effectiveFrom, createdAt: x.x.now });
  } else {
    sh.name = b.name.trim();
    sh.category = b.category;
    sh.staffIds = b.staffIds;
    sh.facts = { reportTime: b.reportTime, endTime: b.endTime, graceMin: b.graceMin, cutoffTime: b.cutoffTime, halfIfFirstAfter: b.halfIfFirstAfter, halfIfLastBefore: b.halfIfLastBefore };
    sh.late = { count: b.lateCount, effect: b.lateEffect };
    // a rename never moves the start of the shift; the date is only taken while the shift has not started
    if (changed) sh.effectiveFrom = b.effectiveFrom;
  }
  logEvent('staff_shift_updated', b.name, x.c.person.id);
  return shiftsDto(x);
});

route('PUT', '/schools/:id/staff-attendance/settings', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needSettings(x);
  const b = validate(settingsSchema, ctx.body);
  const facts: SettingsFacts = { lat: b.lat, lng: b.lng, radiusM: b.radiusM, appPunch: { Teaching: b.appPunchTeaching, 'Non-teaching': b.appPunchNonTeaching }, punchOutRequired: b.punchOutRequired, regLimit: b.regLimit, regWindowDays: b.regWindowDays, summaryTime: b.summaryTime, closeCutoffDay: b.closeCutoffDay };
  const problems = settingsProblems(facts);
  if (Object.keys(problems).length > 0) throw fieldsError(problems);
  const rec = settingsOf(x.c.db, x.s, x.c.today);
  rec.facts = facts;
  rec.saved = true;
  rec.updatedBy = x.c.person.name;
  rec.updatedAt = x.x.now;
  logEvent('staff_attendance_settings_updated', `Radius ${facts.radiusM} m, by ${x.c.person.name}`, x.c.person.id);
  return shiftsDto(x);
});

/* ---------- devices, mapping and the CSV import (screen 15) ---------- */

const BRANDS = ['eSSL', 'ZKTeco', 'Mantra', 'Other'];

function devicesDto(x: Ctx): DevicesDto {
  const { db } = x.c;
  const devs = db.devices.filter((d) => d.schoolId === x.s.id);
  const nameOf = (did: string): string => devs.find((d) => d.id === did)?.name ?? '';
  const devices: DeviceDto[] = devs.map((d) => ({ id: d.id, name: d.name, brand: d.brand, model: d.model, serial: d.serial, location: d.location, status: d.status, lastImportText: d.lastImportAt ? new Date(d.lastImportAt + 5.5 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ') : null, mappedCount: db.deviceUsers.filter((u) => u.deviceId === d.id).length }));
  const users: DeviceUserDto[] = db.deviceUsers
    .filter((u) => u.schoolId === x.s.id)
    .map((u) => {
      const st = db.staff.find((s) => s.id === u.staffId);
      return { id: u.id, deviceId: u.deviceId, deviceName: nameOf(u.deviceId), deviceUserId: u.deviceUserId, staffId: u.staffId, staffName: st ? staffName(db, st) : u.staffId, code: u.staffId };
    });
  const groups = new Map<string, { deviceId: string; deviceUserId: string; dates: string[] }>();
  for (const p of db.staffPunches) {
    if (p.schoolId !== x.s.id || p.staffId !== null || !p.deviceId || !p.deviceUserId) continue;
    const k = `${p.deviceId}|${p.deviceUserId}`;
    const g = groups.get(k) ?? { deviceId: p.deviceId, deviceUserId: p.deviceUserId, dates: [] };
    g.dates.push(`${p.date} ${minText(p.minutes)}`);
    groups.set(k, g);
  }
  const unmapped: UnmappedDto[] = [...groups.values()].map((g) => {
    const sorted = g.dates.sort();
    return { deviceId: g.deviceId, deviceName: nameOf(g.deviceId), deviceUserId: g.deviceUserId, punches: g.dates.length, firstText: sorted[0] ?? '', lastText: sorted[sorted.length - 1] ?? '' };
  });
  const imports: PunchImportDto[] = db.punchImports
    .filter((i) => i.schoolId === x.s.id)
    .sort((a, b) => b.at - a.at)
    .slice(0, 10)
    .map((i) => ({ id: i.id, deviceName: nameOf(i.deviceId), fileName: i.fileName, rows: i.rows, saved: i.saved, unmapped: i.unmapped, duplicates: i.duplicates, by: i.by, atText: new Date(i.at + 5.5 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ') }));
  return { devices, users, unmapped, imports, staffOptions: staffOptions(db, x.s.id), brands: BRANDS, can: x.can };
}

route('GET', '/schools/:id/staff-attendance/devices', (ctx) => {
  const x = open(ctx);
  needRead(x);
  return devicesDto(x);
});

function readDevice(x: Ctx, body: unknown, existing?: string) {
  const b = validate(deviceSchema, body);
  if (x.c.db.devices.some((d) => d.schoolId === x.s.id && d.id !== existing && d.serial.toLowerCase() === b.serial.toLowerCase())) throw fieldsError({ serial: 'A device with this serial number already exists.' });
  return b;
}

route('POST', '/schools/:id/staff-attendance/devices', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needSettings(x);
  const b = readDevice(x, ctx.body);
  x.c.db.devices.push({ id: id('dev'), schoolId: x.s.id, name: b.name, brand: b.brand, model: b.model, serial: b.serial, location: b.location, lastImportAt: null, status: b.status ?? 'Active' });
  logEvent('staff_device_added', b.name, x.c.person.id);
  return devicesDto(x);
});

route('PUT', '/schools/:id/staff-attendance/devices/:did', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needSettings(x);
  const d = x.c.db.devices.find((v) => v.id === ctx.params.did && v.schoolId === x.s.id);
  if (!d) throw notFound('This device was not found.');
  const b = readDevice(x, ctx.body, d.id);
  Object.assign(d, { name: b.name, brand: b.brand, model: b.model, serial: b.serial, location: b.location, status: b.status ?? d.status });
  logEvent('staff_device_updated', b.name, x.c.person.id);
  return devicesDto(x);
});

route('POST', '/schools/:id/staff-attendance/devices/:did/users', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needSettings(x);
  const d = x.c.db.devices.find((v) => v.id === ctx.params.did && v.schoolId === x.s.id);
  if (!d) throw notFound('This device was not found.');
  const b = validate(mapDeviceUserSchema, ctx.body);
  const st = staffInSchool(x, b.staffId);
  if (x.c.db.deviceUsers.some((u) => u.deviceId === d.id && u.deviceUserId === b.deviceUserId)) throw fieldsError({ deviceUserId: 'This device user ID is already mapped.' });
  if (x.c.db.deviceUsers.some((u) => u.deviceId === d.id && u.staffId === st.id)) throw fieldsError({ staffId: 'This person already has an ID on this device.' });
  x.c.db.deviceUsers.push({ id: id('dvu'), schoolId: x.s.id, deviceId: d.id, deviceUserId: b.deviceUserId, staffId: st.id });
  // punches that waited for this ID now belong to the person
  const dates = new Set<string>();
  for (const p of x.c.db.staffPunches) if (p.schoolId === x.s.id && p.staffId === null && p.deviceId === d.id && p.deviceUserId === b.deviceUserId) {
    p.staffId = st.id;
    dates.add(p.date);
  }
  for (const date of dates) afterChange(x.x, st.id, date);
  logEvent('staff_device_user_mapped', `${d.name} ${b.deviceUserId} to ${st.id}`, x.c.person.id);
  return devicesDto(x);
});

route('DELETE', '/schools/:id/staff-attendance/device-users/:uid', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needSettings(x);
  const before = x.c.db.deviceUsers.length;
  x.c.db.deviceUsers = x.c.db.deviceUsers.filter((u) => !(u.id === ctx.params.uid && u.schoolId === x.s.id));
  if (x.c.db.deviceUsers.length === before) throw notFound('This mapping was not found.');
  logEvent('staff_device_user_unmapped', ctx.params.uid ?? '', x.c.person.id);
  return devicesDto(x);
});

interface Plan {
  rows: { line: number; deviceUserId: string; date: string; minutes: number; seconds: number; direction: 'in' | 'out' | 'unknown'; staffId: string | null; duplicate: boolean; locked: boolean }[];
  problems: { line: number; message: string }[];
  tooMany: boolean;
  outside: number;
}

function planImport(x: Ctx, deviceId: string, csv: string): Plan {
  const { db } = x.c;
  const parsed = parseDeviceCsv(csv);
  const set = settingsOf(db, x.s, x.c.today);
  const map = new Map(db.deviceUsers.filter((u) => u.deviceId === deviceId).map((u) => [u.deviceUserId, u.staffId]));
  const seen = new Set(db.staffPunches.filter((p) => p.deviceId === deviceId).map((p) => `${p.deviceUserId}|${p.date}|${p.minutes}|${p.seconds}`));
  let outside = 0;
  const rows = parsed.rows.map((r) => {
    const k = `${r.deviceUserId}|${r.date}|${r.minutes}|${r.seconds}`;
    const duplicate = seen.has(k);
    seen.add(k);
    const staffId = map.get(r.deviceUserId) ?? null;
    const st = staffId ? db.staff.find((s) => s.id === staffId) : undefined;
    const shift = st ? shiftFor(db, st, r.date) : null;
    if (shift && outsideShiftWindow(r.minutes, shift.facts)) outside += 1;
    const locked = lockedOn(db, x.s.id, r.date, x.c.today, set.facts.closeCutoffDay) || r.date < set.startsOn || r.date > x.c.today;
    return { ...r, staffId, duplicate, locked };
  });
  return { rows, problems: parsed.problems, tooMany: parsed.tooMany, outside };
}

function findDevice(x: Ctx, did: string | undefined) {
  const d = x.c.db.devices.find((v) => v.id === did && v.schoolId === x.s.id);
  if (!d) throw notFound('This device was not found.');
  if (d.status === 'Off') throw new HttpError(409, 'DEVICE_OFF', 'This device is switched off. Switch it on to import.');
  return d;
}

route('POST', '/schools/:id/staff-attendance/devices/:did/import/check', (ctx) => {
  const x = open(ctx);
  needSettings(x);
  const d = findDevice(x, ctx.params.did);
  const b = validate(importSchema, ctx.body);
  const plan = planImport(x, d.id, b.csv);
  if (plan.tooMany) throw new HttpError(400, 'TOO_MANY_ROWS', 'A file can have up to 5,000 rows. Split it and import again.', { fields: { csv: 'A file can have up to 5,000 rows.' } });
  const ok = plan.rows.filter((r) => r.staffId && !r.duplicate && !r.locked).length;
  const unmapped = plan.rows.filter((r) => !r.staffId && !r.duplicate && !r.locked).length;
  const duplicates = plan.rows.filter((r) => r.duplicate).length;
  const lockedRows = plan.rows.filter((r) => r.locked && !r.duplicate).length;
  const warnings: string[] = [];
  if (plan.rows.length > 0 && plan.outside * 10 > plan.rows.length) warnings.push('More than 10 percent of the punches fall far outside the shift times. Check the clock of the device.');
  const staffNameOf = (sid: string | null): string | null => {
    const st = sid ? x.c.db.staff.find((s) => s.id === sid) : undefined;
    return st ? staffName(x.c.db, st) : null;
  };
  const sample: ImportSampleDto[] = plan.rows.slice(0, 20).map((r) => ({ line: r.line, deviceUserId: r.deviceUserId, staffName: staffNameOf(r.staffId), dateText: dateText(r.date), time: `${minText(r.minutes)}:${String(r.seconds).padStart(2, '0')}`, direction: r.direction, state: r.duplicate ? 'duplicate' : r.staffId ? 'ok' : 'unmapped' }));
  const out: ImportCheckDto = { rows: plan.rows.length, ok, unmapped, duplicates, problems: plan.problems.slice(0, 50), warnings, sample, lockedRows };
  return out;
});

route('POST', '/schools/:id/staff-attendance/devices/:did/import', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needSettings(x);
  const d = findDevice(x, ctx.params.did);
  const b = validate(importSchema, ctx.body);
  const plan = planImport(x, d.id, b.csv);
  if (plan.tooMany) throw new HttpError(400, 'TOO_MANY_ROWS', 'A file can have up to 5,000 rows. Split it and import again.', { fields: { csv: 'A file can have up to 5,000 rows.' } });
  if (plan.rows.length === 0) throw new HttpError(400, 'VALIDATION_ERROR', 'The file has no punches to import.', { fields: { csv: 'The file has no punches to import.' } });
  const importId = id('pim');
  let saved = 0;
  let unmapped = 0;
  let duplicates = 0;
  const days = new Set<string>();
  for (const r of plan.rows) {
    if (r.duplicate) {
      duplicates += 1;
      continue;
    }
    if (r.locked) continue;
    recordPunch(x.x, { staffId: r.staffId, date: r.date, minutes: r.minutes, seconds: r.seconds, direction: r.direction, source: 'biometric', deviceId: d.id, deviceUserId: r.deviceUserId, importId });
    if (r.staffId) {
      saved += 1;
      days.add(`${r.staffId}|${r.date}`);
    } else unmapped += 1;
  }
  x.c.db.punchImports.push({ id: importId, schoolId: x.s.id, deviceId: d.id, fileName: b.fileName, rows: plan.rows.length, saved, unmapped, duplicates, by: x.c.person.name, at: x.x.now });
  d.lastImportAt = x.x.now;
  const months = new Set<string>();
  for (const k of days) {
    const [sid, date] = k.split('|') as [string, string];
    months.add(`${sid}|${monthOf(date)}`);
  }
  for (const k of months) {
    const [sid, month] = k.split('|') as [string, string];
    const st = x.c.db.staff.find((s) => s.id === sid);
    if (st) syncLateRule(x.x, st, month);
  }
  logEvent('staff_punches_imported', `${d.name}: ${saved} saved, ${unmapped} unmapped, ${duplicates} duplicates`, x.c.person.id);
  const out: ImportResultDto = { message: `Imported ${saved + unmapped} punches${unmapped > 0 ? `, ${unmapped} not mapped to anyone yet` : ''}.`, saved, unmapped, duplicates, affectedDays: days.size };
  return out;
});

/* ---------- attendance months (screen 16) ---------- */

function monthRow(x: Ctx, month: string): MonthRowDto {
  const { db } = x.c;
  const set = settingsOf(db, x.s, x.c.today);
  const rec = monthRecordOf(db, x.s.id, month);
  const running = month >= monthOf(x.c.today);
  const blockers = month < monthOf(set.startsOn) ? [] : blockerCounts(blockersOf(x.x, month));
  const locked = rec?.status === 'Locked';
  const auto = !locked && !rec?.keepOpen && !running && x.c.today >= autoLockDate(month, set.facts.closeCutoffDay);
  const req = rec?.reopenRequestId ? db.approvalRequests.find((r) => r.id === rec.reopenRequestId) : undefined;
  return {
    month,
    label: monthLabel(month),
    status: locked || auto ? 'Locked' : blockers.length > 0 && !running ? 'Closing' : 'Open',
    autoLocked: auto,
    keepOpen: !!rec?.keepOpen,
    reopenedCount: rec?.reopenedCount ?? 0,
    blockers,
    lockedByText: locked && rec?.lockedAt ? `${rec.lockedBy ?? ''} on ${dateText(new Date(rec.lockedAt + 5.5 * 3_600_000).toISOString().slice(0, 10))}` : auto ? `Closed by itself on ${dateText(autoLockDate(month, set.facts.closeCutoffDay))}` : null,
    reopenRequestNo: req ? `REQ-${String(req.seq).padStart(4, '0')}` : null,
    canClose: !running && !locked && !auto && blockers.length === 0,
    running,
  };
}

function monthsList(x: Ctx): string[] {
  const set = settingsOf(x.c.db, x.s, x.c.today);
  const out = new Set<string>([monthOf(x.c.today)]);
  const first = monthOf(set.startsOn);
  for (let m = monthOf(x.c.today), n = 0; m >= first && n < 6; m = prevMonth(m), n++) out.add(m);
  for (const r of x.c.db.attendanceMonths) if (r.schoolId === x.s.id) out.add(r.month);
  return [...out].sort().reverse();
}

route('GET', '/schools/:id/staff-attendance/months', (ctx) => {
  const x = open(ctx);
  needRead(x);
  const set = settingsOf(x.c.db, x.s, x.c.today);
  const out: MonthsDto = { months: monthsList(x).map((m) => monthRow(x, m)), cutoffDay: set.facts.closeCutoffDay, startsOn: set.startsOn, can: x.can };
  return out;
});

const monthParam = (ctx: RequestCtx): string => {
  const m = ctx.params.month ?? '';
  if (!/^\d{4}-\d{2}$/.test(m)) throw notFound('This month was not found.');
  return m;
};

route('GET', '/schools/:id/staff-attendance/months/:month/blockers', (ctx) => {
  const x = open(ctx);
  needRead(x);
  const month = monthParam(ctx);
  const items: BlockerItemDto[] = blockersOf(x.x, month)
    .sort((a, b) => a.date.localeCompare(b.date) || a.staffName.localeCompare(b.staffName))
    .slice(0, 300)
    .map((b) => ({ kind: b.kind, label: BLOCKER_LABELS[b.kind as BlockerKind], staffId: b.staffId, staffName: b.staffName, date: b.date, dateText: dateText(b.date) }));
  const out: BlockersDto = { month, label: monthLabel(month), items };
  return out;
});

route('POST', '/schools/:id/staff-attendance/months/:month/close', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needManage(x);
  const month = monthParam(ctx);
  if (month >= monthOf(x.c.today)) throw new HttpError(409, 'MONTH_NOT_ENDED', `${monthLabel(month)} has not ended yet.`);
  if (month < monthOf(settingsOf(x.c.db, x.s, x.c.today).startsOn)) throw new HttpError(409, 'BEFORE_START', 'Attendance was not kept in this month.');
  const rec = monthRecordOf(x.c.db, x.s.id, month);
  if (rec?.status === 'Locked') throw new HttpError(409, 'ALREADY_LOCKED', `${monthLabel(month)} is already closed.`);
  const list = blockersOf(x.x, month);
  if (list.length > 0) throw new HttpError(409, 'MONTH_BLOCKED', `${monthLabel(month)} cannot be closed: ${list.length} ${list.length === 1 ? 'thing needs' : 'things need'} fixing first.`);
  for (const st of staffOfSchool(x.c.db, x.s.id)) syncLateRule(x.x, st, month);
  const m = monthOfRecord(x.c.db, x.s.id, month);
  m.status = 'Locked';
  m.keepOpen = false;
  m.lockedBy = x.c.person.name;
  m.lockedAt = x.x.now;
  logEvent('staff_month_closed', month, x.c.person.id);
  const text = `${monthLabel(month)} is closed for staff attendance.`;
  for (const pid of [...hrPeople(x.c.db, x.s.id, x.c.today), ...x.c.db.assignments.filter((a) => a.roleKey === 'principal' && a.schoolId === x.s.id).map((a) => a.personId)]) tell(x.c.db, pid, text);
  return { message: text, month: monthRow(x, month) } satisfies MonthActionResultDto;
});

route('POST', '/schools/:id/staff-attendance/months/:month/reopen', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needManage(x);
  const month = monthParam(ctx);
  const b = validate(reopenSchema, ctx.body);
  const rec = monthRecordOf(x.c.db, x.s.id, month);
  if (rec?.status !== 'Locked') throw new HttpError(409, 'NOT_LOCKED', 'Only a month you closed needs a request to reopen. Use Keep open for a month that closed by itself.');
  if (rec.reopenRequestId) {
    const open = x.c.db.approvalRequests.find((r) => r.id === rec.reopenRequestId && (r.status === 'Pending' || r.status === 'Info requested'));
    if (open) throw new HttpError(409, 'REQUEST_OPEN', `A request to reopen this month is already waiting (REQ-${String(open.seq).padStart(4, '0')}).`);
  }
  const req = raiseRequest(
    x.c.db,
    { orgId: x.s.orgId, action: 'attendance_reopen', schoolId: x.s.id, recordKind: 'attendance_month', recordId: rec.id, amount: 0, title: `Reopen staff attendance, ${monthLabel(month)}`, detail: b.reason, maker: x.c.person, payload: { month } },
    x.x.now,
    x.c.today,
  );
  rec.reopenRequestId = req.id;
  const no = `REQ-${String(req.seq).padStart(4, '0')}`;
  logEvent('staff_month_reopen_requested', `${month} ${no}`, x.c.person.id);
  return { message: `Request to reopen ${monthLabel(month)} sent as ${no}.`, month: monthRow(x, month), requestNo: no } satisfies MonthActionResultDto;
});

route('POST', '/schools/:id/staff-attendance/months/:month/keep-open', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  needManage(x);
  const month = monthParam(ctx);
  const b = validate(keepOpenSchema, ctx.body);
  const rec = monthRecordOf(x.c.db, x.s.id, month);
  if (rec?.status === 'Locked') throw new HttpError(409, 'LOCKED', 'This month was closed by HR. Ask to reopen it.');
  monthOfRecord(x.c.db, x.s.id, month).keepOpen = b.on;
  logEvent(b.on ? 'staff_month_kept_open' : 'staff_month_keep_open_removed', month, x.c.person.id);
  return { message: b.on ? `${monthLabel(month)} stays open past the cut-off day.` : `${monthLabel(month)} will close by itself on the cut-off day.`, month: monthRow(x, month) } satisfies MonthActionResultDto;
});

route('POST', '/schools/:id/staff-attendance/months/:month/export', (ctx) => {
  const x = open(ctx);
  needManage(x);
  const month = monthParam(ctx);
  const b = validate(monthExportSchema, ctx.body);
  const r = b.kind === 'payroll' ? payrollCsv(x.x, month) : registerCsv(x.x, month);
  logEvent('staff_attendance_exported', `${b.kind} ${month}, ${r.rows} rows`, x.c.person.id);
  const out: MonthExportDto = { fileName: `staff-${b.kind}-${month}.csv`, csv: r.csv, rows: r.rows };
  return out;
});

/* ---------- Home ---------- */

route('GET', '/schools/:id/staff-attendance/home', (ctx) => {
  const x = open(ctx);
  const st = x.staff && x.staff.status !== 'left' ? x.staff : undefined;
  let school: StaffAttHomeDto['school'] = null;
  if (x.can.readAll) {
    const { tiles } = todayRows(x, x.c.today);
    school = { total: tiles.total, present: tiles.present, late: tiles.late, onLeave: tiles.onLeave, notPunched: tiles.notPunched, reviewCount: reviewCountOf(x.c.db, x.s.id) };
  }
  const out: StaffAttHomeDto = { mine: st ? cardOf(x, st) : null, school, can: x.can };
  return out;
});

export { REG_REASON_MIN, eachDate, personOf, punchesOn };
