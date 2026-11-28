import { baseApi } from '@/redux/api/baseApi';
import type { FeeReceipt, FeesSummary, PayFeesBody, PayFeesResponse } from '@/redux/api/fees/types';

export const feesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getFees: build.query<FeesSummary, void>({
      query: () => ({ url: '/fees' }),
      providesTags: ['Fees'],
    }),
    getReceipt: build.query<FeeReceipt, string>({
      query: (id) => ({ url: '/fees/receipt', params: { id } }),
      providesTags: ['Fees'],
    }),
    payFees: build.mutation<PayFeesResponse, PayFeesBody>({
      query: (body) => ({ url: '/fees/pay', method: 'POST', body }),
      invalidatesTags: ['Fees', 'Home', 'Notifications'],
    }),
  }),
});

export const { useGetFeesQuery, useGetReceiptQuery, usePayFeesMutation } = feesApi;
