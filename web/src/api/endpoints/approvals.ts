import { baseApi } from '../baseApi';
import type { OtpChallengeDto } from '../dto/auth';
import type {
  ApprovalsDto,
  ApprovalSummaryDto,
  DecideBody,
  DelegationDto,
  DelegationInput,
  MatrixDto,
  MatrixInput,
  MyRequestsDto,
  RequestActionKind,
  RequestDetailDto,
  RequestTab,
  RequestTypeFilter,
} from '../dto/approvals';

/**
 * Flow 11a (approvals): the inbox, request detail, decisions with a code, my requests, approval rules and delegation.
 * REST contract: docs/flows/11-fee-structure-concessions-approvals/0-requirements.md section 14.
 * A decision applies the change (a structure, a concession, a rule) so it refreshes 'Fees', 'Students' and 'Approvals'.
 */

function cleanParams(params: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all')
      .map(([k, v]) => [k, String(v)]),
  );
}

export const approvalsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getApprovals: build.query<ApprovalsDto, { tab: Extract<RequestTab, 'for-you' | 'others'>; type?: RequestTypeFilter; schoolId?: string }>({
      query: (params) => ({ url: '/approvals', params: cleanParams(params) }),
      providesTags: ['Approvals'],
    }),
    getApprovalSummary: build.query<ApprovalSummaryDto, void>({
      query: () => ({ url: '/approvals/summary' }),
      providesTags: ['Approvals'],
    }),
    getMyRequests: build.query<MyRequestsDto, { filter: 'open' | 'mine' | 'all' }>({
      query: (params) => ({ url: '/approvals/mine', params }),
      providesTags: ['Approvals'],
    }),
    getRequest: build.query<RequestDetailDto, string>({
      query: (id) => ({ url: `/approvals/${id}` }),
      providesTags: ['Approvals'],
    }),
    actOnRequest: build.mutation<RequestDetailDto, { id: string; kind: RequestActionKind; body?: DecideBody }>({
      query: ({ id, kind, body }) => ({ url: `/approvals/${id}/${kind}`, method: 'POST', body: body ?? {} }),
      invalidatesTags: ['Approvals', 'Fees', 'Students', 'Schools', 'Applications', 'Admissions', 'Leave', 'Attendance', 'StaffAttendance', 'Substitutions', 'Notes', 'Diary', 'MarksSheets', 'MarksProgress', 'MarksModeration', 'Results', 'ResultsParent', 'Exams', 'ExamSchedule'],
    }),
    sendApprovalOtp: build.mutation<OtpChallengeDto, string>({
      query: (id) => ({ url: `/approvals/${id}/otp`, method: 'POST' }),
    }),
    getApprovalRules: build.query<MatrixDto, void>({
      query: () => ({ url: '/approvals/matrix' }),
      providesTags: ['Approvals'],
    }),
    saveApprovalRules: build.mutation<MatrixDto, MatrixInput>({
      query: (body) => ({ url: '/approvals/matrix', method: 'PUT', body }),
      invalidatesTags: ['Approvals'],
    }),
    getDelegation: build.query<DelegationDto, 'trustee' | 'principal'>({
      query: (scope) => ({ url: '/approvals/delegation', params: { scope } }),
      providesTags: ['Approvals'],
    }),
    saveDelegation: build.mutation<DelegationDto, DelegationInput>({
      query: (body) => ({ url: '/approvals/delegation', method: 'PUT', body }),
      invalidatesTags: ['Approvals'],
    }),
  }),
});

export const {
  useGetApprovalsQuery,
  useGetApprovalSummaryQuery,
  useGetMyRequestsQuery,
  useGetRequestQuery,
  useActOnRequestMutation,
  useSendApprovalOtpMutation,
  useGetApprovalRulesQuery,
  useSaveApprovalRulesMutation,
  useGetDelegationQuery,
  useSaveDelegationMutation,
} = approvalsApi;
