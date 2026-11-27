import { baseApi } from '../baseApi';
import type {
  CancelReceiptInput,
  ChargeInput,
  ChargeOptionsDto,
  ChequeBounceInput,
  ChequeBulkInput,
  ChequeStepInput,
  ChequesDto,
  CloseDayInput,
  CollectHitDto,
  CollectionDashboardDto,
  CollectStudentDto,
  DayCloseDto,
  LedgerDto,
  PayInput,
  PayLineDto,
  PayPreviewDto,
  PayResultDto,
  PublicReceiptCheckDto,
  ReceiptDto,
  ReceiptsDto,
  RefundDto,
  RefundInput,
  RefundOptionsDto,
  RefundPayInput,
  ReopenDayInput,
  RequestSentDto,
} from '../dto/collection';

/**
 * Flow 12a (fee collection): dashboard, counter, receipts, cheques, day close, cancel, refund, ad-hoc charge, ledger.
 * Everything is tagged 'Fees': a payment changes the fee plan, the dashboard and the ledger together, and a decision in the
 * approvals inbox (cancel, refund, charge) changes them too, so the approvals endpoints invalidate 'Fees' as well.
 */

function cleanParams(params: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => [k, String(v)]),
  );
}

const fees = (schoolId: string) => `/schools/${schoolId}/fees`;
const student = (schoolId: string, studentId: string) => `/schools/${schoolId}/students/${studentId}`;
const CHANGED = ['Fees', 'Approvals'] as const;

export interface ReceiptFilters {
  from?: string;
  to?: string;
  series?: string;
  mode?: string;
  classId?: string;
  by?: string;
  status?: string;
  q?: string;
  whole?: boolean;
}

export const collectionApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getCollectionDashboard: build.query<CollectionDashboardDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${fees(schoolId)}/collection/dashboard` }),
      providesTags: ['Fees'],
    }),

    /* counter */
    findCollectStudents: build.query<CollectHitDto[], { schoolId: string; q: string }>({
      query: ({ schoolId, q }) => ({ url: `${fees(schoolId)}/collection/students`, params: cleanParams({ q }) }),
      providesTags: ['Fees'],
    }),
    getCollectStudent: build.query<CollectStudentDto, { schoolId: string; studentId: string }>({
      query: ({ schoolId, studentId }) => ({ url: `${fees(schoolId)}/collection/students/${studentId}` }),
      providesTags: ['Fees'],
    }),
    previewPayment: build.mutation<PayPreviewDto, { schoolId: string; lines: PayLineDto[]; useCredit: boolean }>({
      query: ({ schoolId, ...body }) => ({ url: `${fees(schoolId)}/collection/preview`, method: 'POST', body }),
    }),
    collectPayment: build.mutation<PayResultDto, { schoolId: string; body: PayInput }>({
      query: ({ schoolId, body }) => ({ url: `${fees(schoolId)}/collection/pay`, method: 'POST', body }),
      invalidatesTags: ['Fees'],
    }),

    /* receipts */
    getReceipts: build.query<ReceiptsDto, { schoolId: string; filters: ReceiptFilters }>({
      query: ({ schoolId, filters }) => ({ url: `${fees(schoolId)}/receipts`, params: cleanParams({ ...filters, whole: filters.whole ? '1' : undefined }) }),
      providesTags: ['Fees'],
    }),
    getReceipt: build.query<ReceiptDto, { schoolId: string; receiptId: string }>({
      query: ({ schoolId, receiptId }) => ({ url: `${fees(schoolId)}/receipts/${receiptId}` }),
      providesTags: ['Fees'],
    }),
    exportReceipts: build.mutation<{ count: number }, { schoolId: string; count: number; from: string; to: string }>({
      query: ({ schoolId, ...body }) => ({ url: `${fees(schoolId)}/receipts/export`, method: 'POST', body }),
    }),
    printReceipt: build.mutation<ReceiptDto, { schoolId: string; receiptId: string }>({
      query: ({ schoolId, receiptId }) => ({ url: `${fees(schoolId)}/receipts/${receiptId}/print`, method: 'POST' }),
      invalidatesTags: ['Fees'],
    }),
    sendReceipt: build.mutation<ReceiptDto, { schoolId: string; receiptId: string }>({
      query: ({ schoolId, receiptId }) => ({ url: `${fees(schoolId)}/receipts/${receiptId}/send`, method: 'POST' }),
      invalidatesTags: ['Fees'],
    }),
    cancelReceipt: build.mutation<RequestSentDto, { schoolId: string; receiptId: string; body: CancelReceiptInput }>({
      query: ({ schoolId, receiptId, body }) => ({ url: `${fees(schoolId)}/receipts/${receiptId}/cancel`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),

    /* cheques */
    getCheques: build.query<ChequesDto, { schoolId: string; filter?: string }>({
      query: ({ schoolId, filter }) => ({ url: `${fees(schoolId)}/cheques`, params: cleanParams({ filter }) }),
      providesTags: ['Fees'],
    }),
    depositCheque: build.mutation<void, { schoolId: string; id: string; body: ChequeStepInput }>({
      query: ({ schoolId, id, body }) => ({ url: `${fees(schoolId)}/cheques/${id}/deposit`, method: 'PUT', body }),
      invalidatesTags: ['Fees'],
    }),
    clearCheque: build.mutation<void, { schoolId: string; id: string; body: ChequeStepInput }>({
      query: ({ schoolId, id, body }) => ({ url: `${fees(schoolId)}/cheques/${id}/clear`, method: 'PUT', body }),
      invalidatesTags: ['Fees'],
    }),
    bounceCheque: build.mutation<void, { schoolId: string; id: string; body: ChequeBounceInput }>({
      query: ({ schoolId, id, body }) => ({ url: `${fees(schoolId)}/cheques/${id}/bounce`, method: 'PUT', body }),
      invalidatesTags: ['Fees'],
    }),
    depositCheques: build.mutation<{ count: number }, { schoolId: string; body: ChequeBulkInput }>({
      query: ({ schoolId, body }) => ({ url: `${fees(schoolId)}/cheques/deposit`, method: 'POST', body }),
      invalidatesTags: ['Fees'],
    }),

    /* day close */
    getDayClose: build.query<DayCloseDto, { schoolId: string; date?: string }>({
      query: ({ schoolId, date }) => ({ url: `${fees(schoolId)}/day-close`, params: cleanParams({ date }) }),
      providesTags: ['Fees'],
    }),
    closeDay: build.mutation<DayCloseDto, { schoolId: string; body: CloseDayInput }>({
      query: ({ schoolId, body }) => ({ url: `${fees(schoolId)}/day-close`, method: 'POST', body }),
      invalidatesTags: ['Fees'],
    }),
    reopenDay: build.mutation<DayCloseDto, { schoolId: string; date: string; body: ReopenDayInput }>({
      query: ({ schoolId, date, body }) => ({ url: `${fees(schoolId)}/day-close/${date}/reopen`, method: 'POST', body }),
      invalidatesTags: ['Fees'],
    }),

    /* refund */
    getRefundOptions: build.query<RefundOptionsDto, { schoolId: string; studentId: string }>({
      query: ({ schoolId, studentId }) => ({ url: `${student(schoolId, studentId)}/refund-options` }),
      providesTags: ['Fees'],
    }),
    requestRefund: build.mutation<RefundDto, { schoolId: string; studentId: string; body: RefundInput }>({
      query: ({ schoolId, studentId, body }) => ({ url: `${student(schoolId, studentId)}/refunds`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    payRefund: build.mutation<RefundDto, { schoolId: string; id: string; body: RefundPayInput }>({
      query: ({ schoolId, id, body }) => ({ url: `${fees(schoolId)}/refunds/${id}/pay`, method: 'PUT', body }),
      invalidatesTags: [...CHANGED],
    }),

    /* ad-hoc charge */
    getChargeOptions: build.query<ChargeOptionsDto, { schoolId: string; studentId: string }>({
      query: ({ schoolId, studentId }) => ({ url: `${student(schoolId, studentId)}/charge-options` }),
      providesTags: ['Fees'],
    }),
    requestCharge: build.mutation<RequestSentDto, { schoolId: string; studentId: string; body: ChargeInput }>({
      query: ({ schoolId, studentId, body }) => ({ url: `${student(schoolId, studentId)}/charges`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),

    /* public check of a printed receipt (no sign in) */
    checkReceipt: build.query<PublicReceiptCheckDto, { no: string }>({
      query: ({ no }) => ({ url: '/public/receipts/check', params: cleanParams({ no }) }),
    }),

    /* ledger */
    getStudentLedger: build.query<LedgerDto, { schoolId: string; studentId: string; yearId?: string }>({
      query: ({ schoolId, studentId, yearId }) => ({ url: `${student(schoolId, studentId)}/ledger`, params: cleanParams({ yearId }) }),
      providesTags: ['Fees'],
    }),
  }),
});

export const {
  useGetCollectionDashboardQuery,
  useFindCollectStudentsQuery,
  useGetCollectStudentQuery,
  usePreviewPaymentMutation,
  useCollectPaymentMutation,
  useGetReceiptsQuery,
  useGetReceiptQuery,
  usePrintReceiptMutation,
  useSendReceiptMutation,
  useCancelReceiptMutation,
  useGetChequesQuery,
  useDepositChequeMutation,
  useClearChequeMutation,
  useBounceChequeMutation,
  useDepositChequesMutation,
  useGetDayCloseQuery,
  useCloseDayMutation,
  useReopenDayMutation,
  useGetRefundOptionsQuery,
  useRequestRefundMutation,
  usePayRefundMutation,
  useGetChargeOptionsQuery,
  useRequestChargeMutation,
  useGetStudentLedgerQuery,
  useCheckReceiptQuery,
  useExportReceiptsMutation,
} = collectionApi;
