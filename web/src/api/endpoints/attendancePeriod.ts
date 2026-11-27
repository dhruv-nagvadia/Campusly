import { baseApi } from '../baseApi';
import type {
  OpeningAttendanceDto,
  OpeningPreviewDto,
  OpeningResultDto,
  OpeningUploadInput,
  PeriodRegisterDto,
  PeriodsDto,
  SavePeriodInput,
  SavePeriodResult,
  StudentSubjectsDto,
  SubjectReportDto,
} from '../dto/attendancePeriod';

/**
 * Flow 13f: my periods, the register of one period, subject-wise attendance and the opening attendance import. Tagged 'Attendance':
 * saving the first period writes the daily register, and an import changes the percentages of the student tab, so those touch 'Students' too.
 */

const att = (schoolId: string) => `/schools/${schoolId}/attendance`;

export const attendancePeriodApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getMyPeriods: build.query<PeriodsDto, { schoolId: string; date?: string; divisionId?: string }>({
      query: ({ schoolId, date, divisionId }) => ({ url: `${att(schoolId)}/periods`, params: { ...(date ? { date } : {}), ...(divisionId ? { divisionId } : {}) } }),
      providesTags: ['Attendance'],
    }),
    getPeriodRegister: build.query<PeriodRegisterDto, { schoolId: string; divisionId: string; slot: string; date?: string }>({
      query: ({ schoolId, divisionId, slot, date }) => ({ url: `${att(schoolId)}/divisions/${divisionId}/periods/${slot}/register`, params: date ? { date } : {} }),
      providesTags: ['Attendance'],
    }),
    savePeriodRegister: build.mutation<SavePeriodResult, { schoolId: string; divisionId: string; slot: string; body: SavePeriodInput }>({
      query: ({ schoolId, divisionId, slot, body }) => ({ url: `${att(schoolId)}/divisions/${divisionId}/periods/${slot}/register`, method: 'PUT', body }),
      invalidatesTags: ['Attendance', 'Students'],
    }),
    getSubjectReport: build.query<SubjectReportDto, { schoolId: string; divisionId?: string; from?: string; to?: string }>({
      query: ({ schoolId, divisionId, from, to }) => ({ url: `${att(schoolId)}/subjects`, params: { ...(divisionId ? { divisionId } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) } }),
      providesTags: ['Attendance'],
    }),
    getStudentSubjects: build.query<StudentSubjectsDto, { schoolId: string; studentId: string }>({
      query: ({ schoolId, studentId }) => ({ url: `${att(schoolId)}/students/${studentId}/subjects` }),
      providesTags: ['Attendance'],
    }),
    getOpeningAttendance: build.query<OpeningAttendanceDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${att(schoolId)}/opening` }),
      providesTags: ['Attendance'],
    }),
    previewOpeningAttendance: build.mutation<OpeningPreviewDto, { schoolId: string; body: OpeningUploadInput }>({
      query: ({ schoolId, body }) => ({ url: `${att(schoolId)}/opening/preview`, method: 'POST', body }),
    }),
    importOpeningAttendance: build.mutation<OpeningResultDto, { schoolId: string; body: OpeningUploadInput }>({
      query: ({ schoolId, body }) => ({ url: `${att(schoolId)}/opening`, method: 'POST', body }),
      invalidatesTags: ['Attendance', 'Students'],
    }),
  }),
});

export const {
  useGetMyPeriodsQuery,
  useGetPeriodRegisterQuery,
  useSavePeriodRegisterMutation,
  useGetSubjectReportQuery,
  useGetStudentSubjectsQuery,
  useGetOpeningAttendanceQuery,
  usePreviewOpeningAttendanceMutation,
  useImportOpeningAttendanceMutation,
} = attendancePeriodApi;
