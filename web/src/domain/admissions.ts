import { classIndex, type ClassKey } from './school';

/**
 * Flow 10 rules: enquiries, registration, admission, waitlist, offers and RTE.
 * Pure data and functions: the screens and the mock server use the same ones.
 * Brief: docs/flows/10-enquiry-registration-admission/0-requirements.md
 */

/* ---------- enquiries (brief 3) ---------- */

export const ENQUIRY_CHANNELS = ['Walk-in', 'Phone', 'QR', 'Website'] as const;
export type EnquiryChannel = (typeof ENQUIRY_CHANNELS)[number];
export const ENQUIRY_SOURCES = ['Walk-in', 'Website form', 'QR at reception', 'Parent referral', 'Newspaper ad', 'Hoarding', 'Instagram / Facebook', 'Google search'] as const;
export type EnquirySource = (typeof ENQUIRY_SOURCES)[number];

export const ENQUIRY_STAGES = ['new', 'contacted', 'visit_scheduled', 'visited', 'registered', 'lost'] as const;
export type EnquiryStage = (typeof ENQUIRY_STAGES)[number];
export const ENQUIRY_STAGE_LABELS: Record<EnquiryStage, string> = {
  new: 'New',
  contacted: 'Contacted',
  visit_scheduled: 'Visit scheduled',
  visited: 'Visited',
  registered: 'Registered',
  lost: 'Lost',
};
/** Stages a person may pick by hand. Registered is set only by a completed registration (BR-14-04); Lost has its own button. */
export const MANUAL_ENQUIRY_STAGES = ['new', 'contacted', 'visit_scheduled', 'visited'] as const satisfies readonly EnquiryStage[];

export const LOST_REASONS = ['Joined another school', 'Fees are too high', 'Too far from home', 'Not interested now', 'Class or board not offered', 'Could not be reached', 'Other'] as const;

export const VISIT_STATUSES = ['booked', 'visited', 'no_show', 'cancelled'] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];
export const VISIT_STATUS_LABELS: Record<VisitStatus, string> = { booked: 'Booked', visited: 'Visited', no_show: 'No show', cancelled: 'Cancelled' };
/** The time slots of a campus visit. The limit per slot is set in Admission settings (suggested 4). */
export const VISIT_SLOTS = ['10:00', '11:00', '12:00', '15:00', '16:00'] as const;
export const DEFAULT_SLOT_LIMIT = 4;
export const DEFAULT_ESCALATION_DAYS = 3;

/** ENQ/26/0007 */
export const enquiryNumber = (yy: number, n: number): string => `ENQ/${String(yy % 100).padStart(2, '0')}/${String(n).padStart(4, '0')}`;
/** APP/26/0007 */
export const applicationNumber = (yy: number, n: number): string => `APP/${String(yy % 100).padStart(2, '0')}/${String(n).padStart(4, '0')}`;

/** Tag added to the public link, e.g. hoarding (screen 5). */
export const LINK_TAG_PATTERN = /^[A-Za-z0-9-]{1,30}$/;
export const LINK_TAG_ERROR = 'Use letters, digits and dashes only';

/* ---------- application, stages, quota (brief 3, 4) ---------- */

export const QUOTAS = ['general', 'management', 'rte'] as const;
export type Quota = (typeof QUOTAS)[number];
export const QUOTA_LABELS: Record<Quota, string> = { general: 'General', management: 'Management', rte: 'RTE' };

export const APPLICATION_STAGES = ['registered', 'documents_verified', 'interaction', 'awaiting_principal', 'awaiting_trustee', 'offer_sent', 'waitlisted', 'admitted', 'rejected', 'withdrawn', 'expired'] as const;
export type ApplicationStage = (typeof APPLICATION_STAGES)[number];
export const APPLICATION_STAGE_LABELS: Record<ApplicationStage, string> = {
  registered: 'Registered',
  documents_verified: 'Documents verified',
  interaction: 'Interaction',
  awaiting_principal: 'Awaiting Principal',
  awaiting_trustee: 'Awaiting Trustee',
  offer_sent: 'Offer sent',
  waitlisted: 'Waitlisted',
  admitted: 'Admitted',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
  expired: 'Expired',
};
/** Stages that still hold a place in the pipeline (not closed). */
export const OPEN_STAGES: readonly ApplicationStage[] = ['registered', 'documents_verified', 'interaction', 'awaiting_principal', 'awaiting_trustee', 'offer_sent', 'waitlisted'];
export const CLOSED_STAGES: readonly ApplicationStage[] = ['admitted', 'rejected', 'withdrawn', 'expired'];
export const isOpenStage = (s: ApplicationStage): boolean => OPEN_STAGES.includes(s);

export const PAY_MODES = ['UPI', 'Cash', 'Card', 'Cheque', 'Bank transfer'] as const;
export type PayMode = (typeof PAY_MODES)[number];
/** A reference (transaction or cheque number) is needed for every mode except Cash. */
export const payNeedsReference = (m: PayMode): boolean => m !== 'Cash';
/** The registration fee desk modes (brief 3). */
export const REG_FEE_MODES = ['UPI', 'Cash', 'Card'] as const;

export const INTERACTION_MODES = ['In person', 'Phone', 'Video'] as const;
export const INTERACTION_RESULTS = ['Suitable', 'Not suitable', 'Needs another round'] as const;
export type InteractionResult = (typeof INTERACTION_RESULTS)[number];

export const DECISIONS = ['approve', 'waitlist', 'reject'] as const;
export type DecisionKind = (typeof DECISIONS)[number];

export const OFFER_STATUSES = ['active', 'accepted', 'expired', 'withdrawn'] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];
export const OFFER_DAYS_MIN = 1;
export const OFFER_DAYS_MAX = 60;
export const DEFAULT_OFFER_DAYS = 7;
export const OFFER_LANGUAGES = ['English', 'Gujarati'] as const;
export type OfferLanguage = (typeof OFFER_LANGUAGES)[number];
export const REASON_MIN = 5;

/* ---------- documents (brief 6) ---------- */

export const ADMISSION_DOC_TYPES = ['birth_certificate', 'passport_photo', 'previous_tc', 'report_card', 'address_proof', 'category_certificate', 'income_certificate', 'aadhaar_card'] as const;
export type AdmissionDocType = (typeof ADMISSION_DOC_TYPES)[number];
export const ADMISSION_DOC_LABELS: Record<AdmissionDocType, string> = {
  birth_certificate: 'Birth certificate',
  passport_photo: 'Passport photo',
  previous_tc: 'Previous school TC or LC',
  report_card: 'Last report card',
  address_proof: 'Address proof',
  category_certificate: 'Category certificate',
  income_certificate: 'Income certificate',
  aadhaar_card: 'Aadhaar card',
};
export const APP_DOC_STATUSES = ['missing', 'uploaded', 'verified', 'rejected'] as const;
export type AppDocStatus = (typeof APP_DOC_STATUSES)[number];
export const APP_DOC_STATUS_LABELS: Record<AppDocStatus, string> = { missing: 'Missing', uploaded: 'Uploaded', verified: 'Verified', rejected: 'Rejected' };

export interface AppDocFacts {
  previousSchool: boolean;
  /** SC, ST, OBC (any category the school collects). */
  category: boolean;
  rteOrEws: boolean;
  aadhaarConsent: boolean;
}

/**
 * The documents that apply to an application, with the mandatory flag from Admission settings.
 * Conditional ones (previous TC, report card, category and income certificate, Aadhaar) appear only when their fact is true.
 */
export function applicableDocs(rules: readonly DocRule[], classKey: ClassKey, f: AppDocFacts): { type: AdmissionDocType; mandatory: boolean }[] {
  const out: { type: AdmissionDocType; mandatory: boolean }[] = [];
  for (const type of ADMISSION_DOC_TYPES) {
    const rule = rules.find((r) => r.type === type);
    if (!rule || !rule.enabled) continue;
    if (rule.classKeys !== 'all' && !rule.classKeys.includes(classKey)) continue;
    if ((type === 'previous_tc' || type === 'report_card') && !f.previousSchool) continue;
    if (type === 'category_certificate' && !f.category) continue;
    if (type === 'income_certificate' && !f.rteOrEws) continue;
    if (type === 'aadhaar_card' && !f.aadhaarConsent) continue;
    out.push({ type, mandatory: rule.mandatory });
  }
  return out;
}

export interface DocRule {
  type: AdmissionDocType;
  enabled: boolean;
  mandatory: boolean;
  classKeys: 'all' | ClassKey[];
}

export const DEFAULT_DOC_RULES: DocRule[] = [
  { type: 'birth_certificate', enabled: true, mandatory: true, classKeys: 'all' },
  { type: 'passport_photo', enabled: true, mandatory: true, classKeys: 'all' },
  { type: 'previous_tc', enabled: true, mandatory: true, classKeys: 'all' },
  { type: 'report_card', enabled: true, mandatory: false, classKeys: 'all' },
  { type: 'address_proof', enabled: true, mandatory: true, classKeys: 'all' },
  { type: 'category_certificate', enabled: true, mandatory: true, classKeys: 'all' },
  { type: 'income_certificate', enabled: true, mandatory: true, classKeys: 'all' },
  { type: 'aadhaar_card', enabled: true, mandatory: false, classKeys: 'all' },
];

/* ---------- optional registration form extras (brief 3, user answer 3) ---------- */

export const EXTRA_FIELDS = ['category', 'religion', 'motherTongue', 'nationality', 'cwsn', 'bpl', 'medicalAlert', 'aadhaar', 'apaar'] as const;
export type ExtraField = (typeof EXTRA_FIELDS)[number];
export const EXTRA_FIELD_LABELS: Record<ExtraField, string> = {
  category: 'Category',
  religion: 'Religion',
  motherTongue: 'Mother tongue',
  nationality: 'Nationality',
  cwsn: 'Child with special needs (type)',
  bpl: 'Below poverty line',
  medicalAlert: 'Medical alert',
  aadhaar: 'Aadhaar (needs consent)',
  apaar: 'APAAR ID (needs consent)',
};
/** Extras that need the consent line before they are saved (same rule as Flow 9). */
export const CONSENT_EXTRAS: readonly ExtraField[] = ['category', 'religion', 'aadhaar', 'apaar'];

/* ---------- age check (BR-14-02, BR-14-05) ---------- */

/** Brief 4: default minimum age is the class number + 5 years; pre-primary 3, 4 and 5. Boards and states may differ, so it is a setting. */
export function defaultMinAge(classKey: ClassKey): number {
  if (classKey === 'nursery') return 3;
  if (classKey === 'jr_kg') return 4;
  if (classKey === 'sr_kg') return 5;
  return Number(classKey) + 5;
}
export const defaultMinAges = (keys: readonly ClassKey[]): Record<string, number> => Object.fromEntries(keys.map((k) => [k, defaultMinAge(k)]));
/** A child this many years older than the minimum is flagged "Above usual age" (a flag, not a block). */
export const ABOVE_USUAL_YEARS = 2;

export type AgeStatus = 'eligible' | 'below_minimum' | 'above_usual';
export const AGE_STATUS_LABELS: Record<AgeStatus, string> = { eligible: 'Eligible', below_minimum: 'Below minimum age', above_usual: 'Above usual age' };

/** Age in whole years and months on a day (both yyyy-mm-dd). */
export function ageOn(dob: string, day: string): { years: number; months: number } {
  const [by, bm, bd] = dob.split('-').map(Number) as [number, number, number];
  const [dy, dm, dd] = day.split('-').map(Number) as [number, number, number];
  let months = (dy - by) * 12 + (dm - bm) - (dd < bd ? 1 : 0);
  if (months < 0) months = 0;
  return { years: Math.floor(months / 12), months: months % 12 };
}

export interface AgeCheck {
  status: AgeStatus;
  years: number;
  months: number;
  minYears: number;
  /** "Age on 31 Mar 2027 is 4 y 2 m". The caller formats the date. */
  cutoff: string;
}

export function ageCheck(dob: string, classKey: ClassKey, cutoff: string, minAges: Record<string, number>): AgeCheck {
  const { years, months } = ageOn(dob, cutoff);
  const minYears = minAges[classKey] ?? defaultMinAge(classKey);
  const status: AgeStatus = years < minYears ? 'below_minimum' : years >= minYears + ABOVE_USUAL_YEARS ? 'above_usual' : 'eligible';
  return { status, years, months, minYears, cutoff };
}

/* ---------- seats (FR-15-02) ---------- */

export interface SeatFacts {
  capacity: number;
  /** Students of the class this year who continue: promoted from the class before, plus detained students of the class. */
  continuing: number;
  /** Admitted for this year already. */
  admitted: number;
  /** Offers that hold a seat now (Offer sent, not expired). */
  offersHeld: number;
  /** RTE seats reserved and not yet filled or offered. */
  rteReservedFree: number;
}

/** Seat availability = capacity minus continuing, admitted, offers held and unfilled RTE reserved seats. Never below 0. */
export const seatsFree = (f: SeatFacts): number => Math.max(0, f.capacity - f.continuing - f.admitted - f.offersHeld - f.rteReservedFree);

/** RTE seats of the entry class: percent of capacity, rounded down (screen 16). */
export const rteSeats = (capacity: number, percent: number): number => Math.floor((capacity * Math.max(0, Math.min(100, percent))) / 100);

export const RTE_PERCENT_DEFAULT = 25;

/** Is this class the RTE entry class of the school? */
export const isRteClass = (classKey: ClassKey, rteClass: ClassKey | null): boolean => !!rteClass && classIndex(classKey) === classIndex(rteClass);

/* ---------- RTE import (screen 15) ---------- */

export const RTE_IMPORT_FIELDS = [
  { key: 'firstName', label: 'Child first name', required: true, aliases: ['firstname', 'first', 'childname', 'studentname', 'name'] },
  { key: 'lastName', label: 'Surname', required: false, aliases: ['surname', 'lastname', 'familyname'] },
  { key: 'dob', label: 'Date of birth', required: true, aliases: ['dob', 'dateofbirth', 'birthdate'] },
  { key: 'gender', label: 'Gender', required: false, aliases: ['gender', 'sex'] },
  { key: 'parentName', label: 'Parent name', required: false, aliases: ['parentname', 'fathername', 'guardian', 'parent'] },
  { key: 'mobile', label: 'Parent mobile', required: false, aliases: ['mobile', 'phone', 'mobileno', 'contact', 'parentmobile'] },
  { key: 'category', label: 'Category', required: false, aliases: ['category', 'caste'] },
  { key: 'allotmentNo', label: 'Allotment number', required: false, aliases: ['allotmentno', 'allotmentnumber', 'applicationno', 'rteid'] },
] as const;
export type RteImportKey = (typeof RTE_IMPORT_FIELDS)[number]['key'];

/* ---------- registration, interaction, offer and confirm (Flow 10, desk and parent pages) ---------- */

/** Admission fee (advance) offered when no fee structure exists yet (Flow 11 brings it). RTE children pay nothing (BR-15-03). */
export const DEFAULT_ADVANCE = 10_000;
/** A parent is reminded when mandatory papers are still missing this many days after registering (notice only). */
export const DOC_REMINDER_DAYS = 3;
/** The parent is reminded when an offer has this many days or fewer left. */
export const OFFER_REMINDER_DAYS = 2;
export const OFFER_MAX_AMOUNT = 500_000;

/** The early stages in which papers are checked and the interaction is held. */
export const EARLY_STAGES: readonly ApplicationStage[] = ['registered', 'documents_verified', 'interaction'];
export const isEarlyStage = (s: ApplicationStage): boolean => EARLY_STAGES.includes(s);

/** Does the interaction apply? Not for RTE (BR-15-02), and only from the class set in Admission settings. */
export function interactionApplies(quota: Quota, classKey: ClassKey, fromClass: ClassKey | null): boolean {
  if (quota === 'rte' || !fromClass) return false;
  return classIndex(classKey) >= classIndex(fromClass);
}

export const DAY_MS = 86_400_000;

/** How the admission papers become the Flow 9 student papers on confirmation. Papers with no match stay on the application only. */
export const STUDENT_DOC_OF: Partial<Record<AdmissionDocType, 'birth_certificate' | 'passport_photo' | 'previous_tc' | 'aadhaar_card' | 'caste_certificate' | 'income_certificate'>> = {
  birth_certificate: 'birth_certificate',
  passport_photo: 'passport_photo',
  previous_tc: 'previous_tc',
  aadhaar_card: 'aadhaar_card',
  category_certificate: 'caste_certificate',
  income_certificate: 'income_certificate',
};

export const OFFER_LETTER_TERMS = 'The seat is held until the date above. After that it is offered to the next child.';
