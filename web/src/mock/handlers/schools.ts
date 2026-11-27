import { loadSubjectPack, profileClasses } from '../academicService';
import type {
  AddLeaderRequest,
  ArchiveCheckDto,
  AssignPrincipalRequest,
  GoLiveDto,
  LeaderDto,
  LeadershipDto,
  NewSchoolDefaultsDto,
  PersonChoice,
  SchoolDto,
  SchoolListDto,
  SchoolListItemDto,
  StaffOptionDto,
} from '@/api/dto/school';
import { capabilitiesFor, VIEW_ONLY_BANNER, type Capabilities } from '@/domain/access';
import { restoreNeedsPayment, stateIsReadOnly } from '@/domain/billing';
import {
  ARCHIVED_BANNER,
  availableScopes,
  boardsLabel,
  CLASS_LABELS,
  classesOf,
  customScopeOk,
  GO_LIVE_UDISE,
  LEADER_ROLE_LABELS,
  packSummary,
  scopeLabel,
  udiseOk,
  WHOLE_SCHOOL,
  defaultAdmissionFormat,
  defaultReceiptPrefix,
  DEFAULT_END_TIME,
  DEFAULT_START_TIME,
  DEFAULT_WORKING_DAYS,
  type LeaderRole,
  type LeaderScope,
  type LeadershipRole,
} from '@/domain/school';
import { formatDate } from '@/lib/format';
import { id } from '@/lib/ids';
import {
  addLeaderSchema,
  assignPrincipalSchema,
  createSchoolSchema,
  normalizeMobile,
  schoolContactSchema,
  schoolDetailsSchema,
  schoolSettingsSchema,
  schoolTimingsSchema,
} from '@/lib/validation';
import { factsOf } from '../billingService';
import { getDb, type AssignmentRecord, type LeaderRecord, type MockDb, type OrgRecord, type PersonRecord, type SchoolRecord } from '../db';
import { badRequest, forbidden, notFound } from '../http';
import { requireSession, route, type RequestCtx } from '../server';
import { schoolBilling, stateOf, subscriptionOf } from '../billingService';
import { findPersonByMobile, logEvent, sendMessage } from '../services';
import { buildStructure, designationOf, ensurePrincipalStaff, staffCountOf } from '../staffService';
import { validate } from './auth';
import { checkOrder } from './billing';

/**
 * Flow 4: schools of a Trust, their profile and settings, leadership, go live and archive.
 * Every route works for the caller's active workspace: a Trust workspace (access level and branch
 * access decide) or a school workspace (the Principal edits contact details and timings).
 * Contract: docs/flows/4-school-setup/0-requirements.md section 14.
 */

const DAY = 86_400_000;
const IST_MS = 5.5 * 60 * 60 * 1000;
const INVITE_VALID_MS = 7 * DAY;
const INVITE_BASE_URL = 'https://app.campusly.example/invite/';

/** Today in India, as yyyy-mm-dd. Handover dates are compared with it. */
export const istDate = (now: number): string => new Date(now + IST_MS).toISOString().slice(0, 10);
const dayBefore = (date: string): string => new Date(new Date(date).getTime() - DAY).toISOString().slice(0, 10);

/**
 * The date stored on a workspace (assignment). Access that starts or ends today is stored as
 * yesterday so it takes effect at once, whatever the clock offset; a later date is kept as it is.
 */
export const accessDate = (date: string, today: string): string => (date <= today ? dayBefore(today) : date);

/* ---------- who is calling ---------- */

export interface Caller {
  ctx: RequestCtx;
  db: MockDb;
  person: PersonRecord;
  assignment: AssignmentRecord;
  org: OrgRecord;
  kind: 'trust' | 'school';
  caps: Capabilities;
  today: string;
}

export function caller(ctx: RequestCtx): Caller {
  const { session, person } = requireSession(ctx);
  const db = getDb();
  const assignment = db.assignments.find((a) => a.id === session.activeWorkspaceId);
  const org = assignment?.orgId ? db.orgs.find((o) => o.id === assignment.orgId) : undefined;
  if (!assignment || !org || (assignment.kind !== 'trust' && assignment.kind !== 'school')) {
    throw forbidden('NOT_STAFF', 'Open a Trust or school workspace to do this.');
  }
  const kind = assignment.kind;
  return { ctx, db, person, assignment, org, kind, caps: capabilitiesFor(kind === 'trust' ? assignment.level : undefined), today: istDate(ctx.now) };
}

export function findSchool(c: Caller, schoolId: string | undefined): SchoolRecord {
  const s = c.db.schools.find((x) => x.id === schoolId && x.orgId === c.org.id);
  if (!s) throw notFound('This school was not found.');
  if (c.kind === 'school') {
    if (c.assignment.schoolId !== s.id) throw notFound('This school was not found.');
  } else {
    const access = c.assignment.branchAccess ?? 'all';
    if (access !== 'all' && !access.includes(s.id)) throw notFound('This school was not found.');
  }
  return s;
}

/**
 * The setup checklist of a school (flow 8) is computed in handlers/setup.ts, which reads the handlers of flows 5 to 7.
 * It plugs in here when it loads, so this file does not import it (that would be a cycle).
 */
type ReadinessFn = (c: Caller, s: SchoolRecord) => { done: number; total: number };
let readinessFn: ReadinessFn = () => ({ done: 0, total: 10 });
export const provideReadiness = (fn: ReadinessFn): void => {
  readinessFn = fn;
};
export const readinessOf = (c: Caller, s: SchoolRecord): { done: number; total: number } => readinessFn(c, s);

export const isPrincipalOf = (c: Caller, s: SchoolRecord): boolean => c.kind === 'school' && c.assignment.roleKey === 'principal' && c.assignment.schoolId === s.id;
export const isFrozen = (s: SchoolRecord): boolean => s.status === 'archived' || s.status === 'suspended';

/** Grace (read-only) and Blocked schools cannot be changed until an Owner pays; archiving stays possible. */
export const billingStopped = (c: Caller, s: SchoolRecord): boolean => stateIsReadOnly(stateOf(c.db, s, c.ctx.now));

function canOf(c: Caller, s: SchoolRecord): SchoolDto['can'] {
  const stopped = billingStopped(c, s);
  const trust = c.kind === 'trust';
  const full = trust && c.caps.editSetup && !stopped;
  const owner = trust && c.caps.ownerActions;
  const principal = isPrincipalOf(c, s) && !stopped;
  const pay = owner && s.status !== 'suspended';
  if (isFrozen(s)) {
    return { edit: 'none', settings: 'none', goLive: false, archive: false, restore: owner && s.status === 'archived', managePrincipal: false, manageLeaders: false, pay };
  }
  return {
    edit: full ? 'full' : principal ? 'contact' : 'none',
    settings: full ? 'full' : principal ? 'timings' : 'none',
    goLive: full && s.status === 'setting_up',
    archive: owner,
    restore: false,
    managePrincipal: full,
    manageLeaders: full || principal,
    pay,
  };
}

/** Throws the right error when the caller may not change this school. */
function requireCan(c: Caller, s: SchoolRecord, allowed: (can: SchoolDto['can']) => boolean, need: 'full' | 'owner' | 'leaders' = 'full'): void {
  if (s.status === 'archived') throw badRequest('SCHOOL_ARCHIVED', ARCHIVED_BANNER);
  if (s.status === 'suspended') throw forbidden('SCHOOL_SUSPENDED', 'This school is suspended. Contact Campusly support.');
  if (allowed(canOf(c, s))) return;
  if (billingStopped(c, s) && (c.kind === 'trust' ? c.caps.editSetup : isPrincipalOf(c, s))) {
    throw forbidden('PAYMENT_NEEDED', "This school's subscription has ended. An Owner can pay from Subscription and billing.");
  }
  if (c.kind === 'trust' && c.caps.readOnly) throw forbidden('READ_ONLY', VIEW_ONLY_BANNER);
  if (need === 'owner') throw forbidden('OWNER_ONLY', 'Only an Owner can do this.');
  throw forbidden('NOT_ALLOWED', 'You cannot do this. Ask a trustee.');
}

/** A trustee who may add schools. Used where there is no school yet. */
function requireSetupTrust(c: Caller): void {
  if (c.kind !== 'trust' || !c.caps.editSetup) {
    throw forbidden(c.kind === 'trust' ? 'READ_ONLY' : 'NOT_ALLOWED', c.kind === 'trust' ? VIEW_ONLY_BANNER : 'Only an Owner or Full access trustee can add schools.');
  }
}

export const fieldError = (field: string, message: string, code = 'VALIDATION_ERROR') => badRequest(code, message, { [field]: message });

/* ---------- leadership data ---------- */

const isCurrent = (l: LeaderRecord, today: string): boolean => l.since <= today && (!l.until || l.until > today);
const isUpcoming = (l: LeaderRecord, today: string): boolean => l.since > today;
const isPast = (l: LeaderRecord, today: string): boolean => !!l.until && l.until <= today;

function leadersOf(db: MockDb, schoolId: string): LeaderRecord[] {
  return db.leaders.filter((l) => l.schoolId === schoolId);
}

export const currentPrincipal = (db: MockDb, schoolId: string, today: string): LeaderRecord | undefined =>
  leadersOf(db, schoolId).find((l) => l.role === 'principal' && isCurrent(l, today));

function leaderDto(db: MockDb, l: LeaderRecord, callerId: string): LeaderDto {
  const person = db.people.find((p) => p.id === l.personId);
  return {
    id: l.id,
    personId: l.personId,
    name: person?.name ?? 'Unknown',
    mobile: person?.mobile ?? '',
    role: l.role,
    roleLabel: LEADER_ROLE_LABELS[l.role],
    scope: scopeLabel(l.scope),
    since: l.since,
    until: l.until,
    isYou: l.personId === callerId,
    invited: person?.status === 'invited',
  };
}

/* ---------- DTOs ---------- */

function listItem(db: MockDb, s: SchoolRecord, now: number): SchoolListItemDto {
  return {
    id: s.id,
    name: s.name,
    code: s.code,
    campus: s.campus,
    management: s.management,
    boards: boardsLabel(s.ranges),
    city: s.city,
    staff: staffCountOf(db, s.id),
    divisions: s.counts.divisions,
    academicYear: s.academicYear,
    status: s.status,
    udiseMissing: !udiseOk(s.udise),
    billing: stateOf(db, s, now),
  };
}

function schoolDto(c: Caller, s: SchoolRecord): SchoolDto {
  const { db, today } = c;
  const principal = currentPrincipal(db, s.id, today);
  const principalPerson = principal ? db.people.find((p) => p.id === principal.personId) : undefined;
  const shared = udiseOk(s.udise) ? db.schools.find((o) => o.orgId === s.orgId && o.id !== s.id && o.udise === s.udise && o.status !== 'archived') : undefined;
  return {
    id: s.id,
    organizationName: c.org.name,
    name: s.name,
    code: s.code,
    status: s.status,
    archivedFrom: s.archivedFrom,
    city: s.city,
    address: s.address,
    district: s.district,
    state: s.state,
    pin: s.pin,
    phone: s.phone,
    email: s.email,
    logoName: s.logoName,
    ranges: s.ranges,
    boards: boardsLabel(s.ranges),
    management: s.management,
    campus: s.campus,
    intake: s.intake,
    udise: s.udise,
    affiliationNo: s.affiliationNo,
    schoolCode: s.schoolCode,
    recognitionNo: s.recognitionNo,
    recognitionDate: s.recognitionDate,
    udiseMissing: !udiseOk(s.udise),
    udiseSharedWith: shared?.name ?? null,
    settings: {
      workingDays: s.workingDays,
      startTime: s.startTime,
      endTime: s.endTime,
      yearStartMonth: s.yearStartMonth,
      admissionFormat: s.admissionFormat,
      receiptPrefix: s.receiptPrefix,
      receiptStart: s.receiptStart,
      employeePrefix: s.employeePrefix,
    },
    locks: { code: s.numbersIssued, numbers: s.numbersIssued },
    academicYear: s.academicYear,
    counts: { students: s.counts.students, staff: staffCountOf(db, s.id), divisions: s.counts.divisions },
    readiness: readinessOf(c, s),
    loaded: s.loaded,
    principal: principal && principalPerson ? { id: principal.id, name: principalPerson.name, since: principal.since } : null,
    leadersCount: leadersOf(db, s.id).filter((l) => l.role !== 'principal' && isCurrent(l, today)).length,
    createdAt: new Date(s.createdAt).toISOString(),
    billing: schoolBilling(db, s, c.ctx.now),
    can: canOf(c, s),
  };
}

/** Schools this caller can see: all of the Trust, the ones in the trustee's branch access, or the school of a school role. */
function visibleSchools(c: Caller): SchoolRecord[] {
  return c.db.schools.filter((s) => {
    if (s.orgId !== c.org.id) return false;
    if (c.kind === 'school') return s.id === c.assignment.schoolId;
    const access = c.assignment.branchAccess ?? 'all';
    return access === 'all' || access.includes(s.id);
  });
}

/* ---------- list, defaults, code check ---------- */

route('GET', '/schools', (ctx) => {
  const c = caller(ctx);
  const canCreate = c.kind === 'trust' && c.caps.editSetup;
  const visible = visibleSchools(c);
  const items = visible.map((s) => listItem(c.db, s, ctx.now)).sort((a, b) => a.name.localeCompare(b.name));
  const needPayment = visible.filter((s) => schoolBilling(c.db, s, ctx.now).pay !== null).length;
  const dto: SchoolListDto = { items, canCreate, createBlockedReason: canCreate ? undefined : 'READ_ONLY', needPayment };
  return dto;
});

route('GET', '/schools/defaults', (ctx) => {
  const c = caller(ctx);
  requireSetupTrust(c);
  const dto: NewSchoolDefaultsDto = {
    trustName: c.org.name,
    state: c.org.profile?.state || 'Gujarat',
    trialAvailable: c.org.trialAvailable === true,
    trialDays: c.db.catalog.settings.trialDays,
    canPay: c.caps.ownerActions,
  };
  return dto;
});

route('GET', '/schools/code-available', (ctx) => {
  const c = caller(ctx);
  const code = (ctx.query.code ?? '').trim().toUpperCase();
  const exceptId = ctx.query.exceptId;
  const taken = c.db.schools.some((s) => s.orgId === c.org.id && s.code.toUpperCase() === code && s.id !== exceptId);
  return { available: !taken };
});

/* ---------- create ---------- */

const CODE_TAKEN = 'Another school uses this code';

route('POST', '/schools', (ctx) => {
  const c = caller(ctx);
  requireSetupTrust(c);
  const { db, org, person } = c;
  const data = validate(createSchoolSchema, ctx.body);
  checkOrder(db, data.billing);
  const plan = db.catalog.plans.find((p) => p.key === data.billing.planKey);
  if (data.billing.startTrial && org.trialAvailable !== true) {
    throw badRequest('TRIAL_USED', 'Your Trust has already used its free trial. Pay to add this school.', { startTrial: 'Your Trust has already used its free trial.' });
  }
  if (data.billing.startTrial && plan?.maxStudents === null) {
    throw badRequest('TRIAL_NOT_FOR_ENTERPRISE', 'The free trial is for plans with a fixed price. Ask for an Enterprise quote instead.', { startTrial: 'Not available with Enterprise.' });
  }
  if (db.schools.some((s) => s.orgId === org.id && s.code.toUpperCase() === data.code)) throw fieldError('code', CODE_TAKEN, 'CODE_TAKEN');
  const pack = packSummary(data.ranges, data.campus);
  const school: SchoolRecord = {
    id: id('sch'),
    orgId: org.id,
    name: data.name,
    code: data.code,
    status: 'setting_up',
    city: data.city,
    address: data.address,
    district: data.district,
    state: data.state,
    pin: data.pin,
    phone: data.phone,
    email: data.email,
    logoName: data.logoName,
    ranges: data.ranges,
    management: data.management,
    campus: data.campus,
    intake: data.intake,
    udise: data.udise,
    affiliationNo: data.affiliationNo,
    schoolCode: data.schoolCode,
    recognitionNo: data.recognitionNo,
    recognitionDate: data.recognitionDate,
    workingDays: DEFAULT_WORKING_DAYS,
    startTime: DEFAULT_START_TIME,
    endTime: DEFAULT_END_TIME,
    yearStartMonth: data.yearStartMonth,
    admissionFormat: defaultAdmissionFormat(data.code),
    receiptPrefix: defaultReceiptPrefix(data.code),
    receiptStart: 1,
    employeePrefix: data.code,
    numbersIssued: false,
    academicYear: null,
    counts: { students: 0, staff: 0, divisions: 0, openDues: 0 },
    loaded: { departments: pack.departments.length, subjects: pack.subjectTotal },
    createdAt: ctx.now,
  };
  db.schools.push(school);
  // Flow 5: the department template and the designation catalogue load with the school
  const structure = buildStructure(org.id, school.id, school.campus);
  db.departments.push(...structure.departments);
  db.designations.push(...structure.designations);
  // Flow 6: the subject list of the board packs loads too (classes come when the first year is made)
  loadSubjectPack(db, school, profileClasses(school.ranges));
  const { billing } = data;
  db.subscriptions.push({
    id: id('sub'),
    orgId: org.id,
    schoolId: school.id,
    planKey: billing.planKey,
    students: billing.students,
    addOns: billing.addOns,
    quotedPrice: null,
    status: plan?.maxStudents === null ? 'awaiting_quote' : 'awaiting_payment',
    trial: billing.startTrial,
    paidAt: null,
    startsAt: null,
    termsPaid: 1,
    bonusDays: 0,
    trialEndsAt: null,
    goLiveExtraDays: 0,
  });
  if (billing.startTrial) org.trialAvailable = false;
  // A trustee limited to some schools sees the one they just created.
  if (Array.isArray(c.assignment.branchAccess)) c.assignment.branchAccess = [...c.assignment.branchAccess, school.id];
  logEvent('school_created', `${school.name} (${school.code}), plan ${billing.planKey}${billing.startTrial ? ', free trial' : ''}`, person.id);
  return schoolDto(c, school);
});

/* ---------- one school ---------- */

route('GET', '/schools/:id', (ctx) => {
  const c = caller(ctx);
  return schoolDto(c, findSchool(c, ctx.params.id));
});

/** "name: A to B" lines for the audit entry (US-03-10: old and new values). */
function diffText(before: Record<string, unknown>, after: Record<string, unknown>): string {
  const show = (v: unknown) => (typeof v === 'string' ? (v === '' ? 'empty' : v) : JSON.stringify(v));
  return Object.keys(after)
    .filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
    .map((k) => `${k}: ${show(before[k])} to ${show(after[k])}`)
    .join('; ');
}

const LOCKED_CONTACT = 'As Principal you can change contact details and timings. Ask a trustee to change the rest.';

route('PATCH', '/schools/:id', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  requireCan(c, s, (can) => can.edit !== 'none');
  const scope = canOf(c, s).edit;
  const before = { ...s } as unknown as Record<string, unknown>;

  if (scope === 'contact') {
    const body = (ctx.body ?? {}) as Record<string, unknown>;
    const allowed = new Set(['address', 'district', 'state', 'pin', 'phone', 'email']);
    if (Object.keys(body).some((k) => !allowed.has(k))) throw forbidden('FIELDS_LOCKED', LOCKED_CONTACT);
    const data = validate(schoolContactSchema, body);
    Object.assign(s, data);
    logEvent('school_edited', `${s.name}: ${diffText(before, data) || 'no change'}`, c.person.id);
    return schoolDto(c, s);
  }

  const data = validate(schoolDetailsSchema, ctx.body);
  if (data.code !== s.code) {
    if (s.numbersIssued) throw fieldError('code', 'Locked because numbers have been issued.', 'CODE_LOCKED');
    if (c.db.schools.some((o) => o.orgId === s.orgId && o.id !== s.id && o.code.toUpperCase() === data.code)) throw fieldError('code', CODE_TAKEN, 'CODE_TAKEN');
  }
  Object.assign(s, data);
  logEvent('school_edited', `${s.name}: ${diffText(before, data) || 'no change'}`, c.person.id);
  return schoolDto(c, s);
});

/* ---------- settings ---------- */

const NUMBERS_LOCKED = 'Numbers have already been issued, so this prefix changes from next year.';

route('PUT', '/schools/:id/settings', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  requireCan(c, s, (can) => can.settings !== 'none');
  const scope = canOf(c, s).settings;
  const before = { workingDays: s.workingDays, startTime: s.startTime, endTime: s.endTime, yearStartMonth: s.yearStartMonth, admissionFormat: s.admissionFormat, receiptPrefix: s.receiptPrefix, receiptStart: s.receiptStart, employeePrefix: s.employeePrefix };

  if (scope === 'timings') {
    const body = (ctx.body ?? {}) as Record<string, unknown>;
    const allowed = new Set(['workingDays', 'startTime', 'endTime']);
    if (Object.keys(body).some((k) => !allowed.has(k))) throw forbidden('FIELDS_LOCKED', LOCKED_CONTACT);
    const data = validate(schoolTimingsSchema, body);
    Object.assign(s, data);
    logEvent('school_settings_saved', `${s.name}: ${diffText(before, data) || 'no change'}`, c.person.id);
    return schoolDto(c, s);
  }

  const data = validate(schoolSettingsSchema, ctx.body);
  if (s.numbersIssued) {
    const lockedFields = (['admissionFormat', 'receiptPrefix', 'receiptStart', 'employeePrefix'] as const).filter((k) => data[k] !== s[k]);
    if (lockedFields.length > 0) {
      throw badRequest('NUMBERS_LOCKED', NUMBERS_LOCKED, Object.fromEntries(lockedFields.map((k) => [k, NUMBERS_LOCKED])));
    }
  }
  Object.assign(s, data);
  logEvent('school_settings_saved', `${s.name}: ${diffText(before, data) || 'no change'}`, c.person.id);
  return schoolDto(c, s);
});

/* ---------- go live ---------- */

/** A school goes Live once it is paid, on the free trial, or (Enterprise) once its price is agreed and paid. */
function paymentItem(c: Caller, s: SchoolRecord): GoLiveDto['items'][number] {
  const sub = subscriptionOf(c.db, s);
  if (sub.status === 'paid') return { key: 'payment', label: 'Subscription paid', ok: true };
  if (sub.status === 'awaiting_payment' && sub.trial) return { key: 'payment', label: 'Free trial', ok: true };
  if (sub.status === 'awaiting_quote') return { key: 'payment', label: 'Subscription paid', ok: false, detail: 'We are preparing your Enterprise price. Pay it from Subscription and billing.' };
  return { key: 'payment', label: 'Subscription paid', ok: false, detail: 'An Owner must pay for this school from Subscription and billing' };
}

function goLiveDto(c: Caller, s: SchoolRecord): GoLiveDto {
  const hasPrincipal = !!currentPrincipal(c.db, s.id, c.today);
  const setup = readinessOf(c, s);
  const setupDone = !!s.demoReady || setup.done >= setup.total;
  const items: GoLiveDto['items'] = [
    { key: 'udise', label: 'UDISE code', ok: udiseOk(s.udise), detail: udiseOk(s.udise) ? undefined : GO_LIVE_UDISE },
    {
      key: 'readiness',
      label: 'Setup checklist complete',
      ok: setupDone,
      detail: setupDone ? undefined : `${setup.done} of ${setup.total} setup steps are done`,
    },
    { key: 'principal', label: 'Principal assigned', ok: hasPrincipal, detail: hasPrincipal ? undefined : 'Assign a Principal' },
    paymentItem(c, s),
  ];
  const blocker = items.find((i) => !i.ok);
  return { items, ready: !blocker, blockedReason: blocker?.detail };
}

route('GET', '/schools/:id/go-live', (ctx) => {
  const c = caller(ctx);
  return goLiveDto(c, findSchool(c, ctx.params.id));
});

route('POST', '/schools/:id/go-live', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  requireCan(c, s, (can) => can.goLive);
  if (s.status !== 'setting_up') throw badRequest('NOT_SETTING_UP', 'This school is already Live.');
  const check = goLiveDto(c, s);
  if (!check.ready) throw badRequest('NOT_READY', check.blockedReason ?? 'This school is not ready to go Live.');
  s.status = 'live';
  s.liveAt = ctx.now;
  // The paid year, or the free trial, starts today.
  const sub = subscriptionOf(c.db, s);
  if (sub.status === 'paid' && sub.startsAt === null) sub.startsAt = ctx.now;
  if (sub.status === 'awaiting_payment' && sub.trial && sub.trialEndsAt === null) sub.trialEndsAt = ctx.now + c.db.catalog.settings.trialDays * DAY;
  logEvent('school_live', `${s.name} (${s.code})`, c.person.id);
  return schoolDto(c, s);
});

/* ---------- archive and restore ---------- */

function archiveCheck(s: SchoolRecord): ArchiveCheckDto {
  const blockers: ArchiveCheckDto['blockers'] = [];
  if (s.counts.students > 0) blockers.push({ label: 'active students', count: s.counts.students });
  if (s.counts.openDues > 0) blockers.push({ label: 'open fee dues', count: s.counts.openDues });
  return { blockers, message: blockers.length > 0 ? `Clear these first: ${blockers.map((b) => `${b.count} ${b.label}`).join(', ')}.` : undefined };
}

route('GET', '/schools/:id/archive-check', (ctx) => {
  const c = caller(ctx);
  return archiveCheck(findSchool(c, ctx.params.id));
});

route('POST', '/schools/:id/archive', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  requireCan(c, s, (can) => can.archive, 'owner');
  const check = archiveCheck(s);
  if (check.message) throw badRequest('ARCHIVE_BLOCKED', check.message);
  s.archivedFrom = s.status === 'live' ? 'live' : 'setting_up';
  s.status = 'archived';
  s.archivedAt = ctx.now;
  logEvent('school_archived', `${s.name} (${s.code})`, c.person.id);
  return schoolDto(c, s);
});

route('POST', '/schools/:id/restore', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  if (s.status !== 'archived') throw badRequest('NOT_ARCHIVED', 'This school is not archived.');
  if (c.kind !== 'trust' || !c.caps.ownerActions) {
    throw c.kind === 'trust' && c.caps.readOnly ? forbidden('READ_ONLY', VIEW_ONLY_BANNER) : forbidden('OWNER_ONLY', 'Only an Owner can do this.');
  }
  // Inside the paid period (or the trial) a restore is free and does not extend the end date; after it, an Owner pays and restores in one step.
  if (restoreNeedsPayment(factsOf(subscriptionOf(c.db, s), s), c.db.catalog.settings, ctx.now)) {
    throw badRequest('RESTORE_NEEDS_PAYMENT', 'The paid year of this school has ended. Pay to restore it.');
  }
  s.status = s.archivedFrom ?? 'setting_up';
  s.archivedFrom = undefined;
  s.archivedAt = undefined;
  logEvent('school_restored', `${s.name} (${s.code}) is ${s.status}`, c.person.id);
  return schoolDto(c, s);
});

/* ---------- leadership ---------- */

function leadershipDto(c: Caller, s: SchoolRecord): LeadershipDto {
  const { db, today } = c;
  const all = leadersOf(db, s.id);
  const principal = all.find((l) => l.role === 'principal' && isCurrent(l, today));
  const upcoming = all.find((l) => l.role === 'principal' && isUpcoming(l, today));
  const can = canOf(c, s);
  let replaceBlockedReason: string | undefined;
  if (principal && !can.managePrincipal) {
    replaceBlockedReason = isPrincipalOf(c, s) ? 'You cannot replace yourself. Ask a trustee.' : undefined;
  } else if (principal && upcoming) {
    replaceBlockedReason = `A handover to ${db.people.find((p) => p.id === upcoming.personId)?.name ?? 'a new Principal'} is already planned for ${formatDate(upcoming.since)}.`;
  }
  return {
    school: { id: s.id, name: s.name, code: s.code, status: s.status },
    principal: principal ? leaderDto(db, principal, c.person.id) : null,
    upcoming: upcoming ? leaderDto(db, upcoming, c.person.id) : null,
    leaders: all
      .filter((l) => l.role !== 'principal' && isCurrent(l, today))
      .sort((a, b) => a.role.localeCompare(b.role) || a.since.localeCompare(b.since))
      .map((l) => leaderDto(db, l, c.person.id)),
    past: all
      .filter((l) => l.role === 'principal' && isPast(l, today))
      .sort((a, b) => (b.until ?? '').localeCompare(a.until ?? ''))
      .map((l) => leaderDto(db, l, c.person.id)),
    scopes: availableScopes(s.ranges),
    classes: classesOf(s.ranges).map((key) => ({ key, label: CLASS_LABELS[key] })),
    can: { assign: can.managePrincipal && !principal, replace: can.managePrincipal && !!principal && !upcoming, cancelHandover: can.managePrincipal && !!upcoming, manageLeaders: can.manageLeaders },
    replaceBlockedReason,
  };
}

route('GET', '/schools/:id/leadership', (ctx) => {
  const c = caller(ctx);
  return leadershipDto(c, findSchool(c, ctx.params.id));
});

route('GET', '/schools/:id/staff-options', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  requireCan(c, s, (can) => can.manageLeaders || can.managePrincipal);
  const options: StaffOptionDto[] = c.db.staff
    .filter((st) => st.orgId === c.org.id && st.status !== 'left')
    .flatMap((st) => {
      const p = c.db.people.find((x) => x.id === st.personId);
      // Leaders sign in, so a person without a mobile cannot be offered.
      if (!p || !p.mobile || p.status === 'left' || st.accessBlock) return [];
      const where = c.db.schools.find((x) => x.id === st.schoolId);
      return [{ staffId: st.id, name: p.name, designation: designationOf(c.db, st)?.name ?? '', schoolName: where?.name ?? '' }];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return options;
});

/** Finds the person (existing staff, or by mobile) or creates an invited one. */
function pickPerson(c: Caller, choice: PersonChoice): { person: PersonRecord; invited: boolean } {
  const { db, org } = c;
  if (choice.mode === 'existing') {
    const staff = db.staff.find((st) => st.id === choice.staffId && st.orgId === org.id && st.status !== 'left');
    const person = staff ? db.people.find((p) => p.id === staff.personId) : undefined;
    if (!staff || !person) throw fieldError('staffId', 'Choose a staff member');
    if (!person.mobile) throw fieldError('staffId', 'This person has no mobile number of their own on record. Give them app login on their Staff profile first.');
    if (staff.accessBlock) throw fieldError('staffId', 'App access is blocked for this person. Unblock it on their Staff profile first.');
    return { person, invited: false };
  }
  const mobile = normalizeMobile(choice.mobile);
  const found = findPersonByMobile(mobile);
  if (found) {
    if (found.status === 'left') found.status = 'invited';
    return { person: found, invited: found.status === 'invited' };
  }
  const person: PersonRecord = {
    id: id('per'),
    name: choice.name.trim(),
    mobile,
    status: 'invited',
    language: 'en',
    privacyAcceptedVersion: null,
    parentConsentPurposes: null,
  };
  db.people.push(person);
  return { person, invited: true };
}

/** Gives the person the workspace of a leadership role and records the role. */
function grantRole(
  c: Caller,
  s: SchoolRecord,
  person: PersonRecord,
  invited: boolean,
  role: LeadershipRole,
  scope: LeaderScope,
  since: string,
): LeaderRecord {
  const { db, org } = c;
  const assignment: AssignmentRecord = {
    id: `asg_${id('l')}`,
    personId: person.id,
    roleKey: role,
    kind: 'school',
    orgId: org.id,
    schoolId: s.id,
    startsOn: accessDate(since, c.today),
  };
  db.assignments.push(assignment);
  const leader: LeaderRecord = { id: id('ldr'), schoolId: s.id, personId: person.id, role, scope, since, assignmentId: assignment.id, addedBy: c.person.name };
  db.leaders.push(leader);
  if (role === 'principal') ensurePrincipalStaff(db, s, person, since, c.ctx.now);
  const roleLabel = LEADER_ROLE_LABELS[role];
  const when = since > c.today ? ` from ${formatDate(since)}` : '';
  if (invited && person.status === 'invited') {
    const token = id('inv');
    db.invites.push({
      token,
      personId: person.id,
      invitedBy: c.person.name,
      orgId: org.id,
      schoolId: s.id,
      roleLabel,
      createdAt: c.ctx.now,
      validUntil: c.ctx.now + INVITE_VALID_MS,
      status: 'pending',
      assignmentId: assignment.id,
      resendCount: 0,
    });
    const text = `${c.person.name} invited you to join ${s.name} as ${roleLabel}${when} on Campusly. Open ${INVITE_BASE_URL}${token} to accept. Valid for 7 days.`;
    sendMessage('sms', person.mobile, text);
    sendMessage('whatsapp', person.mobile, text);
  } else {
    const text = `${c.person.name} made you ${roleLabel} of ${s.name}${when} on Campusly. Open the app and choose this school.`;
    sendMessage('sms', person.mobile, text);
    sendMessage('whatsapp', person.mobile, text);
  }
  return leader;
}

/** Ends the workspace of a leadership role (the role row is kept or deleted by the caller). */
function endAccess(c: Caller, leader: LeaderRecord, until: string): void {
  const a = leader.assignmentId ? c.db.assignments.find((x) => x.id === leader.assignmentId) : undefined;
  if (!a) return;
  a.endsOn = accessDate(until, c.today);
  if (until <= c.today) {
    for (const ses of c.db.sessions) {
      if (ses.activeWorkspaceId === a.id && ses.status === 'active') {
        ses.status = 'ended';
        ses.endedReason = 'admin';
      }
    }
  }
}

const schoolOfLeader = (c: Caller, schoolId: string | undefined): SchoolRecord => findSchool(c, schoolId);

route('POST', '/schools/:id/principal', (ctx) => {
  const c = caller(ctx);
  const s = schoolOfLeader(c, ctx.params.id);
  requireCan(c, s, (can) => can.managePrincipal);
  const data = validate(assignPrincipalSchema, ctx.body) as AssignPrincipalRequest;
  if (data.mode === 'new') throw fieldError('staffId', 'Add this person under Staff first, then choose them here.', 'ADD_STAFF_FIRST');
  if (currentPrincipal(c.db, s.id, c.today) || leadersOf(c.db, s.id).some((l) => l.role === 'principal' && isUpcoming(l, c.today))) {
    throw badRequest('HAS_PRINCIPAL', 'This school already has a Principal. Use Replace.');
  }
  if (data.effectiveDate < c.today) throw fieldError('effectiveDate', 'Pick today or a later date');
  const { person, invited } = pickPerson(c, data);
  grantRole(c, s, person, invited, 'principal', WHOLE_SCHOOL, data.effectiveDate);
  logEvent('principal_assigned', `${person.name} at ${s.name} from ${data.effectiveDate}, by ${c.person.name} (${c.assignment.governanceRole ?? 'trustee'})`, c.person.id);
  return leadershipDto(c, s);
});

/** The Principal heads Academic: when the new Principal starts today, the old one's post passes to them. */
function moveAcademicHead(c: Caller, s: SchoolRecord, oldPersonId: string, newPersonId: string, since: string): void {
  if (since > c.today) return;
  const academic = c.db.departments.find((d) => d.schoolId === s.id && d.templateKey === 'academic');
  const oldStaff = c.db.staff.find((st) => st.schoolId === s.id && st.personId === oldPersonId);
  const newStaff = c.db.staff.find((st) => st.schoolId === s.id && st.personId === newPersonId && st.status !== 'left');
  if (academic && oldStaff && newStaff && academic.headStaffId === oldStaff.id) academic.headStaffId = newStaff.id;
}

route('POST', '/schools/:id/principal/replace', (ctx) => {
  const c = caller(ctx);
  const s = schoolOfLeader(c, ctx.params.id);
  requireCan(c, s, (can) => can.managePrincipal);
  const data = validate(assignPrincipalSchema, ctx.body) as AssignPrincipalRequest;
  if (data.mode === 'new') throw fieldError('staffId', 'Add this person under Staff first, then choose them here.', 'ADD_STAFF_FIRST');
  const old = currentPrincipal(c.db, s.id, c.today);
  if (!old) throw badRequest('NO_PRINCIPAL', 'This school has no Principal to replace. Use Assign.');
  const planned = leadersOf(c.db, s.id).find((l) => l.role === 'principal' && isUpcoming(l, c.today));
  if (planned) throw badRequest('HANDOVER_PLANNED', 'A handover is already planned. Cancel it first.');
  if (data.effectiveDate < c.today) throw fieldError('effectiveDate', 'Pick today or a later date');
  const { person, invited } = pickPerson(c, data);
  if (person.id === old.personId) throw fieldError(data.mode === 'existing' ? 'staffId' : 'mobile', 'This person is already the Principal');
  // Old access ends on the chosen date; waiting approvals will move to the new Principal when approvals exist (flow 11).
  old.until = data.effectiveDate;
  endAccess(c, old, data.effectiveDate);
  grantRole(c, s, person, invited, 'principal', WHOLE_SCHOOL, data.effectiveDate);
  moveAcademicHead(c, s, old.personId, person.id, data.effectiveDate);
  const oldName = c.db.people.find((p) => p.id === old.personId)?.name ?? '';
  logEvent('principal_replaced', `${oldName} to ${person.name} at ${s.name} on ${data.effectiveDate}, by ${c.person.name} (${c.assignment.governanceRole ?? 'trustee'})`, c.person.id);
  const oldPerson = c.db.people.find((p) => p.id === old.personId);
  if (oldPerson?.mobile) sendMessage('sms', oldPerson.mobile, `Your Principal access to ${s.name} on Campusly ends on ${formatDate(data.effectiveDate)}. Your history is kept.`);
  return leadershipDto(c, s);
});

route('POST', '/schools/:id/leaders', (ctx) => {
  const c = caller(ctx);
  const s = schoolOfLeader(c, ctx.params.id);
  requireCan(c, s, (can) => can.manageLeaders, 'leaders');
  const data = validate(addLeaderSchema, ctx.body) as AddLeaderRequest;
  // A leader is always a member of the staff: HR adds the person under Staff first (decided 2026-10-17).
  if (data.mode === 'new') throw fieldError('staffId', 'Add this person under Staff first, then choose them here.', 'ADD_STAFF_FIRST');
  const scope: LeaderScope = { kind: data.scope, from: data.scope === 'custom' ? data.scopeFrom : undefined, to: data.scope === 'custom' ? data.scopeTo : undefined };
  if (!availableScopes(s.ranges).some((x) => x.kind === scope.kind)) throw fieldError('scope', 'This school has no classes in that scope');
  if (!customScopeOk(scope, s.ranges)) throw fieldError('scopeFrom', 'Choose classes the school teaches, with From not after To');
  const { person, invited } = pickPerson(c, data);
  const role = data.role as LeaderRole;
  if (leadersOf(c.db, s.id).some((l) => l.personId === person.id && l.role === role && !isPast(l, c.today))) {
    throw fieldError(data.mode === 'existing' ? 'staffId' : 'mobile', 'Already in this role.', 'ALREADY_IN_ROLE');
  }
  grantRole(c, s, person, invited, role, scope, c.today);
  logEvent('leader_added', `${person.name} as ${LEADER_ROLE_LABELS[role]} (${scopeLabel(scope)}) at ${s.name}, by ${c.person.name}`, c.person.id);
  return leadershipDto(c, s);
});

route('DELETE', '/schools/:id/leaders/:leaderId', (ctx) => {
  const c = caller(ctx);
  const s = schoolOfLeader(c, ctx.params.id);
  requireCan(c, s, (can) => can.manageLeaders, 'leaders');
  const leader = leadersOf(c.db, s.id).find((l) => l.id === ctx.params.leaderId);
  if (!leader) throw notFound('This leader was not found.');
  const name = c.db.people.find((p) => p.id === leader.personId)?.name ?? '';

  if (leader.role === 'principal') {
    // A Principal is replaced, never removed. Only a handover that has not started can be cancelled.
    if (!isUpcoming(leader, c.today)) throw badRequest('PRINCIPAL_CANNOT_BE_REMOVED', 'A Principal cannot be removed, only replaced.');
    if (!c.caps.editSetup || c.kind !== 'trust') throw forbidden('NOT_ALLOWED', 'You cannot do this. Ask a trustee.');
    const old = leadersOf(c.db, s.id).find((l) => l.role === 'principal' && isCurrent(l, c.today));
    if (old) {
      old.until = undefined;
      const oldAssignment = old.assignmentId ? c.db.assignments.find((a) => a.id === old.assignmentId) : undefined;
      if (oldAssignment) oldAssignment.endsOn = undefined;
    }
    c.db.assignments = c.db.assignments.filter((a) => a.id !== leader.assignmentId);
    c.db.invites = c.db.invites.filter((i) => i.assignmentId !== leader.assignmentId);
    c.db.leaders = c.db.leaders.filter((l) => l.id !== leader.id);
    logEvent('principal_handover_cancelled', `${name} at ${s.name}, by ${c.person.name}`, c.person.id);
    return leadershipDto(c, s);
  }

  endAccess(c, leader, c.today);
  for (const inv of c.db.invites) if (inv.assignmentId === leader.assignmentId && inv.status === 'pending') inv.status = 'revoked';
  c.db.leaders = c.db.leaders.filter((l) => l.id !== leader.id);
  const person = c.db.people.find((p) => p.id === leader.personId);
  if (person?.mobile && person.status === 'active') sendMessage('sms', person.mobile, `You are no longer ${LEADER_ROLE_LABELS[leader.role]} of ${s.name} on Campusly.`);
  logEvent('leader_removed', `${name} as ${LEADER_ROLE_LABELS[leader.role]} at ${s.name}, by ${c.person.name}`, c.person.id);
  return leadershipDto(c, s);
});
