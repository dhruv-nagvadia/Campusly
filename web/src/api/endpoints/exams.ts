import { baseApi } from '../baseApi';
import type {
  ExamCopyInputDto,
  ExamCopyResultDto,
  ExamCopySourcesDto,
  ExamDeleteResultDto,
  ExamDto,
  ExamExportInputDto,
  ExamGroupsDto,
  ExamGroupsInputDto,
  ExamGroupsSaveResultDto,
  ExamInputDto,
  ExamListDto,
  ExamListQuery,
  ExamPackApplyInputDto,
  ExamPackPreviewDto,
  ExamPackResultDto,
  ExamPapersInputDto,
  ExamReopenInputDto,
  ExamReopenResultDto,
  ExamSaveResultDto,
  ExamSettingsDto,
  ExamSettingsInputDto,
  ExamSettingsSaveResultDto,
  FormulaCalcInputDto,
  FormulaCalcResultDto,
  FormulaDeleteResultDto,
  FormulaDto,
  FormulaOverviewDto,
  FormulaReadyResultDto,
  FormulaSaveInputDto,
  FormulaSaveResultDto,
  GradingCreateInputDto,
  GradingDeleteResultDto,
  GradingListDto,
  GradingReadyResultDto,
  GradingSaveInputDto,
  GradingSaveResultDto,
} from '../dto/exams';
import type { ExportResultDto } from '../dto/syllabusProgress';

/**
 * Flow 15a-1: exam setup. Every path is under `/schools/:schoolId/exams`. The mock handler must register the fixed paths (`/settings`, `/groups`,
 * `/grading`, `/formula`, `/pack`, `/copy-sources`, `/copy`, `/export`) BEFORE the `/:examId` paths.
 *
 * Tags: ONE tag, 'Exams'. Every read provides it, every write invalidates it (settings, groups, scales and formulas change the readiness lines and
 * the `can` flags of the list and the exam, and a delete of an exam changes the formulas). The year, class, subject and allocation tags are
 * provided too, because the year's terms and status, the classes and subjects of a class and the teacher of a subject come from Flow 6 and 7 and
 * a change there must refresh the exam pages. The calculator, the CSV export and the pack and copy previews change nothing in the cache.
 *
 * Writes that create something carry `clientRequestId`: the same key sent twice is saved once and answered with `duplicate: true`.
 * Every write is refused with `YEAR_CLOSED` (409) in a Closed year, `SETUP_LOCKED` (409) after marks entry started (papers, components, classes of an
 * exam and groups) and `OUT_OF_SCOPE` (403) for a class or group outside a leader's or named member's scope.
 */

const base = (schoolId: string) => `/schools/${schoolId}/exams`;
const READS = ['Exams', 'Years', 'Classes', 'Subjects', 'Allocation'] as const;
const SETTING_READS = ['Exams', 'Staff', 'Communication'] as const;
const WRITES = ['Exams'] as const;

const params = (o: Record<string, string | number | undefined>): Record<string, string | number> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Record<string, string | number>;

export interface ExamListArgs extends ExamListQuery {
  schoolId: string;
}

export interface YearArgs {
  schoolId: string;
  /** Omitted: the Current year (else the Upcoming one, else the latest). */
  yearId?: string;
}

export interface FormulaArgs {
  schoolId: string;
  yearId?: string;
  groupId: string;
  /** A term id, or the word `year` for the Year formula. */
  termId: string;
}

export const examsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /* ---------- a1: the exam list ---------- */

    /** a1: the exams of a year with tiles, filters, the order-of-work strip and what is not Ready. */
    getExamList: build.query<ExamListDto, ExamListArgs>({
      query: ({ schoolId, yearId, termId, groupId, status, q }) => ({ url: base(schoolId), params: params({ yearId, termId, groupId, status, q }) }),
      providesTags: [...READS],
    }),
    /** a2: add an exam. The server also makes the papers: one per marks subject of every class of the exam (R7). */
    createExam: build.mutation<ExamSaveResultDto, { schoolId: string; body: ExamInputDto }>({
      query: ({ schoolId, body }) => ({ url: base(schoolId), method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    /** a1: CSV of the exam list. Writes an audit event; changes nothing in the cache. */
    exportExamList: build.mutation<ExportResultDto, { schoolId: string; body?: ExamExportInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/export`, method: 'POST', body: body ?? {} }),
    }),

    /* ---------- a3: starter pack and copy ---------- */

    /** a3: what "Use board pack" would create for one exam group. */
    getExamPackPreview: build.query<ExamPackPreviewDto, { schoolId: string; groupId: string; yearId?: string }>({
      query: ({ schoolId, groupId, yearId }) => ({ url: `${base(schoolId)}/pack/preview`, params: params({ groupId, yearId }) }),
      providesTags: [...READS],
    }),
    /** a3: create the exams, Draft formulas and starter scales of the pack for one group (R4). Existing exams are skipped, never changed. */
    applyExamPack: build.mutation<ExamPackResultDto, { schoolId: string; body: ExamPackApplyInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/pack/apply`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    /** a3: earlier years that exams can be copied from, with the class and term mapping and what would be skipped. */
    getExamCopySources: build.query<ExamCopySourcesDto, YearArgs>({
      query: ({ schoolId, yearId }) => ({ url: `${base(schoolId)}/copy-sources`, params: params({ yearId }) }),
      providesTags: [...READS],
    }),
    /** a3: copy exams, papers, components, formulas and scales of another year, every date empty (R5). */
    copyExamsFromYear: build.mutation<ExamCopyResultDto, { schoolId: string; body: ExamCopyInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/copy`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),

    /* ---------- a6: settings and exam groups ---------- */

    /** a6: the school's exam settings, the exam cell members and who is exam cell by role. */
    getExamSettings: build.query<ExamSettingsDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${base(schoolId)}/settings` }),
      providesTags: [...SETTING_READS],
    }),
    /** a6: save the settings and the member list together (Principal). */
    saveExamSettings: build.mutation<ExamSettingsSaveResultDto, { schoolId: string; body: ExamSettingsInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/settings`, method: 'PUT', body }),
      invalidatesTags: [...WRITES],
    }),
    /** a6 and the pickers of a4 and a5: the exam groups of the school with the scales and readiness of one year. */
    getExamGroups: build.query<ExamGroupsDto, YearArgs>({
      query: ({ schoolId, yearId }) => ({ url: `${base(schoolId)}/groups`, params: params({ yearId }) }),
      providesTags: [...READS],
    }),
    /** a6: replace the whole group layout (rename, merge, split). Principal. */
    saveExamGroups: build.mutation<ExamGroupsSaveResultDto, { schoolId: string; body: ExamGroupsInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/groups`, method: 'PUT', body }),
      invalidatesTags: [...WRITES],
    }),

    /* ---------- a4: grading scales ---------- */

    /** a4: the scales of a year, the groups they can attach to and the starter scales. */
    getGradingSchemes: build.query<GradingListDto, YearArgs>({
      query: ({ schoolId, yearId }) => ({ url: `${base(schoolId)}/grading`, params: params({ yearId }) }),
      providesTags: [...READS],
    }),
    /** a4: add a scale, from a starter scale (`presetKey`) or by hand (Principal). */
    createGradingScheme: build.mutation<GradingSaveResultDto, { schoolId: string; body: GradingCreateInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/grading`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    /** a4: change a scale. Not in use: a change of bands or pass mark sets it back to Draft (R15). In use: `reason` is required and it stays Ready. */
    saveGradingScheme: build.mutation<GradingSaveResultDto, { schoolId: string; schemeId: string; body: GradingSaveInputDto }>({
      query: ({ schoolId, schemeId, body }) => ({ url: `${base(schoolId)}/grading/${schemeId}`, method: 'PUT', body }),
      invalidatesTags: [...WRITES],
    }),
    /** a4: delete a Draft scale that no group uses. */
    deleteGradingScheme: build.mutation<GradingDeleteResultDto, { schoolId: string; schemeId: string }>({
      query: ({ schoolId, schemeId }) => ({ url: `${base(schoolId)}/grading/${schemeId}`, method: 'DELETE' }),
      invalidatesTags: [...WRITES],
    }),
    /** a4: the Principal marks a scale Ready. Refused while the bands have a gap or the pass mark lies inside a band. */
    markGradingReady: build.mutation<GradingReadyResultDto, { schoolId: string; schemeId: string }>({
      query: ({ schoolId, schemeId }) => ({ url: `${base(schoolId)}/grading/${schemeId}/ready`, method: 'POST' }),
      invalidatesTags: [...WRITES],
    }),

    /* ---------- a5: term and year formulas ---------- */

    /** a5: one tab per group with the status of each term and of the year. Fixed path, registered before `/formula/:formulaId`. */
    getFormulaOverview: build.query<FormulaOverviewDto, YearArgs>({
      query: ({ schoolId, yearId }) => ({ url: `${base(schoolId)}/formula/overview`, params: params({ yearId }) }),
      providesTags: [...READS],
    }),
    /** a5: the formula of one group and term (or the Year formula): lines, difference, problems, choices. `id` is null while nothing is saved. */
    getTermFormula: build.query<FormulaDto, FormulaArgs>({
      query: ({ schoolId, yearId, groupId, termId }) => ({ url: `${base(schoolId)}/formula`, params: params({ yearId, groupId, termId }) }),
      providesTags: [...READS],
    }),
    /** a5: save a formula as a Draft (create when none exists for the group and term). Weights that do not add up are a problem in the answer, not an error. */
    saveTermFormula: build.mutation<FormulaSaveResultDto, { schoolId: string; body: FormulaSaveInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/formula`, method: 'PUT', body }),
      invalidatesTags: [...WRITES],
    }),
    /** a5: the calculator. Pure: nothing is saved. The answer comes from `computeTerm`. Fixed path, registered before `/formula/:formulaId`. */
    calcTermFormula: build.mutation<FormulaCalcResultDto, { schoolId: string; body: FormulaCalcInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/formula/calc`, method: 'POST', body }),
    }),
    /** a5: delete a Draft formula. */
    deleteTermFormula: build.mutation<FormulaDeleteResultDto, { schoolId: string; formulaId: string }>({
      query: ({ schoolId, formulaId }) => ({ url: `${base(schoolId)}/formula/${formulaId}`, method: 'DELETE' }),
      invalidatesTags: [...WRITES],
    }),
    /** a5: the Principal marks a formula Ready (`WEIGHTS_NOT_100` while the lines do not add up to the total). */
    markFormulaReady: build.mutation<FormulaReadyResultDto, { schoolId: string; formulaId: string }>({
      query: ({ schoolId, formulaId }) => ({ url: `${base(schoolId)}/formula/${formulaId}/ready`, method: 'POST' }),
      invalidatesTags: [...WRITES],
    }),

    /* ---------- a2: one exam ---------- */

    /** a2: one exam with its papers, components, readiness and the options for the form. */
    getExam: build.query<ExamDto, { schoolId: string; examId: string }>({
      query: ({ schoolId, examId }) => ({ url: `${base(schoolId)}/${examId}` }),
      providesTags: [...READS],
    }),
    updateExam: build.mutation<ExamSaveResultDto, { schoolId: string; examId: string; body: ExamInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/${examId}`, method: 'PUT', body }),
      invalidatesTags: [...WRITES],
    }),
    /** a2: delete a Planned exam with no dated paper and no marks. */
    deleteExam: build.mutation<ExamDeleteResultDto, { schoolId: string; examId: string }>({
      query: ({ schoolId, examId }) => ({ url: `${base(schoolId)}/${examId}`, method: 'DELETE' }),
      invalidatesTags: [...WRITES],
    }),
    /** a2: replace the papers and components of the exam. A paper's id is kept when its class, stream and subject are sent again. */
    saveExamPapers: build.mutation<ExamSaveResultDto, { schoolId: string; examId: string; body: ExamPapersInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/${examId}/papers`, method: 'PUT', body }),
      invalidatesTags: [...WRITES],
    }),
    /** a2: the Principal reopens the setup of one exam after marks entry started (R12), with a reason. */
    reopenExamSetup: build.mutation<ExamReopenResultDto, { schoolId: string; examId: string; body: ExamReopenInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/${examId}/reopen`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
  }),
});

export const {
  useGetExamListQuery,
  useCreateExamMutation,
  useExportExamListMutation,
  useGetExamPackPreviewQuery,
  useApplyExamPackMutation,
  useGetExamCopySourcesQuery,
  useCopyExamsFromYearMutation,
  useGetExamSettingsQuery,
  useSaveExamSettingsMutation,
  useGetExamGroupsQuery,
  useSaveExamGroupsMutation,
  useGetGradingSchemesQuery,
  useCreateGradingSchemeMutation,
  useSaveGradingSchemeMutation,
  useDeleteGradingSchemeMutation,
  useMarkGradingReadyMutation,
  useGetFormulaOverviewQuery,
  useGetTermFormulaQuery,
  useSaveTermFormulaMutation,
  useCalcTermFormulaMutation,
  useDeleteTermFormulaMutation,
  useMarkFormulaReadyMutation,
  useGetExamQuery,
  useUpdateExamMutation,
  useDeleteExamMutation,
  useSaveExamPapersMutation,
  useReopenExamSetupMutation,
} = examsApi;
