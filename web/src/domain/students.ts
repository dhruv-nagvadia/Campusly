/**
 * Flow 9 rules: student records, families, consent, documents, corrections, roll numbers and import.
 * Pure data and functions: the screens and the mock server use the same ones.
 * Brief: docs/flows/9-student-records-import/0-requirements.md
 */

/* ---------- lists ---------- */

export const STUDENT_STATUSES = ['active', 'left', 'tc_issued', 'alumni', 'detained'] as const;
export type StudentStatus = (typeof STUDENT_STATUSES)[number];
export const STUDENT_STATUS_LABELS: Record<StudentStatus, string> = { active: 'Active', left: 'Left', tc_issued: 'TC issued', alumni: 'Alumni', detained: 'Detained' };
/** Set by hand in Change status. TC issued (flow 16) and Alumni (year end) are not offered. */
export const MANUAL_STATUSES = ['active', 'left', 'detained'] as const satisfies readonly StudentStatus[];

/** Brief 11.1: Male, Female, Other until the user confirms the list. */
export const STUDENT_GENDERS = ['male', 'female', 'other'] as const;
export type StudentGender = (typeof STUDENT_GENDERS)[number];
export const STUDENT_GENDER_LABELS: Record<StudentGender, string> = { male: 'Male', female: 'Female', other: 'Other' };

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'] as const;
export const CATEGORIES = ['General', 'OBC', 'SC', 'ST', 'EWS'] as const;
export type Category = (typeof CATEGORIES)[number];
export const RELIGIONS = ['Hindu', 'Muslim', 'Christian', 'Sikh', 'Jain', 'Buddhist', 'Parsi', 'Other'] as const;
export const MOTHER_TONGUES = ['Gujarati', 'Hindi', 'English', 'Marathi', 'Urdu', 'Sindhi', 'Punjabi', 'Bengali', 'Tamil', 'Telugu', 'Other'] as const;
/** UDISE+ disability types for children with special needs. */
export const CWSN_TYPES = ['Blindness', 'Low vision', 'Hearing impairment', 'Speech and language', 'Locomotor disability', 'Intellectual disability', 'Autism', 'Cerebral palsy', 'Multiple disabilities', 'Other'] as const;
export const INCOME_BANDS = ['Below 1 lakh', '1 to 2.5 lakh', '2.5 to 5 lakh', '5 to 10 lakh', 'Above 10 lakh'] as const;
export const EDUCATION_LEVELS = ['Below 10th', '10th pass', '12th pass', 'Graduate', 'Post graduate', 'Professional'] as const;
/** Brief 11.2: the SRS marks this list "to be confirmed". */
export const GUARDIAN_RELATIONS = ['Father', 'Mother', 'Guardian', 'Grandparent', 'Uncle / aunt'] as const;
export type GuardianRelation = (typeof GUARDIAN_RELATIONS)[number];
export const APAAR_STATUSES = ['generated', 'consent_pending', 'not_started'] as const;
export type ApaarStatus = (typeof APAAR_STATUSES)[number];
export const APAAR_STATUS_LABELS: Record<ApaarStatus, string> = { generated: 'Generated', consent_pending: 'Consent pending', not_started: 'Not started' };

export const MAX_GUARDIANS = 4;
export const MAX_PICKUP = 6;
export const NAME_MAX = 50;
export const GUARDIAN_NAME_MAX = 100;
export const PREVIOUS_SCHOOL_MAX = 100;
export const MEDICAL_ALERT_MAX = 100;
export const STUDENTS_PAGE_SIZE = 25;
/** Search starts from 3 letters (screen 1). */
export const SEARCH_MIN = 3;

/* ---------- identifiers ---------- */

export const aadhaarOk = (v: string): boolean => /^\d{12}$/.test(v.replace(/\s/g, ''));
export const penOk = (v: string): boolean => /^\d{11}$/.test(v.trim());
export const apaarOk = (v: string): boolean => /^\d{12}$/.test(v.replace(/\s/g, ''));
export const AADHAAR_ERROR = 'Aadhaar has 12 digits';
export const PEN_ERROR = 'PEN has 11 digits';
export const APAAR_ERROR = 'APAAR ID has 12 digits';
export const maskAadhaarLast4 = (last4: string | undefined): string => (last4 ? `XXXX XXXX ${last4}` : '');
export const digitsOnly = (v: string): string => v.replace(/\D/g, '');

/* ---------- names and dates ---------- */

export const fullName = (s: { firstName: string; middleName?: string | undefined; lastName: string }): string => [s.firstName, s.middleName, s.lastName].filter(Boolean).join(' ');

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function below100(n: number): string {
  if (n < 20) return ONES[n] ?? '';
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ''}`;
}

function yearWords(y: number): string {
  const hi = Math.floor(y / 100);
  const lo = y % 100;
  if (y >= 2000 && y < 2010) return `two thousand${lo ? ` ${ONES[lo]}` : ''}`;
  if (y >= 2010 && y < 2100) return `twenty ${below100(lo)}`.trim();
  return `${below100(hi)} ${lo ? below100(lo) : 'hundred'}`;
}

/** The date written out for certificates, e.g. "2014-08-17" gives "Seventeen August two thousand fourteen". */
export function dateInWords(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return '';
  const day = Number(m[3]);
  const month = MONTHS[Number(m[2]) - 1] ?? '';
  const words = `${below100(day)} ${month} ${yearWords(Number(m[1]))}`;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Whole years between a date of birth and a day. */
export function ageYears(dob: string, day: string): number {
  const [by, bm, bd] = dob.split('-').map(Number) as [number, number, number];
  const [dy, dm, dd] = day.split('-').map(Number) as [number, number, number];
  return dy - by - (dm < bm || (dm === bm && dd < bd) ? 1 : 0);
}

/* ---------- consent (brief 3.3, 9) ---------- */

export const CONSENT_PURPOSES = ['aadhaar', 'category', 'religion', 'apaar'] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];
export const CONSENT_PURPOSE_LABELS: Record<ConsentPurpose, string> = { aadhaar: 'Aadhaar number', category: 'Category', religion: 'Religion', apaar: 'APAAR ID' };
export const CONSENT_METHODS = ['signed_form', 'app'] as const;
export type ConsentMethod = (typeof CONSENT_METHODS)[number];
export const CONSENT_METHOD_LABELS: Record<ConsentMethod, string> = { signed_form: 'Signed form', app: 'In the Parent app' };
/** Wording text is a Trust text still to be written (brief 11.5); the version is stored with every consent. */
export const CONSENT_WORDING_VERSION = '1.0 (draft)';
/** Which student field each consent purpose protects. */
export const CONSENT_FIELD: Record<ConsentPurpose, 'aadhaarLast4' | 'category' | 'religion' | 'apaarId'> = { aadhaar: 'aadhaarLast4', category: 'category', religion: 'religion', apaar: 'apaarId' };

/* ---------- documents (brief 7) ---------- */

export const STUDENT_DOC_TYPES = ['birth_certificate', 'passport_photo', 'aadhaar_card', 'previous_tc', 'caste_certificate', 'income_certificate', 'disability_certificate'] as const;
export type StudentDocType = (typeof STUDENT_DOC_TYPES)[number];
export const STUDENT_DOC_LABELS: Record<StudentDocType, string> = {
  birth_certificate: 'Birth certificate',
  passport_photo: 'Passport photo',
  aadhaar_card: 'Aadhaar card',
  previous_tc: 'Previous school TC or LC',
  caste_certificate: 'Caste certificate',
  income_certificate: 'Income certificate',
  disability_certificate: 'Disability (CWSN) certificate',
};
export const STUDENT_DOC_WHY: Record<StudentDocType, string> = {
  birth_certificate: 'Name and date of birth follow it',
  passport_photo: 'Profile and ID card',
  aadhaar_card: 'Only because consent for Aadhaar is recorded',
  previous_tc: 'The student joined from another school',
  caste_certificate: 'Category is SC, ST or OBC',
  income_certificate: 'RTE or EWS student',
  disability_certificate: 'Child with special needs',
};
export const STUDENT_DOC_STATUSES = ['missing', 'uploaded', 'verified'] as const;
export type StudentDocStatus = (typeof STUDENT_DOC_STATUSES)[number];
export const STUDENT_DOC_STATUS_LABELS: Record<StudentDocStatus, string> = { missing: 'Missing', uploaded: 'Uploaded, to verify', verified: 'Verified' };

export interface DocFacts {
  category?: string | undefined;
  rte: boolean;
  cwsn?: string | undefined;
  previousSchool?: string | undefined;
  aadhaarConsent: boolean;
}

/** The papers a student needs, from category, RTE, CWSN, previous school and consent (FR-12-10). */
export function requiredDocs(f: DocFacts): StudentDocType[] {
  const out: StudentDocType[] = ['birth_certificate', 'passport_photo'];
  if (f.aadhaarConsent) out.push('aadhaar_card');
  if (f.previousSchool?.trim()) out.push('previous_tc');
  if (f.category === 'SC' || f.category === 'ST' || f.category === 'OBC') out.push('caste_certificate');
  if (f.rte || f.category === 'EWS') out.push('income_certificate');
  if (f.cwsn) out.push('disability_certificate');
  return out;
}

export const STUDENT_DOC_ACCEPT = '.pdf,.jpg,.jpeg,.png';
export const STUDENT_DOC_MAX_BYTES = 5 * 1024 * 1024;
export const STUDENT_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const STUDENT_PHOTO_ACCEPT = '.jpg,.jpeg,.png';
export const STUDENT_DOC_TYPE_ERROR = 'This file type is not allowed. Choose a PDF, JPG or PNG.';
export const STUDENT_DOC_SIZE_ERROR = 'This file is larger than 5 MB.';
export const STUDENT_PHOTO_ERROR = 'Photos are JPG or PNG, up to 2 MB.';

export function checkStudentDoc(name: string, size: number): string | null {
  if (!/\.(pdf|jpe?g|png)$/i.test(name)) return STUDENT_DOC_TYPE_ERROR;
  if (size > STUDENT_DOC_MAX_BYTES) return STUDENT_DOC_SIZE_ERROR;
  return null;
}

/* ---------- corrections (brief 3.3, 4) ---------- */

export const CORRECTION_FIELDS = ['firstName', 'middleName', 'lastName', 'dob', 'gender'] as const;
export type CorrectionField = (typeof CORRECTION_FIELDS)[number];
export const CORRECTION_FIELD_LABELS: Record<CorrectionField, string> = { firstName: 'First name', middleName: 'Middle name', lastName: 'Surname', dob: 'Date of birth', gender: 'Gender' };
export const CORRECTION_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type CorrectionStatus = (typeof CORRECTION_STATUSES)[number];
export const CORRECTION_STATUS_LABELS: Record<CorrectionStatus, string> = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };
export const CORRECTION_REASON_MIN = 5;
export const CORRECTION_REASON_MAX = 200;

/* ---------- roll numbers and divisions (brief 4, FR-13-11) ---------- */

export const ROLL_RULES = ['first_name', 'surname', 'boys_first', 'girls_first', 'admission_no'] as const;
export type RollRule = (typeof ROLL_RULES)[number];
export const ROLL_RULE_LABELS: Record<RollRule, string> = {
  first_name: 'Alphabetical by first name',
  surname: 'Alphabetical by surname',
  boys_first: 'Boys first, then girls (each by first name)',
  girls_first: 'Girls first, then boys (each by first name)',
  admission_no: 'By admission number',
};
export const DEFAULT_ROLL_RULE: RollRule = 'first_name';
export const UNLOCK_REASON_MIN = 5;
export const BULK_REASON_MIN = 5;

/* ---------- import (brief 5) ---------- */

export const IMPORT_MAX_ROWS = 5000;
/** Up to this many error rows can be fixed inline; more need a corrected file (user answer 5). */
export const IMPORT_INLINE_FIX_MAX = 50;
export const IMPORT_DRAFT_DAYS = 7;
export const IMPORT_ROLLBACK_HOURS = 24;
export const IMPORT_FILE_ACCEPT = '.xlsx,.csv';
export const PHOTO_ZIP_ACCEPT = '.zip';
export const PHOTO_ZIP_MAX_BYTES = 200 * 1024 * 1024;

export interface ImportField {
  key: string;
  label: string;
  required: boolean;
  /** Sensitive columns need the consent confirmation (brief 5.6). */
  sensitive?: boolean;
  /** Other headings people use for the same column, matched in lower case without spaces. */
  aliases: readonly string[];
  example: string;
}

/** The eight required fields of the brief (medium comes from the class) and the optional columns. */
export const IMPORT_FIELDS: readonly ImportField[] = [
  { key: 'firstName', label: 'First name', required: true, aliases: ['firstname', 'first', 'givenname', 'studentname'], example: 'Aarav' },
  { key: 'middleName', label: 'Middle name', required: false, aliases: ['middlename', 'fathername'], example: 'Kumar' },
  { key: 'lastName', label: 'Surname', required: true, aliases: ['surname', 'lastname', 'familyname'], example: 'Patel' },
  { key: 'dob', label: 'Date of birth', required: true, aliases: ['dob', 'dateofbirth', 'birthdate'], example: '14/08/2014' },
  { key: 'gender', label: 'Gender', required: true, aliases: ['gender', 'sex'], example: 'Male' },
  { key: 'class', label: 'Class', required: true, aliases: ['class', 'std', 'standard', 'grade'], example: '6' },
  { key: 'division', label: 'Division', required: false, aliases: ['division', 'div', 'section'], example: 'A' },
  { key: 'guardianName', label: 'Guardian name', required: true, aliases: ['guardianname', 'guardian', 'parentname', 'parent', 'father', 'fathersname'], example: 'Rajesh Patel' },
  { key: 'guardianMobile', label: 'Guardian mobile', required: true, aliases: ['guardianmobile', 'mobile', 'parentmobile', 'phone', 'contact', 'mobileno'], example: '9712345678' },
  { key: 'guardianRelation', label: 'Guardian relation', required: false, aliases: ['relation', 'guardianrelation'], example: 'Father' },
  { key: 'admissionNo', label: 'Admission number', required: false, aliases: ['admissionno', 'admissionnumber', 'admno', 'grno', 'grnumber'], example: 'BOP/2026/0101' },
  { key: 'electiveGroup', label: 'Elective choice', required: false, aliases: ['elective', 'electivechoice', 'optionalsubject'], example: 'Computer Science' },
  { key: 'bloodGroup', label: 'Blood group', required: false, aliases: ['bloodgroup', 'blood'], example: 'B+' },
  { key: 'motherTongue', label: 'Mother tongue', required: false, aliases: ['mothertongue', 'language'], example: 'Gujarati' },
  { key: 'previousSchool', label: 'Previous school', required: false, aliases: ['previousschool', 'lastschool'], example: '' },
  { key: 'address', label: 'Address', required: false, aliases: ['address', 'currentaddress'], example: '12 Shivranjani Society, Satellite' },
  { key: 'pin', label: 'PIN code', required: false, aliases: ['pin', 'pincode', 'postalcode'], example: '380015' },
  { key: 'aadhaar', label: 'Aadhaar', required: false, sensitive: true, aliases: ['aadhaar', 'aadhar', 'aadhaarno'], example: '' },
  { key: 'category', label: 'Category', required: false, sensitive: true, aliases: ['category', 'caste'], example: '' },
  { key: 'religion', label: 'Religion', required: false, sensitive: true, aliases: ['religion'], example: '' },
  { key: 'apaar', label: 'APAAR ID', required: false, sensitive: true, aliases: ['apaar', 'apaarid'], example: '' },
];
export const IMPORT_REQUIRED_KEYS = IMPORT_FIELDS.filter((f) => f.required).map((f) => f.key);
export const normalizeHeading = (h: string): string => h.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Best guess for which system field a file heading is, or null. */
export function guessField(heading: string): string | null {
  const n = normalizeHeading(heading);
  if (!n) return null;
  return IMPORT_FIELDS.find((f) => normalizeHeading(f.label) === n || f.aliases.includes(n))?.key ?? null;
}

export const IMPORT_TEMPLATE_CSV = `${IMPORT_FIELDS.map((f) => f.label).join(',')}\n${IMPORT_FIELDS.map((f) => f.example).join(',')}\n`;

export const IMPORT_STATUSES = ['draft', 'imported', 'failed', 'rolled_back'] as const;
export type ImportStatus = (typeof IMPORT_STATUSES)[number];
export const IMPORT_STATUS_LABELS: Record<ImportStatus, string> = { draft: 'Draft', imported: 'Imported', failed: 'Failed', rolled_back: 'Rolled back' };
