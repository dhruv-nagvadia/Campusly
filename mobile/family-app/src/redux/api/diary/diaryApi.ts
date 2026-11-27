import { baseApi } from '@/redux/api/baseApi';
import type { DiaryFeed, MarkHomeworkBody } from '@/redux/api/diary/types';

export const diaryApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getDiary: build.query<DiaryFeed, void>({
      query: () => ({ url: '/diary' }),
      providesTags: ['Diary'],
    }),
    markHomework: build.mutation<{ ok: boolean }, MarkHomeworkBody>({
      query: (body) => ({ url: '/diary/homework/done', method: 'POST', body }),
      invalidatesTags: ['Diary', 'Home'],
    }),
    markNotesRead: build.mutation<{ ok: boolean }, void>({
      query: () => ({ url: '/diary/notes/read', method: 'POST' }),
      invalidatesTags: ['Diary', 'Home'],
    }),
  }),
});

export const { useGetDiaryQuery, useMarkHomeworkMutation, useMarkNotesReadMutation } = diaryApi;
