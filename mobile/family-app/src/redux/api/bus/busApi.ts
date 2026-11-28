import { baseApi } from '@/redux/api/baseApi';
import type { BusLive } from '@/redux/api/bus/types';

export const busApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getBusLive: build.query<BusLive, void>({
      query: () => ({ url: '/bus/live' }),
      providesTags: ['Bus'],
    }),
  }),
});

export const { useGetBusLiveQuery } = busApi;
