import { baseApi } from '../baseApi';
import type {
  ActionResultDto,
  AllowanceDto,
  AllowanceSendResultDto,
  AssignInput,
  AssignResultDto,
  AutoAssignInput,
  AutoAssignResultDto,
  BoardDto,
  CandidatesDto,
  CannotTakeInput,
  CountsDto,
  ExemptionDto,
  ExemptionInput,
  FallbackInput,
  FallbackOptionsDto,
  LogDto,
  LogExportDto,
  MayMarkDto,
  MyProxiesDto,
  OnDutyDto,
  OnDutyInput,
  OnDutyListDto,
  RegistersDto,
  ReleaseInput,
  RemoveInput,
  RulesDto,
  ProxyRulesDto,
  SheetDto,
  SubHomeDto,
} from '../dto/substitutions';

/**
 * Flow 13e (proxy and substitution). Every call carries 'Substitutions'. Leave decisions, marks of absence, punches and a timetable publish
 * change who is away and what needs cover, so those mutations invalidate 'Substitutions' too (see their endpoint files and approvals).
 */

const su = (schoolId: string) => `/schools/${schoolId}/substitutions`;

export interface LogParams {
  schoolId: string;
  from?: string;
  to?: string;
  staffId?: string;
  page?: number;
}

export const substitutionsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getSubstitutionBoard: build.query<BoardDto, { schoolId: string; date?: string }>({
      query: ({ schoolId, date }) => ({ url: su(schoolId), params: date ? { date } : {} }),
      providesTags: ['Substitutions'],
    }),
    getSubstituteCandidates: build.query<CandidatesDto, { schoolId: string; needKey: string }>({
      query: ({ schoolId, needKey }) => ({ url: `${su(schoolId)}/needs/${encodeURIComponent(needKey)}/candidates` }),
      providesTags: ['Substitutions'],
    }),
    assignSubstitute: build.mutation<AssignResultDto, { schoolId: string; body: AssignInput }>({
      query: ({ schoolId, body }) => ({ url: `${su(schoolId)}/assign`, method: 'POST', body }),
      invalidatesTags: ['Substitutions'],
    }),
    autoAssignSubstitutes: build.mutation<AutoAssignResultDto, { schoolId: string; body: AutoAssignInput }>({
      query: ({ schoolId, body }) => ({ url: `${su(schoolId)}/auto-assign`, method: 'POST', body }),
      invalidatesTags: ['Substitutions'],
    }),
    removeSubstitution: build.mutation<ActionResultDto, { schoolId: string; substitutionId: string; body: RemoveInput }>({
      query: ({ schoolId, substitutionId, body }) => ({ url: `${su(schoolId)}/${substitutionId}/remove`, method: 'POST', body }),
      invalidatesTags: ['Substitutions'],
    }),
    releaseSubstitutions: build.mutation<ActionResultDto, { schoolId: string; body: ReleaseInput }>({
      query: ({ schoolId, body }) => ({ url: `${su(schoolId)}/release`, method: 'POST', body }),
      invalidatesTags: ['Substitutions'],
    }),
    cannotTakeProxy: build.mutation<ActionResultDto, { schoolId: string; substitutionId: string; body: CannotTakeInput }>({
      query: ({ schoolId, substitutionId, body }) => ({ url: `${su(schoolId)}/${substitutionId}/cannot-take`, method: 'POST', body }),
      invalidatesTags: ['Substitutions'],
    }),
    getFallbackOptions: build.query<FallbackOptionsDto, { schoolId: string; needKey: string }>({
      query: ({ schoolId, needKey }) => ({ url: `${su(schoolId)}/options`, params: { needKey } }),
      providesTags: ['Substitutions'],
    }),
    chooseFallback: build.mutation<AssignResultDto, { schoolId: string; body: FallbackInput }>({
      query: ({ schoolId, body }) => ({ url: `${su(schoolId)}/fallback`, method: 'POST', body }),
      invalidatesTags: ['Substitutions'],
    }),

    getOnDutyEntries: build.query<OnDutyListDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${su(schoolId)}/on-duty` }),
      providesTags: ['Substitutions'],
    }),
    addOnDutyEntry: build.mutation<OnDutyDto, { schoolId: string; body: OnDutyInput }>({
      query: ({ schoolId, body }) => ({ url: `${su(schoolId)}/on-duty`, method: 'POST', body }),
      invalidatesTags: ['Substitutions'],
    }),
    removeOnDutyEntry: build.mutation<ActionResultDto, { schoolId: string; entryId: string }>({
      query: ({ schoolId, entryId }) => ({ url: `${su(schoolId)}/on-duty/${entryId}`, method: 'DELETE' }),
      invalidatesTags: ['Substitutions'],
    }),

    getProxyRules: build.query<RulesDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${su(schoolId)}/rules` }),
      providesTags: ['Substitutions'],
    }),
    saveProxyRules: build.mutation<RulesDto, { schoolId: string; body: ProxyRulesDto }>({
      query: ({ schoolId, body }) => ({ url: `${su(schoolId)}/rules`, method: 'PUT', body }),
      invalidatesTags: ['Substitutions'],
    }),
    addProxyExemption: build.mutation<ExemptionDto, { schoolId: string; body: ExemptionInput }>({
      query: ({ schoolId, body }) => ({ url: `${su(schoolId)}/exemptions`, method: 'POST', body }),
      invalidatesTags: ['Substitutions'],
    }),
    removeProxyExemption: build.mutation<ActionResultDto, { schoolId: string; exemptionId: string }>({
      query: ({ schoolId, exemptionId }) => ({ url: `${su(schoolId)}/exemptions/${exemptionId}`, method: 'DELETE' }),
      invalidatesTags: ['Substitutions'],
    }),

    getSubstitutionSheet: build.query<SheetDto, { schoolId: string; date?: string }>({
      query: ({ schoolId, date }) => ({ url: `${su(schoolId)}/sheet`, params: date ? { date } : {} }),
      providesTags: ['Substitutions'],
    }),
    shareSubstitutionSheet: build.mutation<ActionResultDto, { schoolId: string; date: string }>({
      query: ({ schoolId, date }) => ({ url: `${su(schoolId)}/sheet/share`, method: 'POST', body: { date } }),
      invalidatesTags: ['Substitutions'],
    }),

    getProxyLog: build.query<LogDto, LogParams>({
      query: ({ schoolId, from, to, staffId, page }) => ({ url: `${su(schoolId)}/log`, params: { ...(from ? { from } : {}), ...(to ? { to } : {}), ...(staffId ? { staffId } : {}), ...(page && page > 1 ? { page } : {}) } }),
      providesTags: ['Substitutions'],
    }),
    exportProxyLog: build.mutation<LogExportDto, LogParams>({
      query: ({ schoolId, from, to, staffId }) => ({ url: `${su(schoolId)}/log`, params: { format: 'csv', ...(from ? { from } : {}), ...(to ? { to } : {}), ...(staffId ? { staffId } : {}) } }),
    }),
    getProxyCounts: build.query<CountsDto, { schoolId: string; week?: string }>({
      query: ({ schoolId, week }) => ({ url: `${su(schoolId)}/counts`, params: week ? { week } : {} }),
      providesTags: ['Substitutions'],
    }),
    getProxyAllowance: build.query<AllowanceDto, { schoolId: string; month?: string }>({
      query: ({ schoolId, month }) => ({ url: `${su(schoolId)}/allowance`, params: month ? { month } : {} }),
      providesTags: ['Substitutions'],
    }),
    sendProxyAllowance: build.mutation<AllowanceSendResultDto, { schoolId: string; month: string }>({
      query: ({ schoolId, month }) => ({ url: `${su(schoolId)}/allowance/${month}/send`, method: 'POST', body: {} }),
      invalidatesTags: ['Substitutions', 'Approvals'],
    }),

    getMyProxies: build.query<MyProxiesDto, { schoolId: string; date?: string }>({
      query: ({ schoolId, date }) => ({ url: `${su(schoolId)}/mine`, params: date ? { date } : {} }),
      providesTags: ['Substitutions'],
    }),
    getSubstitutionHome: build.query<SubHomeDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${su(schoolId)}/home` }),
      providesTags: ['Substitutions'],
    }),
    getRegisterHolders: build.query<RegistersDto, { schoolId: string; date?: string }>({
      query: ({ schoolId, date }) => ({ url: `${su(schoolId)}/registers`, params: date ? { date } : {} }),
      providesTags: ['Substitutions'],
    }),
    getMayMark: build.query<MayMarkDto, { schoolId: string; divisionId: string; date?: string; slot?: string }>({
      query: ({ schoolId, divisionId, date, slot }) => ({ url: `${su(schoolId)}/may-mark`, params: { divisionId, ...(date ? { date } : {}), ...(slot ? { slot } : {}) } }),
      providesTags: ['Substitutions'],
    }),
  }),
});

export const {
  useGetSubstitutionBoardQuery,
  useGetSubstituteCandidatesQuery,
  useAssignSubstituteMutation,
  useAutoAssignSubstitutesMutation,
  useRemoveSubstitutionMutation,
  useReleaseSubstitutionsMutation,
  useCannotTakeProxyMutation,
  useGetFallbackOptionsQuery,
  useChooseFallbackMutation,
  useGetOnDutyEntriesQuery,
  useAddOnDutyEntryMutation,
  useRemoveOnDutyEntryMutation,
  useGetProxyRulesQuery,
  useSaveProxyRulesMutation,
  useAddProxyExemptionMutation,
  useRemoveProxyExemptionMutation,
  useGetSubstitutionSheetQuery,
  useShareSubstitutionSheetMutation,
  useGetProxyLogQuery,
  useExportProxyLogMutation,
  useGetProxyCountsQuery,
  useGetProxyAllowanceQuery,
  useSendProxyAllowanceMutation,
  useGetMyProxiesQuery,
  useGetSubstitutionHomeQuery,
  useGetRegisterHoldersQuery,
  useGetMayMarkQuery,
} = substitutionsApi;
