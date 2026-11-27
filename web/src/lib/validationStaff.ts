import { z } from 'zod';
import {
  AADHAAR_ERROR,
  aadhaarOk,
  ACCESS_ROLES,
  addDays,
  ageOn,
  DOCUMENT_TYPES,
  EMPLOYEE_CODE_RE,
  EMPLOYMENT_TYPES,
  fileOk,
  GENDERS,
  IMPORT_MAX_ROWS,
  JOINING_AHEAD_DAYS,
  MIN_AGE,
  PAN_STAFF_ERROR,
  panOk,
} from '@/domain/staff';
import { MOBILE_ERROR, normalizeMobile } from './validation';

/**
 * Flow 5 rules for forms and for the mock server (the same schemas, as for flows 1 to 4).
 * Brief: docs/flows/5-departments-and-staff/0-requirements.md section 4.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const dateText = (message: string) => z.string().regex(DATE_RE, message);

/** Today in India. Schemas that compare with "now" use it (the server passes its own clock through `issues`). */
const istToday = (): string => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

/* ---------- departments and designations ---------- */

export const departmentSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter the department name').max(60, 'Use 60 characters or fewer'),
    scope: z.enum(['school', 'trust']),
    schools: z.union([z.literal('all'), z.array(z.string()).min(1, 'Choose at least one school')]).optional(),
    on: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.scope === 'trust' && !v.schools) ctx.addIssue({ code: 'custom', path: ['schools'], message: 'Choose the schools this department applies to' });
  });

export const designationSchema = z.object({
  name: z.string().trim().min(2, 'Enter the designation name').max(60, 'Use 60 characters or fewer'),
  departmentId: z.string().min(1, 'Choose a department'),
  level: z.number({ error: 'Choose a level' }).int().min(1, 'Choose a level').max(6, 'Choose a level'),
  reportsToId: z.string().nullable(),
  role: z.enum(ACCESS_ROLES, { error: 'Choose a default access role' }),
  teaching: z.boolean(),
  police: z.boolean(),
  applyToHolders: z.boolean().optional(),
});

export const headSchema = z.object({ staffId: z.string().nullable() });

/* ---------- staff ---------- */

const optionalEmail = z
  .string()
  .trim()
  .refine((v) => v === '' || z.string().email().safeParse(v).success, 'Enter a valid email address')
  .optional();

const optionalDate = (message: string) => z.union([z.literal(''), dateText(message)]).optional();

export const staffSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Enter the full name')
      .max(100, 'Use 100 characters or fewer')
      .regex(/^[\p{L}][\p{L} .'-]*$/u, 'Use letters, spaces and . \' - only'),
    mobile: z.string().transform(normalizeMobile).refine((v) => /^[6-9]\d{9}$/.test(v), 'Enter a valid 10-digit mobile'),
    sharedNumber: z.boolean(),
    email: optionalEmail,
    gender: z.union([z.enum(GENDERS), z.literal('')]).optional(),
    dob: optionalDate('Enter a valid date of birth'),
    address: z.string().trim().max(200, 'Use 200 characters or fewer').optional(),
    photoName: z.string().max(120).optional(),
    departmentId: z.string().min(1, 'Choose a department'),
    secondDepartmentId: z.string().optional(),
    designationId: z.string().min(1, 'Choose a designation'),
    employmentType: z.enum(EMPLOYMENT_TYPES, { error: 'Choose the employment type' }),
    joiningDate: z.string().regex(DATE_RE, 'Enter the joining date'),
    employeeCode: z.string().trim().optional(),
    qualifications: z.string().trim().max(200, 'Use 200 characters or fewer').optional(),
    weeklyPeriodLimit: z.number().int('Enter a whole number').min(1, 'Enter 1 to 60').max(60, 'Enter 1 to 60').nullable().optional(),
    subjectIds: z.array(z.string()).optional(),
    pan: z.string().transform((v) => v.trim().toUpperCase()).optional(),
    aadhaarLast4: z.string().trim().optional(),
    consent: z.boolean(),
    appAccess: z.enum(['invite', 'none']),
    role: z.enum(ACCESS_ROLES).optional(),
    useExistingPerson: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    const add = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (v.pan && !panOk(v.pan)) add('pan', PAN_STAFF_ERROR);
    if (v.aadhaarLast4 && !aadhaarOk(v.aadhaarLast4)) add('aadhaarLast4', AADHAAR_ERROR);
    if ((v.pan || v.aadhaarLast4) && !v.consent) add('consent', 'Tick this to keep the PAN or Aadhaar details');
    if (v.employeeCode && !EMPLOYEE_CODE_RE.test(v.employeeCode)) add('employeeCode', 'Use 2 to 20 letters, digits, - or /');
    if (v.joiningDate && DATE_RE.test(v.joiningDate)) {
      if (v.joiningDate > addDays(istToday(), JOINING_AHEAD_DAYS)) add('joiningDate', `Joining date can be at most ${JOINING_AHEAD_DAYS} days ahead`);
      if (v.dob && DATE_RE.test(v.dob) && ageOn(v.dob, v.joiningDate) < MIN_AGE) add('dob', 'Must be at least 18 on the joining date');
    }
    if (v.dob && DATE_RE.test(v.dob) && v.dob >= istToday()) add('dob', 'Enter a date in the past');
    if (v.secondDepartmentId && v.secondDepartmentId === v.departmentId) add('secondDepartmentId', 'Choose a different department');
    if (v.appAccess === 'invite' && v.sharedNumber) add('appAccess', 'A shared number cannot sign in. Choose No app access');
  });

export const statusSchema = z
  .object({
    action: z.enum(['notice', 'cancel_notice', 'left', 'reinstate']),
    lastWorkingDay: z.string().optional(),
    leftOn: z.string().optional(),
    reason: z.string().trim().max(200, 'Use 200 characters or fewer').optional(),
  })
  .superRefine((v, ctx) => {
    if (v.action === 'notice' && !(v.lastWorkingDay && DATE_RE.test(v.lastWorkingDay))) ctx.addIssue({ code: 'custom', path: ['lastWorkingDay'], message: 'Enter the last working day' });
    if (v.action === 'left' && !(v.leftOn && DATE_RE.test(v.leftOn))) ctx.addIssue({ code: 'custom', path: ['leftOn'], message: 'Enter the leaving date' });
  });

/** Gives app login to a person who was added with a shared number: their own number from now on. */
export const giveLoginSchema = z.object({
  mobile: z.string().transform(normalizeMobile).refine((v) => /^[6-9]\d{9}$/.test(v), 'Enter a valid 10-digit mobile'),
  email: optionalEmail,
});

/** Blocks or unblocks the app access of one person. A reason is kept in the log when blocking. */
export const accessChangeSchema = z
  .object({
    action: z.enum(['block', 'unblock']),
    reason: z.string().trim().max(200, 'Use 200 characters or fewer').optional(),
  })
  .superRefine((v, ctx) => {
    if (v.action === 'block' && !(v.reason && v.reason.length >= 3)) ctx.addIssue({ code: 'custom', path: ['reason'], message: 'Say why access is blocked (at least 3 characters)' });
  });

export const staffDocumentSchema = z
  .object({
    type: z.enum(DOCUMENT_TYPES, { error: 'Choose the document type' }),
    fileName: z.string().min(1, 'Choose a file'),
    size: z.number().int().min(0),
    issuedOn: optionalDate('Enter a valid date'),
    validUntil: optionalDate('Enter a valid date'),
    remarks: z.string().trim().max(200, 'Use 200 characters or fewer').optional(),
  })
  .superRefine((v, ctx) => {
    const problem = v.fileName ? fileOk(v.fileName, v.size) : null;
    if (problem) ctx.addIssue({ code: 'custom', path: ['fileName'], message: problem });
    if (v.type === 'police') {
      if (!v.issuedOn) ctx.addIssue({ code: 'custom', path: ['issuedOn'], message: 'Enter the issue date' });
      if (!v.validUntil) ctx.addIssue({ code: 'custom', path: ['validUntil'], message: 'Enter the date it is valid until' });
    }
    if (v.issuedOn && v.validUntil && v.validUntil < v.issuedOn) ctx.addIssue({ code: 'custom', path: ['validUntil'], message: 'Must be after the issue date' });
  });

export const correctionSchema = z.object({ message: z.string().trim().min(5, 'Say what is wrong, at least 5 characters').max(500, 'Use 500 characters or fewer') });

const importRow = z.object({
  row: z.number().int(),
  name: z.string(),
  mobile: z.string(),
  email: z.string(),
  designation: z.string(),
  employmentType: z.string(),
  joiningDate: z.string(),
  gender: z.string(),
  dob: z.string(),
});

export const importSchema = z.object({
  fileName: z.string().min(1, 'Choose a file'),
  rows: z.array(importRow).min(1, 'The file has no rows').max(IMPORT_MAX_ROWS, `Use ${IMPORT_MAX_ROWS.toLocaleString('en-IN')} rows or fewer`),
});

export { MOBILE_ERROR };
