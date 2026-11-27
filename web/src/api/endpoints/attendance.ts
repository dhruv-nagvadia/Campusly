import { baseApi } from '../baseApi';
import type {
  CorrectionInput,
  CorrectionResultDto,
  DailyDto,
  FreezeInput,
  HistoryDto,
  MonthlyDto,
  RegisterDto,
  RulesDto,
  SaveRegisterInput,
  SaveRegisterResult,
  SaveRulesInput,
  StudentAttendanceDto,
  TodayDto,
} from '../dto/attendance';

/**
 * Flow 13b (student attendance): today's cards, the register of a day and its history, corrections, the daily dashboard, rules
 * and freeze, the monthly register, and the student's summary. Everything is tagged 'Attendance'. A correction raises an
 * approvals request and a decision in the approvals inbox changes a register, so the correction invalidates 'Approvals' and
 * the engine decision endpoint invalidates 'Attendance' too. A register change shows on the student tab, so it also touches 'Students'.
 */

const att = (schoolId: string) => `/schools/${schoolId}/attendance`;

export const attendanceApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getAttendanceToday: build.query<TodayDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${att(schoolId)}/today` }),
      providesTags: ['Attendance'],
    }),
    getRegister: build.query<RegisterDto, { schoolId: string; divisionId: string; date?: string }>({
      query: ({ schoolId, divisionId, date }) => ({ url: `${att(schoolId)}/divisions/${divisionId}/register`, params: date ? { date } : {} }),
      providesTags: ['Attendance'],
    }),
    saveRegister: build.mutation<SaveRegisterResult, { schoolId: string; divisionId: string; body: SaveRegisterInput }>({
      query: ({ schoolId, divisionId, body }) => ({ url: `${att(schoolId)}/divisions/${divisionId}/register`, method: 'PUT', body }),
      invalidatesTags: ['Attendance', 'Students'],
    }),
    getRegisterHistory: build.query<HistoryDto, { schoolId: string; divisionId: string; date: string }>({
      query: ({ schoolId, divisionId, date }) => ({ url: `${att(schoolId)}/divisions/${divisionId}/history`, params: { date } }),
      providesTags: ['Attendance'],
    }),
    raiseCorrection: build.mutation<CorrectionResultDto, { schoolId: string; body: CorrectionInput }>({
      query: ({ schoolId, body }) => ({ url: `${att(schoolId)}/corrections`, method: 'POST', body }),
      invalidatesTags: ['Attendance', 'Approvals'],
    }),
    getDaily: build.query<DailyDto, { schoolId: string; date?: string }>({
      query: ({ schoolId, date }) => ({ url: `${att(schoolId)}/daily`, params: date ? { date } : {} }),
      providesTags: ['Attendance'],
    }),
    getAttendanceRules: build.query<RulesDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${att(schoolId)}/rules` }),
      providesTags: ['Attendance'],
    }),
    saveAttendanceRules: build.mutation<RulesDto, { schoolId: string; body: SaveRulesInput }>({
      query: ({ schoolId, body }) => ({ url: `${att(schoolId)}/rules`, method: 'PUT', body }),
      invalidatesTags: ['Attendance', 'Students'],
    }),
    saveFreeze: build.mutation<RulesDto, { schoolId: string; body: FreezeInput }>({
      query: ({ schoolId, body }) => ({ url: `${att(schoolId)}/freeze`, method: 'PUT', body }),
      invalidatesTags: ['Attendance'],
    }),
    getMonthly: build.query<MonthlyDto, { schoolId: string; divisionId?: string; month?: string }>({
      query: ({ schoolId, divisionId, month }) => ({ url: `${att(schoolId)}/monthly`, params: { ...(divisionId ? { divisionId } : {}), ...(month ? { month } : {}) } }),
      providesTags: ['Attendance'],
    }),
    getStudentAttendance: build.query<StudentAttendanceDto, { schoolId: string; studentId: string; month?: string }>({
      query: ({ schoolId, studentId, month }) => ({ url: `${att(schoolId)}/students/${studentId}`, params: month ? { month } : {} }),
      providesTags: ['Attendance'],
    }),
  }),
});

export const {
  useGetAttendanceTodayQuery,
  useGetRegisterQuery,
  useSaveRegisterMutation,
  useGetRegisterHistoryQuery,
  useRaiseCorrectionMutation,
  useGetDailyQuery,
  useGetAttendanceRulesQuery,
  useSaveAttendanceRulesMutation,
  useSaveFreezeMutation,
  useGetMonthlyQuery,
  useGetStudentAttendanceQuery,
} = attendanceApi;
