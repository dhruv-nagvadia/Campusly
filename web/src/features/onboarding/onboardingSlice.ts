import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { CreateOrganizationResult, DraftDto, OnboardingData, SignupVerifyResult } from '@/api/dto/onboarding';

/**
 * Flow 2 wizard state: the verified-number token, what the person has typed so far and the saved
 * draft. Survives a page refresh. The server keeps the draft for 1 year; this is the working copy.
 */

export interface OnboardingState {
  /** Token for /onboarding calls. It is not a sign-in session. */
  token: string | null;
  mobile: string | null;
  maskedMobile: string | null;
  data: Partial<OnboardingData>;
  /** Present when a saved draft was found after the OTP (screen 2). */
  draft: Pick<DraftDto, 'step' | 'savedAt' | 'keepUntil'> | null;
  /** A draft older than 1 year was removed when the number was verified. */
  draftExpired: boolean;
  /** The server said the verified-number token timed out. */
  ended: boolean;
  /** The organization that was just created; read by the Welcome screen. */
  created: CreateOrganizationResult['organization'] | null;
}

export const initialOnboardingState: OnboardingState = {
  token: null,
  mobile: null,
  maskedMobile: null,
  data: {},
  draft: null,
  draftExpired: false,
  ended: false,
  created: null,
};

const slice = createSlice({
  name: 'onboarding',
  initialState: initialOnboardingState,
  reducers: {
    numberVerified(_state, action: PayloadAction<SignupVerifyResult>) {
      const { token, mobile, maskedMobile, draft, draftExpired } = action.payload;
      return {
        token,
        mobile,
        maskedMobile,
        data: draft?.data ?? {},
        draft: draft ? { step: draft.step, savedAt: draft.savedAt, keepUntil: draft.keepUntil } : null,
        draftExpired,
        ended: false,
        created: null,
      };
    },
    dataChanged(state, action: PayloadAction<Partial<OnboardingData>>) {
      state.data = { ...state.data, ...action.payload };
    },
    draftSaved(state, action: PayloadAction<DraftDto>) {
      state.draft = { step: action.payload.step, savedAt: action.payload.savedAt, keepUntil: action.payload.keepUntil };
    },
    /** "Start again": the saved draft was deleted. */
    draftDiscarded(state) {
      state.data = {};
      state.draft = null;
      state.draftExpired = false;
    },
    draftExpiredSeen(state) {
      state.draftExpired = false;
    },
    /** The verified-number token timed out (SIGNUP_ENDED). */
    onboardingEnded() {
      return { ...initialOnboardingState, ended: true };
    },
    /** The organization was created: drop the wizard data, keep what Welcome needs. */
    organizationCreated(_state, action: PayloadAction<CreateOrganizationResult['organization']>) {
      return { ...initialOnboardingState, created: action.payload };
    },
    onboardingCleared() {
      return initialOnboardingState;
    },
  },
});

export const { numberVerified, dataChanged, draftSaved, draftDiscarded, draftExpiredSeen, onboardingEnded, organizationCreated, onboardingCleared } = slice.actions;
export default slice.reducer;

export interface WithOnboarding {
  onboarding: OnboardingState;
}

export const selectOnboardingToken = (s: WithOnboarding) => s.onboarding.token;

/** Where a verified number goes first: the resume screen when a draft exists (or just expired), else the first step. */
export function entryPath(s: OnboardingState): string {
  if (!s.token) return '/start';
  return s.draft || s.draftExpired ? '/start/resume' : '/start/trust';
}
