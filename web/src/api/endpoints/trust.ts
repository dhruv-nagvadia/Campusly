import { baseApi } from '../baseApi';
import type {
  AgreementDto,
  ChecklistDto,
  DocumentDto,
  DocumentsDto,
  DocumentVersionDto,
  EditMemberRequest,
  HomeDto,
  InviteMemberRequest,
  MakeOwnerChallenge,
  MemberDto,
  MembersDto,
  TrustProfileDto,
  TrustProfileInput,
  UploadDocumentRequest,
} from '../dto/trust';

/**
 * Flow 3: Trust profile, documents, agreement, members, checklist and Trust home.
 * REST contract: docs/flows/3-owner-first-run/0-requirements.md section 12.
 * 'Checklist' is invalidated by every change that can tick a step; the Trust home reads the same tag.
 */

export const trustApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getTrustProfile: build.query<TrustProfileDto, void>({
      query: () => ({ url: '/trust/profile' }),
      providesTags: ['TrustProfile'],
    }),
    saveTrustProfile: build.mutation<TrustProfileDto, TrustProfileInput>({
      query: (body) => ({ url: '/trust/profile', method: 'PUT', body }),
      // The Trust name is shown in the header, and the document list depends on "Registered as".
      invalidatesTags: ['TrustProfile', 'Documents', 'Checklist', 'Session'],
    }),

    getTrustDocuments: build.query<DocumentsDto, void>({
      query: () => ({ url: '/trust/documents' }),
      providesTags: ['Documents'],
    }),
    uploadTrustDocument: build.mutation<DocumentDto, UploadDocumentRequest>({
      query: (body) => ({ url: '/trust/documents', method: 'POST', body }),
      invalidatesTags: ['Documents', 'Checklist'],
    }),
    getDocumentHistory: build.query<DocumentVersionDto[], string>({
      query: (typeKey) => ({ url: `/trust/documents/${typeKey}/history` }),
      providesTags: ['Documents'],
    }),
    openTrustDocument: build.mutation<{ url: string | null; expiresInSec: number }, string>({
      query: (typeKey) => ({ url: `/trust/documents/${typeKey}/open`, method: 'POST' }),
    }),

    getAgreement: build.query<AgreementDto, void>({
      query: () => ({ url: '/trust/agreement' }),
      providesTags: ['Agreement'],
    }),
    acceptAgreement: build.mutation<AgreementDto, { confirm: boolean }>({
      query: (body) => ({ url: '/trust/agreement/accept', method: 'POST', body }),
      invalidatesTags: ['Agreement', 'Checklist'],
    }),

    getTrustMembers: build.query<MembersDto, void>({
      query: () => ({ url: '/trust/members' }),
      providesTags: ['Members'],
    }),
    inviteMember: build.mutation<MemberDto, InviteMemberRequest>({
      query: (body) => ({ url: '/trust/members', method: 'POST', body }),
      invalidatesTags: ['Members', 'Checklist'],
    }),
    editMember: build.mutation<MemberDto, EditMemberRequest & { id: string }>({
      query: ({ id, ...body }) => ({ url: `/trust/members/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['Members', 'Checklist'],
    }),
    resendInvite: build.mutation<MemberDto, string>({
      query: (id) => ({ url: `/trust/members/${id}/resend`, method: 'POST' }),
      invalidatesTags: ['Members'],
    }),
    removeMember: build.mutation<{ removed: boolean }, string>({
      query: (id) => ({ url: `/trust/members/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Members', 'Checklist'],
    }),
    startMakeOwner: build.mutation<MakeOwnerChallenge, string>({
      query: (id) => ({ url: `/trust/members/${id}/make-owner`, method: 'POST' }),
    }),
    resendMakeOwnerCode: build.mutation<MakeOwnerChallenge, { challengeId: string }>({
      query: (body) => ({ url: '/trust/make-owner/resend', method: 'POST', body }),
    }),
    verifyMakeOwner: build.mutation<MemberDto, { challengeId: string; otp: string }>({
      query: (body) => ({ url: '/trust/make-owner/verify', method: 'POST', body }),
      invalidatesTags: ['Members'],
    }),

    getChecklist: build.query<ChecklistDto, void>({
      query: () => ({ url: '/trust/checklist' }),
      providesTags: ['Checklist', 'TrustProfile', 'Documents', 'Agreement', 'Members'],
    }),
    skipMembersStep: build.mutation<ChecklistDto, void>({
      query: () => ({ url: '/trust/checklist/skip-members', method: 'POST' }),
      invalidatesTags: ['Checklist'],
    }),
    getTrustHome: build.query<HomeDto, void>({
      query: () => ({ url: '/trust/home' }),
      providesTags: ['Checklist', 'TrustProfile', 'Documents', 'Agreement', 'Members'],
    }),
  }),
});

export const {
  useGetTrustProfileQuery,
  useSaveTrustProfileMutation,
  useGetTrustDocumentsQuery,
  useUploadTrustDocumentMutation,
  useGetDocumentHistoryQuery,
  useOpenTrustDocumentMutation,
  useGetAgreementQuery,
  useAcceptAgreementMutation,
  useGetTrustMembersQuery,
  useInviteMemberMutation,
  useEditMemberMutation,
  useResendInviteMutation,
  useRemoveMemberMutation,
  useStartMakeOwnerMutation,
  useResendMakeOwnerCodeMutation,
  useVerifyMakeOwnerMutation,
  useGetChecklistQuery,
  useSkipMembersStepMutation,
  useGetTrustHomeQuery,
} = trustApi;
