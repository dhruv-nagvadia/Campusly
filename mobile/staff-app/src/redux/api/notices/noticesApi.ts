import { baseApi } from '@/redux/api/baseApi';
import type { Notice } from '@/redux/api/notices/types';

export const noticesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getNotices: build.query<Notice[], void>({
      query: () => ({ url: '/notices' }),
      providesTags: ['Notices'],
    }),
    markNoticeRead: build.mutation<{ ok: boolean }, { id: string }>({
      query: (body) => ({ url: '/notices/read', method: 'POST', body }),
      invalidatesTags: ['Notices', 'Badges'],
    }),
  }),
});

export const { useGetNoticesQuery, useMarkNoticeReadMutation } = noticesApi;
