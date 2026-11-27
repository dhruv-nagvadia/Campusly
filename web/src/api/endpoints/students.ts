import { baseApi } from '../baseApi';
import type {
  AddStudentRequest,
  AddStudentResultDto,
  ConsentRequest,
  CorrectionInboxDto,
  CorrectionInboxQuery,
  CorrectionRequest,
  DecisionRequest,
  DocReviewRequest,
  DocUploadRequest,
  EditStudentRequest,
  EnrolmentHistoryDto,
  FamilyListDto,
  FamilyListQuery,
  FamilyTabDto,
  GuardianInput,
  MoveFamilyRequest,
  PickupInput,
  StatusRequest,
  StudentCheckDto,
  StudentCorrectionDto,
  StudentCorrectionsDto,
  StudentDocumentsDto,
  StudentDto,
  StudentListDto,
  StudentListQuery,
  StudentOptionsDto,
  StudentsSummaryDto,
  StudentSubjectsDto,
  SubjectsRequest,
} from '../dto/students';

/**
 * Flow 9 (A): students, families, documents, consent, subjects, corrections.
 * REST contract: docs/flows/9-student-records-import/0-requirements.md section 14A.
 * 'Students' covers every student screen; 'Families' the families list and the family tab.
 * A change of status or placement also refreshes 'Placement' (division counts), 'Schools' (student count on the cards),
 * 'Classes' and 'Allocation' (seats), and 'Billing' (the plan slab reads the student count).
 */

const SEATS_CHANGED = ['Students', 'Families', 'Placement', 'Schools', 'Classes', 'Allocation', 'Billing'] as const;
const FAMILY_CHANGED = ['Students', 'Families'] as const;

function cleanParams(params: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => [k, String(v)]),
  );
}

const base = (schoolId: string, studentId: string) => `/schools/${schoolId}/students/${studentId}`;

export const studentsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getStudents: build.query<StudentListDto, StudentListQuery>({
      query: ({ schoolId, ...params }) => ({ url: `/schools/${schoolId}/students`, params: cleanParams(params) }),
      providesTags: ['Students', 'Placement'],
    }),
    getStudentOptions: build.query<StudentOptionsDto, string>({
      query: (schoolId) => ({ url: `/schools/${schoolId}/students/options` }),
      providesTags: ['Students', 'Placement'],
    }),
    // Called while typing: the answer is never cached
    checkStudent: build.query<StudentCheckDto, { schoolId: string; mobile?: string; firstName?: string; lastName?: string; dob?: string; classId?: string }>({
      query: ({ schoolId, ...params }) => ({ url: `/schools/${schoolId}/students/check`, params: cleanParams(params) }),
      keepUnusedDataFor: 0,
    }),
    addStudent: build.mutation<AddStudentResultDto, { schoolId: string; body: AddStudentRequest }>({
      query: ({ schoolId, body }) => ({ url: `/schools/${schoolId}/students`, method: 'POST', body }),
      invalidatesTags: [...SEATS_CHANGED],
    }),
    getStudent: build.query<StudentDto, { schoolId: string; studentId: string }>({
      query: ({ schoolId, studentId }) => ({ url: base(schoolId, studentId) }),
      providesTags: ['Students'],
    }),
    editStudent: build.mutation<StudentDto, { schoolId: string; studentId: string; body: EditStudentRequest }>({
      query: ({ schoolId, studentId, body }) => ({ url: base(schoolId, studentId), method: 'PATCH', body }),
      invalidatesTags: [...FAMILY_CHANGED],
    }),
    changeStudentStatus: build.mutation<StudentDto, { schoolId: string; studentId: string; body: StatusRequest }>({
      query: ({ schoolId, studentId, body }) => ({ url: `${base(schoolId, studentId)}/status`, method: 'POST', body }),
      invalidatesTags: [...SEATS_CHANGED],
    }),
    getEnrolments: build.query<EnrolmentHistoryDto, { schoolId: string; studentId: string }>({
      query: ({ schoolId, studentId }) => ({ url: `${base(schoolId, studentId)}/enrolments` }),
      providesTags: ['Students', 'Placement'],
    }),

    recordConsent: build.mutation<StudentDto, { schoolId: string; studentId: string; body: ConsentRequest }>({
      query: ({ schoolId, studentId, body }) => ({ url: `${base(schoolId, studentId)}/consents`, method: 'POST', body }),
      invalidatesTags: ['Students'],
    }),
    withdrawConsent: build.mutation<StudentDto, { schoolId: string; studentId: string; consentId: string }>({
      query: ({ schoolId, studentId, consentId }) => ({ url: `${base(schoolId, studentId)}/consents/${consentId}/withdraw`, method: 'POST' }),
      invalidatesTags: ['Students'],
    }),

    getStudentDocuments: build.query<StudentDocumentsDto, { schoolId: string; studentId: string }>({
      query: ({ schoolId, studentId }) => ({ url: `${base(schoolId, studentId)}/documents` }),
      providesTags: ['Students'],
    }),
    uploadStudentDocument: build.mutation<StudentDocumentsDto, { schoolId: string; studentId: string; body: DocUploadRequest }>({
      query: ({ schoolId, studentId, body }) => ({ url: `${base(schoolId, studentId)}/documents`, method: 'POST', body }),
      invalidatesTags: ['Students'],
    }),
    reviewStudentDocument: build.mutation<StudentDocumentsDto, { schoolId: string; studentId: string; body: DocReviewRequest }>({
      query: ({ schoolId, studentId, body }) => ({ url: `${base(schoolId, studentId)}/documents/review`, method: 'POST', body }),
      invalidatesTags: ['Students'],
    }),
    remindParent: build.mutation<{ sentTo: string; count: number }, { schoolId: string; studentId: string }>({
      query: ({ schoolId, studentId }) => ({ url: `${base(schoolId, studentId)}/documents/remind`, method: 'POST' }),
    }),

    getStudentSubjects: build.query<StudentSubjectsDto, { schoolId: string; studentId: string }>({
      query: ({ schoolId, studentId }) => ({ url: `${base(schoolId, studentId)}/subjects` }),
      providesTags: ['Students'],
    }),
    saveStudentSubjects: build.mutation<StudentSubjectsDto, { schoolId: string; studentId: string; body: SubjectsRequest }>({
      query: ({ schoolId, studentId, body }) => ({ url: `${base(schoolId, studentId)}/subjects`, method: 'PUT', body }),
      invalidatesTags: ['Students'],
    }),

    getStudentCorrections: build.query<StudentCorrectionsDto, { schoolId: string; studentId: string }>({
      query: ({ schoolId, studentId }) => ({ url: `${base(schoolId, studentId)}/corrections` }),
      providesTags: ['Students'],
    }),
    requestCorrection: build.mutation<StudentCorrectionsDto, { schoolId: string; studentId: string; body: CorrectionRequest }>({
      query: ({ schoolId, studentId, body }) => ({ url: `${base(schoolId, studentId)}/corrections`, method: 'POST', body }),
      invalidatesTags: ['Students'],
    }),
    getCorrectionInbox: build.query<CorrectionInboxDto, CorrectionInboxQuery>({
      query: ({ schoolId, ...params }) => ({ url: `/schools/${schoolId}/student-corrections`, params: cleanParams(params) }),
      providesTags: ['Students'],
    }),
    decideCorrection: build.mutation<StudentCorrectionDto, { schoolId: string; correctionId: string; body: DecisionRequest }>({
      query: ({ schoolId, correctionId, body }) => ({ url: `/schools/${schoolId}/student-corrections/${correctionId}/decision`, method: 'POST', body }),
      invalidatesTags: ['Students'],
    }),

    getFamilyTab: build.query<FamilyTabDto, { schoolId: string; studentId: string }>({
      query: ({ schoolId, studentId }) => ({ url: `${base(schoolId, studentId)}/family` }),
      providesTags: ['Families'],
    }),
    addGuardian: build.mutation<FamilyTabDto, { schoolId: string; studentId: string; body: GuardianInput }>({
      query: ({ schoolId, studentId, body }) => ({ url: `${base(schoolId, studentId)}/guardians`, method: 'POST', body }),
      invalidatesTags: [...FAMILY_CHANGED],
    }),
    editGuardian: build.mutation<FamilyTabDto, { schoolId: string; studentId: string; guardianId: string; body: GuardianInput }>({
      query: ({ schoolId, studentId, guardianId, body }) => ({ url: `${base(schoolId, studentId)}/guardians/${guardianId}`, method: 'PATCH', body }),
      invalidatesTags: [...FAMILY_CHANGED],
    }),
    removeGuardian: build.mutation<FamilyTabDto, { schoolId: string; studentId: string; guardianId: string }>({
      query: ({ schoolId, studentId, guardianId }) => ({ url: `${base(schoolId, studentId)}/guardians/${guardianId}`, method: 'DELETE' }),
      invalidatesTags: [...FAMILY_CHANGED],
    }),
    addPickupPerson: build.mutation<FamilyTabDto, { schoolId: string; studentId: string; body: PickupInput }>({
      query: ({ schoolId, studentId, body }) => ({ url: `${base(schoolId, studentId)}/pickup-persons`, method: 'POST', body }),
      invalidatesTags: ['Families'],
    }),
    removePickupPerson: build.mutation<FamilyTabDto, { schoolId: string; studentId: string; personId: string }>({
      query: ({ schoolId, studentId, personId }) => ({ url: `${base(schoolId, studentId)}/pickup-persons/${personId}`, method: 'DELETE' }),
      invalidatesTags: ['Families'],
    }),
    moveFamily: build.mutation<FamilyTabDto, { schoolId: string; studentId: string; body: MoveFamilyRequest }>({
      query: ({ schoolId, studentId, body }) => ({ url: `${base(schoolId, studentId)}/move-family`, method: 'POST', body }),
      invalidatesTags: [...FAMILY_CHANGED],
    }),

    getFamilies: build.query<FamilyListDto, FamilyListQuery>({
      query: ({ schoolId, ...params }) => ({ url: `/schools/${schoolId}/families`, params: cleanParams(params) }),
      providesTags: ['Families', 'Students'],
    }),
    getStudentsSummary: build.query<StudentsSummaryDto, string>({
      query: (schoolId) => ({ url: `/schools/${schoolId}/student-summary` }),
      providesTags: ['Students', 'Placement'],
    }),
  }),
});

export const {
  useGetStudentsQuery,
  useGetStudentOptionsQuery,
  useLazyCheckStudentQuery,
  useAddStudentMutation,
  useGetStudentQuery,
  useEditStudentMutation,
  useChangeStudentStatusMutation,
  useGetEnrolmentsQuery,
  useRecordConsentMutation,
  useWithdrawConsentMutation,
  useGetStudentDocumentsQuery,
  useUploadStudentDocumentMutation,
  useReviewStudentDocumentMutation,
  useRemindParentMutation,
  useGetStudentSubjectsQuery,
  useSaveStudentSubjectsMutation,
  useGetStudentCorrectionsQuery,
  useRequestCorrectionMutation,
  useGetCorrectionInboxQuery,
  useDecideCorrectionMutation,
  useGetFamilyTabQuery,
  useAddGuardianMutation,
  useEditGuardianMutation,
  useRemoveGuardianMutation,
  useAddPickupPersonMutation,
  useRemovePickupPersonMutation,
  useMoveFamilyMutation,
  useGetFamiliesQuery,
  useGetStudentsSummaryQuery,
} = studentsApi;
