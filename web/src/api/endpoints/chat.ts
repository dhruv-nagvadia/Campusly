import { baseApi } from '../baseApi';
import type {
  ChatAccessLogDto,
  ChatCloseInputDto,
  ChatExportInputDto,
  ChatListFilter,
  ChatNoticeResultDto,
  ChatOpenInputDto,
  ChatOversightDto,
  ChatOversightFilter,
  ChatReadResultDto,
  ChatReopenInputDto,
  ChatReportInputDto,
  ChatReportResultDto,
  ChatResolveInputDto,
  ChatResolveResultDto,
  ChatReviewDto,
  ChatSendInputDto,
  ChatSendResultDto,
  ChatStartResultDto,
  ChatStateResultDto,
  ChatThreadDto,
  ChatListDto,
  ChatUnreadDto,
  ParentChatListDto,
  ParentChatStartInputDto,
  ParentChatTeachersDto,
  TeacherChatStartInputDto,
  TeacherChatStudentsDto,
} from '../dto/chat';
import type { ExportResultDto } from '../dto/syllabusProgress';

/**
 * Flow 14a-4: parent-teacher chat. Teacher paths are under `/schools/:schoolId/chats`, leaders' paths under `/schools/:schoolId/communication/chats`,
 * the parent's under `/parent/chats`.
 *
 * Tags: one tag, 'Chats'. Every read provides it; every send, start, read, report, close, reopen, resolve and notice acceptance invalidates it. The
 * rules (quiet hours, chat switch, oversight mode, desk hours) are read with every thread and list, so the reads also provide 'Communication' and a
 * saved rule refetches them. Exports and opening a chat for review (which writes the access log) are mutations and change nothing in the cache,
 * except that an opening, a close, a reopen and a resolve invalidate 'Chats' because the access log and the tiles change.
 * Held messages are released by the first read after their time (R30), so any chat read can change what a later read shows: the pages need no timer.
 *
 * Writes that create something carry `clientRequestId`: the same key sent twice is saved once and answered with `duplicate: true`.
 */

const teacher = (schoolId: string) => `/schools/${schoolId}/chats`;
const review = (schoolId: string) => `/schools/${schoolId}/communication/chats`;
const READS = ['Chats', 'Communication'] as const;
const WRITES = ['Chats'] as const;

export interface ChatListArgs {
  schoolId: string;
  filter?: ChatListFilter;
  /** Part of a child's or the other person's name. */
  q?: string;
  page?: number;
}

export interface ParentChatListArgs {
  /** Narrow to one child; omitted: the whole family. */
  childId?: string;
  filter?: ChatListFilter;
  q?: string;
  page?: number;
}

export interface ChatThreadArgs {
  /** Older messages: the `olderCursor` of the previous answer. */
  before?: string;
}

export interface TeacherChatStudentsArgs {
  schoolId: string;
  divisionId?: string;
  q?: string;
  page?: number;
}

export interface ChatOversightArgs {
  schoolId: string;
  state?: ChatOversightFilter;
  /** Part of a student's or teacher's name. */
  q?: string;
  classId?: string;
  page?: number;
}

export interface ChatAccessLogArgs {
  schoolId: string;
  threadId?: string;
  q?: string;
  page?: number;
}

const params = (o: Record<string, string | number | undefined>): Record<string, string | number> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Record<string, string | number>;

export const chatApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /* ---------- teacher (a19) ---------- */

    /** a19 list: my threads, newest message first. Releases held messages that are due. */
    getTeacherChats: build.query<ChatListDto, ChatListArgs>({
      query: ({ schoolId, filter, q, page }) => ({ url: teacher(schoolId), params: params({ filter, q, page }) }),
      providesTags: [...READS],
    }),
    /** The unread count for the menu, the Home card and the page tab. Cheap. */
    getTeacherChatUnread: build.query<ChatUnreadDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${teacher(schoolId)}/unread` }),
      providesTags: [...READS],
    }),
    /** a19 "New message": the children I teach (class teacher, co-class teacher or a subject allocation), with the guardian names. */
    getTeacherChatStudents: build.query<TeacherChatStudentsDto, TeacherChatStudentsArgs>({
      query: ({ schoolId, divisionId, q, page }) => ({ url: `${teacher(schoolId)}/students`, params: params({ divisionId, q, page }) }),
      providesTags: [...READS],
    }),
    /** a19: start a thread with the parents of a child I teach, or write into the one that exists (R33). */
    startTeacherChat: build.mutation<ChatStartResultDto, { schoolId: string; body: TeacherChatStartInputDto }>({
      query: ({ schoolId, body }) => ({ url: `${teacher(schoolId)}/start`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    /** a19: one thread with its newest messages. Does not mark anything read (that is `markTeacherChatRead`). */
    getTeacherChatThread: build.query<ChatThreadDto, { schoolId: string; threadId: string } & ChatThreadArgs>({
      query: ({ schoolId, threadId, before }) => ({ url: `${teacher(schoolId)}/${threadId}`, params: params({ before }) }),
      providesTags: [...READS],
    }),
    sendTeacherChatMessage: build.mutation<ChatSendResultDto, { schoolId: string; threadId: string; body: ChatSendInputDto }>({
      query: ({ schoolId, threadId, body }) => ({ url: `${teacher(schoolId)}/${threadId}/messages`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    /** Marks the parents' delivered messages of this thread read (the read tick on their side). Called when the thread is open on screen. */
    markTeacherChatRead: build.mutation<ChatReadResultDto, { schoolId: string; threadId: string }>({
      query: ({ schoolId, threadId }) => ({ url: `${teacher(schoolId)}/${threadId}/read`, method: 'POST' }),
      invalidatesTags: [...WRITES],
    }),
    /** Report a parent's message: the Coordinator in scope (the Principal when none) is told. The parent is not. */
    reportTeacherChatMessage: build.mutation<ChatReportResultDto, { schoolId: string; threadId: string; messageId: string; body: ChatReportInputDto }>({
      query: ({ schoolId, threadId, messageId, body }) => ({ url: `${teacher(schoolId)}/${threadId}/messages/${messageId}/report`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),

    /* ---------- parent (a18) ---------- */

    /** a18 list: the family's threads, newest message first, with the first-use notice and the child chips. Releases held messages that are due. */
    getParentChats: build.query<ParentChatListDto, ParentChatListArgs | void>({
      query: (args) => ({ url: '/parent/chats', params: params({ childId: args?.childId, filter: args?.filter, q: args?.q, page: args?.page }) }),
      providesTags: [...READS],
    }),
    /** The unread count for the Messages strip ("Chat (2)"), the menu and the Home card. Cheap. */
    getParentChatUnread: build.query<ChatUnreadDto, void>({
      query: () => ({ url: '/parent/chats/unread' }),
      providesTags: [...READS],
    }),
    /** a18 "New message": per child, the class teacher and each subject teacher (as the school allows) with the existing thread, if any. */
    getParentChatTeachers: build.query<ParentChatTeachersDto, { childId?: string } | void>({
      query: (args) => ({ url: '/parent/chats/teachers', params: params({ childId: args?.childId }) }),
      providesTags: [...READS],
    }),
    /** The guardian accepts the chat notice. Needed once, before the first message of this guardian (`NOTICE_NOT_ACCEPTED`). */
    acceptParentChatNotice: build.mutation<ChatNoticeResultDto, void>({
      query: () => ({ url: '/parent/chats/notice', method: 'POST' }),
      invalidatesTags: [...WRITES],
    }),
    /** a18: start a thread with a teacher of the child, or write into the one that exists (R33). */
    startParentChat: build.mutation<ChatStartResultDto, ParentChatStartInputDto>({
      query: (body) => ({ url: '/parent/chats/start', method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    getParentChatThread: build.query<ChatThreadDto, { threadId: string } & ChatThreadArgs>({
      query: ({ threadId, before }) => ({ url: `/parent/chats/${threadId}`, params: params({ before }) }),
      providesTags: [...READS],
    }),
    sendParentChatMessage: build.mutation<ChatSendResultDto, { threadId: string; body: ChatSendInputDto }>({
      query: ({ threadId, body }) => ({ url: `/parent/chats/${threadId}/messages`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    markParentChatRead: build.mutation<ChatReadResultDto, { threadId: string }>({
      query: ({ threadId }) => ({ url: `/parent/chats/${threadId}/read`, method: 'POST' }),
      invalidatesTags: [...WRITES],
    }),
    /** Report the teacher's message: the Coordinator in scope (the Principal when none) is told. The teacher is not. */
    reportParentChatMessage: build.mutation<ChatReportResultDto, { threadId: string; messageId: string; body: ChatReportInputDto }>({
      query: ({ threadId, messageId, body }) => ({ url: `/parent/chats/${threadId}/messages/${messageId}/report`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),

    /* ---------- leaders: oversight (a20) ---------- */

    /** a20 list: threads of the caller's scope, with tiles. No message text (CH18). */
    getChatOversight: build.query<ChatOversightDto, ChatOversightArgs>({
      query: ({ schoolId, state, q, classId, page }) => ({ url: review(schoolId), params: params({ state, q, classId, page }) }),
      providesTags: [...READS],
    }),
    /** The school's access log (Principal). Fixed path, registered before `/chats/:tid`. */
    getChatAccessLog: build.query<ChatAccessLogDto, ChatAccessLogArgs>({
      query: ({ schoolId, threadId, q, page }) => ({ url: `${review(schoolId)}/access-log`, params: params({ threadId, q, page }) }),
      providesTags: [...READS],
    }),
    /** CSV of the access log (Principal). Writes an audit event; changes nothing in the cache. */
    exportChatAccessLog: build.mutation<ExportResultDto, { schoolId: string }>({
      query: ({ schoolId }) => ({ url: `${review(schoolId)}/access-log/export`, method: 'POST' }),
    }),
    /** Open a thread to read it. Writes the access entry and `logEvent` each time (CH19); the answer is not cached, so the page keeps it in state. */
    openChatForReview: build.mutation<ChatReviewDto, { schoolId: string; threadId: string; body: ChatOpenInputDto }>({
      query: ({ schoolId, threadId, body }) => ({ url: `${review(schoolId)}/${threadId}/open`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    /** Close a thread with a reason: both sides are told (R37). */
    closeChatThread: build.mutation<ChatStateResultDto, { schoolId: string; threadId: string; body: ChatCloseInputDto }>({
      query: ({ schoolId, threadId, body }) => ({ url: `${review(schoolId)}/${threadId}/close`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    /** Reopen a closed thread (Principal, Vice Principal). */
    reopenChatThread: build.mutation<ChatStateResultDto, { schoolId: string; threadId: string; body: ChatReopenInputDto }>({
      query: ({ schoolId, threadId, body }) => ({ url: `${review(schoolId)}/${threadId}/reopen`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    /** Mark the reports on one message looked at (with an optional note). The message stays flagged as reported, resolved. */
    resolveChatReport: build.mutation<ChatResolveResultDto, { schoolId: string; threadId: string; messageId: string; body: ChatResolveInputDto }>({
      query: ({ schoolId, threadId, messageId, body }) => ({ url: `${review(schoolId)}/${threadId}/reports/${messageId}/resolve`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
    /** CSV of one thread (Principal), with a reason. Writes the access entry and an audit event. */
    exportChatThread: build.mutation<ExportResultDto, { schoolId: string; threadId: string; body: ChatExportInputDto }>({
      query: ({ schoolId, threadId, body }) => ({ url: `${review(schoolId)}/${threadId}/export`, method: 'POST', body }),
      invalidatesTags: [...WRITES],
    }),
  }),
});

export const {
  useGetTeacherChatsQuery,
  useGetTeacherChatUnreadQuery,
  useGetTeacherChatStudentsQuery,
  useStartTeacherChatMutation,
  useGetTeacherChatThreadQuery,
  useSendTeacherChatMessageMutation,
  useMarkTeacherChatReadMutation,
  useReportTeacherChatMessageMutation,
  useGetParentChatsQuery,
  useGetParentChatUnreadQuery,
  useGetParentChatTeachersQuery,
  useAcceptParentChatNoticeMutation,
  useStartParentChatMutation,
  useGetParentChatThreadQuery,
  useSendParentChatMessageMutation,
  useMarkParentChatReadMutation,
  useReportParentChatMessageMutation,
  useGetChatOversightQuery,
  useGetChatAccessLogQuery,
  useExportChatAccessLogMutation,
  useOpenChatForReviewMutation,
  useCloseChatThreadMutation,
  useReopenChatThreadMutation,
  useResolveChatReportMutation,
  useExportChatThreadMutation,
} = chatApi;
