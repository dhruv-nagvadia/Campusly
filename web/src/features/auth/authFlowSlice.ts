import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { ConsoleChallengeDto, OtpChallengeDto } from '@/api/dto/auth';

/**
 * Sign-in steps that span several screens: the OTP challenge started on "Sign in" and read by
 * "Enter OTP", the console challenge, and the invite being accepted. Survives a page refresh.
 */

/** Why the code was sent: signing in, or verifying the number to start a Trust (flow 2). */
export type ChallengePurpose = 'signin' | 'signup';

export interface AuthFlowState {
  challenge: (OtpChallengeDto & { mobile: string; startedAt: number; purpose: ChallengePurpose }) | null;
  /** Set when the OTP was started from an invite link (screen 10). */
  inviteToken: string | null;
  console: (ConsoleChallengeDto & { email: string; startedAt: number }) | null;
}

export const initialAuthFlowState: AuthFlowState = { challenge: null, inviteToken: null, console: null };

const slice = createSlice({
  name: 'authFlow',
  initialState: initialAuthFlowState,
  reducers: {
    challengeStarted(state, action: PayloadAction<{ challenge: OtpChallengeDto; mobile: string; inviteToken?: string; purpose?: ChallengePurpose }>) {
      state.challenge = { ...action.payload.challenge, mobile: action.payload.mobile, startedAt: Date.now(), purpose: action.payload.purpose ?? 'signin' };
      state.inviteToken = action.payload.inviteToken ?? null;
    },
    /** Resend replaced the code: keep the mobile, restart the timers. */
    challengeResent(state, action: PayloadAction<OtpChallengeDto>) {
      if (state.challenge) state.challenge = { ...state.challenge, ...action.payload, startedAt: Date.now() };
    },
    challengeCleared(state) {
      state.challenge = null;
      state.inviteToken = null;
    },
    consoleChallengeStarted(state, action: PayloadAction<{ challenge: ConsoleChallengeDto; email: string }>) {
      state.console = { ...action.payload.challenge, email: action.payload.email, startedAt: Date.now() };
    },
    consoleChallengeCleared(state) {
      state.console = null;
    },
  },
});

export const { challengeStarted, challengeResent, challengeCleared, consoleChallengeStarted, consoleChallengeCleared } =
  slice.actions;
export default slice.reducer;
