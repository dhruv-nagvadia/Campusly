import { baseApi } from '../baseApi';
import type {
  ClassesCreateInput,
  ClassesDto,
  ClassInput,
  DefaultsInput,
  DivisionInput,
  ElectiveInput,
  EventInput,
  HolidayInput,
  OverrideDto,
  OverrideInput,
  PeriodsDto,
  PeriodsInput,
  RoomInput,
  RoomsDto,
  StreamsDto,
  SubjectInput,
  SubjectsDto,
  TemplateAcceptInput,
  TemplateLoadDto,
  TemplatePreviewDto,
  YearDto,
  YearInput,
  YearListDto,
  YearStatusInput,
} from '../dto/academic';

/**
 * Flow 6: academic years, calendar, classes, divisions, streams, subjects and periods, rooms.
 * REST contract: docs/flows/6-academic-year-classes-subjects/0-requirements.md section 14.
 * The pieces lean on each other (the status of a year decides what the classes screen allows, and the
 * division count shows on the school), so a structural change refreshes all of them.
 */

const CHANGED = ['Years', 'Classes', 'Periods', 'Subjects', 'Rooms', 'Schools'] as const;

export const academicApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /* years and calendar */
    getYears: build.query<YearListDto, string>({
      query: (schoolId) => ({ url: `/schools/${schoolId}/years` }),
      providesTags: ['Years'],
    }),
    getYear: build.query<YearDto, { schoolId: string; yearId: string }>({
      query: ({ schoolId, yearId }) => ({ url: `/schools/${schoolId}/years/${yearId}` }),
      providesTags: ['Years'],
    }),
    createYear: build.mutation<YearDto, { schoolId: string; body: YearInput }>({
      query: ({ schoolId, body }) => ({ url: `/schools/${schoolId}/years`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    editYear: build.mutation<YearDto, { schoolId: string; yearId: string; body: YearInput }>({
      query: ({ schoolId, yearId, body }) => ({ url: `/schools/${schoolId}/years/${yearId}`, method: 'PATCH', body }),
      invalidatesTags: [...CHANGED],
    }),
    deleteYear: build.mutation<{ deleted: true }, { schoolId: string; yearId: string }>({
      query: ({ schoolId, yearId }) => ({ url: `/schools/${schoolId}/years/${yearId}`, method: 'DELETE' }),
      invalidatesTags: [...CHANGED],
    }),
    changeYearStatus: build.mutation<YearDto, { schoolId: string; yearId: string; body: YearStatusInput }>({
      query: ({ schoolId, yearId, body }) => ({ url: `/schools/${schoolId}/years/${yearId}/status`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    addHoliday: build.mutation<TemplateLoadDto, { schoolId: string; yearId: string; body: HolidayInput }>({
      query: ({ schoolId, yearId, body }) => ({ url: `/schools/${schoolId}/years/${yearId}/holidays`, method: 'POST', body }),
      invalidatesTags: ['Years'],
    }),
    removeHoliday: build.mutation<YearDto, { schoolId: string; yearId: string; holidayId: string }>({
      query: ({ schoolId, yearId, holidayId }) => ({ url: `/schools/${schoolId}/years/${yearId}/holidays/${holidayId}`, method: 'DELETE' }),
      // Flow 14a-3: removing a holiday that was shown to parents cancels its calendar entry and tells them.
      invalidatesTags: ['Years', 'SchoolCalendar', 'Communication'],
    }),
    getHolidayTemplate: build.query<TemplatePreviewDto, { schoolId: string; yearId: string }>({
      query: ({ schoolId, yearId }) => `/schools/${schoolId}/years/${yearId}/holidays/template`,
      providesTags: ['Years'],
    }),
    loadHolidayTemplate: build.mutation<TemplateLoadDto, { schoolId: string; yearId: string; body?: TemplateAcceptInput }>({
      query: ({ schoolId, yearId, body }) => ({ url: `/schools/${schoolId}/years/${yearId}/holidays/load-template`, method: 'POST', body: body ?? {} }),
      invalidatesTags: ['Years'],
    }),
    addEvent: build.mutation<YearDto, { schoolId: string; yearId: string; body: EventInput }>({
      query: ({ schoolId, yearId, body }) => ({ url: `/schools/${schoolId}/years/${yearId}/events`, method: 'POST', body }),
      invalidatesTags: ['Years'],
    }),
    removeEvent: build.mutation<YearDto, { schoolId: string; yearId: string; eventId: string }>({
      query: ({ schoolId, yearId, eventId }) => ({ url: `/schools/${schoolId}/years/${yearId}/events/${eventId}`, method: 'DELETE' }),
      invalidatesTags: ['Years', 'SchoolCalendar', 'Communication'],
    }),

    /* classes and divisions */
    getClasses: build.query<ClassesDto, { schoolId: string; yearId: string }>({
      query: ({ schoolId, yearId }) => ({ url: `/schools/${schoolId}/years/${yearId}/classes` }),
      providesTags: ['Classes', 'Rooms'],
    }),
    addClass: build.mutation<ClassesDto, { schoolId: string; yearId: string; body: ClassInput }>({
      query: ({ schoolId, yearId, body }) => ({ url: `/schools/${schoolId}/years/${yearId}/classes`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    createClasses: build.mutation<ClassesDto, { schoolId: string; yearId: string; body: ClassesCreateInput }>({
      query: ({ schoolId, yearId, body }) => ({ url: `/schools/${schoolId}/years/${yearId}/classes/create`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    deleteClass: build.mutation<ClassesDto, { schoolId: string; classId: string }>({
      query: ({ schoolId, classId }) => ({ url: `/schools/${schoolId}/classes/${classId}`, method: 'DELETE' }),
      invalidatesTags: [...CHANGED],
    }),
    addDivision: build.mutation<ClassesDto, { schoolId: string; classId: string; body: DivisionInput }>({
      query: ({ schoolId, classId, body }) => ({ url: `/schools/${schoolId}/classes/${classId}/divisions`, method: 'POST', body }),
      invalidatesTags: [...CHANGED],
    }),
    editDivision: build.mutation<ClassesDto, { schoolId: string; divisionId: string; body: DivisionInput }>({
      query: ({ schoolId, divisionId, body }) => ({ url: `/schools/${schoolId}/divisions/${divisionId}`, method: 'PATCH', body }),
      invalidatesTags: [...CHANGED],
    }),
    deleteDivision: build.mutation<ClassesDto, { schoolId: string; divisionId: string }>({
      query: ({ schoolId, divisionId }) => ({ url: `/schools/${schoolId}/divisions/${divisionId}`, method: 'DELETE' }),
      invalidatesTags: [...CHANGED],
    }),
    saveDivisionDefaults: build.mutation<DefaultsInput, { schoolId: string; body: DefaultsInput }>({
      query: ({ schoolId, body }) => ({ url: `/schools/${schoolId}/division-defaults`, method: 'PUT', body }),
      invalidatesTags: ['Classes'],
    }),

    /* streams and elective groups */
    getStreams: build.query<StreamsDto, { schoolId: string; classId: string }>({
      query: ({ schoolId, classId }) => ({ url: `/schools/${schoolId}/classes/${classId}/streams` }),
      providesTags: ['Classes', 'Periods', 'Subjects'],
    }),
    addElective: build.mutation<StreamsDto, { schoolId: string; classId: string; body: ElectiveInput }>({
      query: ({ schoolId, classId, body }) => ({ url: `/schools/${schoolId}/classes/${classId}/electives`, method: 'POST', body }),
      invalidatesTags: ['Classes', 'Periods'],
    }),
    editElective: build.mutation<StreamsDto, { schoolId: string; groupId: string; body: ElectiveInput }>({
      query: ({ schoolId, groupId, body }) => ({ url: `/schools/${schoolId}/electives/${groupId}`, method: 'PATCH', body }),
      invalidatesTags: ['Classes', 'Periods'],
    }),
    deleteElective: build.mutation<StreamsDto, { schoolId: string; groupId: string }>({
      query: ({ schoolId, groupId }) => ({ url: `/schools/${schoolId}/electives/${groupId}`, method: 'DELETE' }),
      invalidatesTags: ['Classes', 'Periods'],
    }),

    /* subjects and periods */
    getSubjects: build.query<SubjectsDto, string>({
      query: (schoolId) => ({ url: `/schools/${schoolId}/subjects` }),
      providesTags: ['Subjects', 'Periods'],
    }),
    addSubject: build.mutation<SubjectsDto, { schoolId: string; body: SubjectInput }>({
      query: ({ schoolId, body }) => ({ url: `/schools/${schoolId}/subjects`, method: 'POST', body }),
      invalidatesTags: ['Subjects', 'Periods', 'Classes'],
    }),
    editSubject: build.mutation<SubjectsDto, { schoolId: string; subjectId: string; body: SubjectInput }>({
      query: ({ schoolId, subjectId, body }) => ({ url: `/schools/${schoolId}/subjects/${subjectId}`, method: 'PATCH', body }),
      invalidatesTags: ['Subjects', 'Periods', 'Classes'],
    }),
    deleteSubject: build.mutation<SubjectsDto, { schoolId: string; subjectId: string }>({
      query: ({ schoolId, subjectId }) => ({ url: `/schools/${schoolId}/subjects/${subjectId}`, method: 'DELETE' }),
      invalidatesTags: ['Subjects', 'Periods', 'Classes'],
    }),
    getPeriods: build.query<PeriodsDto, { schoolId: string; yearId: string }>({
      query: ({ schoolId, yearId }) => ({ url: `/schools/${schoolId}/years/${yearId}/periods` }),
      providesTags: ['Periods', 'Subjects', 'Classes'],
    }),
    savePeriods: build.mutation<PeriodsDto, { schoolId: string; yearId: string; body: PeriodsInput }>({
      query: ({ schoolId, yearId, body }) => ({ url: `/schools/${schoolId}/years/${yearId}/periods`, method: 'PUT', body }),
      invalidatesTags: ['Periods', 'Classes', 'Schools'],
    }),
    getOverride: build.query<OverrideDto, { schoolId: string; divisionId: string }>({
      query: ({ schoolId, divisionId }) => ({ url: `/schools/${schoolId}/divisions/${divisionId}/override` }),
      providesTags: ['Periods', 'Classes'],
    }),
    saveOverride: build.mutation<OverrideDto, { schoolId: string; divisionId: string; body: OverrideInput }>({
      query: ({ schoolId, divisionId, body }) => ({ url: `/schools/${schoolId}/divisions/${divisionId}/override`, method: 'PUT', body }),
      invalidatesTags: ['Periods', 'Classes'],
    }),
    resetOverride: build.mutation<OverrideDto, { schoolId: string; divisionId: string }>({
      query: ({ schoolId, divisionId }) => ({ url: `/schools/${schoolId}/divisions/${divisionId}/override`, method: 'DELETE' }),
      invalidatesTags: ['Periods', 'Classes'],
    }),

    /* rooms */
    getRooms: build.query<RoomsDto, string>({
      query: (schoolId) => ({ url: `/schools/${schoolId}/rooms` }),
      providesTags: ['Rooms', 'Classes'],
    }),
    addRoom: build.mutation<RoomsDto, { schoolId: string; body: RoomInput }>({
      query: ({ schoolId, body }) => ({ url: `/schools/${schoolId}/rooms`, method: 'POST', body }),
      invalidatesTags: ['Rooms', 'Classes'],
    }),
    editRoom: build.mutation<RoomsDto, { schoolId: string; roomId: string; body: RoomInput }>({
      query: ({ schoolId, roomId, body }) => ({ url: `/schools/${schoolId}/rooms/${roomId}`, method: 'PATCH', body }),
      invalidatesTags: ['Rooms', 'Classes'],
    }),
    deleteRoom: build.mutation<RoomsDto, { schoolId: string; roomId: string }>({
      query: ({ schoolId, roomId }) => ({ url: `/schools/${schoolId}/rooms/${roomId}`, method: 'DELETE' }),
      invalidatesTags: ['Rooms', 'Classes'],
    }),
  }),
});

export const {
  useGetYearsQuery,
  useGetYearQuery,
  useCreateYearMutation,
  useEditYearMutation,
  useDeleteYearMutation,
  useChangeYearStatusMutation,
  useAddHolidayMutation,
  useRemoveHolidayMutation,
  useGetHolidayTemplateQuery,
  useLoadHolidayTemplateMutation,
  useAddEventMutation,
  useRemoveEventMutation,
  useGetClassesQuery,
  useAddClassMutation,
  useCreateClassesMutation,
  useDeleteClassMutation,
  useAddDivisionMutation,
  useEditDivisionMutation,
  useDeleteDivisionMutation,
  useSaveDivisionDefaultsMutation,
  useGetStreamsQuery,
  useAddElectiveMutation,
  useEditElectiveMutation,
  useDeleteElectiveMutation,
  useGetSubjectsQuery,
  useAddSubjectMutation,
  useEditSubjectMutation,
  useDeleteSubjectMutation,
  useGetPeriodsQuery,
  useSavePeriodsMutation,
  useGetOverrideQuery,
  useSaveOverrideMutation,
  useResetOverrideMutation,
  useGetRoomsQuery,
  useAddRoomMutation,
  useEditRoomMutation,
  useDeleteRoomMutation,
} = academicApi;
