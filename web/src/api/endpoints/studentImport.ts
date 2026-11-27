import { baseApi } from '../baseApi';
import type {
  ConsentConfirmInput,
  CreateDraftInput,
  ErrorFileDto,
  FixCellDto,
  FixCellInput,
  ImportCheckDto,
  ImportCheckQuery,
  ImportDraftDto,
  ImportHistoryDto,
  ImportResultDto,
  ImportStateDto,
  MappingInput,
  PhotoPreviewDto,
  PhotoResultDto,
  PhotoUploadInput,
  RollBackResultDto,
} from '../dto/studentImport';

/**
 * Flow 9: student import (screen 14), import history (screen 15) and photo upload (screen 17).
 * REST contract: docs/flows/9-student-records-import/0-requirements.md section 14B.
 * An import or a roll back changes students, families, division strength and the school counts.
 */

type School = { schoolId: string };
type Draft = School & { jobId: string };

const importUrl = (a: School): string => `/schools/${a.schoolId}/students/import`;
const draftUrl = (a: Draft): string => `${importUrl(a)}/drafts/${a.jobId}`;
const CHANGED = ['Imports', 'Students', 'Families', 'Placement', 'Classes', 'Schools', 'Setup'] as const;

export const studentImportApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getImportState: build.query<ImportStateDto, School>({
      query: (a) => importUrl(a),
      providesTags: ['Imports'],
    }),
    createImportDraft: build.mutation<ImportDraftDto, School & { body: CreateDraftInput }>({
      query: (a) => ({ url: `${importUrl(a)}/drafts`, method: 'POST', body: a.body }),
      invalidatesTags: ['Imports'],
    }),
    getImportDraft: build.query<ImportDraftDto, Draft>({
      query: (a) => draftUrl(a),
      providesTags: ['Imports'],
    }),
    saveImportMapping: build.mutation<ImportDraftDto, Draft & { body: MappingInput }>({
      query: (a) => ({ url: `${draftUrl(a)}/mapping`, method: 'PUT', body: a.body }),
      invalidatesTags: ['Imports'],
    }),
    confirmImportConsent: build.mutation<ImportDraftDto, Draft & { body: ConsentConfirmInput }>({
      query: (a) => ({ url: `${draftUrl(a)}/consent`, method: 'POST', body: a.body }),
      invalidatesTags: ['Imports'],
    }),
    getImportCheck: build.query<ImportCheckDto, Draft & { query?: ImportCheckQuery }>({
      query: (a) => ({ url: `${draftUrl(a)}/check`, params: a.query ? { ...a.query } : undefined }),
      providesTags: ['Imports'],
    }),
    fixImportCell: build.mutation<FixCellDto, Draft & { row: number; body: FixCellInput }>({
      query: (a) => ({ url: `${draftUrl(a)}/rows/${a.row}`, method: 'PATCH', body: a.body }),
      invalidatesTags: ['Imports'],
    }),
    leaveOutImportRow: build.mutation<FixCellDto, Draft & { row: number }>({
      query: (a) => ({ url: `${draftUrl(a)}/rows/${a.row}`, method: 'DELETE' }),
      invalidatesTags: ['Imports'],
    }),
    getImportErrorFile: build.query<ErrorFileDto, Draft>({
      query: (a) => `${draftUrl(a)}/error-file`,
      providesTags: ['Imports'],
    }),
    commitImport: build.mutation<ImportResultDto, Draft>({
      query: (a) => ({ url: `${draftUrl(a)}/commit`, method: 'POST' }),
      invalidatesTags: [...CHANGED],
    }),
    discardImportDraft: build.mutation<{ ok: true }, Draft>({
      query: (a) => ({ url: draftUrl(a), method: 'DELETE' }),
      invalidatesTags: ['Imports'],
    }),

    /* history */
    getImportHistory: build.query<ImportHistoryDto, School>({
      query: (a) => `/schools/${a.schoolId}/students/imports`,
      providesTags: ['Imports'],
    }),
    rollBackImport: build.mutation<RollBackResultDto, School & { jobId: string }>({
      query: (a) => ({ url: `/schools/${a.schoolId}/students/imports/${a.jobId}/rollback`, method: 'POST' }),
      invalidatesTags: [...CHANGED],
    }),

    /* photos */
    checkPhotos: build.mutation<PhotoPreviewDto, School & { body: PhotoUploadInput }>({
      query: (a) => ({ url: `/schools/${a.schoolId}/students/photos/check`, method: 'POST', body: a.body }),
    }),
    uploadPhotos: build.mutation<PhotoResultDto, School & { body: PhotoUploadInput }>({
      query: (a) => ({ url: `/schools/${a.schoolId}/students/photos`, method: 'POST', body: a.body }),
      invalidatesTags: ['Imports', 'Students'],
    }),
  }),
});

export const {
  useGetImportStateQuery,
  useCreateImportDraftMutation,
  useGetImportDraftQuery,
  useSaveImportMappingMutation,
  useConfirmImportConsentMutation,
  useGetImportCheckQuery,
  useFixImportCellMutation,
  useLeaveOutImportRowMutation,
  useGetImportErrorFileQuery,
  useLazyGetImportErrorFileQuery,
  useCommitImportMutation,
  useDiscardImportDraftMutation,
  useGetImportHistoryQuery,
  useRollBackImportMutation,
  useCheckPhotosMutation,
  useUploadPhotosMutation,
} = studentImportApi;
