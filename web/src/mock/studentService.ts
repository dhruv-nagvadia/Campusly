import { VIEW_ONLY_BANNER } from '@/domain/access';
import { scopeCovers, type ClassKey, type LeaderScope, admissionNumber } from '@/domain/school';
import { fullName } from '@/domain/students';
import { id } from '@/lib/ids';
import type { AcademicYearRecord, DivisionRecord, EnrolmentRecord, FamilyRecord, GuardianRecord, MockDb, SchoolRecord, StudentRecord } from './db';
import { forbidden } from './http';
import { schoolLock } from './handlers/academicYears';
import { divisionLabel } from './timetableService';
import type { Caller } from './handlers/schools';

/**
 * Flow 9: what the student handlers of both halves share (access, counts, admission numbers, creating a student).
 * Decisions that are not in the brief are listed in section 13 of
 * docs/flows/9-student-records-import/0-requirements.md.
 */

export const NO_STUDENT_EDIT = 'Your role can only view students.';

/* ---------- who may do what ---------- */

export interface StudentAcc {
  /** See the list of the whole school (not only a division of your own). */
  view: boolean;
  /** Class teacher: only the divisions where this person is the class teacher. */
  ownDivisionIds: string[];
  /** Add and edit students, guardians, consent, status, move; import; raise a correction; verify papers. */
  edit: boolean;
  /** Office staff: add papers only. */
  uploadDocs: boolean;
  /** Approve or reject a correction (Principal and Trustee Owner). */
  approve: boolean;
  /** Place, balance, apply a roll rule and lock: all classes. */
  placeAll: boolean;
  /** The same for the classes of a leader's scope. */
  placeScope: LeaderScope | null;
  /** Category, religion, Aadhaar (last 4), income and full parent mobile are shown. Teachers and office staff do not see them (BR-12-08). */
  identifiers: boolean;
  /** Trustee or other view-only reason line. */
  readOnlyReason: string | null;
}

const NONE: StudentAcc = { view: false, ownDivisionIds: [], edit: false, uploadDocs: false, approve: false, placeAll: false, placeScope: null, identifiers: false, readOnlyReason: NO_STUDENT_EDIT };

export function studentAccess(c: Caller, s: SchoolRecord): StudentAcc {
  if (c.kind === 'trust') {
    return { ...NONE, view: true, identifiers: true, approve: c.caps.ownerActions, readOnlyReason: VIEW_ONLY_BANNER };
  }
  const key = c.assignment.roleKey;
  switch (key) {
    case 'principal':
      return { ...NONE, view: true, edit: true, uploadDocs: true, approve: true, placeAll: true, identifiers: true, readOnlyReason: null };
    case 'administrative_officer':
      return { ...NONE, view: true, edit: true, uploadDocs: true, placeAll: true, identifiers: true, readOnlyReason: null };
    case 'vice_principal':
      return { ...NONE, view: true, identifiers: true };
    case 'section_head':
    case 'coordinator': {
      const lead = c.db.leaders.find((l) => l.schoolId === s.id && l.personId === c.person.id && l.role === key && l.since <= c.today && (!l.until || l.until > c.today));
      return { ...NONE, view: true, identifiers: true, placeScope: key === 'coordinator' && lead ? lead.scope : null };
    }
    case 'receptionist':
    case 'counsellor':
      return { ...NONE, view: true, uploadDocs: true };
    case 'accountant':
    case 'cashier':
      // Flow 11: the fee roles open a child's profile to read the Fees tab. Read only, identifiers masked.
      return { ...NONE, view: true };
    case 'teacher': {
      const staff = c.db.staff.find((x) => x.schoolId === s.id && x.personId === c.person.id && x.status !== 'left');
      const year = c.db.academicYears.find((y) => y.schoolId === s.id && y.status === 'current');
      // class teacher or co-class teacher today (rows of teacher allocation, flow 7)
      const own = staff && year ? c.db.classTeachers.filter((r) => r.yearId === year.id && r.staffId === staff.id && r.from <= c.today && (!r.to || r.to > c.today)).map((r) => r.divisionId) : [];
      return { ...NONE, ownDivisionIds: own };
    }
    default:
      return NONE;
  }
}

/** The person may place students of this class (Principal, Administrative Officer, or a Coordinator whose scope covers it). */
export const canPlaceClass = (a: StudentAcc, key: ClassKey): boolean => a.placeAll || (!!a.placeScope && scopeCovers(a.placeScope, key));

/** Throws unless the role may change student records and the school is open (not archived, suspended or unpaid). */
export function requireStudentEdit(c: Caller, s: SchoolRecord, allowed: boolean): void {
  const lock = schoolLock(c, s);
  if (lock) throw forbidden(lock.code, lock.message);
  if (!allowed) throw forbidden(c.kind === 'trust' ? 'READ_ONLY' : 'NOT_ALLOWED', c.kind === 'trust' ? VIEW_ONLY_BANNER : NO_STUDENT_EDIT);
}

/** The line shown on a screen the person cannot change (or null). */
export function studentReason(c: Caller, s: SchoolRecord, canChange: boolean): string | null {
  const lock = schoolLock(c, s);
  if (lock) return lock.message;
  if (canChange) return null;
  return c.kind === 'trust' ? VIEW_ONLY_BANNER : NO_STUDENT_EDIT;
}

/* ---------- lookups ---------- */

export const currentYearOf = (db: MockDb, schoolId: string): AcademicYearRecord | undefined => db.academicYears.find((y) => y.schoolId === schoolId && y.status === 'current');

/** The enrolment of a student in a year (one per student and year, BR-12-03). */
export const enrolmentOf = (db: MockDb, studentId: string, yearId: string): EnrolmentRecord | undefined => db.enrolments.find((e) => e.studentId === studentId && e.yearId === yearId);

export const studentName = (s: Pick<StudentRecord, 'firstName' | 'middleName' | 'lastName'>): string => fullName(s);

export const primaryGuardianOf = (db: MockDb, familyId: string): GuardianRecord | undefined => {
  const gs = db.guardians.filter((g) => g.familyId === familyId);
  return gs.find((g) => g.primary) ?? gs[0];
};

/** 9712345678 as "97XXXXX678" for people who may not see the full number (class teacher, office staff). */
export const maskMobile = (m: string): string => (m.length === 10 ? `${m.slice(0, 2)}XXXXX${m.slice(7)}` : 'XXXXXXXXXX');

/** The family that already owns this mobile in the school, if any (BR-12-05: one number, one family). */
export function familyOfMobile(db: MockDb, schoolId: string, mobile: string): FamilyRecord | undefined {
  const g = db.guardians.find((x) => x.mobile === mobile && db.families.some((f) => f.id === x.familyId && f.schoolId === schoolId));
  return g ? db.families.find((f) => f.id === g.familyId) : undefined;
}

/* ---------- counts ---------- */

const counted = (e: EnrolmentRecord): boolean => e.status === 'active' || e.status === 'detained';

/**
 * Keeps the numbers other flows read in step with the enrolments of the Current year: the students placed in each
 * division (`division.enrolled`, read by Classes, Allocation and the timetable) and `school.counts.students`
 * (read by billing and the school cards). Call it after any change to placing, status or the number of students.
 */
export function recount(db: MockDb, schoolId: string): void {
  const school = db.schools.find((x) => x.id === schoolId);
  const year = currentYearOf(db, schoolId);
  if (!school || !year) return;
  const mine = db.enrolments.filter((e) => e.schoolId === schoolId && e.yearId === year.id && counted(e));
  for (const d of db.divisions) if (d.schoolId === schoolId && d.yearId === year.id) d.enrolled = mine.filter((e) => e.divisionId === d.id).length;
  school.counts.students = mine.length;
}

/** Students placed in a division now. */
export const placedIn = (db: MockDb, divisionId: string): EnrolmentRecord[] => db.enrolments.filter((e) => e.divisionId === divisionId && counted(e));

/** "7-A" for a division id's record; falls back to the bare name. */
export const divisionText = (db: MockDb, d: Pick<DivisionRecord, 'classId' | 'name'>): string => {
  const cls = db.classes.find((x) => x.id === d.classId);
  return cls ? divisionLabel(cls, d.name) : d.name;
};

/* ---------- admission numbers (BR-12-02) ---------- */

/** The next number of the school's format: the sequence continues after the highest one given out, and is never reused. */
export function nextAdmissionNo(db: MockDb, school: SchoolRecord, year: number, reserved: readonly string[] = []): string {
  const format = school.admissionFormat || 'ADM/{YYYY}/0001';
  const first = admissionNumber(format, year, 0);
  const m = /^(.*?)(\d+)$/.exec(first);
  const prefix = m?.[1] ?? '';
  const start = Number(m?.[2] ?? 1);
  let top = start - 1;
  const take = (no: string) => {
    if (!no.startsWith(prefix)) return;
    const rest = no.slice(prefix.length);
    if (/^\d+$/.test(rest)) top = Math.max(top, Number(rest));
  };
  for (const s of db.students) if (s.schoolId === school.id) take(s.admissionNo);
  // numbers given by an import that was rolled back are never used again (BR-12-02)
  for (const j of db.importJobs) if (j.schoolId === school.id) for (const no of j.retiredAdmissionNos ?? []) take(no);
  for (const no of reserved) take(no);
  return admissionNumber(format, year, top + 1 - start);
}

export const admissionTaken = (db: MockDb, schoolId: string, no: string): boolean =>
  db.students.some((s) => s.schoolId === schoolId && s.admissionNo.toLowerCase() === no.trim().toLowerCase()) ||
  db.importJobs.some((j) => j.schoolId === schoolId && (j.retiredAdmissionNos ?? []).some((x) => x.toLowerCase() === no.trim().toLowerCase()));

/* ---------- creating a student (Add student and import commit) ---------- */

export interface NewStudentGuardian {
  name: string;
  relation: string;
  mobile: string;
  email?: string;
  occupation?: string;
}

export interface NewStudentInput {
  student: Omit<StudentRecord, 'id' | 'orgId' | 'schoolId' | 'familyId' | 'createdBy' | 'createdAt' | 'status'>;
  guardian: NewStudentGuardian;
  classId: string;
  divisionId?: string;
  by: string;
  now: number;
}

/**
 * Creates the student, joins the family that owns the guardian's mobile or makes a new one, adds the guardian when the
 * family does not have that number, and opens the enrolment of the year. Returns what was made (for the roll back of
 * an import). It does not check anything: the handler has done that. Roll numbers are NOT given here.
 */
export function createStudent(db: MockDb, school: SchoolRecord, year: AcademicYearRecord, input: NewStudentInput): { student: StudentRecord; family: FamilyRecord; newFamily: boolean } {
  let family = familyOfMobile(db, school.id, input.guardian.mobile);
  const newFamily = !family;
  if (!family) {
    family = { id: id('fam'), orgId: school.orgId, schoolId: school.id, name: `${input.student.lastName} family` };
    db.families.push(family);
  }
  if (!db.guardians.some((g) => g.familyId === family.id && g.mobile === input.guardian.mobile)) {
    const g: GuardianRecord = {
      id: id('grd'),
      familyId: family.id,
      name: input.guardian.name,
      relation: input.guardian.relation,
      mobile: input.guardian.mobile,
      primary: !db.guardians.some((x) => x.familyId === family.id),
      emergency: false,
      canPickUp: true,
      receivesMessages: true,
    };
    if (input.guardian.email) g.email = input.guardian.email;
    if (input.guardian.occupation) g.occupation = input.guardian.occupation;
    db.guardians.push(g);
  }
  const student: StudentRecord = { ...input.student, id: id('stu'), orgId: school.orgId, schoolId: school.id, familyId: family.id, status: 'active', createdBy: input.by, createdAt: input.now };
  db.students.push(student);
  const en: EnrolmentRecord = {
    id: id('enr'),
    schoolId: school.id,
    studentId: student.id,
    yearId: year.id,
    classId: input.classId,
    status: 'active',
    from: student.joinedOn > year.start ? student.joinedOn : year.start,
    divisions: [{ divisionId: input.divisionId ?? null, from: student.joinedOn > year.start ? student.joinedOn : year.start }],
  };
  if (input.divisionId) en.divisionId = input.divisionId;
  db.enrolments.push(en);
  return { student, family, newFamily };
}

/* ---------- duplicates, seats and roll numbers (shared by Add student, import and placing) ---------- */

/** A student of the school with the same first name, surname and date of birth (US-12-01). A second save is allowed and logged. */
export function findDuplicate(db: MockDb, schoolId: string, firstName: string, lastName: string, dob: string, exceptId?: string): StudentRecord | undefined {
  const norm = (v: string) => v.trim().toLowerCase();
  return db.students.find((s) => s.schoolId === schoolId && s.id !== exceptId && s.dob === dob && norm(s.firstName) === norm(firstName) && norm(s.lastName) === norm(lastName));
}

/** Seats left in a division now (capacity minus the students placed). */
export const seatsLeft = (db: MockDb, d: DivisionRecord): number => d.capacity - placedIn(db, d.id).length;

/**
 * The next roll number of a division: one after the highest ever given there. A leaver's number stays unused and a
 * joiner to a locked division goes to the end (BR-13-03).
 */
export function nextRoll(db: MockDb, divisionId: string): number {
  let top = 0;
  for (const e of db.enrolments) if (e.divisionId === divisionId && e.roll && e.roll > top) top = e.roll;
  return top + 1;
}
