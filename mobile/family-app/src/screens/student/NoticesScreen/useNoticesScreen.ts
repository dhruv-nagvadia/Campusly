import { useState } from 'react';

import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetMessagesQuery } from '@/redux/api/messages/messagesApi';
import { categoryStyle } from '@/utils/categoryStyle';
import { formatRelativeDay } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { NoticeListRow } from './types';

export const useNoticesScreen = () => {
  const { navigation } = useAppNavigation();
  const [search, setSearch] = useState('');
  const { data, isLoading, isFetching, isError, error, refetch } = useGetMessagesQuery();
  const query = search.trim().toLowerCase();

  const rows: NoticeListRow[] = (data?.circulars ?? [])
    .filter((item) => !query || `${item.title} ${item.preview}`.toLowerCase().includes(query))
    .map((item) => ({
      id: item.id,
      title: item.title,
      preview: item.preview,
      when: formatRelativeDay(item.sentAt),
      unread: !item.read,
      ...categoryStyle(item.category),
    }));

  return {
    rows,
    search,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onSearch: setSearch,
    onOpen: (id: string) => navigation.navigate('CircularDetail', { id }),
  };
};
