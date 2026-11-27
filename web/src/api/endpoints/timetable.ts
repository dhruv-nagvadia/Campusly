import { baseApi } from '../baseApi';
import type {
  AllocationDto,
  AllocHistoryDto,
  AutoFillDto,
  BellInput,
  BellListDto,
  ClassTeacherInput,
  DivisionTimetableDto,
  FillAllocationDto,
  FillAllocationInput,
  PlaceDto,
  PlaceInput,
  PublishDto,
  PublishInput,
  SubjectsOfTeacherInput,
  TeachersOfSubjectInput,
  RulesDto,
  RulesInput,
  SplitInput,
  SubjectTeacherInput,
  TeacherLoadDto,
  TimetableListDto,
  WeekViewDto,
} from '../dto/timetable';

/**
 * Flow 7: teacher allocation, bell schedules, timetable and its rules.
 * REST contract: docs/flows/7-allocation-bell-timetable/0-requirements.md section 14.
 * A new teacher changes the timetable status ("Changes not published") and the class teacher shown on Classes, so
 * allocation changes refresh all three.
 */

type Year = { schoolId: string; yearId: string };
type Division = Year & { divisionId: string };

const ALLOCATION_CHANGED = ['Allocation', 'Timetable', 'Classes', 'Staff'] as const;
const yearUrl = ({ schoolId, yearId }: Year): string => `/schools/${schoolId}/years/${yearId}`;
const divisionUrl = (a: Division): string => `${yearUrl(a)}/timetable/divisions/${a.divisionId}`;

export const timetableApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /* allocation */
    getAllocation: build.query<AllocationDto, Year>({
      query: (a) => `${yearUrl(a)}/allocation`,
      providesTags: ['Allocation'],
    }),
    getAllocationHistory: build.query<AllocHistoryDto, Year & { divisionId?: string }>({
      query: (a) => ({ url: `${yearUrl(a)}/allocation/history`, params: a.divisionId ? { divisionId: a.divisionId } : undefined }),
      providesTags: ['Allocation'],
    }),
    getTeacherLoad: build.query<TeacherLoadDto, Year & { staffId: string }>({
      query: (a) => `${yearUrl(a)}/allocation/teachers/${a.staffId}`,
      providesTags: ['Allocation'],
    }),
    setSubjectTeacher: build.mutation<AllocationDto, Division & { subjectId: string; body: SubjectTeacherInput }>({
      query: (a) => ({ url: `${yearUrl(a)}/allocation/divisions/${a.divisionId}/subjects/${a.subjectId}`, method: 'PUT', body: a.body }),
      invalidatesTags: [...ALLOCATION_CHANGED],
    }),
    splitSubject: build.mutation<AllocationDto, Division & { subjectId: string; body: SplitInput }>({
      query: (a) => ({ url: `${yearUrl(a)}/allocation/divisions/${a.divisionId}/subjects/${a.subjectId}/split`, method: 'PUT', body: a.body }),
      invalidatesTags: [...ALLOCATION_CHANGED],
    }),
    setClassTeacher: build.mutation<AllocationDto, Division & { body: ClassTeacherInput }>({
      query: (a) => ({ url: `${yearUrl(a)}/allocation/divisions/${a.divisionId}/class-teacher`, method: 'PUT', body: a.body }),
      invalidatesTags: [...ALLOCATION_CHANGED],
    }),
    setTeacherSubjects: build.mutation<SubjectsOfTeacherInput, { schoolId: string; staffId: string; body: SubjectsOfTeacherInput }>({
      query: (a) => ({ url: `/schools/${a.schoolId}/allocation/teachers/${a.staffId}/subjects`, method: 'PUT', body: a.body }),
      invalidatesTags: [...ALLOCATION_CHANGED],
    }),
    setSubjectTeachers: build.mutation<TeachersOfSubjectInput, { schoolId: string; subjectId: string; body: TeachersOfSubjectInput }>({
      query: (a) => ({ url: `/schools/${a.schoolId}/allocation/subjects/${a.subjectId}/teachers`, method: 'PUT', body: a.body }),
      invalidatesTags: [...ALLOCATION_CHANGED],
    }),
    fillAllocation: build.mutation<FillAllocationDto, Year & { body: FillAllocationInput }>({
      query: (a) => ({ url: `${yearUrl(a)}/allocation/fill`, method: 'POST', body: a.body }),
      invalidatesTags: [...ALLOCATION_CHANGED],
    }),

    /* bell schedules */
    getBellSchedules: build.query<BellListDto, Year>({
      query: (a) => `${yearUrl(a)}/bell-schedules`,
      providesTags: ['Bells'],
    }),
    createBellSchedule: build.mutation<BellListDto, Year & { body: BellInput }>({
      query: (a) => ({ url: `${yearUrl(a)}/bell-schedules`, method: 'POST', body: a.body }),
      invalidatesTags: ['Bells', 'Timetable'],
    }),
    editBellSchedule: build.mutation<BellListDto, Year & { bellId: string; body: BellInput }>({
      query: (a) => ({ url: `${yearUrl(a)}/bell-schedules/${a.bellId}`, method: 'PATCH', body: a.body }),
      invalidatesTags: ['Bells', 'Timetable'],
    }),
    deleteBellSchedule: build.mutation<BellListDto, Year & { bellId: string }>({
      query: (a) => ({ url: `${yearUrl(a)}/bell-schedules/${a.bellId}`, method: 'DELETE' }),
      invalidatesTags: ['Bells', 'Timetable'],
    }),
    createStandardBells: build.mutation<BellListDto, Year>({
      query: (a) => ({ url: `${yearUrl(a)}/bell-schedules/standard`, method: 'POST' }),
      invalidatesTags: ['Bells', 'Timetable'],
    }),
    copyBellSchedules: build.mutation<BellListDto, Year & { fromYearId: string }>({
      query: (a) => ({ url: `${yearUrl(a)}/bell-schedules/copy`, method: 'POST', body: { fromYearId: a.fromYearId } }),
      invalidatesTags: ['Bells', 'Timetable'],
    }),

    /* timetable */
    getTimetables: build.query<TimetableListDto, Year>({
      query: (a) => `${yearUrl(a)}/timetable`,
      providesTags: ['Timetable'],
    }),
    getDivisionTimetable: build.query<DivisionTimetableDto, Division>({
      query: (a) => divisionUrl(a),
      providesTags: ['Timetable'],
    }),
    placeCell: build.mutation<PlaceDto, Division & { body: PlaceInput }>({
      query: (a) => ({ url: `${divisionUrl(a)}/cells`, method: 'PUT', body: a.body }),
      invalidatesTags: ['Timetable'],
    }),
    clearCell: build.mutation<{ deleted: number }, Division & { day: string; slot: string; week: string }>({
      query: (a) => ({ url: `${divisionUrl(a)}/cells`, method: 'DELETE', params: { day: a.day, slot: a.slot, week: a.week } }),
      invalidatesTags: ['Timetable'],
    }),
    autoFill: build.mutation<AutoFillDto, Division>({
      query: (a) => ({ url: `${divisionUrl(a)}/auto-fill`, method: 'POST' }),
      invalidatesTags: ['Timetable'],
    }),
    clearTimetable: build.mutation<{ cleared: true }, Division>({
      query: (a) => ({ url: `${divisionUrl(a)}/clear`, method: 'POST' }),
      invalidatesTags: ['Timetable'],
    }),
    discardDraft: build.mutation<{ discarded: true }, Division>({
      query: (a) => ({ url: `${divisionUrl(a)}/discard`, method: 'POST' }),
      invalidatesTags: ['Timetable'],
    }),
    publishTimetable: build.mutation<PublishDto, Division & { body: PublishInput }>({
      query: (a) => ({ url: `${divisionUrl(a)}/publish`, method: 'POST', body: a.body }),
      invalidatesTags: ['Timetable', 'Substitutions'],
    }),
    getTeacherWeek: build.query<WeekViewDto, Year & { staffId: string }>({
      query: (a) => `${yearUrl(a)}/timetable/teachers/${a.staffId}`,
      providesTags: ['Timetable'],
    }),
    getRoomWeek: build.query<WeekViewDto, Year & { roomId: string }>({
      query: (a) => `${yearUrl(a)}/timetable/rooms/${a.roomId}`,
      providesTags: ['Timetable'],
    }),

    /* rules */
    getTimetableRules: build.query<RulesDto, string>({
      query: (schoolId) => `/schools/${schoolId}/timetable-rules`,
      providesTags: ['Rules'],
    }),
    saveTimetableRules: build.mutation<RulesDto, { schoolId: string; body: RulesInput }>({
      query: (a) => ({ url: `/schools/${a.schoolId}/timetable-rules`, method: 'PUT', body: a.body }),
      invalidatesTags: ['Rules', 'Allocation', 'Timetable'],
    }),
  }),
});

export const {
  useGetAllocationQuery,
  useGetAllocationHistoryQuery,
  useGetTeacherLoadQuery,
  useSetSubjectTeacherMutation,
  useSplitSubjectMutation,
  useSetClassTeacherMutation,
  useSetTeacherSubjectsMutation,
  useSetSubjectTeachersMutation,
  useFillAllocationMutation,
  useGetBellSchedulesQuery,
  useCreateBellScheduleMutation,
  useEditBellScheduleMutation,
  useDeleteBellScheduleMutation,
  useCreateStandardBellsMutation,
  useCopyBellSchedulesMutation,
  useGetTimetablesQuery,
  useGetDivisionTimetableQuery,
  usePlaceCellMutation,
  useClearCellMutation,
  useAutoFillMutation,
  useClearTimetableMutation,
  useDiscardDraftMutation,
  usePublishTimetableMutation,
  useGetTeacherWeekQuery,
  useGetRoomWeekQuery,
  useGetTimetableRulesQuery,
  useSaveTimetableRulesMutation,
} = timetableApi;
