import { z } from 'zod';
import {
  admissionFormatProblem,
  BOARDS,
  CAMPUS_TYPES,
  checkRanges,
  CLASS_KEYS,
  employeePrefixOk,
  EMPLOYEE_PREFIX_ERROR,
  INTAKE_TYPES,
  LEADER_ROLES,
  MANAGEMENT_TYPES,
  MEDIUMS,
  RECEIPT_PREFIX_ERROR,
  receiptPrefixOk,
  RECEIPT_START_ERROR,
  receiptStartOk,
  SCOPE_RANGE_ERROR,
  SHORT_CODE_ERROR,
  shortCodeOk,
  udiseOk,
  UDISE_ERROR,
  WEEK_DAYS,
} from '@/domain/school';

/**
 * Shared validation rules. The same schemas are used by forms (react-hook-form) and by the mock
 * server, and are meant to be reused as-is when a real backend replaces the mock.
 */

/** Strip spaces, dashes, a leading +91 or a leading 0 and keep digits only. */
export function normalizeMobile(input: string): string {
  let d = input.replace(/[^\d+]/g, '');
  if (d.startsWith('+91')) d = d.slice(3);
  else if (d.startsWith('91') && d.length === 12) d = d.slice(2);
  d = d.replace(/\D/g, '');
  if (d.startsWith('0') && d.length === 11) d = d.slice(1);
  return d;
}

export const MOBILE_ERROR = 'Enter a valid 10-digit mobile number';

/** 10 digits, first digit 6-9 (SRS Phase 1). Input is normalised first. */
export const mobileSchema = z
  .string()
  .transform(normalizeMobile)
  .refine((v) => /^[6-9]\d{9}$/.test(v), MOBILE_ERROR);

export const emailSchema = z.string().trim().email('Enter a valid email address');

export const PASSWORD_RULE = 'At least 8 characters, with a letter and a number';

export function passwordProblems(value: string): string[] {
  const problems: string[] = [];
  if (value.length < 8) problems.push('Use at least 8 characters');
  if (!/[A-Za-z]/.test(value)) problems.push('Add a letter');
  if (!/\d/.test(value)) problems.push('Add a number');
  return problems;
}

export const passwordSchema = z
  .string()
  .refine((v) => passwordProblems(v).length === 0, PASSWORD_RULE);

export const otpSchema = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code');

/* ---------- Organization onboarding (flow 2) ---------- */

/** Trust (organization) name: 3 to 120 characters. */
export const trustNameSchema = z
  .string()
  .trim()
  .min(3, 'Enter the Trust name, at least 3 characters')
  .max(120, 'Use 120 characters or fewer');

export const citySchema = z.string().trim().min(2, 'Enter the city').max(60, 'Use 60 characters or fewer');

export const PAN_ERROR = 'Enter a 10 character PAN, for example ABCTE1234F.';

/** PAN of the Trust: AAAAA9999A, upper case. Format only; no online lookup (brief Q15). */
export const panSchema = z
  .string()
  .transform((v) => v.trim().toUpperCase())
  .refine((v) => /^[A-Z]{5}\d{4}[A-Z]$/.test(v), PAN_ERROR);

/** Person name: 2 to 80 characters, letters, spaces and . ' - only. */
export const personNameSchema = z
  .string()
  .trim()
  .min(2, 'Enter the full name, at least 2 characters')
  .max(80, 'Use 80 characters or fewer')
  .regex(/^[\p{L}][\p{L} .'-]*$/u, 'Use letters, spaces and . \' - only');

export const STUDENT_COUNT_ERROR = 'Enter a whole number between 1 and 20,000.';
export const MAX_STUDENTS = 20_000;
export const studentCountSchema = z
  .number({ error: STUDENT_COUNT_ERROR })
  .int(STUDENT_COUNT_ERROR)
  .min(1, STUDENT_COUNT_ERROR)
  .max(MAX_STUDENTS, STUDENT_COUNT_ERROR);

export const BUS_COUNT_ERROR = 'Enter a whole number between 1 and 200.';
export const busCountSchema = z
  .number({ error: BUS_COUNT_ERROR })
  .int(BUS_COUNT_ERROR)
  .min(1, BUS_COUNT_ERROR)
  .max(200, BUS_COUNT_ERROR);

export const OWNER_EMAIL_ERROR = 'Enter a valid email, for example owner@demo-trust.example.';
export const ownerEmailSchema = z.string().trim().email(OWNER_EMAIL_ERROR);

/** Everything the onboarding wizard collects, checked again when the organization is created. The plan is chosen later, per school (flow 4). */
export const onboardingDataSchema = z.object({
  trustName: trustNameSchema,
  city: citySchema,
  pan: panSchema,
  ownerName: personNameSchema,
  ownerEmail: ownerEmailSchema,
});

/* ---------- Billing: what a school's order is made of (flow 4) ---------- */

export const COUPON_CODE_ERROR = 'Use letters and digits only, up to 20 characters';

export const orderSchema = z.object({
  planKey: z.string().min(1, 'Choose a plan'),
  students: studentCountSchema,
  addOns: z
    .array(z.object({ key: z.string(), quantity: z.number().int('Enter a whole number').min(1, 'Enter at least 1').max(500, 'Enter 500 or fewer') }))
    .max(10)
    .default([]),
  couponCode: z
    .string()
    .trim()
    .max(20, COUPON_CODE_ERROR)
    .regex(/^[A-Za-z0-9]*$/, COUPON_CODE_ERROR)
    .optional(),
});

export const schoolPlanChoiceSchema = orderSchema.extend({ startTrial: z.boolean() });

export const quoteRequestSchema = orderSchema.extend({ schoolId: z.string().optional() });

export const payRequestSchema = orderSchema.extend({
  method: z.enum(['upi', 'card', 'netbanking'], { error: 'Choose how you will pay' }),
  demoOutcome: z.enum(['success', 'failed']).optional(),
});

export const enterpriseRequestSchema = z.object({
  schoolName: z.string().trim().min(1, 'Enter the school name').max(120, 'Use 120 characters or fewer'),
  students: studentCountSchema,
  contactName: personNameSchema,
  mobile: mobileSchema,
  note: z.string().trim().max(500, 'Use 500 characters or fewer'),
});

/* ---------- Trust setup and people (flow 3) ---------- */

export const TRUST_PAN_ERROR = 'PAN must be 5 letters, 4 digits, 1 letter';
export const GSTIN_ERROR = 'Enter a 15 character GSTIN';
export const PIN_ERROR = 'PIN code must be 6 digits';
export const MEMBER_MOBILE_ERROR = 'Enter a valid 10-digit Indian mobile number';
export const BRANCH_ERROR = 'Pick at least one branch';

const blankOr = (check: (v: string) => boolean, message: string) =>
  z.string().trim().refine((v) => v === '' || check(v), message);

const isEmail = (v: string) => z.string().email().safeParse(v).success;
const isUrl = (v: string) => /^https?:\/\/[^\s.]+\.[^\s]+$/i.test(v);

export const gstinOk = (v: string) => /^\d{2}[0-9A-Z]{13}$/.test(v.trim().toUpperCase());

/** Edit Trust profile (screen 3). Name, city and PAN are the values from sign-up, corrected here. */
export const trustProfileSchema = z
  .object({
    registeredAs: z.enum(['trust', 'society', 'section8'], { error: 'Choose how the Trust is registered' }),
    legalName: z.string().trim().min(1, 'Enter the Trust name').max(120, 'Use 120 characters or fewer'),
    registrationNo: z.string().trim().min(1, 'Enter the registration number').max(40, 'Use 40 characters or fewer'),
    registrationDate: blankOr((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v).getTime() <= Date.now(), 'The registration date cannot be in the future'),
    pan: z
      .string()
      .transform((v) => v.trim().toUpperCase())
      .refine((v) => /^[A-Z]{5}\d{4}[A-Z]$/.test(v), TRUST_PAN_ERROR),
    twelveAB: z.string().trim().max(40, 'Use 40 characters or fewer'),
    eightyG: z.string().trim().max(40, 'Use 40 characters or fewer'),
    gstRegistered: z.boolean({ error: 'Choose Yes or No' }),
    gstin: z.string().trim(),
    address: z.string().trim().min(1, 'Enter the address').max(200, 'Use 200 characters or fewer'),
    city: citySchema,
    district: z.string().trim().max(60, 'Use 60 characters or fewer'),
    pin: z.string().trim().regex(/^\d{6}$/, PIN_ERROR),
    state: z.string().trim().min(1, 'Choose the state'),
    officialEmail: blankOr(isEmail, 'Enter a valid email address'),
    phone: blankOr((v) => /^[\d +()-]{8,15}$/.test(v), 'Enter a valid phone number'),
    website: blankOr(isUrl, 'Enter a web address starting with https://'),
    language: z.enum(['en', 'gu', 'hi']),
    timezone: z.enum(['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore']),
    logoName: z.string().trim().max(120),
  })
  .superRefine((v, ctx) => {
    if (v.gstRegistered && !gstinOk(v.gstin)) ctx.addIssue({ code: 'custom', path: ['gstin'], message: GSTIN_ERROR });
  });

const memberName = z
  .string()
  .trim()
  .min(2, 'Enter the full name')
  .max(80, 'Use 80 characters or fewer')
  .regex(/^[\p{L}][\p{L} .'-]*$/u, 'Use letters, spaces and . \' - only');

const memberMobile = z
  .string()
  .transform(normalizeMobile)
  .refine((v) => /^[6-9]\d{9}$/.test(v), MEMBER_MOBILE_ERROR);

const governanceRole = z.enum(['Chairman', 'Managing Trustee', 'Trustee', 'Secretary', 'Treasurer', 'MD / Director', 'CEO'], {
  error: 'Choose a role',
});

const branchAccess = z.union([z.literal('all'), z.array(z.string()).min(1, BRANCH_ERROR)], { error: BRANCH_ERROR });

export const inviteMemberSchema = z.object({
  name: memberName,
  mobile: memberMobile,
  email: blankOr(isEmail, 'Enter a valid email address').optional(),
  governanceRole,
  level: z.enum(['Full access', 'Approver', 'View only'], { error: 'Choose an access level' }),
  branchAccess,
});

export const editMemberSchema = z.object({
  email: blankOr(isEmail, 'Enter a valid email address').optional(),
  governanceRole,
  level: z.enum(['Owner', 'Full access', 'Approver', 'View only'], { error: 'Choose an access level' }),
  branchAccess,
});

export const uploadDocumentSchema = z.object({
  typeKey: z.string().min(1),
  fileName: z.string().min(1, 'Choose a file'),
  size: z.number().int().min(0),
  consent: z.boolean(),
});

/* ---------- School setup (flow 4) ---------- */

const classKeyEnum = z.enum(CLASS_KEYS, { error: 'Choose a class' });

export const classRangeSchema = z.object({
  from: classKeyEnum,
  to: classKeyEnum,
  board: z.enum(BOARDS, { error: 'Choose a board' }),
  medium: z.enum(MEDIUMS, { error: 'Choose a medium' }),
});

const upperCode = (max: number, message: string) =>
  z
    .string()
    .transform((v) => v.trim().toUpperCase())
    .refine((v) => v === '' || /^[A-Z0-9][A-Z0-9/ -]*$/.test(v), message)
    .refine((v) => v.length <= max, `Use ${max} characters or fewer`);

/** Every field the wizard and the Edit drawer collect (screens 2 to 5 and 7). */
export const schoolDetailsObject = z.object({
  name: z.string().trim().min(3, 'Enter the school name').max(80, 'Use 80 characters or fewer'),
  code: z
    .string()
    .transform((v) => v.trim().toUpperCase())
    .refine(shortCodeOk, SHORT_CODE_ERROR),
  city: z.string().trim().min(1, 'Enter the city').max(60, 'Use 60 characters or fewer'),
  address: z.string().trim().max(200, 'Use 200 characters or fewer'),
  district: z.string().trim().max(60, 'Use 60 characters or fewer'),
  state: z.string().trim().max(40, 'Use 40 characters or fewer'),
  pin: blankOr((v) => /^\d{6}$/.test(v), PIN_ERROR),
  phone: blankOr((v) => /^[\d +()-]{8,15}$/.test(v), 'Enter a valid phone number'),
  email: blankOr(isEmail, 'Enter a valid email address'),
  logoName: z.string().trim().max(120),
  ranges: z.array(classRangeSchema),
  management: z.enum(MANAGEMENT_TYPES, { error: 'Choose the management type' }),
  campus: z.enum(CAMPUS_TYPES, { error: 'Choose the campus type' }),
  intake: z.enum(INTAKE_TYPES, { error: 'Choose who the school admits' }),
  udise: blankOr(udiseOk, UDISE_ERROR),
  affiliationNo: upperCode(20, 'Use letters, digits, / and - only'),
  schoolCode: upperCode(20, 'Use letters, digits, / and - only'),
  recognitionNo: z.string().trim().max(40, 'Use 40 characters or fewer'),
  recognitionDate: blankOr((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v).getTime() <= Date.now(), 'Date cannot be in the future'),
});

type DetailsValues = z.infer<typeof schoolDetailsObject>;

/** Reports the row messages of checkRanges on the right rows ("ranges.1"), or on "ranges" for the list. */
function refineRanges(v: { ranges: DetailsValues['ranges'] }, ctx: z.RefinementCtx): void {
  const check = checkRanges(v.ranges);
  if (check.general) ctx.addIssue({ code: 'custom', path: ['ranges'], message: check.general });
  check.rows.forEach((message, i) => {
    if (message) ctx.addIssue({ code: 'custom', path: ['ranges', i], message });
  });
}

export const schoolBasicsSchema = schoolDetailsObject.pick({ name: true, code: true, city: true, address: true, district: true, state: true, pin: true, phone: true, email: true, logoName: true });
export const schoolProfileSchema = schoolDetailsObject.pick({ ranges: true, management: true, campus: true, intake: true }).superRefine(refineRanges);
export const schoolIdentifiersSchema = schoolDetailsObject.pick({ udise: true, affiliationNo: true, schoolCode: true, recognitionNo: true, recognitionDate: true });
export const schoolContactSchema = schoolDetailsObject.pick({ address: true, district: true, state: true, pin: true, phone: true, email: true });

export const schoolDetailsSchema = schoolDetailsObject.superRefine(refineRanges);
export const createSchoolSchema = schoolDetailsObject
  .extend({ yearStartMonth: z.number().int().min(1).max(12), billing: schoolPlanChoiceSchema })
  .superRefine(refineRanges);

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** School settings (screen 8): working days, timings, year start and number formats. */
export const schoolSettingsObject = z.object({
  workingDays: z.array(z.enum(WEEK_DAYS)).min(1, 'Keep at least one day'),
  startTime: z.string().regex(TIME, 'Enter a time'),
  endTime: z.string().regex(TIME, 'Enter a time'),
  yearStartMonth: z.number().int().min(1).max(12),
  admissionFormat: z.string().trim(),
  receiptPrefix: z
    .string()
    .transform((v) => v.trim().toUpperCase())
    .refine(receiptPrefixOk, RECEIPT_PREFIX_ERROR),
  receiptStart: z.number({ error: RECEIPT_START_ERROR }).refine(receiptStartOk, RECEIPT_START_ERROR),
  employeePrefix: z
    .string()
    .transform((v) => v.trim().toUpperCase())
    .refine(employeePrefixOk, EMPLOYEE_PREFIX_ERROR),
});

export const schoolTimingsSchema = schoolSettingsObject.pick({ workingDays: true, startTime: true, endTime: true }).superRefine((v, ctx) => {
  if (v.endTime <= v.startTime) ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'Must be after start time' });
});

export const schoolSettingsSchema = schoolSettingsObject.superRefine((v, ctx) => {
  if (v.endTime <= v.startTime) ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'Must be after start time' });
  const problem = admissionFormatProblem(v.admissionFormat);
  if (problem) ctx.addIssue({ code: 'custom', path: ['admissionFormat'], message: problem });
});

const personOrStaff = {
  mode: z.enum(['existing', 'new'], { error: 'Choose one' }),
  staffId: z.string().trim(),
  name: z.string().trim(),
  mobile: z.string(),
};

function refinePerson(v: { mode: 'existing' | 'new'; staffId: string; name: string; mobile: string }, ctx: z.RefinementCtx): void {
  if (v.mode === 'existing') {
    if (!v.staffId) ctx.addIssue({ code: 'custom', path: ['staffId'], message: 'Choose a staff member' });
    return;
  }
  const name = memberName.safeParse(v.name);
  if (!name.success) ctx.addIssue({ code: 'custom', path: ['name'], message: v.name.trim() === '' ? 'Enter the full name' : (name.error.issues[0]?.message ?? 'Enter the full name') });
  if (!memberMobile.safeParse(v.mobile).success) ctx.addIssue({ code: 'custom', path: ['mobile'], message: 'Enter a valid mobile' });
}

export const effectiveDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick today or a later date');

export const assignPrincipalSchema = z.object({ ...personOrStaff, effectiveDate: effectiveDateSchema }).superRefine((v, ctx) => refinePerson(v, ctx));

export const addLeaderSchema = z
  .object({
    ...personOrStaff,
    role: z.enum(LEADER_ROLES, { error: 'Choose a role' }),
    scope: z.enum(['whole', 'pre_primary', 'primary', 'middle_secondary', 'senior_secondary', 'custom'], { error: 'Choose a scope' }),
    scopeFrom: classKeyEnum.optional(),
    scopeTo: classKeyEnum.optional(),
  })
  .superRefine((v, ctx) => {
    refinePerson(v, ctx);
    if (v.scope === 'custom' && (!v.scopeFrom || !v.scopeTo)) ctx.addIssue({ code: 'custom', path: ['scopeFrom'], message: SCOPE_RANGE_ERROR });
  });
