import { z } from 'zod';
import {
  ADMISSION_DOC_TYPES,
  ENQUIRY_SOURCES,
  EXTRA_FIELDS,
  LINK_TAG_ERROR,
  LINK_TAG_PATTERN,
  LOST_REASONS,
  OFFER_DAYS_MAX,
  OFFER_DAYS_MIN,
} from '@/domain/admissions';
import {
  DESK_CHANNELS,
  ENQUIRY_NOTE_MAX,
  FOLLOW_UP_PAST,
  FOLLOW_UP_REQUIRED,
  LOST_REASON_REQUIRED,
  NAME_MAX,
  PARENT_NAME_MAX,
  RTE_ROUND_MAX,
  isVisitSlot,
} from '@/domain/enquiries';
import { CLASS_KEYS } from '@/domain/school';
import { STUDENT_GENDERS } from '@/domain/students';
import { MOBILE_ERROR, normalizeMobile } from './validation';
import { dobSchema, istToday, realDate, REQUIRED } from './validationStudents';

/**
 * Flow 10 rules for forms and for the mock server (the same schemas, as for the earlier flows).
 * Brief: docs/flows/10-enquiry-registration-admission/0-requirements.md sections 3 and 4.
 */

const NAME_RE = /^[\p{L}][\p{L} .'-]*$/u;
const nameField = (max: number) =>
  z
    .string({ error: REQUIRED })
    .trim()
    .min(1, REQUIRED)
    .max(max, `Use ${max} characters or fewer`)
    .regex(NAME_RE, "Use letters, spaces and . ' - only");
const optionalNote = z.string().trim().max(ENQUIRY_NOTE_MAX, `Use ${ENQUIRY_NOTE_MAX} characters or fewer`).optional();
const mobileField = z
  .string({ error: REQUIRED })
  .transform(normalizeMobile)
  .refine((v) => /^[6-9]\d{9}$/.test(v), MOBILE_ERROR);
const classKeyField = z.enum(CLASS_KEYS, { error: 'Choose a class' });
const optionalClass = z.union([z.literal(''), classKeyField]).optional();
const optionalDob = z.union([z.literal(''), dobSchema]).optional();
const optionalGender = z.union([z.literal(''), z.enum(STUDENT_GENDERS)]).optional();

/** A date field that must be a real day today or later. */
const futureDate = (required: string) =>
  z
    .string()
    .min(1, required)
    .refine((v) => realDate(v), 'Enter a real date')
    .refine((v) => !realDate(v) || v >= istToday(), FOLLOW_UP_PAST);

/* ---------- enquiry (screen 2) ---------- */

export const addEnquirySchema = z
  .object({
    firstName: nameField(NAME_MAX),
    lastName: nameField(NAME_MAX),
    gender: optionalGender,
    dob: optionalDob,
    classKey: optionalClass,
    parentName: nameField(PARENT_NAME_MAX),
    mobile: mobileField,
    channel: z.enum(DESK_CHANNELS, { error: REQUIRED }),
    source: z.enum(ENQUIRY_SOURCES, { error: REQUIRED }),
    referredBy: z.string().trim().max(PARENT_NAME_MAX, `Use ${PARENT_NAME_MAX} characters or fewer`).optional(),
    note: optionalNote,
    nextFollowUp: futureDate(FOLLOW_UP_REQUIRED),
    ownerStaffId: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.source === 'Parent referral' && !(v.referredBy ?? '').trim()) ctx.addIssue({ code: 'custom', path: ['referredBy'], message: REQUIRED });
  });
export type AddEnquiryInput = z.input<typeof addEnquirySchema>;

/** A parent's own enquiry: the same child and parent fields, a consent tick and the link tag. */
export const CONSENT_LINE = 'I agree to be contacted by the school about admission.';
export const publicEnquirySchema = z
  .object({
    firstName: nameField(NAME_MAX),
    lastName: nameField(NAME_MAX),
    dob: optionalDob,
    classKey: classKeyField,
    parentName: nameField(PARENT_NAME_MAX),
    mobile: mobileField,
    source: z.enum(ENQUIRY_SOURCES, { error: REQUIRED }),
    referredBy: z.string().trim().max(PARENT_NAME_MAX, `Use ${PARENT_NAME_MAX} characters or fewer`).optional(),
    consent: z.literal(true, { error: 'Tick this to continue' }),
    tag: z.string().trim().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.source === 'Parent referral' && !(v.referredBy ?? '').trim()) ctx.addIssue({ code: 'custom', path: ['referredBy'], message: REQUIRED });
  });
export type PublicEnquiryInput = z.input<typeof publicEnquirySchema>;

export const otpCodeSchema = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code');
export const publicSubmitSchema = z.object({ challengeId: z.string().min(1), otp: otpCodeSchema });

/* ---------- follow-up, lost, visit (screens 3 and 4) ---------- */

export const followUpSchema = z.object({
  note: z.string().trim().min(1, REQUIRED).max(ENQUIRY_NOTE_MAX, `Use ${ENQUIRY_NOTE_MAX} characters or fewer`),
  stage: z.string().optional(),
  nextFollowUp: z.string().optional(),
});

export const lostSchema = z
  .object({
    reason: z.enum(LOST_REASONS, { error: LOST_REASON_REQUIRED }),
    note: optionalNote,
  })
  .superRefine((v, ctx) => {
    if (v.reason === 'Other' && !(v.note ?? '').trim()) ctx.addIssue({ code: 'custom', path: ['note'], message: 'Add a short note' });
  });

export const visitSchema = z.object({
  date: z.string().min(1, REQUIRED).refine((v) => realDate(v), 'Enter a real date').refine((v) => !realDate(v) || v >= istToday(), 'Choose today or a later day'),
  slot: z.string().min(1, REQUIRED).refine(isVisitSlot, 'Choose a time slot'),
  hostStaffId: z.string().min(1, REQUIRED),
  note: optionalNote,
  confirmOverLimit: z.boolean().optional(),
});

export const visitStatusSchema = z.object({ status: z.enum(['visited', 'no_show', 'cancelled'], { error: 'Choose a status' }) });

export const reassignSchema = z.object({
  enquiryIds: z.array(z.string()).min(1, 'Select at least one enquiry').max(200, 'Select 200 enquiries or fewer'),
  ownerStaffId: z.string().min(1, 'Choose who takes over'),
});

export const linkTagSchema = z.string().trim().refine((v) => v === '' || LINK_TAG_PATTERN.test(v), LINK_TAG_ERROR);

/* ---------- registration fee receipts (screen 8) ---------- */

export const CANCEL_REASON_MIN = 5;
export const cancelRequestSchema = z.object({
  reason: z.string().trim().min(CANCEL_REASON_MIN, `Give a reason of at least ${CANCEL_REASON_MIN} characters`).max(200, 'Use 200 characters or fewer'),
});
export const cancelDecisionSchema = z.object({ approve: z.boolean(), note: z.string().trim().max(200, 'Use 200 characters or fewer').optional() });

/* ---------- RTE import (screen 15) ---------- */

export const rteCheckSchema = z.object({
  fileName: z.string().trim().min(1, 'Choose a file').max(200, 'The file name is too long'),
  round: z.number().int('Use a whole number').min(1, 'Round starts at 1').max(RTE_ROUND_MAX, `Round is at most ${RTE_ROUND_MAX}`),
  headers: z.array(z.string()).min(1, 'The first row must have the column headings.').max(60, 'The file has too many columns'),
  rows: z.array(z.array(z.string())).max(5000, 'Use 500 rows or fewer.'),
  mapping: z.record(z.string(), z.number().int().min(0).nullable()),
});

/* ---------- admission settings (screen 16) ---------- */

export const YEAR_REQUIRED = 'Choose the academic year you are admitting for';
export const OFFER_DAYS_ERROR = `Enter whole days from ${OFFER_DAYS_MIN} to ${OFFER_DAYS_MAX}`;
export const RTE_PERCENT_ERROR = 'Enter a number from 0 to 100';

const wholeNumber = (min: number, max: number, message: string) =>
  z.number({ error: message }).int(message).min(min, message).max(max, message);

const docRuleSchema = z.object({
  type: z.enum(ADMISSION_DOC_TYPES),
  enabled: z.boolean(),
  mandatory: z.boolean(),
  classKeys: z.union([z.literal('all'), z.array(z.enum(CLASS_KEYS)).min(1, 'Choose at least one class')]),
});

export const admissionSettingsSchema = z.object({
  yearId: z.string({ error: YEAR_REQUIRED }).min(1, YEAR_REQUIRED),
  open: z.boolean(),
  cutoffDate: z.string().min(1, 'Enter the cut-off date').refine((v) => realDate(v), 'Enter a real date'),
  minAge: z.record(z.string(), wholeNumber(1, 18, 'Enter whole years from 1 to 18')),
  registrationFee: wholeNumber(0, 100000, 'Enter rupees from 0 to 1,00,000'),
  offerDays: wholeNumber(OFFER_DAYS_MIN, OFFER_DAYS_MAX, OFFER_DAYS_ERROR),
  interactionFromClass: z.enum(CLASS_KEYS).nullable(),
  rteClass: z.enum(CLASS_KEYS).nullable(),
  rtePercent: z.number({ error: RTE_PERCENT_ERROR }).min(0, RTE_PERCENT_ERROR).max(100, RTE_PERCENT_ERROR),
  managementLimit: z.record(z.string(), wholeNumber(0, 500, 'Enter seats from 0 to 500')),
  docRules: z.array(docRuleSchema),
  extras: z.array(z.enum(EXTRA_FIELDS)),
  visitSlotLimit: wholeNumber(1, 50, 'Enter a number from 1 to 50'),
  escalationDays: wholeNumber(1, 30, 'Enter days from 1 to 30'),
});
export type AdmissionSettingsInput = z.input<typeof admissionSettingsSchema>;
