import { baseApi } from '@/redux/api/baseApi';
import type {
  CheckHomeworkBody,
  GiveHomeworkBody,
  HomeworkClassOption,
  HomeworkDetail,
  HomeworkItem,
} from '@/redux/api/homework/types';

export const homeworkApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getHomework: build.query<HomeworkItem[], void>({
      query: () => ({ url: '/homework' }),
      providesTags: ['Homework'],
    }),
    getHomeworkDetail: build.query<HomeworkDetail, string>({
      query: (id) => ({ url: '/homework/detail', params: { id } }),
      providesTags: ['Homework'],
    }),
    getHomeworkOptions: build.query<HomeworkClassOption[], void>({
      query: () => ({ url: '/homework/options' }),
    }),
    giveHomework: build.mutation<{ id: string }, GiveHomeworkBody>({
      query: (body) => ({ url: '/homework', method: 'POST', body }),
      invalidatesTags: ['Homework', 'Home'],
    }),
    checkHomework: build.mutation<{ ok: boolean }, CheckHomeworkBody>({
      query: (body) => ({ url: '/homework/check', method: 'POST', body }),
      invalidatesTags: ['Homework', 'Home'],
    }),
  }),
});

export const {
  useGetHomeworkQuery,
  useGetHomeworkDetailQuery,
  useGetHomeworkOptionsQuery,
  useGiveHomeworkMutation,
  useCheckHomeworkMutation,
} = homeworkApi;
