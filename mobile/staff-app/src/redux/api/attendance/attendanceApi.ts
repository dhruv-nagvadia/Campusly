import { baseApi } from '@/redux/api/baseApi';
import type { ClassAttendance, SubmitAttendanceBody } from '@/redux/api/attendance/types';

export const attendanceApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getClassAttendance: build.query<ClassAttendance, void>({
      query: () => ({ url: '/attendance/class' }),
      providesTags: ['Attendance'],
    }),
    submitClassAttendance: build.mutation<ClassAttendance, SubmitAttendanceBody>({
      query: (body) => ({ url: '/attendance/class/submit', method: 'POST', body }),
      invalidatesTags: ['Attendance', 'Home'],
    }),
  }),
});

export const { useGetClassAttendanceQuery, useSubmitClassAttendanceMutation } = attendanceApi;
