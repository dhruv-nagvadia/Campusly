import { baseApi } from '../baseApi';
import type {
  MarkHistoryDto,
  MarkImportInputDto,
  MarkImportResultDto,
  MarkImportTemplateDto,
  MarkSendBackInputDto,
  MarkSendBackResultDto,
  MarkSheetDto,
  MarkSheetSaveInputDto,
  MarkSheetSaveResultDto,
  MarksChangeInputDto,
  MarksChangeResultDto,
  MarksClassViewDto,
  MarksDeadlineInputDto,
  MarksDeadlineResultDto,
  MarksExportInputDto,
  MarksGraceInputDto,
  MarksGraceRemoveInputDto,
  MarksGraceRemoveResultDto,
  MarksGraceResultDto,
  MarksHomeDto,
  MarksLockInputDto,
  MarksLockPreviewDto,
  MarksLockResultDto,
  MarksModerationDto,
  MarksOpenInputDto,
  MarksOpenPreviewDto,
  MarksOpenResultDto,
  MarksProgressDto,
  MarksRegisterDto,
  MarksReminderRunDto,
  MarksSettingsDto,
  MarksSettingsInputDto,
  MarksSettingsSaveResultDto,
  MarksUnlockInputDto,
  MarksUnlockResultDto,
  MyMarksDto,
} from '../dto/marks';
import type { ExportResultDto } from '../dto/syllabusProgress';

/**
 * Flow 15b-1: marks entry. Every path is under `/schools/:schoolId/marks` (not under `/exams`, so `/exams/:examId` of 15a can never read `marks` as an
 * exam id; the page routes are under `/schools/:schoolId/exams/marks`, MD1). Paths are registered in this order: `/progress`, `/home`, `/mine`,
 * `/reminders/run`, `/export`, `/exams/:eid/...`, `/divisions/:did/class-view`, then `/sheets/:sid` and its sub-paths. The 15b-2 paths (`/settings`,
 * `/moderation`, `/register`, `/exams/:eid/lock`, `/exams/:eid/unlock`, `/sheets/:sid/change-request`) are fixed paths too and go before `/sheets/:sid`.
 *
 * Tags: 'MarksProgress' (counts, class buttons, rows, Home figures, "My marks entry") and 'MarksSheets' (one grid, history, class view). A save, a send-back
 * and an import invalidate both: a save moves the entered counts, the status and the Check flag. Opening marks entry and a save that submits, a correction or
 * a send-back also invalidate 'Exams', because the exam list of 15a shows "marks entered" and the status. Every read also provides the 15a and Flow 7 and 9
 * tags it depends on: 'Exams' (papers, components, Ready, dates), 'Allocation' (the teacher of a sheet follows the allocation, M31), 'Students' (the roll
 * list) and 'Leave' ("On leave"), so a re-allocation or a new student refreshes an open grid. The 'MarksModeration' and 'MarksSettings' tags are for 15b-2.
 * Exports, the import template and reminders change nothing in the cache except that "Run reminders now" refreshes the board's reminder line.
 *
 * Writes that create something carry `clientRequestId`: the same key sent twice is saved once and answered with `duplicate: true`. Every write is refused
 * with `YEAR_CLOSED` (409) in a Closed year, `EXAM_LOCKED` (409) after the class lock (15b-2), `NOT_ALLOTTED` (403) for a sheet that is not the caller's and the
 * exam cell's `OUT_OF_SCOPE` (403) outside its classes. The clock rule (D24): the first read after the reminder time releases the day's reminders.
 */

const base = (schoolId: string) => `/schools/${schoolId}/marks`;
const BOARD = ['MarksProgress', 'Exams', 'Allocation', 'Leave', 'Students'] as const;
const GRID = ['MarksSheets', 'Exams', 'Allocation', 'Leave', 'Students'] as const;
const SAVES = ['MarksSheets', 'MarksProgress', 'Exams'] as const;
const EDITS = ['MarksSheets', 'MarksProgress'] as const;

export interface MarksProgressArgs {
  schoolId: string;
  /** Omitted: the exam in marks entry, else the next one that can open. */
  examId?: string;
  /** Omitted: every open class, pending sheets first. */
  classId?: string;
  page?: number;
  /** 15b-2: keep one status over the whole exam, or `pending` (not submitted yet). Applied by the server, so a filter covers every page. */
  status?: string;
  /** 15b-2: every row, no paging (the pending print). */
  all?: boolean;
}

export interface MyMarksArgs {
  schoolId: string;
  /** Omitted: every exam with a sheet of the caller. */
  examId?: string;
}

export interface MarksClassViewArgs {
  schoolId: string;
  divisionId: string;
  /** Omitted: the first exam of the class in marks entry. */
  examId?: string;
}

export interface MarkHistoryArgs {
  schoolId: string;
  sheetId: string;
  page?: number;
}

const params = (o: Record<string, string | number | undefined>): Record<string, string | number> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Record<string, string | number>;

export const marksApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /* ---------- b1, b2: progress, open, deadline, reminders, exports ---------- */

    /** b1: the counts, the class buttons and the sheet table of one exam. Releases the day's reminders when their time has passed (D24). */
    getMarksProgress: build.query<MarksProgressDto, MarksProgressArgs>({
      query: ({ schoolId, examId, classId, page, status, all }) => ({ url: `${base(schoolId)}/progress`, params: params({ examId, classId, page, status, all: all ? 'true' : undefined }) }),
      providesTags: [...BOARD],
    }),
    /** b14: the figures of the Marks Home cards by the caller's role. Cheap. */
    getMarksHome: build.query<MarksHomeDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${base(schoolId)}/home` }),
      providesTags: [...BOARD, 'Approvals'],
    }),
    /** b2: per class of the exam, whether it can open, what it would create and which sheets have no teacher. */
    getMarksOpenPreview: build.query<MarksOpenPreviewDto, { schoolId: string; examId: string }>({
      query: ({ schoolId, examId }) => ({ url: `${base(schoolId)}/exams/${examId}/open-preview` }),
      providesTags: [...BOARD],
    }),
    /** b2: open marks entry for chosen classes of an exam. 409 `PAPERS_NOT_OVER` (details: classes) until `openEarlyReason` is sent. */
    openMarksEntry: build.mutation<MarksOpenResultDto, { schoolId: string; examId: string; body: MarksOpenInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/exams/${examId}/open`, method: 'POST', body }),
      invalidatesTags: [...SAVES],
    }),
    /** b2: extend the deadline of one class or of every open class; tells the teachers with pending sheets. */
    extendMarksDeadline: build.mutation<MarksDeadlineResultDto, { schoolId: string; examId: string; body: MarksDeadlineInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/exams/${examId}/deadline`, method: 'PUT', body }),
      invalidatesTags: [...EDITS],
    }),
    /** b1 "Run reminders now": releases the day's reminders at once (D24). Refreshes the board's reminder line. */
    runMarksReminders: build.mutation<MarksReminderRunDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${base(schoolId)}/reminders/run`, method: 'POST' }),
      invalidatesTags: ['MarksProgress'],
    }),
    /** CSV of the progress list, or the audit event of a printed pending list, sheet or student-wise grid (`format: print`, `csv` null). Changes nothing, so no tags. */
    exportMarksReport: build.mutation<ExportResultDto, { schoolId: string; body: MarksExportInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/export`, method: 'POST', body }),
    }),

    /* ---------- 15b-2, b8: lock and unlock ---------- */

    /** b8: per class of the exam, whether it can lock now and what blocks it (sheets not submitted), who locked it, whether the Principal can unlock. */
    getMarksLockPreview: build.query<MarksLockPreviewDto, { schoolId: string; examId: string }>({
      query: ({ schoolId, examId }) => ({ url: `${base(schoolId)}/exams/${examId}/lock-preview` }),
      providesTags: [...BOARD, 'MarksSheets'],
    }),
    /** b8: lock chosen classes (omitted: every class that is ready). 409 `SHEETS_PENDING` (details: classes, sheets) when a class is not ready. */
    lockMarks: build.mutation<MarksLockResultDto, { schoolId: string; examId: string; body: MarksLockInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/exams/${examId}/lock`, method: 'POST', body }),
      invalidatesTags: [...SAVES, 'MarksModeration'],
    }),
    /** b8: unlock one class with a reason (Principal only, before a result is published). */
    unlockMarks: build.mutation<MarksUnlockResultDto, { schoolId: string; examId: string; body: MarksUnlockInputDto }>({
      query: ({ schoolId, examId, body }) => ({ url: `${base(schoolId)}/exams/${examId}/unlock`, method: 'POST', body }),
      invalidatesTags: [...SAVES, 'MarksModeration'],
    }),

    /* ---------- 15b-2, b11: moderation (grace) ---------- */

    /** b11: the papers within the grace limit of the pass mark for one locked class, the grace given and its record. */
    getMarksModeration: build.query<MarksModerationDto, { schoolId: string; examId?: string; classId?: string }>({
      query: ({ schoolId, examId, classId }) => ({ url: `${base(schoolId)}/moderation`, params: params({ examId, classId }) }),
      providesTags: ['MarksModeration', 'MarksSettings', 'MarksSheets', 'Approvals', 'Exams'],
    }),
    /** b11: give grace on chosen rows or on all (`all: true`). 409 `TOO_MANY_SUBJECTS`, 400 `OVER_LIMIT`. */
    giveMarksGrace: build.mutation<MarksGraceResultDto, { schoolId: string; body: MarksGraceInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/moderation/grace`, method: 'POST', body }),
      invalidatesTags: ['MarksModeration', 'MarksSheets', 'MarksProgress'],
    }),
    /** b11: remove one grace (the record stays). */
    removeMarksGrace: build.mutation<MarksGraceRemoveResultDto, { schoolId: string; graceId: string; body: MarksGraceRemoveInputDto }>({
      query: ({ schoolId, graceId, body }) => ({ url: `${base(schoolId)}/moderation/grace/${graceId}`, method: 'DELETE', body }),
      invalidatesTags: ['MarksModeration', 'MarksSheets', 'MarksProgress'],
    }),

    /* ---------- 15b-2, b12: marks register ---------- */

    /** b12: one division's register: papers, totals with grace, grade, status; a summary without names for a Trustee and office staff. */
    getMarksRegister: build.query<MarksRegisterDto, { schoolId: string; examId?: string; divisionId?: string }>({
      query: ({ schoolId, examId, divisionId }) => ({ url: `${base(schoolId)}/register`, params: params({ examId, divisionId }) }),
      providesTags: [...GRID, 'MarksProgress', 'MarksModeration'],
    }),

    /* ---------- 15b-2, b13: marks settings ---------- */

    /** b13: the values, the defaults, the plain preview and the staff the Principal can name (the exam cell reads it). */
    getMarksSettings: build.query<MarksSettingsDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${base(schoolId)}/settings` }),
      providesTags: ['MarksSettings'],
    }),
    /** b13: save the fields that changed (Principal only). */
    saveMarksSettings: build.mutation<MarksSettingsSaveResultDto, { schoolId: string; body: MarksSettingsInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${base(schoolId)}/settings`, method: 'PUT', body }),
      invalidatesTags: ['MarksSettings', 'MarksModeration', 'MarksProgress', 'MarksSheets'],
    }),

    /* ---------- b3: my marks entry ---------- */

    /** b3: my sheets by exam, and the divisions I am class teacher of. Releases the day's reminders when their time has passed. */
    getMyMarks: build.query<MyMarksDto, MyMarksArgs>({
      query: ({ schoolId, examId }) => ({ url: `${base(schoolId)}/mine`, params: params({ examId }) }),
      providesTags: [...BOARD, 'MarksSheets'],
    }),

    /* ---------- b7: class view ---------- */

    /** b7: the sheets of a division and the student-wise grid, read only (class teacher, exam cell, Principal). */
    getMarksClassView: build.query<MarksClassViewDto, MarksClassViewArgs>({
      query: ({ schoolId, divisionId, examId }) => ({ url: `${base(schoolId)}/divisions/${divisionId}/class-view`, params: params({ examId }) }),
      providesTags: [...GRID, 'MarksProgress'],
    }),

    /* ---------- b4, b5, b6, b15: one sheet ---------- */

    /** b4: the grid: students, components, values, totals, footer, status and `can`. Does not change anything. */
    getMarkSheet: build.query<MarkSheetDto, { schoolId: string; sheetId: string }>({
      query: ({ schoolId, sheetId }) => ({ url: `${base(schoolId)}/sheets/${sheetId}` }),
      providesTags: [...GRID],
    }),
    /** b4: save a draft, submit, or (on a Submitted sheet) save a correction; the exam cell adds `onBehalfReason` on its first save for a sheet it does not own. */
    saveMarkSheet: build.mutation<MarkSheetSaveResultDto, { schoolId: string; sheetId: string; body: MarkSheetSaveInputDto }>({
      query: ({ schoolId, sheetId, body }) => ({ url: `${base(schoolId)}/sheets/${sheetId}`, method: 'PUT', body }),
      invalidatesTags: [...SAVES],
    }),
    /** b6: send a Submitted sheet back to Draft with a note (exam cell); the teacher is told. */
    sendBackMarkSheet: build.mutation<MarkSendBackResultDto, { schoolId: string; sheetId: string; body: MarkSendBackInputDto }>({
      query: ({ schoolId, sheetId, body }) => ({ url: `${base(schoolId)}/sheets/${sheetId}/send-back`, method: 'POST', body }),
      invalidatesTags: [...SAVES],
    }),
    /** b9: ask for a change of one mark on a locked sheet; it becomes an approvals request (`marks_change`) the Principal (or a Trustee) decides. 409 `REQUEST_PENDING`, `NOT_LOCKED`. */
    requestMarksChange: build.mutation<MarksChangeResultDto, { schoolId: string; sheetId: string; body: MarksChangeInputDto }>({
      query: ({ schoolId, sheetId, body }) => ({ url: `${base(schoolId)}/sheets/${sheetId}/change-request`, method: 'POST', body }),
      invalidatesTags: ['MarksSheets', 'MarksModeration', 'MarksProgress', 'Approvals'],
    }),
    /** b15: the history of one sheet, newest first. */
    getMarkSheetHistory: build.query<MarkHistoryDto, MarkHistoryArgs>({
      query: ({ schoolId, sheetId, page }) => ({ url: `${base(schoolId)}/sheets/${sheetId}/history`, params: params({ page }) }),
      providesTags: ['MarksSheets'],
    }),
    /** b5: the CSV template of this sheet (roll number, admission number, name, one column per component). Changes nothing. */
    getMarkImportTemplate: build.query<MarkImportTemplateDto, { schoolId: string; sheetId: string }>({
      query: ({ schoolId, sheetId }) => ({ url: `${base(schoolId)}/sheets/${sheetId}/import-template` }),
    }),
    /** b5: import a file read in the browser. The good rows go into the grid as a draft; the bad rows come back with the reason. 409 `CONFIRM_REQUIRED` when it would change submitted marks. */
    importMarkSheet: build.mutation<MarkImportResultDto, { schoolId: string; sheetId: string; body: MarkImportInputDto }>({
      query: ({ schoolId, sheetId, body }) => ({ url: `${base(schoolId)}/sheets/${sheetId}/import`, method: 'POST', body }),
      invalidatesTags: [...EDITS],
    }),
  }),
});

export const {
  useGetMarksProgressQuery,
  useGetMarksHomeQuery,
  useGetMarksOpenPreviewQuery,
  useOpenMarksEntryMutation,
  useExtendMarksDeadlineMutation,
  useRunMarksRemindersMutation,
  useExportMarksReportMutation,
  useGetMyMarksQuery,
  useGetMarksClassViewQuery,
  useGetMarkSheetQuery,
  useSaveMarkSheetMutation,
  useSendBackMarkSheetMutation,
  useGetMarkSheetHistoryQuery,
  useGetMarkImportTemplateQuery,
  useImportMarkSheetMutation,
  useGetMarksLockPreviewQuery,
  useLockMarksMutation,
  useUnlockMarksMutation,
  useGetMarksModerationQuery,
  useGiveMarksGraceMutation,
  useRemoveMarksGraceMutation,
  useGetMarksRegisterQuery,
  useGetMarksSettingsQuery,
  useSaveMarksSettingsMutation,
  useRequestMarksChangeMutation,
} = marksApi;
