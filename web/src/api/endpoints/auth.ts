import { baseApi } from '../baseApi';
import type {
  AuthenticatorSetupDto,
  AuthenticatorVerifyResult,
  AuthResult,
  ConsentRequest,
  ConsoleChallengeDto,
  ConsoleSignInRequest,
  ConsoleTwoStepRequest,
  DeviceDto,
  EmailSignInRequest,
  InviteDto,
  OtpChallengeDto,
  OtpRequest,
  OtpVerifyRequest,
  SessionDto,
} from '../dto/auth';
import { challengeResent, challengeStarted, consoleChallengeCleared, consoleChallengeStarted, challengeCleared } from '@/features/auth/authFlowSlice';
import { sessionCleared, sessionStarted, sessionUpdated } from '@/features/session/sessionSlice';

/** Run `fn` with the response data when the request succeeds; failures are handled by the caller's hook. */
async function onSuccess<T>(queryFulfilled: Promise<{ data: T }>, fn: (data: T) => void): Promise<void> {
  try {
    const { data } = await queryFulfilled;
    fn(data);
  } catch {
    /* the error is returned to the component by the mutation hook */
  }
}

/** Flow 1: Login and access. REST contract: see docs/flows/1-login-and-access/0-requirements.md */

export const authApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /* ----- Mobile + OTP ----- */
    requestOtp: build.mutation<OtpChallengeDto, OtpRequest>({
      query: (body) => ({ url: '/auth/otp/request', method: 'POST', body }),
      async onQueryStarted(arg, { dispatch, queryFulfilled }) {
        await onSuccess(queryFulfilled, (data) => { dispatch(challengeStarted({ challenge: data, mobile: arg.mobile })); });
      },
    }),
    resendOtp: build.mutation<OtpChallengeDto, { challengeId: string }>({
      query: (body) => ({ url: '/auth/otp/resend', method: 'POST', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        await onSuccess(queryFulfilled, (data) => { dispatch(challengeResent(data)); });
      },
    }),
    verifyOtp: build.mutation<AuthResult, OtpVerifyRequest>({
      query: (body) => ({ url: '/auth/otp/verify', method: 'POST', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        await onSuccess(queryFulfilled, (data) => { dispatch(sessionStarted(data)); dispatch(challengeCleared()); });
      },
    }),

    /* ----- Email + password ----- */
    signInWithEmail: build.mutation<AuthResult, EmailSignInRequest>({
      query: (body) => ({ url: '/auth/email/sign-in', method: 'POST', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        await onSuccess(queryFulfilled, (data) => { dispatch(sessionStarted(data)); });
      },
    }),
    forgotPassword: build.mutation<{ sent: true }, { email: string }>({
      query: (body) => ({ url: '/auth/password/forgot', method: 'POST', body }),
    }),
    checkResetToken: build.query<{ valid: boolean; reason?: 'unknown' | 'used' | 'expired' }, string>({
      query: (token) => ({ url: `/auth/password/reset/${encodeURIComponent(token)}` }),
    }),
    resetPassword: build.mutation<{ ok: true }, { token: string; password: string }>({
      query: (body) => ({ url: '/auth/password/reset', method: 'POST', body }),
    }),

    /* ----- Invite ----- */
    getInvite: build.query<InviteDto, string>({
      query: (token) => ({ url: `/auth/invites/${encodeURIComponent(token)}` }),
    }),
    startInvite: build.mutation<OtpChallengeDto, { token: string; mobile: string }>({
      query: ({ token }) => ({ url: `/auth/invites/${encodeURIComponent(token)}/start`, method: 'POST' }),
      async onQueryStarted(arg, { dispatch, queryFulfilled }) {
        await onSuccess(queryFulfilled, (data) => { dispatch(challengeStarted({ challenge: data, mobile: arg.mobile, inviteToken: arg.token })); });
      },
    }),

    /* ----- Session ----- */
    getSession: build.query<SessionDto, void>({
      query: () => ({ url: '/auth/session' }),
      providesTags: ['Session'],
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(sessionUpdated(data));
        } catch {
          /* a 401 is handled by the base query (session ended) */
        }
      },
    }),
    switchWorkspace: build.mutation<SessionDto, { workspaceId: string }>({
      query: (body) => ({ url: '/auth/session/workspace', method: 'POST', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        await onSuccess(queryFulfilled, (data) => { dispatch(sessionUpdated(data)); });
      },
    }),
    chooseProfile: build.mutation<SessionDto, { profileId: string }>({
      query: (body) => ({ url: '/auth/profile', method: 'POST', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        await onSuccess(queryFulfilled, (data) => { dispatch(sessionUpdated(data)); });
      },
    }),
    acceptPrivacyNotice: build.mutation<SessionDto, { version: string }>({
      query: (body) => ({ url: '/auth/privacy/accept', method: 'POST', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        await onSuccess(queryFulfilled, (data) => { dispatch(sessionUpdated(data)); });
      },
    }),
    giveParentConsent: build.mutation<SessionDto, ConsentRequest>({
      query: (body) => ({ url: '/auth/consent', method: 'POST', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        await onSuccess(queryFulfilled, (data) => { dispatch(sessionUpdated(data)); });
      },
    }),
    declineParentConsent: build.mutation<{ ok: true }, void>({
      query: () => ({ url: '/auth/consent/decline', method: 'POST' }),
    }),
    signOut: build.mutation<{ ok: true }, void>({
      query: () => ({ url: '/auth/sign-out', method: 'POST' }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
        } catch {
          /* sign out locally even when the server cannot be reached */
        }
        dispatch(sessionCleared());
        dispatch(baseApi.util.resetApiState());
      },
    }),

    /* ----- Devices ----- */
    getDevices: build.query<DeviceDto[], void>({
      query: () => ({ url: '/auth/devices' }),
      providesTags: ['Devices'],
    }),
    signOutDevice: build.mutation<{ ok: true }, string>({
      query: (id) => ({ url: `/auth/devices/${encodeURIComponent(id)}`, method: 'DELETE' }),
      invalidatesTags: ['Devices'],
    }),
    signOutOtherDevices: build.mutation<{ ended: number }, void>({
      query: () => ({ url: '/auth/devices/sign-out-others', method: 'POST' }),
      invalidatesTags: ['Devices'],
    }),

    /* ----- Platform console ----- */
    consoleSignIn: build.mutation<ConsoleChallengeDto, ConsoleSignInRequest>({
      query: (body) => ({ url: '/console/auth/sign-in', method: 'POST', body }),
      async onQueryStarted(arg, { dispatch, queryFulfilled }) {
        await onSuccess(queryFulfilled, (data) => { dispatch(consoleChallengeStarted({ challenge: data, email: arg.email })); });
      },
    }),
    consoleSmsFallback: build.mutation<{ maskedMobile: string }, { challengeId: string }>({
      query: (body) => ({ url: '/console/auth/sms-fallback', method: 'POST', body }),
    }),
    consoleTwoStep: build.mutation<AuthResult, ConsoleTwoStepRequest>({
      query: (body) => ({ url: '/console/auth/two-step', method: 'POST', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        await onSuccess(queryFulfilled, (data) => { dispatch(sessionStarted(data)); dispatch(consoleChallengeCleared()); });
      },
    }),
    consoleSetupStart: build.mutation<AuthenticatorSetupDto, { challengeId: string }>({
      query: (body) => ({ url: '/console/auth/setup/start', method: 'POST', body }),
    }),
    consoleSetupVerify: build.mutation<AuthenticatorVerifyResult, { challengeId: string; code: string }>({
      query: (body) => ({ url: '/console/auth/setup/verify', method: 'POST', body }),
    }),
    consoleSetupComplete: build.mutation<AuthResult, { challengeId: string }>({
      query: (body) => ({ url: '/console/auth/setup/complete', method: 'POST', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        await onSuccess(queryFulfilled, (data) => { dispatch(sessionStarted(data)); dispatch(consoleChallengeCleared()); });
      },
    }),
  }),
});

export const {
  useRequestOtpMutation,
  useResendOtpMutation,
  useVerifyOtpMutation,
  useSignInWithEmailMutation,
  useForgotPasswordMutation,
  useCheckResetTokenQuery,
  useResetPasswordMutation,
  useGetInviteQuery,
  useStartInviteMutation,
  useGetSessionQuery,
  useSwitchWorkspaceMutation,
  useChooseProfileMutation,
  useAcceptPrivacyNoticeMutation,
  useGiveParentConsentMutation,
  useDeclineParentConsentMutation,
  useSignOutMutation,
  useGetDevicesQuery,
  useSignOutDeviceMutation,
  useSignOutOtherDevicesMutation,
  useConsoleSignInMutation,
  useConsoleSmsFallbackMutation,
  useConsoleTwoStepMutation,
  useConsoleSetupStartMutation,
  useConsoleSetupVerifyMutation,
  useConsoleSetupCompleteMutation,
} = authApi;
