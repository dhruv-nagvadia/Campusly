import { useToast } from '@/hooks/useToast';
import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetSchoolAttendanceQuery } from '@/redux/api/schoolAttendance/schoolAttendanceApi';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { ClassRow } from './types';

export const useStudentAttendanceScreen = () => {
  const toast = useToast();
  const { navigation } = useAppNavigation();
  const { data, isLoading, isFetching, isError, error, refetch } = useGetSchoolAttendanceQuery();

  const rows: ClassRow[] = (data?.classes ?? []).map((c) => ({
    id: c.id,
    classLabel: c.classLabel,
    teacher: c.teacher,
    marked: c.marked,
    ratio: c.total ? c.present / c.total : 0,
    line: c.marked ? `${c.present} / ${c.total} present` : 'Not marked yet',
    absent: c.marked ? c.total - c.present : 0,
  }));

  return {
    summary: data,
    percent: data && data.total ? Math.round((data.present / data.total) * 1000) / 10 : 0,
    rows,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onOpenClass: (id: string) => navigation.navigate('ClassAbsentees', { id }),
    onRemind: () => toast(`Reminder sent to ${data?.notMarked ?? 0} class teachers`, 'info'),
  };
};
