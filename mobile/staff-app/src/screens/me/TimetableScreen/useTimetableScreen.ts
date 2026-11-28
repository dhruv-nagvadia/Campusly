import { useEffect, useState } from 'react';

import { useGetWeekTimetableQuery } from '@/redux/api/timetable/timetableApi';
import { formatWeekday } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { DayChip } from './types';

export const useTimetableScreen = () => {
  const { data, isLoading, isError, error, refetch } = useGetWeekTimetableQuery();
  const [day, setDay] = useState<string | null>(null);

  useEffect(() => {
    if (data && !day) setDay(data.todayKey);
  }, [data, day]);

  const current = data?.days.find((d) => d.key === day) ?? data?.days[0];
  const chips: DayChip[] = (data?.days ?? []).map((d) => ({ key: d.key, label: d.key === data?.todayKey ? `${d.label} · Today` : d.label }));
  const classes = current?.periods.filter((p) => p.kind === 'class').length ?? 0;

  return {
    chips,
    day: current?.key ?? '',
    dateLabel: current ? formatWeekday(current.date) : '',
    periods: current?.periods ?? [],
    summary: `${classes} classes · ${(current?.periods.filter((p) => p.kind === 'free').length ?? 0)} free`,
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onDay: setDay,
  };
};
