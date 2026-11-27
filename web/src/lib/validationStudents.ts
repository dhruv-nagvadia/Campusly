import { z } from 'zod';
import {
  AADHAAR_ERROR,
  aadhaarOk,
  APAAR_ERROR,
  APAAR_STATUSES,
  apaarOk,
  BLOOD_GROUPS,
  CONSENT_METHODS,
  CONSENT_PURPOSES,
  CORRECTION_FIELDS,
  CORRECTION_REASON_MAX,
  CORRECTION_REASON_MIN,
  checkStudentDoc,
  GUARDIAN_NAME_MAX,
  GUARDIAN_RELATIONS,
  MAX_GUARDIANS,
  MEDICAL_ALERT_MAX,
  NAME_MAX,
  PEN_ERROR,
  penOk,
  PREVIOUS_SCHOOL_MAX,
  STUDENT_DOC_TYPES,
  STUDENT_GENDERS,
  digitsOnly,
} from '@/domain/students';
import { MOBILE_ERROR, normalizeMobile } from './validation';

/**
 * Flow 9 rules for forms and for the mock server (the same schemas, as for the earlier flows).
 * Brief: docs/flows/9-student-records-import/0-requirements.md section 3 and 4.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const NAME_RE = /^[\p{L}][\p{L} .'-]*$/u;
export const REQUIRED = 'Required';
export const FUTURE_DATE = 'Cannot be in the future';

/** Today in India, as yyyy-mm-dd. */
export const istToday = (): string => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

export function realDate(v: string): boolean {
  if (!DATE_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

const text = (max: number, message = REQUIRED) => z.string().trim().min(1, message).max(max, `Use ${max} characters or fewer`);
const optionalText = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer`).optional();
const personName = (max: number, message = REQUIRED) => text(max, message).regex(NAME_RE, "Use letters, spaces and . ' - only");
const optionalName = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer`)
    .refine((v) => v === '' || NAME_RE.test(v), "Use letters, spaces and . ' - only")
    .optional();

const dateInPast = z
  .string()
  .refine((v) => realDate(v), 'Enter a real date')
  .refine((v) => !realDate(v) || v <= istToday(), FUTURE_DATE);

/** A date of birth: a real date, not in the future, not more than 30 years back. */
export const dobSchema = dateInPast.refine((v) => !realDate(v) || v >= `${Number(istToday().slice(0, 4)) - 30}-01-01`, 'Check the year');

export const addressSchema = z.object({
  line1: text(100),
  line2: optionalText(100),
  area: optionalText(60),
  city: text(60),
  district: optionalText(60),
  state: text(60),
  pin: z.string().trim().regex(/^\d{6}$/, 'PIN has 6 digits'),
});

const blank = (v: string | undefined) => v === undefined || v.trim() === '';

const optionalEmail = z
  .string()
  .trim()
  .max(100, 'Use 100 characters or fewer')
  .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Enter a valid email address')
  .optional();

export const guardianSchema = z.object({
  name: text(GUARDIAN_NAME_MAX).regex(NAME_RE, "Use letters, spaces and . ' - only"),
  relation: z.enum(GUARDIAN_RELATIONS, { error: REQUIRED }),
  mobile: z.string().transform(normalizeMobile).refine((v) => /^[6-9]\d{9}$/.test(v), MOBILE_ERROR),
  email: optionalEmail,
  occupation: optionalText(60),
  incomeBand: optionalText(30),
  education: optionalText(30),
  primary: z.boolean(),
  emergency: z.boolean(),
  canPickUp: z.boolean(),
  receivesMessages: z.boolean(),
});

export const pickupSchema = z.object({
  name: text(GUARDIAN_NAME_MAX).regex(NAME_RE, "Use letters, spaces and . ' - only"),
  relation: text(40),
  mobile: z.string().transform(normalizeMobile).refine((v) => /^[6-9]\d{9}$/.test(v), MOBILE_ERROR),
  idProof: text(60, 'Add the ID proof, for example Driving licence'),
  validTill: z.string().refine((v) => realDate(v), 'Enter a real date').refine((v) => !realDate(v) || v > istToday(), 'Choose a date after today'),
  photoName: optionalText(120),
});

const consentDetails = z
  .object({
    method: z.enum(CONSENT_METHODS, { error: REQUIRED }),
    date: dateInPast,
    scanName: optionalText(120),
  })
  .superRefine((v, ctx) => {
    if (v.method === 'signed_form' && blank(v.scanName)) ctx.addIssue({ code: 'custom', path: ['scanName'], message: 'Attach the scan of the signed form' });
  });

const optionalAadhaar = z.string().refine((v) => v.trim() === '' || aadhaarOk(v), AADHAAR_ERROR).optional();
const optionalPen = z.string().refine((v) => v.trim() === '' || penOk(v), PEN_ERROR).optional();
const optionalApaar = z.string().refine((v) => v.trim() === '' || apaarOk(v), APAAR_ERROR).optional();
const optionalBlood = z.string().refine((v) => v === '' || (BLOOD_GROUPS as readonly string[]).includes(v), 'Choose from the list').optional();

export const addStudentSchema = z
  .object({
    firstName: personName(NAME_MAX),
    middleName: optionalName(NAME_MAX),
    lastName: personName(NAME_MAX),
    gender: z.enum(STUDENT_GENDERS, { error: REQUIRED }),
    dob: z.string().min(1, REQUIRED).pipe(dobSchema),
    bloodGroup: optionalBlood,
    motherTongue: optionalText(30),
    nationality: optionalText(40),
    photoName: optionalText(120),
    classId: z.string().min(1, REQUIRED),
    divisionId: z.string().nullable().optional(),
    medium: z.string().min(1, REQUIRED),
    joinedOn: z.string().min(1, REQUIRED).pipe(dateInPast),
    admissionNo: z
      .string()
      .trim()
      .refine((v) => v === '' || /^[A-Za-z0-9][A-Za-z0-9/._-]{2,29}$/.test(v), 'Use 3 to 30 letters, digits, / . _ or -')
      .optional(),
    previousSchool: optionalText(PREVIOUS_SCHOOL_MAX),
    category: optionalText(20),
    religion: optionalText(30),
    cwsn: optionalText(40),
    bpl: z.boolean(),
    rte: z.boolean(),
    medicalAlert: optionalText(MEDICAL_ALERT_MAX),
    aadhaar: optionalAadhaar,
    pen: optionalPen,
    apaarId: optionalApaar,
    guardians: z.array(guardianSchema).min(1, 'Add at least one guardian').max(MAX_GUARDIANS, `A student can have at most ${MAX_GUARDIANS} guardians.`),
    currentAddress: addressSchema,
    permanentAddress: addressSchema.nullable(),
    consent: consentDetails.nullable().optional(),
    confirmDuplicate: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    const primaries = v.guardians.filter((g) => g.primary).length;
    if (primaries !== 1) ctx.addIssue({ code: 'custom', path: ['guardians', 0, 'primary'], message: 'Choose exactly one primary contact' });
    const seen = new Set<string>();
    v.guardians.forEach((g, i) => {
      if (seen.has(g.mobile)) ctx.addIssue({ code: 'custom', path: ['guardians', i, 'mobile'], message: 'Two guardians cannot share a number' });
      seen.add(g.mobile);
    });
  });

export const editStudentSchema = z.object({
  photoName: optionalText(120),
  bloodGroup: optionalBlood,
  category: optionalText(20),
  religion: optionalText(30),
  motherTongue: optionalText(30),
  nationality: optionalText(40),
  medium: optionalText(20),
  cwsn: optionalText(40),
  bpl: z.boolean(),
  rte: z.boolean(),
  aadhaar: optionalAadhaar,
  pen: optionalPen,
  apaarId: optionalApaar,
  apaarStatus: z.enum(APAAR_STATUSES).optional(),
  previousSchool: optionalText(PREVIOUS_SCHOOL_MAX),
  joinedOn: z.string().optional().refine((v) => v === undefined || v === '' || (realDate(v) && v <= istToday()), 'Enter a real date, not in the future'),
  medicalAlert: optionalText(MEDICAL_ALERT_MAX),
  currentAddress: addressSchema,
  permanentAddress: addressSchema.nullable(),
});

export const statusSchema = z.object({
  status: z.enum(['active', 'left', 'detained'], { error: 'Choose a status' }),
  date: z.string().min(1, REQUIRED).pipe(dateInPast),
  reason: z.string().trim().min(3, 'Reason is required').max(200, 'Use 200 characters or fewer'),
});

export const consentSchema = z.object({
  purposes: z.array(z.enum(CONSENT_PURPOSES)).min(1, 'Choose at least one'),
  guardianId: z.string().min(1, REQUIRED),
  method: z.enum(CONSENT_METHODS, { error: REQUIRED }),
  date: z.string().min(1, REQUIRED).pipe(dateInPast),
  scanName: optionalText(120),
}).superRefine((v, ctx) => {
  if (v.method === 'signed_form' && blank(v.scanName)) ctx.addIssue({ code: 'custom', path: ['scanName'], message: 'Attach the scan of the signed form' });
});

export const docUploadSchema = z.object({
  type: z.enum(STUDENT_DOC_TYPES, { error: REQUIRED }),
  fileName: z.string().trim().min(1, 'Choose a file').max(150, 'The file name is too long'),
  size: z.number().int().min(1, 'Choose a file'),
});

export const docReviewSchema = z.object({
  type: z.enum(STUDENT_DOC_TYPES, { error: REQUIRED }),
  decision: z.enum(['verify', 'not_matching']),
  remark: optionalText(200),
});

export const subjectsSchema = z.object({
  choices: z.array(z.object({ groupId: z.string().min(1), subjectIds: z.array(z.string()) })),
});

export const decisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  reason: optionalText(200),
});

export const moveFamilySchema = z.object({
  mobile: z.string().transform(normalizeMobile).refine((v) => /^[6-9]\d{9}$/.test(v), MOBILE_ERROR),
  reason: z.string().trim().min(3, 'Reason is required').max(200, 'Use 200 characters or fewer'),
});

/** The new value of a correction must suit the field (first, middle, last name, date of birth, gender). */
export const correctionSchema = z
  .object({
    field: z.enum(CORRECTION_FIELDS, { error: REQUIRED }),
    newValue: z.string().trim().min(1, REQUIRED),
    reason: z.string().trim().min(CORRECTION_REASON_MIN, `Give a reason, at least ${CORRECTION_REASON_MIN} characters`).max(CORRECTION_REASON_MAX, `Use ${CORRECTION_REASON_MAX} characters or fewer`),
    documentName: z.string().trim().min(1, 'Attach the supporting document'),
    documentSize: z.number().int().min(0),
  })
  .superRefine((v, ctx) => {
    if (v.field === 'dob') {
      if (!realDate(v.newValue)) ctx.addIssue({ code: 'custom', path: ['newValue'], message: 'Enter a real date' });
      else if (v.newValue > istToday()) ctx.addIssue({ code: 'custom', path: ['newValue'], message: FUTURE_DATE });
    } else if (v.field === 'gender') {
      if (!(STUDENT_GENDERS as readonly string[]).includes(v.newValue)) ctx.addIssue({ code: 'custom', path: ['newValue'], message: 'Choose from the list' });
    } else if (v.newValue.length > NAME_MAX) {
      ctx.addIssue({ code: 'custom', path: ['newValue'], message: `Use ${NAME_MAX} characters or fewer` });
    } else if (!NAME_RE.test(v.newValue)) {
      ctx.addIssue({ code: 'custom', path: ['newValue'], message: "Use letters, spaces and . ' - only" });
    }
    const problem = v.documentName ? checkStudentDoc(v.documentName, v.documentSize) : null;
    if (problem) ctx.addIssue({ code: 'custom', path: ['documentName'], message: problem });
  });

/** 12 digit Aadhaar text without spaces. */
export const aadhaarDigits = (v: string): string => digitsOnly(v);
