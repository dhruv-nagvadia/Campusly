import { baseApi } from '@/redux/api/baseApi';
import type { ChatThread, SendMessageBody } from '@/redux/api/chat/types';

export const chatApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getThread: build.query<ChatThread, string>({
      query: (id) => ({ url: '/chat/thread', params: { id } }),
      providesTags: ['Chat'],
    }),
    sendMessage: build.mutation<{ ok: boolean }, SendMessageBody>({
      query: (body) => ({ url: '/chat/send', method: 'POST', body }),
      invalidatesTags: ['Chat', 'Messages'],
    }),
  }),
});

export const { useGetThreadQuery, useSendMessageMutation } = chatApi;
