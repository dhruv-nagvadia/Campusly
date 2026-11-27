import { baseApi } from '../baseApi';
import type {
  AlertsDto,
  CancelLeaveInput,
  CloseFollowupInput,
  DecideLeaveInput,
  DecideLeaveResultDto,
  FollowupDto,
  FollowupsDto,
  LeaveDto,
  LeaveListDto,
  LeavePreviewDto,
  LeavePreviewInput,
  LeaveStudentDto,
  LeaveTab,
  LogCallInput,
  LowDto,
  LowExportDto,
  ParentAttendanceDto,
  ParentCalendarDto,
  ParentLeaveInput,
  ParentLeaveResultDto,
  ParentLeavesDto,
  RecordLeaveInput,
  RecordLeaveResultDto,
  SendNowResultDto,
} from '../dto/attendanceLeave';
import type { FollowupStatus } from '@/domain/attendanceLeave';

/**
 * Flow 13c (student leave, follow-ups, absent alerts, low attendance, the parent's pages). Staff calls are tagged 'Attendance'
 * like 13b, because a decision changes the registers, the Home cards and the student tab, and a register save changes the leave
 * and follow-up lists. A decision or a correction also touches 'Approvals' (a locked Absent day raises a correction) and
 * 'Students'. The parent pages use the same tag so a mark or a decision refreshes them.
 */

const att = (schoolId: string) => `/schools/${schoolId}/attendance`;

export const attendanceLeaveApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /* ---------- leave: staff ---------- */
    getLeaveRequests: build.query<LeaveListDto, { schoolId: string; tab?: LeaveTab; divisionId?: string }>({
      query: ({ schoolId, tab, divisionId }) => ({ url: `${att(schoolId)}/leaves`, params: { ...(tab ? { tab } : {}), ...(divisionId ? { divisionId } : {}) } }),
      providesTags: ['Attendance'],
    }),
    getLeave: build.query<LeaveDto, { schoolId: string; leaveId: string }>({
      query: ({ schoolId, leaveId }) => ({ url: `${att(schoolId)}/leaves/${leaveId}` }),
      providesTags: ['Attendance'],
    }),
    /** What Approve would change, for a leave that exists. */
    getLeavePreview: build.query<LeavePreviewDto, { schoolId: string; leaveId: string }>({
      query: ({ schoolId, leaveId }) => ({ url: `${att(schoolId)}/leaves/${leaveId}/preview` }),
      providesTags: ['Attendance'],
    }),
    decideLeave: build.mutation<DecideLeaveResultDto, { schoolId: string; leaveId: string; body: DecideLeaveInput }>({
      query: ({ schoolId, leaveId, body }) => ({ url: `${att(schoolId)}/leaves/${leaveId}/decision`, method: 'POST', body }),
      invalidatesTags: ['Attendance', 'Approvals', 'Students'],
    }),
    markLeaveDocument: build.mutation<LeaveDto, { schoolId: string; leaveId: string }>({
      query: ({ schoolId, leaveId }) => ({ url: `${att(schoolId)}/leaves/${leaveId}/document`, method: 'POST' }),
      invalidatesTags: ['Attendance'],
    }),
    cancelLeaveStaff: build.mutation<LeaveDto, { schoolId: string; leaveId: string; body: CancelLeaveInput }>({
      query: ({ schoolId, leaveId, body }) => ({ url: `${att(schoolId)}/leaves/${leaveId}/cancel`, method: 'POST', body }),
      invalidatesTags: ['Attendance', 'Approvals', 'Students'],
    }),
    /** What a leave of these dates would change, before it is saved (the Record leave drawer). */
    previewNewLeave: build.mutation<LeavePreviewDto, { schoolId: string; body: LeavePreviewInput }>({
      query: ({ schoolId, body }) => ({ url: `${att(schoolId)}/leave-preview`, method: 'POST', body }),
    }),
    recordLeave: build.mutation<RecordLeaveResultDto, { schoolId: string; body: RecordLeaveInput }>({
      query: ({ schoolId, body }) => ({ url: `${att(schoolId)}/leaves`, method: 'POST', body }),
      invalidatesTags: ['Attendance', 'Approvals', 'Students'],
    }),
    searchLeaveStudents: build.query<{ items: LeaveStudentDto[] }, { schoolId: string; q: string }>({
      query: ({ schoolId, q }) => ({ url: `${att(schoolId)}/leave-students`, params: { q } }),
    }),

    /* ---------- follow-ups ---------- */
    getFollowups: build.query<FollowupsDto, { schoolId: string; status?: FollowupStatus; divisionId?: string }>({
      query: ({ schoolId, status, divisionId }) => ({ url: `${att(schoolId)}/followups`, params: { ...(status ? { status } : {}), ...(divisionId ? { divisionId } : {}) } }),
      providesTags: ['Attendance'],
    }),
    logFollowupCall: build.mutation<FollowupDto, { schoolId: string; followupId: string; body: LogCallInput }>({
      query: ({ schoolId, followupId, body }) => ({ url: `${att(schoolId)}/followups/${followupId}/notes`, method: 'POST', body }),
      invalidatesTags: ['Attendance'],
    }),
    closeFollowup: build.mutation<FollowupDto, { schoolId: string; followupId: string; body: CloseFollowupInput }>({
      query: ({ schoolId, followupId, body }) => ({ url: `${att(schoolId)}/followups/${followupId}/close`, method: 'POST', body }),
      invalidatesTags: ['Attendance'],
    }),

    /* ---------- absent alerts ---------- */
    getAbsentAlerts: build.query<AlertsDto, { schoolId: string; date?: string }>({
      query: ({ schoolId, date }) => ({ url: `${att(schoolId)}/alerts`, params: date ? { date } : {} }),
      providesTags: ['Attendance'],
    }),
    sendAlertsNow: build.mutation<SendNowResultDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${att(schoolId)}/alerts/send-now`, method: 'POST' }),
      invalidatesTags: ['Attendance'],
    }),

    /* ---------- low attendance ---------- */
    getLowAttendance: build.query<LowDto, { schoolId: string; classId?: string; divisionId?: string }>({
      query: ({ schoolId, classId, divisionId }) => ({ url: `${att(schoolId)}/low`, params: { ...(classId ? { classId } : {}), ...(divisionId ? { divisionId } : {}) } }),
      providesTags: ['Attendance'],
    }),
    /** The rows of the current filter for a CSV file. */
    exportLowAttendance: build.mutation<LowExportDto, { schoolId: string; classId?: string; divisionId?: string }>({
      query: ({ schoolId, classId, divisionId }) => ({ url: `${att(schoolId)}/low/export`, method: 'POST', body: { ...(classId ? { classId } : {}), ...(divisionId ? { divisionId } : {}) } }),
    }),

    /* ---------- the parent ---------- */
    getParentAttendance: build.query<ParentAttendanceDto, void>({
      query: () => ({ url: '/parent/attendance' }),
      providesTags: ['Attendance'],
    }),
    getParentCalendar: build.query<ParentCalendarDto, { studentId: string; month?: string }>({
      query: ({ studentId, month }) => ({ url: '/parent/attendance/calendar', params: { studentId, ...(month ? { month } : {}) } }),
      providesTags: ['Attendance'],
    }),
    getParentLeaves: build.query<ParentLeavesDto, void>({
      query: () => ({ url: '/parent/leaves' }),
      providesTags: ['Attendance'],
    }),
    applyParentLeave: build.mutation<ParentLeaveResultDto, ParentLeaveInput>({
      query: (body) => ({ url: '/parent/leaves', method: 'POST', body }),
      invalidatesTags: ['Attendance'],
    }),
    cancelParentLeave: build.mutation<ParentLeaveResultDto, { leaveId: string }>({
      query: ({ leaveId }) => ({ url: `/parent/leaves/${leaveId}/cancel`, method: 'POST' }),
      invalidatesTags: ['Attendance'],
    }),
  }),
});

export const {
  useGetLeaveRequestsQuery,
  useGetLeaveQuery,
  useGetLeavePreviewQuery,
  useDecideLeaveMutation,
  useMarkLeaveDocumentMutation,
  useCancelLeaveStaffMutation,
  usePreviewNewLeaveMutation,
  useRecordLeaveMutation,
  useSearchLeaveStudentsQuery,
  useGetFollowupsQuery,
  useLogFollowupCallMutation,
  useCloseFollowupMutation,
  useGetAbsentAlertsQuery,
  useSendAlertsNowMutation,
  useGetLowAttendanceQuery,
  useExportLowAttendanceMutation,
  useGetParentAttendanceQuery,
  useGetParentCalendarQuery,
  useGetParentLeavesQuery,
  useApplyParentLeaveMutation,
  useCancelParentLeaveMutation,
} = attendanceLeaveApi;
