import type {
  AdmissionDocType,
  AgeStatus,
  AppDocStatus,
  ApplicationStage,
  DecisionKind,
  OfferLanguage,
  OfferStatus,
  PayMode,
  Quota,
} from '@/domain/admissions';
import type { ClassKey } from '@/domain/school';
import type { StudentGender } from '@/domain/students';

/**
 * Flow 10 (D): registration, applications, documents, interaction, decision, offer, confirm admission, waitlist and the
 * parent pages. Contract: docs/flows/10-enquiry-registration-admission/0-requirements.md section 14D.
 */

/* ---------- seats ---------- */

export interface SeatRowDto {
  classKey: ClassKey;
  /** "Nursery", "Class 5" */
  classLabel: string;
  capacity: number;
  continuing: number;
  admitted: number;
  offersHeld: number;
  rteReservedFree: number;
  rteReserved: number;
  free: number;
  managementLimit: number | null;
  managementTaken: number;
  /** Applications still waiting for a decision or a seat in this class. */
  open: number;
  waitlisted: number;
}

export interface YearBriefDto {
  id: string;
  name: string;
  status: 'upcoming' | 'current' | 'closed';
}

export interface SeatsDto {
  schoolId: string;
  schoolName: string;
  /** The year the school admits for; null until Admission settings choose one. */
  year: YearBriefDto | null;
  open: boolean;
  /** No classes exist in the admitting year yet. */
  noClasses: boolean;
  classes: SeatRowDto[];
  rteClass: ClassKey | null;
  can: { register: boolean; importRte: boolean };
  /** Why the screen is read-only or off, or null. */
  readOnlyReason: string | null;
}

/* ---------- registration (desk) ---------- */

export interface RegistrationClassDto {
  key: ClassKey;
  label: string;
  medium: string;
  minAge: number;
  free: number;
}

export interface RegistrationPrefillDto {
  enquiryId: string;
  enquiryNumber: string;
  firstName: string;
  lastName: string;
  gender: StudentGender | null;
  dob: string | null;
  classKey: ClassKey | null;
  parentName: string;
  mobile: string;
  source: string;
}

export interface RegistrationOptionsDto {
  schoolId: string;
  schoolName: string;
  year: YearBriefDto | null;
  admissionsOpen: boolean;
  noClasses: boolean;
  classes: RegistrationClassDto[];
  cutoffDate: string;
  registrationFee: number;
  extras: string[];
  rteClass: ClassKey | null;
  rtePercent: number;
  prefill: RegistrationPrefillDto | null;
  /** An open application of this enquiry already exists. */
  existing: { id: string; number: string; name: string } | null;
  /** Source names for the "How did you hear about us" choice. */
  sources: string[];
  can: { register: boolean };
  readOnlyReason: string | null;
}

export interface RegistrationCheckDto {
  duplicate: { id: string; number: string; name: string } | null;
  age: AgeCheckDto | null;
}

export interface AgeCheckDto {
  status: AgeStatus;
  years: number;
  months: number;
  minYears: number;
  cutoff: string;
  /** The sentence for the form, for example "Age on 31 Mar 2027 is 4 y 2 m". */
  line: string;
  /** Only set when below the minimum age. */
  belowMessage: string | null;
}

export interface PersonInput {
  name: string;
  mobile: string;
  occupation?: string;
}

export interface GuardianInput {
  name: string;
  mobile: string;
  relation?: string;
}

export interface AddressInput {
  line1: string;
  area?: string;
  city: string;
  state: string;
  pin: string;
}

export interface RegistrationFeeInput {
  mode: PayMode;
  reference?: string;
}

export interface RegisterRequest {
  enquiryId?: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  gender: StudentGender;
  dob: string;
  classKey: ClassKey;
  previousSchool?: { name: string; classKey?: string; tcNo?: string };
  father?: PersonInput;
  mother?: PersonInput;
  guardian?: GuardianInput;
  address: AddressInput;
  source?: string;
  extras?: Record<string, string>;
  extrasConsent?: boolean;
  quota: Quota;
  ageRelaxationReason?: string;
  fee?: RegistrationFeeInput;
}

export interface RegisterResultDto {
  id: string;
  number: string;
  name: string;
  receiptNo: string | null;
  feeAmount: number;
  quota: Quota;
}

/* ---------- list ---------- */

export type ApplicationTab = 'all' | ApplicationStage | 'closed';

export interface ApplicationListQuery {
  schoolId: string;
  tab?: ApplicationTab;
  classKey?: string;
  quota?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}

export interface ApplicationRowDto {
  id: string;
  number: string;
  name: string;
  gender: StudentGender;
  classKey: ClassKey;
  classLabel: string;
  quota: Quota;
  stage: ApplicationStage;
  stageLabel: string;
  /** The next step for the person who works on it, for example "Verify papers". */
  nextStep: string;
  ageStatus: AgeStatus;
  ageFlag: string | null;
  /** Days since the application was made. */
  ageDays: number;
  noSeat: boolean;
  mobile: string;
  closedReason: string | null;
  offerDaysLeft: number | null;
}

export interface ApplicationListDto {
  schoolId: string;
  schoolName: string;
  year: YearBriefDto | null;
  open: boolean;
  noClasses: boolean;
  seats: SeatRowDto[];
  /** Number of applications per tab key ("all", a stage, "closed"). */
  counts: Record<string, number>;
  items: ApplicationRowDto[];
  total: number;
  page: number;
  pageSize: number;
  rteClass: ClassKey | null;
  can: { register: boolean; importRte: boolean };
  importReason: string | null;
  readOnlyReason: string | null;
}

/* ---------- detail ---------- */

export interface AppDocumentDto {
  id: string;
  type: AdmissionDocType;
  label: string;
  mandatory: boolean;
  status: AppDocStatus;
  statusLabel: string;
  fileName: string | null;
  size: number | null;
  uploadedBy: string | null;
  uploadedAt: number | null;
  verifiedBy: string | null;
  verifiedAt: number | null;
  rejectReason: string | null;
  canUpload: boolean;
  canVerify: boolean;
  canReject: boolean;
}

export interface InteractionDto {
  /** The interaction applies to this application. */
  applies: boolean;
  /** Why it does not apply (RTE, or below the class in settings), or null. */
  notAppliedReason: string | null;
  record: { date: string; time: string; mode: string; result: string | null; remarks: string | null; recordedBy: string | null } | null;
  canSchedule: boolean;
  canRecord: boolean;
  /** Why scheduling or recording is off, or null. */
  reason: string | null;
}

export interface DecisionDto {
  kind: DecisionKind;
  by: 'principal' | 'trustee';
  byName: string;
  at: number;
  note: string | null;
  outOfOrder: boolean;
}

export interface OfferDto {
  sentAt: number;
  validUntil: string;
  days: number;
  amount: number;
  language: OfferLanguage;
  status: OfferStatus;
  extendedBy: string | null;
  daysLeft: number;
  paid: { mode: PayMode; reference: string; at: number; by: string } | null;
}

export interface TimelineItemDto {
  at: number;
  by: string;
  text: string;
}

export interface FeeDto {
  amount: number;
  mode: PayMode;
  reference: string;
  receiptNo: string;
  status: 'received' | 'cancel_requested' | 'cancelled';
  at: number;
  collectedBy: string;
}

export interface ParentLine {
  name: string;
  mobile: string;
  occupation: string | null;
  relation: string | null;
}

export interface ConfirmPreviewDto {
  nextAdmissionNo: string;
  divisions: { id: string; label: string; capacity: number; seatsLeft: number }[];
  /** The family that already owns the contact mobile (the child joins it), or null for a new family. */
  familyName: string | null;
  docsToCopy: number;
  /** The admission fee has to be recorded here (not RTE, and not paid online). */
  feeRequired: boolean;
  amount: number;
  paid: OfferDto['paid'];
  /** Why Confirm admission is off, or null. */
  reason: string | null;
}

export interface DecisionPanelDto {
  /** The signed-in person decides now (Principal, or a Trustee Owner or Approver for management quota). */
  canDecide: boolean;
  /** 'principal' or 'trustee': who the decision is for. */
  stepFor: 'principal' | 'trustee' | null;
  approveBlockedReason: string | null;
  /** Age relaxation must be decided together with this decision. */
  relaxationPending: boolean;
  defaults: { days: number; amount: number; language: OfferLanguage };
  /** Set when an approved fee structure covers the class: the amount is the structure's Admission fee and cannot be typed (Flow 11, Q5). */
  admissionFee: { amount: number; structureName: string } | null;
  /** The Principal's choice a Trustee is asked to confirm. */
  principalNote: string | null;
}

export interface ApplicationDto {
  id: string;
  number: string;
  schoolId: string;
  schoolName: string;
  yearName: string;
  stage: ApplicationStage;
  stageLabel: string;
  closedReason: string | null;
  quota: Quota;
  child: {
    firstName: string;
    middleName: string | null;
    lastName: string;
    name: string;
    gender: StudentGender;
    dob: string;
    classKey: ClassKey;
    classLabel: string;
    medium: string;
  };
  age: AgeCheckDto;
  ageRelaxation: { reason: string; decided: 'granted' | 'refused' | null; decidedBy: string | null } | null;
  previousSchool: { name: string; classKey: string | null; tcNo: string | null } | null;
  father: ParentLine | null;
  mother: ParentLine | null;
  guardian: ParentLine | null;
  mobile: string;
  address: string;
  source: string;
  extras: { label: string; value: string }[];
  enquiry: { id: string; number: string } | null;
  fee: FeeDto | null;
  rteAllotmentNo: string | null;
  createdBy: string;
  createdAt: number;
  documents: AppDocumentDto[];
  docsSummary: { mandatory: number; verified: number; uploaded: number; missing: number };
  interaction: InteractionDto;
  decisions: DecisionDto[];
  waitlist: { position: number; since: number; reason: string } | null;
  offer: OfferDto | null;
  admission: { studentId: string; admissionNo: string; divisionLabel: string; classLabel: string; at: number; by: string } | null;
  timeline: TimelineItemDto[];
  seat: SeatRowDto;
  noSeat: boolean;
  nextStep: string;
  decision: DecisionPanelDto;
  confirm: ConfirmPreviewDto | null;
  /** Parent links (no login): shown to the desk so they can be sent again. */
  links: { documents: string; offer: string };
  can: {
    uploadDocs: boolean;
    verifyDocs: boolean;
    sendToPrincipal: boolean;
    withdraw: boolean;
    sendOffer: boolean;
    extendOffer: boolean;
    recordFee: boolean;
    confirm: boolean;
  };
  /** Why an action is off, keyed by action name (sendToPrincipal, withdraw, extendOffer, sendOffer, recordFee). */
  reasons: Record<string, string>;
  readOnlyReason: string | null;
}

/* ---------- actions ---------- */

export interface DocUploadRequest {
  fileName: string;
  size: number;
}

export interface DocRejectRequest {
  reason: string;
}

export interface InteractionScheduleRequest {
  date: string;
  time: string;
  mode: string;
}

export interface InteractionResultRequest {
  result: string;
  remarks?: string;
}

export interface OfferTermsInput {
  days: number;
  amount: number;
  language: OfferLanguage;
}

export interface DecisionRequest {
  kind: DecisionKind;
  note?: string;
  /** Offer terms: needed for an Approve. */
  offer?: OfferTermsInput;
  /** Age relaxation outcome, decided with the first decision when the application asks for it. */
  relaxation?: 'granted' | 'refused';
}

export interface SendOfferRequest extends OfferTermsInput {
  /** Waitlist offers: why this child is offered before position 1. */
  note?: string;
}

export interface ExtendOfferRequest {
  days: number;
}

export interface RecordFeeRequest {
  mode: PayMode;
  reference?: string;
  date?: string;
}

export interface ConfirmAdmissionRequest {
  divisionId: string;
  /** The admission fee received: needed unless RTE or paid online. */
  fee?: RecordFeeRequest;
}

export interface ConfirmResultDto {
  studentId: string;
  admissionNo: string;
  name: string;
  classLabel: string;
  divisionLabel: string;
  roll: number | null;
  familyId: string;
  /** Set when the child joined a family that already existed. */
  linkedFamily: string | null;
  documentsCopied: number;
}

export interface WithdrawRequest {
  reason: string;
}

/* ---------- waitlist ---------- */

export interface WaitlistRowDto {
  id: string;
  number: string;
  position: number;
  name: string;
  quota: Quota;
  since: number;
  reason: string;
  mobile: string;
}

export interface WaitlistClassDto {
  classKey: ClassKey;
  classLabel: string;
  waiting: number;
  free: number;
  /** A seat is free and someone waits: shown as a banner. */
  seatFree: boolean;
}

export interface WaitlistDto {
  schoolId: string;
  schoolName: string;
  year: YearBriefDto | null;
  classes: WaitlistClassDto[];
  /** The class of the rows. */
  classKey: ClassKey | null;
  items: WaitlistRowDto[];
  defaults: { days: number; amount: number; language: OfferLanguage };
  can: { offer: boolean };
  /** Why Offer seat is off for everyone (read-only role or frozen school), or null. */
  readOnlyReason: string | null;
}

export interface WaitlistQuery {
  schoolId: string;
  classKey?: string;
}

/* ---------- parent pages (no login) ---------- */

export interface PublicDocDto {
  id: string;
  label: string;
  mandatory: boolean;
  status: AppDocStatus;
  statusLabel: string;
  fileName: string | null;
  rejectReason: string | null;
  canUpload: boolean;
}

export interface PublicApplicationDto {
  schoolName: string;
  number: string;
  childName: string;
  classLabel: string;
  yearName: string;
  stage: ApplicationStage;
  stageLabel: string;
  documents: PublicDocDto[];
  /** Mandatory papers still to upload or fix. */
  documentsLeft: number;
  /** The school has the application and the parent can still upload. */
  uploadOpen: boolean;
  offer: {
    status: OfferStatus;
    amount: number;
    validUntil: string;
    daysLeft: number;
    expired: boolean;
    paid: OfferDto['paid'];
    free: boolean;
    language: OfferLanguage;
  } | null;
  /** "Your child is on the waitlist" and similar, for a parent who opens the offer link early. */
  statusText: string;
}

export interface PublicRegisterDto {
  schoolName: string;
  /** 'form': show the form. 'registered': this child is registered already. 'closed': admissions are closed. */
  state: 'form' | 'registered' | 'closed';
  yearName: string;
  classes: { key: ClassKey; label: string; medium: string; minAge: number }[];
  cutoffDate: string;
  fee: number;
  extras: string[];
  prefill: Omit<RegistrationPrefillDto, 'enquiryId' | 'enquiryNumber'> | null;
  registered: { number: string; documentsPath: string; receiptNo: string | null } | null;
  sources: string[];
}

export interface PublicOtpDto {
  challengeId: string;
  maskedMobile: string;
  resendAfterSec: number;
}

export interface PublicRegisterRequest extends Omit<RegisterRequest, 'enquiryId' | 'quota' | 'fee' | 'ageRelaxationReason'> {
  challengeId: string;
  otp: string;
}

export interface PublicRegisterResultDto {
  number: string;
  receiptNo: string | null;
  feeAmount: number;
  documentsPath: string;
}

export interface PublicPayResultDto {
  reference: string;
  amount: number;
}
