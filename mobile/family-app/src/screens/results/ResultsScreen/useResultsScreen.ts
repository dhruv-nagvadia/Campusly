import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetResultsQuery } from '@/redux/api/results/resultsApi';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { ResultsTrendBar } from './types';

export const useResultsScreen = () => {
  const { navigation } = useAppNavigation();
  const { data, isLoading, isFetching, isError, error, refetch } = useGetResultsQuery();
  const trend: ResultsTrendBar[] = [...(data ?? [])].reverse().map((r) => ({ id: r.id, label: r.title, percent: r.percent }));

  return {
    results: data ?? [],
    trend,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onOpen: (id: string) => navigation.navigate('ResultDetail', { id }),
  };
};
