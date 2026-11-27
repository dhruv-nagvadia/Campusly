import type { AdmissionDocType, DocRule, EnquiryChannel, EnquiryStage, ExtraField, PayMode, Quota, RteImportKey, VisitStatus } from '@/domain/admissions';
import type { DueState } from '@/domain/enquiries';
import type { ClassKey } from '@/domain/school';

/**
 * Flow 10 (C) DTOs: enquiries, follow-ups, visits, share link, registration fees, RTE import, admission settings, public enquiry.
 * Contract: docs/flows/10-enquiry-registration-admission/0-requirements.md section 14C.
 */

export interface YearRefDto {
  id: string;
  name: string;
}

export interface ClassChoiceDto {
  key: ClassKey;
  label: string;
}

/** A staff member who can own an enquiry or host a visit. */
export interface OwnerOptionDto {
  staffId: string;
  name: string;
  roleLabel: string;
}

/* ---------- board (screen 1) ---------- */

export interface EnquiryCardDto {
  id: string;
  number: string;
  childName: string;
  classKey: ClassKey | null;
  classLabel: string | null;
  parentName: string;
  mobile: string;
  source: string;
  channel: EnquiryChannel;
  stage: EnquiryStage;
  ownerStaffId: string;
  ownerName: string;
  nextFollowUp: string | null;
  due: DueState;
  overdueDays: number;
}

export interface EnquiryBoardQuery {
  schoolId: string;
  q?: string;
  classKey?: string;
  ownerId?: string;
  source?: string;
  due?: boolean;
}

export interface EnquiryBoardDto {
  schoolId: string;
  schoolName: string;
  year: YearRefDto | null;
  /** Admissions open (the public link works). The desk can add enquiries either way. */
  open: boolean;
  today: string;
  /** Top 4 sources this season. */
  sources: { source: string; count: number }[];
  stageCounts: Record<EnquiryStage, number>;
  /** Open enquiries whose follow-up is due today or late (whole season, filters ignored). */
  dueCount: number;
  /** Enquiries of the season before filters. */
  total: number;
  items: EnquiryCardDto[];
  options: { classes: ClassChoiceDto[]; owners: OwnerOptionDto[]; sources: string[] };
  /** Who the Owner field of the Add form offers; false means it is fixed to the person themselves. */
  canChooseOwner: boolean;
  selfStaffId: string | null;
  can: { add: boolean; share: boolean };
  readOnlyReason: string | null;
}

/* ---------- add (screen 2) ---------- */

export interface AddEnquiryRequest {
  firstName: string;
  lastName: string;
  gender?: string;
  dob?: string;
  classKey?: string;
  parentName: string;
  mobile: string;
  channel: string;
  source: string;
  referredBy?: string;
  note?: string;
  nextFollowUp: string;
  ownerStaffId?: string;
}

export interface AddEnquiryResultDto {
  enquiryId: string;
  number: string;
  message: string;
}

/* ---------- detail (screen 3) ---------- */

export interface FollowUpDto {
  id: string;
  at: number;
  by: string;
  note: string;
  stageTo: EnquiryStage | null;
  nextFollowUp: string | null;
}

export interface VisitDto {
  id: string;
  date: string;
  slot: string;
  hostStaffId: string;
  hostName: string;
  status: VisitStatus;
  note: string | null;
  bookedBy: string;
  bookedAt: number;
}

export interface EnquiryDetailDto {
  id: string;
  schoolId: string;
  schoolName: string;
  number: string;
  firstName: string;
  lastName: string;
  childName: string;
  gender: string | null;
  dob: string | null;
  classKey: ClassKey | null;
  classLabel: string | null;
  parentName: string;
  mobile: string;
  channel: EnquiryChannel;
  source: string;
  referredBy: string | null;
  note: string | null;
  linkTag: string | null;
  consent: boolean;
  stage: EnquiryStage;
  ownerStaffId: string;
  ownerName: string;
  nextFollowUp: string | null;
  due: DueState;
  overdueDays: number;
  lostReason: string | null;
  lostNote: string | null;
  application: { id: string; number: string; path: string } | null;
  /** Desk registration form, with this enquiry filled in. Null when the child is registered or lost. */
  registerPath: string | null;
  followUps: FollowUpDto[];
  visits: VisitDto[];
  createdAt: number;
  createdBy: string;
  today: string;
  slotLimit: number;
  owners: OwnerOptionDto[];
  hosts: OwnerOptionDto[];
  can: {
    /** Notes, stage moves, visits, Mark lost. */
    edit: boolean;
    register: boolean;
    reassign: boolean;
  };
  /** Why Register this child is disabled (or null). */
  registerReason: string | null;
  readOnlyReason: string | null;
}

export interface FollowUpRequest {
  note: string;
  stage?: string;
  nextFollowUp?: string;
}

export interface LostRequest {
  reason: string;
  note?: string;
}

/* ---------- visits (screen 4) ---------- */

export interface VisitSlotsDto {
  date: string;
  working: boolean;
  /** Why the day is not a working day (or null). */
  reason: string | null;
  limit: number;
  slots: { slot: string; label: string; booked: number; left: number; full: boolean }[];
}

export interface BookVisitRequest {
  date: string;
  slot: string;
  hostStaffId: string;
  note?: string;
  confirmOverLimit?: boolean;
}

export interface VisitStatusRequest {
  status: 'visited' | 'no_show' | 'cancelled';
}

export interface EnquiryChangeDto {
  enquiry: EnquiryDetailDto;
  message: string;
}

/* ---------- follow-ups (screen 6) ---------- */

export interface FollowUpRowDto {
  id: string;
  number: string;
  childName: string;
  classLabel: string | null;
  parentName: string;
  mobile: string;
  stage: EnquiryStage;
  nextFollowUp: string;
  due: DueState;
  overdueDays: number;
}

export interface FollowUpGroupDto {
  ownerStaffId: string;
  ownerName: string;
  items: FollowUpRowDto[];
}

export interface FollowUpsDto {
  schoolId: string;
  schoolName: string;
  today: string;
  /** all: every owner; own: only the caller's enquiries. */
  scope: 'all' | 'own';
  counts: { dueToday: number; overdue: number; overdueMore: number };
  escalationDays: number;
  groups: FollowUpGroupDto[];
  owners: OwnerOptionDto[];
  can: { reassign: boolean };
  /** Why Reassign is disabled (or null). */
  reassignReason: string | null;
  readOnlyReason: string | null;
}

export interface ReassignRequest {
  enquiryIds: string[];
  ownerStaffId: string;
}

export interface ReassignResultDto {
  moved: number;
  message: string;
}

/* ---------- share link (screen 5) ---------- */

export interface ShareLinkDto {
  schoolName: string;
  schoolCode: string;
  /** /admission/BOP or /admission/BOP?tag=hoarding. The screen adds the site address. */
  path: string;
  tag: string | null;
  open: boolean;
  can: { share: boolean };
  readOnlyReason: string | null;
}

/* ---------- registration fees (screen 8) ---------- */

export type FeeStatus = 'received' | 'cancel_requested' | 'cancelled';

export interface FeeRowDto {
  applicationId: string;
  applicationNumber: string;
  childName: string;
  classLabel: string;
  amount: number;
  mode: PayMode;
  reference: string;
  collectedBy: string;
  at: number;
  receiptNo: string;
  status: FeeStatus;
  quota: Quota;
  cancel: { requestedBy: string; reason: string; at: number; decidedBy: string | null; approved: boolean | null; decisionNote: string | null } | null;
  /** The person may ask to cancel this receipt now. */
  canRequest: boolean;
  /** The person may approve or refuse the cancellation now (never the maker). */
  canDecide: boolean;
  /** Why the person cannot decide a pending cancellation (or null). */
  decideReason: string | null;
}

export interface FeesDto {
  schoolId: string;
  schoolName: string;
  year: YearRefDto | null;
  counters: { today: { amount: number; count: number }; season: { amount: number; count: number }; cash: { amount: number; count: number }; upiCard: { amount: number; count: number } };
  rows: FeeRowDto[];
  total: number;
  pendingCancellations: number;
  can: { requestCancel: boolean; approveCancel: boolean };
  /** Why Request cancellation is disabled (or null). */
  requestReason: string | null;
  readOnlyReason: string | null;
}

export interface CancelRequestBody {
  reason: string;
}

export interface CancelDecisionBody {
  approve: boolean;
  note?: string;
}

/* ---------- RTE import (screen 15) ---------- */

export interface RteImportRowDto {
  row: number;
  /** Mapped values by field key. */
  cells: Partial<Record<RteImportKey, string>>;
  status: 'ok' | 'duplicate' | 'error';
  message: string | null;
}

export interface RteImportItemDto {
  id: string;
  round: number;
  fileName: string;
  rowCount: number;
  added: number;
  skipped: number;
  importedBy: string;
  importedAt: number;
}

export interface RteImportStateDto {
  schoolId: string;
  schoolName: string;
  year: YearRefDto | null;
  rteClass: ClassChoiceDto | null;
  /** Seats reserved for RTE in the entry class, those already taken by RTE applications, and what is left. */
  seats: { reserved: number; taken: number; left: number };
  history: RteImportItemDto[];
  nextRound: number;
  can: { import: boolean };
  /** Why Import is not possible (or null). */
  reason: string | null;
  readOnlyReason: string | null;
}

export interface RteImportRequest {
  fileName: string;
  round: number;
  headers: string[];
  rows: string[][];
  mapping: Record<string, number | null>;
}

export interface RteCheckDto {
  fileName: string;
  round: number;
  /** Rows that would be added, skipped as duplicates, and with errors. */
  summary: { toAdd: number; duplicates: number; errors: number; total: number; seatsLeft: number };
  /** Required fields still without a column. */
  missing: string[];
  rows: RteImportRowDto[];
  /** Fields that are mapped, in order, for the table header. */
  fields: RteImportKey[];
}

export interface RteImportResultDto {
  importId: string;
  added: number;
  skipped: number;
  message: string;
}

/* ---------- admission settings (screen 16) ---------- */

export interface SettingsValues {
  yearId: string | null;
  open: boolean;
  cutoffDate: string;
  minAge: Record<string, number>;
  registrationFee: number;
  offerDays: number;
  interactionFromClass: ClassKey | null;
  rteClass: ClassKey | null;
  rtePercent: number;
  managementLimit: Record<string, number>;
  docRules: DocRule[];
  extras: ExtraField[];
  visitSlotLimit: number;
  escalationDays: number;
}

export interface SettingsYearDto {
  id: string;
  name: string;
  status: 'upcoming' | 'current' | 'closed';
  classCount: number;
}

export interface SettingsClassDto {
  key: ClassKey;
  label: string;
  /** Seats of the class in the chosen year (0 when the year has no such class). */
  capacity: number;
}

export interface AdmissionSettingsDto {
  schoolId: string;
  schoolName: string;
  values: SettingsValues;
  /** Years that can be chosen (Current and Upcoming). */
  years: SettingsYearDto[];
  classes: SettingsClassDto[];
  /** Applications exist, so the year cannot change. */
  applicationsExist: boolean;
  yearLockedReason: string | null;
  saved: boolean;
  updatedBy: string | null;
  updatedAt: number | null;
  docTypes: { type: AdmissionDocType; label: string }[];
  can: { edit: boolean };
  readOnlyReason: string | null;
}

/* ---------- public enquiry form (screen 17) ---------- */

export interface PublicSchoolDto {
  schoolName: string;
  schoolCode: string;
  open: boolean;
  classes: ClassChoiceDto[];
  sources: string[];
  prospectusPath: string;
}

export interface PublicOtpRequest {
  firstName: string;
  lastName: string;
  dob?: string;
  classKey: string;
  parentName: string;
  mobile: string;
  source: string;
  referredBy?: string;
  consent: boolean;
  tag?: string;
}

export interface PublicOtpDto {
  challengeId: string;
  maskedMobile: string;
  expiresInSec: number;
  resendAfterSec: number;
}

export interface PublicSubmitRequest extends PublicOtpRequest {
  challengeId: string;
  otp: string;
}

export interface PublicDoneDto {
  message: string;
  prospectusPath: string;
}
