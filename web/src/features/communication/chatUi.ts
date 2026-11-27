/**
 * Flow 14a-4: paths and small shared texts of parent-teacher chat, for the teacher page (a19), the oversight page (a20) and the parent pages (a18).
 * Written with the contract; the UI agents add helpers here instead of copying them into pages. Limits, labels and the fixed sentences are in
 * `src/domain/chat.ts`.
 */

/** a19 (teacher): the list is `/schools/:schoolId/chats?filter=unread&q=`; a thread is `/schools/:schoolId/chats/:threadId` (a phone shows the list or the thread, never both). */
export const teacherChatPath = (schoolId: string, threadId?: string, query = ''): string =>
  `/schools/${schoolId}/chats${threadId ? `/${threadId}` : ''}${query ? `?${query}` : ''}`;

/** The menu path that opens the active school's teacher chat page (`TeacherChatsRedirect`). */
export const TEACHER_CHATS_MENU_PATH = '/school/chats';

/**
 * a20 (leaders): `/schools/:schoolId/communication/chats?state=&q=&classId=&page=&thread=<id>&log=1`. A thread opens in a drawer (`?thread=`) after
 * the reason dialog; `?log=1` opens the school's access log (Principal). No route per thread: opening a chat is a recorded action, not a page load.
 */
export const chatOversightPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/communication/chats${query ? `?${query}` : ''}`;

/** The menu path that opens the active school's chat oversight (`ChatOversightRedirect`). */
export const CHAT_OVERSIGHT_MENU_PATH = '/school/chat-oversight';

/** a18 (parent): `/parent/chat?child=<studentId>&filter=unread` and `/parent/chat/:threadId`; "New message" is a dialog on the list (`?new=1`). */
export const PARENT_CHAT_PATH = '/parent/chat';
export const parentChatPath = (threadId?: string, query = ''): string => `${PARENT_CHAT_PATH}${threadId ? `/${threadId}` : ''}${query ? `?${query}` : ''}`;
