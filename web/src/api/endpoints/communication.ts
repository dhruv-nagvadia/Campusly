import { baseApi } from '../baseApi';
import type {
  AudienceCountDto,
  AudienceOptionsDto,
  AudienceType,
  CircularChannel,
  CircularDetailDto,
  CircularInputDto,
  CircularKind,
  CircularListDto,
  CircularSentDto,
  CircularStatus,
  CommunicationHomeDto,
  CommunicationRulesDto,
  CommunicationRulesResultDto,
  CreditsDto,
  FamilyReadListDto,
  FamilyReadState,
  NoticesDto,
  ParentCircularDto,
  ParentCircularListDto,
  PublicCircularDto,
  RemindResultDto,
  RunDueResultDto,
  StudentNoticeDto,
  StudentNoticesDto,
  UndeliveredDto,
} from '../dto/communication';

/**
 * Flow 14a-1: circulars and staff notices (staff), communication rules, message credits, could not deliver, and the parent, student and
 * public circular pages. Staff calls are tagged 'Circulars' (the list, detail and delivery numbers) and 'Notices'; a send or an approval
 * decision also refreshes 'Communication' (credits, Home cards) and 'Approvals'.
 */

const com = (schoolId: string) => `/schools/${schoolId}/communication`;
const cir = (schoolId: string) => `/schools/${schoolId}/circulars`;

export interface CircularListArgs {
  schoolId: string;
  kind?: CircularKind;
  status?: CircularStatus;
  classId?: string;
  q?: string;
  page?: number;
}

export interface FamilyListArgs {
  schoolId: string;
  circularId: string;
  state?: FamilyReadState;
  page?: number;
}

export const communicationApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getCommunicationRules: build.query<CommunicationRulesResultDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${com(schoolId)}/rules` }),
      providesTags: ['Communication'],
    }),
    saveCommunicationRules: build.mutation<CommunicationRulesResultDto, { schoolId: string; body: CommunicationRulesDto }>({
      query: ({ schoolId, body }) => ({ url: `${com(schoolId)}/rules`, method: 'PUT', body }),
      invalidatesTags: ['Communication'],
    }),
    getCredits: build.query<CreditsDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${com(schoolId)}/credits` }),
      providesTags: ['Communication'],
    }),
    getCommunicationHome: build.query<CommunicationHomeDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${com(schoolId)}/home` }),
      providesTags: ['Communication', 'Circulars', 'Notices'],
    }),
    getAudienceOptions: build.query<AudienceOptionsDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${com(schoolId)}/audience-options` }),
      providesTags: ['Communication'],
    }),
    getAudienceCount: build.query<AudienceCountDto, { schoolId: string; type: AudienceType; ids: string[]; channels: CircularChannel[] }>({
      query: ({ schoolId, type, ids, channels }) => ({ url: `${com(schoolId)}/audience-count`, params: { type, ids: ids.join(','), channels: channels.join(',') } }),
      providesTags: ['Communication'],
    }),
    runDueSteps: build.mutation<RunDueResultDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${com(schoolId)}/run-due`, method: 'POST' }),
      invalidatesTags: ['Circulars', 'Communication'],
    }),
    getUndelivered: build.query<UndeliveredDto, { schoolId: string; circularId?: string }>({
      query: ({ schoolId, circularId }) => ({ url: `${com(schoolId)}/undelivered`, params: circularId ? { circularId } : {} }),
      providesTags: ['Circulars', 'Communication'],
    }),

    getCirculars: build.query<CircularListDto, CircularListArgs>({
      query: ({ schoolId, kind, status, classId, q, page }) => ({
        url: cir(schoolId),
        params: { ...(kind ? { kind } : {}), ...(status ? { status } : {}), ...(classId ? { classId } : {}), ...(q ? { q } : {}), ...(page ? { page: String(page) } : {}) },
      }),
      providesTags: ['Circulars'],
    }),
    getCircular: build.query<CircularDetailDto, { schoolId: string; circularId: string }>({
      query: ({ schoolId, circularId }) => ({ url: `${cir(schoolId)}/${circularId}` }),
      providesTags: ['Circulars'],
    }),
    sendCircular: build.mutation<CircularSentDto, { schoolId: string; body: CircularInputDto }>({
      query: ({ schoolId, body }) => ({ url: cir(schoolId), method: 'POST', body }),
      invalidatesTags: ['Circulars', 'Communication', 'Notices', 'Approvals'],
    }),
    resendCircular: build.mutation<CircularSentDto, { schoolId: string; circularId: string; body: CircularInputDto }>({
      query: ({ schoolId, circularId, body }) => ({ url: `${cir(schoolId)}/${circularId}`, method: 'PUT', body }),
      invalidatesTags: ['Circulars', 'Communication', 'Notices', 'Approvals'],
    }),
    cancelCircular: build.mutation<{ message: string }, { schoolId: string; circularId: string }>({
      query: ({ schoolId, circularId }) => ({ url: `${cir(schoolId)}/${circularId}/cancel`, method: 'POST' }),
      invalidatesTags: ['Circulars', 'Communication', 'Approvals'],
    }),
    withdrawCircular: build.mutation<{ message: string }, { schoolId: string; circularId: string; reason: string }>({
      query: ({ schoolId, circularId, reason }) => ({ url: `${cir(schoolId)}/${circularId}/withdraw`, method: 'POST', body: { reason } }),
      invalidatesTags: ['Circulars', 'Notices'],
    }),
    remindCircular: build.mutation<RemindResultDto, { schoolId: string; circularId: string }>({
      query: ({ schoolId, circularId }) => ({ url: `${cir(schoolId)}/${circularId}/remind`, method: 'POST' }),
      invalidatesTags: ['Circulars', 'Communication'],
    }),
    getCircularFamilies: build.query<FamilyReadListDto, FamilyListArgs>({
      query: ({ schoolId, circularId, state, page }) => ({ url: `${cir(schoolId)}/${circularId}/families`, params: { ...(state ? { state } : {}), ...(page ? { page: String(page) } : {}) } }),
      providesTags: ['Circulars'],
    }),
    /** The CSV of families who have not read it, built on the server so the mobile rule (R21) is applied there; the download is logged. */
    downloadUnread: build.mutation<{ fileName: string; csv: string }, { schoolId: string; circularId: string }>({
      query: ({ schoolId, circularId }) => ({ url: `${cir(schoolId)}/${circularId}/families/download`, method: 'POST' }),
    }),

    getNotices: build.query<NoticesDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `/schools/${schoolId}/notices` }),
      providesTags: ['Notices'],
    }),
    readNotice: build.mutation<{ ok: true }, { schoolId: string; circularId: string }>({
      query: ({ schoolId, circularId }) => ({ url: `/schools/${schoolId}/notices/${circularId}/read`, method: 'POST' }),
      invalidatesTags: ['Notices', 'Circulars'],
    }),

    /* ---------- the parent ---------- */
    getParentCirculars: build.query<ParentCircularListDto, void>({
      query: () => ({ url: '/parent/circulars' }),
      providesTags: ['Circulars'],
    }),
    getParentCircular: build.query<ParentCircularDto, { circularId: string }>({
      query: ({ circularId }) => ({ url: `/parent/circulars/${circularId}` }),
      providesTags: ['Circulars'],
    }),
    readParentCircular: build.mutation<{ ok: true }, { circularId: string }>({
      query: ({ circularId }) => ({ url: `/parent/circulars/${circularId}/read`, method: 'POST' }),
      invalidatesTags: ['Circulars'],
    }),

    /* ---------- the student and the public link ---------- */
    getStudentNotices: build.query<StudentNoticesDto, void>({
      query: () => ({ url: '/student/notices' }),
      providesTags: ['Circulars'],
    }),
    getStudentNotice: build.query<StudentNoticeDto, { circularId: string }>({
      query: ({ circularId }) => ({ url: `/student/notices/${circularId}` }),
      providesTags: ['Circulars'],
    }),
    getPublicCircular: build.query<PublicCircularDto, { token: string }>({
      query: ({ token }) => ({ url: `/public/circulars/${token}` }),
    }),
  }),
});

export const {
  useGetCommunicationRulesQuery,
  useSaveCommunicationRulesMutation,
  useGetCreditsQuery,
  useGetCommunicationHomeQuery,
  useGetAudienceOptionsQuery,
  useGetAudienceCountQuery,
  useRunDueStepsMutation,
  useGetUndeliveredQuery,
  useGetCircularsQuery,
  useGetCircularQuery,
  useSendCircularMutation,
  useResendCircularMutation,
  useCancelCircularMutation,
  useWithdrawCircularMutation,
  useRemindCircularMutation,
  useGetCircularFamiliesQuery,
  useDownloadUnreadMutation,
  useGetNoticesQuery,
  useReadNoticeMutation,
  useGetParentCircularsQuery,
  useGetParentCircularQuery,
  useReadParentCircularMutation,
  useGetStudentNoticesQuery,
  useGetStudentNoticeQuery,
  useGetPublicCircularQuery,
} = communicationApi;
