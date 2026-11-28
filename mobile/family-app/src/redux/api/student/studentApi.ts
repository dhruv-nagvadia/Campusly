import { baseApi } from '@/redux/api/baseApi';
import type { StudentHome } from '@/redux/api/student/types';

export const studentApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getStudentHome: build.query<StudentHome, void>({
      query: () => ({ url: '/student/home' }),
      providesTags: ['Student'],
    }),
  }),
});

export const { useGetStudentHomeQuery } = studentApi;
