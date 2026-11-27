import { baseApi } from '../baseApi';
import type { BillingOverviewDto, CatalogDto, EnterpriseRequest, PayRequest, PayResultDto, QuoteDto, QuoteRequest, SchoolBillingDto } from '../dto/billing';

/**
 * Billing: catalogue, quote, pay, cancel and the Billing page.
 * REST contract: docs/flows/4-school-setup/0-requirements.md section 14 and docs/reference/billing-model.md.
 * 'Billing' covers the overview and one school's billing; paying or cancelling also refreshes the schools.
 */

const BILLING_CHANGED = ['Billing', 'Schools', 'Checklist', 'Session'] as const;

export const billingApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getBillingCatalog: build.query<CatalogDto, void>({
      query: () => ({ url: '/billing/catalog' }),
    }),
    /** Price of an order. Called as the person changes the plan, add-ons or coupon, so it is never cached long. */
    getQuote: build.query<QuoteDto, QuoteRequest>({
      query: (body) => ({ url: '/billing/quote', method: 'POST', body }),
      keepUnusedDataFor: 30,
    }),
    getBilling: build.query<BillingOverviewDto, void>({
      query: () => ({ url: '/billing' }),
      providesTags: ['Billing'],
    }),
    getSchoolBilling: build.query<SchoolBillingDto, string>({
      query: (id) => ({ url: `/billing/schools/${id}` }),
      providesTags: ['Billing'],
    }),
    paySchool: build.mutation<PayResultDto, { id: string; body: PayRequest }>({
      query: ({ id, body }) => ({ url: `/billing/schools/${id}/pay`, method: 'POST', body }),
      invalidatesTags: [...BILLING_CHANGED],
    }),
    cancelSchoolPurchase: build.mutation<SchoolBillingDto, string>({
      query: (id) => ({ url: `/billing/schools/${id}/cancel`, method: 'POST' }),
      invalidatesTags: [...BILLING_CHANGED],
    }),
    requestEnterprise: build.mutation<{ requestedAt: string }, EnterpriseRequest>({
      query: (body) => ({ url: '/billing/enterprise-requests', method: 'POST', body }),
    }),
    requestDataExport: build.mutation<{ requestedAt: string }, void>({
      query: () => ({ url: '/billing/data-export', method: 'POST' }),
    }),
  }),
});

export const {
  useGetBillingCatalogQuery,
  useGetQuoteQuery,
  useGetBillingQuery,
  useGetSchoolBillingQuery,
  usePaySchoolMutation,
  useCancelSchoolPurchaseMutation,
  useRequestEnterpriseMutation,
  useRequestDataExportMutation,
} = billingApi;
