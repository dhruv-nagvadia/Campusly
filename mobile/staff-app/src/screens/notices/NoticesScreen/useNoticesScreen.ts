import { useState } from 'react';

import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetNoticesQuery } from '@/redux/api/notices/noticesApi';
import { formatRelativeDay } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { noticeStyle } from '@/utils/noticeStyle';

import type { NoticeRow } from './types';

export const useNoticesScreen = () => {
  const { navigation } = useAppNavigation();
  const [search, setSearch] = useState('');
  const { data, isLoading, isFetching, isError, error, refetch } = useGetNoticesQuery();
  const q = search.trim().toLowerCase();

  const rows: NoticeRow[] = (data ?? [])
    .filter((n) => !q || `${n.title} ${n.body}`.toLowerCase().includes(q))
    .map((n) => ({
      id: n.id,
      title: n.title,
      preview: n.body,
      meta: `${n.postedBy} · ${formatRelativeDay(n.postedAt)}`,
      unread: !n.read,
      important: n.important,
      icon: noticeStyle(n.category).icon,
      tone: noticeStyle(n.category).tone,
    }));

  return {
    rows,
    search,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onSearch: setSearch,
    onOpen: (id: string) => navigation.navigate('NoticeDetail', { id }),
  };
};
