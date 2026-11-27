import { baseApi } from '../baseApi';
import type {
  ApproveAllInputDto,
  ApproveAllResultDto,
  LessonPlanComplianceExportInputDto,
  LessonPlanDecisionInputDto,
  LessonPlanDecisionResultDto,
  LessonPlanDetailDto,
  LessonPlanReviewDto,
  LessonPlanReviewState,
  LessonPlanSaveInputDto,
  LessonPlanSaveResultDto,
  MyLessonPlanDto,
} from '../dto/lessonPlans';
import type { ExportInputDto, ExportResultDto } from '../dto/syllabusProgress';

/**
 * Flow 14c-3: the weekly lesson plan (c11), the review list, the plan detail and the decisions (c12), the plan sheet and the compliance file.
 * Base path `/schools/:schoolId/syllabus/lesson-plans`.
 *
 * Tags: every read is tagged 'LessonPlans' and also 'SyllabusProgress' (the prefilled chapter and topic and the "beside the progress" figures follow
 * the ticks), 'Syllabus' and 'SyllabusPlans' (chapters and dates), and 'Leave', 'Allocation' and 'Timetable' (On leave, who has a block, periods of
 * the week), so a tick, a publish, an approved leave or a timetable change refreshes an open plan with no change to those endpoints. A save, a
 * decision and "Approve all" invalidate 'LessonPlans' and 'SyllabusProgress' (the c8 tile, the Home cards, the Trust cards and the check carry
 * lesson plan counts). Exports change nothing in the cache. The 14c-2 reads that carry lesson plan figures (`getMySyllabus`, `getProgressBoard`,
 * `getSyllabusHome`, `getTrustSyllabus`, `getSyllabusCheck`) also provide 'LessonPlans'; saving the settings invalidates 'LessonPlans'.
 *
 * Writes carry `clientRequestId`: the same key sent twice is saved once and answered with `duplicate: true`.
 */

const lp = (schoolId: string) => `/schools/${schoolId}/syllabus/lesson-plans`;
const READS = ['LessonPlans', 'SyllabusProgress', 'Syllabus', 'SyllabusPlans', 'Leave', 'Allocation', 'Timetable'] as const;
const WRITES = ['LessonPlans', 'SyllabusProgress'] as const;

export interface MyLessonPlanArgs {
  schoolId: string;
  /** Any date; the server moves it to its Monday. Omitted: the server picks the week (see `MyLessonPlanDto.week`). */
  week?: string;
  /** A week (Monday) whose plan is copied into the answer: the lines are returned prefilled with that week's text and the current next chapter and topic; nothing is saved. */
  copyFrom?: string;
}

export interface LessonPlanReviewArgs {
  schoolId: string;
  /** Any date; the server moves it to its Monday. Omitted: the plan week that was most recently due. */
  week?: string;
  /** Omitted: every state. */
  state?: LessonPlanReviewState;
  classId?: string;
  /** Staff id. */
  teacherId?: string;
}

export const lessonPlansApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /** c11: the caller's plan for a week, or the prefilled blocks, the due time, the state and the history. */
    getMyLessonPlan: build.query<MyLessonPlanDto, MyLessonPlanArgs>({
      query: ({ schoolId, week, copyFrom }) => ({ url: `${lp(schoolId)}/mine`, params: { ...(week ? { week } : {}), ...(copyFrom ? { copyFrom } : {}) } }),
      providesTags: [...READS],
    }),
    /** c11: save a Draft (`submit: false`) or send the plan (`submit: true`); a Submitted plan saved again becomes the next version. */
    saveMyLessonPlan: build.mutation<LessonPlanSaveResultDto, { schoolId: string; body: LessonPlanSaveInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${lp(schoolId)}/mine`, method: 'PUT', body }),
      invalidatesTags: [...WRITES],
    }),

    /** c12: the week's teachers with their state, the tiles, the tab counts and what "Approve all" would approve. */
    getLessonPlanReview: build.query<LessonPlanReviewDto, LessonPlanReviewArgs>({
      query: ({ schoolId, week, state, classId, teacherId }) => ({
        url: lp(schoolId),
        params: { ...(week ? { week } : {}), ...(state ? { state } : {}), ...(classId ? { classId } : {}), ...(teacherId ? { teacherId } : {}) },
      }),
      providesTags: [...READS],
    }),
    /** c12 drawer: one sent plan with its versions and the planned chapters beside the progress. */
    getLessonPlan: build.query<LessonPlanDetailDto, { schoolId: string; planId: string }>({
      query: ({ schoolId, planId }) => ({ url: `${lp(schoolId)}/${planId}` }),
      providesTags: [...READS],
    }),
    /** Approve, Return (remark of 10 to 500 characters) or Reopen an Approved plan; names the version read. */
    decideLessonPlan: build.mutation<LessonPlanDecisionResultDto, { schoolId: string; planId: string; body: LessonPlanDecisionInputDto }>({
      query: ({ schoolId, planId, body }) => ({ url: `${lp(schoolId)}/${planId}/decision`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    /** "Approve all N": approves the Submitted plans the caller saw, inside their scope and not their own. */
    approveAllLessonPlans: build.mutation<ApproveAllResultDto, { schoolId: string; body: ApproveAllInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${lp(schoolId)}/approve-all`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),

    /** CSV of the lesson plan sheet of one plan, or the audit event of a printed one (`format: print`, `csv` null). Changes nothing, so no tags. */
    exportLessonPlan: build.mutation<ExportResultDto, { schoolId: string; planId: string; body: ExportInputDto }>({
      query: ({ schoolId, planId, body }) => ({ url: `${lp(schoolId)}/${planId}/export`, method: 'POST', body }),
    }),
    /** CSV of the lesson plan compliance file for a range of weeks. */
    exportLessonPlanCompliance: build.mutation<ExportResultDto, { schoolId: string; body: LessonPlanComplianceExportInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${lp(schoolId)}/compliance/export`, method: 'POST', body }),
    }),
  }),
});

export const {
  useGetMyLessonPlanQuery,
  useSaveMyLessonPlanMutation,
  useGetLessonPlanReviewQuery,
  useGetLessonPlanQuery,
  useDecideLessonPlanMutation,
  useApproveAllLessonPlansMutation,
  useExportLessonPlanMutation,
  useExportLessonPlanComplianceMutation,
} = lessonPlansApi;
