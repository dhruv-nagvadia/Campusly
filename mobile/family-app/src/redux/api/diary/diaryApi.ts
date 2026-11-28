import { baseApi } from '@/redux/api/baseApi';
import type { DiaryFeed, HomeworkEntry, MarkHomeworkBody, ReplyNoteBody } from '@/redux/api/diary/types';

export const diaryApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getDiary: build.query<DiaryFeed, void>({
      query: () => ({ url: '/diary' }),
      providesTags: ['Diary'],
    }),
    getHomework: build.query<HomeworkEntry, string>({
      query: (id) => ({ url: '/diary/homework', params: { id } }),
      providesTags: ['Diary'],
    }),
    markHomework: build.mutation<{ ok: boolean }, MarkHomeworkBody>({
      query: (body) => ({ url: '/diary/homework/done', method: 'POST', body }),
      invalidatesTags: ['Diary', 'Home', 'Student'],
    }),
    markNotesRead: build.mutation<{ ok: boolean }, void>({
      query: () => ({ url: '/diary/notes/read', method: 'POST' }),
      invalidatesTags: ['Diary', 'Home'],
    }),
    replyToNote: build.mutation<{ ok: boolean }, ReplyNoteBody>({
      query: (body) => ({ url: '/diary/notes/reply', method: 'POST', body }),
      invalidatesTags: ['Chat', 'Messages'],
    }),
  }),
});

export const {
  useGetDiaryQuery,
  useGetHomeworkQuery,
  useMarkHomeworkMutation,
  useMarkNotesReadMutation,
  useReplyToNoteMutation,
} = diaryApi;
