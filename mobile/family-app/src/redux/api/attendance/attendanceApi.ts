import { baseApi } from '@/redux/api/baseApi';
import type { AttendanceMonth } from '@/redux/api/attendance/types';

export const attendanceApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getAttendanceMonth: build.query<AttendanceMonth, string>({
      query: (month) => ({ url: '/attendance/month', params: { month } }),
      providesTags: ['Attendance'],
    }),
  }),
});

export const { useGetAttendanceMonthQuery } = attendanceApi;
