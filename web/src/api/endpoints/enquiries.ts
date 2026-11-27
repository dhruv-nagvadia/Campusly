import { baseApi } from '../baseApi';
import type {
  AddEnquiryRequest,
  AddEnquiryResultDto,
  AdmissionSettingsDto,
  BookVisitRequest,
  CancelDecisionBody,
  CancelRequestBody,
  EnquiryBoardDto,
  EnquiryBoardQuery,
  EnquiryChangeDto,
  EnquiryDetailDto,
  FeeRowDto,
  FeesDto,
  FollowUpRequest,
  FollowUpsDto,
  LostRequest,
  PublicDoneDto,
  PublicOtpDto,
  PublicOtpRequest,
  PublicSchoolDto,
  PublicSubmitRequest,
  ReassignRequest,
  ReassignResultDto,
  RteCheckDto,
  RteImportRequest,
  RteImportResultDto,
  RteImportStateDto,
  SettingsValues,
  ShareLinkDto,
  VisitSlotsDto,
  VisitStatusRequest,
} from '../dto/enquiries';

/**
 * Flow 10 (C): enquiries, follow-ups, visits, share link, registration fees, RTE import, admission settings, public enquiry form.
 * REST contract: docs/flows/10-enquiry-registration-admission/0-requirements.md section 14C.
 * 'Enquiries' covers the board, detail and follow-ups; 'Admissions' the settings, fees and RTE state. Registering a child (flow 10 D)
 * also refreshes 'Enquiries'; the RTE import and a settings change refresh 'Applications' and 'Seats'.
 */

const base = (schoolId: string) => `/schools/${schoolId}/admissions`;

function cleanParams(params: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false)
      .map(([k, v]) => [k, v === true ? '1' : String(v)]),
  );
}

export const enquiriesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getEnquiryBoard: build.query<EnquiryBoardDto, EnquiryBoardQuery>({
      query: ({ schoolId, ...params }) => ({ url: `${base(schoolId)}/enquiries`, params: cleanParams(params) }),
      providesTags: ['Enquiries'],
    }),
    addEnquiry: build.mutation<AddEnquiryResultDto, { schoolId: string; body: AddEnquiryRequest }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/enquiries`, method: 'POST', body }),
      invalidatesTags: ['Enquiries'],
    }),
    getEnquiry: build.query<EnquiryDetailDto, { schoolId: string; enquiryId: string }>({
      query: ({ schoolId, enquiryId }) => ({ url: `${base(schoolId)}/enquiries/${enquiryId}` }),
      providesTags: ['Enquiries'],
    }),
    saveFollowUp: build.mutation<EnquiryChangeDto, { schoolId: string; enquiryId: string; body: FollowUpRequest }>({
      query: ({ schoolId, enquiryId, body }) => ({ url: `${base(schoolId)}/enquiries/${enquiryId}/follow-ups`, method: 'POST', body }),
      invalidatesTags: ['Enquiries'],
    }),
    sendRegistrationLink: build.mutation<EnquiryChangeDto, { schoolId: string; enquiryId: string }>({
      query: ({ schoolId, enquiryId }) => ({ url: `${base(schoolId)}/enquiries/${enquiryId}/registration-link`, method: 'POST', body: {} }),
      invalidatesTags: ['Enquiries'],
    }),
    markEnquiryLost: build.mutation<EnquiryChangeDto, { schoolId: string; enquiryId: string; body: LostRequest }>({
      query: ({ schoolId, enquiryId, body }) => ({ url: `${base(schoolId)}/enquiries/${enquiryId}/lost`, method: 'POST', body }),
      invalidatesTags: ['Enquiries'],
    }),
    getVisitSlots: build.query<VisitSlotsDto, { schoolId: string; date: string }>({
      query: ({ schoolId, date }) => ({ url: `${base(schoolId)}/visit-slots`, params: { date } }),
      providesTags: ['Enquiries'],
    }),
    bookVisit: build.mutation<EnquiryChangeDto, { schoolId: string; enquiryId: string; body: BookVisitRequest }>({
      query: ({ schoolId, enquiryId, body }) => ({ url: `${base(schoolId)}/enquiries/${enquiryId}/visits`, method: 'POST', body }),
      invalidatesTags: ['Enquiries'],
    }),
    setVisitStatus: build.mutation<EnquiryChangeDto, { schoolId: string; enquiryId: string; visitId: string; body: VisitStatusRequest }>({
      query: ({ schoolId, enquiryId, visitId, body }) => ({ url: `${base(schoolId)}/enquiries/${enquiryId}/visits/${visitId}`, method: 'PATCH', body }),
      invalidatesTags: ['Enquiries'],
    }),
    getFollowUps: build.query<FollowUpsDto, string>({
      query: (schoolId) => ({ url: `${base(schoolId)}/follow-ups` }),
      providesTags: ['Enquiries'],
    }),
    reassignEnquiries: build.mutation<ReassignResultDto, { schoolId: string; body: ReassignRequest }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/follow-ups/reassign`, method: 'POST', body }),
      invalidatesTags: ['Enquiries'],
    }),
    // The tag is typed in the modal: the answer is never cached
    getShareLink: build.query<ShareLinkDto, { schoolId: string; tag?: string }>({
      query: ({ schoolId, tag }) => ({ url: `${base(schoolId)}/share-link`, params: cleanParams({ tag }) }),
      providesTags: ['Admissions'],
      keepUnusedDataFor: 0,
    }),

    getRegistrationFees: build.query<FeesDto, string>({
      query: (schoolId) => ({ url: `${base(schoolId)}/fees` }),
      providesTags: ['Admissions', 'Applications'],
    }),
    requestFeeCancel: build.mutation<FeeRowDto, { schoolId: string; applicationId: string; body: CancelRequestBody }>({
      query: ({ schoolId, applicationId, body }) => ({ url: `${base(schoolId)}/fees/${applicationId}/cancel-request`, method: 'POST', body }),
      invalidatesTags: ['Admissions', 'Applications'],
    }),
    decideFeeCancel: build.mutation<FeeRowDto, { schoolId: string; applicationId: string; body: CancelDecisionBody }>({
      query: ({ schoolId, applicationId, body }) => ({ url: `${base(schoolId)}/fees/${applicationId}/cancel-decision`, method: 'POST', body }),
      invalidatesTags: ['Admissions', 'Applications'],
    }),

    getRteImportState: build.query<RteImportStateDto, string>({
      query: (schoolId) => ({ url: `${base(schoolId)}/rte-import` }),
      providesTags: ['Admissions', 'Applications'],
    }),
    // A check saves nothing, so it is a mutation (no cache, no tags)
    checkRteImport: build.mutation<RteCheckDto, { schoolId: string; body: RteImportRequest }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/rte-import/check`, method: 'POST', body }),
    }),
    importRteList: build.mutation<RteImportResultDto, { schoolId: string; body: RteImportRequest }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/rte-import`, method: 'POST', body }),
      invalidatesTags: ['Admissions', 'Applications', 'Seats'],
    }),

    getAdmissionSettings: build.query<AdmissionSettingsDto, string>({
      query: (schoolId) => ({ url: `${base(schoolId)}/settings` }),
      providesTags: ['Admissions'],
    }),
    saveAdmissionSettings: build.mutation<AdmissionSettingsDto, { schoolId: string; body: SettingsValues }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/settings`, method: 'PUT', body }),
      invalidatesTags: ['Admissions', 'Seats', 'Enquiries'],
    }),

    // Parent pages: no sign in
    getPublicSchool: build.query<PublicSchoolDto, string>({
      query: (code) => ({ url: `/public/admission/${code}` }),
    }),
    requestPublicOtp: build.mutation<PublicOtpDto, { code: string; body: PublicOtpRequest }>({
      query: ({ code, body }) => ({ url: `/public/admission/${code}/otp`, method: 'POST', body }),
    }),
    resendPublicOtp: build.mutation<PublicOtpDto, { code: string; challengeId: string }>({
      query: ({ code, challengeId }) => ({ url: `/public/admission/${code}/otp/resend`, method: 'POST', body: { challengeId } }),
    }),
    submitPublicEnquiry: build.mutation<PublicDoneDto, { code: string; body: PublicSubmitRequest }>({
      query: ({ code, body }) => ({ url: `/public/admission/${code}/enquiries`, method: 'POST', body }),
    }),
  }),
});

export const {
  useGetEnquiryBoardQuery,
  useAddEnquiryMutation,
  useGetEnquiryQuery,
  useSaveFollowUpMutation,
  useSendRegistrationLinkMutation,
  useMarkEnquiryLostMutation,
  useGetVisitSlotsQuery,
  useBookVisitMutation,
  useSetVisitStatusMutation,
  useGetFollowUpsQuery,
  useReassignEnquiriesMutation,
  useGetShareLinkQuery,
  useGetRegistrationFeesQuery,
  useRequestFeeCancelMutation,
  useDecideFeeCancelMutation,
  useGetRteImportStateQuery,
  useCheckRteImportMutation,
  useImportRteListMutation,
  useGetAdmissionSettingsQuery,
  useSaveAdmissionSettingsMutation,
  useGetPublicSchoolQuery,
  useRequestPublicOtpMutation,
  useResendPublicOtpMutation,
  useSubmitPublicEnquiryMutation,
} = enquiriesApi;
