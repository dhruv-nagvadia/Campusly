import type {
  AdjustBalanceInput,
  AdjustResultDto,
  BalanceRowDto,
  CalendarAwayDto,
  ImportCheckDto,
  LeaveBalancesDto,
  LeaveCalendarDto,
  LeaveCan,
  LeaveCheckDto,
  LeaveDetailDto,
  LeaveListDto,
  LeavePolicyDto,
  LeaveRowDto,
  LeaveShownStatus,
  LeaveTileDto,
  LeaveTypeDto,
  LeaveYearDto,
  MyLeaveDto,
  PolicyRowDto,
} from '@/api/dto/leave';
import { actionLabel, isOpen, STEP_LABELS, stepsFor } from '@/domain/approvals';
import { addDaysIso, dayKindOf, eachDate } from '@/domain/academic';
import {
  ADJUST_MAX,
  ADJUST_MIN,
  buildChain,
  carryForward,
  chainText,
  daysText,
  documentNeeded,
  eligibility,
  isHalfStep,
  MAX_LEAVE_TYPES,
  OPENING_MAX,
  STAFF_CATEGORIES,
  STARTER_NOTE,
  STARTER_TYPES,
  type LeaveTypeFacts,
  type StaffCategory,
} from '@/domain/leave';
import {
  adjustSchema,
  applySchema,
  cancelSchema,
  checkSchema,
  documentsSchema,
  importSchema,
  policySchema,
  shortenSchema,
  typeSchema,
  ADJUST_RANGE_TEXT,
} from '@/lib/validationLeave';
import { id } from '@/lib/ids';
import type { LeaveApplicationRecord, MockDb, SchoolRecord, StaffRecord } from '../db';
import { matrixOf, raiseRequest } from '../approvalService';
import { schoolLock } from './academicYears';
import {
  alsoOff,
  awayOn,
  balanceRow,
  calendarOf,
  cancelApproved,
  categoryOf,
  createApplication,
  currentLeaveYear,
  ensureCredits,
  ensureLeaveDefaults,
  evaluateLeave,
  partsText,
  periodsToCover,
  personOf,
  policyOf,
  principalsOf,
  reportingHeadOf,
  settingsOf,
  spanText,
  staffByCode,
  staffName,
  staffOfPerson,
  throwFirst,
  typeOf,
  typesOf,
  withdrawPending,
  type ApplyContext,
  type LeaveInput,
} from '../leaveService';
import { departmentOfId, designationOf } from '../staffService';
import { HttpError, badRequest, forbidden, notFound } from '../http';
import { assertMonthOpenForLeave } from '../staffMonth';
import { route, type RequestCtx } from '../server';
import { logEvent } from '../services';
import { validate } from './auth';
import { rowOf as requestRow, inboxAccess } from './approvals';
import { caller, findSchool, type Caller } from './schools';

/**
 * Flow 13a routes: My leave, the check and the application, the detail, cancel, shorten, the calendar, types and policy, balances.
 * Contract: docs/flows/13-attendance-leave-proxy/0-requirements-staff-leave-proxy.md section 12 and the screen docs 1 to 9.
 */

const PAGE = 25;
const NO_STAFF = 'You have no staff record in this school.';
const NO_READ = 'Your role cannot open leave policy and balances.';
const NO_MANAGE = 'Only the HR Executive can change the leave policy.';
const NO_MANAGE_BALANCES = 'Only the HR Executive can change leave balances.';
const LEAVE_ROLES_BEHALF = ['hr_executive', 'principal', 'administrative_officer'];
const LEAVE_ROLES_READ = ['hr_executive', 'principal', 'administrative_officer', 'vice_principal'];
const LEAVE_ROLES_REASONS = [...LEAVE_ROLES_READ, 'coordinator', 'section_head'];

interface Ctx {
  c: Caller;
  s: SchoolRecord;
  staff: StaffRecord | undefined;
  can: LeaveCan;
}

function open(ctx: RequestCtx): Ctx {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  ensureLeaveDefaults(c.db, s, c.today);
  const role = c.kind === 'school' ? c.assignment.roleKey : '';
  const staff = c.kind === 'school' ? staffOfPerson(c.db, s.id, c.person.id) : undefined;
  const headed = c.kind === 'school' && c.db.departments.some((d) => d.schoolId === s.id && d.headStaffId && staff?.id === d.headStaffId);
  const can: LeaveCan = {
    apply: !!staff && staff.status !== 'left',
    onBehalf: LEAVE_ROLES_BEHALF.includes(role),
    manage: role === 'hr_executive',
    read: LEAVE_ROLES_READ.includes(role) || c.kind === 'trust',
    reasons: LEAVE_ROLES_REASONS.includes(role) || c.kind === 'trust' || headed,
  };
  return { c, s, staff, can };
}

function guard(c: Caller, s: SchoolRecord): void {
  const lock = schoolLock(c, s);
  if (lock) throw forbidden(lock.code, lock.message);
}

const yearDto = (y: { id: string; name: string; start: string; end: string; status: 'current' | 'closed' | 'upcoming' } | undefined): LeaveYearDto | null =>
  y ? { id: y.id, name: y.name, start: y.start, end: y.end, status: y.status === 'closed' ? 'closed' : 'current' } : null;

const resetNote = (start: string): string => `Balances reset on ${Number(start.slice(8, 10))} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(start.slice(5, 7)) - 1]} ${start.slice(0, 4)}`;

/* ---------- row and detail ---------- */

function shownStatus(db: MockDb, a: LeaveApplicationRecord): LeaveShownStatus {
  if (a.status !== 'Pending') return a.status;
  const r = db.approvalRequests.find((x) => x.id === a.requestId);
  return r?.status === 'Info requested' ? 'Info requested' : 'Pending';
}

function stepLine(db: MockDb, a: LeaveApplicationRecord): string | null {
  const r = db.approvalRequests.find((x) => x.id === a.requestId);
  if (!r || !isOpen(r.status)) return null;
  const idx = r.stepIndex ?? 0;
  const total = r.steps?.length ?? 1;
  const cur = r.steps?.[idx];
  const who = cur?.kind === 'reporting_head' ? cur.personIds.map((p) => personOf(db, p)?.name ?? '').filter(Boolean).join(' or ') : cur ? STEP_LABELS[cur.kind] : r.approverRole === 'trustee' ? 'Trustee' : 'Principal';
  return total > 1 ? `Step ${idx + 1} of ${total}: ${who}` : `Waiting for ${who}`;
}

function rowDto(db: MockDb, a: LeaveApplicationRecord, today: string): LeaveRowDto {
  const st = db.staff.find((x) => x.id === a.staffId);
  const req = db.approvalRequests.find((x) => x.id === a.requestId);
  return {
    id: a.id,
    no: a.no,
    staffId: a.staffId,
    staffName: st ? staffName(db, st) : a.staffId,
    designation: st ? (designationOf(db, st)?.name ?? '') : '',
    department: st ? (departmentOfId(db, st.departmentId)?.name ?? '') : '',
    typeCodes: a.parts.map((p) => p.typeCode).filter((c, i, all) => all.indexOf(c) === i),
    from: a.from,
    to: a.endedOn ?? a.to,
    days: a.days,
    status: shownStatus(db, a),
    taken: a.status === 'Approved' && (a.endedOn ?? a.to) < today,
    stepText: stepLine(db, a),
    createdAt: a.createdAt,
    requestId: a.requestId,
    requestNo: req ? `REQ-${String(req.seq).padStart(4, '0')}` : '',
  };
}

/** The Pending chip also holds leave that has a question waiting. */
const statusMatches = (shown: LeaveShownStatus, wanted: LeaveShownStatus | 'All'): boolean => wanted === 'All' || shown === wanted || (wanted === 'Pending' && shown === 'Info requested');

const newest = (a: LeaveApplicationRecord, b: LeaveApplicationRecord): number => b.createdAt - a.createdAt;

function canRead(x: Ctx, a: LeaveApplicationRecord): boolean {
  if (x.can.read) return true;
  if (a.staffPersonId === x.c.person.id || a.createdBy === x.c.person.id) return true;
  const r = x.c.db.approvalRequests.find((q) => q.id === a.requestId);
  return !!r && (r.approverIds?.includes(x.c.person.id) || !!r.steps?.some((st) => st.personIds.includes(x.c.person.id)) || false);
}

function findApp(x: Ctx, aid: string | undefined): LeaveApplicationRecord {
  const a = x.c.db.leaveApplications.find((q) => q.id === aid && q.schoolId === x.s.id);
  if (!a) throw notFound('This leave application was not found.');
  if (!canRead(x, a)) throw forbidden('NOT_ALLOWED', 'You cannot open this leave.');
  return a;
}

function detailDto(x: Ctx, a: LeaveApplicationRecord): LeaveDetailDto {
  const { c } = x;
  const db = c.db;
  const row = rowDto(db, a, c.today);
  const req = db.approvalRequests.find((q) => q.id === a.requestId);
  const acc = inboxAccess(c);
  const reqRow = req ? requestRow(c, acc, req) : null;
  const st = db.staff.find((q) => q.id === a.staffId);
  const maker = a.createdBy === c.person.id || a.staffPersonId === c.person.id;
  const started = a.from <= c.today;
  const ended = (a.endedOn ?? a.to) < c.today;
  const isPrincipal = c.kind === 'school' && c.assignment.roleKey === 'principal';
  const parts = a.parts.map((p) => ({ ...p, typeName: typeOf(db, a.schoolId, p.typeCode)?.name ?? p.typeCode }));
  const balanceParts = a.parts.filter((p) => typeOf(db, a.schoolId, p.typeCode)?.usesBalance && !typeOf(db, a.schoolId, p.typeCode)?.statutory);
  const first = balanceParts[0];
  let balanceText: string | null = null;
  if (a.status === 'Pending' && first) {
    const b = balanceRow(db, a.staffId, first.typeCode, a.yearId);
    balanceText = `Takes ${first.days} ${first.typeCode}, ${b.balance - first.days} left`;
  }
  const question = req?.status === 'Info requested' ? ([...req.history].reverse().find((h) => h.kind === 'Asked for information')?.note ?? null) : null;
  const names = (kind: string, ids: string[]): string[] => (kind === 'reporting_head' ? ids.map((p) => personOf(db, p)?.name ?? '').filter(Boolean) : [STEP_LABELS[kind as keyof typeof STEP_LABELS]]);
  return {
    ...row,
    parts,
    reason: a.reason,
    contact: a.contact ?? null,
    expectedDelivery: a.expectedDelivery ?? null,
    livingChildren: a.livingChildren ?? null,
    attachments: a.attachments,
    docDueBy: a.docDueBy ?? null,
    appliedLate: a.appliedLate,
    onBehalf: a.onBehalf ? { byName: a.onBehalf.byName, reason: a.onBehalf.reason } : null,
    endedOn: a.endedOn ?? null,
    cancel: a.cancel ?? null,
    chain: (req?.steps ?? []).map((s, i) => ({
      kind: s.kind,
      label: STEP_LABELS[s.kind],
      names: names(s.kind, s.personIds),
      state: s.state,
      byName: s.byName ?? null,
      at: s.at ?? null,
      note: s.note ?? null,
      current: !!req && isOpen(req.status) && i === (req.stepIndex ?? 0),
    })),
    history: req
      ? [...req.history].reverse().map((h) => ({ id: h.id, kind: h.kind, actorName: h.actorName, note: h.note ?? null, onBehalfOf: h.onBehalfOf ?? null, otpUsed: !!h.otpUsed, at: h.at }))
      : [],
    ledger: db.leaveLedger
      .filter((e) => e.staffId === a.staffId && e.ref === a.no)
      .map((e) => ({ kind: e.kind, typeCode: e.typeCode, days: e.days, at: e.at, by: e.by, reason: e.reason ?? null })),
    balanceText,
    periods: st ? periodsToCover(db, st, calendarPerDate(db, a)) : null,
    request: { id: a.requestId, no: row.requestNo, can: reqRow?.can ?? { decide: false, needsOtp: false, withdraw: false, reply: false }, reason: reqRow?.reason ?? null },
    can: {
      cancel: maker && (a.status === 'Pending' || (a.status === 'Approved' && !started)),
      shorten: maker && a.status === 'Approved' && started && !ended && a.from < (a.endedOn ?? a.to),
      recall: isPrincipal && a.status === 'Approved' && !ended && a.staffPersonId !== c.person.id,
      addDocument: maker && !!a.docDueBy,
      reply: reqRow?.can.reply ?? false,
      decide: reqRow?.can.decide ?? false,
    },
    question,
  };
}

function calendarPerDate(db: MockDb, a: LeaveApplicationRecord) {
  const year = db.academicYears.find((y) => y.id === a.yearId);
  if (!year) return [];
  const cal = calendarOf(db, year);
  return eachDate(a.from, a.endedOn ?? a.to).map((d) => {
    const holiday = cal.holidays.get(d);
    const kind = dayKindOf(d, [...cal.workDays], cal.saturdayRule);
    return { date: d, value: holiday || kind.kind === 'weekly_off' ? 0 : 1, note: null };
  });
}

/* ---------- My leave ---------- */

function tilesFor(db: MockDb, s: SchoolRecord, st: StaffRecord, today: string, now: number, yearId: string | undefined): LeaveTileDto[] {
  const year = yearId ? db.academicYears.find((y) => y.id === yearId) : undefined;
  if (year) ensureCredits(db, st, year, today, now);
  const category = categoryOf(db, st);
  return typesOf(db, s.id)
    .filter((t) => t.status === 'Active')
    .map((t) => {
      const pol = policyOf(db, s.id, t.code, category);
      const el = eligibility(t, pol, { employmentType: st.employmentType, joiningDate: st.joiningDate, ...(st.gender ? { gender: st.gender } : {}), status: st.status }, today);
      const b = year && t.usesBalance ? balanceRow(db, st.id, t.code, year.id) : null;
      return {
        code: t.code,
        name: t.name,
        kind: t.kind,
        usesBalance: t.usesBalance,
        statutory: t.statutory,
        halfDay: t.halfDay,
        eligible: el.ok,
        reason: el.ok ? null : (el.reason ?? null),
        quota: t.usesBalance && pol ? pol.days : null,
        allowed: b?.allowed ?? 0,
        used: b?.used ?? 0,
        pending: b?.pending ?? 0,
        left: b?.available ?? 0,
        noLimit: !t.usesBalance,
      };
    });
}

route('GET', '/schools/:id/leave/me', (ctx) => {
  const x = open(ctx);
  const { c, s, staff } = x;
  const year = currentLeaveYear(c.db, s.id, c.today);
  const status = (ctx.query.status as LeaveShownStatus | 'All' | undefined) ?? 'All';
  const page = Math.max(1, Number(ctx.query.page) || 1);
  const mine = staff ? c.db.leaveApplications.filter((a) => a.staffId === staff.id).sort(newest) : [];
  const rows = mine.map((a) => rowDto(c.db, a, c.today)).filter((r) => statusMatches(r.status, status));
  const upcoming = mine.filter((a) => a.status === 'Approved' && (a.endedOn ?? a.to) >= c.today).sort((a, b) => a.from.localeCompare(b.from))[0];
  let applyReason: string | null = null;
  if (!staff) applyReason = NO_STAFF;
  else if (staff.status === 'left') applyReason = 'You have left this school.';
  else if (!year) applyReason = 'There is no academic year for today.';
  else if (year.status === 'closed' && !year.reopen) applyReason = `${year.name} is closed. It is read-only.`;
  const dto: MyLeaveDto = {
    school: { id: s.id, name: s.name },
    year: yearDto(year),
    staff: staff ? { id: staff.id, name: staffName(c.db, staff), designation: designationOf(c.db, staff)?.name ?? '', department: departmentOfId(c.db, staff.departmentId)?.name ?? '' } : null,
    tiles: staff ? tilesFor(c.db, s, staff, c.today, ctx.now, year?.id) : [],
    rows: rows.slice((page - 1) * PAGE, page * PAGE),
    total: rows.length,
    page,
    pageSize: PAGE,
    upcoming: upcoming ? rowDto(c.db, upcoming, c.today) : null,
    can: x.can,
    applyReason,
    resetNote: year ? resetNote(year.start) : null,
  };
  return dto;
});

/* ---------- check and apply ---------- */

function targetStaff(x: Ctx, staffId: string | undefined, onBehalfReason: string | undefined, requireReason: boolean): StaffRecord {
  if (staffId && staffId !== x.staff?.id) {
    if (!x.can.onBehalf) throw forbidden('NOT_ALLOWED', 'You can only apply for your own leave.');
    const st = staffByCode(x.c.db, x.s.id, staffId);
    if (!st) throw notFound('This staff member was not found.');
    if (requireReason) {
      const n = (onBehalfReason ?? '').trim().length;
      if (n < 10 || n > 200) throw badRequest('VALIDATION_ERROR', n < 10 ? 'Write at least 10 characters.' : 'Write at most 200 characters.', { onBehalfReason: n < 10 ? 'Write at least 10 characters.' : 'Write at most 200 characters.' });
    }
    return st;
  }
  if (!x.staff) throw forbidden('NOT_STAFF', NO_STAFF);
  return x.staff;
}

function toInput(b: { typeCode: string; from: string; to: string; half: 'none' | 'first' | 'second'; reason?: string | undefined; contact?: string | undefined; expectedDelivery?: string | undefined; livingChildren?: number | undefined; attachments: { name: string; size: number }[]; docLater?: boolean | undefined; split?: { balanceDays: number; withoutPayDays: number } | undefined }): LeaveInput {
  return {
    typeCode: b.typeCode,
    from: b.from,
    to: b.to,
    half: b.half,
    reason: b.reason ?? '',
    contact: b.contact,
    expectedDelivery: b.expectedDelivery,
    livingChildren: b.livingChildren,
    attachments: b.attachments,
    docLater: b.docLater,
    split: b.split,
  };
}

route('POST', '/schools/:id/leave/check', (ctx) => {
  const x = open(ctx);
  const body = validate(checkSchema, ctx.body ?? {});
  const st = targetStaff(x, body.staffId, undefined, false);
  const cx: ApplyContext = { school: x.s, staff: st, today: x.c.today, now: ctx.now };
  const input = toInput(body);
  const ev = evaluateLeave(x.c.db, cx, input, x.c.person.id);
  const db = x.c.db;
  const type = ev.type;
  const names = (kind: string, ids: string[]): string[] => (kind === 'reporting_head' ? ids.map((p) => personOf(db, p)?.name ?? '').filter(Boolean) : kind === 'principal' ? principalsOf(db, x.s.id, x.c.today).map((p) => personOf(db, p)?.name ?? '').filter(Boolean) : db.assignments.filter((a) => a.kind === 'trust' && a.orgId === x.s.orgId && (a.level === 'Owner' || a.level === 'Approver')).map((a) => personOf(db, a.personId)?.name ?? '').filter(Boolean));
  const chain = (ev.steps ?? []).map((sp) => ({ label: STEP_LABELS[sp.kind], names: names(sp.kind, sp.personIds), skipped: sp.state === 'Skipped', note: sp.note ?? null }));
  const dto: LeaveCheckDto = {
    ok: ev.problems.length === 0,
    problems: ev.problems.map((p) => ({ code: p.code, message: p.message, field: p.field ?? null })),
    days: ev.days,
    to: ev.to,
    perDate: ev.perDate,
    parts: ev.parts.map((p) => ({ typeCode: p.typeCode, from: p.from, to: p.to, days: p.days })),
    balance: ev.balance ? { allowed: ev.balance.allowed, used: ev.balance.used, pending: ev.balance.pending, left: ev.balance.available, after: ev.balance.available - ev.parts.filter((p) => p.typeCode === type?.code).reduce((n, p) => n + p.days, 0) } : null,
    split: ev.splitHint,
    goesTo: ev.steps ? chainText(ev.steps, (sp) => (names(sp.kind, sp.personIds)[0] ? names(sp.kind, sp.personIds).join(' or ') : '')) : '',
    chain,
    alsoOff: ev.perDate.length > 0 ? alsoOff(db, st, input.from, ev.to) : [],
    periods: periodsToCover(db, st, ev.perDate),
    documentNeeded: type ? documentNeeded(type, ev.parts.filter((p) => p.typeCode === type.code).reduce((n, p) => n + p.days, 0)) : false,
    documentLaterAllowed: type?.kind === 'Sick',
  };
  return dto;
});

route('POST', '/schools/:id/leave/applications', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  const body = validate(applySchema, ctx.body ?? {});
  const st = targetStaff(x, body.staffId, body.onBehalfReason, true);
  const cx: ApplyContext = { school: x.s, staff: st, today: x.c.today, now: ctx.now };
  const input = toInput(body);
  const ev = evaluateLeave(x.c.db, cx, input, x.c.person.id);
  throwFirst(ev.problems);
  assertMonthOpenForLeave(x.c.db, x.s.id, input.from, input.to);
  const behalf = st.id !== x.staff?.id ? (body.onBehalfReason ?? '').trim() : undefined;
  const a = createApplication(x.c.db, cx, input, ev, x.c.person, behalf);
  if (behalf) {
    const p = personOf(x.c.db, st.personId);
    if (p?.mobile) logEvent('leave_applied_on_behalf', `${a.no} by ${x.c.person.name}`, x.c.person.id);
  }
  return detailDto(x, a);
});

/* ---------- list, detail, actions ---------- */

route('GET', '/schools/:id/leave/applications', (ctx) => {
  const x = open(ctx);
  if (!x.can.read) throw forbidden('NOT_ALLOWED', NO_READ);
  const db = x.c.db;
  const status = (ctx.query.status as LeaveShownStatus | 'All' | undefined) ?? 'All';
  const dept = ctx.query.departmentId || '';
  const from = ctx.query.from || '';
  const to = ctx.query.to || '';
  const q = (ctx.query.q ?? '').trim().toLowerCase();
  const page = Math.max(1, Number(ctx.query.page) || 1);
  const rows = db.leaveApplications
    .filter((a) => a.schoolId === x.s.id)
    .sort(newest)
    .map((a) => rowDto(db, a, x.c.today))
    .filter((r) => statusMatches(r.status, status) && (!from || r.to >= from) && (!to || r.from <= to) && (!q || r.staffName.toLowerCase().includes(q) || r.staffId.toLowerCase().includes(q) || r.no.toLowerCase().includes(q)))
    .filter((r) => !dept || db.staff.find((st) => st.id === r.staffId)?.departmentId === dept);
  const dto: LeaveListDto = {
    rows: rows.slice((page - 1) * PAGE, page * PAGE),
    total: rows.length,
    page,
    pageSize: PAGE,
    departments: deptOptions(db, x.s),
    can: x.can,
  };
  return dto;
});

const deptOptions = (db: MockDb, s: SchoolRecord): { id: string; name: string }[] =>
  db.departments.filter((d) => (d.schoolId === s.id || d.schoolId === null) && d.on).map((d) => ({ id: d.id, name: d.name }));

route('GET', '/schools/:id/leave/applications/:aid', (ctx) => {
  const x = open(ctx);
  return detailDto(x, findApp(x, ctx.params.aid));
});

route('POST', '/schools/:id/leave/applications/:aid/cancel', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  const a = findApp(x, ctx.params.aid);
  const body = validate(cancelSchema, ctx.body ?? {});
  const db = x.c.db;
  if (body.recall) {
    if (!(x.c.kind === 'school' && x.c.assignment.roleKey === 'principal')) throw forbidden('NOT_ALLOWED', 'Only the Principal can recall leave.');
    if (a.status !== 'Approved' || (a.endedOn ?? a.to) < x.c.today) throw new HttpError(409, 'NOT_ALLOWED', 'This leave cannot be recalled now.');
    const reason = (body.reason ?? '').trim();
    if (reason.length < 10 || reason.length > 200) throw badRequest('VALIDATION_ERROR', reason.length < 10 ? 'Write at least 10 characters.' : 'Write at most 200 characters.', { reason: reason.length < 10 ? 'Write at least 10 characters.' : 'Write at most 200 characters.' });
    assertMonthOpenForLeave(db, x.s.id, a.from, a.endedOn ?? a.to);
    cancelApproved(db, a, x.c.person, reason, true, ctx.now);
    return detailDto(x, a);
  }
  if (a.status === 'Pending') withdrawPending(db, a, x.c.person, ctx.now);
  else if (a.status === 'Approved') {
    if (a.staffPersonId !== x.c.person.id && a.createdBy !== x.c.person.id) throw forbidden('NOT_ALLOWED', 'Only the person who applied can cancel this leave.');
    if (a.from <= x.c.today) throw new HttpError(409, 'ALREADY_STARTED', 'This leave has started. Ask to shorten it instead.');
    assertMonthOpenForLeave(db, x.s.id, a.from, a.to);
    cancelApproved(db, a, x.c.person, (body.reason ?? '').trim() || 'Cancelled by the applicant', false, ctx.now);
  } else throw new HttpError(409, 'NOT_ALLOWED', 'This leave cannot be cancelled now.');
  return detailDto(x, a);
});

route('POST', '/schools/:id/leave/applications/:aid/shorten', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  const a = findApp(x, ctx.params.aid);
  const body = validate(shortenSchema, ctx.body ?? {});
  const db = x.c.db;
  if (a.staffPersonId !== x.c.person.id && a.createdBy !== x.c.person.id) throw forbidden('NOT_ALLOWED', 'Only the person who applied can ask for this.');
  if (a.status !== 'Approved') throw new HttpError(409, 'NOT_ALLOWED', 'Only approved leave can be shortened.');
  const end = a.endedOn ?? a.to;
  if (end < x.c.today) throw new HttpError(409, 'ALREADY_ENDED', 'This leave has already ended.');
  if (a.from > x.c.today) throw new HttpError(409, 'NOT_STARTED', 'This leave has not started. Cancel it instead.');
  if (body.lastDay < a.from || body.lastDay >= end) throw badRequest('VALIDATION_ERROR', 'Pick the last day you were away.', { lastDay: 'Pick the last day you were away.' });
  assertMonthOpenForLeave(db, x.s.id, a.from, end);
  const st = db.staff.find((q) => q.id === a.staffId);
  if (!st) throw notFound('This staff member was not found.');
  const chain = buildChain({
    kinds: stepsFor(matrixOf(db, a.orgId).rows.find((r) => r.action === 'leave_shorten'), 1),
    reportingHeadIds: reportingHeadOf(db, st, x.c.today),
    principalIds: principalsOf(db, x.s.id, x.c.today),
    makerId: x.c.person.id,
    makerIsPrincipal: x.c.kind === 'school' && x.c.assignment.roleKey === 'principal' && a.staffPersonId === x.c.person.id,
    trusteeAvailable: db.assignments.some((q) => q.kind === 'trust' && q.orgId === a.orgId && (q.level === 'Owner' || q.level === 'Approver') && q.personId !== x.c.person.id),
    away: new Map(),
  });
  if (!chain.ok) throw badRequest('NO_APPROVER', 'No one can approve this. Ask the Owner to add an Approver.');
  raiseRequest(
    db,
    {
      orgId: a.orgId,
      action: 'leave_shorten',
      schoolId: a.schoolId,
      recordKind: 'leave_shorten',
      recordId: a.id,
      amount: 0,
      title: `${staffName(db, st)}: back after ${body.lastDay} (${a.no})`,
      detail: `Leave ${spanText(a.from, a.to)} shortened to end on ${body.lastDay}.`,
      maker: x.c.person,
      steps: chain.steps,
      payload: { lastDay: body.lastDay, leaveNo: a.no },
    },
    ctx.now,
    x.c.today,
  );
  return detailDto(x, a);
});

route('POST', '/schools/:id/leave/applications/:aid/documents', (ctx) => {
  const x = open(ctx);
  guard(x.c, x.s);
  const a = findApp(x, ctx.params.aid);
  const body = validate(documentsSchema, ctx.body ?? {});
  if (!a.docDueBy) throw new HttpError(409, 'DOCUMENT_NOT_DUE', 'No document is due for this leave.');
  if (a.staffPersonId !== x.c.person.id && a.createdBy !== x.c.person.id) throw forbidden('NOT_ALLOWED', 'Only the person who applied can add this.');
  a.attachments.push(...body.attachments);
  delete a.docDueBy;
  logEvent('leave_document_added', a.no, x.c.person.id);
  return detailDto(x, a);
});

/* ---------- calendar ---------- */

route('GET', '/schools/:id/leave/calendar', (ctx) => {
  const x = open(ctx);
  const { c, s } = x;
  const month = /^\d{4}-\d{2}$/.test(ctx.query.month ?? '') ? (ctx.query.month as string) : c.today.slice(0, 7);
  const first = `${month}-01`;
  const last = addDaysIso(`${month}-01`, 31).slice(0, 7) === month ? addDaysIso(first, 30) : addDaysIso(`${addDaysIso(first, 31).slice(0, 7)}-01`, -1);
  const year = currentLeaveYear(c.db, s.id, first) ?? currentLeaveYear(c.db, s.id, c.today);
  const cal = year ? calendarOf(c.db, year) : undefined;
  const offDays = cal
    ? eachDate(first, last).flatMap((d) => {
        const h = cal.holidays.get(d);
        if (h) return [{ date: d, label: h }];
        const k = dayKindOf(d, [...cal.workDays], cal.saturdayRule);
        return k.kind === 'weekly_off' ? [{ date: d, label: k.label }] : [];
      })
    : [];
  const myDept = x.staff?.departmentId ?? '';
  const wanted = x.can.reasons ? ctx.query.departmentId || '' : myDept;
  const away: CalendarAwayDto[] = [];
  for (const a of c.db.leaveApplications) {
    if (a.schoolId !== s.id || a.from > last || (a.endedOn ?? a.to) < first) continue;
    if (a.status === 'Cancelled' || a.status === 'Rejected') continue;
    if (a.status === 'Pending' && !x.can.reasons) continue;
    const st = c.db.staff.find((q) => q.id === a.staffId);
    if (!st || (wanted && st.departmentId !== wanted)) continue;
    away.push({
      staffId: st.id,
      name: staffName(c.db, st),
      designation: designationOf(c.db, st)?.name ?? '',
      from: a.from,
      to: a.endedOn ?? a.to,
      days: a.days,
      half: a.parts[0]?.half ?? 'none',
      pending: a.status === 'Pending',
      typeCode: x.can.reasons ? partsText(a) : null,
      applicationId: x.can.reasons ? a.id : null,
    });
  }
  away.sort((p, q) => p.from.localeCompare(q.from) || p.name.localeCompare(q.name));
  const dto: LeaveCalendarDto = { month, offDays, away, departments: deptOptions(c.db, s), departmentId: wanted || null, can: x.can };
  return dto;
});

/* ---------- types and policy ---------- */

function typeDto(db: MockDb, t: { id: string; code: string } & LeaveTypeFacts): LeaveTypeDto {
  const { id: tid, ...rest } = t;
  return { id: tid, ...rest, inUse: db.leaveApplications.some((a) => a.schoolId === (t as unknown as { schoolId: string }).schoolId && a.status === 'Pending' && a.parts.some((p) => p.typeCode === t.code)) };
}

function previewLines(db: MockDb, schoolId: string): string[] {
  const types = typesOf(db, schoolId).filter((t) => t.usesBalance && !t.statutory && t.status === 'Active');
  return STAFF_CATEGORIES.map((cat) => {
    const bits = types.map((t) => ({ t, p: policyOf(db, schoolId, t.code, cat) })).filter((x) => x.p && x.p.days > 0).map((x) => `${x.p?.days} ${x.t.code}`);
    const who = cat === 'Teaching' ? 'Teachers' : 'Office staff';
    return bits.length > 0 ? `${who} get ${bits.length > 1 ? `${bits.slice(0, -1).join(', ')} and ${bits[bits.length - 1]}` : bits[0]} a year.` : `${who} get no leave with a balance.`;
  });
}

function policyDto(x: Ctx): LeavePolicyDto {
  const { c, s } = x;
  const db = c.db;
  const settings = settingsOf(db, s.id);
  const year = currentLeaveYear(db, s.id, c.today);
  const lock = schoolLock(c, s);
  const readOnlyReason = lock ? lock.message : x.can.manage ? (year && year.status === 'closed' && !year.reopen ? `${year.name} is closed. It is read-only.` : null) : NO_MANAGE;
  const rows: PolicyRowDto[] = db.leavePolicies
    .filter((p) => p.schoolId === s.id)
    .map((p) => ({ typeCode: p.typeCode, category: p.category, days: p.days, credit: p.credit, proRata: p.proRata, employment: [...p.employment], waitDays: p.waitDays, carryLimit: p.carryLimit, encashment: p.encashment, encashDays: p.encashDays, effectiveFrom: p.effectiveFrom }));
  return {
    types: typesOf(db, s.id).map((t) => typeDto(db, t)),
    rows,
    settings: { saturdayHalf: settings.saturdayHalf, sandwich: settings.sandwich, applyToday: settings.applyToday, sickAfterReturn: settings.sickAfterReturn, reminderHours: settings.reminderHours },
    saved: settings.saved,
    updatedBy: settings.updatedBy,
    updatedAt: settings.updatedAt,
    saturdayIsHalf: year?.saturdayRule === 'all_half_day',
    yearName: year?.name ?? null,
    yearStart: year?.start ?? null,
    preview: previewLines(db, s.id),
    can: x.can,
    readOnlyReason,
  };
}

function openPolicy(ctx: RequestCtx): Ctx {
  const x = open(ctx);
  if (!x.can.read) throw forbidden('NOT_ALLOWED', NO_READ);
  return x;
}

function requireManage(x: Ctx): void {
  guard(x.c, x.s);
  if (!x.can.manage) throw forbidden('NOT_ALLOWED', NO_MANAGE);
  const year = currentLeaveYear(x.c.db, x.s.id, x.c.today);
  if (year && year.status === 'closed' && !year.reopen) throw new HttpError(403, 'YEAR_CLOSED', `${year.name} is closed. It is read-only.`);
}

route('GET', '/schools/:id/leave/policy', (ctx) => policyDto(openPolicy(ctx)));
route('GET', '/schools/:id/leave/types', (ctx) => {
  const x = openPolicy(ctx);
  return typesOf(x.c.db, x.s.id).map((t) => typeDto(x.c.db, t));
});

route('PUT', '/schools/:id/leave/policy', (ctx) => {
  const x = openPolicy(ctx);
  requireManage(x);
  const body = validate(policySchema, ctx.body);
  const db = x.c.db;
  const year = currentLeaveYear(db, x.s.id, x.c.today);
  const codes = new Set(typesOf(db, x.s.id).map((t) => t.code));
  for (const r of body.rows) if (!codes.has(r.typeCode)) throw badRequest('VALIDATION_ERROR', 'Unknown leave type.', { typeCode: 'Unknown leave type.' });
  // lowering a quota below days already used (brief R6): warn first
  if (!body.confirmBelowUsed && year) {
    let count = 0;
    for (const r of body.rows) {
      const old = policyOf(db, x.s.id, r.typeCode, r.category);
      if (!old || r.days >= old.days) continue;
      for (const st of db.staff.filter((q) => q.schoolId === x.s.id && q.status !== 'left' && categoryOf(db, q) === r.category)) {
        if (balanceRow(db, st.id, r.typeCode, year.id).used > r.days) count++;
      }
    }
    if (count > 0) throw new HttpError(409, 'BELOW_USED', `${count} ${count === 1 ? 'person has' : 'people have'} already used more than this. Their balances will show negative.`, { details: { count } });
  }
  for (const r of body.rows) {
    const cur = policyOf(db, x.s.id, r.typeCode, r.category);
    if (cur) Object.assign(cur, { ...r, employment: [...r.employment] });
    else db.leavePolicies.push({ id: id('lvp'), schoolId: x.s.id, ...r, employment: [...r.employment] });
  }
  const st = settingsOf(db, x.s.id);
  Object.assign(st, body.settings, { saved: true, updatedBy: x.c.person.name, updatedAt: ctx.now });
  logEvent('leave_policy_saved', `Leave policy saved by ${x.c.person.name}`, x.c.person.id);
  return policyDto(x);
});

route('POST', '/schools/:id/leave/types', (ctx) => {
  const x = openPolicy(ctx);
  requireManage(x);
  const body = validate(typeSchema, ctx.body);
  const db = x.c.db;
  const all = typesOf(db, x.s.id);
  if (all.length >= MAX_LEAVE_TYPES) throw badRequest('VALIDATION_ERROR', `You can have at most ${MAX_LEAVE_TYPES} leave types.`);
  if (all.some((t) => t.code === body.code)) throw badRequest('VALIDATION_ERROR', 'Code already used', { code: 'Code already used' });
  if (all.some((t) => t.name.toLowerCase() === body.name.toLowerCase())) throw badRequest('VALIDATION_ERROR', 'Already exists', { name: 'Already exists' });
  const fixed = fixKind(body);
  const rec = { id: id('lvt'), orgId: x.s.orgId, schoolId: x.s.id, ...fixed, system: false };
  db.leaveTypes.push(rec);
  logEvent('leave_type_added', `${rec.code} ${rec.name}`, x.c.person.id);
  return typeDto(db, rec);
});

/** Without pay is unpaid with no balance; Maternity has no half day (brief 3a). */
function fixKind<T extends { kind: string; paid: boolean; usesBalance: boolean; halfDay: boolean; statutory: boolean }>(t: T): T {
  if (t.kind === 'Without pay') return { ...t, paid: false, usesBalance: false };
  if (t.kind === 'On duty') return { ...t, usesBalance: false };
  if (t.kind === 'Maternity') return { ...t, halfDay: false, statutory: true };
  return t;
}

route('PATCH', '/schools/:id/leave/types/:tid', (ctx) => {
  const x = openPolicy(ctx);
  requireManage(x);
  const db = x.c.db;
  const cur = db.leaveTypes.find((t) => t.id === ctx.params.tid && t.schoolId === x.s.id);
  if (!cur) throw notFound('This leave type was not found.');
  const body = validate(typeSchema, ctx.body);
  if (body.code !== cur.code) throw badRequest('VALIDATION_ERROR', 'The code cannot be changed.', { code: 'The code cannot be changed.' });
  if (typesOf(db, x.s.id).some((t) => t.id !== cur.id && t.name.toLowerCase() === body.name.toLowerCase())) throw badRequest('VALIDATION_ERROR', 'Already exists', { name: 'Already exists' });
  if (cur.system && (body.kind !== cur.kind || body.paid !== cur.paid || body.statutory !== cur.statutory)) throw new HttpError(409, 'SYSTEM_TYPE', 'This is a system leave type.');
  if (body.status === 'Off' && db.leaveApplications.some((a) => a.schoolId === x.s.id && a.status === 'Pending' && a.parts.some((p) => p.typeCode === cur.code))) throw new HttpError(409, 'TYPE_IN_USE', 'Pending applications use this type.');
  Object.assign(cur, fixKind(body));
  logEvent('leave_type_changed', `${cur.code} ${cur.name}`, x.c.person.id);
  return typeDto(db, cur);
});

/* ---------- balances ---------- */

const liveStaff = (db: MockDb, s: SchoolRecord): StaffRecord[] => db.staff.filter((st) => st.schoolId === s.id && st.status !== 'left');

route('GET', '/schools/:id/leave/balances', (ctx) => {
  const x = openPolicy(ctx);
  const { c, s } = x;
  const db = c.db;
  const year = currentLeaveYear(db, s.id, c.today);
  const dept = ctx.query.departmentId || '';
  const code = ctx.query.typeCode || '';
  const q = (ctx.query.q ?? '').trim().toLowerCase();
  const page = Math.max(1, Number(ctx.query.page) || 1);
  const types = typesOf(db, s.id).filter((t) => t.usesBalance && t.status === 'Active');
  const shown = code ? types.filter((t) => t.code === code) : types;
  let staff = liveStaff(db, s).filter((st) => (!dept || st.departmentId === dept) && (!q || staffName(db, st).toLowerCase().includes(q) || st.id.toLowerCase().includes(q)));
  staff = staff.sort((a, b) => staffName(db, a).localeCompare(staffName(db, b)));
  const slice = staff.slice((page - 1) * PAGE, page * PAGE);
  const rows: BalanceRowDto[] = slice.map((st) => {
    if (year) ensureCredits(db, st, year, c.today, ctx.now);
    const lwp = year ? db.leaveApplications.filter((a) => a.staffId === st.id && a.yearId === year.id && a.status === 'Approved').reduce((n, a) => n + a.parts.filter((p) => p.typeCode === 'LWP').reduce((m, p) => m + p.days, 0), 0) : 0;
    return {
      staffId: st.id,
      name: staffName(db, st),
      designation: designationOf(db, st)?.name ?? '',
      department: departmentOfId(db, st.departmentId)?.name ?? '',
      category: categoryOf(db, st),
      cells: shown.map((t) => {
        const b = year ? balanceRow(db, st.id, t.code, year.id) : { allowed: 0, used: 0, pending: 0, available: 0 };
        return { typeCode: t.code, allowed: b.allowed, used: b.used, pending: b.pending, left: b.available, noBalance: false };
      }),
      lwpDays: lwp,
    };
  });
  const dto: LeaveBalancesDto = {
    year: yearDto(year),
    types: shown.map((t) => ({ code: t.code, name: t.name })),
    rows,
    total: staff.length,
    page,
    pageSize: PAGE,
    departments: deptOptions(db, s),
    can: x.can,
    readOnlyReason: x.can.manage ? null : NO_MANAGE_BALANCES,
  };
  return dto;
});

route('GET', '/schools/:id/leave/staff', (ctx) => {
  const x = open(ctx);
  if (!x.can.onBehalf && !x.can.manage) throw forbidden('NOT_ALLOWED', NO_READ);
  const q = (ctx.query.q ?? '').trim().toLowerCase();
  return liveStaff(x.c.db, x.s)
    .filter((st) => !q || staffName(x.c.db, st).toLowerCase().includes(q) || st.id.toLowerCase().includes(q))
    .sort((a, b) => staffName(x.c.db, a).localeCompare(staffName(x.c.db, b)))
    .slice(0, 30)
    .map((st) => ({ staffId: st.id, name: staffName(x.c.db, st), designation: designationOf(x.c.db, st)?.name ?? '', department: departmentOfId(x.c.db, st.departmentId)?.name ?? '' }));
});

function adjustProblem(db: MockDb, s: SchoolRecord, yearId: string, i: AdjustBalanceInput): string | null {
  const st = staffByCode(db, s.id, i.staffId);
  if (!st || st.status === 'left') return 'This staff member was not found.';
  const t = typeOf(db, s.id, i.typeCode);
  if (!t || !t.usesBalance) return 'Choose a leave type that has a balance.';
  if (!isHalfStep(i.days)) return 'Use steps of 0.5.';
  if (i.kind === 'Opening' && (i.days < 0 || i.days > OPENING_MAX)) return ADJUST_RANGE_TEXT('Opening');
  if (i.kind === 'Adjustment' && (i.days < ADJUST_MIN || i.days > ADJUST_MAX || i.days === 0)) return ADJUST_RANGE_TEXT('Adjustment');
  if (i.kind === 'Opening' && db.leaveLedger.some((e) => e.staffId === st.id && e.typeCode === t.code && e.yearId === yearId && e.kind === 'Opening')) return 'Opening balance already set; use an adjustment.';
  return null;
}

const pendingAdjustment = (db: MockDb, staffId: string, typeCode: string): boolean =>
  db.approvalRequests.some((r) => r.action === 'balance_adjustment' && isOpen(r.status) && Array.isArray(r.payload?.rows) && (r.payload.rows as { staffId: string; typeCode: string }[]).some((l) => l.staffId === staffId && l.typeCode === typeCode));

route('POST', '/schools/:id/leave/balances/adjust', (ctx) => {
  const x = openPolicy(ctx);
  requireManage(x);
  const body = validate(adjustSchema, ctx.body);
  const db = x.c.db;
  const year = currentLeaveYear(db, x.s.id, x.c.today);
  if (!year) throw badRequest('VALIDATION_ERROR', 'There is no academic year for today.');
  const input: AdjustBalanceInput = body;
  const problem = adjustProblem(db, x.s, year.id, input);
  if (problem) throw badRequest('VALIDATION_ERROR', problem, { [problem.includes('Opening') ? 'kind' : problem.includes('type') ? 'typeCode' : 'days']: problem });
  if (pendingAdjustment(db, body.staffId, body.typeCode)) throw new HttpError(409, 'ADJUSTMENT_WAITING', 'An adjustment is already waiting.');
  const st = staffByCode(db, x.s.id, body.staffId) as StaffRecord;
  const req = raiseRequest(
    db,
    {
      orgId: x.s.orgId,
      action: 'balance_adjustment',
      schoolId: x.s.id,
      recordKind: 'leave_adjust',
      recordId: id('adj'),
      amount: 0,
      title: `Leave balance: ${staffName(db, st)} ${body.typeCode} ${body.days > 0 ? '+' : ''}${body.days}`,
      detail: body.reason.trim(),
      maker: x.c.person,
      payload: { rows: [{ staffId: body.staffId, typeCode: body.typeCode, days: body.days, kind: body.kind }], yearId: year.id, reason: body.reason.trim() },
    },
    ctx.now,
    x.c.today,
  );
  const dto: AdjustResultDto = { requestId: req.id, requestNo: `REQ-${String(req.seq).padStart(4, '0')}` };
  return dto;
});

function checkImport(x: Ctx, rows: { staffCode: string; typeCode: string; days: number }[]): ImportCheckDto {
  const db = x.c.db;
  const year = currentLeaveYear(db, x.s.id, x.c.today);
  const seen = new Set<string>();
  const out = rows.map((r, i) => {
    const st = staffByCode(db, x.s.id, r.staffCode.trim());
    const key = `${r.staffCode.trim()}|${r.typeCode.trim().toUpperCase()}`;
    let message: string | null = null;
    if (!st) message = 'Staff code not found.';
    else if (!year) message = 'There is no academic year for today.';
    else {
      message = adjustProblem(db, x.s, year.id, { staffId: st.id, typeCode: r.typeCode.trim().toUpperCase(), kind: 'Opening', days: r.days, reason: '' });
      if (!message && seen.has(key)) message = 'This staff member and type appear twice.';
      if (!message && pendingAdjustment(db, st.id, r.typeCode.trim().toUpperCase())) message = 'An adjustment is already waiting.';
    }
    seen.add(key);
    return { line: i + 2, staffCode: r.staffCode.trim(), staffName: st ? staffName(db, st) : null, typeCode: r.typeCode.trim().toUpperCase(), days: r.days, ok: !message, message };
  });
  return { rows: out, okCount: out.filter((r) => r.ok).length, errorCount: out.filter((r) => !r.ok).length };
}

route('POST', '/schools/:id/leave/balances/import/check', (ctx) => {
  const x = openPolicy(ctx);
  requireManage(x);
  return checkImport(x, validate(importSchema, ctx.body).rows);
});

route('POST', '/schools/:id/leave/balances/import', (ctx) => {
  const x = openPolicy(ctx);
  requireManage(x);
  const body = validate(importSchema, ctx.body);
  const check = checkImport(x, body.rows);
  if (check.errorCount > 0) throw badRequest('VALIDATION_ERROR', `${check.errorCount} ${check.errorCount === 1 ? 'row has' : 'rows have'} a problem. Fix the file and check it again.`);
  const year = currentLeaveYear(x.c.db, x.s.id, x.c.today);
  if (!year) throw badRequest('VALIDATION_ERROR', 'There is no academic year for today.');
  const req = raiseRequest(
    x.c.db,
    {
      orgId: x.s.orgId,
      action: 'balance_adjustment',
      schoolId: x.s.id,
      recordKind: 'leave_adjust',
      recordId: id('adj'),
      amount: 0,
      title: `Opening leave balances (${check.rows.length} lines)`,
      detail: `Opening balances for ${year.name} from a file.`,
      maker: x.c.person,
      payload: { rows: check.rows.map((r) => ({ staffId: r.staffCode, typeCode: r.typeCode, days: r.days, kind: 'Opening' })), yearId: year.id, reason: 'Opening balance from a file' },
    },
    ctx.now,
    x.c.today,
  );
  const dto: AdjustResultDto = { requestId: req.id, requestNo: `REQ-${String(req.seq).padStart(4, '0')}` };
  return dto;
});

/* keep helpers referenced by exports below in one place */
export { actionLabel, carryForward, daysText, STARTER_NOTE, STARTER_TYPES, awayOn };
export type { StaffCategory };
