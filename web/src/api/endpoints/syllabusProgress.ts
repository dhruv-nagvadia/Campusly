import { baseApi } from '../baseApi';
import type {
  CheckRunResultDto,
  CorrectTickInputDto,
  CoverageReportDto,
  ExportInputDto,
  ExportResultDto,
  MineDto,
  ProgressBoardDto,
  ProgressDetailDto,
  ProgressStatusFilter,
  ReportExportInputDto,
  SyllabusAlertKind,
  SyllabusAlertListDto,
  SyllabusCheckDto,
  SyllabusHomeDto,
  TickInputDto,
  TickResultDto,
  TrustSyllabusDto,
  UndoTickInputDto,
} from '../dto/syllabusProgress';

/**
 * Flow 14c-2: ticks, "My syllabus", progress by class and subject, division-subject detail with office corrections, coverage report and CSV
 * exports, lag alerts and the daily check, Home cards, Trust overview. Every read is tagged 'SyllabusProgress' and also 'Syllabus' and
 * 'SyllabusPlans', because figures depend on the syllabus structure and on the planned dates (a publish, a change or a date save refreshes
 * them with no change to the 14c-1 endpoints). A tick or an undo invalidates 'SyllabusProgress' and 'SyllabusPlans' (the planner, my-plans and
 * plan answers carry `progress`, `status` and `completedOn` from ticks). Exports change nothing in the cache.
 */

const syl = (schoolId: string) => `/schools/${schoolId}/syllabus`;
const divUrl = (schoolId: string, divisionId: string, subjectId: string) => `${syl(schoolId)}/divisions/${divisionId}/subjects/${subjectId}`;
const READS = ['SyllabusProgress', 'Syllabus', 'SyllabusPlans'] as const;
const WRITES = ['SyllabusProgress', 'SyllabusPlans'] as const;
/** 14c-3: the reads that carry lesson plan figures (c7 banner, c8 tile, Home cards, Trust cards, the check) are also refreshed by a lesson plan save or decision. */
const WITH_PLANS = [...READS, 'LessonPlans'] as const;

/** Filters shared by the progress board and the coverage report. Omitted means "all". `asOf` must not be in the future. */
export interface ProgressFilterArgs {
  schoolId: string;
  classId?: string;
  divisionId?: string;
  subjectId?: string;
  /** Staff id of the allotted teacher. */
  teacherId?: string;
  status?: ProgressStatusFilter;
  /** yyyy-mm-dd; default today. */
  asOf?: string;
}

export interface ProgressDetailArgs {
  schoolId: string;
  divisionId: string;
  subjectId: string;
  /** yyyy-mm-dd; default today. */
  asOf?: string;
}

export interface AlertsArgs {
  schoolId: string;
  /** yyyy-mm-dd; default 30 days before `to`. */
  from?: string;
  /** yyyy-mm-dd; default today. */
  to?: string;
  kind?: SyllabusAlertKind;
  classId?: string;
}

const filterParams = ({ classId, divisionId, subjectId, teacherId, status, asOf }: Omit<ProgressFilterArgs, 'schoolId'>) => ({
  ...(classId ? { classId } : {}),
  ...(divisionId ? { divisionId } : {}),
  ...(subjectId ? { subjectId } : {}),
  ...(teacherId ? { teacherId } : {}),
  ...(status && status !== 'all' ? { status } : {}),
  ...(asOf ? { asOf } : {}),
});

export const syllabusProgressApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /** c7: the teacher's cards and, for a class teacher, the "My class" tab. */
    getMySyllabus: build.query<MineDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${syl(schoolId)}/mine` }),
      providesTags: [...WITH_PLANS],
    }),
    /** c8: tiles, class chips, rows, the "No teacher allotted" list. */
    getProgressBoard: build.query<ProgressBoardDto, ProgressFilterArgs>({
      query: ({ schoolId, ...f }) => ({ url: `${syl(schoolId)}/progress`, params: filterParams(f) }),
      providesTags: [...WITH_PLANS],
    }),
    /** c9 and the chapter list a c7 card opens. */
    getProgressDetail: build.query<ProgressDetailDto, ProgressDetailArgs>({
      query: ({ schoolId, divisionId, subjectId, asOf }) => ({ url: `${divUrl(schoolId, divisionId, subjectId)}/progress`, params: asOf ? { asOf } : {} }),
      providesTags: [...READS],
    }),
    /** Done on a chapter, or one topic. Carry `clientRequestId` and, from a queue, `clientTickedAt` (R36). */
    tickProgress: build.mutation<TickResultDto, { schoolId: string; divisionId: string; subjectId: string; body: TickInputDto }>({
      query: ({ schoolId, divisionId, subjectId, body }) => ({ url: `${divUrl(schoolId, divisionId, subjectId)}/ticks`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    undoTick: build.mutation<TickResultDto, { schoolId: string; divisionId: string; subjectId: string; body: UndoTickInputDto }>({
      query: ({ schoolId, divisionId, subjectId, body }) => ({ url: `${divUrl(schoolId, divisionId, subjectId)}/ticks/undo`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    /** Office correction (Coordinator in scope, Vice Principal, Principal), always with a reason. */
    correctTick: build.mutation<TickResultDto, { schoolId: string; divisionId: string; subjectId: string; body: CorrectTickInputDto }>({
      query: ({ schoolId, divisionId, subjectId, body }) => ({ url: `${divUrl(schoolId, divisionId, subjectId)}/ticks/correct`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),

    /** c10 */
    getCoverageReport: build.query<CoverageReportDto, ProgressFilterArgs>({
      query: ({ schoolId, ...f }) => ({ url: `${syl(schoolId)}/report`, params: filterParams(f) }),
      providesTags: [...READS],
    }),
    /** CSV of the coverage report, or the audit event of a printed one. Changes nothing, so no tags. */
    exportCoverageReport: build.mutation<ExportResultDto, { schoolId: string; body: ReportExportInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${syl(schoolId)}/report/export`, method: 'POST', body }),
    }),
    /** CSV of the subject detail sheet (c9). */
    exportProgressDetail: build.mutation<ExportResultDto, { schoolId: string; divisionId: string; subjectId: string; body: ExportInputDto }>({
      query: ({ schoolId, divisionId, subjectId, body }) => ({ url: `${divUrl(schoolId, divisionId, subjectId)}/progress/export`, method: 'POST', body }),
    }),
    /** CSV of the syllabus sheet (whole structure with outcomes and periods) of one syllabus. */
    exportSyllabusSheet: build.mutation<ExportResultDto, { schoolId: string; syllabusId: string; body: ExportInputDto }>({
      query: ({ schoolId, syllabusId, body }) => ({ url: `${syl(schoolId)}/syllabi/${syllabusId}/export`, method: 'POST', body }),
    }),

    /** Alerts sent (brief 3.9), newest first. */
    getSyllabusAlerts: build.query<SyllabusAlertListDto, AlertsArgs>({
      query: ({ schoolId, from, to, kind, classId }) => ({
        url: `${syl(schoolId)}/alerts`,
        params: { ...(from ? { from } : {}), ...(to ? { to } : {}), ...(kind ? { kind } : {}), ...(classId ? { classId } : {}) },
      }),
      providesTags: ['SyllabusProgress'],
    }),
    getSyllabusCheck: build.query<SyllabusCheckDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${syl(schoolId)}/check` }),
      providesTags: ['SyllabusProgress', 'LessonPlans'],
    }),
    /** "Run the check now": releases the lag alerts and the daily summary that are due; running it twice in a day changes nothing. */
    runSyllabusCheck: build.mutation<CheckRunResultDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${syl(schoolId)}/check/run`, method: 'POST' }),
      invalidatesTags: ['SyllabusProgress'],
    }),

    /** c15: the Home page cards. */
    getSyllabusHome: build.query<SyllabusHomeDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${syl(schoolId)}/home` }),
      providesTags: [...WITH_PLANS],
    }),
    /** c15: the Trust overview, one card per school the Trustee may open. Trust path, no school id. */
    getTrustSyllabus: build.query<TrustSyllabusDto, void>({
      query: () => ({ url: '/trust/syllabus' }),
      providesTags: [...WITH_PLANS],
    }),
  }),
});

export const {
  useGetMySyllabusQuery,
  useGetProgressBoardQuery,
  useGetProgressDetailQuery,
  useTickProgressMutation,
  useUndoTickMutation,
  useCorrectTickMutation,
  useGetCoverageReportQuery,
  useExportCoverageReportMutation,
  useExportProgressDetailMutation,
  useExportSyllabusSheetMutation,
  useGetSyllabusAlertsQuery,
  useGetSyllabusCheckQuery,
  useRunSyllabusCheckMutation,
  useGetSyllabusHomeQuery,
  useGetTrustSyllabusQuery,
} = syllabusProgressApi;
