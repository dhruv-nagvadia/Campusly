import { useState } from 'react';

import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetMessagesQuery, useMarkCircularReadMutation } from '@/redux/api/messages/messagesApi';
import { categoryStyle } from '@/utils/categoryStyle';
import { formatRelativeDay } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { CircularRow, MessagesTab, ThreadRow } from './types';

export const useMessagesScreen = () => {
  const { navigation } = useAppNavigation();
  const [tab, setTab] = useState<MessagesTab>('circulars');
  const [search, setSearch] = useState('');
  const { data, isLoading, isFetching, isError, error, refetch } = useGetMessagesQuery();
  const [markCircularRead] = useMarkCircularReadMutation();

  const query = search.trim().toLowerCase();
  const circulars: CircularRow[] = (data?.circulars ?? [])
    .filter((item) => !query || `${item.title} ${item.preview}`.toLowerCase().includes(query))
    .map((item) => ({
      id: item.id,
      title: item.title,
      preview: item.preview,
      date: formatRelativeDay(item.sentAt),
      unread: !item.read,
      icon: categoryStyle(item.category).icon,
      tag: item.tag,
    }));

  const threads: ThreadRow[] = (data?.threads ?? []).map((thread) => ({
    id: thread.id,
    teacherName: thread.teacherName,
    initials: thread.initials,
    roleLabel: thread.roleLabel,
    lastMessage: thread.lastMessage,
    time: formatRelativeDay(thread.lastAt),
    unread: thread.unread,
    replyWindow: thread.replyWindow,
  }));

  const onOpenCircular = (row: CircularRow) => {
    if (row.unread) markCircularRead({ id: row.id });
    navigation.navigate('CircularDetail', { id: row.id });
  };

  return {
    tab,
    tabs: [
      { key: 'circulars' as const, label: 'Circulars', badge: data?.unreadCirculars ?? 0 },
      { key: 'chat' as const, label: 'Chat', badge: threads.reduce((sum, thread) => sum + thread.unread, 0) },
    ],
    search,
    circulars,
    threads,
    noResults: query.length > 0 && circulars.length === 0,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onChangeTab: setTab,
    onSearch: setSearch,
    onOpenCircular,
    onOpenThread: (id: string) => navigation.navigate('ChatThread', { id }),
  };
};
