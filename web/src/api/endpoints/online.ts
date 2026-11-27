import { baseApi } from '../baseApi';
import type {
  GatewayOrderDto,
  GatewayOutcomeInput,
  OnlineOrderDetailDto,
  OnlineOrdersDto,
  OnlineOrdersFilters,
  OnlineSettingsDto,
  OnlineSettingsInput,
  OrderDto,
  OrderInput,
  ParentFeesDto,
  ParentReceiptFilters,
  ParentReceiptsDto,
  ResolveInput,
  SettlementsDto,
  StartOrderResultDto,
  WebhookFilters,
  WebhookRowDto,
  WebhooksDto,
} from '../dto/online';
import type { ReceiptDto } from '../dto/collection';
import type { PayMethod } from '@/domain/onlinePay';

/**
 * Flow 12c (online payment): the parent's Fees, order and receipts, the test gateway page, and the staff Online payments page.
 * Everything is tagged 'Fees': an order changes what is due and what has been received, and a counter payment changes what a
 * parent can pay.
 */

function cleanParams(params: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'All')
      .map(([k, v]) => [k, String(v)]),
  );
}

const online = (schoolId: string) => `/schools/${schoolId}/fees/online`;

export const onlineApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /* ---------- parent ---------- */
    getParentFees: build.query<ParentFeesDto, void>({
      query: () => ({ url: '/parent/fees' }),
      providesTags: ['Fees'],
    }),
    createOrder: build.mutation<OrderDto, OrderInput>({
      query: (body) => ({ url: '/parent/orders', method: 'POST', body }),
      invalidatesTags: ['Fees'],
    }),
    getOrder: build.query<OrderDto, string>({
      query: (id) => ({ url: `/parent/orders/${id}` }),
      providesTags: ['Fees'],
    }),
    startOrder: build.mutation<StartOrderResultDto, { id: string; method: PayMethod }>({
      query: ({ id, method }) => ({ url: `/parent/orders/${id}/start`, method: 'POST', body: { method } }),
      invalidatesTags: ['Fees'],
    }),
    checkOrder: build.mutation<OrderDto, string>({
      query: (id) => ({ url: `/parent/orders/${id}/check`, method: 'POST' }),
      invalidatesTags: ['Fees'],
    }),
    cancelOrder: build.mutation<OrderDto, string>({
      query: (id) => ({ url: `/parent/orders/${id}/cancel`, method: 'POST' }),
      invalidatesTags: ['Fees'],
    }),
    getParentReceipts: build.query<ParentReceiptsDto, ParentReceiptFilters>({
      query: (filters) => ({ url: '/parent/receipts', params: cleanParams({ ...filters }) }),
      providesTags: ['Fees'],
    }),
    getParentReceipt: build.query<ReceiptDto, string>({
      query: (id) => ({ url: `/parent/receipts/${id}` }),
      providesTags: ['Fees'],
    }),

    /* ---------- the test gateway page (no sign-in) ---------- */
    getGatewayOrder: build.query<GatewayOrderDto, string>({
      query: (token) => ({ url: `/gateway/orders/${token}` }),
    }),
    gatewayOutcome: build.mutation<{ returnPath: string }, { token: string; body: GatewayOutcomeInput }>({
      query: ({ token, body }) => ({ url: `/gateway/orders/${token}/outcome`, method: 'POST', body }),
      invalidatesTags: ['Fees'],
    }),

    /* ---------- staff ---------- */
    getOnlineOrders: build.query<OnlineOrdersDto, { schoolId: string; filters: OnlineOrdersFilters }>({
      query: ({ schoolId, filters }) => ({ url: `${online(schoolId)}/orders`, params: cleanParams({ ...filters }) }),
      providesTags: ['Fees'],
    }),
    getOnlineOrder: build.query<OnlineOrderDetailDto, { schoolId: string; orderId: string }>({
      query: ({ schoolId, orderId }) => ({ url: `${online(schoolId)}/orders/${orderId}` }),
      providesTags: ['Fees'],
    }),
    getSettlements: build.query<SettlementsDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${online(schoolId)}/settlements` }),
      providesTags: ['Fees'],
    }),
    getWebhooks: build.query<WebhooksDto, { schoolId: string; filters: WebhookFilters }>({
      query: ({ schoolId, filters }) => ({ url: `${online(schoolId)}/webhooks`, params: cleanParams({ ...filters }) }),
      providesTags: ['Fees'],
    }),
    applyWebhook: build.mutation<WebhookRowDto, { schoolId: string; id: string }>({
      query: ({ schoolId, id }) => ({ url: `${online(schoolId)}/webhooks/${id}/apply`, method: 'POST' }),
      invalidatesTags: ['Fees'],
    }),
    resolveWebhook: build.mutation<WebhookRowDto, { schoolId: string; id: string; body: ResolveInput }>({
      query: ({ schoolId, id, body }) => ({ url: `${online(schoolId)}/webhooks/${id}/resolve`, method: 'POST', body }),
      invalidatesTags: ['Fees'],
    }),
    getOnlineSettings: build.query<OnlineSettingsDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${online(schoolId)}/settings` }),
      providesTags: ['Fees'],
    }),
    saveOnlineSettings: build.mutation<OnlineSettingsDto, { schoolId: string; body: OnlineSettingsInput }>({
      query: ({ schoolId, body }) => ({ url: `${online(schoolId)}/settings`, method: 'PUT', body }),
      invalidatesTags: ['Fees'],
    }),
    logOnlineExport: build.mutation<{ count: number }, { schoolId: string; what: 'orders' | 'settlements'; count: number }>({
      query: ({ schoolId, ...body }) => ({ url: `${online(schoolId)}/exports`, method: 'POST', body }),
    }),
  }),
});

export const {
  useGetParentFeesQuery,
  useCreateOrderMutation,
  useGetOrderQuery,
  useStartOrderMutation,
  useCheckOrderMutation,
  useCancelOrderMutation,
  useGetParentReceiptsQuery,
  useGetParentReceiptQuery,
  useGetGatewayOrderQuery,
  useGatewayOutcomeMutation,
  useGetOnlineOrdersQuery,
  useGetOnlineOrderQuery,
  useGetSettlementsQuery,
  useGetWebhooksQuery,
  useApplyWebhookMutation,
  useResolveWebhookMutation,
  useGetOnlineSettingsQuery,
  useSaveOnlineSettingsMutation,
  useLogOnlineExportMutation,
} = onlineApi;
