import { z } from 'zod';
import { DECISIONS, INTERACTION_MODES, INTERACTION_RESULTS, OFFER_DAYS_MAX, OFFER_DAYS_MIN, OFFER_LANGUAGES, OFFER_MAX_AMOUNT, PAY_MODES, QUOTAS, REASON_MIN, REG_FEE_MODES } from '@/domain/admissions';
import { CLASS_KEYS } from '@/domain/school';
import { NAME_MAX, STUDENT_GENDERS } from '@/domain/students';
import { MOBILE_ERROR, normalizeMobile } from './validation';
import { dobSchema, realDate, REQUIRED } from './validationStudents';

/**
 * Flow 10 (D) rules for forms and for the mock server: the same schemas on both sides.
 * Brief: docs/flows/10-enquiry-registration-admission/0-requirements.md sections 3 and 4.
 */

const NAME_RE = /^[\p{L}][\p{L} .'-]*$/u;
const text = (max: number, message = REQUIRED) => z.string().trim().min(1, message).max(max, `Use ${max} characters or fewer`);
const optionalText = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer`).optional();
const personName = (max: number, message = REQUIRED) => text(max, message).regex(NAME_RE, "Use letters, spaces and . ' - only");
const mobile = z
  .string()
  .transform(normalizeMobile)
  .refine((v) => /^[6-9]\d{9}$/.test(v), MOBILE_ERROR);
const reason = (what = 'a reason') => z.string().trim().min(REASON_MIN, `Write ${what} of at least ${REASON_MIN} characters`).max(300, 'Use 300 characters or fewer');

export const REASON_TOO_SHORT = `Write at least ${REASON_MIN} characters`;

const person = z.object({ name: personName(100), mobile, occupation: optionalText(60) });
const guardian = z.object({ name: personName(100), mobile, relation: optionalText(30) });

const address = z.object({
  line1: text(100),
  area: optionalText(60),
  city: text(60),
  state: text(60),
  pin: z.string().trim().regex(/^\d{6}$/, 'PIN has 6 digits'),
});

const registerBase = z.object({
  firstName: personName(NAME_MAX),
  middleName: z
    .string()
    .trim()
    .max(NAME_MAX, `Use ${NAME_MAX} characters or fewer`)
    .refine((v) => v === '' || NAME_RE.test(v), "Use letters, spaces and . ' - only")
    .optional(),
  lastName: personName(NAME_MAX),
  gender: z.enum(STUDENT_GENDERS, { error: REQUIRED }),
  dob: dobSchema,
  classKey: z.enum(CLASS_KEYS, { error: REQUIRED }),
  previousSchool: z.object({ name: text(100), classKey: optionalText(20), tcNo: optionalText(30) }).optional(),
  father: person.optional(),
  mother: person.optional(),
  guardian: guardian.optional(),
  address,
  source: optionalText(60),
  extras: z.record(z.string(), z.string().max(100)).optional(),
  extrasConsent: z.boolean().optional(),
});

export const NEED_A_PARENT = 'Add the father or a guardian with a mobile number';

/** At least the father or a guardian (name and mobile) must be given. */
function needParent(v: { father?: unknown; guardian?: unknown }, ctx: z.RefinementCtx): void {
  if (!v.father && !v.guardian) ctx.addIssue({ code: 'custom', path: ['father', 'name'], message: NEED_A_PARENT });
}

export const registerSchema = registerBase
  .extend({
    enquiryId: z.string().optional(),
    quota: z.enum(QUOTAS, { error: REQUIRED }),
    ageRelaxationReason: optionalText(300),
    fee: z.object({ mode: z.enum(REG_FEE_MODES, { error: REQUIRED }), reference: optionalText(40) }).optional(),
  })
  .superRefine(needParent);

export const publicRegisterSchema = registerBase
  .extend({
    challengeId: z.string().min(1, 'Verify the mobile number first'),
    otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
  })
  .superRefine(needParent);

export const docUploadSchema = z.object({
  fileName: z.string().trim().min(1, 'Choose a file').max(150, 'The file name is too long'),
  size: z.number().int().min(1, 'Choose a file'),
});

export const docRejectSchema = z.object({ reason: reason('a reason') });

export const scheduleSchema = z.object({
  date: z.string().refine((v) => realDate(v), 'Enter a real date'),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time, for example 10:30'),
  mode: z.enum(INTERACTION_MODES, { error: REQUIRED }),
});

export const resultSchema = z.object({
  result: z.enum(INTERACTION_RESULTS, { error: REQUIRED }),
  remarks: optionalText(300),
});

export const OFFER_DAYS_ERROR = `Enter a whole number of days from ${OFFER_DAYS_MIN} to ${OFFER_DAYS_MAX}`;
const offerDays = z.number({ error: OFFER_DAYS_ERROR }).int(OFFER_DAYS_ERROR).min(OFFER_DAYS_MIN, OFFER_DAYS_ERROR).max(OFFER_DAYS_MAX, OFFER_DAYS_ERROR);
export const OFFER_AMOUNT_ERROR = `Enter an amount from 0 to ${OFFER_MAX_AMOUNT.toLocaleString('en-IN')}`;

export const offerTermsSchema = z.object({
  days: offerDays,
  amount: z.number({ error: OFFER_AMOUNT_ERROR }).int(OFFER_AMOUNT_ERROR).min(0, OFFER_AMOUNT_ERROR).max(OFFER_MAX_AMOUNT, OFFER_AMOUNT_ERROR),
  language: z.enum(OFFER_LANGUAGES, { error: REQUIRED }),
});

export const decisionSchema = z.object({
  kind: z.enum(DECISIONS, { error: REQUIRED }),
  note: optionalText(300),
  offer: offerTermsSchema.optional(),
  relaxation: z.enum(['granted', 'refused']).optional(),
});

export const sendOfferSchema = offerTermsSchema.extend({ note: optionalText(300) });
export const extendOfferSchema = z.object({ days: offerDays });

export const feeSchema = z.object({
  mode: z.enum(PAY_MODES, { error: REQUIRED }),
  reference: optionalText(40),
  date: z.string().refine((v) => realDate(v), 'Enter a real date').optional(),
});

export const confirmSchema = z.object({ divisionId: z.string().min(1, 'Choose a division'), fee: feeSchema.optional() });

export const withdrawSchema = z.object({ reason: reason('a reason') });

export const REFERENCE_NEEDED = 'Enter the reference of the payment';
