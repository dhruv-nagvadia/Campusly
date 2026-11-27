import { baseApi } from '../baseApi';
import type {
  BlockersDto,
  DeviceInput,
  DevicesDto,
  ImportCheckDto,
  ImportCheckInput,
  ImportResultDto,
  KeepOpenInput,
  LateWaiverCheckDto,
  LateWaiverCheckInput,
  LateWaiverInput,
  LateWaiverResultDto,
  ManualPunchInput,
  MapDeviceUserInput,
  MarkAbsentInput,
  MonthActionResultDto,
  MonthExportDto,
  MonthExportInput,
  MonthsDto,
  MyAttendanceDto,
  OfflinePunchInput,
  OfflinePunchResultDto,
  PunchInput,
  PunchResultDto,
  PunchReviewInput,
  RegularisationInput,
  RegularisationResultDto,
  ReopenInput,
  ReviewDto,
  SettingsInput,
  ShiftInput,
  ShiftsDto,
  StaffAttHomeDto,
  TodayDto,
  UndoAbsentInput,
} from '../dto/staffAttendance';

/**
 * Flow 13d (staff attendance). Every call carries 'StaffAttendance'. Leave decisions and approvals change what a day shows, so the queries also
 * provide 'Leave' and 'Approvals', and a mutation that raises a request (missed punch, waiver, reopen) invalidates 'Approvals'.
 */

const sa = (schoolId: string) => `/schools/${schoolId}/staff-attendance`;
const reads = ['StaffAttendance', 'Leave', 'Approvals'] as const;

export const staffAttendanceApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getMyAttendance: build.query<MyAttendanceDto, { schoolId: string; month?: string }>({
      query: ({ schoolId, month }) => ({ url: `${sa(schoolId)}/me`, params: month ? { month } : {} }),
      providesTags: [...reads],
    }),
    punch: build.mutation<PunchResultDto, { schoolId: string; body: PunchInput }>({
      query: ({ schoolId, body }) => ({ url: `${sa(schoolId)}/me/punch`, method: 'POST', body }),
      invalidatesTags: ['StaffAttendance'],
    }),
    sendOfflinePunches: build.mutation<OfflinePunchResultDto, { schoolId: string; body: OfflinePunchInput }>({
      query: ({ schoolId, body }) => ({ url: `${sa(schoolId)}/me/punch/offline`, method: 'POST', body }),
      invalidatesTags: ['StaffAttendance'],
    }),
    raiseRegularisation: build.mutation<RegularisationResultDto, { schoolId: string; body: RegularisationInput }>({
      query: ({ schoolId, body }) => ({ url: `${sa(schoolId)}/me/regularisations`, method: 'POST', body }),
      invalidatesTags: ['StaffAttendance', 'Approvals'],
    }),

    getStaffToday: build.query<TodayDto, { schoolId: string; date?: string; q?: string; status?: string; departmentId?: string; page?: number }>({
      query: ({ schoolId, date, q, status, departmentId, page }) => ({
        url: `${sa(schoolId)}/today`,
        params: { ...(date ? { date } : {}), ...(q ? { q } : {}), ...(status && status !== 'all' ? { status } : {}), ...(departmentId ? { departmentId } : {}), ...(page && page > 1 ? { page } : {}) },
      }),
      providesTags: [...reads],
    }),
    markStaffAbsent: build.mutation<{ message: string }, { schoolId: string; body: MarkAbsentInput }>({
      query: ({ schoolId, body }) => ({ url: `${sa(schoolId)}/mark-absent`, method: 'POST', body }),
      invalidatesTags: ['StaffAttendance', 'Substitutions'],
    }),
    undoStaffAbsent: build.mutation<{ message: string }, { schoolId: string; body: UndoAbsentInput }>({
      query: ({ schoolId, body }) => ({ url: `${sa(schoolId)}/mark-absent/undo`, method: 'POST', body }),
      invalidatesTags: ['StaffAttendance', 'Substitutions'],
    }),
    addManualPunch: build.mutation<{ message: string }, { schoolId: string; body: ManualPunchInput }>({
      query: ({ schoolId, body }) => ({ url: `${sa(schoolId)}/manual-punch`, method: 'POST', body }),
      invalidatesTags: ['StaffAttendance', 'Substitutions'],
    }),
    getPunchReview: build.query<ReviewDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${sa(schoolId)}/review` }),
      providesTags: ['StaffAttendance'],
    }),
    reviewPunch: build.mutation<{ message: string }, { schoolId: string; punchId: string; body: PunchReviewInput }>({
      query: ({ schoolId, punchId, body }) => ({ url: `${sa(schoolId)}/punches/${punchId}/review`, method: 'POST', body }),
      invalidatesTags: ['StaffAttendance', 'Substitutions'],
    }),
    checkLateWaiver: build.mutation<LateWaiverCheckDto, { schoolId: string; body: LateWaiverCheckInput }>({
      query: ({ schoolId, body }) => ({ url: `${sa(schoolId)}/late-waivers/check`, method: 'POST', body }),
    }),
    raiseLateWaiver: build.mutation<LateWaiverResultDto, { schoolId: string; body: LateWaiverInput }>({
      query: ({ schoolId, body }) => ({ url: `${sa(schoolId)}/late-waivers`, method: 'POST', body }),
      invalidatesTags: ['StaffAttendance', 'Approvals'],
    }),

    getShifts: build.query<ShiftsDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${sa(schoolId)}/shifts` }),
      providesTags: ['StaffAttendance'],
    }),
    createShift: build.mutation<ShiftsDto, { schoolId: string; body: ShiftInput }>({
      query: ({ schoolId, body }) => ({ url: `${sa(schoolId)}/shifts`, method: 'POST', body }),
      invalidatesTags: ['StaffAttendance'],
    }),
    updateShift: build.mutation<ShiftsDto, { schoolId: string; shiftId: string; body: ShiftInput }>({
      query: ({ schoolId, shiftId, body }) => ({ url: `${sa(schoolId)}/shifts/${shiftId}`, method: 'PUT', body }),
      invalidatesTags: ['StaffAttendance'],
    }),
    saveStaffAttSettings: build.mutation<ShiftsDto, { schoolId: string; body: SettingsInput }>({
      query: ({ schoolId, body }) => ({ url: `${sa(schoolId)}/settings`, method: 'PUT', body }),
      invalidatesTags: ['StaffAttendance'],
    }),

    getBiometricDevices: build.query<DevicesDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${sa(schoolId)}/devices` }),
      providesTags: ['StaffAttendance'],
    }),
    createDevice: build.mutation<DevicesDto, { schoolId: string; body: DeviceInput }>({
      query: ({ schoolId, body }) => ({ url: `${sa(schoolId)}/devices`, method: 'POST', body }),
      invalidatesTags: ['StaffAttendance'],
    }),
    updateDevice: build.mutation<DevicesDto, { schoolId: string; deviceId: string; body: DeviceInput }>({
      query: ({ schoolId, deviceId, body }) => ({ url: `${sa(schoolId)}/devices/${deviceId}`, method: 'PUT', body }),
      invalidatesTags: ['StaffAttendance'],
    }),
    mapDeviceUser: build.mutation<DevicesDto, { schoolId: string; deviceId: string; body: MapDeviceUserInput }>({
      query: ({ schoolId, deviceId, body }) => ({ url: `${sa(schoolId)}/devices/${deviceId}/users`, method: 'POST', body }),
      invalidatesTags: ['StaffAttendance'],
    }),
    unmapDeviceUser: build.mutation<DevicesDto, { schoolId: string; userId: string }>({
      query: ({ schoolId, userId }) => ({ url: `${sa(schoolId)}/device-users/${userId}`, method: 'DELETE' }),
      invalidatesTags: ['StaffAttendance'],
    }),
    checkPunchImport: build.mutation<ImportCheckDto, { schoolId: string; deviceId: string; body: ImportCheckInput }>({
      query: ({ schoolId, deviceId, body }) => ({ url: `${sa(schoolId)}/devices/${deviceId}/import/check`, method: 'POST', body }),
    }),
    importPunches: build.mutation<ImportResultDto, { schoolId: string; deviceId: string; body: ImportCheckInput }>({
      query: ({ schoolId, deviceId, body }) => ({ url: `${sa(schoolId)}/devices/${deviceId}/import`, method: 'POST', body }),
      invalidatesTags: ['StaffAttendance'],
    }),

    getAttendanceMonths: build.query<MonthsDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${sa(schoolId)}/months` }),
      providesTags: [...reads],
    }),
    getMonthBlockers: build.query<BlockersDto, { schoolId: string; month: string }>({
      query: ({ schoolId, month }) => ({ url: `${sa(schoolId)}/months/${month}/blockers` }),
      providesTags: [...reads],
    }),
    closeMonth: build.mutation<MonthActionResultDto, { schoolId: string; month: string }>({
      query: ({ schoolId, month }) => ({ url: `${sa(schoolId)}/months/${month}/close`, method: 'POST', body: {} }),
      invalidatesTags: ['StaffAttendance'],
    }),
    reopenMonth: build.mutation<MonthActionResultDto, { schoolId: string; month: string; body: ReopenInput }>({
      query: ({ schoolId, month, body }) => ({ url: `${sa(schoolId)}/months/${month}/reopen`, method: 'POST', body }),
      invalidatesTags: ['StaffAttendance', 'Approvals'],
    }),
    keepMonthOpen: build.mutation<MonthActionResultDto, { schoolId: string; month: string; body: KeepOpenInput }>({
      query: ({ schoolId, month, body }) => ({ url: `${sa(schoolId)}/months/${month}/keep-open`, method: 'POST', body }),
      invalidatesTags: ['StaffAttendance'],
    }),
    exportMonth: build.mutation<MonthExportDto, { schoolId: string; month: string; body: MonthExportInput }>({
      query: ({ schoolId, month, body }) => ({ url: `${sa(schoolId)}/months/${month}/export`, method: 'POST', body }),
    }),

    getStaffAttHome: build.query<StaffAttHomeDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${sa(schoolId)}/home` }),
      providesTags: [...reads],
    }),
  }),
});

export const {
  useGetMyAttendanceQuery,
  usePunchMutation,
  useSendOfflinePunchesMutation,
  useRaiseRegularisationMutation,
  useGetStaffTodayQuery,
  useMarkStaffAbsentMutation,
  useUndoStaffAbsentMutation,
  useAddManualPunchMutation,
  useGetPunchReviewQuery,
  useReviewPunchMutation,
  useCheckLateWaiverMutation,
  useRaiseLateWaiverMutation,
  useGetShiftsQuery,
  useCreateShiftMutation,
  useUpdateShiftMutation,
  useSaveStaffAttSettingsMutation,
  useGetBiometricDevicesQuery,
  useCreateDeviceMutation,
  useUpdateDeviceMutation,
  useMapDeviceUserMutation,
  useUnmapDeviceUserMutation,
  useCheckPunchImportMutation,
  useImportPunchesMutation,
  useGetAttendanceMonthsQuery,
  useGetMonthBlockersQuery,
  useCloseMonthMutation,
  useReopenMonthMutation,
  useKeepMonthOpenMutation,
  useExportMonthMutation,
  useGetStaffAttHomeQuery,
} = staffAttendanceApi;
