import { baseApi } from '../baseApi';
import type { RequestSentDto } from '../dto/collection';
import type {
  DefaultersDto,
  DefaultersFilters,
  FineRuleDto,
  FineRuleInput,
  NoticesDto,
  ReminderLogDto,
  ReminderLogFilters,
  ReminderScheduleDto,
  ReminderScheduleInput,
  RemindResultDto,
  WaiveInput,
} from '../dto/dues';

/**
 * Flow 12b (dues): defaulters, demand notices, late fine rule, reminder schedule, reminders log, waiver request.
 * Tagged 'Fees': reading the defaulters or a child's fees brings the late fine up to date, and a reminder or a rule change
 * shows on every dues figure and on the Fees tab. 'Approvals' too, because a waiver is decided in the inbox.
 */

function cleanParams(params: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'All')
      .map(([k, v]) => [k, String(v)]),
  );
}

const fees = (schoolId: string) => `/schools/${schoolId}/fees`;
const CHANGED = ['Fees', 'Approvals'] as const;

export const duesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getDefaulters: build.query<DefaultersDto, { schoolId: string; filters: DefaultersFilters }>({
      query: ({ schoolId, filters }) => ({ url: `${fees(schoolId)}/defaulters`, params: cleanParams({ ...filters }) }),
      providesTags: ['Fees'],
    }),
    remindDefaulters: build.mutation<RemindResultDto, { schoolId: string; studentIds: string[] }>({
      query: ({ schoolId, studentIds }) => ({ url: `${fees(schoolId)}/defaulters/remind`, method: 'POST', body: { studentIds } }),
      invalidatesTags: [...CHANGED],
    }),
    getNotices: build.query<NoticesDto, { schoolId: string; ids: string[]; payBy?: string }>({
      query: ({ schoolId, ids, payBy }) => ({ url: `${fees(schoolId)}/defaulters/notices`, params: cleanParams({ ids: ids.join(','), payBy }) }),
      providesTags: ['Fees'],
    }),
    logNotices: build.mutation<{ count: number }, { schoolId: string; studentIds: string[]; payBy: string }>({
      query: ({ schoolId, ...body }) => ({ url: `${fees(schoolId)}/defaulters/notices/log`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    logExport: build.mutation<{ count: number }, { schoolId: string; what: 'defaulters' | 'reminders'; count: number }>({
      query: ({ schoolId, ...body }) => ({ url: `${fees(schoolId)}/exports`, method: 'POST', body }),
    }),

    getFineRule: build.query<FineRuleDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${fees(schoolId)}/fine-rule` }),
      providesTags: ['Fees'],
    }),
    saveFineRule: build.mutation<FineRuleDto, { schoolId: string; body: FineRuleInput }>({
      query: ({ schoolId, body }) => ({ url: `${fees(schoolId)}/fine-rule`, method: 'PUT', body }),
      invalidatesTags: [...CHANGED],
    }),
    getReminderSchedule: build.query<ReminderScheduleDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${fees(schoolId)}/reminder-schedule` }),
      providesTags: ['Fees'],
    }),
    saveReminderSchedule: build.mutation<ReminderScheduleDto, { schoolId: string; body: ReminderScheduleInput }>({
      query: ({ schoolId, body }) => ({ url: `${fees(schoolId)}/reminder-schedule`, method: 'PUT', body }),
      invalidatesTags: [...CHANGED],
    }),
    runReminders: build.mutation<{ sent: number; skipped: number; students: number }, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${fees(schoolId)}/reminders/run`, method: 'POST' }),
      invalidatesTags: [...CHANGED],
    }),

    getReminderLog: build.query<ReminderLogDto, { schoolId: string; filters: ReminderLogFilters }>({
      query: ({ schoolId, filters }) => ({ url: `${fees(schoolId)}/reminders`, params: cleanParams({ ...filters }) }),
      providesTags: ['Fees'],
    }),

    waiveFine: build.mutation<RequestSentDto, { schoolId: string; fineId: string; body: WaiveInput }>({
      query: ({ schoolId, fineId, body }) => ({ url: `${fees(schoolId)}/fines/${fineId}/waive`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
  }),
});

export const {
  useGetDefaultersQuery,
  useRemindDefaultersMutation,
  useGetNoticesQuery,
  useLogNoticesMutation,
  useLogExportMutation,
  useGetFineRuleQuery,
  useSaveFineRuleMutation,
  useGetReminderScheduleQuery,
  useSaveReminderScheduleMutation,
  useRunRemindersMutation,
  useGetReminderLogQuery,
  useWaiveFineMutation,
} = duesApi;
