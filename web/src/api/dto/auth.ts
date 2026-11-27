import type { RoleKey, WorkspaceKind } from '@/domain/roles';

/** Flow 1: Login and access. Endpoint contract: docs/flows/1-login-and-access/0-requirements.md */

export interface WorkspaceDto {
  id: string;
  kind: WorkspaceKind;
  roleKey: RoleKey;
  roleLabel: string;
  /** Trustee level (Owner, Full access, Approver, View only), when the role is trustee. */
  level?: string;
  organization: { id: string; name: string };
  school?: { id: string; name: string; code: string };
  status: 'active' | 'paused';
  /** Shown on a paused card, e.g. "Access paused". */
  pausedReason?: string;
  lastUsedAt?: string;
  /** Present when the organization's trial ended without payment: every action is blocked (flow 2, screen 14). */
  billingBlock?: { since: string; dataKeptUntil: string };
}

export interface ProfileOption {
  id: string;
  kind: 'student' | 'parent';
  name: string;
  /** "Student · Class 5-A" or "Parent of Aarav". */
  subtitle: string;
  paused?: boolean;
  pausedReason?: string;
}

export interface SessionUser {
  id: string;
  name: string;
  initials: string;
  mobileMasked: string;
  email?: string;
  language: 'en';
}

export interface SessionDto {
  sessionId: string;
  surface: 'school' | 'console';
  user: SessionUser;
  workspaces: WorkspaceDto[];
  activeWorkspaceId: string | null;
  privacyNotice: { currentVersion: string; acceptedVersion: string | null; updatedOn: string };
  parentConsent: { required: boolean; given: boolean };
  /** Present when one mobile is both a student login and a parent (screen 16). */
  sharedNumber: { profiles: ProfileOption[]; chosenProfileId: string | null } | null;
  /** Console only: the second factor was completed for this session. */
  twoStepDone: boolean;
  idleExpiresAt: string;
}

export interface AuthResult {
  token: string;
  session: SessionDto;
}

export interface OtpChallengeDto {
  challengeId: string;
  maskedMobile: string;
  expiresInSec: number;
  resendAfterSec: number;
  channel: 'sms' | 'whatsapp';
}

export interface OtpRequest {
  mobile: string;
}

export interface OtpVerifyRequest {
  challengeId: string;
  otp: string;
}

export interface EmailSignInRequest {
  email: string;
  password: string;
}

export interface InviteDto {
  token: string;
  status: 'valid' | 'expired' | 'revoked' | 'accepted';
  invitedBy: string;
  organizationName: string;
  schoolName?: string;
  roleLabel: string;
  validUntil: string;
  maskedMobile: string;
}

export interface DeviceDto {
  id: string;
  name: string;
  platform: string;
  city: string;
  firstSeenAt: string;
  lastActiveAt: string;
  current: boolean;
}

export interface ConsentRequest {
  /** Purpose keys the parent turned on. `school_records` is required. */
  purposes: string[];
}

/* ---------- Platform console ---------- */

export interface ConsoleSignInRequest {
  email: string;
  password: string;
}

export interface ConsoleChallengeDto {
  challengeId: string;
  /** True when no authenticator is set up yet: go to setup (screen 19). */
  needsSetup: boolean;
  maskedMobile: string;
  backupCodesLeft: number;
}

export interface ConsoleTwoStepRequest {
  challengeId: string;
  method: 'totp' | 'sms' | 'backup';
  code: string;
}

export interface AuthenticatorSetupDto {
  secret: string;
  otpauthUrl: string;
}

export interface AuthenticatorVerifyResult {
  backupCodes: string[];
}
