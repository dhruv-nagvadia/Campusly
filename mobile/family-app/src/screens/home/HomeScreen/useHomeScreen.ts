import { useNavigation } from '@react-navigation/native';

import { useGetHomeQuery } from '@/redux/api/home/homeApi';
import type { HomeCardTarget } from '@/redux/api/home/types';
import { formatDayOfMonth, formatMonthTag, formatTime, formatWeekday } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { greetingFor } from '@/utils/greeting';
import { showComingSoon } from '@/utils/showComingSoon';

import type { HomeNavigation, UpcomingRow } from './types';

export const useHomeScreen = () => {
  const navigation = useNavigation<HomeNavigation>();
  const { data, isLoading, isError, error, refetch } = useGetHomeQuery();

  const upcoming: UpcomingRow[] = (data?.upcoming ?? []).map((event) => ({
    id: event.id,
    title: event.title,
    monthTag: formatMonthTag(event.startsAt),
    day: formatDayOfMonth(event.startsAt),
    when: `${formatWeekday(event.startsAt)} · ${formatTime(event.startsAt)}`,
  }));

  const openTab = (target: HomeCardTarget) => navigation.navigate(target);

  return {
    home: data,
    upcoming,
    greeting: greetingFor(),
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onOpenCard: (target?: HomeCardTarget) => (target ? () => openTab(target) : undefined),
    onOpenNotifications: () => navigation.navigate('Messages'),
    onOpenProfile: () => navigation.navigate('More'),
    onSeeAllEvents: () => showComingSoon('School calendar'),
    onOpenEvent: () => showComingSoon('Event details'),
  };
};
