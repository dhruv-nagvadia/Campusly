import type { OtpChallengeDto } from '../dto/auth';
import { baseApi } from '../baseApi';
import type {
  ApplicationDto,
  ApplicationListDto,
  ApplicationListQuery,
  ConfirmAdmissionRequest,
  ConfirmResultDto,
  DecisionRequest,
  DocRejectRequest,
  DocUploadRequest,
  ExtendOfferRequest,
  InteractionResultRequest,
  InteractionScheduleRequest,
  PublicApplicationDto,
  PublicPayResultDto,
  PublicRegisterDto,
  PublicRegisterRequest,
  PublicRegisterResultDto,
  RecordFeeRequest,
  RegisterRequest,
  RegisterResultDto,
  RegistrationCheckDto,
  RegistrationOptionsDto,
  SeatsDto,
  SendOfferRequest,
  WaitlistDto,
  WaitlistQuery,
  WithdrawRequest,
} from '../dto/admissions';

/**
 * Flow 10 (D): registration, applications, papers, interaction, decision, offers, confirm admission, waitlist and the parent pages.
 * REST contract: docs/flows/10-enquiry-registration-admission/0-requirements.md section 14D.
 * 'Applications' covers every application screen; 'Seats' the seat counts; confirming an admission also refreshes the
 * Flow 9 lists ('Students', 'Families', 'Placement', 'Classes', 'Allocation', 'Schools') and the enquiries.
 */

const CHANGED = ['Applications', 'Seats'] as const;
const ADMITTED = ['Applications', 'Seats', 'Students', 'Families', 'Placement', 'Enquiries', 'Schools', 'Classes', 'Allocation'] as const;

function cleanParams(params: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => [k, String(v)]),
  );
}

const app = (schoolId: string, applicationId: string) => `/schools/${schoolId}/admissions/applications/${applicationId}`;

interface AppRef {
  schoolId: string;
  applicationId: string;
}

export const admissionsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getSeats: build.query<SeatsDto, string>({
      query: (schoolId) => ({ url: `/schools/${schoolId}/admissions/seats` }),
      providesTags: ['Seats', 'Applications'],
    }),
    getRegistrationOptions: build.query<RegistrationOptionsDto, { schoolId: string; enquiry?: string }>({
      query: ({ schoolId, enquiry }) => ({ url: `/schools/${schoolId}/admissions/register/options`, params: cleanParams({ enquiry }) }),
      providesTags: ['Seats', 'Applications', 'Enquiries'],
    }),
    // Called while typing: the answer is never cached
    checkRegistration: build.query<RegistrationCheckDto, { schoolId: string; firstName?: string; dob?: string; classKey?: string }>({
      query: ({ schoolId, ...params }) => ({ url: `/schools/${schoolId}/admissions/register/check`, params: cleanParams(params) }),
      keepUnusedDataFor: 0,
    }),
    register: build.mutation<RegisterResultDto, { schoolId: string; body: RegisterRequest }>({
      query: ({ schoolId, body }) => ({ url: `/schools/${schoolId}/admissions/applications`, method: 'POST', body }),
      invalidatesTags: [...CHANGED, 'Enquiries'],
    }),
    getApplications: build.query<ApplicationListDto, ApplicationListQuery>({
      query: ({ schoolId, ...params }) => ({ url: `/schools/${schoolId}/admissions/applications`, params: cleanParams(params) }),
      providesTags: [...CHANGED],
    }),
    getApplication: build.query<ApplicationDto, AppRef>({
      query: ({ schoolId, applicationId }) => ({ url: app(schoolId, applicationId) }),
      providesTags: [...CHANGED],
    }),
    uploadApplicationDoc: build.mutation<ApplicationDto, AppRef & { docId: string; body: DocUploadRequest }>({
      query: ({ schoolId, applicationId, docId, body }) => ({ url: `${app(schoolId, applicationId)}/documents/${docId}/upload`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    verifyApplicationDoc: build.mutation<ApplicationDto, AppRef & { docId: string }>({
      query: ({ schoolId, applicationId, docId }) => ({ url: `${app(schoolId, applicationId)}/documents/${docId}/verify`, method: 'POST', body: {} }),
      invalidatesTags: [...CHANGED],
    }),
    rejectApplicationDoc: build.mutation<ApplicationDto, AppRef & { docId: string; body: DocRejectRequest }>({
      query: ({ schoolId, applicationId, docId, body }) => ({ url: `${app(schoolId, applicationId)}/documents/${docId}/reject`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    scheduleInteraction: build.mutation<ApplicationDto, AppRef & { body: InteractionScheduleRequest }>({
      query: ({ schoolId, applicationId, body }) => ({ url: `${app(schoolId, applicationId)}/interaction`, method: 'PUT', body }),
      invalidatesTags: [...CHANGED],
    }),
    recordInteractionResult: build.mutation<ApplicationDto, AppRef & { body: InteractionResultRequest }>({
      query: ({ schoolId, applicationId, body }) => ({ url: `${app(schoolId, applicationId)}/interaction/result`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    sendToPrincipal: build.mutation<ApplicationDto, AppRef>({
      query: ({ schoolId, applicationId }) => ({ url: `${app(schoolId, applicationId)}/send-to-principal`, method: 'POST', body: {} }),
      invalidatesTags: [...CHANGED],
    }),
    withdrawApplication: build.mutation<ApplicationDto, AppRef & { body: WithdrawRequest }>({
      query: ({ schoolId, applicationId, body }) => ({ url: `${app(schoolId, applicationId)}/withdraw`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    decideApplication: build.mutation<ApplicationDto, AppRef & { body: DecisionRequest }>({
      query: ({ schoolId, applicationId, body }) => ({ url: `${app(schoolId, applicationId)}/decision`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    extendOffer: build.mutation<ApplicationDto, AppRef & { body: ExtendOfferRequest }>({
      query: ({ schoolId, applicationId, body }) => ({ url: `${app(schoolId, applicationId)}/offer/extend`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    recordAdmissionFee: build.mutation<ApplicationDto, AppRef & { body: RecordFeeRequest }>({
      query: ({ schoolId, applicationId, body }) => ({ url: `${app(schoolId, applicationId)}/offer/payment`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    confirmAdmission: build.mutation<ConfirmResultDto, AppRef & { body: ConfirmAdmissionRequest }>({
      query: ({ schoolId, applicationId, body }) => ({ url: `${app(schoolId, applicationId)}/confirm`, method: 'POST', body }),
      invalidatesTags: [...ADMITTED],
    }),
    getWaitlist: build.query<WaitlistDto, WaitlistQuery>({
      query: ({ schoolId, ...params }) => ({ url: `/schools/${schoolId}/admissions/waitlist`, params: cleanParams(params) }),
      providesTags: [...CHANGED],
    }),
    offerWaitlistSeat: build.mutation<ApplicationDto, AppRef & { body: SendOfferRequest }>({
      query: ({ schoolId, applicationId, body }) => ({ url: `${app(schoolId, applicationId)}/waitlist-offer`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),

    /* ---------- parent pages: no login, the token is the key ---------- */
    getPublicApplication: build.query<PublicApplicationDto, string>({
      query: (token) => ({ url: `/public/admission/applications/${encodeURIComponent(token)}` }),
      providesTags: ['Applications'],
    }),
    uploadPublicDoc: build.mutation<PublicApplicationDto, { token: string; docId: string; body: DocUploadRequest }>({
      query: ({ token, docId, body }) => ({ url: `/public/admission/applications/${encodeURIComponent(token)}/documents/${docId}`, method: 'POST', body }),
      invalidatesTags: ['Applications'],
    }),
    payPublicOffer: build.mutation<PublicPayResultDto, string>({
      query: (token) => ({ url: `/public/admission/applications/${encodeURIComponent(token)}/pay`, method: 'POST', body: {} }),
      invalidatesTags: ['Applications', 'Seats'],
    }),
    getPublicRegistration: build.query<PublicRegisterDto, string>({
      query: (token) => ({ url: `/public/admission/register/${encodeURIComponent(token)}` }),
      providesTags: ['Applications'],
    }),
    requestPublicRegistrationOtp: build.mutation<OtpChallengeDto, string>({
      query: (token) => ({ url: `/public/admission/register/${encodeURIComponent(token)}/otp`, method: 'POST', body: {} }),
    }),
    submitPublicRegistration: build.mutation<PublicRegisterResultDto, { token: string; body: PublicRegisterRequest }>({
      query: ({ token, body }) => ({ url: `/public/admission/register/${encodeURIComponent(token)}`, method: 'POST', body }),
      invalidatesTags: ['Applications', 'Seats', 'Enquiries'],
    }),
  }),
});

export const {
  useGetSeatsQuery,
  useGetRegistrationOptionsQuery,
  useLazyCheckRegistrationQuery,
  useRegisterMutation,
  useGetApplicationsQuery,
  useGetApplicationQuery,
  useUploadApplicationDocMutation,
  useVerifyApplicationDocMutation,
  useRejectApplicationDocMutation,
  useScheduleInteractionMutation,
  useRecordInteractionResultMutation,
  useSendToPrincipalMutation,
  useWithdrawApplicationMutation,
  useDecideApplicationMutation,
  useExtendOfferMutation,
  useRecordAdmissionFeeMutation,
  useConfirmAdmissionMutation,
  useGetWaitlistQuery,
  useOfferWaitlistSeatMutation,
  useGetPublicApplicationQuery,
  useUploadPublicDocMutation,
  usePayPublicOfferMutation,
  useGetPublicRegistrationQuery,
  useRequestPublicRegistrationOtpMutation,
  useSubmitPublicRegistrationMutation,
} = admissionsApi;
