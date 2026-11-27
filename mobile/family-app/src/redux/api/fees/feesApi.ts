import { baseApi } from '@/redux/api/baseApi';
import type { FeesSummary } from '@/redux/api/fees/types';

export const feesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getFees: build.query<FeesSummary, void>({
      query: () => ({ url: '/fees' }),
      providesTags: ['Fees'],
    }),
  }),
});

export const { useGetFeesQuery } = feesApi;
