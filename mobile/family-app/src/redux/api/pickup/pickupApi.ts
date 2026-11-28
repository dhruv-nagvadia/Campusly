import { baseApi } from '@/redux/api/baseApi';
import type { DecidePickupBody, PickupRequest } from '@/redux/api/pickup/types';

export const pickupApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getPickup: build.query<PickupRequest, string>({
      query: (id) => ({ url: '/pickup', params: { id } }),
      providesTags: ['Pickup'],
    }),
    decidePickup: build.mutation<PickupRequest, DecidePickupBody>({
      query: (body) => ({ url: '/pickup/decide', method: 'POST', body }),
      invalidatesTags: ['Pickup', 'Home', 'Notifications'],
    }),
  }),
});

export const { useGetPickupQuery, useDecidePickupMutation } = pickupApi;
