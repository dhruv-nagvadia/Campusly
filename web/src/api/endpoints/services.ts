import { baseApi } from '../baseApi';
import type {
  ChangeOptionInput,
  EnrolInput,
  EnrolmentDto,
  EnrolmentsDto,
  EnrolStudentDto,
  ServiceDto,
  ServiceInput,
  ServicePreviewDto,
  ServicePreviewInput,
  ServicesDto,
  StopResultDto,
  StopServiceInput,
} from '../dto/services';

/**
 * Flow 11b (services): the list, add and edit, the Offered switch, enrolments, change of option, stop, and the preview of what an
 * enrolment bills. 'Fees' covers every fee screen, so a change here refreshes the child's fee plan too.
 */

function cleanParams(params: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => [k, String(v)]),
  );
}

const services = (schoolId: string) => `/schools/${schoolId}/fees/services`;

export interface EnrolmentFilters {
  serviceId?: string;
  status?: string;
  classId?: string;
  q?: string;
}

export const servicesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getServices: build.query<ServicesDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: services(schoolId) }),
      providesTags: ['Fees'],
    }),
    createService: build.mutation<ServiceDto, { schoolId: string; body: ServiceInput }>({
      query: ({ schoolId, body }) => ({ url: services(schoolId), method: 'POST', body }),
      invalidatesTags: ['Fees'],
    }),
    updateService: build.mutation<ServiceDto, { schoolId: string; serviceId: string; body: ServiceInput }>({
      query: ({ schoolId, serviceId, body }) => ({ url: `${services(schoolId)}/${serviceId}`, method: 'PUT', body }),
      invalidatesTags: ['Fees'],
    }),
    setServiceOffered: build.mutation<ServiceDto, { schoolId: string; serviceId: string; offered: boolean }>({
      query: ({ schoolId, serviceId, offered }) => ({ url: `${services(schoolId)}/${serviceId}/offered`, method: 'PUT', body: { offered } }),
      invalidatesTags: ['Fees'],
    }),
    getEnrolments: build.query<EnrolmentsDto, { schoolId: string } & EnrolmentFilters>({
      query: ({ schoolId, ...filters }) => ({ url: `${services(schoolId)}/enrolments`, params: cleanParams({ ...filters }) }),
      providesTags: ['Fees'],
    }),
    searchServiceStudents: build.query<EnrolStudentDto[], { schoolId: string; q: string; serviceId?: string }>({
      query: ({ schoolId, ...params }) => ({ url: `${services(schoolId)}/students`, params: cleanParams({ ...params }) }),
      providesTags: ['Fees'],
    }),
    previewEnrolment: build.mutation<ServicePreviewDto, { schoolId: string; body: ServicePreviewInput }>({
      query: ({ schoolId, body }) => ({ url: `${services(schoolId)}/preview`, method: 'POST', body }),
    }),
    enrolStudent: build.mutation<EnrolmentDto, { schoolId: string; body: EnrolInput }>({
      query: ({ schoolId, body }) => ({ url: `${services(schoolId)}/enrolments`, method: 'POST', body }),
      invalidatesTags: ['Fees'],
    }),
    changeServiceOption: build.mutation<EnrolmentDto, { schoolId: string; enrolmentId: string; body: ChangeOptionInput }>({
      query: ({ schoolId, enrolmentId, body }) => ({ url: `${services(schoolId)}/enrolments/${enrolmentId}/option`, method: 'PUT', body }),
      invalidatesTags: ['Fees'],
    }),
    stopService: build.mutation<StopResultDto, { schoolId: string; enrolmentId: string; body: StopServiceInput }>({
      query: ({ schoolId, enrolmentId, body }) => ({ url: `${services(schoolId)}/enrolments/${enrolmentId}/stop`, method: 'POST', body }),
      invalidatesTags: ['Fees'],
    }),
  }),
});

export const {
  useGetServicesQuery,
  useCreateServiceMutation,
  useUpdateServiceMutation,
  useSetServiceOfferedMutation,
  useGetEnrolmentsQuery,
  useSearchServiceStudentsQuery,
  usePreviewEnrolmentMutation,
  useEnrolStudentMutation,
  useChangeServiceOptionMutation,
  useStopServiceMutation,
} = servicesApi;
