import { baseApi } from '../baseApi';
import type {
  ConsentPrintDto,
  FormCloseResultDto,
  FormDownloadDto,
  FormDownloadInputDto,
  FormHistoryDto,
  FormResponseListDto,
  FormResponseState,
  FormResultsDto,
  PaperConsentInputDto,
  PaperConsentResultDto,
  PaperOptionsDto,
  ParentAnswerInputDto,
  ParentAnswerResultDto,
  ParentFormDto,
} from '../dto/communicationForms';

/**
 * Flow 14a-2: polls and consent forms. Reads are tagged 'Circulars' (the results move with every answer); an answer, a paper consent and a
 * close invalidate 'Circulars' (list, detail, results, the parent's list) and 'Communication' (Home cards). Paths follow the 14a-1 files.
 */

const cir = (schoolId: string) => `/schools/${schoolId}/circulars`;

export interface FormResponseListArgs {
  schoolId: string;
  circularId: string;
  state?: FormResponseState;
  /** Poll only: one option text. */
  option?: string;
  /** Consent form only. */
  divisionId?: string;
  /** Student or guardian name. */
  q?: string;
  page?: number;
}

export interface PaperOptionsArgs {
  schoolId: string;
  circularId: string;
  /** Part of a child's name or roll number. */
  q?: string;
}

export const communicationFormsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /* ---------- the sender (a14, a14b) ---------- */
    getFormResults: build.query<FormResultsDto, { schoolId: string; circularId: string }>({
      query: ({ schoolId, circularId }) => ({ url: `${cir(schoolId)}/${circularId}/responses` }),
      providesTags: ['Circulars'],
    }),
    getFormResponses: build.query<FormResponseListDto, FormResponseListArgs>({
      query: ({ schoolId, circularId, state, option, divisionId, q, page }) => ({
        url: `${cir(schoolId)}/${circularId}/responses/list`,
        params: {
          ...(state ? { state } : {}),
          ...(option ? { option } : {}),
          ...(divisionId ? { divisionId } : {}),
          ...(q ? { q } : {}),
          ...(page ? { page: String(page) } : {}),
        },
      }),
      providesTags: ['Circulars'],
    }),
    getFormResponseHistory: build.query<FormHistoryDto, { schoolId: string; circularId: string; key: string }>({
      query: ({ schoolId, circularId, key }) => ({ url: `${cir(schoolId)}/${circularId}/responses/history`, params: { key } }),
      providesTags: ['Circulars'],
    }),
    /** The CSV of answers and of families or children who did not answer, built on the server; the download is logged. */
    downloadFormResponses: build.mutation<FormDownloadDto, { schoolId: string; circularId: string; body: FormDownloadInputDto }>({
      query: ({ schoolId, circularId, body }) => ({ url: `${cir(schoolId)}/${circularId}/responses/download`, method: 'POST', body }),
    }),
    /** The consent list in three groups for printing; preparing it is logged, so it is a mutation. */
    printConsentList: build.mutation<ConsentPrintDto, { schoolId: string; circularId: string }>({
      query: ({ schoolId, circularId }) => ({ url: `${cir(schoolId)}/${circularId}/responses/print`, method: 'POST' }),
    }),
    /** Close a poll or consent form now. It cannot be reopened. */
    closeForm: build.mutation<FormCloseResultDto, { schoolId: string; circularId: string }>({
      query: ({ schoolId, circularId }) => ({ url: `${cir(schoolId)}/${circularId}/close`, method: 'POST' }),
      invalidatesTags: ['Circulars', 'Communication'],
    }),
    getPaperOptions: build.query<PaperOptionsDto, PaperOptionsArgs>({
      query: ({ schoolId, circularId, q }) => ({ url: `${cir(schoolId)}/${circularId}/responses/paper-options`, params: q ? { q } : {} }),
      providesTags: ['Circulars'],
    }),
    recordPaperConsent: build.mutation<PaperConsentResultDto, { schoolId: string; circularId: string; body: PaperConsentInputDto }>({
      query: ({ schoolId, circularId, body }) => ({ url: `${cir(schoolId)}/${circularId}/responses/paper`, method: 'POST', body }),
      invalidatesTags: ['Circulars', 'Communication'],
    }),

    /* ---------- the parent (a13) ---------- */
    getParentForm: build.query<ParentFormDto, { circularId: string }>({
      query: ({ circularId }) => ({ url: `/parent/circulars/${circularId}/form` }),
      providesTags: ['Circulars'],
    }),
    answerParentForm: build.mutation<ParentAnswerResultDto, { circularId: string; body: ParentAnswerInputDto }>({
      query: ({ circularId, body }) => ({ url: `/parent/circulars/${circularId}/answer`, method: 'POST', body }),
      invalidatesTags: ['Circulars', 'Communication'],
    }),
  }),
});

export const {
  useGetFormResultsQuery,
  useGetFormResponsesQuery,
  useGetFormResponseHistoryQuery,
  useDownloadFormResponsesMutation,
  usePrintConsentListMutation,
  useCloseFormMutation,
  useGetPaperOptionsQuery,
  useRecordPaperConsentMutation,
  useGetParentFormQuery,
  useAnswerParentFormMutation,
} = communicationFormsApi;
