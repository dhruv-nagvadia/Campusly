import { useState } from 'react';

import { useGetAttendanceMonthQuery } from '@/redux/api/attendance/attendanceApi';
import { formatWeekday } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { CalendarCell, MarkedDay } from './types';

const pad = (n: number) => String(n).padStart(2, '0');
const monthKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
const shift = (key: string, by: number) => {
  const [y, m] = key.split('-').map(Number);
  return monthKey(new Date(y, m - 1 + by, 1));
};

/** Monday-first weeks. */
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const FIRST_MONTH = '2026-06';

export const useAttendanceScreen = () => {
  const [month, setMonth] = useState(monthKey(new Date()));
  const { data, isLoading, isFetching, isError, error, refetch } = useGetAttendanceMonthQuery(month);
  const todayKey = new Date().toDateString();

  const cells: CalendarCell[] = [];
  if (data) {
    const first = new Date(data.days[0].date);
    const leading = (first.getDay() + 6) % 7;
    for (let i = 0; i < leading; i += 1) cells.push({ key: `lead${i}`, day: null, status: null, isToday: false });
    data.days.forEach((day) => {
      const date = new Date(day.date);
      cells.push({ key: day.date, day: date.getDate(), status: day.status, isToday: date.toDateString() === todayKey });
    });
  }

  const marked: MarkedDay[] = (data?.days ?? [])
    .filter((day) => day.status === 'absent' || day.status === 'late' || day.status === 'holiday')
    .map((day) => ({ date: day.date, label: formatWeekday(day.date), status: day.status, note: day.note ?? '' }));

  return {
    attendance: data,
    weekdays: WEEKDAYS,
    cells,
    marked,
    canGoBack: month > FIRST_MONTH,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onPrev: () => setMonth((current) => shift(current, -1)),
    onNext: () => setMonth((current) => shift(current, 1)),
  };
};
