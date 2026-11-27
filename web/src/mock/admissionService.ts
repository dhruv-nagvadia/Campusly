import { VIEW_ONLY_BANNER } from '@/domain/access';
import {
  DEFAULT_DOC_RULES,
  DEFAULT_ESCALATION_DAYS,
  DEFAULT_OFFER_DAYS,
  DEFAULT_SLOT_LIMIT,
  ageCheck,
  applicableDocs,
  applicationNumber,
  defaultMinAges,
  enquiryNumber,
  isRteClass,
  rteSeats,
  seatsFree,
  RTE_PERCENT_DEFAULT,
  type AppDocFacts,
  type SeatFacts,
} from '@/domain/admissions';
import { addDaysIso } from '@/domain/academic';
import { classesOf, classIndex, scopeCovers, type ClassKey, type LeaderScope } from '@/domain/school';
import { id } from '@/lib/ids';
import type { AcademicYearRecord, AdmissionSettingsRecord, ApplicationRecord, EnquiryRecord, MockDb, SchoolRecord } from './db';
import { forbidden } from './http';
import { schoolLock } from './handlers/academicYears';
import type { Caller } from './handlers/schools';

/**
 * Flow 10: what the admission handlers of both halves share (access, settings, seats, numbers, links).
 * Decisions that are not in the brief are listed in section 13 of
 * docs/flows/10-enquiry-registration-admission/0-requirements.md.
 */

export const NO_ADMISSION_EDIT = 'Your role can only view admissions.';

/* ---------- who may do what ---------- */

export interface AdmissionAcc {
  /** See the enquiries, applications, waitlist and fees of the school. */
  view: boolean;
  /** Add an enquiry, write notes, change the stage, book visits. */
  enquiry: boolean;
  /** See the follow-ups of every owner (others see their own). */
  allOwners: boolean;
  /** Reassign enquiries to another owner. */
  reassign: boolean;
  /** Share link and QR. */
  shareLink: boolean;
  /** Register a child and record the registration fee. */
  register: boolean;
  /** Upload a paper on behalf of a parent, mark it received. */
  uploadDocs: boolean;
  /** Verify or reject a paper against the original. */
  verifyDocs: boolean;
  /** Schedule an interaction. */
  interactionSchedule: boolean;
  /** Record the result of an interaction, for all classes or only the classes of this scope. */
  interactionResultAll: boolean;
  interactionResultScope: LeaderScope | null;
  /** Send to the Principal, withdraw an application, send an offer, confirm admission. */
  process: boolean;
  /** Approve, waitlist or reject; extend an offer; offer a waitlist seat. */
  decide: boolean;
  /** Approve or reject a management quota admission after the Principal (Trustee Owner or Approver). */
  decideManagement: boolean;
  /** Record the admission fee. */
  admissionFee: boolean;
  /** See the registration fees page. */
  viewFees: boolean;
  /** Ask to cancel a registration receipt. */
  requestCancel: boolean;
  /** Approve a receipt cancellation (never the maker). */
  approveCancel: boolean;
  /** Admission settings and the RTE list import. */
  settings: boolean;
  rteImport: boolean;
  readOnlyReason: string | null;
}

const NONE: AdmissionAcc = {
  view: false,
  enquiry: false,
  allOwners: false,
  reassign: false,
  shareLink: false,
  register: false,
  uploadDocs: false,
  verifyDocs: false,
  interactionSchedule: false,
  interactionResultAll: false,
  interactionResultScope: null,
  process: false,
  decide: false,
  decideManagement: false,
  admissionFee: false,
  viewFees: false,
  requestCancel: false,
  approveCancel: false,
  settings: false,
  rteImport: false,
  readOnlyReason: NO_ADMISSION_EDIT,
};

const FULL: AdmissionAcc = {
  view: true,
  enquiry: true,
  allOwners: true,
  reassign: true,
  shareLink: true,
  register: true,
  uploadDocs: true,
  verifyDocs: true,
  interactionSchedule: true,
  interactionResultAll: true,
  interactionResultScope: null,
  process: true,
  decide: false,
  decideManagement: false,
  admissionFee: true,
  viewFees: true,
  requestCancel: true,
  approveCancel: false,
  settings: true,
  rteImport: true,
  readOnlyReason: null,
};

export function admissionAccess(c: Caller, s: SchoolRecord): AdmissionAcc {
  if (c.kind === 'trust') {
    const level = c.assignment.level;
    return { ...NONE, view: true, viewFees: true, decideManagement: level === 'Owner' || level === 'Approver', readOnlyReason: VIEW_ONLY_BANNER };
  }
  const key = c.assignment.roleKey;
  switch (key) {
    case 'principal':
      return { ...FULL, decide: true, approveCancel: true };
    case 'administrative_officer':
      return { ...FULL };
    case 'counsellor':
      return { ...NONE, view: true, enquiry: true, register: true, uploadDocs: true, interactionSchedule: true, viewFees: true, readOnlyReason: null };
    case 'receptionist':
      return { ...NONE, view: true, enquiry: true, readOnlyReason: null };
    case 'accountant':
      return { ...NONE, view: true, viewFees: true, admissionFee: true, approveCancel: true, requestCancel: false };
    case 'coordinator': {
      const lead = c.db.leaders.find((l) => l.schoolId === s.id && l.personId === c.person.id && l.role === 'coordinator' && l.since <= c.today && (!l.until || l.until > c.today));
      return { ...NONE, view: true, interactionResultScope: lead ? lead.scope : null };
    }
    case 'vice_principal':
      return { ...NONE, view: true };
    default:
      return NONE;
  }
}

/** The person may record an interaction result for this class (Coordinator scope, or everyone with the all-classes right). */
export const canRecordInteraction = (a: AdmissionAcc, key: ClassKey): boolean => a.interactionResultAll || (!!a.interactionResultScope && scopeCovers(a.interactionResultScope, key));

/** Throws unless the role may do this and the school is open (not archived, suspended or unpaid). */
export function requireAdmission(c: Caller, s: SchoolRecord, allowed: boolean): void {
  const lock = schoolLock(c, s);
  if (lock) throw forbidden(lock.code, lock.message);
  if (!allowed) throw forbidden(c.kind === 'trust' ? 'READ_ONLY' : 'NOT_ALLOWED', c.kind === 'trust' ? VIEW_ONLY_BANNER : NO_ADMISSION_EDIT);
}

/** The line shown on a screen the person cannot change (or null). */
export function admissionReason(c: Caller, s: SchoolRecord, canChange: boolean): string | null {
  const lock = schoolLock(c, s);
  if (lock) return lock.message;
  if (canChange) return null;
  return c.kind === 'trust' ? VIEW_ONLY_BANNER : NO_ADMISSION_EDIT;
}

/* ---------- settings ---------- */

/** The classes a school admits into: every class it teaches. */
export const entryClassKeys = (s: SchoolRecord): ClassKey[] => classesOf(s.ranges);

/** The year to admit for when nothing is chosen yet: the Upcoming year, else the Current one. */
export function defaultAdmissionYear(db: MockDb, schoolId: string): AcademicYearRecord | undefined {
  const years = db.academicYears.filter((y) => y.schoolId === schoolId);
  return years.find((y) => y.status === 'upcoming') ?? years.find((y) => y.status === 'current');
}

export function defaultSettings(db: MockDb, s: SchoolRecord): AdmissionSettingsRecord {
  const year = defaultAdmissionYear(db, s.id);
  return {
    schoolId: s.id,
    yearId: year?.id ?? null,
    open: false,
    cutoffDate: year ? `${year.start.slice(0, 4)}-03-31` : '',
    minAge: defaultMinAges(entryClassKeys(s)),
    registrationFee: 500,
    offerDays: DEFAULT_OFFER_DAYS,
    interactionFromClass: null,
    rteClass: null,
    rtePercent: RTE_PERCENT_DEFAULT,
    managementLimit: {},
    docRules: DEFAULT_DOC_RULES.map((r) => ({ ...r, classKeys: r.classKeys === 'all' ? 'all' : [...r.classKeys] })),
    extras: [],
    visitSlotLimit: DEFAULT_SLOT_LIMIT,
    escalationDays: DEFAULT_ESCALATION_DAYS,
  };
}

/** The settings row of a school. The row is made on first use with the defaults (it is not saved until someone saves it). */
export function settingsOf(db: MockDb, s: SchoolRecord): AdmissionSettingsRecord {
  const found = db.admissionSettings.find((x) => x.schoolId === s.id);
  if (found) return found;
  const made = defaultSettings(db, s);
  db.admissionSettings.push(made);
  return made;
}

export const admissionYearOf = (db: MockDb, st: AdmissionSettingsRecord): AcademicYearRecord | undefined => db.academicYears.find((y) => y.id === st.yearId);

/* ---------- seats (FR-15-02) ---------- */

export interface SeatRow extends SeatFacts {
  classKey: ClassKey;
  free: number;
  /** RTE seats reserved in this class (0 when it is not the RTE entry class). */
  rteReserved: number;
  /** Management quota seats taken (admitted and offered), and the limit set (null: none). */
  managementTaken: number;
  managementLimit: number | null;
}

/**
 * Seat availability of one class in the year the school admits for: capacity minus continuing students, admitted children,
 * offers held and the RTE seats that are reserved and not yet filled. Sums every board of the class (CBSE and GSEB).
 */
export function seatsOf(db: MockDb, s: SchoolRecord, st: AdmissionSettingsRecord, classKey: ClassKey, today: string): SeatRow {
  const year = admissionYearOf(db, st);
  const classIds = year ? db.classes.filter((c) => c.yearId === year.id && c.key === classKey).map((c) => c.id) : [];
  const capacity = db.divisions.filter((d) => classIds.includes(d.classId)).reduce((n, d) => n + d.capacity, 0);
  const apps = db.applications.filter((a) => a.schoolId === s.id && a.yearId === st.yearId && a.classKey === classKey);
  const admitted = apps.filter((a) => a.stage === 'admitted');
  // RTE children who are admitted or hold an offer fill the reserved block, so they count as admitted and held too (the
  // unfilled reserved seats below are only what is left of that block)
  const rteFilled = admitted.filter((a) => a.quota === 'rte').length + apps.filter((a) => a.quota === 'rte' && a.stage === 'offer_sent').length;
  const offersHeld = apps.filter((a) => a.stage === 'offer_sent' && a.offer?.status === 'active' && a.offer.validUntil >= today).length;
  let continuing = 0;
  if (year) {
    const counted = (e: { status: string }) => e.status === 'active' || e.status === 'detained';
    if (year.status === 'current') {
      // admitting into the running year: everyone placed in the class already counts, the admitted ones are counted below
      continuing = Math.max(0, db.enrolments.filter((e) => e.schoolId === s.id && e.yearId === year.id && counted(e) && db.classes.find((c) => c.id === e.classId)?.key === classKey).length - admitted.length);
    } else {
      const below = classIndex(classKey) - 1;
      const cur = db.academicYears.find((y) => y.schoolId === s.id && y.status === 'current');
      if (cur) {
        for (const e of db.enrolments) {
          if (e.schoolId !== s.id || e.yearId !== cur.id || !counted(e)) continue;
          const k = db.classes.find((c) => c.id === e.classId)?.key;
          if (!k) continue;
          // promoted from the class below, or detained in this class
          if ((below >= 0 && classIndex(k) === below && e.status === 'active') || (k === classKey && e.status === 'detained')) continuing++;
        }
      }
    }
  }
  const rteReserved = isRteClass(classKey, st.rteClass) ? rteSeats(capacity, st.rtePercent) : 0;
  const rteReservedFree = Math.max(0, rteReserved - rteFilled);
  const facts: SeatFacts = { capacity, continuing, admitted: admitted.length, offersHeld, rteReservedFree };
  const limit = st.managementLimit[classKey];
  return {
    ...facts,
    classKey,
    free: seatsFree(facts),
    rteReserved,
    managementTaken: apps.filter((a) => a.quota === 'management' && (a.stage === 'admitted' || a.stage === 'offer_sent')).length,
    managementLimit: typeof limit === 'number' ? limit : null,
  };
}

/* ---------- numbers and links ---------- */

const seqOf = (no: string): number => Number(no.split('/').pop()) || 0;
const yy = (today: string): number => Number(today.slice(0, 4));

export function nextEnquiryNumber(db: MockDb, schoolId: string, today: string): string {
  const top = db.enquiries.filter((e) => e.schoolId === schoolId).reduce((n, e) => Math.max(n, seqOf(e.number)), 0);
  return enquiryNumber(yy(today), top + 1);
}

export function nextApplicationNumber(db: MockDb, schoolId: string, today: string): string {
  const top = db.applications.filter((a) => a.schoolId === schoolId).reduce((n, a) => Math.max(n, seqOf(a.number)), 0);
  return applicationNumber(yy(today), top + 1);
}

/** REG/26/0007: registration fee receipts, per school. */
export function nextReceiptNumber(db: MockDb, schoolId: string, today: string): string {
  const top = db.applications.filter((a) => a.schoolId === schoolId && a.fee).reduce((n, a) => Math.max(n, seqOf(a.fee?.receiptNo ?? '')), 0);
  return `REG/${String(yy(today) % 100).padStart(2, '0')}/${String(top + 1).padStart(4, '0')}`;
}

/** The public enquiry link of a school: /admission/BOP, with an optional source tag. */
export const publicEnquiryPath = (school: Pick<SchoolRecord, 'code'>, tag?: string): string => `/admission/${school.code}${tag ? `?tag=${encodeURIComponent(tag)}` : ''}`;
/** Parent links (no login): the token is on the application. */
export const parentRegistrationPath = (token: string): string => `/admission/register/${token}`;
export const parentDocumentsPath = (token: string): string => `/admission/documents/${token}`;
export const parentOfferPath = (token: string): string => `/admission/offer/${token}`;

/** Days left of an active offer on a day; 0 on the last day, negative when over. */
export const offerDaysLeft = (validUntil: string, today: string): number => Math.round((Date.parse(`${validUntil}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);

/** The day after tomorrow style helper for follow-up defaults. */
export const tomorrow = (today: string): string => addDaysIso(today, 1);

/* ---------- builders shared by the handlers and the seeds ---------- */

export function newEnquiry(db: MockDb, s: SchoolRecord, input: Omit<EnquiryRecord, 'id' | 'orgId' | 'schoolId' | 'number' | 'followUps' | 'visits' | 'createdAt' | 'yearId'> & { createdAt: number; today: string }): EnquiryRecord {
  const { today, ...rest } = input;
  const st = db.admissionSettings.find((x) => x.schoolId === s.id);
  const rec: EnquiryRecord = { ...rest, id: id('enq'), orgId: s.orgId, schoolId: s.id, yearId: st?.yearId ?? null, number: nextEnquiryNumber(db, s.id, today), followUps: [], visits: [] };
  db.enquiries.push(rec);
  return rec;
}

export const isOpenApplication = (a: ApplicationRecord): boolean => a.stage !== 'admitted' && a.stage !== 'rejected' && a.stage !== 'withdrawn' && a.stage !== 'expired';

/* ---------- creating an application (desk registration, online registration and the RTE import) ---------- */

export interface NewApplicationInput {
  enquiryId?: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  gender: ApplicationRecord['gender'];
  dob: string;
  classKey: ClassKey;
  previousSchool?: ApplicationRecord['previousSchool'];
  father?: ApplicationRecord['father'];
  mother?: ApplicationRecord['mother'];
  guardian?: ApplicationRecord['guardian'];
  /** The primary contact mobile. */
  mobile: string;
  address: ApplicationRecord['address'];
  source: string;
  extras?: Record<string, string>;
  extrasConsent?: boolean;
  quota: ApplicationRecord['quota'];
  ageRelaxationReason?: string;
  rteImportId?: string;
  rteAllotmentNo?: string;
  by: string;
  now: number;
  today: string;
}

/** The papers an application needs, as empty rows, from the school's rules and the facts of the application. */
export function initialDocuments(settings: AdmissionSettingsRecord, a: Pick<ApplicationRecord, 'classKey' | 'previousSchool' | 'quota' | 'extras' | 'extrasConsent'>): ApplicationRecord['documents'] {
  const category = a.extras.category ?? '';
  const facts: AppDocFacts = {
    previousSchool: !!a.previousSchool?.name,
    category: category === 'SC' || category === 'ST' || category === 'OBC',
    rteOrEws: a.quota === 'rte' || category === 'EWS',
    aadhaarConsent: !!a.extras.aadhaar && !!a.extrasConsent,
  };
  return applicableDocs(settings.docRules, a.classKey, facts).map((d) => ({ id: id('adc'), type: d.type, mandatory: d.mandatory, status: 'missing' as const }));
}

/**
 * Makes the application record: number, age check against the cut-off date, the document list, the parent token and the
 * first timeline line. It checks nothing else (the handler has done that), takes no fee and does not touch the enquiry.
 */
export function createApplication(db: MockDb, school: SchoolRecord, settings: AdmissionSettingsRecord, input: NewApplicationInput): ApplicationRecord {
  const cls = db.classes.find((c) => c.yearId === settings.yearId && c.key === input.classKey);
  const check = ageCheck(input.dob, input.classKey, settings.cutoffDate, settings.minAge);
  const rec: ApplicationRecord = {
    id: id('app'),
    orgId: school.orgId,
    schoolId: school.id,
    yearId: settings.yearId ?? '',
    number: nextApplicationNumber(db, school.id, input.today),
    firstName: input.firstName,
    lastName: input.lastName,
    gender: input.gender,
    dob: input.dob,
    classKey: input.classKey,
    medium: cls?.medium ?? 'English',
    mobile: input.mobile,
    address: input.address,
    source: input.source,
    extras: input.extras ?? {},
    ageCheck: { status: check.status, years: check.years, months: check.months, minYears: check.minYears, cutoff: check.cutoff },
    quota: input.quota,
    stage: 'registered',
    documents: [],
    decisions: [],
    token: id('tok'),
    timeline: [{ at: input.now, by: input.by, text: input.rteImportId ? 'Added from the RTE list' : 'Registered' }],
    createdBy: input.by,
    createdAt: input.now,
  };
  if (input.enquiryId) rec.enquiryId = input.enquiryId;
  if (input.middleName) rec.middleName = input.middleName;
  if (input.previousSchool) rec.previousSchool = input.previousSchool;
  if (input.father) rec.father = input.father;
  if (input.mother) rec.mother = input.mother;
  if (input.guardian) rec.guardian = input.guardian;
  if (input.extrasConsent) rec.extrasConsent = true;
  if (input.ageRelaxationReason) rec.ageRelaxation = { reason: input.ageRelaxationReason };
  if (input.rteImportId) rec.rteImportId = input.rteImportId;
  if (input.rteAllotmentNo) rec.rteAllotmentNo = input.rteAllotmentNo;
  rec.documents = initialDocuments(settings, rec);
  db.applications.push(rec);
  return rec;
}

/** One open application per child (same first name and date of birth) per school and year (BR-15-08). */
export function findOpenApplication(db: MockDb, schoolId: string, yearId: string, firstName: string, dob: string, exceptId?: string): ApplicationRecord | undefined {
  const norm = (v: string) => v.trim().toLowerCase();
  return db.applications.find((a) => a.schoolId === schoolId && a.yearId === yearId && a.id !== exceptId && a.dob === dob && norm(a.firstName) === norm(firstName) && isOpenApplication(a));
}
