import { baseApi } from '../baseApi';
import type {
  DateSheetDto,
  DateSheetExportInputDto,
  DateSheetPostponeInputDto,
  DateSheetPostponeResultDto,
  DateSheetSaveInputDto,
  DateSheetSaveResultDto,
  DateSheetSendInputDto,
  DateSheetSendPreviewDto,
  DateSheetSendResultDto,
  DateSheetSuggestDto,
  DateSheetSuggestInputDto,
  ExamFamilyDto,
  ExamHomeDto,
  ExamJobsResultDto,
  HallTicketCheckDto,
  HallTicketDto,
  HallTicketGenerateInputDto,
  HallTicketGenerateResultDto,
  HallTicketLogInputDto,
  HallTicketLookupDto,
  HallTicketsDto,
  PaperSyllabusDto,
  PaperSyllabusInputDto,
  PaperSyllabusResultDto,
} from '../dto/examSheet';
import type { ExportResultDto } from '../dto/syllabusProgress';

/**
 * Flow 15a-2: the date sheet, hall tickets and the family Exams tab. Staff paths are under `/schools/:schoolId/exams`; parent paths under
 * `/parent/exams`, student paths under `/student/exams`, the public check under `/public/hall-ticket/:token`.
 *
 * Route order in the mock (`handlers/examSheet.ts`, imported BEFORE `handlers/exams.ts`): `GET /exams/home`, `POST /exams/jobs/run` and
 * `GET /exams/tickets/:ticketId` are fixed paths and must win over `GET /exams/:examId`.
 *
 * Tags: reads provide 'ExamSchedule' (date sheets, changes, syllabus, the family read) or 'HallTickets'. A date sheet write invalidates
 * 'ExamSchedule', 'HallTickets' (a changed class gets new ticket versions), 'Exams' (dated papers, status) and 'SchoolCalendar' (the Exam entry of the
 * class). The family reads also provide 'Exams' so a change of the exam setup refreshes them. A read by a family writes a read mark and a ticket log
 * line on the server and changes nothing in the cache.
 */

const base = (schoolId: string) => `/schools/${schoolId}/exams`;
const SHEET_READS = ['ExamSchedule', 'Exams', 'Years', 'Classes', 'Subjects', 'Allocation', 'Syllabus'] as const;
const SHEET_WRITES = ['ExamSchedule', 'HallTickets', 'Exams', 'SchoolCalendar'] as const;
const TICKET_WRITES = ['HallTickets'] as const;

export interface DateSheetArgs {
  schoolId: string;
  examId: string;
  /** Omitted: the first class of the exam the person may see. */
  classId?: string;
}

const params = (o: Record<string, string | undefined>): Record<string, string> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Record<string, string>;

export const examSheetApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /* ---------- a7: the date sheet ---------- */

    /** a7: the paper rows of one class with their checks, the publication, the changes and the `can` flags. */
    getDateSheet: build.query<DateSheetDto, DateSheetArgs>({
      query: ({ schoolId, examId, classId }) => ({ url: `${base(schoolId)}/${examId}/datesheet`, params: params({ classId }) }),
      providesTags: [...SHEET_READS],
    }),
    /** a7: save the paper rows of a class. A Draft is saved as typed; a Sent date sheet runs the checks first, saves, tells the families and replaces the hall tickets (R22). */
    saveDateSheet: build.mutation<DateSheetSaveResultDto, { schoolId: string; examId: string; classId: string; body: DateSheetSaveInputDto }>({
      query: ({ schoolId, examId, classId, body }) => ({ url: `${base(schoolId)}/${examId}/datesheet/${classId}`, method: 'PUT', body }),
      invalidatesTags: [...SHEET_WRITES],
    }),
    /** a7: "Suggest dates" preview. Nothing is saved; the page applies the rows to its form and Save writes them. */
    suggestDateSheet: build.mutation<DateSheetSuggestDto, { schoolId: string; examId: string; body: DateSheetSuggestInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/${examId}/datesheet/suggest`, method: 'POST', body }),
    }),
    /** a8: the counts and warnings before the date sheet of a class is sent. Changes nothing. */
    getDateSheetSendPreview: build.query<DateSheetSendPreviewDto, { schoolId: string; examId: string; classId: string }>({
      query: ({ schoolId, examId, classId }) => ({ url: `${base(schoolId)}/${examId}/datesheet/${classId}/send-preview` }),
      providesTags: [...SHEET_READS],
    }),
    /** a8: send the date sheet of one class to its families and students. */
    sendDateSheet: build.mutation<DateSheetSendResultDto, { schoolId: string; examId: string; classId: string; body: DateSheetSendInputDto }>({
      query: ({ schoolId, examId, classId, body }) => ({ url: `${base(schoolId)}/${examId}/datesheet/${classId}/send`, method: 'POST', body }),
      invalidatesTags: [...SHEET_WRITES],
    }),
    /** a7: "Postpone all papers of a date". Nothing is saved if any moved paper fails a check. */
    postponeDateSheet: build.mutation<DateSheetPostponeResultDto, { schoolId: string; examId: string; body: DateSheetPostponeInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/${examId}/datesheet/postpone`, method: 'POST', body }),
      invalidatesTags: [...SHEET_WRITES],
    }),
    /** a7 and a10: the date sheet, the changes sent or the hall tickets with missing details as CSV. Writes an audit event. */
    exportDateSheet: build.mutation<ExportResultDto, { schoolId: string; examId: string; body: DateSheetExportInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/${examId}/datesheet/export`, method: 'POST', body }),
    }),

    /* ---------- a9: syllabus of one paper ---------- */

    /** a9: the published chapters of the class and subject (taught ones first), what is saved and the suggestion waiting. */
    getPaperSyllabus: build.query<PaperSyllabusDto, { schoolId: string; examId: string; paperId: string }>({
      query: ({ schoolId, examId, paperId }) => ({ url: `${base(schoolId)}/${examId}/papers/${paperId}/syllabus` }),
      providesTags: [...SHEET_READS],
    }),
    /** a9: the exam cell saves the syllabus of a paper (chapters and free text). After Send this is a change notice (R22). */
    savePaperSyllabus: build.mutation<PaperSyllabusResultDto, { schoolId: string; examId: string; paperId: string; body: PaperSyllabusInputDto }>({
      query: ({ schoolId, examId, paperId, body }) => ({ url: `${base(schoolId)}/${examId}/papers/${paperId}/syllabus`, method: 'PUT', body }),
      invalidatesTags: [...SHEET_WRITES],
    }),
    /** a9: the subject teacher of the paper suggests a syllabus; the exam cell accepts it. */
    suggestPaperSyllabus: build.mutation<PaperSyllabusResultDto, { schoolId: string; examId: string; paperId: string; body: PaperSyllabusInputDto }>({
      query: ({ schoolId, examId, paperId, body }) => ({ url: `${base(schoolId)}/${examId}/papers/${paperId}/suggest-syllabus`, method: 'POST', body }),
      invalidatesTags: ['ExamSchedule'],
    }),
    /** a9: the exam cell accepts the teacher's suggestion with one tap. */
    acceptPaperSyllabus: build.mutation<PaperSyllabusResultDto, { schoolId: string; examId: string; paperId: string }>({
      query: ({ schoolId, examId, paperId }) => ({ url: `${base(schoolId)}/${examId}/papers/${paperId}/accept-syllabus`, method: 'POST' }),
      invalidatesTags: [...SHEET_WRITES],
    }),

    /* ---------- a10 and a11: hall tickets ---------- */

    /** a10: the students of a class with their ticket state, the counts and the "missing details" list. */
    getHallTickets: build.query<HallTicketsDto, DateSheetArgs>({
      query: ({ schoolId, examId, classId }) => ({ url: `${base(schoolId)}/${examId}/tickets`, params: params({ classId }) }),
      providesTags: ['HallTickets', 'ExamSchedule', 'Exams', 'Classes'],
    }),
    /** a10: "Generate for all N students": makes one ticket per active student, and adds only the missing ones when run again. */
    generateHallTickets: build.mutation<HallTicketGenerateResultDto, { schoolId: string; examId: string; body: HallTicketGenerateInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/${examId}/tickets/generate`, method: 'POST', body }),
      invalidatesTags: [...TICKET_WRITES],
    }),
    /** a10: "Preview for": find a student by admission number or name. */
    lookupHallTickets: build.query<HallTicketLookupDto, { schoolId: string; examId: string; q: string }>({
      query: ({ schoolId, examId, q }) => ({ url: `${base(schoolId)}/${examId}/tickets/lookup`, params: { q } }),
      providesTags: ['HallTickets'],
    }),
    /** a11: one ticket for staff (preview and print). Fixed path `tickets/:ticketId`, registered before `/:examId`. */
    getHallTicket: build.query<HallTicketDto, { schoolId: string; ticketId: string }>({
      query: ({ schoolId, ticketId }) => ({ url: `${base(schoolId)}/tickets/${ticketId}` }),
      providesTags: ['HallTickets'],
    }),
    /** a11: writes a print or download line in the ticket's log (R29). */
    logHallTicket: build.mutation<{ ok: true }, { schoolId: string; ticketId: string; body: HallTicketLogInputDto }>({
      query: ({ schoolId, ticketId, body }) => ({ url: `${base(schoolId)}/tickets/${ticketId}/log`, method: 'POST', body }),
    }),

    /* ---------- jobs and Home ---------- */

    /** a1: "Run exam jobs now": the evening reminders, the late-send alert and the held WhatsApp copies that are due (R36). */
    runExamJobs: build.mutation<ExamJobsResultDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${base(schoolId)}/jobs/run`, method: 'POST' }),
      invalidatesTags: ['ExamSchedule'],
    }),
    /** a14: the Exams card of the Principal, the exam cell and the teacher. 403 for every other role. */
    getExamHome: build.query<ExamHomeDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${base(schoolId)}/home` }),
      providesTags: ['ExamSchedule', 'HallTickets', 'Exams'],
    }),

    /* ---------- a12, a13: parent and student ---------- */

    /** a12: the Exams tab of a parent for one child (`childId`; omitted: the first child). Opening it marks the family as having seen the date sheet; `peek` (the Home card) reads without that mark. */
    getParentExams: build.query<ExamFamilyDto, { childId?: string; peek?: boolean } | void>({
      query: (arg) => ({ url: '/parent/exams', params: params({ childId: arg?.childId, peek: arg?.peek ? '1' : undefined }) }),
      providesTags: ['ExamSchedule', 'HallTickets', 'Exams'],
    }),
    getParentHallTicket: build.query<HallTicketDto, { ticketId: string }>({
      query: ({ ticketId }) => ({ url: `/parent/exams/tickets/${ticketId}` }),
      providesTags: ['HallTickets'],
    }),
    logParentHallTicket: build.mutation<{ ok: true }, { ticketId: string; body: HallTicketLogInputDto }>({
      query: ({ ticketId, body }) => ({ url: `/parent/exams/tickets/${ticketId}/log`, method: 'POST', body }),
    }),
    /** a13: the same read for the signed-in student (from the class the school chose, Exam settings). */
    getStudentExams: build.query<ExamFamilyDto, void>({
      query: () => ({ url: '/student/exams' }),
      providesTags: ['ExamSchedule', 'HallTickets', 'Exams'],
    }),
    getStudentHallTicket: build.query<HallTicketDto, { ticketId: string }>({
      query: ({ ticketId }) => ({ url: `/student/exams/tickets/${ticketId}` }),
      providesTags: ['HallTickets'],
    }),
    logStudentHallTicket: build.mutation<{ ok: true }, { ticketId: string; body: HallTicketLogInputDto }>({
      query: ({ ticketId, body }) => ({ url: `/student/exams/tickets/${ticketId}/log`, method: 'POST', body }),
    }),

    /* ---------- the public check page ---------- */

    /** a11: "Is this hall ticket real?" No sign-in, no student name. */
    checkHallTicket: build.query<HallTicketCheckDto, { token: string }>({
      query: ({ token }) => ({ url: `/public/hall-ticket/${token}` }),
    }),
  }),
});

export const {
  useGetDateSheetQuery,
  useSaveDateSheetMutation,
  useSuggestDateSheetMutation,
  useGetDateSheetSendPreviewQuery,
  useSendDateSheetMutation,
  usePostponeDateSheetMutation,
  useExportDateSheetMutation,
  useGetPaperSyllabusQuery,
  useSavePaperSyllabusMutation,
  useSuggestPaperSyllabusMutation,
  useAcceptPaperSyllabusMutation,
  useGetHallTicketsQuery,
  useGenerateHallTicketsMutation,
  useLookupHallTicketsQuery,
  useGetHallTicketQuery,
  useLogHallTicketMutation,
  useRunExamJobsMutation,
  useGetExamHomeQuery,
  useGetParentExamsQuery,
  useGetParentHallTicketQuery,
  useLogParentHallTicketMutation,
  useGetStudentExamsQuery,
  useGetStudentHallTicketQuery,
  useLogStudentHallTicketMutation,
  useCheckHallTicketQuery,
} = examSheetApi;
