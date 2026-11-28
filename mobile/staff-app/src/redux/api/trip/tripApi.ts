import { baseApi } from '@/redux/api/baseApi';
import type { MarkRiderBody, Trip } from '@/redux/api/trip/types';

export const tripApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getTrip: build.query<Trip, void>({
      query: () => ({ url: '/trip' }),
      providesTags: ['Trip'],
    }),
    markRider: build.mutation<{ ok: boolean }, MarkRiderBody>({
      query: (body) => ({ url: '/trip/student', method: 'POST', body }),
      invalidatesTags: ['Trip', 'Home'],
    }),
    reachNextStop: build.mutation<{ finished: boolean }, void>({
      query: () => ({ url: '/trip/next', method: 'POST' }),
      invalidatesTags: ['Trip', 'Home'],
    }),
    sendSos: build.mutation<{ at: string }, void>({
      query: () => ({ url: '/trip/sos', method: 'POST' }),
      invalidatesTags: ['Trip', 'Notifications'],
    }),
  }),
});

export const { useGetTripQuery, useMarkRiderMutation, useReachNextStopMutation, useSendSosMutation } = tripApi;
