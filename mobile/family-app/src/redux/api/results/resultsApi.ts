import { baseApi } from '@/redux/api/baseApi';
import type { ExamResult, RecheckBody, ResultSummary } from '@/redux/api/results/types';

export const resultsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getResults: build.query<ResultSummary[], void>({
      query: () => ({ url: '/results' }),
      providesTags: ['Results'],
    }),
    getResult: build.query<ExamResult, string>({
      query: (id) => ({ url: '/results/detail', params: { id } }),
      providesTags: ['Results'],
    }),
    acknowledgeResult: build.mutation<{ ok: boolean }, string>({
      query: (id) => ({ url: '/results/acknowledge', method: 'POST', body: { id } }),
      invalidatesTags: ['Results', 'Home', 'Notifications'],
    }),
    requestRecheck: build.mutation<{ ok: boolean }, RecheckBody>({
      query: (body) => ({ url: '/results/recheck', method: 'POST', body }),
      invalidatesTags: ['Results'],
    }),
  }),
});

export const { useGetResultsQuery, useGetResultQuery, useAcknowledgeResultMutation, useRequestRecheckMutation } = resultsApi;
