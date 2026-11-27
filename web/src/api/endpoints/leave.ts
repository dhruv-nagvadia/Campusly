import { baseApi } from '../baseApi';
import type {
  AdjustBalanceInput,
  AdjustResultDto,
  ImportCheckDto,
  ImportRowInput,
  LeaveApplyInput,
  LeaveBalancesDto,
  LeaveBalancesFilters,
  LeaveCalendarDto,
  LeaveCalendarFilters,
  LeaveCancelInput,
  LeaveCheckDto,
  LeaveCheckInput,
  LeaveDetailDto,
  LeaveDocumentsInput,
  LeaveListDto,
  LeaveListFilters,
  LeavePolicyDto,
  LeavePolicyInput,
  LeaveShortenInput,
  LeaveStaffOptionDto,
  LeaveTypeDto,
  LeaveTypeInput,
  MyLeaveDto,
  MyLeaveFilters,
} from '../dto/leave';

/**
 * Flow 13a (staff leave): My leave, check and apply, the detail, cancel, shorten, calendar, policy and types, balances.
 * Everything is tagged 'Leave'. A decision in the approvals inbox changes a leave, so the engine decision endpoint invalidates
 * 'Leave' too, and a leave change raises or settles a request, so these mutations invalidate 'Approvals'.
 */

function cleanParams(params: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'All')
      .map(([k, v]) => [k, String(v)]),
  );
}

const leave = (schoolId: string) => `/schools/${schoolId}/leave`;
const CHANGED = ['Leave', 'Approvals'] as const;

export const leaveApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getMyLeave: build.query<MyLeaveDto, { schoolId: string } & MyLeaveFilters>({
      query: ({ schoolId, ...f }) => ({ url: `${leave(schoolId)}/me`, params: cleanParams({ ...f }) }),
      providesTags: ['Leave'],
    }),
    checkLeave: build.mutation<LeaveCheckDto, { schoolId: string; body: LeaveCheckInput }>({
      query: ({ schoolId, body }) => ({ url: `${leave(schoolId)}/check`, method: 'POST', body }),
    }),
    applyLeave: build.mutation<LeaveDetailDto, { schoolId: string; body: LeaveApplyInput }>({
      query: ({ schoolId, body }) => ({ url: `${leave(schoolId)}/applications`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    getLeaveList: build.query<LeaveListDto, { schoolId: string } & LeaveListFilters>({
      query: ({ schoolId, ...f }) => ({ url: `${leave(schoolId)}/applications`, params: cleanParams({ ...f }) }),
      providesTags: ['Leave'],
    }),
    getLeave: build.query<LeaveDetailDto, { schoolId: string; id: string }>({
      query: ({ schoolId, id }) => ({ url: `${leave(schoolId)}/applications/${id}` }),
      providesTags: ['Leave'],
    }),
    cancelLeave: build.mutation<LeaveDetailDto, { schoolId: string; id: string; body: LeaveCancelInput }>({
      query: ({ schoolId, id, body }) => ({ url: `${leave(schoolId)}/applications/${id}/cancel`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    shortenLeave: build.mutation<LeaveDetailDto, { schoolId: string; id: string; body: LeaveShortenInput }>({
      query: ({ schoolId, id, body }) => ({ url: `${leave(schoolId)}/applications/${id}/shorten`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    addLeaveDocuments: build.mutation<LeaveDetailDto, { schoolId: string; id: string; body: LeaveDocumentsInput }>({
      query: ({ schoolId, id, body }) => ({ url: `${leave(schoolId)}/applications/${id}/documents`, method: 'POST', body }),
      invalidatesTags: ['Leave'],
    }),

    getLeaveCalendar: build.query<LeaveCalendarDto, { schoolId: string } & LeaveCalendarFilters>({
      query: ({ schoolId, ...f }) => ({ url: `${leave(schoolId)}/calendar`, params: cleanParams({ ...f }) }),
      providesTags: ['Leave'],
    }),

    getLeavePolicy: build.query<LeavePolicyDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${leave(schoolId)}/policy` }),
      providesTags: ['Leave'],
    }),
    saveLeavePolicy: build.mutation<LeavePolicyDto, { schoolId: string; body: LeavePolicyInput }>({
      query: ({ schoolId, body }) => ({ url: `${leave(schoolId)}/policy`, method: 'PUT', body }),
      invalidatesTags: ['Leave'],
    }),
    addLeaveType: build.mutation<LeaveTypeDto, { schoolId: string; body: LeaveTypeInput }>({
      query: ({ schoolId, body }) => ({ url: `${leave(schoolId)}/types`, method: 'POST', body }),
      invalidatesTags: ['Leave'],
    }),
    changeLeaveType: build.mutation<LeaveTypeDto, { schoolId: string; id: string; body: LeaveTypeInput }>({
      query: ({ schoolId, id, body }) => ({ url: `${leave(schoolId)}/types/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['Leave'],
    }),

    getLeaveBalances: build.query<LeaveBalancesDto, { schoolId: string } & LeaveBalancesFilters>({
      query: ({ schoolId, ...f }) => ({ url: `${leave(schoolId)}/balances`, params: cleanParams({ ...f }) }),
      providesTags: ['Leave'],
    }),
    findLeaveStaff: build.query<LeaveStaffOptionDto[], { schoolId: string; q: string }>({
      query: ({ schoolId, q }) => ({ url: `${leave(schoolId)}/staff`, params: cleanParams({ q }) }),
      providesTags: ['Leave'],
    }),
    adjustLeaveBalance: build.mutation<AdjustResultDto, { schoolId: string; body: AdjustBalanceInput }>({
      query: ({ schoolId, body }) => ({ url: `${leave(schoolId)}/balances/adjust`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    checkLeaveImport: build.mutation<ImportCheckDto, { schoolId: string; rows: ImportRowInput[] }>({
      query: ({ schoolId, rows }) => ({ url: `${leave(schoolId)}/balances/import/check`, method: 'POST', body: { rows } }),
    }),
    importLeaveBalances: build.mutation<AdjustResultDto, { schoolId: string; rows: ImportRowInput[] }>({
      query: ({ schoolId, rows }) => ({ url: `${leave(schoolId)}/balances/import`, method: 'POST', body: { rows } }),
      invalidatesTags: [...CHANGED],
    }),
  }),
});

export const {
  useGetMyLeaveQuery,
  useCheckLeaveMutation,
  useApplyLeaveMutation,
  useGetLeaveListQuery,
  useGetLeaveQuery,
  useCancelLeaveMutation,
  useShortenLeaveMutation,
  useAddLeaveDocumentsMutation,
  useGetLeaveCalendarQuery,
  useGetLeavePolicyQuery,
  useSaveLeavePolicyMutation,
  useAddLeaveTypeMutation,
  useChangeLeaveTypeMutation,
  useGetLeaveBalancesQuery,
  useFindLeaveStaffQuery,
  useAdjustLeaveBalanceMutation,
  useCheckLeaveImportMutation,
  useImportLeaveBalancesMutation,
} = leaveApi;
