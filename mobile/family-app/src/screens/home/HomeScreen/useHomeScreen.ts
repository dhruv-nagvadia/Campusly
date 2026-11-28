import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useGetHomeQuery } from '@/redux/api/home/homeApi';
import type { HomeTarget } from '@/redux/api/home/types';
import { useGetResultsQuery } from '@/redux/api/results/resultsApi';
import { formatDate, formatDayTime } from '@/utils/formatDate';
import { formatRupees } from '@/utils/formatRupees';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { useAppSelector } from '@/redux/hooks';
import { greetingIn } from '@/utils/i18n';

import type { QuickActionItem, UpcomingRow } from './types';

/** Bus position changes every few seconds in the demo. */
const BUS_REFRESH_MS = 15000;

export const useHomeScreen = () => {
  const { navigation, openTab } = useAppNavigation();
  const language = useAppSelector((state) => state.ui.language);
  const { data, isLoading, isFetching, isError, error, refetch } = useGetHomeQuery(undefined, { pollingInterval: BUS_REFRESH_MS });
  const results = useGetResultsQuery();
  const newResults = (results.data ?? []).filter((result) => result.isNew).length;

  const open = (target: HomeTarget) => {
    if (target === 'Fees' || target === 'Diary' || target === 'Messages') openTab(target);
    else navigation.navigate(target);
  };

  const quickActions: QuickActionItem[] = [
    { id: 'bus', label: 'School bus', icon: 'bus-outline', tone: 'success', target: 'BusTracking', badge: 0 },
    { id: 'results', label: 'Results', icon: 'ribbon-outline', tone: 'warning', target: 'Results', badge: newResults },
    { id: 'attendance', label: 'Attendance', icon: 'calendar-outline', tone: 'info', target: 'Attendance', badge: 0 },
    { id: 'calendar', label: 'Calendar', icon: 'today-outline', tone: 'purple', target: 'Calendar', badge: 0 },
  ];

  const upcoming: UpcomingRow[] = (data?.upcoming ?? []).map((event) => ({
    id: event.id,
    title: event.title,
    startsAt: event.startsAt,
    when: formatDayTime(event.startsAt),
  }));

  return {
    home: data,
    greeting: greetingIn(language),
    feesAmount: data?.feesDue ? formatRupees(data.feesDue.amount) : '',
    feesLine: data?.feesDue ? `${data.feesDue.title} · due ${formatDate(data.feesDue.dueDate)}` : '',
    quickActions,
    upcoming,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onOpen: open,
    onOpenCard: (target?: HomeTarget) => (target ? () => open(target) : undefined),
    onPayFees: () => openTab('Fees'),
    onOpenPickup: () => data?.pickup && navigation.navigate('Pickup', { id: data.pickup.id }),
    onOpenChild: () => navigation.navigate('ChildProfile'),
    onOpenNotifications: () => navigation.navigate('Notifications'),
    onOpenProfile: () => openTab('More'),
    onOpenCalendar: () => navigation.navigate('Calendar'),
  };
};
