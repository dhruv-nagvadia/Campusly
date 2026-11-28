import { baseApi } from '@/redux/api/baseApi';
import type { ApplyLeaveBody, LeaveOverview, MyAttendance, PunchResponse } from '@/redux/api/me/types';

export const meApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getMyAttendance: build.query<MyAttendance, void>({
      query: () => ({ url: '/me/attendance' }),
      providesTags: ['MyAttendance'],
    }),
    punch: build.mutation<PunchResponse, void>({
      query: () => ({ url: '/me/attendance/punch', method: 'POST' }),
      invalidatesTags: ['MyAttendance', 'Home'],
    }),
    getLeaves: build.query<LeaveOverview, void>({
      query: () => ({ url: '/me/leaves' }),
      providesTags: ['Leaves'],
    }),
    applyLeave: build.mutation<{ id: string }, ApplyLeaveBody>({
      query: (body) => ({ url: '/me/leaves', method: 'POST', body }),
      invalidatesTags: ['Leaves', 'MyAttendance', 'Approvals', 'Badges'],
    }),
    cancelLeave: build.mutation<{ ok: boolean }, { id: string }>({
      query: (body) => ({ url: '/me/leaves/cancel', method: 'POST', body }),
      invalidatesTags: ['Leaves'],
    }),
  }),
});

export const { useGetMyAttendanceQuery, usePunchMutation, useGetLeavesQuery, useApplyLeaveMutation, useCancelLeaveMutation } =
  meApi;
