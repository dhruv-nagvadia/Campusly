import { useState } from 'react';

import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetResultsQuery } from '@/redux/api/results/resultsApi';
import { useGetStudentHomeQuery } from '@/redux/api/student/studentApi';
import { formatCountdown } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { ExamsTab } from './types';

export const useExamsScreen = () => {
  const { navigation } = useAppNavigation();
  const [tab, setTab] = useState<ExamsTab>('datesheet');
  const home = useGetStudentHomeQuery();
  const results = useGetResultsQuery();
  const active = tab === 'datesheet' ? home : results;

  return {
    tab,
    tabs: [
      { key: 'datesheet' as const, label: 'Date sheet' },
      { key: 'results' as const, label: 'Results', badge: (results.data ?? []).filter((r) => r.isNew).length },
    ],
    examName: home.data?.examName ?? '',
    dateSheet: (home.data?.dateSheet ?? []).map((entry) => ({ ...entry, countdown: formatCountdown(entry.startsAt) })),
    results: results.data ?? [],
    isLoading: active.isLoading,
    refreshing: active.isFetching && !active.isLoading,
    errorMessage: active.isError ? getErrorMessage(active.error) : null,
    onRefresh: active.refetch,
    onChangeTab: setTab,
    onOpenResult: (id: string) => navigation.navigate('ResultDetail', { id }),
  };
};
