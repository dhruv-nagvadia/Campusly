import { baseApi } from '../baseApi';
import type {
  RecheckReassignInputDto,
  RecheckReassignResultDto,
  RecheckReplyInputDto,
  RecheckReplyResultDto,
  RechecksDto,
  ResultAcknowledgeInputDto,
  ResultAcknowledgeResultDto,
  ResultCorrectionsDto,
  ResultInformedInputDto,
  ResultInformedResultDto,
  ResultPreviewDto,
  ResultPublishInputDto,
  ResultPublishResultDto,
  ResultRecheckInputDto,
  ResultRecheckResultDto,
  ResultRemarksDto,
  ResultRemarksSaveInputDto,
  ResultRemarksSaveResultDto,
  ResultRemindInputDto,
  ResultRemindResultDto,
  ResultScheduleInputDto,
  ResultScheduleResultDto,
  ResultSendInputDto,
  ResultSendResultDto,
  ResultSettingsDto,
  ResultSettingsInputDto,
  ResultSettingsSaveResultDto,
  ResultViewDto,
  ResultWithdrawInputDto,
  ResultWithdrawResultDto,
  ResultsBoardDto,
  ResultsExportInputDto,
  ResultsFamilyListDto,
  ResultsHomeDto,
  ResultsJobsResultDto,
  ResultsLimitInputDto,
  ResultsLimitResultDto,
  ResultsTrackerDto,
} from '../dto/results';
import type { RecheckFilter } from '../dto/results';
import type { ExportResultDto } from '../dto/syllabusProgress';

/**
 * Flow 15c-1: results to parents. Staff paths are under `/schools/:schoolId/results` (not under `/exams`, so `/exams/:examId` of 15a can never read `results` as
 * an exam id, as for marks: RSD1; the page routes are under `/schools/:schoolId/exams/results`). Family paths are `/parent/exams/results...` and
 * `/student/exams/results...`; the guardian limit is under the student, like "Do not send notes".
 *
 * Route order in the mock (`handlers/results.ts`, imported before `./exams` and `./examSheet`, so the fixed paths win over every `:param` path): `/settings`,
 * `/home`, `/jobs/run`, `/preview`, `/send`, `/publish`, `/remarks`, `/tracker`, `/rechecks`, `/rechecks/:rid/...`, `/export`, `/publications/:pid/...`, then `GET /`
 * (the board). Family: `/parent/exams/results` before `/parent/exams/results/:pid`; `/student/exams/results` before `/student/exams/results/:pid`.
 *
 * Tags: 'Results' (the board, settings, remarks, tracker, preview, Home, corrections), 'Rechecks' (the re-check desk) and 'ResultsParent' (every family read: the
 * list, one result, and the student's). A publish, a schedule, a withdraw and a send invalidate all three plus 'Exams' (the exam list shows the status and
 * "Partly published, 3 of 6"), 'ExamSchedule' (the family Exams tab shows the new-result line), 'MarksProgress' and 'MarksModeration' (after a publish the
 * unlock, grace and the progress board say "a result is published") and 'Approvals' (a send raises a `result_publish` request). The approvals decision itself
 * is `actOnRequest` of Flow 11, which now also invalidates 'Results', 'ResultsParent', 'Exams' and 'ExamSchedule'. Every family read provides 'Exams' too, and
 * the staff reads provide 'MarksSheets' (a marks change after publishing moves the figures), 'Students' (a new student or a move) and 'Allocation'.
 * A family opening a result writes a view on the server (the "Seen by parents" figure) and changes nothing in the cache except that the family list loses its
 * "New" tag: `getParentResult` and `getStudentResult` therefore provide 'ResultsParent' and the acknowledgement and re-check mutations invalidate it.
 *
 * Writes that create something carry `clientRequestId`: the same key sent twice is saved once and answered with `duplicate: true`. Every write is refused with
 * `YEAR_CLOSED` (409) in a Closed year, `OUT_OF_SCOPE` (403) for the exam cell outside its classes and `NOT_ALLOWED` (403) for a role that may not do it.
 * The clock rule (RSD9): the first read after the time of a Scheduled publication releases it, and so does "Run results jobs now".
 */

const base = (schoolId: string) => `/schools/${schoolId}/results`;
const STAFF = ['Results', 'Rechecks', 'MarksSheets', 'Students', 'Allocation', 'Exams'] as const;
const PUBLISH_WRITES = ['Results', 'ResultsParent', 'Rechecks', 'Exams', 'ExamSchedule', 'MarksProgress', 'MarksModeration', 'Approvals'] as const;
const FAMILY_WRITES = ['ResultsParent', 'Results', 'Rechecks'] as const;

export interface ResultsBoardArgs {
  schoolId: string;
  /** Omitted: the exam with the most recent locked class, else the one in marks entry. */
  examId?: string;
}

export interface ResultPreviewArgs {
  schoolId: string;
  examId: string;
  classId: string;
  divisionId?: string;
  studentId?: string;
}

export interface ResultRemarksArgs {
  schoolId: string;
  examId?: string;
  divisionId?: string;
  subjectId?: string;
}

export interface ResultsTrackerArgs {
  schoolId: string;
  examId?: string;
  divisionId?: string;
}

export interface RechecksArgs {
  schoolId: string;
  examId?: string;
  status?: RecheckFilter;
  page?: number;
}

export interface ResultsFamilyArgs {
  /** Parent only: omitted is the first child. */
  childId?: string;
}

export interface ResultsFamilyResultArgs extends ResultsFamilyArgs {
  publicationId: string;
}

const params = (o: Record<string, string | number | undefined>): Record<string, string | number> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Record<string, string | number>;

export const resultsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /* ---------- c3: what parents see ---------- */

    /** c3: the settings, the defaults, the plain preview and the class choices. The exam cell and the Principal read; the Principal edits. */
    getResultSettings: build.query<ResultSettingsDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${base(schoolId)}/settings` }),
      providesTags: ['Results'],
    }),
    /** c3: save the fields that changed (Principal only). `rank` writes its own audit line. Applies to results opened after the change. */
    saveResultSettings: build.mutation<ResultSettingsSaveResultDto, { schoolId: string; body: ResultSettingsInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/settings`, method: 'PUT', body }),
      invalidatesTags: ['Results', 'ResultsParent', 'Rechecks'],
    }),

    /* ---------- c12, jobs ---------- */

    /** c12: the figures of the Results Home cards by the caller's role. Cheap. Also releases a Scheduled publication whose time has passed (RSD9). */
    getResultsHome: build.query<ResultsHomeDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${base(schoolId)}/home` }),
      providesTags: [...STAFF, 'Approvals'],
    }),
    /** c1 "Run results jobs now": releases due publications, holds the ones a marks change stopped, alerts about overdue re-checks, releases held copies. */
    runResultsJobs: build.mutation<ResultsJobsResultDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${base(schoolId)}/jobs/run`, method: 'POST' }),
      invalidatesTags: [...PUBLISH_WRITES],
    }),

    /* ---------- c1, c2: the class table and the preview ---------- */

    /** c1: the exams, one row per class with its divisions: students, average, below pass, status, "Seen by parents", `can` and reasons. Releases due schedules. */
    getResultsBoard: build.query<ResultsBoardDto, ResultsBoardArgs>({
      query: ({ schoolId, examId }) => ({ url: base(schoolId), params: params({ examId }) }),
      providesTags: [...STAFF, 'Approvals'],
    }),
    /** c2: a sample student as the parent sees it. Never writes a view. */
    getResultPreview: build.query<ResultPreviewDto, ResultPreviewArgs>({
      query: ({ schoolId, examId, classId, divisionId, studentId }) => ({ url: `${base(schoolId)}/preview`, params: params({ examId, classId, divisionId, studentId }) }),
      providesTags: [...STAFF],
    }),

    /* ---------- c4, c8: send, publish, schedule, withdraw ---------- */

    /** c4: the exam cell sends a class (or one division) for approval: a `result_publish` request for the Principal. 409 `NOT_LOCKED`, `CHANGE_PENDING` (details: divisions), `ALREADY_PUBLISHED`, `ALREADY_AWAITING`. */
    sendResultsForApproval: build.mutation<ResultSendResultDto, { schoolId: string; body: ResultSendInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/send`, method: 'POST', body }),
      invalidatesTags: [...PUBLISH_WRITES],
    }),
    /** c4: publish now or (Principal) at a time: one class, one division, or `all`. Families are told without marks. 400 `TIME_IN_PAST`, 409 `NOTHING_TO_PUBLISH`, `NOT_LOCKED`, `CHANGE_PENDING`. */
    publishResults: build.mutation<ResultPublishResultDto, { schoolId: string; body: ResultPublishInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/publish`, method: 'POST', body }),
      invalidatesTags: [...PUBLISH_WRITES],
    }),
    /** c4: change the time of a Scheduled publication (Principal). 400 `TIME_IN_PAST`, 409 `NOT_SCHEDULED`. */
    rescheduleResult: build.mutation<ResultScheduleResultDto, { schoolId: string; publicationId: string; body: ResultScheduleInputDto }>({
      query: ({ schoolId, publicationId, body }) => ({ url: `${base(schoolId)}/publications/${publicationId}/schedule`, method: 'PUT', body }),
      invalidatesTags: [...PUBLISH_WRITES],
    }),
    /** c4: cancel a Scheduled publication: the row goes back to Not published (Principal). 409 `NOT_SCHEDULED`. */
    cancelResultSchedule: build.mutation<ResultScheduleResultDto, { schoolId: string; publicationId: string; clientRequestId: string }>({
      query: ({ schoolId, publicationId, clientRequestId }) => ({ url: `${base(schoolId)}/publications/${publicationId}/schedule`, method: 'DELETE', body: { clientRequestId } }),
      invalidatesTags: [...PUBLISH_WRITES],
    }),
    /** c8: withdraw a Published result with a reason (Principal). Families no longer see it and are told. Acknowledgements stay in history. 400 `REASON_REQUIRED`, 409 `NOT_PUBLISHED`. */
    withdrawResult: build.mutation<ResultWithdrawResultDto, { schoolId: string; publicationId: string; body: ResultWithdrawInputDto }>({
      query: ({ schoolId, publicationId, body }) => ({ url: `${base(schoolId)}/publications/${publicationId}/withdraw`, method: 'POST', body }),
      invalidatesTags: [...PUBLISH_WRITES],
    }),
    /** c8: the corrections log of one publication (marks changes after publishing and remark corrections). */
    getResultCorrections: build.query<ResultCorrectionsDto, { schoolId: string; publicationId: string }>({
      query: ({ schoolId, publicationId }) => ({ url: `${base(schoolId)}/publications/${publicationId}/corrections` }),
      providesTags: ['Results', 'MarksSheets'],
    }),

    /* ---------- c5: subject remarks ---------- */

    /** c5: the subjects the caller may write remarks for, and the students of one of them. */
    getResultRemarks: build.query<ResultRemarksDto, ResultRemarksArgs>({
      query: ({ schoolId, examId, divisionId, subjectId }) => ({ url: `${base(schoolId)}/remarks`, params: params({ examId, divisionId, subjectId }) }),
      providesTags: [...STAFF],
    }),
    /** c5: save remarks of one subject of one division (empty text clears). After publishing only the Principal, with `correctionReason`. 400 `REMARK_LENGTH` (fields), 409 `NO_REMARKS_YET`, `PUBLISHED`. */
    saveResultRemarks: build.mutation<ResultRemarksSaveResultDto, { schoolId: string; body: ResultRemarksSaveInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/remarks`, method: 'PUT', body }),
      invalidatesTags: ['Results', 'ResultsParent'],
    }),

    /* ---------- c6: acknowledgement tracker ---------- */

    /** c6: one division's students with Not opened, Seen, Acknowledged, Informed in person, Printed copy given; the reminder state. */
    getResultsTracker: build.query<ResultsTrackerDto, ResultsTrackerArgs>({
      query: ({ schoolId, examId, divisionId }) => ({ url: `${base(schoolId)}/tracker`, params: params({ examId, divisionId }) }),
      providesTags: ['Results', 'ResultsParent', 'Students'],
    }),
    /** c6: remind the families that have not acknowledged. One per family per day. 409 `REMINDER_TOO_EARLY`, `REMINDER_LIMIT`, `NOTHING_TO_REMIND`. */
    remindResultFamilies: build.mutation<ResultRemindResultDto, { schoolId: string; publicationId: string; body: ResultRemindInputDto }>({
      query: ({ schoolId, publicationId, body }) => ({ url: `${base(schoolId)}/publications/${publicationId}/remind`, method: 'POST', body }),
      invalidatesTags: ['Results'],
    }),
    /** c6: mark "Informed in person" or "Printed copy given" with a date. 400 `INFORMED_DATE`. */
    markResultInformed: build.mutation<ResultInformedResultDto, { schoolId: string; publicationId: string; body: ResultInformedInputDto }>({
      query: ({ schoolId, publicationId, body }) => ({ url: `${base(schoolId)}/publications/${publicationId}/informed`, method: 'POST', body }),
      invalidatesTags: ['Results', 'ResultsParent'],
    }),

    /* ---------- c7: re-check requests ---------- */

    /** c7: the re-check desk: own division-subjects for a teacher, the school for the exam cell and the Principal. Alerts the exam cell about overdue ones on the first read after the time. */
    getRechecks: build.query<RechecksDto, RechecksArgs>({
      query: ({ schoolId, examId, status, page }) => ({ url: `${base(schoolId)}/rechecks`, params: params({ examId, status, page }) }),
      providesTags: ['Rechecks', 'Results', 'MarksSheets', 'Approvals', 'Allocation'],
    }),
    /** c7: answer a request (the assigned teacher; the exam cell and the Principal on behalf). The parent is told. 400 `REPLY_REQUIRED`, 409 `ALREADY_ANSWERED`. */
    replyRecheck: build.mutation<RecheckReplyResultDto, { schoolId: string; recheckId: string; body: RecheckReplyInputDto }>({
      query: ({ schoolId, recheckId, body }) => ({ url: `${base(schoolId)}/rechecks/${recheckId}/reply`, method: 'POST', body }),
      invalidatesTags: ['Rechecks', 'Results', 'ResultsParent'],
    }),
    /** c7: hand an Open request to another teacher of the subject (exam cell, Principal). 403 `NOT_ALLOTTED`. */
    reassignRecheck: build.mutation<RecheckReassignResultDto, { schoolId: string; recheckId: string; body: RecheckReassignInputDto }>({
      query: ({ schoolId, recheckId, body }) => ({ url: `${base(schoolId)}/rechecks/${recheckId}/reassign`, method: 'POST', body }),
      invalidatesTags: ['Rechecks', 'Results'],
    }),
    /** CSV of a list, or the audit event of a printed list (`format: print`, `csv` null). Changes nothing, so no tags. */
    exportResultsReport: build.mutation<ExportResultDto, { schoolId: string; body: ResultsExportInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/export`, method: 'POST', body }),
    }),

    /* ---------- c11: guardian result access (the Family tab of a student) ---------- */

    /** c11: propose "No access to results" for one guardian, or to restore it (office; the Principal goes to a Trustee). Creates a `guardian_result_limit` request the Principal decides in Approvals. 409 `ALREADY_LIMITED`, `NOT_LIMITED`, `REQUEST_PENDING`. */
    setResultsLimit: build.mutation<ResultsLimitResultDto, { schoolId: string; studentId: string; guardianId: string; body: ResultsLimitInputDto }>({
      query: ({ schoolId, studentId, guardianId, body }) => ({ url: `/schools/${schoolId}/students/${studentId}/guardians/${guardianId}/results-limit`, method: 'PUT', body }),
      invalidatesTags: ['Families', 'Students', 'Approvals', 'ResultsParent', 'Results'],
    }),

    /* ---------- c9: parent ---------- */

    /** c9: the results of one child (omitted: the first child), newest first, with the "New" tag. Never writes a view. State `limited` for a guardian with a result limit. */
    getParentResults: build.query<ResultsFamilyListDto, ResultsFamilyArgs | void>({
      query: (arg) => ({ url: '/parent/exams/results', params: params({ childId: arg?.childId }) }),
      providesTags: ['ResultsParent', 'Exams'],
    }),
    /** c9: one result. Writes a view (first and last opened) for the guardian. 404 `NOT_YOUR_CHILD` (logged); a withdrawn result answers 200 with the message and no marks. */
    getParentResult: build.query<ResultViewDto, ResultsFamilyResultArgs>({
      query: ({ publicationId, childId }) => ({ url: `/parent/exams/results/${publicationId}`, params: params({ childId }) }),
      providesTags: ['ResultsParent', 'Exams'],
    }),
    /** c9: acknowledge. Any guardian; the second guardian gets 200 with the first name (`alreadyBy`). There is no undo. */
    acknowledgeParentResult: build.mutation<ResultAcknowledgeResultDto, { publicationId: string; body: ResultAcknowledgeInputDto }>({
      query: ({ publicationId, body }) => ({ url: `/parent/exams/results/${publicationId}/acknowledge`, method: 'POST', body }),
      invalidatesTags: [...FAMILY_WRITES],
    }),
    /** c9: ask for a re-check of one subject. 409 `WINDOW_CLOSED`, `RECHECK_OFF`, `RECHECK_OPEN` (details: requestId), `NOT_IN_RESULT`, 400 `REASON_REQUIRED`. */
    raiseParentRecheck: build.mutation<ResultRecheckResultDto, { publicationId: string; body: ResultRecheckInputDto }>({
      query: ({ publicationId, body }) => ({ url: `/parent/exams/results/${publicationId}/recheck`, method: 'POST', body }),
      invalidatesTags: [...FAMILY_WRITES],
    }),

    /* ---------- c10: student ---------- */

    /** c10: the signed-in student's own results, from the class the school chose (below it the list answers 200 with state `class_not_allowed` and the sentence, so the Exams tab keeps working). */
    getStudentResults: build.query<ResultsFamilyListDto, void>({
      query: () => ({ url: '/student/exams/results' }),
      providesTags: ['ResultsParent', 'Exams'],
    }),
    /** c10: one result of the student, read only (no acknowledge, no re-check). Writes a view for the student. 403 `CLASS_NOT_ALLOWED` below the chosen class. */
    getStudentResult: build.query<ResultViewDto, { publicationId: string }>({
      query: ({ publicationId }) => ({ url: `/student/exams/results/${publicationId}` }),
      providesTags: ['ResultsParent', 'Exams'],
    }),
  }),
});

export const {
  useGetResultSettingsQuery,
  useSaveResultSettingsMutation,
  useGetResultsHomeQuery,
  useRunResultsJobsMutation,
  useGetResultsBoardQuery,
  useGetResultPreviewQuery,
  useSendResultsForApprovalMutation,
  usePublishResultsMutation,
  useRescheduleResultMutation,
  useCancelResultScheduleMutation,
  useWithdrawResultMutation,
  useGetResultCorrectionsQuery,
  useGetResultRemarksQuery,
  useSaveResultRemarksMutation,
  useGetResultsTrackerQuery,
  useRemindResultFamiliesMutation,
  useMarkResultInformedMutation,
  useGetRechecksQuery,
  useReplyRecheckMutation,
  useReassignRecheckMutation,
  useExportResultsReportMutation,
  useSetResultsLimitMutation,
  useGetParentResultsQuery,
  useGetParentResultQuery,
  useAcknowledgeParentResultMutation,
  useRaiseParentRecheckMutation,
  useGetStudentResultsQuery,
  useGetStudentResultQuery,
} = resultsApi;
