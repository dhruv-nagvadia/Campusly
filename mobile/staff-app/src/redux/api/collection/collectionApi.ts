import { baseApi } from '@/redux/api/baseApi';
import type {
  CollectionSummary,
  CollectPaymentBody,
  CollectPaymentResponse,
  CollectStudent,
  PaymentMode,
  ReceiptDetail,
  ReceiptSummary,
  StudentDues,
} from '@/redux/api/collection/types';

export const collectionApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    searchStudents: build.query<CollectStudent[], string>({
      query: (q) => ({ url: '/collect/students', params: { q } }),
    }),
    getStudentDues: build.query<StudentDues, string>({
      query: (studentId) => ({ url: '/collect/dues', params: { studentId } }),
      providesTags: ['Collection'],
    }),
    collectPayment: build.mutation<CollectPaymentResponse, CollectPaymentBody>({
      query: (body) => ({ url: '/collect/pay', method: 'POST', body }),
      invalidatesTags: ['Collection', 'Receipts', 'Home'],
    }),
    getCollectionSummary: build.query<CollectionSummary, void>({
      query: () => ({ url: '/collection/summary' }),
      providesTags: ['Collection'],
    }),
    handOverCash: build.mutation<{ ok: boolean }, void>({
      query: () => ({ url: '/collection/hand-over', method: 'POST' }),
      invalidatesTags: ['Collection', 'Home'],
    }),
    getReceipts: build.query<ReceiptSummary[], { q: string; mode: PaymentMode | 'all' }>({
      query: ({ q, mode }) => ({ url: '/receipts', params: { q, mode } }),
      providesTags: ['Receipts'],
    }),
    getReceipt: build.query<ReceiptDetail, string>({
      query: (id) => ({ url: '/receipts/detail', params: { id } }),
      providesTags: ['Receipts'],
    }),
  }),
});

export const {
  useSearchStudentsQuery,
  useGetStudentDuesQuery,
  useCollectPaymentMutation,
  useGetCollectionSummaryQuery,
  useHandOverCashMutation,
  useGetReceiptsQuery,
  useGetReceiptQuery,
} = collectionApi;
