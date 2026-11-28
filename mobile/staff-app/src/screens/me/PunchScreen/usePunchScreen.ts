import { useEffect, useState } from 'react';

import { useToast } from '@/hooks/useToast';
import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetMyAttendanceQuery, usePunchMutation } from '@/redux/api/me/meApi';
import type { DayStatus } from '@/redux/api/me/types';
import { useAppSelector } from '@/redux/hooks';
import { formatLongDay, formatTime, formatWeekday } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';
import type { ToneName } from '@/utils/types';

import type { RecentRow } from './types';

export const DAY_TONE: Record<DayStatus, { label: string; tone: ToneName }> = {
  present: { label: 'Present', tone: 'success' },
  late: { label: 'Late', tone: 'warning' },
  leave: { label: 'Leave', tone: 'info' },
  absent: { label: 'Absent', tone: 'danger' },
  holiday: { label: 'Holiday', tone: 'neutral' },
};

const CLOCK_TICK_MS = 1000;

export const usePunchScreen = () => {
  const toast = useToast();
  const { navigation, openTab } = useAppNavigation();
  const isDriver = useAppSelector((state) => state.session.user?.role === 'driver');
  const { data, isLoading, isFetching, isError, error, refetch } = useGetMyAttendanceQuery();
  const [punch, { isLoading: isPunching }] = usePunchMutation();
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const today = data?.today;
  const action = !today?.inAt ? 'in' : !today.outAt ? 'out' : 'done';

  const onPunch = async () => {
    try {
      const result = await punch().unwrap();
      toast(result.action === 'in' ? `Punched in at ${formatTime(result.at)}. Have a good day!` : `Punched out at ${formatTime(result.at)}. See you tomorrow.`);
    } catch (punchError) {
      toast(getErrorMessage(punchError), 'danger');
    }
  };

  const recent: RecentRow[] = (data?.recent ?? []).map((d) => ({
    date: d.date,
    label: formatWeekday(d.date),
    times: d.inAt ? `${formatTime(d.inAt)} – ${d.outAt ? formatTime(d.outAt) : '…'}` : '—',
    status: d.status,
  }));

  const time = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }).toUpperCase();

  return {
    attendance: data,
    clock: time,
    dateLabel: formatLongDay(now.toISOString()),
    action,
    punchLabel: action === 'in' ? 'Punch in' : action === 'out' ? 'Punch out' : 'Day complete',
    todayLine: today?.inAt ? `In ${formatTime(today.inAt)}${today.outAt ? ` · Out ${formatTime(today.outAt)}` : ''}` : 'Not punched in yet',
    recent,
    isPunching,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onPunch,
    onLeave: () => (isDriver ? openTab('Leave') : navigation.navigate('Leaves')),
  };
};
