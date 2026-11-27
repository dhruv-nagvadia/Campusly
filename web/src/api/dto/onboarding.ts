import type { AuthResult } from './auth';

/** Flow 2: Organization onboarding (self sign-up). The plan and payment are chosen per school in flow 4. Contract: docs/flows/2-organization-onboarding/0-requirements.md */

/** Everything the wizard collects. Optional while it is only a draft. */
export interface OnboardingData {
  trustName: string;
  city: string;
  pan: string;
  ownerName: string;
  ownerEmail: string;
}

export interface DraftDto {
  /** Wizard step to continue at, 1 to 3 (Trust, Owner, Review). */
  step: number;
  data: Partial<OnboardingData>;
  savedAt: string;
  keepUntil: string;
}

export interface SignupVerifyResult {
  /** Token for the onboarding calls only. It is not a sign-in session. */
  token: string;
  mobile: string;
  maskedMobile: string;
  draft: DraftDto | null;
  /** A saved draft was found but was older than 1 year, so it was removed. */
  draftExpired: boolean;
}

export interface DraftSaveRequest {
  step: number;
  data: Partial<OnboardingData>;
}

export interface NameCheckQuery {
  name: string;
  city: string;
}

export interface TrialCheckDto {
  eligible: boolean;
  /** Length of the free trial, from the billing catalogue. */
  trialDays: number;
}

export interface CreateOrganizationRequest {
  data: OnboardingData;
  acceptedTerms: boolean;
}

export interface CreateOrganizationResult extends AuthResult {
  /** The free trial starts on the first school, not here (docs/reference/billing-model.md). */
  organization: { name: string; trialAvailable: boolean; trialDays: number };
}
