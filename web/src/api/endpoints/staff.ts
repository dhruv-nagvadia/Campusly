import { baseApi } from '../baseApi';
import type {
  CorrectionInput,
  DepartmentInput,
  DesignationInput,
  HeadOptionDto,
  IdentityDto,
  ImportCheckDto,
  ImportRequest,
  ImportResultDto,
  LeaveImpactDto,
  MobileCheckDto,
  StaffDocumentInput,
  StaffDocumentsDto,
  StaffDto,
  StaffInput,
  StaffListDto,
  StaffListQuery,
  StaffOptionsDto,
  StatusInput,
  GiveLoginInput,
  AccessChangeInput,
  StructureDto,
} from '../dto/staff';

/**
 * Flow 5: departments, designations and the staff directory.
 * REST contract: docs/flows/5-departments-and-staff/0-requirements.md section 14.
 * 'Structure' covers departments and designations; 'Staff' the directory, profiles and documents.
 * Staff changes also refresh 'Schools' (staff counts), 'Leadership' (who leads) and 'Structure' (heads, counts).
 */

const STAFF_CHANGED = ['Staff', 'Structure', 'Schools', 'Leadership', 'Billing'] as const;

function cleanParams(params: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => [k, String(v)]),
  );
}

export const staffApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getStructure: build.query<StructureDto, string>({
      query: (schoolId) => ({ url: `/schools/${schoolId}/structure` }),
      providesTags: ['Structure'],
    }),
    addDepartment: build.mutation<StructureDto, { schoolId: string; body: DepartmentInput }>({
      query: ({ schoolId, body }) => ({ url: `/schools/${schoolId}/departments`, method: 'POST', body }),
      invalidatesTags: ['Structure'],
    }),
    editDepartment: build.mutation<StructureDto, { schoolId: string; id: string; body: DepartmentInput }>({
      query: ({ schoolId, id, body }) => ({ url: `/schools/${schoolId}/departments/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['Structure', 'Staff'],
    }),
    deleteDepartment: build.mutation<StructureDto, { schoolId: string; id: string }>({
      query: ({ schoolId, id }) => ({ url: `/schools/${schoolId}/departments/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Structure'],
    }),
    getHeadOptions: build.query<HeadOptionDto[], { schoolId: string; departmentId: string }>({
      query: ({ schoolId, departmentId }) => ({ url: `/schools/${schoolId}/departments/${departmentId}/head-options` }),
      providesTags: ['Staff', 'Structure'],
    }),
    setDepartmentHead: build.mutation<StructureDto, { schoolId: string; departmentId: string; staffId: string | null }>({
      query: ({ schoolId, departmentId, staffId }) => ({ url: `/schools/${schoolId}/departments/${departmentId}/head`, method: 'POST', body: { staffId } }),
      invalidatesTags: ['Structure', 'Staff'],
    }),
    addDesignation: build.mutation<StructureDto, { schoolId: string; body: DesignationInput }>({
      query: ({ schoolId, body }) => ({ url: `/schools/${schoolId}/designations`, method: 'POST', body }),
      invalidatesTags: ['Structure'],
    }),
    editDesignation: build.mutation<StructureDto, { schoolId: string; id: string; body: DesignationInput }>({
      query: ({ schoolId, id, body }) => ({ url: `/schools/${schoolId}/designations/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['Structure', 'Staff'],
    }),
    deleteDesignation: build.mutation<StructureDto, { schoolId: string; id: string }>({
      query: ({ schoolId, id }) => ({ url: `/schools/${schoolId}/designations/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Structure'],
    }),

    getStaffList: build.query<StaffListDto, { schoolId: string } & StaffListQuery>({
      query: ({ schoolId, ...params }) => ({ url: `/schools/${schoolId}/staff`, params: cleanParams(params) }),
      providesTags: ['Staff'],
    }),
    getStaffFormOptions: build.query<StaffOptionsDto, string>({
      query: (schoolId) => ({ url: `/schools/${schoolId}/staff/options` }),
      providesTags: ['Structure', 'Staff'],
    }),
    checkStaffMobile: build.query<MobileCheckDto, { schoolId: string; mobile: string; exceptStaffId?: string }>({
      query: ({ schoolId, ...params }) => ({ url: `/schools/${schoolId}/staff/mobile-check`, params: cleanParams(params) }),
      keepUnusedDataFor: 0,
    }),
    getStaffMember: build.query<StaffDto, { schoolId: string; staffId: string }>({
      query: ({ schoolId, staffId }) => ({ url: `/schools/${schoolId}/staff/${staffId}` }),
      providesTags: ['Staff'],
    }),
    getMyStaffProfile: build.query<StaffDto, string>({
      query: (schoolId) => ({ url: `/schools/${schoolId}/staff/me` }),
      providesTags: ['Staff'],
    }),
    addStaff: build.mutation<StaffDto, { schoolId: string; body: StaffInput }>({
      query: ({ schoolId, body }) => ({ url: `/schools/${schoolId}/staff`, method: 'POST', body }),
      invalidatesTags: [...STAFF_CHANGED],
    }),
    editStaff: build.mutation<StaffDto, { schoolId: string; staffId: string; body: StaffInput }>({
      query: ({ schoolId, staffId, body }) => ({ url: `/schools/${schoolId}/staff/${staffId}`, method: 'PATCH', body }),
      invalidatesTags: [...STAFF_CHANGED],
    }),
    getLeaveImpact: build.query<LeaveImpactDto, { schoolId: string; staffId: string }>({
      query: ({ schoolId, staffId }) => ({ url: `/schools/${schoolId}/staff/${staffId}/leave-impact` }),
      keepUnusedDataFor: 0,
    }),
    changeStaffStatus: build.mutation<StaffDto, { schoolId: string; staffId: string; body: StatusInput }>({
      query: ({ schoolId, staffId, body }) => ({ url: `/schools/${schoolId}/staff/${staffId}/status`, method: 'POST', body }),
      invalidatesTags: [...STAFF_CHANGED, 'Session'],
    }),
    resendStaffInvite: build.mutation<StaffDto, { schoolId: string; staffId: string }>({
      query: ({ schoolId, staffId }) => ({ url: `/schools/${schoolId}/staff/${staffId}/invite`, method: 'POST' }),
      invalidatesTags: ['Staff'],
    }),
    giveStaffLogin: build.mutation<StaffDto, { schoolId: string; staffId: string; body: GiveLoginInput }>({
      query: ({ schoolId, staffId, body }) => ({ url: `/schools/${schoolId}/staff/${staffId}/login`, method: 'POST', body }),
      invalidatesTags: [...STAFF_CHANGED, 'Session'],
    }),
    changeStaffAccess: build.mutation<StaffDto, { schoolId: string; staffId: string; body: AccessChangeInput }>({
      query: ({ schoolId, staffId, body }) => ({ url: `/schools/${schoolId}/staff/${staffId}/access`, method: 'POST', body }),
      invalidatesTags: [...STAFF_CHANGED, 'Session'],
    }),
    // A mutation, not a query: every view is logged on the server, so the cache must never answer it.
    revealIdentity: build.mutation<IdentityDto, { schoolId: string; staffId: string }>({
      query: ({ schoolId, staffId }) => ({ url: `/schools/${schoolId}/staff/${staffId}/identity`, method: 'GET' }),
    }),
    removeIdentity: build.mutation<StaffDto, { schoolId: string; staffId: string }>({
      query: ({ schoolId, staffId }) => ({ url: `/schools/${schoolId}/staff/${staffId}/identity`, method: 'DELETE' }),
      invalidatesTags: ['Staff'],
    }),

    getStaffDocuments: build.query<StaffDocumentsDto, { schoolId: string; staffId: string }>({
      query: ({ schoolId, staffId }) => ({ url: `/schools/${schoolId}/staff/${staffId}/documents` }),
      providesTags: ['Staff'],
    }),
    addStaffDocument: build.mutation<StaffDocumentsDto, { schoolId: string; staffId: string; body: StaffDocumentInput }>({
      query: ({ schoolId, staffId, body }) => ({ url: `/schools/${schoolId}/staff/${staffId}/documents`, method: 'POST', body }),
      invalidatesTags: ['Staff'],
    }),
    deleteStaffDocument: build.mutation<StaffDocumentsDto, { schoolId: string; staffId: string; documentId: string }>({
      query: ({ schoolId, staffId, documentId }) => ({ url: `/schools/${schoolId}/staff/${staffId}/documents/${documentId}`, method: 'DELETE' }),
      invalidatesTags: ['Staff'],
    }),
    askCorrection: build.mutation<{ ok: true }, { schoolId: string; body: CorrectionInput }>({
      query: ({ schoolId, body }) => ({ url: `/schools/${schoolId}/staff/me/correction`, method: 'POST', body }),
    }),

    checkStaffImport: build.mutation<ImportCheckDto, { schoolId: string; body: ImportRequest }>({
      query: ({ schoolId, body }) => ({ url: `/schools/${schoolId}/staff/import/check`, method: 'POST', body }),
    }),
    importStaff: build.mutation<ImportResultDto, { schoolId: string; body: ImportRequest }>({
      query: ({ schoolId, body }) => ({ url: `/schools/${schoolId}/staff/import`, method: 'POST', body }),
      invalidatesTags: [...STAFF_CHANGED],
    }),
  }),
});

export const {
  useGetStructureQuery,
  useAddDepartmentMutation,
  useEditDepartmentMutation,
  useDeleteDepartmentMutation,
  useGetHeadOptionsQuery,
  useSetDepartmentHeadMutation,
  useAddDesignationMutation,
  useEditDesignationMutation,
  useDeleteDesignationMutation,
  useGetStaffListQuery,
  useGetStaffFormOptionsQuery,
  useLazyCheckStaffMobileQuery,
  useGetStaffMemberQuery,
  useGetMyStaffProfileQuery,
  useAddStaffMutation,
  useEditStaffMutation,
  useGetLeaveImpactQuery,
  useChangeStaffStatusMutation,
  useResendStaffInviteMutation,
  useRevealIdentityMutation,
  useGiveStaffLoginMutation,
  useChangeStaffAccessMutation,
  useRemoveIdentityMutation,
  useGetStaffDocumentsQuery,
  useAddStaffDocumentMutation,
  useDeleteStaffDocumentMutation,
  useAskCorrectionMutation,
  useCheckStaffImportMutation,
  useImportStaffMutation,
} = staffApi;
