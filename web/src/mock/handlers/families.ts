import { onFamilyChange } from '../feeActions';
import type { FamilyListDto, FamilyRowDto, FamilyTabDto, GuardianDto, GuardianInput, MoveFamilyRequest, PickupDto, PickupInput } from '@/api/dto/students';
import { MAX_GUARDIANS, MAX_PICKUP, SEARCH_MIN } from '@/domain/students';
import { id } from '@/lib/ids';
import { guardianSchema, moveFamilySchema, pickupSchema } from '@/lib/validationStudents';
import type { GuardianRecord, MockDb, SchoolRecord, StudentRecord } from '../db';
import { guardianLimitDto } from '../resultDesk';
import { forbidden, notFound } from '../http';
import { route } from '../server';
import { logEvent, sendMessage } from '../services';
import { addressLine, check, classLabelOf, divisionLabelOf, enrolmentFor, findStudent, mobileFor, NO_STUDENT_VIEW, open, studentTag, studentYear, trimmed } from '../studentRules';
import { familyOfMobile, maskMobile, requireStudentEdit, studentName, studentReason, type StudentAcc } from '../studentService';
import { fieldError, type Caller } from './schools';
import { schoolLock } from './academicYears';

/**
 * Flow 9 (A): families, guardians and pick-up persons (the Family tab and the Families list).
 * Contract: docs/flows/9-student-records-import/0-requirements.md section 14A.
 */

/* ---------- families list ---------- */

const PAGE = 25;
const LIVE = (st: StudentRecord): boolean => st.status === 'active' || st.status === 'detained';

route('GET', '/schools/:id/families', (ctx) => {
  const { c, s, a } = open(ctx);
  if (!a.view) throw forbidden('NOT_ALLOWED', NO_STUDENT_VIEW);
  const { db } = c;
  const year = studentYear(db, s.id);
  const page = Math.max(1, Number(ctx.query.page) || 1);
  const byFamily = new Map<string, StudentRecord[]>();
  for (const st of db.students) if (st.schoolId === s.id) byFamily.set(st.familyId, [...(byFamily.get(st.familyId) ?? []), st]);
  const families = db.families.filter((f) => f.schoolId === s.id && byFamily.has(f.id));
  const guardiansOf = new Map<string, GuardianRecord[]>();
  for (const g of db.guardians) guardiansOf.set(g.familyId, [...(guardiansOf.get(g.familyId) ?? []), g]);

  const q = (ctx.query.q ?? '').trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '');
  const searching = q.length >= SEARCH_MIN;
  // office staff may look a parent up by a full number but not browse by part of one
  const mobileOk = a.identifiers ? qDigits.length >= 3 : qDigits.length === 10;
  const matches = families.filter((f) => {
    if (!searching) return true;
    const kids = byFamily.get(f.id) ?? [];
    const gs = guardiansOf.get(f.id) ?? [];
    return (
      f.name.toLowerCase().includes(q) ||
      gs.some((g) => g.name.toLowerCase().includes(q) || (mobileOk && g.mobile.includes(qDigits))) ||
      kids.some((k) => studentName(k).toLowerCase().includes(q) || k.admissionNo.toLowerCase().includes(q))
    );
  });
  matches.sort((x, y) => x.name.localeCompare(y.name) || x.id.localeCompare(y.id));

  const rows: FamilyRowDto[] = matches.slice((page - 1) * PAGE, page * PAGE).map((f) => {
    const kids = (byFamily.get(f.id) ?? []).sort((x, y) => x.firstName.localeCompare(y.firstName));
    const gs = (guardiansOf.get(f.id) ?? []).sort((x, y) => Number(y.primary) - Number(x.primary));
    const first = kids[0];
    return {
      id: f.id,
      name: f.name,
      guardians: gs.map((g) => ({ name: g.name, relation: g.relation, mobile: mobileFor(a, g.mobile), primary: g.primary })),
      children: kids.map((k) => {
        const en = enrolmentFor(db, k.id, year?.id);
        return { id: k.id, name: studentName(k), classLabel: en ? classLabelOf(db, en.classId) : '', divisionLabel: divisionLabelOf(db, en?.divisionId), status: k.status };
      }),
      address: first ? addressLine(first.currentAddress) : '',
    };
  });
  const dto: FamilyListDto = {
    schoolId: s.id,
    schoolName: s.name,
    items: rows,
    total: matches.length,
    page,
    pageSize: PAGE,
    counts: {
      families: families.length,
      multiple: families.filter((f) => (byFamily.get(f.id) ?? []).filter(LIVE).length >= 2).length,
      guardians: families.reduce((n, f) => n + (guardiansOf.get(f.id)?.length ?? 0), 0),
    },
    identifiers: a.identifiers,
  };
  return dto;
});

/* ---------- the Family tab ---------- */

/** Flow 14b-II: "Do not send notes" is set and read by the Administrative Officer and the Principal only; no other role ever gets the flag or its reason. */
const mayBlockNotes = (c: Caller): boolean => c.kind === 'school' && (c.assignment.roleKey === 'principal' || c.assignment.roleKey === 'administrative_officer');

function guardianDto(a: StudentAcc, g: GuardianRecord, showBlock: boolean, db: MockDb): GuardianDto {
  return {
    id: g.id,
    name: g.name,
    relation: g.relation,
    mobile: mobileFor(a, g.mobile),
    email: a.identifiers ? (g.email ?? null) : null,
    occupation: g.occupation ?? null,
    incomeBand: a.identifiers ? (g.incomeBand ?? null) : null,
    education: g.education ?? null,
    primary: g.primary,
    emergency: g.emergency,
    canPickUp: g.canPickUp,
    receivesMessages: g.receivesMessages,
    ...(showBlock ? { notesBlock: g.notesBlocked ? { reason: g.notesBlocked.reason, letterRef: g.notesBlocked.letterRef ?? null, by: g.notesBlocked.by, at: g.notesBlocked.at } : null, resultsLimit: guardianLimitDto(db, g) } : {}),
  };
}

function familyTab(c: Caller, s: SchoolRecord, a: StudentAcc, st: StudentRecord): FamilyTabDto {
  const { db } = c;
  const year = studentYear(db, s.id);
  const family = db.families.find((f) => f.id === st.familyId);
  const guardians = db.guardians.filter((g) => g.familyId === st.familyId).sort((x, y) => Number(y.primary) - Number(x.primary));
  const pickups = db.pickupPersons.filter((p) => p.familyId === st.familyId);
  const edit = a.edit && !schoolLock(c, s);
  const readOnlyReason = studentReason(c, s, a.edit);
  return {
    familyId: st.familyId,
    familyName: family?.name ?? '',
    guardians: guardians.map((g) => guardianDto(a, g, mayBlockNotes(c), db)),
    siblings: db.students
      .filter((x) => x.familyId === st.familyId && x.id !== st.id)
      .map((x) => {
        const en = enrolmentFor(db, x.id, year?.id);
        return { id: x.id, name: studentName(x), classLabel: en ? classLabelOf(db, en.classId) : '', divisionLabel: divisionLabelOf(db, en?.divisionId), admissionNo: x.admissionNo, status: x.status };
      }),
    address: st.currentAddress,
    pickupPersons: pickups.map<PickupDto>((p) => ({ id: p.id, name: p.name, relation: p.relation, mobile: mobileFor(a, p.mobile), idProof: p.idProof, photoName: p.photoName ?? null, validTill: p.validTill, expired: p.validTill < c.today })),
    maxGuardians: MAX_GUARDIANS,
    maxPickup: MAX_PICKUP,
    can: { edit, addGuardian: edit && guardians.length < MAX_GUARDIANS, addPickup: edit && pickups.length < MAX_PICKUP, move: edit, ...(mayBlockNotes(c) ? { blockNotes: !schoolLock(c, s) } : {}) },
    addGuardianReason: readOnlyReason ?? (guardians.length >= MAX_GUARDIANS ? `A student can have at most ${MAX_GUARDIANS} guardians.` : null),
    addPickupReason: readOnlyReason ?? (pickups.length >= MAX_PICKUP ? `Only ${MAX_PICKUP} pick-up persons can be listed.` : null),
    readOnlyReason,
  };
}

route('GET', '/schools/:id/students/:sid/family', (ctx) => {
  const { c, s, a } = open(ctx);
  if (!a.view) throw forbidden('NOT_ALLOWED', NO_STUDENT_VIEW);
  return familyTab(c, s, a, findStudent(c, s, a, ctx.params.sid));
});

/* ---------- guardians ---------- */

/** One number belongs to one family (BR-12-05); inside a family two guardians cannot share a number. */
function checkMobile(db: MockDb, s: SchoolRecord, familyId: string, mobile: string, field: string, exceptId?: string): void {
  const same = db.guardians.find((g) => g.familyId === familyId && g.mobile === mobile && g.id !== exceptId);
  if (same) throw fieldError(field, `This number is already used by ${same.name} in this family`, 'MOBILE_IN_USE');
  const owner = familyOfMobile(db, s.id, mobile);
  if (owner && owner.id !== familyId) throw fieldError(field, `This number belongs to another family (${owner.name})`, 'MOBILE_IN_USE');
}

function primaryChanged(c: Caller, s: SchoolRecord, st: StudentRecord, before: GuardianRecord | undefined, now: GuardianRecord): void {
  const text = `The primary contact for ${studentName(st)} at ${s.name} is now ${now.name}.`;
  for (const m of new Set([before?.mobile, now.mobile])) if (m) sendMessage('sms', m, text);
  logEvent('guardian_primary_changed', `${studentTag(st)}: ${before?.name ?? 'nobody'} to ${now.name}. Parent app access moves from ${before ? maskMobile(before.mobile) : 'nobody'} to ${maskMobile(now.mobile)}, by ${c.person.name}`, c.person.id);
}

function applyGuardian(g: GuardianRecord, data: GuardianInput): void {
  g.name = data.name.trim();
  g.relation = data.relation;
  g.mobile = data.mobile;
  const set = (key: 'email' | 'occupation' | 'incomeBand' | 'education', v: string | undefined) => {
    const t = trimmed(v);
    if (t) g[key] = t;
    else delete g[key];
  };
  set('email', data.email);
  set('occupation', data.occupation);
  set('incomeBand', data.incomeBand);
  set('education', data.education);
  g.emergency = data.emergency;
  g.canPickUp = data.canPickUp;
  g.receivesMessages = data.receivesMessages;
}

route('POST', '/schools/:id/students/:sid/guardians', (ctx) => {
  const { c, s, a } = open(ctx);
  requireStudentEdit(c, s, a.edit);
  const st = findStudent(c, s, a, ctx.params.sid);
  const { db } = c;
  const data = check(guardianSchema, ctx.body) as GuardianInput;
  const family = db.guardians.filter((g) => g.familyId === st.familyId);
  if (family.length >= MAX_GUARDIANS) throw fieldError('form', `A student can have at most ${MAX_GUARDIANS} guardians.`, 'GUARDIAN_LIMIT');
  checkMobile(db, s, st.familyId, data.mobile, 'mobile');
  const before = family.find((g) => g.primary);
  const g: GuardianRecord = { id: id('grd'), familyId: st.familyId, name: data.name.trim(), relation: data.relation, mobile: data.mobile, primary: family.length === 0 || data.primary, emergency: false, canPickUp: true, receivesMessages: true };
  applyGuardian(g, data);
  if (g.primary) for (const o of family) o.primary = false;
  db.guardians.push(g);
  logEvent('guardian_added', `${g.name} (${g.relation}) for ${studentTag(st)}, by ${c.person.name}`, c.person.id);
  if (g.primary && before) primaryChanged(c, s, st, before, g);
  return familyTab(c, s, a, st);
});

route('PATCH', '/schools/:id/students/:sid/guardians/:gid', (ctx) => {
  const { c, s, a } = open(ctx);
  requireStudentEdit(c, s, a.edit);
  const st = findStudent(c, s, a, ctx.params.sid);
  const { db } = c;
  const g = db.guardians.find((x) => x.id === ctx.params.gid && x.familyId === st.familyId);
  if (!g) throw notFound('This guardian was not found.');
  const data = check(guardianSchema, ctx.body) as GuardianInput;
  checkMobile(db, s, st.familyId, data.mobile, 'mobile', g.id);
  if (g.primary && !data.primary) throw fieldError('primary', 'A family needs one primary contact. Tick Primary contact on another guardian instead.', 'PRIMARY_REQUIRED');
  const before = db.guardians.find((x) => x.familyId === st.familyId && x.primary);
  const becomesPrimary = data.primary && !g.primary;
  applyGuardian(g, data);
  if (becomesPrimary) {
    for (const o of db.guardians.filter((x) => x.familyId === st.familyId)) o.primary = o.id === g.id;
  }
  logEvent('guardian_changed', `${g.name} for ${studentTag(st)}, by ${c.person.name}`, c.person.id);
  if (becomesPrimary) primaryChanged(c, s, st, before, g);
  return familyTab(c, s, a, st);
});

route('DELETE', '/schools/:id/students/:sid/guardians/:gid', (ctx) => {
  const { c, s, a } = open(ctx);
  requireStudentEdit(c, s, a.edit);
  const st = findStudent(c, s, a, ctx.params.sid);
  const { db } = c;
  const g = db.guardians.find((x) => x.id === ctx.params.gid && x.familyId === st.familyId);
  if (!g) throw notFound('This guardian was not found.');
  if (g.primary) throw fieldError('form', 'This is the primary contact. Choose another primary contact first.', 'PRIMARY_REQUIRED');
  db.guardians = db.guardians.filter((x) => x.id !== g.id);
  logEvent('guardian_removed', `${g.name} for ${studentTag(st)}, by ${c.person.name}`, c.person.id);
  return familyTab(c, s, a, st);
});

/* ---------- pick-up persons ---------- */

route('POST', '/schools/:id/students/:sid/pickup-persons', (ctx) => {
  const { c, s, a } = open(ctx);
  requireStudentEdit(c, s, a.edit);
  const st = findStudent(c, s, a, ctx.params.sid);
  const { db } = c;
  const data = check(pickupSchema, ctx.body) as PickupInput;
  if (db.pickupPersons.filter((p) => p.familyId === st.familyId).length >= MAX_PICKUP) throw fieldError('form', `Only ${MAX_PICKUP} pick-up persons can be listed.`, 'PICKUP_LIMIT');
  const p = { id: id('pku'), familyId: st.familyId, name: data.name.trim(), relation: data.relation.trim(), mobile: data.mobile, idProof: data.idProof.trim(), validTill: data.validTill };
  db.pickupPersons.push(trimmed(data.photoName) ? { ...p, photoName: trimmed(data.photoName) as string } : p);
  logEvent('pickup_person_added', `${p.name} (${p.relation}) for ${studentTag(st)}, valid till ${p.validTill}, by ${c.person.name}`, c.person.id);
  return familyTab(c, s, a, st);
});

route('DELETE', '/schools/:id/students/:sid/pickup-persons/:pid', (ctx) => {
  const { c, s, a } = open(ctx);
  requireStudentEdit(c, s, a.edit);
  const st = findStudent(c, s, a, ctx.params.sid);
  const { db } = c;
  const p = db.pickupPersons.find((x) => x.id === ctx.params.pid && x.familyId === st.familyId);
  if (!p) throw notFound('This person was not found.');
  db.pickupPersons = db.pickupPersons.filter((x) => x.id !== p.id);
  logEvent('pickup_person_removed', `${p.name} for ${studentTag(st)}, by ${c.person.name}`, c.person.id);
  return familyTab(c, s, a, st);
});

/* ---------- move to another family (US-12-05) ---------- */

route('POST', '/schools/:id/students/:sid/move-family', (ctx) => {
  const { c, s, a } = open(ctx);
  requireStudentEdit(c, s, a.edit);
  const st = findStudent(c, s, a, ctx.params.sid);
  const { db } = c;
  const data = check(moveFamilySchema, ctx.body) as MoveFamilyRequest;
  const target = familyOfMobile(db, s.id, data.mobile);
  if (!target) throw fieldError('mobile', 'No family in this school has this mobile number', 'FAMILY_NOT_FOUND');
  if (target.id === st.familyId) throw fieldError('mobile', 'This student is already in that family', 'SAME_FAMILY');
  const from = db.families.find((f) => f.id === st.familyId);
  const oldId = st.familyId;
  st.familyId = target.id;
  // a family with no student left goes, with its guardians and pick-up persons, so its numbers are free again
  if (!db.students.some((x) => x.familyId === oldId)) {
    db.guardians = db.guardians.filter((g) => g.familyId !== oldId);
    db.pickupPersons = db.pickupPersons.filter((p) => p.familyId !== oldId);
    db.families = db.families.filter((f) => f.id !== oldId);
  }
  // the sibling concession follows the family (Flow 11): recalculate both families' unpaid items
  for (const y of db.academicYears.filter((z) => z.schoolId === s.id && z.status !== 'closed')) {
    onFamilyChange(db, oldId, y.id);
    onFamilyChange(db, target.id, y.id);
  }
  logEvent('student_family_changed', `${studentTag(st)} moved from ${from?.name ?? 'a family'} to ${target.name}: ${data.reason.trim()}, by ${c.person.name}`, c.person.id);
  return familyTab(c, s, a, st);
});
