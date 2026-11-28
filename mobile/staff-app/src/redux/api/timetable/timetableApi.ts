import { baseApi } from '@/redux/api/baseApi';
import type { WeekTimetable } from '@/redux/api/timetable/types';

export const timetableApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getWeekTimetable: build.query<WeekTimetable, void>({
      query: () => ({ url: '/timetable/week' }),
      providesTags: ['Timetable'],
    }),
  }),
});

export const { useGetWeekTimetableQuery } = timetableApi;
