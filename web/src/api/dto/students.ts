import type {
  ApaarStatus,
  ConsentMethod,
  ConsentPurpose,
  CorrectionField,
  CorrectionStatus,
  StudentDocStatus,
  StudentDocType,
  StudentGender,
  StudentStatus,
} from '@/domain/students';
import type { GuardianNotesBlockDto } from './diaryNotes';
import type { GuardianResultsLimitDto } from './results';

/**
 * Flow 9 (A): students, families, documents, consent, subjects, corrections.
 * Contract: docs/flows/9-student-records-import/0-requirements.md section 14A.
 */

/* ---------- shared bits ---------- */

export interface AddressDto {
  line1: string;
  line2?: string;
  area?: string;
  city: string;
  district?: string;
  state: string;
  pin: string;
}

export type AddressInput = AddressDto;

export interface YearInfoDto {
  id: string;
  name: string;
  /** false: a Closed year (read-only) */
  editable: boolean;
  status: 'upcoming' | 'current' | 'closed';
}

export interface ClassOptionDto {
  id: string;
  /** "Class 7", "Nursery" */
  label: string;
  medium: string;
  divisions: { id: string; name: string; label: string; capacity: number; seatsLeft: number }[];
}

/* ---------- list ---------- */

export interface StudentListQuery {
  schoolId: string;
  q?: string;
  classId?: string;
  divisionId?: string;
  /** active (default), detained, left, tc_issued, alumni, all */
  status?: string;
  category?: string;
  gender?: string;
  rte?: 'yes' | 'no';
  cwsn?: 'yes' | 'no';
  /** Counter shortcuts: students with a missing paper, APAAR ID not generated, no division */
  focus?: 'missing_docs' | 'apaar' | 'no_division';
  /** Flow 10: list the students who join an Upcoming year (admitted, not started yet). Default: the Current year. */
  yearId?: string;
  page?: number;
  pageSize?: number;
}

export interface StudentListItemDto {
  id: string;
  admissionNo: string;
  name: string;
  gender: StudentGender;
  photoName: string | null;
  classId: string;
  classLabel: string;
  divisionId: string | null;
  /** "7-B" or null when not placed */
  divisionLabel: string | null;
  roll: number | null;
  status: StudentStatus;
  guardianName: string;
  /** Masked for office staff and teachers */
  guardianMobile: string;
  docsPresent: number;
  docsTotal: number;
  rte: boolean;
  cwsn: boolean;
  medicalAlert: string | null;
  apaarStatus: ApaarStatus;
  /** Flow 10: the name of the Upcoming year the student joins ("2027-28"), or null for a student of the shown Current year */
  joinsYear: string | null;
}

export interface StudentListDto {
  schoolId: string;
  schoolName: string;
  year: YearInfoDto | null;
  /** Flow 10: the years the list can show: the Current year and any Upcoming year that already has admitted students */
  years: YearInfoDto[];
  items: StudentListItemDto[];
  total: number;
  page: number;
  pageSize: number;
  counts: { active: number; girls: number; boys: number; missingDocs: number; apaarPending: number; withoutDivision: number };
  classes: ClassOptionDto[];
  /** false: category and parent mobile are not shown to this role */
  identifiers: boolean;
  can: { add: boolean; import: boolean; viewFamilies: boolean };
  readOnlyReason: string | null;
}

/* ---------- add student ---------- */

export interface StudentOptionsDto {
  year: YearInfoDto | null;
  classes: ClassOptionDto[];
  nextAdmissionNo: string;
  wordingVersion: string;
  /** Co-ed, boys or girls school */
  intake: 'coed' | 'boys' | 'girls';
  readOnlyReason: string | null;
}

export interface StudentCheckDto {
  /** The family that owns the typed mobile, if any */
  sibling: { familyId: string; familyName: string; guardianName: string; children: { id: string; name: string; classLabel: string }[] } | null;
  duplicate: { id: string; name: string; admissionNo: string } | null;
  /** Only a warning: the age is far from the usual age of the class */
  ageWarning: string | null;
}

export interface GuardianInput {
  name: string;
  relation: string;
  mobile: string;
  email?: string;
  occupation?: string;
  incomeBand?: string;
  education?: string;
  primary: boolean;
  emergency: boolean;
  canPickUp: boolean;
  receivesMessages: boolean;
}

export interface ConsentDetailsInput {
  method: ConsentMethod;
  /** yyyy-mm-dd */
  date: string;
  scanName?: string;
}

export interface AddStudentRequest {
  firstName: string;
  middleName?: string;
  lastName: string;
  gender: StudentGender;
  dob: string;
  bloodGroup?: string;
  motherTongue?: string;
  nationality?: string;
  photoName?: string;
  classId: string;
  /** Empty: assign later */
  divisionId?: string | null;
  medium: string;
  joinedOn: string;
  /** Empty: the next number of the school's format */
  admissionNo?: string;
  previousSchool?: string;
  category?: string;
  religion?: string;
  cwsn?: string;
  bpl: boolean;
  rte: boolean;
  medicalAlert?: string;
  /** 12 digits; only the last 4 are stored */
  aadhaar?: string;
  pen?: string;
  apaarId?: string;
  /** 1 to 4; exactly one primary */
  guardians: GuardianInput[];
  currentAddress: AddressInput;
  /** null: same as the current address */
  permanentAddress: AddressInput | null;
  /** Needed when Aadhaar, category, religion or APAAR ID is filled in */
  consent?: ConsentDetailsInput | null;
  /** Second save after the possible-duplicate warning */
  confirmDuplicate?: boolean;
}

export interface AddStudentResultDto {
  id: string;
  admissionNo: string;
  name: string;
  linkedToFamily: boolean;
  familyName: string;
}

/* ---------- profile ---------- */

export interface ConsentDto {
  id: string;
  purpose: ConsentPurpose;
  purposeLabel: string;
  guardianName: string;
  method: ConsentMethod;
  methodLabel: string;
  date: string;
  wordingVersion: string;
  scanName: string | null;
  recordedBy: string;
  withdrawnAt: number | null;
  active: boolean;
}

export interface EnrolmentSummaryDto {
  yearId: string;
  yearName: string;
  classId: string;
  classLabel: string;
  divisionId: string | null;
  divisionLabel: string | null;
  roll: number | null;
  status: StudentStatus;
}

export interface StudentCan {
  edit: boolean;
  changeStatus: boolean;
  consent: boolean;
  correction: boolean;
  uploadDocs: boolean;
  verifyDocs: boolean;
  viewFamily: boolean;
  editFamily: boolean;
  viewDocuments: boolean;
  viewCorrections: boolean;
  /** The Fees tab (Flow 11): fee roles only, never teachers, Receptionist or Counsellor. */
  viewFees: boolean;
  editSubjects: boolean;
  /** Opens the Divisions page (Flow 9 B) */
  move: boolean;
}

export interface StudentDto {
  id: string;
  admissionNo: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  name: string;
  gender: StudentGender;
  dob: string;
  dobWords: string;
  age: number;
  photoName: string | null;
  bloodGroup: string | null;
  /** null when empty or hidden from this role */
  category: string | null;
  religion: string | null;
  motherTongue: string | null;
  nationality: string;
  medium: string;
  cwsn: string | null;
  bpl: boolean;
  rte: boolean;
  /** "XXXX XXXX 1234", or "" */
  aadhaarMasked: string;
  pen: string | null;
  apaarId: string | null;
  apaarStatus: ApaarStatus;
  previousSchool: string | null;
  joinedOn: string;
  status: StudentStatus;
  statusDate: string | null;
  statusReason: string | null;
  medicalAlert: string | null;
  currentAddress: AddressDto;
  permanentAddress: AddressDto | null;
  schoolId: string;
  schoolName: string;
  year: YearInfoDto | null;
  enrolment: EnrolmentSummaryDto | null;
  familyId: string;
  familyName: string;
  siblings: number;
  /** Names only; the Family tab has the details */
  guardians: { id: string; name: string; relation: string; primary: boolean }[];
  primaryGuardian: { name: string; relation: string; mobile: string } | null;
  consents: ConsentDto[];
  /** Fields that already have a pending correction request */
  pendingCorrections: CorrectionField[];
  docs: { present: number; total: number };
  /** true: category, religion, Aadhaar and APAAR ID are not shown to this role */
  identifiersHidden: boolean;
  can: StudentCan;
  /** Why the screen is read-only (role, frozen school), or null */
  readOnlyReason: string | null;
  /** Why enrolment actions are off (closed year), or null */
  yearReason: string | null;
}

export interface EditStudentRequest {
  photoName?: string;
  bloodGroup?: string;
  category?: string;
  religion?: string;
  motherTongue?: string;
  nationality?: string;
  medium?: string;
  cwsn?: string;
  bpl: boolean;
  rte: boolean;
  /** 12 digits to set or change it; empty keeps what is stored */
  aadhaar?: string;
  pen?: string;
  apaarId?: string;
  apaarStatus?: ApaarStatus;
  previousSchool?: string;
  joinedOn?: string;
  medicalAlert?: string;
  currentAddress: AddressInput;
  permanentAddress: AddressInput | null;
}

export interface StatusRequest {
  status: 'active' | 'left' | 'detained';
  /** yyyy-mm-dd */
  date: string;
  reason: string;
}

/* ---------- consent ---------- */

export interface ConsentRequest {
  purposes: ConsentPurpose[];
  guardianId: string;
  method: ConsentMethod;
  date: string;
  scanName?: string;
}

/* ---------- documents ---------- */

export interface StudentDocItemDto {
  type: StudentDocType;
  label: string;
  why: string;
  /** Needed now; false for a paper kept from before */
  required: boolean;
  status: StudentDocStatus;
  fileName: string | null;
  size: number | null;
  version: number | null;
  uploadedBy: string | null;
  uploadedAt: number | null;
  verifiedBy: string | null;
  verifiedAt: number | null;
  previousVersions: number;
}

export interface StudentDocumentsDto {
  items: StudentDocItemDto[];
  missing: number;
  can: { upload: boolean; verify: boolean; remind: boolean };
  uploadReason: string | null;
  verifyReason: string | null;
}

export interface DocUploadRequest {
  type: StudentDocType;
  fileName: string;
  size: number;
}

export interface DocReviewRequest {
  type: StudentDocType;
  decision: 'verify' | 'not_matching';
  remark?: string;
}

/* ---------- subjects ---------- */

export interface SubjectGroupDto {
  groupId: string;
  name: string;
  chooseN: number;
  options: { id: string; name: string }[];
  chosen: string[];
}

export interface StudentSubjectsDto {
  year: YearInfoDto | null;
  classLabel: string | null;
  divisionLabel: string | null;
  compulsory: { id: string; name: string }[];
  groups: SubjectGroupDto[];
  notChosen: number;
  can: { edit: boolean };
  reason: string | null;
  /** Set after a save in a year whose timetable is published */
  warning: string | null;
}

export interface SubjectsRequest {
  choices: { groupId: string; subjectIds: string[] }[];
}

/* ---------- enrolment history ---------- */

export interface EnrolmentRowDto {
  yearId: string;
  yearName: string;
  yearStatus: 'upcoming' | 'current' | 'closed';
  readOnly: boolean;
  classLabel: string;
  divisionLabel: string | null;
  roll: number | null;
  status: StudentStatus;
  from: string;
  to: string | null;
  reason: string | null;
  spells: { divisionLabel: string | null; from: string; to: string | null }[];
}

export interface EnrolmentHistoryDto {
  items: EnrolmentRowDto[];
  canMove: boolean;
}

/* ---------- corrections ---------- */

export interface CorrectionRequest {
  field: CorrectionField;
  newValue: string;
  reason: string;
  documentName: string;
  documentSize: number;
}

export interface StudentCorrectionDto {
  id: string;
  studentId: string;
  studentName: string;
  admissionNo: string;
  classLabel: string;
  field: CorrectionField;
  fieldLabel: string;
  oldValue: string;
  newValue: string;
  /** Written for people: dates as 14 Aug 2026, gender as Male */
  oldDisplay: string;
  newDisplay: string;
  reason: string;
  documentName: string;
  status: CorrectionStatus;
  raisedBy: string;
  raisedAt: number;
  decidedBy: string | null;
  decidedAt: number | null;
  decisionReason: string | null;
  /** The caller may approve or reject it now */
  canDecide: boolean;
  /** Why not (maker, role), or null */
  decideReason: string | null;
}

export interface StudentCorrectionsDto {
  items: StudentCorrectionDto[];
  can: { request: boolean };
  reason: string | null;
}

export interface CorrectionInboxQuery {
  schoolId: string;
  tab: 'pending' | 'decided';
  page?: number;
}

export interface CorrectionInboxDto {
  schoolId: string;
  schoolName: string;
  items: StudentCorrectionDto[];
  total: number;
  page: number;
  pageSize: number;
  counts: { pending: number; decided: number };
  can: { decide: boolean };
  readOnlyReason: string | null;
  /** Certificates and ID cards are out of scope for now: empty */
  issuedWarning: string | null;
}

export interface DecisionRequest {
  decision: 'approve' | 'reject';
  reason?: string;
}

/* ---------- family tab ---------- */

export interface GuardianDto {
  id: string;
  name: string;
  relation: string;
  /** Masked when the role may not see it */
  mobile: string;
  email: string | null;
  occupation: string | null;
  incomeBand: string | null;
  education: string | null;
  primary: boolean;
  emergency: boolean;
  canPickUp: boolean;
  receivesMessages: boolean;
  /** Flow 14b-II: "Do not send notes" with its reason; present only for the Administrative Officer and the Principal, never for any other role. */
  notesBlock?: GuardianNotesBlockDto | null;
  /** Flow 15c-1: "No access to results" or a proposal about it, with its reason; present only for the Administrative Officer and the Principal, never for any other role. */
  resultsLimit?: GuardianResultsLimitDto | null;
}

export interface PickupDto {
  id: string;
  name: string;
  relation: string;
  mobile: string;
  idProof: string;
  photoName: string | null;
  validTill: string;
  expired: boolean;
}

export interface PickupInput {
  name: string;
  relation: string;
  mobile: string;
  idProof: string;
  validTill: string;
  photoName?: string;
}

export interface FamilyTabDto {
  familyId: string;
  familyName: string;
  guardians: GuardianDto[];
  siblings: { id: string; name: string; classLabel: string; divisionLabel: string | null; admissionNo: string; status: StudentStatus }[];
  address: AddressDto;
  pickupPersons: PickupDto[];
  maxGuardians: number;
  maxPickup: number;
  can: { edit: boolean; addGuardian: boolean; addPickup: boolean; move: boolean; /** Flow 14b-II: set or clear "Do not send notes" (Administrative Officer, Principal); absent or false for others. */ blockNotes?: boolean };
  /** Why Add guardian / Add person is off (limit reached, read-only), or null */
  addGuardianReason: string | null;
  addPickupReason: string | null;
  readOnlyReason: string | null;
}

export interface MoveFamilyRequest {
  /** A guardian mobile of the family the child moves to */
  mobile: string;
  reason: string;
}

/* ---------- families list ---------- */

export interface FamilyListQuery {
  schoolId: string;
  q?: string;
  page?: number;
}

export interface FamilyRowDto {
  id: string;
  name: string;
  guardians: { name: string; relation: string; mobile: string; primary: boolean }[];
  children: { id: string; name: string; classLabel: string; divisionLabel: string | null; status: StudentStatus }[];
  address: string;
}

export interface FamilyListDto {
  schoolId: string;
  schoolName: string;
  items: FamilyRowDto[];
  total: number;
  page: number;
  pageSize: number;
  counts: { families: number; multiple: number; guardians: number };
  identifiers: boolean;
}

/* ---------- school card ---------- */

export interface StudentsSummaryDto {
  students: number;
  families: number;
  withoutDivision: number;
  missingDocs: number;
  pendingCorrections: number;
  canView: boolean;
}
