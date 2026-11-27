import { baseApi } from '@/redux/api/baseApi';
import type {
  CollectPaymentBody,
  CollectPaymentResponse,
  CollectStudent,
  StudentDues,
} from '@/redux/api/collection/types';

export const collectionApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    searchStudents: build.query<CollectStudent[], string>({
      query: (q) => ({ url: '/collect/students', params: { q } }),
    }),
    getStudentDues: build.query<StudentDues, string>({
      query: (studentId) => ({ url: '/collect/dues', params: { studentId } }),
      providesTags: ['Collection'],
    }),
    collectPayment: build.mutation<CollectPaymentResponse, CollectPaymentBody>({
      query: (body) => ({ url: '/collect/pay', method: 'POST', body }),
      invalidatesTags: ['Collection', 'Home'],
    }),
  }),
});

export const { useSearchStudentsQuery, useGetStudentDuesQuery, useCollectPaymentMutation } = collectionApi;
