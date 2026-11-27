import { baseApi } from '@/redux/api/baseApi';
import type { ApprovalsList, DecideApprovalBody } from '@/redux/api/approvals/types';

export const approvalsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getApprovals: build.query<ApprovalsList, void>({
      query: () => ({ url: '/approvals' }),
      providesTags: ['Approvals'],
    }),
    decideApproval: build.mutation<{ ok: boolean }, DecideApprovalBody>({
      query: (body) => ({ url: '/approvals/decide', method: 'POST', body }),
      invalidatesTags: ['Approvals', 'Badges', 'Home'],
    }),
  }),
});

export const { useGetApprovalsQuery, useDecideApprovalMutation } = approvalsApi;
