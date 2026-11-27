import { baseApi } from '../baseApi';
import type { DiaryExportDto, NoteCategory } from '../dto/diary';
import type {
  FamiliesNotOpenedDto,
  NoteCheckDto,
  NoteCreateResultDto,
  NoteDecideManyInputDto,
  NoteDecideManyResultDto,
  NoteDecisionInputDto,
  NoteDecisionResultDto,
  NoteDetailDto,
  NoteEditInputDto,
  NoteEditResultDto,
  NoteInputDto,
  NoteListDto,
  NoteListTab,
  NoteOptionsDto,
  NotePhoneInputDto,
  NotePhoneResultDto,
  NoteReplyInputDto,
  NoteReplyResultDto,
  NoteScope,
  NoteSeenState,
  NoteSendResultDto,
  NoteStatus,
  NoteTemplateEditDto,
  NoteTemplateInputDto,
  NoteTemplatesDto,
  NoteWithdrawInputDto,
  NoteWithdrawResultDto,
  NotesBlockInputDto,
  NotesBlockResultDto,
  NotesOverviewDto,
  NotSeenDto,
  ParentAcknowledgeResultDto,
  ParentNoteDto,
  ParentNotesListDto,
  ParentReplyInputDto,
  ParentReplyResultDto,
  StudentNotesDto,
  NoteTemplateDto,
} from '../dto/diaryNotes';

/**
 * Flow 14b-II: notes to parents (staff), templates, the overview, the student Notes tab, the "Do not send notes" flag and the parent's Notes.
 * Tag 'Notes' is everything about a note (lists, detail, check list, class lists, overview, templates, the student tab, the parent's notes).
 * Every call that creates, edits, sends, decides or withdraws a note also refreshes 'Approvals' (a request is raised, withdrawn or decided)
 * and 'Diary' (the parent's child chips carry `newNotes`); a decision made in the Approvals inbox refreshes 'Notes' and 'Diary' from
 * src/api/endpoints/approvals.ts. A teacher's reply and a parent's note opening refresh nothing outside 'Notes'. Saving the Diary rules
 * refreshes 'Diary', so the options (approval categories, students per note) follow the rules because they provide 'Diary' too.
 */

const diary = (schoolId: string) => `/schools/${schoolId}/diary`;

export interface NoteOptionsArgs {
  schoolId: string;
  /** Returns the roll list of this division as well. */
  divisionId?: string;
}

export interface NoteListArgs {
  schoolId: string;
  scope?: NoteScope;
  tab?: NoteListTab;
  category?: NoteCategory;
  status?: NoteStatus;
  seen?: NoteSeenState;
  studentId?: string;
  divisionId?: string;
  page?: number;
}

export interface NoteDivisionArgs {
  schoolId: string;
  /** Default: the caller's own division (or the first in scope). */
  divisionId?: string;
}

export interface NotesOverviewArgs {
  schoolId: string;
  /** yyyy-mm, default this month. */
  month?: string;
  classId?: string;
  category?: NoteCategory;
  status?: NoteStatus;
  page?: number;
}

export interface NotesExportArgs {
  schoolId: string;
  month?: string;
  classId?: string;
  category?: NoteCategory;
  status?: NoteStatus;
}

export interface StudentNotesArgs {
  schoolId: string;
  studentId: string;
  /** Default: the current year. */
  yearId?: string;
}

export interface ParentNotesArgs {
  studentId: string;
  page?: number;
}

const param = (key: string, value: string | number | undefined) => (value === undefined || value === '' ? {} : { [key]: String(value) });

/** A call that changes a note: the note lists, the Approvals inbox and the parent's chips all refresh. */
const NOTE_CHANGED = ['Notes', 'Approvals', 'Diary'] as const;

export const diaryNotesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /* ---------- write (b9) ---------- */
    getNoteOptions: build.query<NoteOptionsDto, NoteOptionsArgs>({
      query: ({ schoolId, divisionId }) => ({ url: `${diary(schoolId)}/notes/options`, params: param('divisionId', divisionId) }),
      providesTags: ['Notes', 'Diary'],
    }),
    writeNotes: build.mutation<NoteCreateResultDto, { schoolId: string; body: NoteInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${diary(schoolId)}/notes`, method: 'POST', body }),
      invalidatesTags: [...NOTE_CHANGED],
    }),

    /* ---------- lists (b8, b11, b13, b14) ---------- */
    getNotes: build.query<NoteListDto, NoteListArgs>({
      query: ({ schoolId, scope, tab, category, status, seen, studentId, divisionId, page }) => ({
        url: `${diary(schoolId)}/notes`,
        params: { ...param('scope', scope), ...param('tab', tab), ...param('category', category), ...param('status', status), ...param('seen', seen), ...param('studentId', studentId), ...param('divisionId', divisionId), ...param('page', page) },
      }),
      providesTags: ['Notes'],
    }),
    getNotesToCheck: build.query<NoteCheckDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${diary(schoolId)}/notes/check` }),
      providesTags: ['Notes', 'Approvals'],
    }),
    getNotSeenNotes: build.query<NotSeenDto, NoteDivisionArgs>({
      query: ({ schoolId, divisionId }) => ({ url: `${diary(schoolId)}/notes/not-seen`, params: param('divisionId', divisionId) }),
      providesTags: ['Notes'],
    }),
    getFamiliesNotOpened: build.query<FamiliesNotOpenedDto, NoteDivisionArgs>({
      query: ({ schoolId, divisionId }) => ({ url: `${diary(schoolId)}/notes/families-not-opened`, params: param('divisionId', divisionId) }),
      providesTags: ['Notes', 'Diary'],
    }),
    getNotesOverview: build.query<NotesOverviewDto, NotesOverviewArgs>({
      query: ({ schoolId, month, classId, category, status, page }) => ({
        url: `${diary(schoolId)}/overview/notes`,
        params: { ...param('month', month), ...param('classId', classId), ...param('category', category), ...param('status', status), ...param('page', page) },
      }),
      providesTags: ['Notes'],
    }),
    /** The notes register as CSV (section 6): no note text in the file; built on the server and logged. */
    exportNotesRegister: build.mutation<DiaryExportDto, NotesExportArgs>({
      query: ({ schoolId, month, classId, category, status }) => ({ url: `${diary(schoolId)}/export/notes`, method: 'POST', body: { month, classId, category, status } }),
    }),

    /* ---------- one note (b10) ---------- */
    getNote: build.query<NoteDetailDto, { schoolId: string; noteId: string }>({
      query: ({ schoolId, noteId }) => ({ url: `${diary(schoolId)}/notes/${noteId}` }),
      providesTags: ['Notes'],
    }),
    editNote: build.mutation<NoteEditResultDto, { schoolId: string; noteId: string; body: NoteEditInputDto }>({
      query: ({ schoolId, noteId, body }) => ({ url: `${diary(schoolId)}/notes/${noteId}`, method: 'PUT', body }),
      invalidatesTags: [...NOTE_CHANGED],
    }),
    /** "Send again" for a Returned note: raises a new request when the category still needs approval, else sends at once. */
    sendNoteAgain: build.mutation<NoteSendResultDto, { schoolId: string; noteId: string }>({
      query: ({ schoolId, noteId }) => ({ url: `${diary(schoolId)}/notes/${noteId}/send`, method: 'POST' }),
      invalidatesTags: [...NOTE_CHANGED],
    }),
    /** Same effect as the decision on the note's request in the Approvals inbox. */
    decideNote: build.mutation<NoteDecisionResultDto, { schoolId: string; noteId: string; body: NoteDecisionInputDto }>({
      query: ({ schoolId, noteId, body }) => ({ url: `${diary(schoolId)}/notes/${noteId}/decision`, method: 'POST', body }),
      invalidatesTags: [...NOTE_CHANGED],
    }),
    /** "Approve selected": decides each note's own request; notes that cannot be decided come back in `failed`. */
    approveNotes: build.mutation<NoteDecideManyResultDto, { schoolId: string; body: NoteDecideManyInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${diary(schoolId)}/notes/decide-many`, method: 'POST', body }),
      invalidatesTags: [...NOTE_CHANGED],
    }),
    withdrawNote: build.mutation<NoteWithdrawResultDto, { schoolId: string; noteId: string; body: NoteWithdrawInputDto }>({
      query: ({ schoolId, noteId, body }) => ({ url: `${diary(schoolId)}/notes/${noteId}/withdraw`, method: 'POST', body }),
      invalidatesTags: [...NOTE_CHANGED],
    }),
    /** The teacher's reply to the parent (the writer, or the class teacher when the writer has left). */
    replyToParent: build.mutation<NoteReplyResultDto, { schoolId: string; noteId: string; body: NoteReplyInputDto }>({
      query: ({ schoolId, noteId, body }) => ({ url: `${diary(schoolId)}/notes/${noteId}/replies`, method: 'POST', body }),
      invalidatesTags: ['Notes'],
    }),
    /** "Informed by phone" (b12): takes the note off the Not seen list. */
    informByPhone: build.mutation<NotePhoneResultDto, { schoolId: string; noteId: string; body: NotePhoneInputDto }>({
      query: ({ schoolId, noteId, body }) => ({ url: `${diary(schoolId)}/notes/${noteId}/phone`, method: 'POST', body }),
      invalidatesTags: ['Notes', 'Diary'],
    }),

    /* ---------- templates (b15) ---------- */
    getNoteTemplates: build.query<NoteTemplatesDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${diary(schoolId)}/templates` }),
      providesTags: ['Notes'],
    }),
    createNoteTemplate: build.mutation<NoteTemplateDto, { schoolId: string; body: NoteTemplateInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${diary(schoolId)}/templates`, method: 'POST', body }),
      invalidatesTags: ['Notes'],
    }),
    /** Edit, activate or deactivate (a template is never deleted). */
    editNoteTemplate: build.mutation<NoteTemplateDto, { schoolId: string; templateId: string; body: NoteTemplateEditDto }>({
      query: ({ schoolId, templateId, body }) => ({ url: `${diary(schoolId)}/templates/${templateId}`, method: 'PUT', body }),
      invalidatesTags: ['Notes'],
    }),

    /* ---------- the student page (b18, b19) ---------- */
    getStudentNotes: build.query<StudentNotesDto, StudentNotesArgs>({
      query: ({ schoolId, studentId, yearId }) => ({ url: `${diary(schoolId)}/students/${studentId}/notes`, params: param('yearId', yearId) }),
      providesTags: ['Notes'],
    }),
    /** The Flow 9 Family tab: set or clear "Do not send notes" on one guardian (Administrative Officer and Principal). */
    setNotesBlock: build.mutation<NotesBlockResultDto, { schoolId: string; studentId: string; guardianId: string; body: NotesBlockInputDto }>({
      query: ({ schoolId, studentId, guardianId, body }) => ({ url: `/schools/${schoolId}/students/${studentId}/guardians/${guardianId}/notes-block`, method: 'PUT', body }),
      invalidatesTags: ['Families', 'Students', 'Notes', 'Diary'],
    }),

    /* ---------- the parent (b16, b17) ---------- */
    getParentNotes: build.query<ParentNotesListDto, ParentNotesArgs>({
      query: ({ studentId, page }) => ({ url: '/parent/diary/notes', params: { studentId, ...param('page', page) } }),
      providesTags: ['Notes'],
    }),
    getParentNote: build.query<ParentNoteDto, { noteId: string }>({
      query: ({ noteId }) => ({ url: `/parent/diary/notes/${noteId}` }),
      providesTags: ['Notes'],
    }),
    /** Marks the note opened for this guardian (delivery `readAt`), once. D3: never done by a GET. Refreshes nothing. */
    markNoteOpened: build.mutation<{ ok: true }, { noteId: string }>({
      query: ({ noteId }) => ({ url: `/parent/diary/notes/${noteId}/opened`, method: 'POST' }),
    }),
    /** One tap, cannot be undone. */
    acknowledgeNote: build.mutation<ParentAcknowledgeResultDto, { noteId: string }>({
      query: ({ noteId }) => ({ url: `/parent/diary/notes/${noteId}/acknowledge`, method: 'POST' }),
      invalidatesTags: ['Notes', 'Diary'],
    }),
    /** A reply also records an acknowledgement (source reply) when the guardian had not tapped Acknowledge. */
    replyToTeacher: build.mutation<ParentReplyResultDto, { noteId: string; body: ParentReplyInputDto }>({
      query: ({ noteId, body }) => ({ url: `/parent/diary/notes/${noteId}/replies`, method: 'POST', body }),
      invalidatesTags: ['Notes', 'Diary'],
    }),
  }),
});

export const {
  useGetNoteOptionsQuery,
  useWriteNotesMutation,
  useGetNotesQuery,
  useGetNotesToCheckQuery,
  useGetNotSeenNotesQuery,
  useGetFamiliesNotOpenedQuery,
  useGetNotesOverviewQuery,
  useExportNotesRegisterMutation,
  useGetNoteQuery,
  useEditNoteMutation,
  useSendNoteAgainMutation,
  useDecideNoteMutation,
  useApproveNotesMutation,
  useWithdrawNoteMutation,
  useReplyToParentMutation,
  useInformByPhoneMutation,
  useGetNoteTemplatesQuery,
  useCreateNoteTemplateMutation,
  useEditNoteTemplateMutation,
  useGetStudentNotesQuery,
  useSetNotesBlockMutation,
  useGetParentNotesQuery,
  useGetParentNoteQuery,
  useMarkNoteOpenedMutation,
  useAcknowledgeNoteMutation,
  useReplyToTeacherMutation,
} = diaryNotesApi;
