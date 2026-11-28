import { baseApi } from '@/redux/api/baseApi';
import type { ChatThread, ChatThreadDetail, SendMessageBody } from '@/redux/api/chat/types';

export const chatApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getChatThreads: build.query<ChatThread[], void>({
      query: () => ({ url: '/chat/threads' }),
      providesTags: ['Chat'],
    }),
    getChatThread: build.query<ChatThreadDetail, string>({
      query: (id) => ({ url: '/chat/thread', params: { id } }),
      providesTags: ['Chat'],
    }),
    sendChatMessage: build.mutation<{ ok: boolean }, SendMessageBody>({
      query: (body) => ({ url: '/chat/send', method: 'POST', body }),
      invalidatesTags: ['Chat'],
    }),
    markChatRead: build.mutation<{ ok: boolean }, { threadId: string }>({
      query: (body) => ({ url: '/chat/read', method: 'POST', body }),
      invalidatesTags: ['Chat', 'Badges', 'Home'],
    }),
  }),
});

export const { useGetChatThreadsQuery, useGetChatThreadQuery, useSendChatMessageMutation, useMarkChatReadMutation } =
  chatApi;
