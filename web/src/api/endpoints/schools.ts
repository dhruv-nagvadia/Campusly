import { baseApi } from '../baseApi';
import type {
  AddLeaderRequest,
  ArchiveCheckDto,
  AssignPrincipalRequest,
  CreateSchoolRequest,
  GoLiveDto,
  LeadershipDto,
  NewSchoolDefaultsDto,
  SchoolContactInput,
  SchoolDetailsInput,
  SchoolDto,
  SchoolListDto,
  SchoolSettingsInput,
  SchoolTimingsInput,
  StaffOptionDto,
} from '../dto/school';

/**
 * Flow 4: schools of a Trust, profile, settings, leadership, go live and archive.
 * REST contract: docs/flows/4-school-setup/0-requirements.md section 14.
 * 'Schools' covers the list and every school page; 'Leadership' the leadership page and its pickers.
 */

const SCHOOL_CHANGED = ['Schools', 'Leadership', 'Checklist', 'Members', 'Billing', 'Structure', 'Staff'] as const;

export const schoolsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getSchools: build.query<SchoolListDto, void>({
      query: () => ({ url: '/schools' }),
      providesTags: ['Schools'],
    }),
    getNewSchoolDefaults: build.query<NewSchoolDefaultsDto, void>({
      query: () => ({ url: '/schools/defaults' }),
      providesTags: ['Schools'],
    }),
    checkSchoolCode: build.query<{ available: boolean }, { code: string; exceptId?: string }>({
      query: (params) => ({ url: '/schools/code-available', params }),
      keepUnusedDataFor: 0,
    }),
    createSchool: build.mutation<SchoolDto, CreateSchoolRequest>({
      query: (body) => ({ url: '/schools', method: 'POST', body }),
      invalidatesTags: [...SCHOOL_CHANGED],
    }),

    getSchool: build.query<SchoolDto, string>({
      query: (id) => ({ url: `/schools/${id}` }),
      providesTags: ['Schools'],
    }),
    editSchool: build.mutation<SchoolDto, { id: string; body: SchoolDetailsInput | SchoolContactInput }>({
      query: ({ id, body }) => ({ url: `/schools/${id}`, method: 'PATCH', body }),
      invalidatesTags: [...SCHOOL_CHANGED],
    }),
    saveSchoolSettings: build.mutation<SchoolDto, { id: string; body: SchoolSettingsInput | SchoolTimingsInput }>({
      query: ({ id, body }) => ({ url: `/schools/${id}/settings`, method: 'PUT', body }),
      invalidatesTags: ['Schools'],
    }),

    getGoLive: build.query<GoLiveDto, string>({
      query: (id) => ({ url: `/schools/${id}/go-live` }),
      providesTags: ['Schools', 'Leadership'],
    }),
    goLive: build.mutation<SchoolDto, string>({
      query: (id) => ({ url: `/schools/${id}/go-live`, method: 'POST' }),
      invalidatesTags: [...SCHOOL_CHANGED],
    }),
    getArchiveCheck: build.query<ArchiveCheckDto, string>({
      query: (id) => ({ url: `/schools/${id}/archive-check` }),
      providesTags: ['Schools'],
    }),
    archiveSchool: build.mutation<SchoolDto, string>({
      query: (id) => ({ url: `/schools/${id}/archive`, method: 'POST' }),
      invalidatesTags: [...SCHOOL_CHANGED],
    }),
    restoreSchool: build.mutation<SchoolDto, string>({
      query: (id) => ({ url: `/schools/${id}/restore`, method: 'POST' }),
      invalidatesTags: [...SCHOOL_CHANGED],
    }),

    getLeadership: build.query<LeadershipDto, string>({
      query: (id) => ({ url: `/schools/${id}/leadership` }),
      providesTags: ['Leadership', 'Schools'],
    }),
    getStaffOptions: build.query<StaffOptionDto[], string>({
      query: (id) => ({ url: `/schools/${id}/staff-options` }),
      providesTags: ['Leadership'],
    }),
    assignPrincipal: build.mutation<LeadershipDto, { id: string; body: AssignPrincipalRequest }>({
      query: ({ id, body }) => ({ url: `/schools/${id}/principal`, method: 'POST', body }),
      invalidatesTags: ['Leadership', 'Schools', 'Session', 'Structure', 'Staff'],
    }),
    replacePrincipal: build.mutation<LeadershipDto, { id: string; body: AssignPrincipalRequest }>({
      query: ({ id, body }) => ({ url: `/schools/${id}/principal/replace`, method: 'POST', body }),
      invalidatesTags: ['Leadership', 'Schools', 'Session', 'Structure', 'Staff'],
    }),
    addLeader: build.mutation<LeadershipDto, { id: string; body: AddLeaderRequest }>({
      query: ({ id, body }) => ({ url: `/schools/${id}/leaders`, method: 'POST', body }),
      invalidatesTags: ['Leadership', 'Schools', 'Structure', 'Staff'],
    }),
    removeLeader: build.mutation<LeadershipDto, { id: string; leaderId: string }>({
      query: ({ id, leaderId }) => ({ url: `/schools/${id}/leaders/${leaderId}`, method: 'DELETE' }),
      invalidatesTags: ['Leadership', 'Schools', 'Structure', 'Staff'],
    }),
  }),
});

export const {
  useGetSchoolsQuery,
  useGetNewSchoolDefaultsQuery,
  useLazyCheckSchoolCodeQuery,
  useCreateSchoolMutation,
  useGetSchoolQuery,
  useEditSchoolMutation,
  useSaveSchoolSettingsMutation,
  useGetGoLiveQuery,
  useGoLiveMutation,
  useGetArchiveCheckQuery,
  useArchiveSchoolMutation,
  useRestoreSchoolMutation,
  useGetLeadershipQuery,
  useGetStaffOptionsQuery,
  useAssignPrincipalMutation,
  useReplacePrincipalMutation,
  useAddLeaderMutation,
  useRemoveLeaderMutation,
} = schoolsApi;
