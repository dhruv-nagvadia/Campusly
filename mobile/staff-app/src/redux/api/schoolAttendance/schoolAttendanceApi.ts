import { baseApi } from '@/redux/api/baseApi';
import type { SchoolAttendance } from '@/redux/api/schoolAttendance/types';

export const schoolAttendanceApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getSchoolAttendance: build.query<SchoolAttendance, void>({
      query: () => ({ url: '/attendance/school' }),
      providesTags: ['SchoolAttendance'],
    }),
  }),
});

export const { useGetSchoolAttendanceQuery } = schoolAttendanceApi;
