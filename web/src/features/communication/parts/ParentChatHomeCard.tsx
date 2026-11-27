import { useGetParentChatUnreadQuery } from '@/api/endpoints/chat';
import { useAppSelector } from '@/app/hooks';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { PARENT_CHAT_PATH } from '../chatUi';
import { ChatHomeCardView } from './ChatHomeCardView';

/**
 * Flow 14a-4, screen a18: "Chat (n)" on a Parent's Home, the unread messages from teachers, linking to the chat list. Loading is a skeleton, a failure is
 * one line with Try again, and when the school has switched chat off the card says so (the chats stay readable).
 */
export function ParentChatHomeCard() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const isParent = workspace?.kind === 'parent';
  const { data, isLoading, isError, refetch } = useGetParentChatUnreadQuery(undefined, { skip: !isParent });
  if (!isParent) return null;
  return <ChatHomeCardView title={`Chat (${data?.unread ?? 0})`} data={data} isLoading={isLoading} isError={isError} onRetry={() => void refetch()} to={PARENT_CHAT_PATH} />;
}
