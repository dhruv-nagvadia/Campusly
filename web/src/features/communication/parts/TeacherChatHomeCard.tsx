import { useGetTeacherChatUnreadQuery } from '@/api/endpoints/chat';
import { useAppSelector } from '@/app/hooks';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { teacherChatPath } from '../chatUi';
import { ChatHomeCardView } from './ChatHomeCardView';

/**
 * Flow 14a-4, screen a19: "Parent chats" on a Teacher's Home, the unread messages from parents, linking to the chat list. Teachers only; other staff roles have
 * no chat. Loading is a skeleton, a failure is one line with Try again, and when the school has switched chat off the card says so.
 */
export function TeacherChatHomeCard() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const schoolId = workspace?.kind === 'school' && workspace.roleKey === 'teacher' ? (workspace.school?.id ?? '') : '';
  const { data, isLoading, isError, refetch } = useGetTeacherChatUnreadQuery({ schoolId }, { skip: !schoolId });
  if (!schoolId) return null;
  return <ChatHomeCardView title="Parent chats" data={data} isLoading={isLoading} isError={isError} onRetry={() => void refetch()} to={teacherChatPath(schoolId)} />;
}
