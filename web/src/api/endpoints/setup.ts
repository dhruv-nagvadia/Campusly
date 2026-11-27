import { baseApi } from '../baseApi';
import type { CopyInput, CopyOptionsDto, CopyResultDto, SetupDto, StructureCheckDto, TrustSetupDto } from '../dto/setup';

/**
 * Flow 8: setup checklist of a school and of the Trust, structure check, copy setup.
 * REST contract: docs/flows/8-setup-checklist-readiness/0-requirements.md section 14.
 * The checklist is read from live records, so the setup queries provide every tag a step reads:
 * any change to staff, years, classes, subjects, allocation, bells or timetables refreshes the checklist.
 */

const READ_BY_CHECKLIST = ['Setup', 'Schools', 'Leadership', 'Structure', 'Staff', 'Years', 'Classes', 'Periods', 'Subjects', 'Rooms', 'Allocation', 'Bells', 'Timetable', 'Rules'] as const;

/** What a copy writes to. */
const COPY_CHANGES = ['Setup', 'Structure', 'Years', 'Classes', 'Periods', 'Subjects', 'Bells', 'Rules', 'Timetable', 'Allocation', 'Schools'] as const;

export const setupApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getSchoolSetup: build.query<SetupDto, string>({
      query: (schoolId) => `/schools/${schoolId}/setup`,
      providesTags: [...READ_BY_CHECKLIST],
    }),
    checkStructure: build.mutation<StructureCheckDto, string>({
      query: (schoolId) => ({ url: `/schools/${schoolId}/setup/check`, method: 'POST' }),
      // The first Structure ready is stored by the check.
      invalidatesTags: ['Setup'],
    }),
    getTrustSetup: build.query<TrustSetupDto, void>({
      query: () => '/trust/setup',
      providesTags: [...READ_BY_CHECKLIST, 'Checklist', 'Members'],
    }),
    getCopyOptions: build.query<CopyOptionsDto, string>({
      query: (schoolId) => `/schools/${schoolId}/setup/copy`,
      providesTags: [...READ_BY_CHECKLIST],
    }),
    copySetup: build.mutation<CopyResultDto, { schoolId: string; body: CopyInput }>({
      query: ({ schoolId, body }) => ({ url: `/schools/${schoolId}/setup/copy`, method: 'POST', body }),
      invalidatesTags: [...COPY_CHANGES],
    }),
  }),
});

export const { useGetSchoolSetupQuery, useCheckStructureMutation, useGetTrustSetupQuery, useGetCopyOptionsQuery, useCopySetupMutation } = setupApi;
