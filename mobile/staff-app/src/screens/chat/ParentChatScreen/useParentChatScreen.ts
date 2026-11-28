import { useState } from 'react';

import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetChatThreadsQuery } from '@/redux/api/chat/chatApi';
import { formatRelativeDay, formatTime, daysFromToday } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { ThreadRow } from './types';

export const useParentChatScreen = () => {
  const { navigation } = useAppNavigation();
  const [search, setSearch] = useState('');
  const { data, isLoading, isFetching, isError, error, refetch } = useGetChatThreadsQuery(undefined, { pollingInterval: 5000 });
  const q = search.trim().toLowerCase();

  const rows: ThreadRow[] = (data ?? [])
    .filter((t) => !q || `${t.parentName} ${t.studentLabel}`.toLowerCase().includes(q))
    .map((t) => ({
      id: t.id,
      parentName: t.parentName,
      initials: t.initials,
      studentLabel: t.studentLabel,
      lastMessage: t.lastMessage,
      when: daysFromToday(t.lastAt) === 0 ? formatTime(t.lastAt) : formatRelativeDay(t.lastAt),
      unread: t.unread,
    }));

  return {
    rows,
    search,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onSearch: setSearch,
    onOpen: (id: string) => navigation.navigate('ChatThread', { id }),
  };
};
