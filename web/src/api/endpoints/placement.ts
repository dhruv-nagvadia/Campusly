import { baseApi } from '../baseApi';
import type {
  ApplyRollInput,
  BalanceInput,
  BalancePreviewDto,
  BulkMoveInput,
  MoveStudentInput,
  MyClassDto,
  PinInput,
  PlaceStudentsInput,
  PlacementClassDetailDto,
  PlacementDto,
  PlacementResultDto,
  ReportProblemInput,
  RollApplyResultDto,
  UnlockInput,
} from '../dto/placement';

/**
 * Flow 9: divisions and roll numbers (screen 16) and My class (screen 13).
 * REST contract: docs/flows/9-student-records-import/0-requirements.md section 14B.
 * A placement change moves the strength shown on Classes, the school counts and the current division of a student,
 * so every change refreshes those too.
 */

type Year = { schoolId: string; yearId: string };

const placementUrl = ({ schoolId, yearId }: Year): string => `/schools/${schoolId}/years/${yearId}/placement`;
const CHANGED = ['Placement', 'Students', 'Classes', 'Schools', 'Setup'] as const;

export const placementApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getPlacement: build.query<PlacementDto, Year>({
      query: (a) => placementUrl(a),
      providesTags: ['Placement'],
    }),
    getPlacementClass: build.query<PlacementClassDetailDto, Year & { classId: string }>({
      query: (a) => `${placementUrl(a)}/classes/${a.classId}`,
      providesTags: ['Placement'],
    }),
    placeStudents: build.mutation<PlacementResultDto, Year & { body: PlaceStudentsInput }>({
      query: (a) => ({ url: `${placementUrl(a)}/place`, method: 'POST', body: a.body }),
      invalidatesTags: [...CHANGED],
    }),
    moveStudent: build.mutation<PlacementResultDto, Year & { body: MoveStudentInput }>({
      query: (a) => ({ url: `${placementUrl(a)}/move`, method: 'POST', body: a.body }),
      invalidatesTags: [...CHANGED],
    }),
    bulkMoveStudents: build.mutation<PlacementResultDto, Year & { body: BulkMoveInput }>({
      query: (a) => ({ url: `${placementUrl(a)}/bulk-move`, method: 'POST', body: a.body }),
      invalidatesTags: [...CHANGED],
    }),
    pinStudent: build.mutation<PlacementResultDto, Year & { body: PinInput }>({
      query: (a) => ({ url: `${placementUrl(a)}/pin`, method: 'POST', body: a.body }),
      invalidatesTags: ['Placement'],
    }),
    previewBalance: build.mutation<BalancePreviewDto, Year & { body: BalanceInput }>({
      query: (a) => ({ url: `${placementUrl(a)}/balance/preview`, method: 'POST', body: a.body }),
    }),
    applyBalance: build.mutation<PlacementResultDto, Year & { body: BalanceInput }>({
      query: (a) => ({ url: `${placementUrl(a)}/balance`, method: 'POST', body: a.body }),
      invalidatesTags: [...CHANGED],
    }),
    applyRollRule: build.mutation<RollApplyResultDto, Year & { body: ApplyRollInput }>({
      query: (a) => ({ url: `${placementUrl(a)}/roll`, method: 'POST', body: a.body }),
      invalidatesTags: ['Placement', 'Students'],
    }),
    lockDivision: build.mutation<PlacementResultDto, Year & { divisionId: string }>({
      query: (a) => ({ url: `${placementUrl(a)}/divisions/${a.divisionId}/lock`, method: 'POST' }),
      invalidatesTags: ['Placement'],
    }),
    unlockDivision: build.mutation<PlacementResultDto, Year & { divisionId: string; body: UnlockInput }>({
      query: (a) => ({ url: `${placementUrl(a)}/divisions/${a.divisionId}/unlock`, method: 'POST', body: a.body }),
      invalidatesTags: ['Placement'],
    }),

    /* My class (teacher) */
    getMyClass: build.query<MyClassDto, { schoolId: string }>({
      query: (a) => `/schools/${a.schoolId}/my-class`,
      providesTags: ['Placement'],
    }),
    confirmMyClass: build.mutation<PlacementResultDto, { schoolId: string; divisionId: string }>({
      query: (a) => ({ url: `/schools/${a.schoolId}/my-class/divisions/${a.divisionId}/confirm`, method: 'POST' }),
      invalidatesTags: ['Placement'],
    }),
    reportMyClassProblem: build.mutation<PlacementResultDto, { schoolId: string; divisionId: string; body: ReportProblemInput }>({
      query: (a) => ({ url: `/schools/${a.schoolId}/my-class/divisions/${a.divisionId}/report`, method: 'POST', body: a.body }),
      invalidatesTags: ['Placement'],
    }),
  }),
});

export const {
  useGetPlacementQuery,
  useGetPlacementClassQuery,
  usePlaceStudentsMutation,
  useMoveStudentMutation,
  useBulkMoveStudentsMutation,
  usePinStudentMutation,
  usePreviewBalanceMutation,
  useApplyBalanceMutation,
  useApplyRollRuleMutation,
  useLockDivisionMutation,
  useUnlockDivisionMutation,
  useGetMyClassQuery,
  useConfirmMyClassMutation,
  useReportMyClassProblemMutation,
} = placementApi;
