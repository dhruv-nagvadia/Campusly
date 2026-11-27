import type { z } from 'zod';
import type { YearInfoDto } from '@/api/dto/students';
import { YEAR_CLOSED_TEXT } from '@/domain/academic';
import { CLASS_LABELS } from '@/domain/school';
import {
  CORRECTION_FIELD_LABELS,
  STUDENT_GENDER_LABELS,
  requiredDocs,
  type ConsentPurpose,
  type CorrectionField,
  type StudentDocType,
} from '@/domain/students';
import { formatDate } from '@/lib/format';
import type { AcademicYearRecord, ClassRecord, EnrolmentRecord, GuardianRecord, MockDb, SchoolRecord, StudentConsentRecord, StudentDocumentRecord, StudentRecord } from './db';
import { badRequest, forbidden, notFound } from './http';
import { isEditableYear } from './handlers/academicYears';
import { caller, findSchool, type Caller } from './handlers/schools';
import type { RequestCtx } from './server';
import { enrolmentOf, studentAccess, studentName, type StudentAcc } from './studentService';

/**
 * Flow 9 (A): helpers the student, family and correction handlers share (reading rules, labels, masks, validation).
 * studentService.ts (foundation) holds access, counts and creating a student.
 */

/* ---------- validation with dotted field names ---------- */

/** Like `validate` of the auth handlers, but nested errors keep their path ("guardians.1.mobile") so a form can show them. */
export function check<S extends z.ZodType>(schema: S, body: unknown): z.output<S> {
  const r = schema.safeParse(body);
  if (r.success) return r.data;
  const fields: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const key = issue.path.map(String).join('.') || 'form';
    fields[key] ??= issue.message;
  }
  const keys = Object.keys(fields);
  const first = Object.values(fields)[0] ?? 'Check the highlighted fields.';
  throw badRequest('VALIDATION_ERROR', keys.length > 1 || first === 'Required' ? 'Check the highlighted fields.' : first, fields);
}

export const trimmed = (v: string | null | undefined): string | undefined => {
  const t = v?.trim();
  return t ? t : undefined;
};

/* ---------- years ---------- */

/** The year the student screens work in: the Current year, else the latest Closed one (read-only unless reopened). */
export function studentYear(db: MockDb, schoolId: string): AcademicYearRecord | undefined {
  const own = db.academicYears.filter((y) => y.schoolId === schoolId);
  return own.find((y) => y.status === 'current') ?? own.filter((y) => y.status === 'closed').sort((a, b) => b.start.localeCompare(a.start))[0];
}

export const yearInfo = (y: AcademicYearRecord): YearInfoDto => ({ id: y.id, name: y.name, editable: isEditableYear(y), status: y.status });

/** The line shown on an action that changes a placement or a choice when the year is closed, or null. */
export const yearReason = (y: AcademicYearRecord | undefined): string | null => (y && !isEditableYear(y) ? YEAR_CLOSED_TEXT(y.name) : null);

/* ---------- labels ---------- */

export const classText = (cls: Pick<ClassRecord, 'key'>): string => (/^\d+$/.test(cls.key) ? `Class ${cls.key}` : CLASS_LABELS[cls.key]);
const classShort = (cls: Pick<ClassRecord, 'key'>): string => (/^\d+$/.test(cls.key) ? cls.key : CLASS_LABELS[cls.key]);

export function classLabelOf(db: MockDb, classId: string): string {
  const cls = db.classes.find((c) => c.id === classId);
  return cls ? classText(cls) : 'Unknown class';
}

/** "7-B" */
export function divisionLabelOf(db: MockDb, divisionId: string | null | undefined): string | null {
  if (!divisionId) return null;
  const d = db.divisions.find((x) => x.id === divisionId);
  const cls = d ? db.classes.find((c) => c.id === d.classId) : undefined;
  return d && cls ? `${classShort(cls)}-${d.name}` : null;
}

export const addressLine = (a: { line1: string; line2?: string | undefined; area?: string | undefined; city: string; pin: string }): string => [a.line1, a.line2, a.area, a.city, a.pin].filter(Boolean).join(', ');

/* ---------- masks and visibility ---------- */

/** Roles without the right to full identifiers see 97XXXXX678 (BR-12-08). */
export const mobileFor = (a: StudentAcc, mobile: string): string => (a.identifiers ? mobile : `${mobile.slice(0, 2)}XXXXX${mobile.slice(7)}`);

/** A student the person may open: anyone in the school for the wide roles, only own divisions for a class teacher. */
export function visibleStudent(db: MockDb, a: StudentAcc, st: StudentRecord, yearId: string | undefined): boolean {
  if (a.view) return true;
  if (a.ownDivisionIds.length === 0 || !yearId) return false;
  const e = enrolmentOf(db, st.id, yearId);
  return !!e?.divisionId && a.ownDivisionIds.includes(e.divisionId);
}

export function findStudent(c: Caller, s: SchoolRecord, a: StudentAcc, studentId: string | undefined): StudentRecord {
  const st = c.db.students.find((x) => x.id === studentId && x.schoolId === s.id);
  const year = studentYear(c.db, s.id);
  if (!st || !visibleStudent(c.db, a, st, year?.id)) throw notFound('This student was not found.');
  return st;
}

export const NO_STUDENT_VIEW = 'You cannot see students. Ask the Principal.';

/** Who is asking, which school, and what that role may do with its students. */
export function open(ctx: RequestCtx): { c: Caller; s: SchoolRecord; a: StudentAcc } {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  return { c, s, a: studentAccess(c, s) };
}

/** The role sees the school's students, or at least the divisions it teaches. */
export function requireView(a: StudentAcc): void {
  if (!a.view && a.ownDivisionIds.length === 0) throw forbidden('NOT_ALLOWED', NO_STUDENT_VIEW);
}

/* ---------- consent and documents ---------- */

export const activeConsent = (db: MockDb, studentId: string, purpose: ConsentPurpose): StudentConsentRecord | undefined =>
  db.studentConsents.find((x) => x.studentId === studentId && x.purpose === purpose && !x.withdrawnAt);

export interface DocPlan {
  required: StudentDocType[];
  records: StudentDocumentRecord[];
}

export function docPlan(db: MockDb, st: StudentRecord, consents?: readonly StudentConsentRecord[], docs?: readonly StudentDocumentRecord[]): DocPlan {
  const aadhaarConsent = consents ? consents.some((x) => x.purpose === 'aadhaar' && !x.withdrawnAt) : !!activeConsent(db, st.id, 'aadhaar');
  return {
    required: requiredDocs({ category: st.category, rte: st.rte, cwsn: st.cwsn, previousSchool: st.previousSchool, aadhaarConsent }),
    records: docs ? [...docs] : db.studentDocuments.filter((d) => d.studentId === st.id),
  };
}

export function docsProgress(plan: DocPlan): { present: number; total: number } {
  return { present: plan.required.filter((t) => plan.records.some((r) => r.type === t)).length, total: plan.required.length };
}

export const docsMissing = (plan: DocPlan): StudentDocType[] => plan.required.filter((t) => !plan.records.some((r) => r.type === t));

/* ---------- people ---------- */

export const primaryGuardian = (db: MockDb, familyId: string): GuardianRecord | undefined => {
  const gs = db.guardians.filter((g) => g.familyId === familyId);
  return gs.find((g) => g.primary) ?? gs[0];
};

export const familyStudents = (db: MockDb, familyId: string): StudentRecord[] => db.students.filter((s) => s.familyId === familyId);

/** The enrolment shown for a student: the year of the screen, else the latest. */
export const enrolmentFor = (db: MockDb, studentId: string, yearId: string | undefined): EnrolmentRecord | undefined =>
  (yearId ? enrolmentOf(db, studentId, yearId) : undefined) ?? db.enrolments.filter((e) => e.studentId === studentId).sort((x, y) => y.from.localeCompare(x.from))[0];

/* ---------- corrections ---------- */

export function correctionValue(field: CorrectionField, value: string): string {
  if (field === 'dob') return /^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDate(value) : value;
  if (field === 'gender') return STUDENT_GENDER_LABELS[value as keyof typeof STUDENT_GENDER_LABELS] ?? value;
  return value;
}

export const currentValueOf = (st: StudentRecord, field: CorrectionField): string => {
  switch (field) {
    case 'firstName':
      return st.firstName;
    case 'middleName':
      return st.middleName ?? '';
    case 'lastName':
      return st.lastName;
    case 'dob':
      return st.dob;
    case 'gender':
      return st.gender;
  }
};

export function applyCorrection(st: StudentRecord, field: CorrectionField, value: string): void {
  switch (field) {
    case 'firstName':
      st.firstName = value;
      break;
    case 'middleName':
      if (value) st.middleName = value;
      else delete st.middleName;
      break;
    case 'lastName':
      st.lastName = value;
      break;
    case 'dob':
      st.dob = value;
      break;
    case 'gender':
      st.gender = value as StudentRecord['gender'];
      break;
  }
}

export const fieldLabel = (field: CorrectionField): string => CORRECTION_FIELD_LABELS[field];

/** "Aarav Patel (BOP/2026/0101)" for log lines. Never contains an Aadhaar number. */
export const studentTag = (st: StudentRecord): string => `${studentName(st)} (${st.admissionNo})`;
