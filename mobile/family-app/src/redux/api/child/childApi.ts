import { baseApi } from '@/redux/api/baseApi';
import type { ChildProfile } from '@/redux/api/child/types';

export const childApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getChildProfile: build.query<ChildProfile, void>({
      query: () => ({ url: '/child' }),
      providesTags: ['Child'],
    }),
  }),
});

export const { useGetChildProfileQuery } = childApi;
