import type {
  EnrolmentDto,
  EnrolmentsDto,
  EnrolStudentDto,
  ServiceDto,
  ServicePreviewDto,
  ServicesDto,
  StopResultDto,
} from '@/api/dto/services';
import { rupeeText } from '@/domain/fees';
import { CLASS_LABELS } from '@/domain/school';
import {
  addMonths,
  billingOfHead,
  chargeTotal,
  DEPT_ONLY,
  FEES_FIXED,
  HEAD_LOCKED,
  monthLabel,
  monthOf,
  monthProblem,
  NAME_TAKEN,
  ONLY_PRINCIPAL_SWITCHES,
  OPTION_IN_USE,
  serviceCharges,
  serviceProblems,
  YEAR_CLOSED_SERVICE,
} from '@/domain/services';
import { id } from '@/lib/ids';
import { changeOptionSchema, enrolSchema, serviceSchema, servicePreviewSchema, stopServiceSchema } from '@/lib/validationFees';
import type { MockDb, SchoolRecord, ServiceEnrolmentRecord, ServiceRecord } from '../db';
import { feeAccess, headedDepartments, requireFee, type FeeAcc } from '../feeAccess';
import { billEnrolment, ensureBilled, ensureFeeDefaults, instalmentLabel, rebillStudent, serviceTiming } from '../feeService';
import { badRequest, forbidden, notFound } from '../http';
import { route, type RequestCtx } from '../server';
import { logEvent, sendMessage } from '../services';
import { validate } from './auth';
import { caller, fieldError, findSchool, type Caller } from './schools';

/**
 * Flow 11b (22 to 24): optional services, their options and enrolments. Staff only; there are no parent requests.
 * A service is switched off, never deleted. An enrolment bills whole months (BR-18-02) and its items follow the child's structure
 * instalments (`billEnrolment`). A boarding service moves the child to the Boarder amounts of the structure while Active.
 */

const NO_VIEW = 'Your role cannot open services.';

interface Ctx {
  c: Caller;
  s: SchoolRecord;
  acc: FeeAcc;
  /** Departments the caller heads at this school. */
  heads: Set<string>;
  /** A department head without wider access: sees their own department's services only. */
  deptView: boolean;
}

function open(ctx: RequestCtx): Ctx {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const acc = feeAccess(c);
  // the Principal heads Academic but only reads services (brief section 1)
  const heads = acc.principal ? new Set<string>() : headedDepartments(c, s);
  if (!acc.services && heads.size === 0) throw forbidden('NOT_ALLOWED', NO_VIEW);
  ensureFeeDefaults(c.db, c.org.id, ctx.now);
  return { c, s, acc, heads, deptView: !acc.services };
}

/** The office, or the head of the service's department, may enrol, change and stop. */
const canActOn = (x: Ctx, svc: ServiceRecord): boolean => x.acc.serviceDo || x.heads.has(svc.departmentId);

function mustAct(x: Ctx, svc: ServiceRecord): void {
  requireFee(x.c, x.s, canActOn(x, svc), DEPT_ONLY);
}

/** The year services are billed in: the current year, with the months an enrolment may start in. */
function yearOf(x: Ctx): { year: MockDb['academicYears'][number] | undefined; first: string | null; last: string | null; closed: boolean } {
  const year = x.c.db.academicYears.find((y) => y.schoolId === x.s.id && y.status === 'current');
  if (!year) return { year, first: null, last: null, closed: true };
  const start = monthOf(year.start);
  const now = monthOf(x.c.today);
  const first = now > start ? now : start;
  const last = monthOf(year.end);
  return { year, first, last, closed: first > last };
}

function mustBeOpenYear(x: Ctx): NonNullable<ReturnType<typeof yearOf>['year']> & { first: string; last: string } {
  const y = yearOf(x);
  if (!y.year || y.closed || !y.first || !y.last) throw forbidden('YEAR_CLOSED', YEAR_CLOSED_SERVICE);
  return { ...y.year, first: y.first, last: y.last };
}

const nameOf = (db: MockDb, studentId: string): string => {
  const st = db.students.find((s) => s.id === studentId);
  return st ? `${st.firstName} ${st.lastName}` : '';
};

function classLabel(db: MockDb, studentId: string, yearId: string): string {
  const en = db.enrolments.find((e) => e.studentId === studentId && e.yearId === yearId);
  const key = en && db.classes.find((k) => k.id === en.classId)?.key;
  return key ? CLASS_LABELS[key] : '';
}

function headPerson(db: MockDb, departmentId: string): { name: string; mobile: string } | null {
  const dep = db.departments.find((d) => d.id === departmentId);
  const staff = dep?.headStaffId ? db.staff.find((st) => st.id === dep.headStaffId) : undefined;
  const person = staff && db.people.find((p) => p.id === staff.personId);
  return person ? { name: person.name, mobile: person.mobile } : null;
}

/** Every add, edit, switch, enrol, change and stop tells the department head (outbox only in the mock). */
function tellHead(db: MockDb, svc: ServiceRecord, text: string): void {
  const head = headPerson(db, svc.departmentId);
  if (head?.mobile) sendMessage('sms', head.mobile, text);
}

const live = (e: ServiceEnrolmentRecord): boolean => e.status === 'Active' || e.status === 'Stopped';

/* ---------- the list ---------- */

function serviceDto(x: Ctx, svc: ServiceRecord, closed: boolean): ServiceDto {
  const { db } = x.c;
  const dep = db.departments.find((d) => d.id === svc.departmentId);
  const head = db.feeHeads.find((h) => h.id === svc.headId);
  const account = db.feeAccounts.find((a) => a.id === head?.accountId);
  const rows = db.serviceEnrolments.filter((e) => e.serviceId === svc.id);
  return {
    id: svc.id,
    name: svc.name,
    description: svc.description,
    departmentId: svc.departmentId,
    departmentName: dep?.name ?? '',
    headName: headPerson(db, svc.departmentId)?.name ?? null,
    feeHeadId: svc.headId,
    feeHeadName: head?.name ?? '',
    accountName: account ? account.shortName || account.holder : '',
    billing: svc.billing,
    boarding: svc.boarding,
    offered: svc.offered,
    options: svc.options.map((o) => ({ id: o.id, label: o.label, fee: o.fee, enrolled: rows.filter((e) => e.optionId === o.id && e.status === 'Active').length, billed: rows.some((e) => e.optionId === o.id && live(e)) })),
    enrolled: rows.filter((e) => e.status === 'Active').length,
    locked: rows.some(live),
    can: { edit: x.acc.setup, enrol: canActOn(x, svc) && svc.offered && !closed },
  };
}

route('GET', '/schools/:id/fees/services', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const y = yearOf(x);
  const services = db.services.filter((s) => s.schoolId === x.s.id && (!x.deptView || x.heads.has(s.departmentId))).sort((a, b) => a.name.localeCompare(b.name));
  const dto: ServicesDto = {
    schoolId: x.s.id,
    yearName: y.year?.name ?? null,
    yearClosed: y.closed,
    deptView: x.deptView,
    services: services.map((s) => serviceDto(x, s, y.closed)),
    departments: db.departments
      .filter((d) => d.schoolId === x.s.id && d.on)
      .map((d) => ({ id: d.id, name: d.name, headName: headPerson(db, d.id)?.name ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    feeHeads: db.feeHeads
      .filter((h) => h.orgId === x.c.org.id && h.type === 'Optional service' && h.active)
      .map((h) => ({ id: h.id, name: h.name, accountName: (() => { const a = db.feeAccounts.find((k) => k.id === h.accountId); return a ? a.shortName || a.holder : ''; })(), billing: billingOfHead(h.billing) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    can: { add: x.acc.setup, act: x.acc.serviceDo || x.heads.size > 0, enrol: (x.acc.serviceDo || x.heads.size > 0) && !y.closed, switchOffered: x.acc.principal },
    reason: x.acc.setup || x.acc.serviceDo || x.heads.size > 0 ? null : x.acc.readOnlyReason,
    firstMonth: y.first,
    lastMonth: y.last,
  };
  return dto;
});

/* ---------- add, edit, switch ---------- */

interface Checked {
  name: string;
  description: string;
  departmentId: string;
  headId: string;
  billing: ServiceRecord['billing'];
  boarding: boolean;
  options: { id?: string | undefined; label: string; fee: number }[];
}

function checkService(x: Ctx, body: unknown, current?: ServiceRecord): Checked {
  const { db } = x.c;
  const v = validate(serviceSchema, body);
  const fields = serviceProblems(v);
  const name = v.name.trim();
  if (!fields.name && db.services.some((s) => s.schoolId === x.s.id && s.id !== current?.id && s.name.toLowerCase() === name.toLowerCase())) fields.name = NAME_TAKEN;
  const dep = db.departments.find((d) => d.id === v.departmentId && d.schoolId === x.s.id && (d.on || d.id === current?.departmentId));
  if (!dep) fields.departmentId = 'Pick a department';
  const head = db.feeHeads.find((h) => h.id === v.headId && h.orgId === x.c.org.id && h.type === 'Optional service' && (h.active || h.id === current?.headId));
  if (!head) fields.headId = 'Pick a fee head of type Optional service';
  if (Object.keys(fields).length > 0) throw badRequest(fields.name === NAME_TAKEN && Object.keys(fields).length === 1 ? 'DUPLICATE_NAME' : 'VALIDATION_ERROR', Object.values(fields)[0] ?? 'Check the highlighted fields.', fields);
  return { name, description: (v.description ?? '').trim(), departmentId: v.departmentId, headId: v.headId, billing: billingOfHead(head?.billing ?? ''), boarding: v.boarding, options: v.options.map((o) => ({ id: o.id, label: o.label.trim(), fee: o.fee })) };
}

route('POST', '/schools/:id/fees/services', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const { db } = x.c;
  const v = checkService(x, ctx.body);
  const svc: ServiceRecord = {
    id: id('svc'),
    orgId: x.c.org.id,
    schoolId: x.s.id,
    name: v.name,
    description: v.description,
    departmentId: v.departmentId,
    headId: v.headId,
    billing: v.billing,
    boarding: v.boarding,
    offered: true,
    options: v.options.map((o) => ({ id: id('sop'), label: o.label, fee: o.fee })),
    createdBy: x.c.person.name,
    createdAt: ctx.now,
    updatedAt: ctx.now,
  };
  db.services.push(svc);
  logEvent('service_added', `${svc.name} at ${x.s.name} by ${x.c.person.name}`, x.c.person.id);
  tellHead(db, svc, `${x.c.person.name} added the service ${svc.name} to your department.`);
  return serviceDto(x, svc, yearOf(x).closed);
});

function findService(x: Ctx, svid: string | undefined): ServiceRecord {
  const svc = x.c.db.services.find((s) => s.id === svid && s.schoolId === x.s.id);
  if (!svc || (x.deptView && !x.heads.has(svc.departmentId))) throw notFound('This service was not found.');
  return svc;
}

route('PUT', '/schools/:id/fees/services/:svid', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.setup);
  const { db } = x.c;
  const svc = findService(x, ctx.params.svid);
  const v = checkService(x, ctx.body, svc);
  const rows = db.serviceEnrolments.filter((e) => e.serviceId === svc.id && live(e));
  if (rows.length > 0) {
    if (v.headId !== svc.headId) throw fieldError('headId', HEAD_LOCKED, 'SERVICE_LOCKED');
    if (v.departmentId !== svc.departmentId) throw fieldError('departmentId', HEAD_LOCKED, 'SERVICE_LOCKED');
    if (v.boarding !== svc.boarding) throw fieldError('boarding', HEAD_LOCKED, 'SERVICE_LOCKED');
  }
  const kept = new Set(v.options.map((o) => o.id).filter((o): o is string => !!o));
  const fields: Record<string, string> = {};
  for (const o of svc.options) {
    if (!kept.has(o.id) && rows.some((e) => e.optionId === o.id)) fields.options = OPTION_IN_USE;
  }
  v.options.forEach((o, n) => {
    const old = svc.options.find((k) => k.id === o.id);
    if (old && o.fee !== old.fee && rows.some((e) => e.optionId === old.id)) fields[`options.${n}.fee`] = FEES_FIXED;
  });
  if (Object.keys(fields).length > 0) throw badRequest('FEES_FIXED', Object.values(fields)[0] ?? 'Check the highlighted fields.', fields);
  svc.name = v.name;
  svc.description = v.description;
  svc.departmentId = v.departmentId;
  svc.headId = v.headId;
  svc.billing = v.billing;
  svc.boarding = v.boarding;
  svc.options = v.options.map((o) => {
    const old = svc.options.find((k) => k.id === o.id);
    return { id: old?.id ?? id('sop'), label: o.label, fee: o.fee };
  });
  svc.updatedAt = ctx.now;
  for (const e of db.serviceEnrolments.filter((r) => r.serviceId === svc.id)) billEnrolment(db, e, ctx.now);
  logEvent('service_edited', `${svc.name} at ${x.s.name} by ${x.c.person.name}`, x.c.person.id);
  tellHead(db, svc, `${x.c.person.name} changed the service ${svc.name}.`);
  return serviceDto(x, svc, yearOf(x).closed);
});

route('PUT', '/schools/:id/fees/services/:svid/offered', (ctx) => {
  const x = open(ctx);
  requireFee(x.c, x.s, x.acc.principal, ONLY_PRINCIPAL_SWITCHES);
  const svc = findService(x, ctx.params.svid);
  const body = (ctx.body ?? {}) as { offered?: unknown };
  if (typeof body.offered !== 'boolean') throw fieldError('offered', 'Required');
  svc.offered = body.offered;
  svc.updatedAt = ctx.now;
  logEvent('service_switched', `${svc.name} ${svc.offered ? 'offered' : 'not offered'} at ${x.s.name} by ${x.c.person.name}`, x.c.person.id);
  tellHead(x.c.db, svc, `${x.c.person.name} switched ${svc.name} ${svc.offered ? 'on' : 'off'}.`);
  return serviceDto(x, svc, yearOf(x).closed);
});

/* ---------- enrolments ---------- */

function enrolmentDto(x: Ctx, e: ServiceEnrolmentRecord, closed: boolean): EnrolmentDto {
  const { db } = x.c;
  const svc = db.services.find((s) => s.id === e.serviceId);
  const opt = svc?.options.find((o) => o.id === e.optionId);
  const st = db.students.find((s) => s.id === e.studentId);
  return {
    id: e.id,
    studentId: e.studentId,
    studentName: nameOf(db, e.studentId),
    admissionNo: st?.admissionNo ?? '',
    className: classLabel(db, e.studentId, e.yearId),
    serviceId: e.serviceId,
    serviceName: svc?.name ?? '',
    optionId: e.optionId,
    optionLabel: opt?.label ?? '',
    fee: opt?.fee ?? 0,
    billing: svc?.billing ?? 'monthly',
    from: e.from,
    to: e.to,
    status: e.status,
    enteredBy: e.enteredBy,
    enteredAt: e.enteredAt,
    reason: e.reason ?? null,
    canAct: !!svc && e.status === 'Active' && !closed && canActOn(x, svc),
  };
}

route('GET', '/schools/:id/fees/services/enrolments', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const y = yearOf(x);
  const q = (ctx.query.q ?? '').trim().toLowerCase();
  const status = ctx.query.status;
  const rows = db.serviceEnrolments
    .filter((e) => e.schoolId === x.s.id && live(e))
    .filter((e) => {
      const svc = db.services.find((s) => s.id === e.serviceId);
      if (!svc || (x.deptView && !x.heads.has(svc.departmentId))) return false;
      if (ctx.query.serviceId && e.serviceId !== ctx.query.serviceId) return false;
      if (status === 'Active' || status === 'Stopped') if (e.status !== status) return false;
      if (ctx.query.classId) {
        const en = db.enrolments.find((n) => n.studentId === e.studentId && n.yearId === e.yearId);
        if (en?.classId !== ctx.query.classId) return false;
      }
      if (q) {
        const st = db.students.find((s) => s.id === e.studentId);
        if (!nameOf(db, e.studentId).toLowerCase().includes(q) && !(st?.admissionNo.toLowerCase().includes(q) ?? false)) return false;
      }
      return true;
    })
    .sort((a, b) => b.enteredAt - a.enteredAt || nameOf(db, a.studentId).localeCompare(nameOf(db, b.studentId)));
  const dto: EnrolmentsDto = {
    rows: rows.slice(0, 200).map((e) => enrolmentDto(x, e, y.closed)),
    total: rows.length,
    classes: y.year ? db.classes.filter((k) => k.schoolId === x.s.id && k.yearId === y.year?.id).map((k) => ({ id: k.id, label: CLASS_LABELS[k.key] })) : [],
  };
  return dto;
});

route('GET', '/schools/:id/fees/services/students', (ctx) => {
  const x = open(ctx);
  if (!x.acc.serviceDo && x.heads.size === 0) throw forbidden('NOT_ALLOWED', DEPT_ONLY);
  const { db } = x.c;
  const { year } = yearOf(x);
  const q = (ctx.query.q ?? '').trim().toLowerCase();
  if (!year || q.length < 2) return [];
  const svc = ctx.query.serviceId ? db.services.find((s) => s.id === ctx.query.serviceId && s.schoolId === x.s.id) : undefined;
  const out: EnrolStudentDto[] = [];
  for (const e of db.enrolments) {
    if (e.schoolId !== x.s.id || e.yearId !== year.id || !(e.status === 'active' || e.status === 'detained')) continue;
    const st = db.students.find((s) => s.id === e.studentId);
    if (!st) continue;
    const name = `${st.firstName} ${st.lastName}`;
    if (!name.toLowerCase().includes(q) && !st.admissionNo.toLowerCase().includes(q)) continue;
    const already = svc && db.serviceEnrolments.some((r) => r.studentId === st.id && r.serviceId === svc.id && r.status === 'Active');
    out.push({ id: st.id, name, admissionNo: st.admissionNo, className: classLabel(db, st.id, year.id), disabled: already && svc ? `${name} is already enrolled in ${svc.name}.` : null });
    if (out.length >= 20) break;
  }
  return out;
});

/** What an enrolment would bill, without writing anything. */
function previewOf(x: Ctx, svc: ServiceRecord, optionId: string, studentId: string, from: string, to: string | undefined): ServicePreviewDto {
  const { db } = x.c;
  const { year } = yearOf(x);
  const opt = svc.options.find((o) => o.id === optionId);
  if (!year || !opt) return { months: 0, total: 0, lines: [], text: '' };
  const timing = serviceTiming(db, studentId, year);
  const last = to ?? monthOf(year.end);
  const charges = serviceCharges({ billing: svc.billing, fee: opt.fee, from, to: last, groups: timing.groups, dues: timing.dues });
  const label = (no: number): string => (timing.structure ? instalmentLabel(timing.structure, no) : monthLabel(timing.groups[no - 1]?.[0] ?? from));
  const months = charges.reduce((n, c) => n + c.months, 0);
  const total = chargeTotal(charges);
  const text =
    svc.billing === 'one-time'
      ? `Billed once: ${rupeeText(opt.fee)} in ${label(charges[0]?.instalment ?? 1)}.`
      : `Billed from ${monthLabel(from)}: ${months} month${months === 1 ? '' : 's'}, ${rupeeText(total)} this year.`;
  return { months, total, lines: charges.map((c) => ({ instalment: c.instalment, label: label(c.instalment), months: c.months, amount: c.amount, due: c.due })), text };
}

route('POST', '/schools/:id/fees/services/preview', (ctx) => {
  const x = open(ctx);
  const body = validate(servicePreviewSchema, ctx.body);
  const svc = findService(x, body.serviceId);
  const month = monthProblem(body.from, '0000-01', '9999-12');
  if (month) throw fieldError('from', month);
  return previewOf(x, svc, body.optionId, body.studentId, body.from, body.to);
});

function afterChange(x: Ctx, svc: ServiceRecord, studentId: string, yearId: string, now: number): void {
  if (!svc.boarding) return;
  ensureBilled(x.c.db, studentId, yearId, now);
  rebillStudent(x.c.db, studentId, yearId, now);
}

route('POST', '/schools/:id/fees/services/enrolments', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const body = validate(enrolSchema, ctx.body);
  const svc = findService(x, body.serviceId);
  mustAct(x, svc);
  const year = mustBeOpenYear(x);
  if (!svc.offered) throw fieldError('serviceId', 'This service is not offered.', 'NOT_OFFERED');
  const en = db.enrolments.find((e) => e.studentId === body.studentId && e.schoolId === x.s.id && e.yearId === year.id && (e.status === 'active' || e.status === 'detained'));
  if (!en) throw fieldError('studentId', 'Pick a student of this school.');
  const name = nameOf(db, body.studentId);
  if (db.serviceEnrolments.some((r) => r.studentId === body.studentId && r.serviceId === svc.id && r.status === 'Active')) throw fieldError('studentId', `${name} is already enrolled in ${svc.name}.`, 'ALREADY_ENROLLED');
  if (!svc.options.some((o) => o.id === body.optionId)) throw fieldError('optionId', 'Pick an option');
  const problem = monthProblem(body.from, year.first, year.last);
  if (problem) throw fieldError('from', problem);
  const rec: ServiceEnrolmentRecord = { id: id('sen'), orgId: x.c.org.id, schoolId: x.s.id, serviceId: svc.id, optionId: body.optionId, studentId: body.studentId, yearId: year.id, from: body.from, to: year.last, status: 'Active', enteredBy: x.c.person.name, enteredAt: ctx.now };
  db.serviceEnrolments.push(rec);
  ensureBilled(db, body.studentId, year.id, ctx.now);
  billEnrolment(db, rec, ctx.now);
  afterChange(x, svc, body.studentId, year.id, ctx.now);
  logEvent('service_enrolled', `${nameOf(db, body.studentId)} in ${svc.name} from ${monthLabel(body.from)} by ${x.c.person.name}`, x.c.person.id);
  tellHead(db, svc, `${name} is enrolled in ${svc.name} from ${monthLabel(body.from)}.`);
  return enrolmentDto(x, rec, false);
});

function findEnrolment(x: Ctx, eid: string | undefined): { rec: ServiceEnrolmentRecord; svc: ServiceRecord } {
  const rec = x.c.db.serviceEnrolments.find((e) => e.id === eid && e.schoolId === x.s.id);
  const svc = rec && x.c.db.services.find((s) => s.id === rec.serviceId);
  if (!rec || !svc || (x.deptView && !x.heads.has(svc.departmentId))) throw notFound('This enrolment was not found.');
  return { rec, svc };
}

route('PUT', '/schools/:id/fees/services/enrolments/:eid/option', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const { rec, svc } = findEnrolment(x, ctx.params.eid);
  mustAct(x, svc);
  const year = mustBeOpenYear(x);
  const body = validate(changeOptionSchema, ctx.body);
  if (rec.status !== 'Active') throw badRequest('NOT_ACTIVE', 'This enrolment has stopped.');
  if (!svc.options.some((o) => o.id === body.optionId)) throw fieldError('optionId', 'Pick an option');
  if (body.optionId === rec.optionId) throw fieldError('optionId', 'Pick a different option');
  const first = year.first > rec.from ? year.first : rec.from;
  const problem = monthProblem(body.from, first, year.last);
  if (problem) throw fieldError('from', problem);
  const label = svc.options.find((o) => o.id === body.optionId)?.label ?? '';
  let result = rec;
  if (body.from === rec.from || svc.billing === 'one-time') {
    // same month the row started, or a one-time fee: the option is replaced in place
    rec.optionId = body.optionId;
    billEnrolment(db, rec, ctx.now);
  } else {
    const next: ServiceEnrolmentRecord = { id: id('sen'), orgId: rec.orgId, schoolId: rec.schoolId, serviceId: rec.serviceId, optionId: body.optionId, studentId: rec.studentId, yearId: rec.yearId, from: body.from, to: rec.to, status: 'Active', enteredBy: x.c.person.name, enteredAt: ctx.now, previousId: rec.id };
    rec.to = addMonths(body.from, -1);
    rec.status = 'Stopped';
    rec.stoppedBy = x.c.person.name;
    rec.stoppedAt = ctx.now;
    rec.reason = `Changed to ${label}`;
    db.serviceEnrolments.push(next);
    billEnrolment(db, rec, ctx.now);
    billEnrolment(db, next, ctx.now);
    result = next;
  }
  logEvent('service_option_changed', `${nameOf(db, rec.studentId)} in ${svc.name}: ${label} from ${monthLabel(body.from)} by ${x.c.person.name}`, x.c.person.id);
  tellHead(db, svc, `${nameOf(db, rec.studentId)} moved to ${label} in ${svc.name} from ${monthLabel(body.from)}.`);
  return enrolmentDto(x, result, false);
});

route('POST', '/schools/:id/fees/services/enrolments/:eid/stop', (ctx) => {
  const x = open(ctx);
  const { db } = x.c;
  const { rec, svc } = findEnrolment(x, ctx.params.eid);
  mustAct(x, svc);
  const year = mustBeOpenYear(x);
  const body = validate(stopServiceSchema, ctx.body);
  if (rec.status !== 'Active') throw badRequest('NOT_ACTIVE', 'This enrolment has stopped.');
  const first = year.first > rec.from ? year.first : rec.from;
  const problem = monthProblem(body.to, first, rec.to);
  if (problem) throw fieldError('to', problem);
  // a one-time fee has no months: stopping cancels it (unpaid money is removed, paid money becomes credit)
  rec.to = svc.billing === 'one-time' ? addMonths(rec.from, -1) : body.to;
  rec.status = 'Stopped';
  rec.stoppedBy = x.c.person.name;
  rec.stoppedAt = ctx.now;
  rec.reason = body.reason;
  const r = billEnrolment(db, rec, ctx.now);
  afterChange(x, svc, rec.studentId, rec.yearId, ctx.now);
  logEvent('service_stopped', `${nameOf(db, rec.studentId)} in ${svc.name} after ${monthLabel(body.to)} by ${x.c.person.name}`, x.c.person.id);
  tellHead(db, svc, `${nameOf(db, rec.studentId)} stopped ${svc.name} after ${monthLabel(body.to)}.`);
  const dto: StopResultDto = { ...enrolmentDto(x, rec, false), credit: r.credit };
  return dto;
});
