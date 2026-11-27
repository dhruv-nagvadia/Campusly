import type { AccessLevel, GovernanceRole } from '@/domain/access';
import type { DocumentGroup, DocumentStatus, NeededFor, RegisteredAs } from '@/domain/documents';

/** Flow 3: Owner first run. REST contract: docs/flows/3-owner-first-run/0-requirements.md section 12 */

export type Language = 'en' | 'gu' | 'hi';
export type Timezone = 'Asia/Kolkata' | 'Asia/Dubai' | 'Asia/Singapore';

/** Everything the Edit profile drawer saves. */
export interface TrustProfileInput {
  registeredAs: RegisteredAs;
  legalName: string;
  registrationNo: string;
  /** yyyy-mm-dd or empty. */
  registrationDate: string;
  pan: string;
  twelveAB: string;
  eightyG: string;
  gstRegistered: boolean;
  /** Only when gstRegistered. */
  gstin: string;
  address: string;
  city: string;
  district: string;
  pin: string;
  state: string;
  officialEmail: string;
  phone: string;
  website: string;
  language: Language;
  timezone: Timezone;
  /** File name of the chosen logo; empty to remove it. */
  logoName: string;
}

export interface TrustProfileDto extends Omit<TrustProfileInput, 'registeredAs' | 'gstRegistered'> {
  registeredAs: RegisteredAs | null;
  gstRegistered: boolean | null;
  financialYear: string;
  /** Required fields still empty, as screen labels. Empty when the profile is complete. */
  missing: string[];
  /** Warning shown beside the GSTIN: characters 3 to 12 differ from the PAN. */
  gstinWarning: string | null;
}

export interface DocumentDto {
  typeKey: string;
  label: string;
  group: DocumentGroup;
  required: boolean;
  neededFor: NeededFor;
  hint?: string;
  /** False when the Trust changed "Registered as" and this document no longer applies. */
  applies: boolean;
  status: DocumentStatus;
  /** Why a new file is needed. */
  reason?: string;
  fileName?: string;
  size?: number;
  uploadedAt?: string;
  uploadedBy?: string;
  /** Number of files kept, including the current one. */
  versions: number;
}

export interface DocumentsDto {
  registeredAs: RegisteredAs | null;
  items: DocumentDto[];
  requiredTotal: number;
  requiredUploaded: number;
}

export interface DocumentVersionDto {
  fileName: string;
  size: number;
  uploadedAt: string;
  uploadedBy: string;
  status: DocumentStatus;
  current: boolean;
}

export interface UploadDocumentRequest {
  typeKey: string;
  fileName: string;
  size: number;
  /** The Owner agreed that the verification team may open the file. */
  consent: boolean;
}

export interface AgreementDto {
  version: string;
  updatedOn: string;
  summary: string[];
  /** Full text, one paragraph per entry. */
  text: string[];
  accepted: boolean;
  acceptedBy?: string;
  acceptedAt?: string;
}

export type MemberStatus = 'active' | 'pending' | 'expired';

export interface MemberDto {
  /** Assignment id: the member in this Trust. */
  id: string;
  personId: string;
  name: string;
  mobile: string;
  email?: string;
  isYou: boolean;
  governanceRole: GovernanceRole;
  level: AccessLevel;
  /** 'all' or the ids of the schools the member can see. */
  branchAccess: 'all' | string[];
  /** "All branches" or the school names. */
  schoolsLabel: string;
  status: MemberStatus;
  lastActiveAt?: string;
  invitedAt?: string;
  expiresAt?: string;
}

export interface MembersDto {
  members: MemberDto[];
  ownerCount: number;
  maxOwners: number;
  schools: { id: string; name: string }[];
}

export interface InviteMemberRequest {
  name: string;
  mobile: string;
  email?: string;
  governanceRole: GovernanceRole;
  level: Exclude<AccessLevel, 'Owner'>;
  branchAccess: 'all' | string[];
}

export interface EditMemberRequest {
  email?: string;
  governanceRole: GovernanceRole;
  level: AccessLevel;
  branchAccess: 'all' | string[];
}

export type ChecklistStepKey = 'profile' | 'members' | 'branches' | 'documents' | 'agreement' | 'first_school';

export interface ChecklistStepDto {
  key: ChecklistStepKey;
  title: string;
  why: string;
  status: 'done' | 'todo' | 'locked';
  /** Shown instead of a button when status is locked. */
  lockedReason?: string;
  /** What to do first, shown as a button when status is locked, so a locked step always says how to unlock it. */
  lockedAction?: { label: string; to: string; ownerOnly?: boolean };
  buttonLabel: string;
  /** App route of the screen that does the step. */
  to: string;
  /** Owner-only steps (the agreement). */
  ownerOnly?: boolean;
  /** Members step can be skipped. */
  skippable?: boolean;
}

export interface TrialDto {
  daysLeft: number;
  endsOn: string;
}

export interface ChecklistDto {
  trustName: string;
  trial: TrialDto | null;
  steps: ChecklistStepDto[];
  done: number;
  total: number;
}

export interface HomeDto {
  trustName: string;
  trial: TrialDto | null;
  /** Subscription summary across the schools this person sees. */
  billing: { needAttention: number; nextEnd: { schoolName: string; endsOn: string } | null; trialAvailable: boolean };
  schools: { id: string; name: string; code: string; status: 'setting_up' | 'live' | 'suspended' | 'archived' }[];
  checklist: { done: number; total: number; next: ChecklistStepDto | null };
  members: { active: number; pending: number; expired: number };
  pendingInvites: MemberDto[];
}

export interface MakeOwnerChallenge {
  challengeId: string;
  /** Mobile of the person making the change (the code is sent here). */
  maskedMobile: string;
  expiresInSec: number;
  resendAfterSec: number;
}
