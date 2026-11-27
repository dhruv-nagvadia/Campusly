import type {
  CorrectionInput,
  DepartmentDto,
  DepartmentInput,
  DesignationDto,
  DesignationInput,
  HeadInput,
  AccessChangeInput,
  GiveLoginInput,
  HeadOptionDto,
  IdentityDto,
  ImportCheckDto,
  ImportCheckRowDto,
  ImportRequest,
  ImportResultDto,
  LeaveImpactDto,
  MobileCheckDto,
  StaffDocumentDto,
  StaffDocumentInput,
  StaffDocumentsDto,
  StaffDto,
  StaffInput,
  StaffListDto,
  StaffListItemDto,
  StaffOptionsDto,
  StatusInput,
  StructureDto,
} from '@/api/dto/staff';
import { VIEW_ONLY_BANNER } from '@/domain/access';
import { ROLE_LABELS, type RoleKey } from '@/domain/roles';
import { ARCHIVED_BANNER, LEADER_ROLE_LABELS } from '@/domain/school';
import {
  ACCESS_ROLES,
  ageOn,
  canReinstate,
  createsLoop,
  DOCUMENT_TYPE_LABELS,
  documentStatus,
  employmentFromText,
  genderFromText,
  INVITE_RESENDS_PER_DAY,
  JOINING_AHEAD_DAYS,
  maskAadhaar,
  maskPan,
  MIN_AGE,
  noticeEnded,
  PRINCIPAL_DESIGNATION,
  addDays,
  reinstateUntil,
  reportsToJunior,
  RESTRICTED_ACCESS_ROLES,
  roleKeyFor,
  type AccessRole,
} from '@/domain/staff';
import { formatDate } from '@/lib/format';
import { id } from '@/lib/ids';
import { normalizeMobile } from '@/lib/validation';
import { accessChangeSchema, correctionSchema, departmentSchema, designationSchema, giveLoginSchema, headSchema, importSchema, staffDocumentSchema, staffSchema, statusSchema } from '@/lib/validationStaff';
import type { AssignmentRecord, DepartmentRecord, DesignationRecord, MockDb, PersonRecord, SchoolRecord, StaffRecord } from '../db';
import { badRequest, forbidden, notFound } from '../http';
import { route } from '../server';
import { findPersonByMobile, logEvent, sendMessage } from '../services';
import { appAccessOf, currentStaffOf, departmentsOf, designationOf, designationsOf, effectiveRole, nextCodeFor, staffOf } from '../staffService';
import { validate } from './auth';
import { accessDate, billingStopped, caller, fieldError, findSchool, isFrozen, type Caller } from './schools';

/**
 * Flow 5: departments, designations and the staff directory (profiles, documents, status, import).
 * Contract: docs/flows/5-departments-and-staff/0-requirements.md section 14.
 */

const DAY = 86_400_000;
const INVITE_VALID_MS = 7 * DAY;
const INVITE_BASE_URL = 'https://app.campusly.example/invite/';
const PAGE_SIZE = 25;
const NO_EDIT = 'Your role can only view this.';
const TRUST_LOCK = 'Managed by the Trust';
const LEADER_KEYS: readonly RoleKey[] = ['principal', 'vice_principal', 'section_head', 'coordinator'];

/* ---------- who may do what ---------- */

interface Access {
  structure: 'edit' | 'view' | 'none';
  editTrust: boolean;
  restrictedRoles: boolean;
  staff: 'edit' | 'view' | 'own';
  docs: boolean;
  identity: boolean;
  reinstate: boolean;
  /** Whose app access this role may block: anyone (but leaders), staff without a restricted role, or nobody. */
  block: 'all' | 'basic' | 'none';
}

function accessFor(c: Caller): Access {
  if (c.kind === 'trust') {
    const full = c.caps.editSetup;
    return { structure: full ? 'edit' : 'view', editTrust: full, restrictedRoles: full, staff: full ? 'edit' : 'view', docs: full, identity: c.caps.ownerActions, reinstate: c.caps.ownerActions, block: c.caps.ownerActions ? 'all' : 'none' };
  }
  switch (c.assignment.roleKey) {
    case 'principal':
      return { structure: 'edit', editTrust: false, restrictedRoles: true, staff: 'edit', docs: true, identity: true, reinstate: true, block: 'all' };
    case 'administrative_officer':
      return { structure: 'edit', editTrust: false, restrictedRoles: false, staff: 'edit', docs: true, identity: true, reinstate: false, block: 'basic' };
    case 'hr_executive':
      return { structure: 'view', editTrust: false, restrictedRoles: false, staff: 'edit', docs: true, identity: true, reinstate: false, block: 'basic' };
    case 'vice_principal':
    case 'coordinator':
    case 'section_head':
      return { structure: 'view', editTrust: false, restrictedRoles: false, staff: 'view', docs: false, identity: false, reinstate: false, block: 'none' };
    default:
      return { structure: 'none', editTrust: false, restrictedRoles: false, staff: 'own', docs: false, identity: false, reinstate: false, block: 'none' };
  }
}

/** The school can be changed now: not archived or suspended, and its subscription is not stopped. */
const writable = (c: Caller, s: SchoolRecord): boolean => !isFrozen(s) && !billingStopped(c, s);

function whyReadOnly(c: Caller, s: SchoolRecord, level: 'edit' | 'view' | 'none' | 'own'): string | null {
  if (s.status === 'archived') return ARCHIVED_BANNER;
  if (s.status === 'suspended') return 'This school is suspended. Contact Campusly support.';
  if (billingStopped(c, s)) return "This school's subscription has ended. An Owner can pay from Subscription and billing.";
  if (level === 'edit') return null;
  return c.kind === 'trust' ? VIEW_ONLY_BANNER : NO_EDIT;
}

function requireStructure(c: Caller, s: SchoolRecord, a: Access, trust = false): void {
  if (a.structure === 'none') throw forbidden('NOT_ALLOWED', 'You cannot see departments. Ask the Principal.');
  const reason = whyReadOnly(c, s, a.structure);
  if (reason) throw forbidden(billingStopped(c, s) && a.structure === 'edit' ? 'PAYMENT_NEEDED' : isFrozen(s) ? 'SCHOOL_ARCHIVED' : 'READ_ONLY', reason);
  if (trust && !a.editTrust) throw forbidden('NOT_ALLOWED', 'Only an Owner or Full access trustee can change Trust departments.');
}

function requireStaffEdit(c: Caller, s: SchoolRecord, a: Access): void {
  if (a.staff === 'own') throw forbidden('NOT_ALLOWED', 'You cannot see the staff list. Ask HR.');
  const reason = whyReadOnly(c, s, a.staff);
  if (reason) throw forbidden(billingStopped(c, s) && a.staff === 'edit' ? 'PAYMENT_NEEDED' : isFrozen(s) ? 'SCHOOL_ARCHIVED' : 'READ_ONLY', reason);
}

const requireStaffView = (a: Access): void => {
  if (a.staff === 'own') throw forbidden('NOT_ALLOWED', 'You cannot see the staff list. Ask HR.');
};

/* ---------- lookups ---------- */

const personOf = (db: MockDb, st: StaffRecord): PersonRecord | undefined => db.people.find((p) => p.id === st.personId);

function findStaff(c: Caller, s: SchoolRecord, code: string | undefined): StaffRecord {
  const st = c.db.staff.find((x) => x.id === code && x.schoolId === s.id);
  if (!st) throw notFound('This staff member was not found.');
  return st;
}

/** Staff who may be seen by this caller: everyone (edit and view) or only the caller's own record. */
function findVisibleStaff(c: Caller, s: SchoolRecord, a: Access, code: string | undefined): StaffRecord {
  const st = findStaff(c, s, code);
  if (a.staff === 'own' && st.personId !== c.person.id) throw notFound('This staff member was not found.');
  return st;
}

const deptName = (db: MockDb, depId: string | undefined): string | null => (depId ? (db.departments.find((d) => d.id === depId)?.name ?? null) : null);

function headDto(db: MockDb, d: DepartmentRecord): { staffId: string; name: string } | null {
  const st = d.headStaffId ? db.staff.find((x) => x.id === d.headStaffId) : undefined;
  if (!st || st.status === 'left') return null;
  const person = personOf(db, st);
  return person ? { staffId: st.id, name: person.name } : null;
}

const inDepartment = (st: StaffRecord, depId: string): boolean => st.departmentId === depId || st.secondDepartmentId === depId;

/* ---------- settling (no scheduled job in the demo) ---------- */

/** A person On notice becomes Left the morning after the last working day. Runs when the staff data is read. */
function settle(c: Caller, s: SchoolRecord): void {
  for (const st of staffOf(c.db, s.id)) {
    if (st.status === 'notice' && noticeEnded(st.lastWorkingDay, c.today)) {
      applyLeft(c, s, st, st.lastWorkingDay ?? c.today, 'Last working day passed', 'Campusly');
    }
  }
}

/** Marks Left: ends access, sessions, leadership roles and department head posts at once (brief section 7). */
function applyLeft(c: Caller, s: SchoolRecord, st: StaffRecord, leftOn: string, reason: string, by: string): void {
  const { db } = c;
  st.status = 'left';
  st.leftOn = leftOn;
  st.leftReason = reason;
  st.leftBy = by;
  st.lastWorkingDay = undefined;
  endAssignment(c, st.assignmentId);
  st.assignmentId = undefined;
  st.accessBlock = undefined;
  for (const l of db.leaders.filter((x) => x.schoolId === s.id && x.personId === st.personId && !x.until)) {
    l.until = c.today;
    endAssignment(c, l.assignmentId);
  }
  for (const d of db.departments) if (d.headStaffId === st.id) d.headStaffId = null;
  for (const inv of db.invites) if (inv.personId === st.personId && inv.schoolId === s.id && inv.status === 'pending') inv.status = 'revoked';
  const name = personOf(db, st)?.name ?? st.id;
  const principal = db.leaders.find((l) => l.schoolId === s.id && l.role === 'principal' && !l.until);
  const principalMobile = principal ? db.people.find((p) => p.id === principal.personId)?.mobile : '';
  if (principalMobile) sendMessage('sms', principalMobile, `${name} (${st.id}) is no longer on the staff of ${s.name}. Access ended.`);
  logEvent('staff_left', `${name} (${st.id}) at ${s.name}, ${reason || 'no reason given'}, by ${by}`, c.person.id);
}

function endAssignment(c: Caller, assignmentId: string | undefined): void {
  const a = assignmentId ? c.db.assignments.find((x) => x.id === assignmentId) : undefined;
  if (!a) return;
  a.endsOn = accessDate(c.today, c.today);
  for (const ses of c.db.sessions) {
    if (ses.activeWorkspaceId === a.id && ses.status === 'active') {
      ses.status = 'ended';
      ses.endedReason = 'admin';
    }
  }
}

const isLeaderAssignment = (db: MockDb, a: AssignmentRecord): boolean => LEADER_KEYS.includes(a.roleKey) || db.leaders.some((l) => l.assignmentId === a.id);

/** Keeps the workspace of a person in line with the access role in force (a change of designation or default role). */
function syncAssignment(c: Caller, st: StaffRecord): void {
  const a = st.assignmentId ? c.db.assignments.find((x) => x.id === st.assignmentId) : undefined;
  if (!a || isLeaderAssignment(c.db, a)) return;
  const design = designationOf(c.db, st);
  const key = roleKeyFor(effectiveRole(c.db, st), design?.name ?? '');
  if (!key) {
    endAssignment(c, a.id);
    st.assignmentId = undefined;
  } else if (a.roleKey !== key) {
    a.roleKey = key;
  }
}

/** Gives the person a workspace in the school, with an invite when they have not signed in yet. */
function giveAccess(c: Caller, s: SchoolRecord, st: StaffRecord, person: PersonRecord): void {
  const { db } = c;
  const design = designationOf(db, st);
  const key = roleKeyFor(effectiveRole(db, st), design?.name ?? '');
  if (!key || !person.mobile) return;
  const asg: AssignmentRecord = { id: `asg_${id('s')}`, personId: person.id, roleKey: key, kind: 'school', orgId: s.orgId, schoolId: s.id, startsOn: accessDate(c.today, c.today) };
  db.assignments.push(asg);
  st.assignmentId = asg.id;
  const label = ROLE_LABELS[key];
  if (person.status === 'invited') {
    const token = id('inv');
    db.invites.push({ token, personId: person.id, invitedBy: c.person.name, orgId: s.orgId, schoolId: s.id, roleLabel: label, createdAt: c.ctx.now, validUntil: c.ctx.now + INVITE_VALID_MS, status: 'pending', assignmentId: asg.id, resendCount: 0 });
    const text = `${c.person.name} invited you to join ${s.name} as ${design?.name ?? label} on Campusly. Open ${INVITE_BASE_URL}${token} to accept. Valid for 7 days.`;
    sendMessage('sms', person.mobile, text);
    sendMessage('whatsapp', person.mobile, text);
  } else {
    const text = `${c.person.name} added you to ${s.name} as ${design?.name ?? label} on Campusly. Open the app and choose this school.`;
    sendMessage('sms', person.mobile, text);
    sendMessage('whatsapp', person.mobile, text);
  }
}

/* ---------- departments and designations (structure) ---------- */

function staffCountIn(db: MockDb, s: SchoolRecord, depId: string): number {
  return currentStaffOf(db, s.id).filter((st) => inDepartment(st, depId)).length;
}

function departmentDto(c: Caller, s: SchoolRecord, a: Access, d: DepartmentRecord): DepartmentDto {
  const { db } = c;
  const trust = d.schoolId === null;
  const staffCount = staffCountIn(db, s, d.id);
  const designationCount = db.designations.filter((x) => x.departmentId === d.id).length;
  const readOnly = whyReadOnly(c, s, a.structure);
  const locked = trust && !a.editTrust ? TRUST_LOCK : readOnly;
  let switchBlocked: string | null = null;
  if (d.templateKey === 'hostel' && s.campus === 'day') switchBlocked = 'Not needed for a day school';
  else if (d.on && staffCount > 0) switchBlocked = `Move or mark as left the ${staffCount} active staff in this department first`;
  return {
    id: d.id,
    name: d.name,
    template: !!d.templateKey,
    scope: trust ? 'trust' : 'school',
    schools: trust ? d.appliesTo : undefined,
    on: d.on,
    switchBlocked,
    head: headDto(db, d),
    staffCount,
    designationCount,
    locked,
    canDelete: !d.templateKey && !locked && staffCount === 0 && designationCount === 0,
  };
}

function designationDto(c: Caller, s: SchoolRecord, a: Access, d: DesignationRecord, all: DesignationRecord[]): DesignationDto {
  const { db } = c;
  const dep = db.departments.find((x) => x.id === d.departmentId);
  const trust = dep?.schoolId === null;
  const boss = d.reportsToId ? all.find((x) => x.id === d.reportsToId) : undefined;
  const staffCount = currentStaffOf(db, s.id).filter((st) => st.designationId === d.id).length;
  const readOnly = whyReadOnly(c, s, a.structure);
  const locked = trust && !a.editTrust ? TRUST_LOCK : readOnly;
  const reported = all.some((x) => x.reportsToId === d.id);
  return {
    id: d.id,
    name: d.name,
    departmentId: d.departmentId,
    level: d.level,
    reportsToId: d.reportsToId,
    reportsToName: boss?.name ?? null,
    role: d.role,
    appLogin: d.role !== 'none',
    teaching: d.teaching,
    police: d.police,
    template: !!d.templateKey,
    staffCount,
    juniorWarning: reportsToJunior(d.level, boss),
    locked,
    canDelete: !locked && staffCount === 0 && !reported && d.name !== PRINCIPAL_DESIGNATION,
  };
}

function structureDto(c: Caller, s: SchoolRecord): StructureDto {
  const a = accessFor(c);
  settle(c, s);
  const designations = designationsOf(c.db, s);
  const readOnly = whyReadOnly(c, s, a.structure);
  return {
    schoolId: s.id,
    schoolName: s.name,
    campus: s.campus,
    departments: departmentsOf(c.db, s).map((d) => departmentDto(c, s, a, d)),
    designations: designations.map((d) => designationDto(c, s, a, d, designations)),
    can: { edit: a.structure === 'edit' && writable(c, s), editTrust: a.editTrust && writable(c, s), restrictedRoles: a.restrictedRoles, head: a.structure === 'edit' && writable(c, s) },
    readOnlyReason: readOnly,
    trustSchools: a.editTrust ? c.db.schools.filter((x) => x.orgId === c.org.id && x.status !== 'archived').map((x) => ({ id: x.id, name: x.name })) : [],
  };
}

route('GET', '/schools/:id/structure', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  if (accessFor(c).structure === 'none') throw forbidden('NOT_ALLOWED', 'You cannot see departments. Ask the Principal.');
  return structureDto(c, s);
});

const nameTaken = (list: { id: string; name: string }[], name: string, exceptId?: string): boolean =>
  list.some((x) => x.id !== exceptId && x.name.trim().toLowerCase() === name.trim().toLowerCase());

function findDepartment(c: Caller, s: SchoolRecord, depId: string | undefined): DepartmentRecord {
  const d = departmentsOf(c.db, s).find((x) => x.id === depId);
  if (!d) throw notFound('This department was not found.');
  return d;
}

route('POST', '/schools/:id/departments', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  const data = validate(departmentSchema, ctx.body) as DepartmentInput;
  requireStructure(c, s, a, data.scope === 'trust');
  const siblings = data.scope === 'trust' ? c.db.departments.filter((d) => d.orgId === c.org.id && d.schoolId === null) : departmentsOf(c.db, s);
  if (nameTaken(siblings, data.name)) throw fieldError('name', 'Already exists in this school');
  const dep: DepartmentRecord = {
    id: id('dep'),
    orgId: c.org.id,
    schoolId: data.scope === 'trust' ? null : s.id,
    ...(data.scope === 'trust' ? { appliesTo: data.schools ?? 'all' } : {}),
    name: data.name.trim(),
    on: true,
    headStaffId: null,
  };
  c.db.departments.push(dep);
  logEvent('department_added', `${dep.name} (${data.scope === 'trust' ? 'Trust' : s.name}), by ${c.person.name}`, c.person.id);
  return structureDto(c, s);
});

route('PATCH', '/schools/:id/departments/:did', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  const dep = findDepartment(c, s, ctx.params.did);
  const data = validate(departmentSchema, ctx.body) as DepartmentInput;
  requireStructure(c, s, a, dep.schoolId === null);
  if (nameTaken(departmentsOf(c.db, s), data.name, dep.id)) throw fieldError('name', 'Already exists in this school');
  if (data.on !== undefined && data.on !== dep.on) {
    if (dep.templateKey === 'hostel' && s.campus === 'day') throw badRequest('NOT_NEEDED', 'Not needed for a day school', { on: 'Not needed for a day school' });
    const staffCount = staffCountIn(c.db, s, dep.id);
    if (!data.on && staffCount > 0) {
      throw badRequest('DEPARTMENT_HAS_STAFF', `Move or mark as left the ${staffCount} active staff in this department first`, { on: `Move or mark as left the ${staffCount} active staff in this department first` });
    }
    dep.on = data.on;
  }
  dep.name = data.name.trim();
  if (dep.schoolId === null && data.schools) dep.appliesTo = data.schools;
  logEvent('department_changed', `${dep.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return structureDto(c, s);
});

route('DELETE', '/schools/:id/departments/:did', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  const dep = findDepartment(c, s, ctx.params.did);
  requireStructure(c, s, a, dep.schoolId === null);
  if (dep.templateKey) throw badRequest('TEMPLATE_DEPARTMENT', 'A department of the template cannot be deleted. Switch it off instead.');
  if (staffCountIn(c.db, s, dep.id) > 0 || c.db.staff.some((st) => inDepartment(st, dep.id)) || c.db.designations.some((d) => d.departmentId === dep.id)) {
    throw badRequest('DEPARTMENT_IN_USE', 'This department has designations or staff. Move them first.');
  }
  c.db.departments = c.db.departments.filter((d) => d.id !== dep.id);
  logEvent('department_deleted', `${dep.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return structureDto(c, s);
});

/** Active staff of the department, plus the Principal, Vice Principal and Administrative Officer (brief screen 5). */
function headOptions(db: MockDb, s: SchoolRecord, dep: DepartmentRecord): HeadOptionDto[] {
  return currentStaffOf(db, s.id)
    .filter((st) => {
      const design = designationOf(db, st);
      return inDepartment(st, dep.id) || ['Principal', 'Vice Principal', 'Administrative Officer'].includes(design?.name ?? '');
    })
    .map((st) => ({ staffId: st.id, name: personOf(db, st)?.name ?? st.id, code: st.id, designation: designationOf(db, st)?.name ?? '' }))
    .sort((x, y) => x.name.localeCompare(y.name));
}

route('GET', '/schools/:id/departments/:did/head-options', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  if (a.structure === 'none') throw forbidden('NOT_ALLOWED', 'You cannot see departments. Ask the Principal.');
  return headOptions(c.db, s, findDepartment(c, s, ctx.params.did));
});

route('POST', '/schools/:id/departments/:did/head', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  const dep = findDepartment(c, s, ctx.params.did);
  requireStructure(c, s, a, dep.schoolId === null);
  const data = validate(headSchema, ctx.body) as HeadInput;
  if (data.staffId) {
    const option = headOptions(c.db, s, dep).find((o) => o.staffId === data.staffId);
    if (!option) throw fieldError('staffId', 'Choose someone from the list');
    dep.headStaffId = data.staffId;
    const st = c.db.staff.find((x) => x.id === data.staffId);
    const person = st ? personOf(c.db, st) : undefined;
    if (person?.mobile) sendMessage('sms', person.mobile, `You are now head of ${dep.name} at ${s.name} on Campusly.`);
    logEvent('department_head_set', `${option.name} heads ${dep.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  } else {
    dep.headStaffId = null;
    logEvent('department_head_cleared', `${dep.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  }
  return structureDto(c, s);
});

function checkDesignation(c: Caller, s: SchoolRecord, a: Access, data: DesignationInput, existing?: DesignationRecord): DepartmentRecord {
  const { db } = c;
  const all = designationsOf(db, s);
  const dep = departmentsOf(db, s).find((d) => d.id === data.departmentId);
  if (!dep) throw fieldError('departmentId', 'Choose a department');
  requireStructure(c, s, a, dep.schoolId === null);
  if (nameTaken(all, data.name, existing?.id)) throw fieldError('name', 'Already exists in this school');
  if (data.reportsToId) {
    const boss = all.find((d) => d.id === data.reportsToId);
    if (!boss) throw fieldError('reportsToId', 'Choose a designation of this school');
    if (existing && createsLoop(all.map((d) => ({ id: d.id, level: d.level, reportsToId: d.reportsToId })), existing.id, data.reportsToId)) {
      throw fieldError('reportsToId', 'This would create a reporting loop');
    }
  }
  const changesRole = !existing || existing.role !== data.role;
  if (changesRole && RESTRICTED_ACCESS_ROLES.includes(data.role) && !a.restrictedRoles) {
    throw fieldError('role', 'Only the Principal or a trustee can give this role', 'ROLE_NOT_ALLOWED');
  }
  return dep;
}

route('POST', '/schools/:id/designations', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  const data = validate(designationSchema, ctx.body) as DesignationInput;
  const dep = checkDesignation(c, s, a, data);
  c.db.designations.push({
    id: id('dsg'),
    orgId: c.org.id,
    schoolId: dep.schoolId === null ? null : s.id,
    departmentId: dep.id,
    name: data.name.trim(),
    level: data.level,
    reportsToId: data.reportsToId,
    role: data.role,
    teaching: data.teaching,
    police: data.police,
  });
  logEvent('designation_added', `${data.name.trim()} at ${s.name}, by ${c.person.name}`, c.person.id);
  return structureDto(c, s);
});

route('PATCH', '/schools/:id/designations/:did', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  const design = designationsOf(c.db, s).find((d) => d.id === ctx.params.did);
  if (!design) throw notFound('This designation was not found.');
  const data = validate(designationSchema, ctx.body) as DesignationInput;
  const dep = checkDesignation(c, s, a, data, design);
  if (design.name === PRINCIPAL_DESIGNATION && (data.name.trim() !== PRINCIPAL_DESIGNATION || data.departmentId !== design.departmentId)) {
    throw badRequest('PRINCIPAL_DESIGNATION', 'The Principal designation keeps its name and department.');
  }
  const holders = currentStaffOf(c.db, s.id).filter((st) => st.designationId === design.id);
  const roleChanged = design.role !== data.role;
  if (roleChanged) {
    for (const st of holders) {
      if (data.applyToHolders) st.roleOverride = undefined;
      else st.roleOverride ??= design.role;
    }
  }
  design.name = data.name.trim();
  design.departmentId = dep.id;
  design.level = data.level;
  design.reportsToId = data.reportsToId;
  design.role = data.role;
  design.teaching = data.teaching;
  design.police = data.police;
  if (roleChanged && data.applyToHolders) {
    for (const st of holders) {
      syncAssignment(c, st);
      const person = personOf(c.db, st);
      if (person?.mobile) sendMessage('sms', person.mobile, `Your access role at ${s.name} changed with your designation ${design.name}.`);
    }
  }
  logEvent('designation_changed', `${design.name} at ${s.name}${roleChanged ? `, role ${data.role}${data.applyToHolders ? ` applied to ${holders.length}` : ''}` : ''}, by ${c.person.name}`, c.person.id);
  return structureDto(c, s);
});

route('DELETE', '/schools/:id/designations/:did', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  const all = designationsOf(c.db, s);
  const design = all.find((d) => d.id === ctx.params.did);
  if (!design) throw notFound('This designation was not found.');
  const dep = departmentsOf(c.db, s).find((d) => d.id === design.departmentId);
  requireStructure(c, s, a, dep?.schoolId === null);
  if (design.name === PRINCIPAL_DESIGNATION) throw badRequest('PRINCIPAL_DESIGNATION', 'The Principal designation cannot be deleted.');
  const holders = currentStaffOf(c.db, s.id).filter((st) => st.designationId === design.id).length;
  if (holders > 0) throw badRequest('DESIGNATION_IN_USE', `${holders} active staff hold this designation. Move them first.`);
  if (c.db.staff.some((st) => st.designationId === design.id)) throw badRequest('DESIGNATION_IN_USE', 'People who left once held this designation, so it is kept.');
  if (all.some((d) => d.reportsToId === design.id)) throw badRequest('DESIGNATION_IN_USE', 'Other designations report to this one. Change them first.');
  c.db.designations = c.db.designations.filter((d) => d.id !== design.id);
  logEvent('designation_deleted', `${design.name} at ${s.name}, by ${c.person.name}`, c.person.id);
  return structureDto(c, s);
});

/* ---------- staff list ---------- */

function listItem(c: Caller, st: StaffRecord): StaffListItemDto {
  const { db } = c;
  const person = personOf(db, st);
  const design = designationOf(db, st);
  return {
    id: st.id,
    name: person?.name ?? st.id,
    designation: design?.name ?? '',
    department: deptName(db, st.departmentId) ?? '',
    secondDepartment: deptName(db, st.secondDepartmentId),
    mobile: st.sharedNumber ? (st.contactMobile ?? '') : (person?.mobile ?? ''),
    sharedNumber: st.sharedNumber,
    employmentType: st.employmentType,
    joiningDate: st.joiningDate,
    access: appAccessOf(db, st),
    status: st.status,
    teaching: !!design?.teaching,
    policeMissing: policeMissing(db, st),
  };
}

function policeMissing(db: MockDb, st: StaffRecord): boolean {
  if (st.status === 'left') return false;
  const design = designationOf(db, st);
  return !!design?.police && !db.staffDocuments.some((d) => d.staffId === st.id && d.type === 'police');
}

route('GET', '/schools/:id/staff', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  requireStaffView(a);
  settle(c, s);
  const { db } = c;
  const q = (ctx.query.q ?? '').trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '');
  const status = ctx.query.status ?? 'current';
  const page = Math.max(1, Number(ctx.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(ctx.query.pageSize) || PAGE_SIZE));
  const everyone = staffOf(db, s.id);
  const rows = everyone.map((st) => ({ st, item: listItem(c, st) }));
  const matches = rows.filter(({ st, item }) => {
    if (status === 'current' && st.status === 'left') return false;
    if (['active', 'notice', 'left'].includes(status) && st.status !== status) return false;
    if (ctx.query.department && !inDepartment(st, ctx.query.department)) return false;
    if (ctx.query.designation && st.designationId !== ctx.query.designation) return false;
    if (ctx.query.type && st.employmentType !== ctx.query.type) return false;
    if (ctx.query.access && item.access !== ctx.query.access) return false;
    if (q && !(item.name.toLowerCase().includes(q) || st.id.toLowerCase().includes(q) || (qDigits.length >= 3 && item.mobile.includes(qDigits)))) return false;
    return true;
  });
  matches.sort((x, y) => x.st.id.localeCompare(y.st.id));
  const current = rows.filter(({ st }) => st.status !== 'left');
  const dto: StaffListDto = {
    schoolId: s.id,
    schoolName: s.name,
    items: matches.slice((page - 1) * pageSize, page * pageSize).map((r) => r.item),
    total: matches.length,
    page,
    pageSize,
    counts: {
      active: rows.filter(({ st }) => st.status === 'active').length,
      onNotice: rows.filter(({ st }) => st.status === 'notice').length,
      left: rows.filter(({ st }) => st.status === 'left').length,
      teaching: current.filter(({ item }) => item.teaching).length,
      pendingInvites: current.filter(({ item }) => item.access === 'invited').length,
    },
    departments: departmentsOf(db, s).map((d) => ({ id: d.id, name: d.name })),
    designations: designationsOf(db, s).map((d) => ({ id: d.id, name: d.name, departmentId: d.departmentId })),
    can: { add: a.staff === 'edit' && writable(c, s), import: a.staff === 'edit' && writable(c, s) },
    readOnlyReason: a.staff === 'edit' ? whyReadOnly(c, s, 'edit') : (whyReadOnly(c, s, 'view') ?? NO_EDIT),
  };
  return dto;
});

/* ---------- staff form options and checks ---------- */

/** The subjects a teacher can teach (flow 6): school subjects only, and only for a teaching designation. */
function teachableSubjects(db: MockDb, schoolId: string, teaching: boolean, ids: string[] | undefined): string[] | undefined {
  if (!teaching || !ids || ids.length === 0) return undefined;
  const own = new Set(db.subjects.filter((x) => x.schoolId === schoolId).map((x) => x.id));
  const unique = [...new Set(ids)];
  if (unique.some((x) => !own.has(x))) throw fieldError('subjectIds', 'Choose subjects of this school');
  return unique;
}

route('GET', '/schools/:id/staff/options', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  requireStaffEdit(c, s, a);
  const deps = departmentsOf(c.db, s).filter((d) => d.on);
  const depIds = new Set(deps.map((d) => d.id));
  const dto: StaffOptionsDto = {
    departments: deps.map((d) => ({ id: d.id, name: d.name, scope: d.schoolId === null ? 'trust' : 'school' })),
    designations: designationsOf(c.db, s)
      .filter((d) => depIds.has(d.departmentId) && d.role !== 'principal')
      .map((d) => ({ id: d.id, name: d.name, departmentId: d.departmentId, role: d.role, appLogin: d.role !== 'none', teaching: d.teaching, police: d.police, restricted: RESTRICTED_ACCESS_ROLES.includes(d.role) })),
    nextCode: nextCodeFor(c.db, s),
    prefix: s.employeePrefix,
    subjects: c.db.subjects.filter((x) => x.schoolId === s.id && x.active).map((x) => ({ id: x.id, name: x.name, code: x.code })),
    roles: ACCESS_ROLES.filter((r) => !RESTRICTED_ACCESS_ROLES.includes(r)),
  };
  return dto;
});

route('GET', '/schools/:id/staff/mobile-check', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  requireStaffEdit(c, s, accessFor(c));
  const mobile = normalizeMobile(ctx.query.mobile ?? '');
  const person = /^[6-9]\d{9}$/.test(mobile) ? findPersonByMobile(mobile) : undefined;
  const dto: MobileCheckDto = { state: 'free' };
  if (!person) return dto;
  const records = c.db.staff.filter((st) => st.personId === person.id && st.orgId === c.org.id && st.status !== 'left' && st.id !== ctx.query.exceptStaffId);
  const here = records.find((st) => st.schoolId === s.id);
  if (here) return { state: 'here', name: person.name } satisfies MobileCheckDto;
  const there = records[0];
  if (there) return { state: 'elsewhere', name: person.name, schoolName: c.db.schools.find((x) => x.id === there.schoolId)?.name ?? '' } satisfies MobileCheckDto;
  return dto;
});

/* ---------- one staff member ---------- */

function leadershipOf(c: Caller, s: SchoolRecord, st: StaffRecord): string[] {
  return c.db.leaders.filter((l) => l.schoolId === s.id && l.personId === st.personId && !l.until && l.since <= c.today).map((l) => LEADER_ROLE_LABELS[l.role]);
}

function staffDto(c: Caller, s: SchoolRecord, a: Access, st: StaffRecord): StaffDto {
  const { db } = c;
  const person = personOf(db, st);
  const design = designationOf(db, st);
  const own = st.personId === c.person.id;
  const left = st.status === 'left';
  const can = writable(c, s);
  const access = appAccessOf(db, st);
  const role = effectiveRole(db, st);
  const boss = design?.reportsToId ? db.designations.find((d) => d.id === design.reportsToId) : undefined;
  const holders = boss
    ? currentStaffOf(db, s.id)
        .filter((x) => x.designationId === boss.id)
        .slice(0, 3)
        .map((x) => personOf(db, x)?.name ?? x.id)
    : [];
  const otherSchools = db.staff
    .filter((x) => x.personId === st.personId && x.id !== st.id && x.status !== 'left' && x.orgId === st.orgId)
    .map((x) => db.schools.find((sc) => sc.id === x.schoolId)?.name ?? '')
    .filter(Boolean);
  const edit = a.staff === 'edit' && can && !left;
  return {
    id: st.id,
    schoolId: s.id,
    schoolName: s.name,
    personId: st.personId,
    name: person?.name ?? st.id,
    mobile: st.sharedNumber ? (st.contactMobile ?? '') : (person?.mobile ?? ''),
    sharedNumber: st.sharedNumber,
    email: person?.email ?? '',
    gender: st.gender ?? null,
    dob: st.dob ?? null,
    address: st.address ?? '',
    photoName: st.photoName ?? '',
    departmentId: st.departmentId,
    department: deptName(db, st.departmentId) ?? '',
    secondDepartmentId: st.secondDepartmentId ?? null,
    secondDepartment: deptName(db, st.secondDepartmentId),
    designationId: st.designationId,
    designation: design?.name ?? '',
    level: design?.level ?? 4,
    manager: boss ? { designation: boss.name, holders } : null,
    employmentType: st.employmentType,
    joiningDate: st.joiningDate,
    qualifications: st.qualifications ?? '',
    weeklyPeriodLimit: st.weeklyPeriodLimit ?? null,
    subjects: (st.subjectIds ?? []).flatMap((sid) => {
      const sub = db.subjects.find((x) => x.id === sid);
      return sub ? [{ id: sub.id, name: sub.name, code: sub.code }] : [];
    }),
    teaching: !!design?.teaching,
    police: !!design?.police,
    status: st.status,
    lastWorkingDay: st.lastWorkingDay ?? null,
    leftOn: st.leftOn ?? null,
    leftReason: st.leftReason ?? '',
    reinstateUntil: st.leftOn ? reinstateUntil(st.leftOn) : null,
    access,
    block: st.accessBlock ? { ...st.accessBlock } : null,
    role,
    roleChanged: !!st.roleOverride && st.roleOverride !== design?.role,
    leadership: leadershipOf(c, s, st),
    otherSchools,
    identity: {
      hasPan: !!st.pan,
      hasAadhaar: !!st.aadhaarLast4,
      panMasked: st.pan ? maskPan(st.pan) : '',
      aadhaarMasked: st.aadhaarLast4 ? maskAadhaar(st.aadhaarLast4) : '',
      consent: st.identityConsent,
    },
    policeMissing: policeMissing(db, st),
    can: {
      edit,
      status: edit,
      reinstate: a.reinstate && can && left && canReinstate(st.leftOn, c.today),
      resendInvite: edit && role !== 'none' && (access === 'invited' || access === 'none') && !st.sharedNumber,
      giveLogin: edit && st.sharedNumber && role !== 'none',
      blockAccess: edit && !st.accessBlock && blockWhy(c, a, st) === null,
      unblockAccess: edit && !!st.accessBlock && blockWhy(c, a, st) === null,
      documents: a.docs || own,
      uploadDocuments: a.docs && can && !left,
      identity: a.identity,
      askCorrection: own && !left,
    },
    readOnlyReason: left ? `Left on ${formatDate(st.leftOn ?? c.today)}. Read-only record` : edit ? null : (whyReadOnly(c, s, a.staff === 'own' ? 'view' : a.staff) ?? NO_EDIT),
  };
}

route('GET', '/schools/:id/staff/me', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  settle(c, s);
  const st = staffOf(c.db, s.id)
    .filter((x) => x.personId === c.person.id)
    .sort((x, y) => (x.status === 'left' ? 1 : 0) - (y.status === 'left' ? 1 : 0))[0];
  if (!st) throw notFound('You are not on the staff list of this school.');
  return staffDto(c, s, accessFor(c), st);
});

route('GET', '/schools/:id/staff/:sid', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  settle(c, s);
  return staffDto(c, s, a, findVisibleStaff(c, s, a, ctx.params.sid));
});

/** Checks a staff form and returns the person to use (an existing one, or null for a new person). */
function checkStaff(c: Caller, s: SchoolRecord, data: StaffInput, existing?: StaffRecord): { person: PersonRecord | null; design: DesignationRecord; role: AccessRole } {
  const { db } = c;
  const deps = departmentsOf(db, s);
  const dep = deps.find((d) => d.id === data.departmentId);
  if (!dep) throw fieldError('departmentId', 'Choose a department');
  if (!dep.on && dep.id !== existing?.departmentId) throw fieldError('departmentId', 'This department is switched off');
  if (data.secondDepartmentId && !deps.some((d) => d.id === data.secondDepartmentId && (d.on || d.id === existing?.secondDepartmentId))) {
    throw fieldError('secondDepartmentId', 'Choose a department that is in use');
  }
  const design = designationsOf(db, s).find((d) => d.id === data.designationId);
  if (!design || design.departmentId !== dep.id) throw fieldError('designationId', 'Choose a designation of this department');
  if (design.role === 'principal' && design.id !== existing?.designationId) {
    throw fieldError('designationId', 'The Principal is added from Leadership', 'USE_LEADERSHIP');
  }
  let role: AccessRole = design.role;
  if (data.role && data.role !== design.role) {
    if (RESTRICTED_ACCESS_ROLES.includes(data.role)) throw fieldError('role', 'Only the Principal or a trustee can give this role', 'ROLE_NOT_ALLOWED');
    if (design.role === 'none') throw fieldError('role', 'This designation has no app login', 'NO_LOGIN');
    role = data.role;
  }
  if (data.appAccess === 'invite' && role === 'none') throw fieldError('appAccess', 'This designation has no app login', 'NO_LOGIN');
  const mobile = normalizeMobile(data.mobile);
  let person: PersonRecord | null = null;
  if (!data.sharedNumber) {
    const found = findPersonByMobile(mobile);
    if (found && found.id !== existing?.personId) {
      if (found.status === 'left') throw fieldError('mobile', 'This number cannot be used');
      const records = db.staff.filter((st) => st.personId === found.id && st.orgId === c.org.id);
      const here = records.find((st) => st.schoolId === s.id);
      if (here && here.status !== 'left') throw fieldError('mobile', `Already used by ${found.name}`, 'MOBILE_IN_USE');
      if (here && here.status === 'left' && canReinstate(here.leftOn, c.today)) {
        throw fieldError('mobile', `${found.name} left on ${formatDate(here.leftOn ?? '')}. Reinstate them from their profile until ${formatDate(reinstateUntil(here.leftOn ?? c.today))}.`, 'LEFT_RECENTLY');
      }
      const elsewhere = records.find((st) => st.schoolId !== s.id && st.status !== 'left');
      if (elsewhere && !data.useExistingPerson) {
        const where = db.schools.find((x) => x.id === elsewhere.schoolId)?.name ?? 'another school';
        throw fieldError('mobile', `${found.name} is already on the staff of ${where}. Add this person to ${s.name}?`, 'PERSON_ELSEWHERE');
      }
      person = found;
    }
    if (existing && !person) {
      const own = personOf(db, existing);
      if (own && own.mobile !== mobile && own.status === 'active') throw fieldError('mobile', 'Only the person can change a number that has signed in', 'MOBILE_LOCKED');
    }
  }
  return { person, design, role };
}

const trimmed = (v: string | undefined): string | undefined => {
  const t = v?.trim();
  return t ? t : undefined;
};

route('POST', '/schools/:id/staff', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  requireStaffEdit(c, s, a);
  const data = validate(staffSchema, ctx.body) as StaffInput;
  const { person: known, design, role } = checkStaff(c, s, data);
  const { db } = c;
  const code = trimmed(data.employeeCode) ?? nextCodeFor(db, s);
  if (db.staff.some((st) => st.id.toLowerCase() === code.toLowerCase())) throw fieldError('employeeCode', 'Code already used');
  const mobile = normalizeMobile(data.mobile);
  const wantsInvite = data.appAccess === 'invite' && !data.sharedNumber;

  let person = known;
  if (!person) {
    person = {
      id: id('per'),
      name: data.name.trim(),
      mobile: data.sharedNumber ? '' : mobile,
      email: trimmed(data.email),
      status: wantsInvite ? 'invited' : 'no_login',
      language: 'en',
      privacyAcceptedVersion: null,
      parentConsentPurposes: null,
    };
    db.people.push(person);
  } else if (!person.email && trimmed(data.email)) {
    person.email = trimmed(data.email);
  }
  const st: StaffRecord = {
    id: code,
    personId: person.id,
    orgId: s.orgId,
    schoolId: s.id,
    designationId: design.id,
    departmentId: data.departmentId,
    secondDepartmentId: trimmed(data.secondDepartmentId),
    employmentType: data.employmentType,
    joiningDate: data.joiningDate,
    gender: data.gender || undefined,
    dob: trimmed(data.dob),
    address: trimmed(data.address),
    qualifications: trimmed(data.qualifications),
    weeklyPeriodLimit: data.weeklyPeriodLimit ?? undefined,
    subjectIds: teachableSubjects(db, s.id, design.teaching, data.subjectIds),
    photoName: trimmed(data.photoName),
    contactMobile: data.sharedNumber ? mobile : undefined,
    sharedNumber: data.sharedNumber,
    pan: trimmed(data.pan),
    aadhaarLast4: trimmed(data.aadhaarLast4),
    identityConsent: !!(data.pan || data.aadhaarLast4) && data.consent,
    roleOverride: role !== design.role ? role : undefined,
    status: 'active',
    createdAt: c.ctx.now,
  };
  db.staff.push(st);
  if (wantsInvite) giveAccess(c, s, st, person);
  s.numbersIssued = true;
  logEvent('staff_added', `${person.name} (${code}) as ${design.name} at ${s.name}${wantsInvite ? ', invited' : ''}, by ${c.person.name}`, c.person.id);
  return staffDto(c, s, a, st);
});

route('PATCH', '/schools/:id/staff/:sid', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  requireStaffEdit(c, s, a);
  const st = findStaff(c, s, ctx.params.sid);
  if (st.status === 'left') throw badRequest('STAFF_LEFT', `Left on ${formatDate(st.leftOn ?? c.today)}. The record is read-only.`);
  const data = validate(staffSchema, { ...(ctx.body as object), employeeCode: st.id }) as StaffInput;
  const { person: other, design, role } = checkStaff(c, s, data, st);
  if (other) throw fieldError('mobile', `Already used by ${other.name}`, 'MOBILE_IN_USE');
  const { db } = c;
  const person = personOf(db, st);
  if (!person) throw notFound('This staff member was not found.');
  const mobile = normalizeMobile(data.mobile);
  if (st.sharedNumber !== data.sharedNumber) throw fieldError('sharedNumber', 'The number type cannot be changed here. Use Give app login on the profile when the person has their own number.');
  if (st.sharedNumber) st.contactMobile = mobile;
  else if (person.mobile !== mobile) person.mobile = mobile;
  person.name = data.name.trim();
  person.email = trimmed(data.email);
  const before = st.designationId;
  st.designationId = design.id;
  st.departmentId = data.departmentId;
  st.secondDepartmentId = trimmed(data.secondDepartmentId);
  st.employmentType = data.employmentType;
  st.joiningDate = data.joiningDate;
  st.gender = data.gender || undefined;
  st.dob = trimmed(data.dob);
  st.address = trimmed(data.address);
  st.qualifications = trimmed(data.qualifications);
  st.weeklyPeriodLimit = data.weeklyPeriodLimit ?? undefined;
  st.subjectIds = teachableSubjects(db, st.schoolId, design.teaching, data.subjectIds);
  st.photoName = trimmed(data.photoName) ?? st.photoName;
  // The form only ever sees the masked values, so a blank PAN or Aadhaar means "keep what is saved".
  const newPan = trimmed(data.pan);
  const newAadhaar = trimmed(data.aadhaarLast4);
  const identityChanged = (!!newPan && newPan !== st.pan) || (!!newAadhaar && newAadhaar !== st.aadhaarLast4);
  if (newPan) st.pan = newPan;
  if (newAadhaar) st.aadhaarLast4 = newAadhaar;
  if (newPan || newAadhaar) st.identityConsent = data.consent;
  st.roleOverride = role !== design.role ? role : undefined;
  syncAssignment(c, st);
  if (data.appAccess === 'invite' && !st.assignmentId && !st.sharedNumber && role !== 'none') {
    if (person.status === 'no_login') person.status = 'invited';
    giveAccess(c, s, st, person);
  }
  logEvent('staff_changed', `${person.name} (${st.id}) at ${s.name}${before !== design.id ? `, now ${design.name}` : ''}, by ${c.person.name}`, c.person.id);
  if (identityChanged) logEvent('staff_identity_changed', `${st.id} at ${s.name}, by ${c.person.name}`, c.person.id);
  return staffDto(c, s, a, st);
});

/* ---------- status: notice, left, reinstate ---------- */

function principalOf(c: Caller, s: SchoolRecord, st: StaffRecord): boolean {
  return c.db.leaders.some((l) => l.schoolId === s.id && l.role === 'principal' && l.personId === st.personId && l.since <= c.today && (!l.until || l.until > c.today));
}

route('GET', '/schools/:id/staff/:sid/leave-impact', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  requireStaffEdit(c, s, a);
  const st = findStaff(c, s, ctx.params.sid);
  const dto: LeaveImpactDto = {
    appAccess: appAccessOf(c.db, st) === 'active' || appAccessOf(c.db, st) === 'invited',
    headOf: c.db.departments.filter((d) => d.headStaffId === st.id).map((d) => d.name),
    leadership: leadershipOf(c, s, st),
    isPrincipal: principalOf(c, s, st),
    joiningDate: st.joiningDate,
  };
  return dto;
});

route('POST', '/schools/:id/staff/:sid/status', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  const data = validate(statusSchema, ctx.body) as StatusInput;
  if (data.action === 'reinstate') {
    if (!writable(c, s)) requireStaffEdit(c, s, a);
    if (!a.reinstate) throw forbidden('NOT_ALLOWED', 'Only the Principal or an Owner can reinstate a person.');
  } else {
    requireStaffEdit(c, s, a);
  }
  const st = findStaff(c, s, ctx.params.sid);
  const person = personOf(c.db, st);
  const name = person?.name ?? st.id;

  switch (data.action) {
    case 'notice': {
      if (st.status !== 'active') throw badRequest('NOT_ACTIVE', 'Only an Active person can be put on notice.');
      const day = data.lastWorkingDay ?? '';
      if (day < c.today) throw fieldError('lastWorkingDay', 'Pick today or a later date');
      if (day < st.joiningDate) throw fieldError('lastWorkingDay', 'Must be after the joining date');
      if (principalOf(c, s, st)) throw badRequest('PRINCIPAL_CANNOT_LEAVE', 'The Principal cannot leave until a trustee replaces them.');
      st.status = 'notice';
      st.lastWorkingDay = day;
      logEvent('staff_notice', `${name} (${st.id}), last working day ${day}, by ${c.person.name}`, c.person.id);
      break;
    }
    case 'cancel_notice': {
      if (st.status !== 'notice') throw badRequest('NOT_ON_NOTICE', 'This person is not on notice.');
      st.status = 'active';
      st.lastWorkingDay = undefined;
      logEvent('staff_notice_cancelled', `${name} (${st.id}), by ${c.person.name}`, c.person.id);
      break;
    }
    case 'left': {
      if (st.status === 'left') throw badRequest('ALREADY_LEFT', 'This person has already left.');
      const day = data.leftOn ?? '';
      if (day < st.joiningDate) throw fieldError('leftOn', 'Cannot be before the joining date');
      if (day > c.today) throw fieldError('leftOn', 'Use On notice for a later date');
      if (principalOf(c, s, st)) throw badRequest('PRINCIPAL_CANNOT_LEAVE', 'The Principal cannot be marked Left until a trustee replaces them in Leadership.');
      applyLeft(c, s, st, day, data.reason?.trim() ?? '', c.person.name);
      break;
    }
    case 'reinstate': {
      if (st.status !== 'left') throw badRequest('NOT_LEFT', 'This person has not left.');
      if (!canReinstate(st.leftOn, c.today)) throw badRequest('REINSTATE_OVER', `A person can be reinstated for ${7} days. Add them again with a new record.`);
      st.status = 'active';
      st.leftOn = undefined;
      st.leftReason = undefined;
      st.leftBy = undefined;
      // Same record, invite sent again, roles are not restored (they are given again in Leadership)
      if (person && person.mobile && !st.sharedNumber && effectiveRole(c.db, st) !== 'none') {
        if (person.status !== 'invited') person.status = person.status === 'left' ? 'invited' : person.status;
        giveAccess(c, s, st, person);
      }
      logEvent('staff_reinstated', `${name} (${st.id}) at ${s.name}, by ${c.person.name}`, c.person.id);
      break;
    }
  }
  return staffDto(c, s, a, st);
});

route('POST', '/schools/:id/staff/:sid/invite', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  requireStaffEdit(c, s, a);
  const st = findStaff(c, s, ctx.params.sid);
  const person = personOf(c.db, st);
  const role = effectiveRole(c.db, st);
  if (!person || st.status === 'left' || st.sharedNumber || role === 'none' || !person.mobile) throw badRequest('NO_LOGIN', 'This person cannot get an invite.');
  const sent = st.inviteResends?.day === c.today ? st.inviteResends.count : 0;
  if (sent >= INVITE_RESENDS_PER_DAY) throw badRequest('INVITE_LIMIT', `You can send ${INVITE_RESENDS_PER_DAY} invites a day. Try again tomorrow.`);
  st.inviteResends = { day: c.today, count: sent + 1 };
  if (!st.assignmentId) {
    if (person.status === 'no_login') person.status = 'invited';
    giveAccess(c, s, st, person);
  } else {
    const invite = c.db.invites.find((i) => i.assignmentId === st.assignmentId && i.status === 'pending');
    if (invite) {
      invite.validUntil = c.ctx.now + INVITE_VALID_MS;
      invite.resendCount = (invite.resendCount ?? 0) + 1;
      const text = `${c.person.name} invited you to join ${s.name} on Campusly. Open ${INVITE_BASE_URL}${invite.token} to accept. Valid for 7 days.`;
      sendMessage('sms', person.mobile, text);
      sendMessage('whatsapp', person.mobile, text);
    } else if (person.status === 'invited') {
      // The invite ran out: make a new one for the same workspace
      const token = id('inv');
      const assignment = c.db.assignments.find((x) => x.id === st.assignmentId);
      c.db.invites.push({ token, personId: person.id, invitedBy: c.person.name, orgId: s.orgId, schoolId: s.id, roleLabel: assignment ? ROLE_LABELS[assignment.roleKey] : 'Staff', createdAt: c.ctx.now, validUntil: c.ctx.now + INVITE_VALID_MS, status: 'pending', assignmentId: st.assignmentId, resendCount: 1 });
      sendMessage('sms', person.mobile, `${c.person.name} invited you to join ${s.name} on Campusly. Open ${INVITE_BASE_URL}${token} to accept. Valid for 7 days.`);
    } else {
      throw badRequest('ALREADY_ACTIVE', `${person.name} has already signed in.`);
    }
  }
  logEvent('staff_invite_sent', `${person.name} (${st.id}) at ${s.name}, by ${c.person.name}`, c.person.id);
  return staffDto(c, s, a, st);
});

/* ---------- login: give it later, block it, unblock it ---------- */

/** Why this caller cannot block or unblock the person's app access, or null when they can. */
function blockWhy(c: Caller, a: Access, st: StaffRecord): string | null {
  if (a.block === 'none') return 'Only the Principal, an Owner, Office admin or HR can block app access.';
  if (st.personId === c.person.id) return 'You cannot block your own access.';
  if (st.status === 'left') return 'App access already ended when this person left.';
  const asg = st.assignmentId ? c.db.assignments.find((x) => x.id === st.assignmentId) : undefined;
  if (!asg) return 'This person has no app access to block.';
  if (isLeaderAssignment(c.db, asg) || c.db.leaders.some((l) => l.personId === st.personId && l.schoolId === st.schoolId && !l.until)) {
    return 'Leaders are changed from Leadership, not blocked here.';
  }
  if (a.block === 'basic' && RESTRICTED_ACCESS_ROLES.includes(effectiveRole(c.db, st))) return 'Only the Principal or an Owner can block this person.';
  return null;
}

route('POST', '/schools/:id/staff/:sid/login', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  requireStaffEdit(c, s, a);
  const st = findStaff(c, s, ctx.params.sid);
  const data = validate(giveLoginSchema, ctx.body) as GiveLoginInput;
  if (st.status === 'left') throw badRequest('STAFF_LEFT', `Left on ${formatDate(st.leftOn ?? c.today)}. The record is read-only.`);
  if (!st.sharedNumber) throw badRequest('HAS_NUMBER', 'This person already has their own number. Use Send invite.');
  if (effectiveRole(c.db, st) === 'none') throw badRequest('NO_LOGIN', 'This designation has no app login.');
  const person = personOf(c.db, st);
  if (!person) throw notFound('This staff member was not found.');
  const mobile = normalizeMobile(data.mobile);
  const found = findPersonByMobile(mobile);
  if (found && found.id !== person.id) {
    throw fieldError('mobile', found.status === 'left' ? 'This number cannot be used' : `Already used by ${found.name}`, 'MOBILE_IN_USE');
  }
  person.mobile = mobile;
  if (!person.email && trimmed(data.email)) person.email = trimmed(data.email);
  person.status = 'invited';
  st.sharedNumber = false;
  st.contactMobile = undefined;
  giveAccess(c, s, st, person);
  logEvent('staff_login_given', `${person.name} (${st.id}) at ${s.name}, by ${c.person.name}`, c.person.id);
  return staffDto(c, s, a, st);
});

route('POST', '/schools/:id/staff/:sid/access', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  if (a.block === 'none') throw forbidden('NOT_ALLOWED', 'Only the Principal, an Owner, Office admin or HR can block app access.');
  requireStaffEdit(c, s, a);
  const st = findStaff(c, s, ctx.params.sid);
  const data = validate(accessChangeSchema, ctx.body) as AccessChangeInput;
  const why = blockWhy(c, a, st);
  if (why) throw forbidden('NOT_ALLOWED', why);
  const person = personOf(c.db, st);
  const asg = c.db.assignments.find((x) => x.id === st.assignmentId);
  if (!person || !asg) throw notFound('This staff member was not found.');
  if (data.action === 'block') {
    if (st.accessBlock) throw badRequest('ALREADY_BLOCKED', 'App access is already blocked.');
    const reason = data.reason?.trim() ?? '';
    st.accessBlock = { on: c.today, by: c.person.name, reason };
    endAssignment(c, asg.id);
    for (const inv of c.db.invites) if (inv.assignmentId === asg.id && inv.status === 'pending') inv.status = 'revoked';
    if (person.mobile) sendMessage('sms', person.mobile, `Your access to ${s.name} on Campusly was blocked by ${c.person.name}. Contact the school office.`);
    logEvent('staff_access_blocked', `${person.name} (${st.id}) at ${s.name}, ${reason}, by ${c.person.name}`, c.person.id);
  } else {
    if (!st.accessBlock) throw badRequest('NOT_BLOCKED', 'App access is not blocked.');
    st.accessBlock = undefined;
    asg.endsOn = undefined;
    if (person.status === 'invited') {
      // They never signed in, so the old invite was cancelled by the block: send a new one.
      const token = id('inv');
      c.db.invites.push({ token, personId: person.id, invitedBy: c.person.name, orgId: s.orgId, schoolId: s.id, roleLabel: ROLE_LABELS[asg.roleKey], createdAt: c.ctx.now, validUntil: c.ctx.now + INVITE_VALID_MS, status: 'pending', assignmentId: asg.id, resendCount: 0 });
      if (person.mobile) sendMessage('sms', person.mobile, `${c.person.name} invited you to join ${s.name} on Campusly. Open ${INVITE_BASE_URL}${token} to accept. Valid for 7 days.`);
    } else if (person.mobile) {
      sendMessage('sms', person.mobile, `Your access to ${s.name} on Campusly is open again.`);
    }
    logEvent('staff_access_unblocked', `${person.name} (${st.id}) at ${s.name}, by ${c.person.name}`, c.person.id);
  }
  return staffDto(c, s, a, st);
});

route('GET', '/schools/:id/staff/:sid/identity', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  if (!a.identity) throw forbidden('NOT_ALLOWED', 'Only HR, Office admin, the Principal and an Owner can open these details.');
  const st = findStaff(c, s, ctx.params.sid);
  logEvent('staff_identity_viewed', `${st.id} at ${s.name}, by ${c.person.name}`, c.person.id);
  const dto: IdentityDto = { pan: st.pan ?? '', aadhaarLast4: st.aadhaarLast4 ?? '' };
  return dto;
});

// Removing the saved PAN and Aadhaar (for example a wrong number, or consent withdrawn). The log keeps who did it, not the numbers.
route('DELETE', '/schools/:id/staff/:sid/identity', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  if (!a.identity) throw forbidden('NOT_ALLOWED', 'Only HR, Office admin, the Principal and an Owner can remove these details.');
  requireStaffEdit(c, s, a);
  const st = findStaff(c, s, ctx.params.sid);
  if (st.status === 'left') throw badRequest('STAFF_LEFT', `Left on ${formatDate(st.leftOn ?? c.today)}. The record is read-only.`);
  if (!st.pan && !st.aadhaarLast4) throw badRequest('NO_IDENTITY', 'There is no PAN or Aadhaar saved for this person.');
  st.pan = undefined;
  st.aadhaarLast4 = undefined;
  st.identityConsent = false;
  logEvent('staff_identity_removed', `${st.id} at ${s.name}, by ${c.person.name}`, c.person.id);
  return staffDto(c, s, a, st);
});

/* ---------- documents ---------- */

function documentsDto(c: Caller, s: SchoolRecord, a: Access, st: StaffRecord): StaffDocumentsDto {
  const { db } = c;
  const own = st.personId === c.person.id;
  if (!a.docs && !own) throw forbidden('NOT_ALLOWED', 'You cannot see the documents of other staff.');
  const items: StaffDocumentDto[] = db.staffDocuments
    .filter((d) => d.staffId === st.id)
    .reverse() // newest last in storage, so equal timestamps still list newest first
    .sort((x, y) => y.uploadedAt - x.uploadedAt)
    .map((d) => ({
      id: d.id,
      type: d.type,
      typeLabel: DOCUMENT_TYPE_LABELS[d.type],
      fileName: d.fileName,
      size: d.size,
      issuedOn: d.issuedOn ?? null,
      validUntil: d.validUntil ?? null,
      remarks: d.remarks ?? '',
      status: d.type === 'police' ? documentStatus(d.validUntil, c.today) : 'ok',
      uploadedBy: d.uploadedBy,
      uploadedAt: d.uploadedAt,
    }));
  const design = designationOf(db, st);
  const missing = st.status !== 'left' && design?.police && !items.some((d) => d.type === 'police') ? { type: 'police' as const, designation: design.name } : null;
  const edit = a.docs && writable(c, s) && st.status !== 'left';
  return { items, missing, can: { upload: edit, remove: edit } };
}

route('GET', '/schools/:id/staff/:sid/documents', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  return documentsDto(c, s, a, findVisibleStaff(c, s, a, ctx.params.sid));
});

route('POST', '/schools/:id/staff/:sid/documents', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  if (!a.docs) throw forbidden('NOT_ALLOWED', 'You cannot add documents. Ask HR.');
  requireStaffEdit(c, s, a);
  const st = findStaff(c, s, ctx.params.sid);
  if (st.status === 'left') throw badRequest('STAFF_LEFT', 'The record is read-only.');
  const data = validate(staffDocumentSchema, ctx.body) as StaffDocumentInput;
  c.db.staffDocuments.push({
    id: id('sdoc'),
    staffId: st.id,
    orgId: s.orgId,
    schoolId: s.id,
    type: data.type,
    fileName: data.fileName,
    size: data.size,
    issuedOn: trimmed(data.issuedOn),
    validUntil: trimmed(data.validUntil),
    remarks: trimmed(data.remarks),
    uploadedBy: c.person.name,
    uploadedAt: c.ctx.now,
  });
  logEvent('staff_document_added', `${DOCUMENT_TYPE_LABELS[data.type]} for ${st.id} at ${s.name}, by ${c.person.name}`, c.person.id);
  return documentsDto(c, s, a, st);
});

route('DELETE', '/schools/:id/staff/:sid/documents/:did', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = accessFor(c);
  if (!a.docs) throw forbidden('NOT_ALLOWED', 'You cannot remove documents. Ask HR.');
  requireStaffEdit(c, s, a);
  const st = findStaff(c, s, ctx.params.sid);
  const doc = c.db.staffDocuments.find((d) => d.id === ctx.params.did && d.staffId === st.id);
  if (!doc) throw notFound('This document was not found.');
  c.db.staffDocuments = c.db.staffDocuments.filter((d) => d.id !== doc.id);
  logEvent('staff_document_deleted', `${DOCUMENT_TYPE_LABELS[doc.type]} (${doc.fileName}) of ${st.id} at ${s.name}, by ${c.person.name}`, c.person.id);
  return documentsDto(c, s, a, st);
});

route('POST', '/schools/:id/staff/me/correction', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const st = staffOf(c.db, s.id).find((x) => x.personId === c.person.id && x.status !== 'left');
  if (!st) throw notFound('You are not on the staff list of this school.');
  const data = validate(correctionSchema, ctx.body) as CorrectionInput;
  c.db.corrections.push({ id: id('cor'), staffId: st.id, schoolId: s.id, orgId: s.orgId, message: data.message.trim(), at: c.ctx.now, by: c.person.name });
  // Goes to HR: the people who hold the HR Executive workspace here
  for (const asg of c.db.assignments.filter((x) => x.schoolId === s.id && x.roleKey === 'hr_executive' && !x.endsOn)) {
    const hr = c.db.people.find((p) => p.id === asg.personId);
    if (hr?.mobile) sendMessage('sms', hr.mobile, `${c.person.name} (${st.id}) asked for a correction: ${data.message.trim().slice(0, 120)}`);
  }
  logEvent('staff_correction_asked', `${st.id} at ${s.name}`, c.person.id);
  return { ok: true };
});

/* ---------- import ---------- */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function checkRow(c: Caller, s: SchoolRecord, row: ImportRequest['rows'][number], seen: Set<string>): ImportCheckRowDto & { design?: DesignationRecord } {
  const { db } = c;
  const out = (message: string, design?: DesignationRecord): ImportCheckRowDto & { design?: DesignationRecord } => ({
    row: row.row,
    name: row.name,
    mobile: row.mobile,
    designation: row.designation,
    ok: message === '',
    message,
    design,
  });
  const name = row.name.trim();
  if (name.length < 2) return out('Enter the full name');
  const mobile = normalizeMobile(row.mobile);
  if (!/^[6-9]\d{9}$/.test(mobile)) return out('Enter a valid 10-digit mobile');
  if (seen.has(mobile)) return out('This mobile is repeated in the file');
  const design = designationsOf(db, s).find((d) => d.name.toLowerCase() === row.designation.trim().toLowerCase() && d.role !== 'principal');
  if (!design) return out('Designation not found in this school');
  const dep = departmentsOf(db, s).find((d) => d.id === design.departmentId);
  if (!dep?.on) return out('The department of this designation is switched off');
  if (row.email.trim() && !EMAIL_RE.test(row.email.trim())) return out('Enter a valid email address');
  if (row.employmentType.trim() && !employmentFromText(row.employmentType)) return out('Employment type must be Permanent, Probation, Contract, Part-time or Visiting');
  const joining = row.joiningDate.trim() || c.today;
  if (!DATE_RE.test(joining)) return out('Joining date must look like 2026-10-01');
  if (joining > addDays(c.today, JOINING_AHEAD_DAYS)) return out(`Joining date can be at most ${JOINING_AHEAD_DAYS} days ahead`);
  if (row.gender.trim() && !genderFromText(row.gender)) return out('Gender must be Female, Male or Other');
  if (row.dob.trim()) {
    if (!DATE_RE.test(row.dob.trim())) return out('Date of birth must look like 1992-04-18');
    if (ageOn(row.dob.trim(), joining) < MIN_AGE) return out('Must be at least 18 on the joining date');
  }
  const person = findPersonByMobile(mobile);
  if (person) {
    const records = db.staff.filter((st) => st.personId === person.id && st.orgId === c.org.id && st.status !== 'left');
    if (records.some((st) => st.schoolId === s.id)) return out(`Already used by ${person.name}`);
    if (records.length > 0) return out(`${person.name} is on the staff of another school. Add them with Add staff.`);
    if (person.status === 'left') return out('This number cannot be used');
  }
  seen.add(mobile);
  return out('', design);
}

function checkImport(c: Caller, s: SchoolRecord, body: ImportRequest): { dto: ImportCheckDto; good: { row: ImportRequest['rows'][number]; design: DesignationRecord }[] } {
  const seen = new Set<string>();
  const results = body.rows.map((r) => ({ row: r, result: checkRow(c, s, r, seen) }));
  const good = results.flatMap(({ row, result }) => (result.ok && result.design ? [{ row, design: result.design }] : []));
  const rows: ImportCheckRowDto[] = results.map(({ result }) => ({ row: result.row, name: result.name, mobile: result.mobile, designation: result.designation, ok: result.ok, message: result.message }));
  return { dto: { total: rows.length, ok: good.length, errors: rows.length - good.length, rows }, good };
}

route('POST', '/schools/:id/staff/import/check', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  requireStaffEdit(c, s, accessFor(c));
  const body = validate(importSchema, ctx.body) as ImportRequest;
  return checkImport(c, s, body).dto;
});

route('POST', '/schools/:id/staff/import', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  requireStaffEdit(c, s, accessFor(c));
  const body = validate(importSchema, ctx.body) as ImportRequest;
  const { dto, good } = checkImport(c, s, body);
  const { db } = c;
  let invitesSent = 0;
  for (const { row, design } of good) {
    const mobile = normalizeMobile(row.mobile);
    const wantsInvite = design.role !== 'none';
    let person = findPersonByMobile(mobile);
    if (!person) {
      person = { id: id('per'), name: row.name.trim(), mobile, email: trimmed(row.email), status: wantsInvite ? 'invited' : 'no_login', language: 'en', privacyAcceptedVersion: null, parentConsentPurposes: null };
      db.people.push(person);
    }
    const st: StaffRecord = {
      id: nextCodeFor(db, s),
      personId: person.id,
      orgId: s.orgId,
      schoolId: s.id,
      designationId: design.id,
      departmentId: design.departmentId,
      employmentType: employmentFromText(row.employmentType) ?? 'permanent',
      joiningDate: row.joiningDate.trim() || c.today,
      gender: genderFromText(row.gender) ?? undefined,
      dob: trimmed(row.dob),
      sharedNumber: false,
      identityConsent: false,
      status: 'active',
      createdAt: c.ctx.now,
    };
    db.staff.push(st);
    if (wantsInvite) {
      giveAccess(c, s, st, person);
      invitesSent += 1;
    }
  }
  if (good.length > 0) s.numbersIssued = true;
  logEvent('staff_imported', `${good.length} staff at ${s.name} from ${body.fileName}, ${dto.errors} rows skipped, by ${c.person.name}`, c.person.id);
  const result: ImportResultDto = { imported: good.length, skipped: dto.errors, invitesSent };
  return result;
});
