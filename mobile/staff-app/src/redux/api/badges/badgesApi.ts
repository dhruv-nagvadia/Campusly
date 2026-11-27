import { baseApi } from '@/redux/api/baseApi';
import type { TabBadges } from '@/redux/api/badges/types';

export const badgesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getBadges: build.query<TabBadges, void>({
      query: () => ({ url: '/badges' }),
      providesTags: ['Badges'],
    }),
  }),
});

export const { useGetBadgesQuery } = badgesApi;
