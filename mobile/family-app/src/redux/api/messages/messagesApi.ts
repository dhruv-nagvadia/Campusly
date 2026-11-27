import { baseApi } from '@/redux/api/baseApi';
import type { MarkCircularReadBody, MessagesSummary } from '@/redux/api/messages/types';

export const messagesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getMessages: build.query<MessagesSummary, void>({
      query: () => ({ url: '/messages' }),
      providesTags: ['Messages'],
    }),
    markCircularRead: build.mutation<{ ok: boolean }, MarkCircularReadBody>({
      query: (body) => ({ url: '/circulars/read', method: 'POST', body }),
      invalidatesTags: ['Messages', 'Home'],
    }),
  }),
});

export const { useGetMessagesQuery, useMarkCircularReadMutation } = messagesApi;
