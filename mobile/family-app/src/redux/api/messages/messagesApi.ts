import { baseApi } from '@/redux/api/baseApi';
import type { AnswerCircularBody, Circular, MarkCircularReadBody, MessagesSummary } from '@/redux/api/messages/types';

export const messagesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getMessages: build.query<MessagesSummary, void>({
      query: () => ({ url: '/messages' }),
      providesTags: ['Messages'],
    }),
    getCircular: build.query<Circular, string>({
      query: (id) => ({ url: '/circulars/detail', params: { id } }),
      providesTags: ['Messages'],
    }),
    markCircularRead: build.mutation<{ ok: boolean }, MarkCircularReadBody>({
      query: (body) => ({ url: '/circulars/read', method: 'POST', body }),
      invalidatesTags: ['Messages', 'Home', 'Student'],
    }),
    answerCircular: build.mutation<{ ok: boolean }, AnswerCircularBody>({
      query: (body) => ({ url: '/circulars/answer', method: 'POST', body }),
      invalidatesTags: ['Messages', 'Home', 'Notifications'],
    }),
  }),
});

export const { useGetMessagesQuery, useGetCircularQuery, useMarkCircularReadMutation, useAnswerCircularMutation } =
  messagesApi;
