import type {
  AddStudentRequest,
  AddStudentResultDto,
  ClassOptionDto,
  ConsentDto,
  ConsentRequest,
  DocReviewRequest,
  DocUploadRequest,
  EditStudentRequest,
  EnrolmentHistoryDto,
  StatusRequest,
  StudentCan,
  StudentCheckDto,
  StudentDocItemDto,
  StudentDocumentsDto,
  StudentDto,
  StudentListDto,
  StudentListItemDto,
  StudentOptionsDto,
  StudentsSummaryDto,
  StudentSubjectsDto,
  SubjectsRequest,
} from '@/api/dto/students';
import {
  ageYears,
  CATEGORIES,
  checkStudentDoc,
  CONSENT_FIELD,
  CONSENT_METHOD_LABELS,
  CONSENT_PURPOSE_LABELS,
  CONSENT_WORDING_VERSION,
  CWSN_TYPES,
  dateInWords,
  digitsOnly,
  MAX_GUARDIANS,
  RELIGIONS,
  SEARCH_MIN,
  STUDENT_DOC_LABELS,
  STUDENT_DOC_TYPES,
  STUDENT_DOC_WHY,
  STUDENT_STATUS_LABELS,
  STUDENTS_PAGE_SIZE,
  type ConsentPurpose,
} from '@/domain/students';
import { classIndex, MEDIUMS, type ClassKey, type IntakeType } from '@/domain/school';
import { id } from '@/lib/ids';
import { addStudentSchema, consentSchema, docReviewSchema, docUploadSchema, editStudentSchema, statusSchema, subjectsSchema } from '@/lib/validationStudents';
import type { EnrolmentRecord, MockDb, SchoolRecord, StudentConsentRecord, StudentDocumentRecord, StudentRecord } from '../db';
import { badRequest, forbidden, HttpError, notFound } from '../http';
import { route } from '../server';
import { logEvent, sendMessage } from '../services';
import {
  activeConsent,
  check,
  classLabelOf,
  divisionLabelOf,
  docPlan,
  docsMissing,
  docsProgress,
  enrolmentFor,
  findStudent,
  mobileFor,
  NO_STUDENT_VIEW,
  open,
  requireView,
  primaryGuardian,
  studentTag,
  studentYear,
  trimmed,
  yearInfo,
  yearReason,
} from '../studentRules';
import {
  admissionTaken,
  canPlaceClass,
  createStudent,
  enrolmentOf,
  findDuplicate,
  familyOfMobile,
  nextAdmissionNo,
  nextRoll,
  placedIn,
  recount,
  requireStudentEdit,
  seatsLeft,
  studentName,
  studentReason,
  type StudentAcc,
} from '../studentService';
import { fieldError, type Caller } from './schools';
import { isEditableYear, schoolLock } from './academicYears';
import { feeAccess } from '../feeAccess';

/**
 * Flow 9 (A): students: list, add, profile, edit, status, consent, documents, subjects, enrolment history.
 * Contract: docs/flows/9-student-records-import/0-requirements.md section 14A. Shared helpers: ../studentService.ts, ../studentRules.ts.
 */

const NO_YEAR = 'This school has no academic year yet. Add one in Academic years first.';

/* ---------- who is asking ---------- */

/** Add and change students need the right role, an open school and a year that is not closed. */
function requireWritableYear(c: Caller, s: SchoolRecord, a: StudentAcc): NonNullable<ReturnType<typeof studentYear>> {
  requireStudentEdit(c, s, a.edit);
  const year = studentYear(c.db, s.id);
  if (!year) throw badRequest('NO_YEAR', NO_YEAR);
  if (!isEditableYear(year)) throw forbidden('YEAR_CLOSED', yearReason(year) ?? '');
  return year;
}

/* ---------- small helpers ---------- */

/** A boys' school does not admit girls, a girls' school does not admit boys; Other is always allowed. */
const intakeAllows = (intake: IntakeType, gender: StudentRecord['gender']): boolean => intake === 'coed' || (intake === 'boys' ? gender !== 'female' : gender !== 'male');

const classKeyOf = (db: MockDb, classId: string): ClassKey | undefined => db.classes.find((x) => x.id === classId)?.key;

function classOptions(c: Caller, s: SchoolRecord, a: StudentAcc, yearId: string): ClassOptionDto[] {
  const { db } = c;
  const own = new Set(a.ownDivisionIds);
  const onlyOwn = !a.view;
  return db.classes
    .filter((cls) => cls.schoolId === s.id && cls.yearId === yearId)
    .sort((x, y) => classIndex(x.key) - classIndex(y.key) || x.board.localeCompare(y.board))
    .map((cls) => ({
      id: cls.id,
      label: classLabelOf(db, cls.id),
      medium: cls.medium,
      divisions: db.divisions
        .filter((d) => d.classId === cls.id && (!onlyOwn || own.has(d.id)))
        .sort((x, y) => x.name.localeCompare(y.name))
        .map((d) => ({ id: d.id, name: d.name, label: divisionLabelOf(db, d.id) ?? d.name, capacity: d.capacity, seatsLeft: seatsLeft(db, d) })),
    }))
    .filter((cls) => !onlyOwn || cls.divisions.length > 0);
}

function consentDto(db: MockDb, k: StudentConsentRecord): ConsentDto {
  return {
    id: k.id,
    purpose: k.purpose,
    purposeLabel: CONSENT_PURPOSE_LABELS[k.purpose],
    guardianName: db.guardians.find((g) => g.id === k.guardianId)?.name ?? 'An earlier guardian',
    method: k.method,
    methodLabel: CONSENT_METHOD_LABELS[k.method],
    date: k.date,
    wordingVersion: k.wordingVersion,
    scanName: k.scanName ?? null,
    recordedBy: k.recordedBy,
    withdrawnAt: k.withdrawnAt ?? null,
    active: !k.withdrawnAt,
  };
}

/** Typical age on the first day of the year for a class (Nursery 3, Jr KG 4, Sr KG 5, Class 1 is 6 ...). */
const usualAge = (key: ClassKey): number => ({ nursery: 3, jr_kg: 4, sr_kg: 5 })[key as 'nursery' | 'jr_kg' | 'sr_kg'] ?? Number(key) + 5;

/* ---------- list ---------- */

interface Index {
  consents: Map<string, StudentConsentRecord[]>;
  docs: Map<string, StudentDocumentRecord[]>;
  enrol: Map<string, EnrolmentRecord>;
}

function indexFor(db: MockDb, schoolId: string, yearId: string | undefined): Index {
  const consents = new Map<string, StudentConsentRecord[]>();
  for (const k of db.studentConsents) consents.set(k.studentId, [...(consents.get(k.studentId) ?? []), k]);
  const docs = new Map<string, StudentDocumentRecord[]>();
  for (const d of db.studentDocuments) docs.set(d.studentId, [...(docs.get(d.studentId) ?? []), d]);
  const enrol = new Map<string, EnrolmentRecord>();
  for (const e of db.enrolments) if (e.schoolId === schoolId && e.yearId === yearId) enrol.set(e.studentId, e);
  return { consents, docs, enrol };
}

route('GET', '/schools/:id/students', (ctx) => {
  const { c, s, a } = open(ctx);
  requireView(a);
  const { db } = c;
  const base = studentYear(db, s.id);
  // Flow 10: an Upcoming year that already has admitted students can be chosen; the Current year stays the default
  const joinYears = db.academicYears.filter((y) => y.schoolId === s.id && y.status === 'upcoming' && db.enrolments.some((e) => e.yearId === y.id && e.schoolId === s.id));
  const picked = ctx.query.yearId ? joinYears.find((y) => y.id === ctx.query.yearId) : undefined;
  const year = picked ?? base;
  const years = [...(base ? [yearInfo(base)] : []), ...joinYears.map(yearInfo)];
  const lock = schoolLock(c, s);
  const can = a.edit && !lock && !!year && !picked && isEditableYear(year);
  const reason = studentReason(c, s, a.edit) ?? (picked ? `Students joining ${picked.name} are admitted from Admissions. Choose the Current year to add or import students.` : null) ?? yearReason(year) ?? (year ? null : NO_YEAR);
  const emptyCounts = { active: 0, girls: 0, boys: 0, missingDocs: 0, apaarPending: 0, withoutDivision: 0 };
  const page = Math.max(1, Number(ctx.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(ctx.query.pageSize) || STUDENTS_PAGE_SIZE));
  if (!year) {
    const none: StudentListDto = { schoolId: s.id, schoolName: s.name, year: null, years, items: [], total: 0, page, pageSize, counts: emptyCounts, classes: [], identifiers: a.identifiers, can: { add: false, import: false, viewFamilies: a.view }, readOnlyReason: reason };
    return none;
  }
  const idx = indexFor(db, s.id, year.id);
  const classById = new Map(db.classes.filter((x) => x.schoolId === s.id).map((x) => [x.id, x]));
  const own = new Set(a.ownDivisionIds);
  const mine = db.students.filter((st) => st.schoolId === s.id && idx.enrol.has(st.id) && (a.view || own.has(idx.enrol.get(st.id)?.divisionId ?? '')));

  const planOf = (st: StudentRecord) => docPlan(db, st, idx.consents.get(st.id) ?? [], idx.docs.get(st.id) ?? []);
  const counted = mine.filter((st) => st.status === 'active' || st.status === 'detained');
  const counts = {
    active: mine.filter((st) => st.status === 'active').length,
    girls: mine.filter((st) => st.status === 'active' && st.gender === 'female').length,
    boys: mine.filter((st) => st.status === 'active' && st.gender === 'male').length,
    missingDocs: counted.filter((st) => docsMissing(planOf(st)).length > 0).length,
    apaarPending: mine.filter((st) => st.status === 'active' && st.apaarStatus !== 'generated').length,
    withoutDivision: counted.filter((st) => !idx.enrol.get(st.id)?.divisionId).length,
  };

  const q = (ctx.query.q ?? '').trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '');
  const searching = q.length >= SEARCH_MIN;
  const status = ctx.query.status || 'active';
  const guardiansByFamily = new Map<string, string[]>();
  if (searching && qDigits.length >= 3) for (const g of db.guardians) guardiansByFamily.set(g.familyId, [...(guardiansByFamily.get(g.familyId) ?? []), g.mobile]);
  const mobileSearchOk = a.identifiers ? qDigits.length >= 3 : qDigits.length === 10;

  const rows = mine.filter((st) => {
    const e = idx.enrol.get(st.id);
    if (!e) return false;
    if (status !== 'all' && st.status !== status) return false;
    if (ctx.query.classId && e.classId !== ctx.query.classId) return false;
    if (ctx.query.divisionId && e.divisionId !== ctx.query.divisionId) return false;
    if (ctx.query.gender && st.gender !== ctx.query.gender) return false;
    if (a.identifiers && ctx.query.category && st.category !== ctx.query.category) return false;
    if (ctx.query.rte === 'yes' && !st.rte) return false;
    if (ctx.query.rte === 'no' && st.rte) return false;
    if (ctx.query.cwsn === 'yes' && !st.cwsn) return false;
    if (ctx.query.cwsn === 'no' && st.cwsn) return false;
    if (ctx.query.focus === 'missing_docs' && docsMissing(planOf(st)).length === 0) return false;
    if (ctx.query.focus === 'apaar' && st.apaarStatus === 'generated') return false;
    if (ctx.query.focus === 'no_division' && e.divisionId) return false;
    if (searching) {
      const hit = studentName(st).toLowerCase().includes(q) || st.admissionNo.toLowerCase().includes(q) || (mobileSearchOk && (guardiansByFamily.get(st.familyId) ?? []).some((m) => m.includes(qDigits)));
      if (!hit) return false;
    }
    return true;
  });

  const keyOf = (e: EnrolmentRecord): number => classIndex(classById.get(e.classId)?.key ?? 'nursery');
  const divName = (e: EnrolmentRecord): string => db.divisions.find((d) => d.id === e.divisionId)?.name ?? '~';
  rows.sort((x, y) => {
    const ex = idx.enrol.get(x.id) as EnrolmentRecord;
    const ey = idx.enrol.get(y.id) as EnrolmentRecord;
    return keyOf(ex) - keyOf(ey) || divName(ex).localeCompare(divName(ey)) || (ex.roll ?? 9999) - (ey.roll ?? 9999) || x.firstName.localeCompare(y.firstName) || x.admissionNo.localeCompare(y.admissionNo);
  });

  const items: StudentListItemDto[] = rows.slice((page - 1) * pageSize, page * pageSize).map((st) => {
    const e = idx.enrol.get(st.id) as EnrolmentRecord;
    const g = primaryGuardian(db, st.familyId);
    const prog = docsProgress(planOf(st));
    return {
      id: st.id,
      admissionNo: st.admissionNo,
      name: studentName(st),
      gender: st.gender,
      photoName: st.photoName ?? null,
      classId: e.classId,
      classLabel: classLabelOf(db, e.classId),
      divisionId: e.divisionId ?? null,
      divisionLabel: divisionLabelOf(db, e.divisionId),
      roll: e.roll ?? null,
      status: st.status,
      guardianName: g?.name ?? '',
      guardianMobile: g ? mobileFor(a, g.mobile) : '',
      docsPresent: prog.present,
      docsTotal: prog.total,
      rte: st.rte,
      cwsn: !!st.cwsn,
      medicalAlert: st.medicalAlert ?? null,
      apaarStatus: st.apaarStatus,
      joinsYear: picked ? picked.name : null,
    };
  });
  const dto: StudentListDto = {
    schoolId: s.id,
    schoolName: s.name,
    year: yearInfo(year),
    years,
    items,
    total: rows.length,
    page,
    pageSize,
    counts,
    classes: classOptions(c, s, a, year.id),
    identifiers: a.identifiers,
    can: { add: can, import: can, viewFamilies: a.view },
    readOnlyReason: reason,
  };
  return dto;
});

/* ---------- school card ---------- */

route('GET', '/schools/:id/student-summary', (ctx) => {
  const { c, s, a } = open(ctx);
  const { db } = c;
  const year = studentYear(db, s.id);
  const dto: StudentsSummaryDto = { students: 0, families: 0, withoutDivision: 0, missingDocs: 0, pendingCorrections: 0, canView: a.view };
  if (!a.view || !year) return dto;
  const idx = indexFor(db, s.id, year.id);
  const live = db.students.filter((st) => st.schoolId === s.id && (st.status === 'active' || st.status === 'detained') && idx.enrol.has(st.id));
  dto.students = live.length;
  dto.families = new Set(live.map((st) => st.familyId)).size;
  dto.withoutDivision = live.filter((st) => !idx.enrol.get(st.id)?.divisionId).length;
  dto.missingDocs = live.filter((st) => docsMissing(docPlan(db, st, idx.consents.get(st.id) ?? [], idx.docs.get(st.id) ?? [])).length > 0).length;
  dto.pendingCorrections = db.studentCorrections.filter((k) => k.schoolId === s.id && k.status === 'pending').length;
  return dto;
});

/* ---------- add student: options, check, save ---------- */

route('GET', '/schools/:id/students/options', (ctx) => {
  const { c, s, a } = open(ctx);
  if (!a.view) throw forbidden('NOT_ALLOWED', NO_STUDENT_VIEW);
  const year = studentYear(c.db, s.id);
  const reason = studentReason(c, s, a.edit) ?? yearReason(year) ?? (year ? null : NO_YEAR);
  const dto: StudentOptionsDto = {
    year: year ? yearInfo(year) : null,
    classes: year ? classOptions(c, s, a, year.id) : [],
    nextAdmissionNo: nextAdmissionNo(c.db, s, Number((year?.start ?? c.today).slice(0, 4))),
    wordingVersion: CONSENT_WORDING_VERSION,
    intake: s.intake,
    readOnlyReason: reason,
  };
  return dto;
});

route('GET', '/schools/:id/students/check', (ctx) => {
  const { c, s, a } = open(ctx);
  if (!a.edit) throw forbidden('NOT_ALLOWED', NO_STUDENT_VIEW);
  const { db } = c;
  const year = studentYear(db, s.id);
  const dto: StudentCheckDto = { sibling: null, duplicate: null, ageWarning: null };
  const mobile = (ctx.query.mobile ?? '').replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(mobile)) {
    const fam = familyOfMobile(db, s.id, mobile);
    if (fam) {
      const g = db.guardians.find((x) => x.familyId === fam.id && x.mobile === mobile);
      dto.sibling = {
        familyId: fam.id,
        familyName: fam.name,
        guardianName: g?.name ?? '',
        children: db.students
          .filter((st) => st.familyId === fam.id)
          .map((st) => ({ id: st.id, name: studentName(st), classLabel: classLabelOf(db, enrolmentFor(db, st.id, year?.id)?.classId ?? '') })),
      };
    }
  }
  const { firstName, lastName, dob } = ctx.query;
  if (firstName && lastName && dob) {
    const dup = findDuplicate(db, s.id, firstName, lastName, dob);
    if (dup) dto.duplicate = { id: dup.id, name: studentName(dup), admissionNo: dup.admissionNo };
  }
  const key = ctx.query.classId ? classKeyOf(db, ctx.query.classId) : undefined;
  if (dob && /^\d{4}-\d{2}-\d{2}$/.test(dob) && key && year) {
    const age = ageYears(dob, year.start);
    const usual = usualAge(key);
    if (Math.abs(age - usual) >= 2) dto.ageWarning = `The age on ${year.start.slice(0, 4)}-04-01 would be ${age}. Most children in ${classLabelOf(db, ctx.query.classId ?? '')} are about ${usual}.`;
  }
  return dto;
});

const SENSITIVE_FIELDS: { field: 'category' | 'religion' | 'aadhaar' | 'apaarId'; purpose: ConsentPurpose }[] = [
  { field: 'category', purpose: 'category' },
  { field: 'religion', purpose: 'religion' },
  { field: 'aadhaar', purpose: 'aadhaar' },
  { field: 'apaarId', purpose: 'apaar' },
];
const CONSENT_NEEDED = 'Consent needed before saving this field';

function listCheck(value: string | undefined, list: readonly string[], field: string): string | undefined {
  const v = trimmed(value);
  if (v && !list.includes(v)) throw fieldError(field, 'Choose from the list');
  return v;
}

route('POST', '/schools/:id/students', (ctx) => {
  const { c, s, a } = open(ctx);
  const year = requireWritableYear(c, s, a);
  const { db } = c;
  const data = check(addStudentSchema, ctx.body) as AddStudentRequest;

  const cls = db.classes.find((x) => x.id === data.classId && x.schoolId === s.id && x.yearId === year.id);
  if (!cls) throw fieldError('classId', 'Choose a class of this school');
  if (!(MEDIUMS as readonly string[]).includes(data.medium)) throw fieldError('medium', 'Choose from the list');
  if (!intakeAllows(s.intake, data.gender)) throw fieldError('gender', s.intake === 'boys' ? `${s.name} admits boys only.` : `${s.name} admits girls only.`, 'GENDER_NOT_ALLOWED');
  if (data.joinedOn < data.dob) throw fieldError('joinedOn', 'Cannot be before the date of birth');

  let division = data.divisionId ? db.divisions.find((d) => d.id === data.divisionId) : undefined;
  if (data.divisionId) {
    if (!division || division.classId !== cls.id) throw fieldError('divisionId', 'Choose a division of this class');
    if (seatsLeft(db, division) <= 0) throw fieldError('divisionId', `${divisionLabelOf(db, division.id) ?? division.name} is full (${division.capacity})`, 'DIVISION_FULL');
  } else {
    division = undefined;
  }

  const typedNo = trimmed(data.admissionNo);
  if (typedNo && admissionTaken(db, s.id, typedNo)) throw fieldError('admissionNo', 'This admission number is already used', 'ADMISSION_TAKEN');
  const admissionNo = typedNo ?? nextAdmissionNo(db, s, Number(year.start.slice(0, 4)));

  // one mobile, one family (BR-12-05): the first guardian may join a family as a sibling; the others may not take another family's number
  const first = data.guardians[0];
  if (!first) throw fieldError('guardians', 'Add at least one guardian');
  const joined = familyOfMobile(db, s.id, first.mobile);
  data.guardians.forEach((g, i) => {
    if (i === 0) return;
    const owner = familyOfMobile(db, s.id, g.mobile);
    if (owner && owner.id !== joined?.id) throw fieldError(`guardians.${i}.mobile`, `This number belongs to another family (${owner.name})`, 'MOBILE_IN_USE');
  });
  if (joined) {
    const have = db.guardians.filter((g) => g.familyId === joined.id);
    const adds = data.guardians.filter((g) => !have.some((h) => h.mobile === g.mobile));
    if (have.length + adds.length > MAX_GUARDIANS) throw fieldError('guardians', `A student can have at most ${MAX_GUARDIANS} guardians.`, 'GUARDIAN_LIMIT');
  }

  // sensitive fields need a consent first (US-12-03)
  const filled = SENSITIVE_FIELDS.filter((f) => trimmed(data[f.field]));
  if (filled.length > 0 && !data.consent) {
    throw badRequest('CONSENT_NEEDED', CONSENT_NEEDED, Object.fromEntries(filled.map((f) => [f.field, CONSENT_NEEDED])));
  }
  const category = listCheck(data.category, CATEGORIES, 'category');
  const religion = listCheck(data.religion, RELIGIONS, 'religion');
  const cwsn = listCheck(data.cwsn, CWSN_TYPES, 'cwsn');

  const dup = findDuplicate(db, s.id, data.firstName, data.lastName, data.dob);
  if (dup && !data.confirmDuplicate) {
    throw new HttpError(409, 'POSSIBLE_DUPLICATE', `Possible duplicate: ${studentName(dup)}, ${dup.admissionNo}. Save again to add anyway.`, { details: { studentId: dup.id, name: studentName(dup), admissionNo: dup.admissionNo } });
  }

  const aadhaar = digitsOnly(data.aadhaar ?? '');
  const apaar = digitsOnly(data.apaarId ?? '');
  const record: Omit<StudentRecord, 'id' | 'orgId' | 'schoolId' | 'familyId' | 'createdBy' | 'createdAt' | 'status'> = {
    admissionNo,
    firstName: data.firstName.trim(),
    lastName: data.lastName.trim(),
    gender: data.gender,
    dob: data.dob,
    nationality: trimmed(data.nationality) ?? 'Indian',
    medium: data.medium as StudentRecord['medium'],
    bpl: data.bpl,
    rte: data.rte,
    apaarStatus: apaar ? 'generated' : 'not_started',
    joinedOn: data.joinedOn,
    currentAddress: { ...data.currentAddress },
    permanentAddress: data.permanentAddress ? { ...data.permanentAddress } : null,
  };
  const middle = trimmed(data.middleName);
  if (middle) record.middleName = middle;
  if (trimmed(data.photoName)) record.photoName = trimmed(data.photoName) as string;
  if (trimmed(data.bloodGroup)) record.bloodGroup = trimmed(data.bloodGroup) as string;
  if (category) record.category = category;
  if (religion) record.religion = religion;
  if (trimmed(data.motherTongue)) record.motherTongue = trimmed(data.motherTongue) as string;
  if (cwsn) record.cwsn = cwsn;
  if (aadhaar) record.aadhaarLast4 = aadhaar.slice(-4);
  if (trimmed(data.pen)) record.pen = trimmed(data.pen) as string;
  if (apaar) record.apaarId = apaar;
  if (trimmed(data.previousSchool)) record.previousSchool = trimmed(data.previousSchool) as string;
  if (trimmed(data.medicalAlert)) record.medicalAlert = trimmed(data.medicalAlert) as string;

  const made = createStudent(db, s, year, {
    student: record,
    guardian: { name: first.name.trim(), relation: first.relation, mobile: first.mobile, ...(trimmed(first.email) ? { email: trimmed(first.email) as string } : {}), ...(trimmed(first.occupation) ? { occupation: trimmed(first.occupation) as string } : {}) },
    classId: cls.id,
    ...(division ? { divisionId: division.id } : {}),
    by: c.person.name,
    now: c.ctx.now,
  });
  const { student, family } = made;

  // the other guardians, and the details of the first one, for a family that is new
  data.guardians.forEach((g, i) => {
    const have = db.guardians.find((x) => x.familyId === family.id && x.mobile === g.mobile);
    if (have && !(i === 0 && made.newFamily)) return;
    if (have) {
      Object.assign(have, { relation: g.relation, emergency: g.emergency, canPickUp: g.canPickUp, receivesMessages: g.receivesMessages });
      if (trimmed(g.incomeBand)) have.incomeBand = trimmed(g.incomeBand) as string;
      if (trimmed(g.education)) have.education = trimmed(g.education) as string;
      return;
    }
    db.guardians.push({
      id: id('grd'),
      familyId: family.id,
      name: g.name.trim(),
      relation: g.relation,
      mobile: g.mobile,
      ...(trimmed(g.email) ? { email: trimmed(g.email) as string } : {}),
      ...(trimmed(g.occupation) ? { occupation: trimmed(g.occupation) as string } : {}),
      ...(trimmed(g.incomeBand) ? { incomeBand: trimmed(g.incomeBand) as string } : {}),
      ...(trimmed(g.education) ? { education: trimmed(g.education) as string } : {}),
      primary: false,
      emergency: g.emergency,
      canPickUp: g.canPickUp,
      receivesMessages: g.receivesMessages,
    });
  });
  if (made.newFamily) {
    // exactly one primary: the one the form chose
    const chosen = data.guardians.find((g) => g.primary) ?? first;
    for (const g of db.guardians.filter((x) => x.familyId === family.id)) g.primary = g.mobile === chosen.mobile;
  }

  const en = enrolmentOf(db, student.id, year.id);
  if (en && division) en.roll = nextRoll(db, division.id);

  // consent for what was filled in
  if (filled.length > 0 && data.consent) {
    const by = primaryGuardian(db, family.id);
    for (const f of filled) {
      db.studentConsents.push({
        id: id('csn'),
        studentId: student.id,
        guardianId: by?.id ?? '',
        purpose: f.purpose,
        method: data.consent.method,
        date: data.consent.date,
        wordingVersion: CONSENT_WORDING_VERSION,
        ...(trimmed(data.consent.scanName) ? { scanName: trimmed(data.consent.scanName) as string } : {}),
        recordedBy: c.person.name,
        recordedAt: c.ctx.now,
      });
    }
  }

  s.numbersIssued = true;
  recount(db, s.id);
  logEvent('student_added', `${studentTag(student)} at ${s.name}${made.newFamily ? '' : ', linked to the existing family'}, by ${c.person.name}`, c.person.id);
  if (dup) logEvent('student_duplicate_added', `${studentTag(student)} added although ${dup.admissionNo} has the same name and date of birth, by ${c.person.name}`, c.person.id);
  const result: AddStudentResultDto = { id: student.id, admissionNo: student.admissionNo, name: studentName(student), linkedToFamily: !made.newFamily, familyName: family.name };
  return result;
});

/* ---------- one student ---------- */

function canOf(c: Caller, s: SchoolRecord, a: StudentAcc, st: StudentRecord, classKey: ClassKey | undefined): StudentCan {
  const lock = schoolLock(c, s);
  const year = studentYear(c.db, s.id);
  const yearOpen = !!year && isEditableYear(year);
  const edit = a.edit && !lock;
  const place = !lock && yearOpen && !!classKey && canPlaceClass(a, classKey);
  return {
    edit,
    changeStatus: edit && yearOpen && st.status !== 'tc_issued' && st.status !== 'alumni',
    consent: edit,
    correction: edit,
    uploadDocs: a.uploadDocs && !lock,
    verifyDocs: edit,
    viewFamily: a.view,
    editFamily: edit,
    viewDocuments: a.view,
    viewCorrections: a.view,
    viewFees: feeAccess(c).plan,
    editSubjects: !lock && yearOpen && (a.edit || place),
    move: place,
  };
}

export function studentDto(c: Caller, s: SchoolRecord, a: StudentAcc, st: StudentRecord): StudentDto {
  const { db } = c;
  const year = studentYear(db, s.id);
  const en = enrolmentFor(db, st.id, year?.id);
  const cls = en ? db.classes.find((x) => x.id === en.classId) : undefined;
  const family = db.families.find((f) => f.id === st.familyId);
  const g = primaryGuardian(db, st.familyId);
  const consents = db.studentConsents.filter((k) => k.studentId === st.id);
  const can = canOf(c, s, a, st, cls?.key);
  const hide = !a.identifiers;
  const enYear = en ? db.academicYears.find((y) => y.id === en.yearId) : undefined;
  return {
    id: st.id,
    admissionNo: st.admissionNo,
    firstName: st.firstName,
    middleName: st.middleName ?? null,
    lastName: st.lastName,
    name: studentName(st),
    gender: st.gender,
    dob: st.dob,
    dobWords: dateInWords(st.dob),
    age: ageYears(st.dob, c.today),
    photoName: st.photoName ?? null,
    bloodGroup: st.bloodGroup ?? null,
    category: hide ? null : (st.category ?? null),
    religion: hide ? null : (st.religion ?? null),
    motherTongue: st.motherTongue ?? null,
    nationality: st.nationality,
    medium: st.medium,
    cwsn: st.cwsn ?? null,
    bpl: st.bpl,
    rte: st.rte,
    aadhaarMasked: hide || !st.aadhaarLast4 ? '' : `XXXX XXXX ${st.aadhaarLast4}`,
    pen: hide ? null : (st.pen ?? null),
    apaarId: hide ? null : (st.apaarId ?? null),
    apaarStatus: st.apaarStatus,
    previousSchool: st.previousSchool ?? null,
    joinedOn: st.joinedOn,
    status: st.status,
    statusDate: st.statusDate ?? null,
    statusReason: st.statusReason ?? null,
    medicalAlert: st.medicalAlert ?? null,
    currentAddress: st.currentAddress,
    permanentAddress: st.permanentAddress,
    schoolId: s.id,
    schoolName: s.name,
    year: year ? yearInfo(year) : null,
    enrolment: en
      ? {
          yearId: en.yearId,
          yearName: enYear?.name ?? '',
          classId: en.classId,
          classLabel: classLabelOf(db, en.classId),
          divisionId: en.divisionId ?? null,
          divisionLabel: divisionLabelOf(db, en.divisionId),
          roll: en.roll ?? null,
          status: en.status,
        }
      : null,
    familyId: st.familyId,
    familyName: family?.name ?? '',
    siblings: db.students.filter((x) => x.familyId === st.familyId && x.id !== st.id).length,
    guardians: db.guardians.filter((x) => x.familyId === st.familyId).map((x) => ({ id: x.id, name: x.name, relation: x.relation, primary: x.primary })),
    primaryGuardian: g ? { name: g.name, relation: g.relation, mobile: mobileFor(a, g.mobile) } : null,
    consents: hide ? [] : consents.map((k) => consentDto(db, k)),
    pendingCorrections: db.studentCorrections.filter((k) => k.studentId === st.id && k.status === 'pending').map((k) => k.field),
    docs: docsProgress(docPlan(db, st)),
    identifiersHidden: hide,
    can,
    readOnlyReason: studentReason(c, s, a.edit),
    yearReason: yearReason(year),
  };
}

route('GET', '/schools/:id/students/:sid', (ctx) => {
  const { c, s, a } = open(ctx);
  requireView(a);
  return studentDto(c, s, a, findStudent(c, s, a, ctx.params.sid));
});

route('PATCH', '/schools/:id/students/:sid', (ctx) => {
  const { c, s, a } = open(ctx);
  requireStudentEdit(c, s, a.edit);
  const st = findStudent(c, s, a, ctx.params.sid);
  const { db } = c;
  const data = check(editStudentSchema, ctx.body) as EditStudentRequest;
  if (st.status === 'tc_issued' || st.status === 'alumni') throw badRequest('STUDENT_CLOSED', 'This record is read-only.');

  const category = listCheck(data.category, CATEGORIES, 'category');
  const religion = listCheck(data.religion, RELIGIONS, 'religion');
  const cwsn = listCheck(data.cwsn, CWSN_TYPES, 'cwsn');
  const aadhaar = digitsOnly(data.aadhaar ?? '');
  const apaar = digitsOnly(data.apaarId ?? '');

  // consent first (US-12-03): a new or changed value of a sensitive field needs an active consent
  const needs: Record<string, string> = {};
  if (category && category !== st.category && !activeConsent(db, st.id, 'category')) needs.category = CONSENT_NEEDED;
  if (religion && religion !== st.religion && !activeConsent(db, st.id, 'religion')) needs.religion = CONSENT_NEEDED;
  if (aadhaar && aadhaar.slice(-4) !== st.aadhaarLast4 && !activeConsent(db, st.id, 'aadhaar')) needs.aadhaar = CONSENT_NEEDED;
  if (apaar && apaar !== st.apaarId && !activeConsent(db, st.id, 'apaar')) needs.apaarId = CONSENT_NEEDED;
  if (Object.keys(needs).length > 0) throw badRequest('CONSENT_NEEDED', CONSENT_NEEDED, needs);

  const changed: string[] = [];
  const rec = st as unknown as Record<string, unknown>;
  const set = (key: keyof StudentRecord, value: unknown, label: string) => {
    if (value === undefined) {
      if (rec[key] !== undefined) {
        delete rec[key];
        changed.push(label);
      }
    } else if (rec[key] !== value) {
      rec[key] = value;
      changed.push(label);
    }
  };
  set('photoName', trimmed(data.photoName) ?? st.photoName, 'photo');
  set('bloodGroup', trimmed(data.bloodGroup), 'blood group');
  // clearing a sensitive value is allowed without a consent; setting one needs it (checked above)
  set('category', category, 'category');
  set('religion', religion, 'religion');
  set('motherTongue', trimmed(data.motherTongue), 'mother tongue');
  if (trimmed(data.nationality)) set('nationality', trimmed(data.nationality) as string, 'nationality');
  if (trimmed(data.medium)) {
    if (!(MEDIUMS as readonly string[]).includes(data.medium as string)) throw fieldError('medium', 'Choose from the list');
    set('medium', data.medium as StudentRecord['medium'], 'medium');
  }
  set('cwsn', cwsn, 'CWSN');
  set('bpl', data.bpl, 'BPL');
  set('rte', data.rte, 'RTE');
  if (aadhaar) set('aadhaarLast4', aadhaar.slice(-4), 'Aadhaar');
  set('pen', trimmed(data.pen), 'PEN');
  if (apaar) {
    set('apaarId', apaar, 'APAAR ID');
    st.apaarStatus = 'generated';
  } else if (!st.apaarId && data.apaarStatus) {
    if (data.apaarStatus === 'generated') throw fieldError('apaarStatus', 'Add the APAAR ID first');
    if (st.apaarStatus !== data.apaarStatus) {
      st.apaarStatus = data.apaarStatus;
      changed.push('APAAR status');
    }
  }
  set('previousSchool', trimmed(data.previousSchool), 'previous school');
  if (trimmed(data.joinedOn)) {
    if ((data.joinedOn as string) < st.dob) throw fieldError('joinedOn', 'Cannot be before the date of birth');
    set('joinedOn', data.joinedOn as string, 'date of joining');
  }
  set('medicalAlert', trimmed(data.medicalAlert), 'medical alert');
  if (JSON.stringify(st.currentAddress) !== JSON.stringify(data.currentAddress)) {
    st.currentAddress = { ...data.currentAddress };
    changed.push('address');
  }
  if (JSON.stringify(st.permanentAddress) !== JSON.stringify(data.permanentAddress)) {
    st.permanentAddress = data.permanentAddress ? { ...data.permanentAddress } : null;
    changed.push('permanent address');
  }
  if (changed.length > 0) logEvent('student_changed', `${studentTag(st)} at ${s.name}: ${changed.join(', ')}, by ${c.person.name}`, c.person.id);
  return studentDto(c, s, a, st);
});

/* ---------- change status ---------- */

route('POST', '/schools/:id/students/:sid/status', (ctx) => {
  const { c, s, a } = open(ctx);
  const year = requireWritableYear(c, s, a);
  const st = findStudent(c, s, a, ctx.params.sid);
  const { db } = c;
  const data = check(statusSchema, ctx.body) as StatusRequest;
  if (st.status === 'tc_issued' || st.status === 'alumni') throw badRequest('STATUS_FIXED', `${STUDENT_STATUS_LABELS[st.status]} is set by another flow and cannot be changed here.`);
  if (st.status === data.status) throw fieldError('status', `The student is already ${STUDENT_STATUS_LABELS[st.status]}`, 'SAME_STATUS');
  const en = enrolmentOf(db, st.id, year.id);
  if (!en) throw notFound('This student has no enrolment in this year.');
  if (data.date < year.start || data.date > year.end) throw fieldError('date', `Choose a date inside ${year.name}`, 'DATE_OUTSIDE_YEAR');
  const reason = data.reason.trim();
  const division = en.divisionId ? db.divisions.find((d) => d.id === en.divisionId) : undefined;
  const wasCounted = st.status === 'active' || st.status === 'detained';
  const willCount = data.status === 'active' || data.status === 'detained';

  if (!wasCounted && willCount && division) {
    // back from Left: needs a seat (BR-13-05)
    if (seatsLeft(db, division) <= 0) throw fieldError('status', `${divisionLabelOf(db, division.id) ?? division.name} is full (${division.capacity}). Make room or move another student first.`, 'DIVISION_FULL');
    const taken = placedIn(db, division.id).some((e) => e.roll !== undefined && e.roll === en.roll && e.id !== en.id);
    if (!en.roll || taken || db.divisionRolls.find((r) => r.divisionId === division.id)?.locked) en.roll = nextRoll(db, division.id);
    en.divisions.push({ divisionId: division.id, from: data.date });
    delete en.to;
  }
  if (wasCounted && !willCount) {
    const spell = [...en.divisions].reverse().find((x) => !x.to);
    if (spell) spell.to = data.date;
    en.to = data.date;
  }
  st.status = data.status;
  st.statusDate = data.date;
  st.statusReason = reason;
  en.status = data.status;
  en.reason = reason;
  if (data.status === 'active') delete en.to;
  recount(db, s.id);

  const where = en.divisionId ? (divisionLabelOf(db, en.divisionId) ?? '') : classLabelOf(db, en.classId);
  logEvent('student_status_changed', `${studentTag(st)} of ${where} is marked ${STUDENT_STATUS_LABELS[data.status]} from ${data.date}, ${reason}, by ${c.person.name}`, c.person.id);
  if (data.status !== 'active' && division) {
    const teacher = db.classTeachers.find((r) => r.divisionId === division.id && r.yearId === year.id && !r.to && r.role === 'class');
    const tName = teacher ? db.people.find((p) => p.id === db.staff.find((x) => x.id === teacher.staffId)?.personId)?.name : undefined;
    logEvent('student_status_notice', `To the class teacher${tName ? ` ${tName}` : ''}: ${studentName(st)} of ${where} is marked ${STUDENT_STATUS_LABELS[data.status]} from ${data.date}.`, c.person.id);
  }
  return studentDto(c, s, a, st);
});

/* ---------- enrolment history ---------- */

route('GET', '/schools/:id/students/:sid/enrolments', (ctx) => {
  const { c, s, a } = open(ctx);
  requireView(a);
  const st = findStudent(c, s, a, ctx.params.sid);
  const { db } = c;
  const items: EnrolmentHistoryDto['items'] = db.enrolments
    .filter((e) => e.studentId === st.id)
    .sort((x, y) => y.from.localeCompare(x.from))
    .map((e) => {
      const y = db.academicYears.find((v) => v.id === e.yearId);
      return {
        yearId: e.yearId,
        yearName: y?.name ?? '',
        yearStatus: y?.status ?? 'closed',
        readOnly: y ? !isEditableYear(y) : true,
        classLabel: classLabelOf(db, e.classId),
        divisionLabel: divisionLabelOf(db, e.divisionId),
        roll: e.roll ?? null,
        status: e.status,
        from: e.from,
        to: e.to ?? null,
        reason: e.reason ?? null,
        spells: [...e.divisions].reverse().map((sp) => ({ divisionLabel: divisionLabelOf(db, sp.divisionId), from: sp.from, to: sp.to ?? null })),
      };
    });
  const cls = items.length > 0 ? db.classes.find((x) => x.id === enrolmentFor(db, st.id, studentYear(db, s.id)?.id)?.classId) : undefined;
  const dto: EnrolmentHistoryDto = { items, canMove: !!cls && canPlaceClass(a, cls.key) && !schoolLock(c, s) };
  return dto;
});

/* ---------- consent ---------- */

route('POST', '/schools/:id/students/:sid/consents', (ctx) => {
  const { c, s, a } = open(ctx);
  requireStudentEdit(c, s, a.edit);
  const st = findStudent(c, s, a, ctx.params.sid);
  const { db } = c;
  const data = check(consentSchema, ctx.body) as ConsentRequest;
  if (data.method === 'app') throw fieldError('method', 'The Parent app is not live yet. Use a signed form.', 'APP_NOT_LIVE');
  const guardian = db.guardians.find((g) => g.id === data.guardianId && g.familyId === st.familyId);
  if (!guardian) throw fieldError('guardianId', 'Choose a guardian of this family');
  const fresh = [...new Set(data.purposes)].filter((p) => !activeConsent(db, st.id, p));
  if (fresh.length === 0) throw fieldError('purposes', 'Consent for these is already recorded', 'ALREADY_RECORDED');
  for (const purpose of fresh) {
    db.studentConsents.push({
      id: id('csn'),
      studentId: st.id,
      guardianId: guardian.id,
      purpose,
      method: data.method,
      date: data.date,
      wordingVersion: CONSENT_WORDING_VERSION,
      ...(trimmed(data.scanName) ? { scanName: trimmed(data.scanName) as string } : {}),
      recordedBy: c.person.name,
      recordedAt: c.ctx.now,
    });
  }
  logEvent('student_consent_recorded', `${fresh.map((p) => CONSENT_PURPOSE_LABELS[p]).join(', ')} for ${studentTag(st)}, given by ${guardian.name}, by ${c.person.name}`, c.person.id);
  return studentDto(c, s, a, st);
});

route('POST', '/schools/:id/students/:sid/consents/:cid/withdraw', (ctx) => {
  const { c, s, a } = open(ctx);
  requireStudentEdit(c, s, a.edit);
  const st = findStudent(c, s, a, ctx.params.sid);
  const { db } = c;
  const k = db.studentConsents.find((x) => x.id === ctx.params.cid && x.studentId === st.id);
  if (!k) throw notFound('This consent was not found.');
  if (k.withdrawnAt) throw badRequest('ALREADY_WITHDRAWN', 'This consent was already withdrawn.');
  k.withdrawnAt = c.ctx.now;
  k.withdrawnBy = c.person.name;
  // the stored value goes with it
  const field = CONSENT_FIELD[k.purpose];
  if (field in st) delete st[field];
  if (k.purpose === 'apaar') st.apaarStatus = 'consent_pending';
  if (k.purpose === 'aadhaar') db.studentDocuments = db.studentDocuments.filter((d) => !(d.studentId === st.id && d.type === 'aadhaar_card'));
  logEvent('student_consent_withdrawn', `${CONSENT_PURPOSE_LABELS[k.purpose]} of ${studentTag(st)}, the stored value was removed, by ${c.person.name}`, c.person.id);
  return studentDto(c, s, a, st);
});

/* ---------- documents ---------- */

function documentsDto(c: Caller, s: SchoolRecord, a: StudentAcc, st: StudentRecord): StudentDocumentsDto {
  const plan = docPlan(c.db, st);
  const lock = schoolLock(c, s);
  const missing = docsMissing(plan).length;
  const types = STUDENT_DOC_TYPES.filter((t) => plan.required.includes(t) || plan.records.some((r) => r.type === t));
  const items: StudentDocItemDto[] = types.map((type) => {
    const r = plan.records.find((x) => x.type === type);
    return {
      type,
      label: STUDENT_DOC_LABELS[type],
      why: STUDENT_DOC_WHY[type],
      required: plan.required.includes(type),
      status: r ? r.status : 'missing',
      fileName: r?.fileName ?? null,
      size: r?.size ?? null,
      version: r?.version ?? null,
      uploadedBy: r?.uploadedBy ?? null,
      uploadedAt: r?.uploadedAt ?? null,
      verifiedBy: r?.verifiedBy ?? null,
      verifiedAt: r?.verifiedAt ?? null,
      previousVersions: r?.previous.length ?? 0,
    };
  });
  const uploadReason = lock ? lock.message : a.uploadDocs ? null : studentReason(c, s, false);
  const verifyReason = lock ? lock.message : a.edit ? null : 'Only the Administrative Officer or the Principal can verify papers.';
  return { items, missing, can: { upload: a.uploadDocs && !lock, verify: a.edit && !lock, remind: a.uploadDocs && !lock && missing > 0 }, uploadReason, verifyReason };
}

route('GET', '/schools/:id/students/:sid/documents', (ctx) => {
  const { c, s, a } = open(ctx);
  if (!a.view) throw forbidden('NOT_ALLOWED', NO_STUDENT_VIEW);
  return documentsDto(c, s, a, findStudent(c, s, a, ctx.params.sid));
});

function requireUploader(c: Caller, s: SchoolRecord, a: StudentAcc): void {
  requireStudentEdit(c, s, a.uploadDocs);
}

route('POST', '/schools/:id/students/:sid/documents', (ctx) => {
  const { c, s, a } = open(ctx);
  requireUploader(c, s, a);
  const st = findStudent(c, s, a, ctx.params.sid);
  const { db } = c;
  const data = check(docUploadSchema, ctx.body) as DocUploadRequest;
  const plan = docPlan(db, st);
  const existing = plan.records.find((r) => r.type === data.type);
  if (!plan.required.includes(data.type) && !existing) throw fieldError('type', 'This paper is not needed for this student', 'DOC_NOT_NEEDED');
  const problem = checkStudentDoc(data.fileName, data.size);
  if (problem) throw fieldError('fileName', problem, 'FILE_INVALID');
  if (existing) {
    existing.previous.push({ fileName: existing.fileName, uploadedAt: existing.uploadedAt, uploadedBy: existing.uploadedBy });
    existing.fileName = data.fileName;
    existing.size = data.size;
    existing.version += 1;
    existing.status = 'uploaded';
    existing.uploadedBy = c.person.name;
    existing.uploadedAt = c.ctx.now;
    delete existing.verifiedBy;
    delete existing.verifiedAt;
    delete existing.remark;
  } else {
    db.studentDocuments.push({ id: id('sdc'), studentId: st.id, type: data.type, fileName: data.fileName, size: data.size, version: 1, status: 'uploaded', uploadedBy: c.person.name, uploadedAt: c.ctx.now, previous: [] });
  }
  logEvent('student_document_uploaded', `${STUDENT_DOC_LABELS[data.type]} for ${studentTag(st)}${existing ? ` (version ${existing.version})` : ''}, by ${c.person.name}`, c.person.id);
  return documentsDto(c, s, a, st);
});

route('POST', '/schools/:id/students/:sid/documents/review', (ctx) => {
  const { c, s, a } = open(ctx);
  requireStudentEdit(c, s, a.edit);
  const st = findStudent(c, s, a, ctx.params.sid);
  const { db } = c;
  const data = check(docReviewSchema, ctx.body) as DocReviewRequest;
  const doc = db.studentDocuments.find((d) => d.studentId === st.id && d.type === data.type);
  if (!doc) throw badRequest('DOC_MISSING', 'This paper has not been uploaded yet.');
  if (data.decision === 'verify') {
    if (doc.status === 'verified') throw badRequest('ALREADY_VERIFIED', 'This paper is already verified.');
    doc.status = 'verified';
    doc.verifiedBy = c.person.name;
    doc.verifiedAt = c.ctx.now;
    logEvent('student_document_verified', `${STUDENT_DOC_LABELS[data.type]} of ${studentTag(st)}, by ${c.person.name}`, c.person.id);
  } else {
    const remark = trimmed(data.remark);
    if (!remark || remark.length < 3) throw fieldError('remark', 'Write what does not match the original');
    db.studentDocuments = db.studentDocuments.filter((d) => d.id !== doc.id);
    logEvent('student_document_returned', `${STUDENT_DOC_LABELS[data.type]} of ${studentTag(st)} does not match the original: ${remark}, by ${c.person.name}`, c.person.id);
  }
  return documentsDto(c, s, a, st);
});

route('POST', '/schools/:id/students/:sid/documents/remind', (ctx) => {
  const { c, s, a } = open(ctx);
  requireUploader(c, s, a);
  const st = findStudent(c, s, a, ctx.params.sid);
  const { db } = c;
  const missing = docsMissing(docPlan(db, st));
  if (missing.length === 0) throw badRequest('NOTHING_MISSING', 'No papers are missing.');
  const g = primaryGuardian(db, st.familyId);
  if (!g) throw badRequest('NO_GUARDIAN', 'This student has no guardian to remind.');
  sendMessage('whatsapp', g.mobile, `Please submit these documents for ${studentName(st)}: ${missing.map((t) => STUDENT_DOC_LABELS[t]).join(', ')}.`);
  logEvent('student_documents_reminded', `${missing.length} missing for ${studentTag(st)}, by ${c.person.name}`, c.person.id);
  return { sentTo: mobileFor(a, g.mobile), count: missing.length };
});

/* ---------- subjects (elective choices) ---------- */

function subjectsDto(c: Caller, s: SchoolRecord, a: StudentAcc, st: StudentRecord, warning: string | null = null): StudentSubjectsDto {
  const { db } = c;
  const year = studentYear(db, s.id);
  const en = enrolmentFor(db, st.id, year?.id);
  const cls = en ? db.classes.find((x) => x.id === en.classId) : undefined;
  const division = en?.divisionId ? db.divisions.find((d) => d.id === en.divisionId) : undefined;
  const stream = division?.stream ?? '';
  const subjectName = (sid: string) => db.subjects.find((x) => x.id === sid)?.name ?? 'Subject';
  const groups = cls && en ? db.electiveGroups.filter((g) => g.classId === cls.id && g.stream === stream) : [];
  const choice = (groupId: string) => db.subjectChoices.find((x) => x.studentId === st.id && x.yearId === en?.yearId && x.groupId === groupId);
  const lock = schoolLock(c, s);
  const placeOk = !!cls && canPlaceClass(a, cls.key);
  const canEdit = !lock && !!year && isEditableYear(year) && (a.edit || placeOk) && st.status !== 'left';
  const reason = lock?.message ?? yearReason(year) ?? (a.edit || placeOk ? (st.status === 'left' ? 'This student has left.' : null) : studentReason(c, s, false));
  const dto: StudentSubjectsDto = {
    year: year ? yearInfo(year) : null,
    classLabel: en ? classLabelOf(db, en.classId) : null,
    divisionLabel: divisionLabelOf(db, en?.divisionId),
    compulsory:
      cls && en
        ? db.classSubjects
            .filter((x) => x.classId === cls.id && x.stream === stream && x.periods > 0)
            .map((x) => ({ id: x.subjectId, name: subjectName(x.subjectId) }))
        : [],
    groups: groups.map((g) => ({ groupId: g.id, name: g.name, chooseN: g.chooseN, options: g.subjectIds.map((sid) => ({ id: sid, name: subjectName(sid) })), chosen: choice(g.id)?.subjectIds ?? [] })),
    notChosen: groups.filter((g) => (choice(g.id)?.subjectIds.length ?? 0) < g.chooseN).length,
    can: { edit: canEdit },
    reason,
    warning,
  };
  return dto;
}

route('GET', '/schools/:id/students/:sid/subjects', (ctx) => {
  const { c, s, a } = open(ctx);
  requireView(a);
  return subjectsDto(c, s, a, findStudent(c, s, a, ctx.params.sid));
});

route('PUT', '/schools/:id/students/:sid/subjects', (ctx) => {
  const { c, s, a } = open(ctx);
  const st = findStudent(c, s, a, ctx.params.sid);
  const { db } = c;
  const year = studentYear(db, s.id);
  const en = enrolmentFor(db, st.id, year?.id);
  const cls = en ? db.classes.find((x) => x.id === en.classId) : undefined;
  const lock = schoolLock(c, s);
  if (lock) throw forbidden(lock.code, lock.message);
  if (!(a.edit || (!!cls && canPlaceClass(a, cls.key)))) throw forbidden('NOT_ALLOWED', studentReason(c, s, false) ?? 'You cannot change subjects.');
  if (!year || !en || !cls) throw badRequest('NO_YEAR', NO_YEAR);
  if (!isEditableYear(year)) throw forbidden('YEAR_CLOSED', yearReason(year) ?? '');
  if (st.status === 'left') throw badRequest('STUDENT_LEFT', 'This student has left.');
  const data = check(subjectsSchema, ctx.body) as SubjectsRequest;
  const division = en.divisionId ? db.divisions.find((d) => d.id === en.divisionId) : undefined;
  const stream = division?.stream ?? '';
  const groups = db.electiveGroups.filter((g) => g.classId === cls.id && g.stream === stream);
  data.choices.forEach((ch, i) => {
    const g = groups.find((x) => x.id === ch.groupId);
    if (!g) throw fieldError(`choices.${i}`, 'This group does not belong to the student’s class', 'GROUP_NOT_FOUND');
    const unique = [...new Set(ch.subjectIds)];
    if (unique.some((sid) => !g.subjectIds.includes(sid))) throw fieldError(`choices.${i}`, 'Choose subjects of this group', 'NOT_IN_GROUP');
    if (unique.length !== g.chooseN) throw fieldError(`choices.${i}`, `Choose ${g.chooseN} of ${g.subjectIds.length}`, 'CHOICE_COUNT');
  });
  for (const ch of data.choices) {
    const unique = [...new Set(ch.subjectIds)];
    const have = db.subjectChoices.find((x) => x.studentId === st.id && x.yearId === year.id && x.groupId === ch.groupId);
    if (have) have.subjectIds = unique;
    else db.subjectChoices.push({ id: id('sch'), studentId: st.id, yearId: year.id, groupId: ch.groupId, subjectIds: unique });
  }
  const published = division && db.timetableVersions.some((v) => v.divisionId === division.id && v.status === 'published');
  const label = divisionLabelOf(db, division?.id) ?? '';
  logEvent('student_subjects_changed', `${studentTag(st)} at ${s.name}, by ${c.person.name}`, c.person.id);
  return subjectsDto(c, s, a, st, published && data.choices.length > 0 ? `The timetable of ${label} is published. Check that its elective blocks still fit.` : null);
});
