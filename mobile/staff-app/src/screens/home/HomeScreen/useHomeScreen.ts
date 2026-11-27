import { useNavigation } from '@react-navigation/native';

import { useGetHomeQuery } from '@/redux/api/home/homeApi';
import type { HomeTarget, TimetableSlot } from '@/redux/api/home/types';
import { formatTime } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';
import { greetingFor } from '@/utils/greeting';
import { showComingSoon } from '@/utils/showComingSoon';

import type { HomeNavigation, TimetableRow } from './types';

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
  const navigation = useNavigation<HomeNavigation>();
  const { data, isLoading, isError, error, refetch } = useGetHomeQuery();

  const open = (target: HomeTarget) => navigation.navigate(target);

  return {
    home: data,
    timetable: toRows(data?.timetable ?? [], new Date()),
    greeting: greetingFor(),
    isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRetry: refetch,
    onOpenTarget: (target?: HomeTarget) => (target ? () => open(target) : undefined),
    onOpenNotifications: () => showComingSoon('Notifications'),
    onOpenProfile: () => navigation.navigate('More'),
    onFullWeek: () => showComingSoon('Weekly timetable'),
  };
};
