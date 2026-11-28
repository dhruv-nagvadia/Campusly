import { baseApi } from '@/redux/api/baseApi';
import type { SchoolEvent } from '@/redux/api/calendar/types';

export const calendarApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getEvents: build.query<SchoolEvent[], void>({
      query: () => ({ url: '/calendar' }),
      providesTags: ['Calendar'],
    }),
  }),
});

export const { useGetEventsQuery } = calendarApi;
