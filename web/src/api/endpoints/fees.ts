import { baseApi } from '../baseApi';
import type {
  ConcessionFormDto,
  ConcessionInput,
  ConcessionQuoteDto,
  ConcessionSentDto,
  ConcessionStudentDto,
  ConcessionsDto,
  CopyStructuresInput,
  CopyStructuresResultDto,
  EndConcessionFormDto,
  EndConcessionInput,
  FeeAccountDto,
  FeeAccountInput,
  FeeCategoryDto,
  FeeCategoryInput,
  FeeHeadDto,
  FeeHeadInput,
  FeeHeadsDto,
  FeeHomeDto,
  OpeningDuesDto,
  OpeningPreviewDto,
  OpeningResultDto,
  OpeningUploadInput,
  RevisionEditorDto,
  RevisionInput,
  RuleChangeInput,
  StructureDetailDto,
  StructureEditorDto,
  StructureInput,
  StructuresDto,
  StudentFeePlanDto,
  SubmitResultDto,
} from '../dto/fees';

/**
 * Flow 11a (fees): heads, accounts, structures, concessions, opening dues, the student fee plan and category, Home counts.
 * REST contract: docs/flows/11-fee-structure-concessions-approvals/0-requirements.md section 14.
 * 'Fees' covers every fee screen. A decision on a request changes fee data too, so the approvals endpoints invalidate
 * 'Fees' as well, and the other way round.
 */

function cleanParams(params: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => [k, String(v)]),
  );
}

const fees = (schoolId: string) => `/schools/${schoolId}/fees`;
const CHANGED = ['Fees', 'Approvals'] as const;

export const feesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getFeeHome: build.query<FeeHomeDto, { schoolId?: string } | void>({
      query: (arg) => ({ url: '/fees/home', params: cleanParams({ schoolId: arg?.schoolId }) }),
      providesTags: ['Fees', 'Approvals'],
    }),

    /* heads and accounts */
    getFeeHeads: build.query<FeeHeadsDto, void>({
      query: () => ({ url: '/fees/heads' }),
      providesTags: ['Fees'],
    }),
    createFeeHead: build.mutation<FeeHeadDto, FeeHeadInput>({
      query: (body) => ({ url: '/fees/heads', method: 'POST', body }),
      invalidatesTags: ['Fees'],
    }),
    updateFeeHead: build.mutation<FeeHeadDto, { id: string; body: FeeHeadInput }>({
      query: ({ id, body }) => ({ url: `/fees/heads/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['Fees'],
    }),
    setFeeHeadStatus: build.mutation<FeeHeadDto, { id: string; active: boolean }>({
      query: ({ id, active }) => ({ url: `/fees/heads/${id}/status`, method: 'POST', body: { active } }),
      invalidatesTags: ['Fees'],
    }),
    createFeeAccount: build.mutation<FeeAccountDto, FeeAccountInput>({
      query: (body) => ({ url: '/fees/accounts', method: 'POST', body }),
      invalidatesTags: ['Fees'],
    }),
    updateFeeAccount: build.mutation<FeeAccountDto, { id: string; body: FeeAccountInput }>({
      query: ({ id, body }) => ({ url: `/fees/accounts/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['Fees'],
    }),

    /* structures */
    getStructures: build.query<StructuresDto, { schoolId: string; yearId?: string }>({
      query: ({ schoolId, yearId }) => ({ url: `${fees(schoolId)}/structures`, params: cleanParams({ yearId }) }),
      providesTags: ['Fees'],
    }),
    getStructureEditor: build.query<StructureEditorDto, { schoolId: string; yearId?: string; structureId?: string }>({
      query: ({ schoolId, ...params }) => ({ url: `${fees(schoolId)}/structure-editor`, params: cleanParams(params) }),
      providesTags: ['Fees'],
    }),
    getStructure: build.query<StructureDetailDto, { schoolId: string; structureId: string }>({
      query: ({ schoolId, structureId }) => ({ url: `${fees(schoolId)}/structures/${structureId}` }),
      providesTags: ['Fees', 'Approvals'],
    }),
    createStructure: build.mutation<StructureDetailDto, { schoolId: string; body: StructureInput }>({
      query: ({ schoolId, body }) => ({ url: `${fees(schoolId)}/structures`, method: 'POST', body }),
      invalidatesTags: ['Fees'],
    }),
    saveStructure: build.mutation<StructureDetailDto, { schoolId: string; structureId: string; body: StructureInput | RevisionInput }>({
      query: ({ schoolId, structureId, body }) => ({ url: `${fees(schoolId)}/structures/${structureId}`, method: 'PUT', body }),
      invalidatesTags: ['Fees'],
    }),
    submitStructure: build.mutation<SubmitResultDto, { schoolId: string; structureId: string }>({
      query: ({ schoolId, structureId }) => ({ url: `${fees(schoolId)}/structures/${structureId}/submit`, method: 'POST' }),
      invalidatesTags: [...CHANGED],
    }),
    copyStructures: build.mutation<CopyStructuresResultDto, { schoolId: string; body: CopyStructuresInput }>({
      query: ({ schoolId, body }) => ({ url: `${fees(schoolId)}/structures/copy`, method: 'POST', body }),
      invalidatesTags: ['Fees'],
    }),
    getRevisionEditor: build.query<RevisionEditorDto, { schoolId: string; structureId: string }>({
      query: ({ schoolId, structureId }) => ({ url: `${fees(schoolId)}/structures/${structureId}/revision` }),
      providesTags: ['Fees'],
    }),
    startRevision: build.mutation<StructureDetailDto, { schoolId: string; structureId: string; body: RevisionInput }>({
      query: ({ schoolId, structureId, body }) => ({ url: `${fees(schoolId)}/structures/${structureId}/revision`, method: 'POST', body }),
      invalidatesTags: ['Fees'],
    }),

    /* concessions */
    getConcessions: build.query<ConcessionsDto, { schoolId: string; classKey?: string }>({
      query: ({ schoolId, classKey }) => ({ url: `${fees(schoolId)}/concessions`, params: cleanParams({ classKey }) }),
      providesTags: ['Fees', 'Approvals'],
    }),
    changeConcessionRule: build.mutation<ConcessionSentDto, { id: string; body: RuleChangeInput }>({
      query: ({ id, body }) => ({ url: `/fees/concession-rules/${id}`, method: 'PATCH', body }),
      invalidatesTags: [...CHANGED],
    }),
    getConcessionForm: build.query<ConcessionFormDto, string>({
      query: (schoolId) => ({ url: `${fees(schoolId)}/concession-form` }),
      providesTags: ['Fees'],
    }),
    // Called while typing: the answer is never cached
    searchConcessionStudents: build.query<ConcessionStudentDto[], { schoolId: string; q: string }>({
      query: ({ schoolId, q }) => ({ url: `${fees(schoolId)}/concession-students`, params: cleanParams({ q }) }),
      keepUnusedDataFor: 0,
    }),
    quoteConcession: build.mutation<ConcessionQuoteDto, { schoolId: string; body: ConcessionInput }>({
      query: ({ schoolId, body }) => ({ url: `${fees(schoolId)}/concessions/quote`, method: 'POST', body }),
    }),
    grantConcession: build.mutation<ConcessionSentDto, { schoolId: string; body: ConcessionInput }>({
      query: ({ schoolId, body }) => ({ url: `${fees(schoolId)}/concessions`, method: 'POST', body }),
      invalidatesTags: [...CHANGED, 'Students'],
    }),
    getEndConcessionForm: build.query<EndConcessionFormDto, { schoolId: string; concessionId: string }>({
      query: ({ schoolId, concessionId }) => ({ url: `${fees(schoolId)}/concessions/${concessionId}/end` }),
      providesTags: ['Fees'],
    }),
    endConcession: build.mutation<ConcessionSentDto, { schoolId: string; concessionId: string; body: EndConcessionInput }>({
      query: ({ schoolId, concessionId, body }) => ({ url: `${fees(schoolId)}/concessions/${concessionId}/end`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),

    /* opening dues */
    getOpeningDues: build.query<OpeningDuesDto, string>({
      query: (schoolId) => ({ url: `${fees(schoolId)}/opening-dues` }),
      providesTags: ['Fees', 'Approvals'],
    }),
    previewOpeningDues: build.mutation<OpeningPreviewDto, { schoolId: string; body: OpeningUploadInput }>({
      query: ({ schoolId, body }) => ({ url: `${fees(schoolId)}/opening-dues/preview`, method: 'POST', body }),
    }),
    importOpeningDues: build.mutation<OpeningResultDto, { schoolId: string; body: OpeningUploadInput }>({
      query: ({ schoolId, body }) => ({ url: `${fees(schoolId)}/opening-dues`, method: 'POST', body }),
      invalidatesTags: ['Fees'],
    }),
    reverseOpeningDues: build.mutation<ConcessionSentDto, { schoolId: string; batchId: string; reason: string }>({
      query: ({ schoolId, batchId, reason }) => ({ url: `${fees(schoolId)}/opening-dues/${batchId}/reversal`, method: 'POST', body: { reason } }),
      invalidatesTags: [...CHANGED],
    }),

    /* student fee plan and category */
    getStudentFeePlan: build.query<StudentFeePlanDto, { schoolId: string; studentId: string; yearId?: string }>({
      query: ({ schoolId, studentId, yearId }) => ({ url: `/schools/${schoolId}/students/${studentId}/fee-plan`, params: cleanParams({ yearId }) }),
      providesTags: ['Fees', 'Students'],
    }),
    getFeeCategory: build.query<FeeCategoryDto, { schoolId: string; studentId: string }>({
      query: ({ schoolId, studentId }) => ({ url: `/schools/${schoolId}/students/${studentId}/fee-category` }),
      providesTags: ['Fees'],
    }),
    saveFeeCategory: build.mutation<FeeCategoryDto, { schoolId: string; studentId: string; body: FeeCategoryInput }>({
      query: ({ schoolId, studentId, body }) => ({ url: `/schools/${schoolId}/students/${studentId}/fee-category`, method: 'PUT', body }),
      invalidatesTags: ['Fees'],
    }),
  }),
});

export const {
  useGetFeeHomeQuery,
  useGetFeeHeadsQuery,
  useCreateFeeHeadMutation,
  useUpdateFeeHeadMutation,
  useSetFeeHeadStatusMutation,
  useCreateFeeAccountMutation,
  useUpdateFeeAccountMutation,
  useGetStructuresQuery,
  useGetStructureEditorQuery,
  useGetStructureQuery,
  useCreateStructureMutation,
  useSaveStructureMutation,
  useSubmitStructureMutation,
  useCopyStructuresMutation,
  useGetRevisionEditorQuery,
  useStartRevisionMutation,
  useGetConcessionsQuery,
  useChangeConcessionRuleMutation,
  useGetConcessionFormQuery,
  useSearchConcessionStudentsQuery,
  useQuoteConcessionMutation,
  useGrantConcessionMutation,
  useGetEndConcessionFormQuery,
  useEndConcessionMutation,
  useGetOpeningDuesQuery,
  usePreviewOpeningDuesMutation,
  useImportOpeningDuesMutation,
  useReverseOpeningDuesMutation,
  useGetStudentFeePlanQuery,
  useGetFeeCategoryQuery,
  useSaveFeeCategoryMutation,
} = feesApi;
