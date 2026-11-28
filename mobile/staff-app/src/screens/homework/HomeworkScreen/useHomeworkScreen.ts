import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetHomeworkQuery } from '@/redux/api/homework/homeworkApi';
import { daysFromToday, formatWeekday } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { HomeworkRow } from './types';

const dueLabel = (iso: string) => {
  const diff = daysFromToday(iso);
  if (diff < 0) return { due: `Was due ${formatWeekday(iso)}`, dueTone: 'neutral' as const };
  if (diff === 0) return { due: 'Due today', dueTone: 'warning' as const };
  if (diff === 1) return { due: 'Due tomorrow', dueTone: 'warning' as const };
  return { due: `Due ${formatWeekday(iso)}`, dueTone: 'info' as const };
};

export const useHomeworkScreen = () => {
  const { navigation } = useAppNavigation();
  const { data, isLoading, isFetching, isError, error, refetch } = useGetHomeworkQuery();

  const rows: HomeworkRow[] = (data ?? []).map((item) => ({
    id: item.id,
    classSubject: `${item.classLabel.replace('Class ', '')} · ${item.subject}`,
    title: item.title,
    ...dueLabel(item.dueDate),
    progress: item.total === 0 ? 0 : item.submitted / item.total,
    progressLabel: `${item.submitted} of ${item.total} submitted`,
    checkedLabel: `${item.checked} checked`,
    allChecked: item.checked === item.total,
  }));
  const toCheck = (data ?? []).reduce((sum, item) => sum + (item.submitted - item.checked), 0);

  return {
    rows,
    toCheck,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onGive: () => navigation.navigate('GiveHomework'),
    onOpen: (id: string) => navigation.navigate('HomeworkDetail', { id }),
  };
};
