import { useGetHomeQuery } from '@/redux/api/home/homeApi';
import type { HomeTarget, TimetableSlot } from '@/redux/api/home/types';
import { formatTime } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { useAppNavigation } from '@/navigation/useAppNavigation';
import { useAppSelector } from '@/redux/hooks';
import { greetingIn } from '@/utils/i18n';

import type { TimetableRow } from './types';

const toRows = (slots: TimetableSlot[], now: Date): TimetableRow[] => {
  const current = slots.findIndex((slot) => new Date(slot.startsAt) <= now && now < new Date(slot.endsAt));
  const next = current === -1 ? slots.findIndex((slot) => new Date(slot.startsAt) > now) : -1;
  return slots.map((slot, index) => ({
    id: slot.id,
    start: formatTime(slot.startsAt).replace(/ (am|pm)$/, ''),
    end: formatTime(slot.endsAt).replace(/ (am|pm)$/, ''),
    subject: slot.subject,
    detail: slot.detail,
    marker: index === current ? 'Now' : index === next ? 'Next' : null,
  }));
};

export const useHomeScreen = () => {
  const { navigation, openTab } = useAppNavigation();
  const language = useAppSelector((state) => state.ui.language);
  const role = useAppSelector((state) => state.session.user?.role);
  const { data, isLoading, isFetching, isError, error, refetch } = useGetHomeQuery();

  const open = (target: HomeTarget) => {
    // Teachers, the Principal and the cashier reach their own attendance from Home, not a tab.
    if (target === 'MyAttendance' && role !== 'driver') navigation.navigate('Punch');
    else if (target === 'AllNotices' || target === 'Timetable' || target === 'Leaves' || target === 'TripRoute') navigation.navigate(target);
    else openTab(target);
  };

  return {
    home: data,
    timetable: toRows(data?.timetable ?? [], new Date()),
    greeting: greetingIn(language),
    refreshing: isFetching && !isLoading,
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onOpenTarget: (target?: HomeTarget) => (target ? () => open(target) : undefined),
    onOpen: open,
    onOpenNotifications: () => navigation.navigate('Notifications'),
    onOpenProfile: () => openTab('More'),
    onOpenPunch: () => open('MyAttendance'),
    onFullWeek: () => navigation.navigate('Timetable'),
  };
};
