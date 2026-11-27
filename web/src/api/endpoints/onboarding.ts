import { baseApi } from '../baseApi';
import type { OtpChallengeDto } from '../dto/auth';
import type {
  CreateOrganizationRequest,
  CreateOrganizationResult,
  DraftDto,
  DraftSaveRequest,
  NameCheckQuery,
  SignupVerifyResult,
  TrialCheckDto,
} from '../dto/onboarding';
import { challengeCleared, challengeResent, challengeStarted } from '@/features/auth/authFlowSlice';
import { draftDiscarded, draftSaved, numberVerified, organizationCreated } from '@/features/onboarding/onboardingSlice';
import { sessionStarted } from '@/features/session/sessionSlice';

/** Flow 2: Organization onboarding, path A. REST contract: docs/flows/2-organization-onboarding/0-requirements.md section 16 */

export const onboardingApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    requestSignupOtp: build.mutation<OtpChallengeDto, { mobile: string }>({
      query: (body) => ({ url: '/onboarding/otp/request', method: 'POST', body }),
      async onQueryStarted(arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(challengeStarted({ challenge: data, mobile: arg.mobile, purpose: 'signup' }));
        } catch {
          /* the error reaches the component through the mutation hook */
        }
      },
    }),
    resendSignupOtp: build.mutation<OtpChallengeDto, { challengeId: string }>({
      query: (body) => ({ url: '/onboarding/otp/resend', method: 'POST', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(challengeResent(data));
        } catch {
          /* handled by the caller */
        }
      },
    }),
    verifySignupOtp: build.mutation<SignupVerifyResult, { challengeId: string; otp: string }>({
      query: (body) => ({ url: '/onboarding/otp/verify', method: 'POST', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(numberVerified(data));
          dispatch(challengeCleared());
        } catch {
          /* handled by the caller */
        }
      },
    }),

    /** Called on demand when the person presses Next on the Trust screen. */
    checkTrustName: build.query<{ exists: boolean }, NameCheckQuery>({
      query: (params) => ({ url: '/onboarding/check-name', params: { ...params } }),
    }),
    checkTrial: build.query<TrialCheckDto, string>({
      query: (pan) => ({ url: '/onboarding/trial-check', params: { pan } }),
    }),

    saveDraft: build.mutation<DraftDto, DraftSaveRequest>({
      query: (body) => ({ url: '/onboarding/draft', method: 'PUT', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(draftSaved(data));
        } catch {
          /* handled by the caller */
        }
      },
    }),
    deleteDraft: build.mutation<{ ok: true }, void>({
      query: () => ({ url: '/onboarding/draft', method: 'DELETE' }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          dispatch(draftDiscarded());
        } catch {
          /* handled by the caller */
        }
      },
    }),

    createOrganization: build.mutation<CreateOrganizationResult, CreateOrganizationRequest>({
      query: (body) => ({ url: '/onboarding/organizations', method: 'POST', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(sessionStarted(data));
          dispatch(organizationCreated(data.organization));
        } catch {
          /* handled by the caller: nothing was created */
        }
      },
    }),
  }),
});

export const {
  useRequestSignupOtpMutation,
  useResendSignupOtpMutation,
  useVerifySignupOtpMutation,
  useLazyCheckTrustNameQuery,
  useCheckTrialQuery,
  useSaveDraftMutation,
  useDeleteDraftMutation,
  useCreateOrganizationMutation,
} = onboardingApi;
