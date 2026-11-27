import { baseApi } from '@/redux/api/baseApi';
import type { HomeSummary } from '@/redux/api/home/types';

export const homeApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getHome: build.query<HomeSummary, void>({
      query: () => ({ url: '/home' }),
      providesTags: ['Home'],
    }),
  }),
});

export const { useGetHomeQuery } = homeApi;
