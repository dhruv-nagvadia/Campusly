import { baseApi } from '../baseApi';
import type {
  BoardTemplateDetailDto,
  BoardTemplatesDto,
  CopySourcesDto,
  ImportCommitRequestDto,
  ImportCommitResultDto,
  ImportPreviewDto,
  ImportRequestDto,
  ImportTemplateDto,
  MyPlansDto,
  PlanDto,
  PlanLockInputDto,
  PlanLockResultDto,
  PlanRequestDecisionInputDto,
  PlanRequestInputDto,
  PlanRequestListDto,
  PlanRequestResultDto,
  PlanRequestStatus,
  PlanSaveInputDto,
  PlanSaveResultDto,
  PlannerDto,
  PublishResultDto,
  SpreadInputDto,
  SpreadResultDto,
  StartSyllabusInputDto,
  SyllabusChangesInputDto,
  SyllabusChangesResultDto,
  SyllabusDetailDto,
  SyllabusSavedDto,
  SyllabusSettingsInputDto,
  SyllabusSettingsResultDto,
  SyllabusSlotDto,
  SyllabusStartedDto,
  SyllabusStructureInputDto,
} from '../dto/syllabus';

/**
 * Flow 14c-1: syllabus planner and editor, start / import / board template / copy, planned dates with spread, plan locks, date-change
 * requests and the syllabus settings. Syllabus structure calls are tagged 'Syllabus'; plans, locks, requests and the teacher's list are
 * tagged 'SyllabusPlans'. A publish or a change refreshes both (the divisions' dates and warnings depend on the structure).
 * Ticks, progress, alerts, reports (14c-2) and lesson plans (14c-3) add their own tags later.
 */

const syl = (schoolId: string) => `/schools/${schoolId}/syllabus`;
const planUrl = (schoolId: string, divisionId: string, subjectId: string) => `${syl(schoolId)}/divisions/${divisionId}/subjects/${subjectId}/plan`;

export interface SlotArgs {
  schoolId: string;
  classId: string;
  subjectId: string;
  /** "" for a class without streams. */
  stream: string;
}

export interface PlannerArgs {
  schoolId: string;
  classId?: string;
  groupId?: string;
}

export interface PlanArgs {
  schoolId: string;
  divisionId: string;
  subjectId: string;
}

export interface PlanRequestListArgs {
  schoolId: string;
  status?: PlanRequestStatus | 'decided';
  divisionId?: string;
  subjectId?: string;
}

export const syllabusApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getSyllabusSettings: build.query<SyllabusSettingsResultDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${syl(schoolId)}/settings` }),
      providesTags: ['Syllabus'],
    }),
    saveSyllabusSettings: build.mutation<SyllabusSettingsResultDto, { schoolId: string; body: SyllabusSettingsInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${syl(schoolId)}/settings`, method: 'PUT', body }),
      // 14c-3: who must send a plan, the due time and the check lag levels follow the settings, so lesson plans and progress figures refresh too.
      invalidatesTags: ['Syllabus', 'SyllabusPlans', 'SyllabusProgress', 'LessonPlans'],
    }),

    getSyllabusPlanner: build.query<PlannerDto, PlannerArgs>({
      query: ({ schoolId, classId, groupId }) => ({ url: `${syl(schoolId)}/planner`, params: { ...(classId ? { classId } : {}), ...(groupId ? { groupId } : {}) } }),
      providesTags: ['Syllabus', 'SyllabusPlans'],
    }),
    getSyllabusSlot: build.query<SyllabusSlotDto, SlotArgs>({
      query: ({ schoolId, classId, subjectId, stream }) => ({ url: `${syl(schoolId)}/slot`, params: { classId, subjectId, stream } }),
      providesTags: ['Syllabus'],
    }),
    startSyllabus: build.mutation<SyllabusStartedDto, { schoolId: string; body: StartSyllabusInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${syl(schoolId)}/syllabi`, method: 'POST', body }),
      invalidatesTags: ['Syllabus'],
    }),
    getSyllabus: build.query<SyllabusDetailDto, { schoolId: string; syllabusId: string }>({
      query: ({ schoolId, syllabusId }) => ({ url: `${syl(schoolId)}/syllabi/${syllabusId}` }),
      providesTags: ['Syllabus'],
    }),
    saveSyllabusStructure: build.mutation<SyllabusSavedDto, { schoolId: string; syllabusId: string; body: SyllabusStructureInputDto }>({
      query: ({ schoolId, syllabusId, body }) => ({ url: `${syl(schoolId)}/syllabi/${syllabusId}/structure`, method: 'PUT', body }),
      invalidatesTags: ['Syllabus'],
    }),
    deleteSyllabus: build.mutation<{ message: string }, { schoolId: string; syllabusId: string }>({
      query: ({ schoolId, syllabusId }) => ({ url: `${syl(schoolId)}/syllabi/${syllabusId}`, method: 'DELETE' }),
      invalidatesTags: ['Syllabus', 'SyllabusPlans'],
    }),
    publishSyllabus: build.mutation<PublishResultDto, { schoolId: string; syllabusId: string }>({
      query: ({ schoolId, syllabusId }) => ({ url: `${syl(schoolId)}/syllabi/${syllabusId}/publish`, method: 'POST' }),
      invalidatesTags: ['Syllabus', 'SyllabusPlans'],
    }),
    changeSyllabus: build.mutation<SyllabusChangesResultDto, { schoolId: string; syllabusId: string; body: SyllabusChangesInputDto }>({
      query: ({ schoolId, syllabusId, body }) => ({ url: `${syl(schoolId)}/syllabi/${syllabusId}/changes`, method: 'POST', body }),
      invalidatesTags: ['Syllabus', 'SyllabusPlans'],
    }),

    getCopySources: build.query<CopySourcesDto, SlotArgs>({
      query: ({ schoolId, classId, subjectId, stream }) => ({ url: `${syl(schoolId)}/copy-sources`, params: { classId, subjectId, stream } }),
      providesTags: ['Syllabus'],
    }),
    getBoardTemplates: build.query<BoardTemplatesDto, { schoolId: string; classId: string; subjectId: string }>({
      query: ({ schoolId, classId, subjectId }) => ({ url: `${syl(schoolId)}/templates`, params: { classId, subjectId } }),
    }),
    getBoardTemplate: build.query<BoardTemplateDetailDto, { schoolId: string; templateId: string }>({
      query: ({ schoolId, templateId }) => ({ url: `${syl(schoolId)}/templates/${templateId}` }),
    }),

    /** The CSV with the instruction lines, built on the server so the columns and the example rows stay with the rules. */
    getImportTemplate: build.query<ImportTemplateDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${syl(schoolId)}/import/template` }),
    }),
    /** A mutation (a POST with a body), but it changes nothing: the check is recomputed from the posted rows each time (D6). */
    previewSyllabusImport: build.mutation<ImportPreviewDto, { schoolId: string; body: ImportRequestDto }>({
      query: ({ schoolId, body }) => ({ url: `${syl(schoolId)}/import/preview`, method: 'POST', body }),
    }),
    commitSyllabusImport: build.mutation<ImportCommitResultDto, { schoolId: string; body: ImportCommitRequestDto }>({
      query: ({ schoolId, body }) => ({ url: `${syl(schoolId)}/import/commit`, method: 'POST', body }),
      invalidatesTags: ['Syllabus'],
    }),

    getMyPlans: build.query<MyPlansDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${syl(schoolId)}/my-plans` }),
      providesTags: ['Syllabus', 'SyllabusPlans'],
    }),
    getPlan: build.query<PlanDto, PlanArgs>({
      query: ({ schoolId, divisionId, subjectId }) => ({ url: planUrl(schoolId, divisionId, subjectId) }),
      providesTags: ['Syllabus', 'SyllabusPlans'],
    }),
    savePlan: build.mutation<PlanSaveResultDto, PlanArgs & { body: PlanSaveInputDto }>({
      query: ({ schoolId, divisionId, subjectId, body }) => ({ url: planUrl(schoolId, divisionId, subjectId), method: 'PUT', body }),
      // A dry run changes nothing, but the page refreshes the same plan anyway; the cost is one read.
      invalidatesTags: ['SyllabusPlans'],
    }),
    spreadPlan: build.mutation<SpreadResultDto, PlanArgs & { body: SpreadInputDto }>({
      query: ({ schoolId, divisionId, subjectId, body }) => ({ url: `${planUrl(schoolId, divisionId, subjectId)}/spread`, method: 'POST', body }),
      invalidatesTags: ['SyllabusPlans'],
    }),
    setPlanLock: build.mutation<PlanLockResultDto, { schoolId: string; body: PlanLockInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${syl(schoolId)}/locks`, method: 'PUT', body }),
      invalidatesTags: ['SyllabusPlans'],
    }),

    getPlanRequests: build.query<PlanRequestListDto, PlanRequestListArgs>({
      query: ({ schoolId, status, divisionId, subjectId }) => ({
        url: `${syl(schoolId)}/plan-requests`,
        params: { ...(status ? { status } : {}), ...(divisionId ? { divisionId } : {}), ...(subjectId ? { subjectId } : {}) },
      }),
      providesTags: ['SyllabusPlans'],
    }),
    raisePlanRequest: build.mutation<PlanRequestResultDto, { schoolId: string; body: PlanRequestInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${syl(schoolId)}/plan-requests`, method: 'POST', body }),
      invalidatesTags: ['SyllabusPlans'],
    }),
    withdrawPlanRequest: build.mutation<PlanRequestResultDto, { schoolId: string; requestId: string }>({
      query: ({ schoolId, requestId }) => ({ url: `${syl(schoolId)}/plan-requests/${requestId}/withdraw`, method: 'POST' }),
      invalidatesTags: ['SyllabusPlans'],
    }),
    decidePlanRequest: build.mutation<PlanRequestResultDto, { schoolId: string; requestId: string; body: PlanRequestDecisionInputDto }>({
      query: ({ schoolId, requestId, body }) => ({ url: `${syl(schoolId)}/plan-requests/${requestId}/decision`, method: 'POST', body }),
      invalidatesTags: ['SyllabusPlans'],
    }),
  }),
});

export const {
  useGetSyllabusSettingsQuery,
  useSaveSyllabusSettingsMutation,
  useGetSyllabusPlannerQuery,
  useGetSyllabusSlotQuery,
  useStartSyllabusMutation,
  useGetSyllabusQuery,
  useSaveSyllabusStructureMutation,
  useDeleteSyllabusMutation,
  usePublishSyllabusMutation,
  useChangeSyllabusMutation,
  useGetCopySourcesQuery,
  useGetBoardTemplatesQuery,
  useGetBoardTemplateQuery,
  useLazyGetImportTemplateQuery,
  useGetImportTemplateQuery,
  usePreviewSyllabusImportMutation,
  useCommitSyllabusImportMutation,
  useGetMyPlansQuery,
  useGetPlanQuery,
  useSavePlanMutation,
  useSpreadPlanMutation,
  useSetPlanLockMutation,
  useGetPlanRequestsQuery,
  useRaisePlanRequestMutation,
  useWithdrawPlanRequestMutation,
  useDecidePlanRequestMutation,
} = syllabusApi;
