import { useLayoutEffect } from 'react';

import { useAppNavigation } from '@/navigation/useAppNavigation';
import {
  useGetNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from '@/redux/api/notifications/notificationsApi';
import type { NotificationKind, NotificationLink } from '@/redux/api/notifications/types';
import { daysFromToday, formatRelativeDay, formatTime } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';
import type { IconName, ToneName } from '@/utils/types';

import type { NotificationGroup, NotificationRow } from './types';

const KIND: Record<NotificationKind, { icon: IconName; tone: ToneName }> = {
  fees: { icon: 'wallet-outline', tone: 'warning' },
  homework: { icon: 'book-outline', tone: 'info' },
  circular: { icon: 'megaphone-outline', tone: 'purple' },
  bus: { icon: 'bus-outline', tone: 'success' },
  result: { icon: 'ribbon-outline', tone: 'warning' },
  pickup: { icon: 'hand-left-outline', tone: 'danger' },
  attendance: { icon: 'checkmark-circle-outline', tone: 'success' },
  chat: { icon: 'chatbubble-outline', tone: 'info' },
};

export const useNotificationsScreen = () => {
  const { navigation, openTab } = useAppNavigation();
  const { data, isLoading, isFetching, isError, error, refetch } = useGetNotificationsQuery();
  const [markRead] = useMarkNotificationReadMutation();
  const [markAllRead] = useMarkAllNotificationsReadMutation();
  const unread = (data ?? []).filter((n) => !n.read).length;

  useLayoutEffect(() => {
    navigation.setOptions({ title: unread > 0 ? `Notifications (${unread})` : 'Notifications' });
  }, [navigation, unread]);

  const rows: NotificationRow[] = (data ?? []).map((n) => ({
    id: n.id,
    title: n.title,
    body: n.body,
    when: formatTime(n.at),
    read: n.read,
    link: n.link,
    ...KIND[n.kind],
  }));

  const groups = rows.reduce<NotificationGroup[]>((list, row, index) => {
    const at = (data ?? [])[index].at;
    const label = daysFromToday(at) >= -1 ? formatRelativeDay(at) : 'Earlier';
    const last = list[list.length - 1];
    if (last?.label === label) last.rows.push(row);
    else list.push({ key: label, label, rows: [row] });
    return list;
  }, []);

  const open = (link: NotificationLink | null) => {
    if (!link) return;
    if (link.screen === 'Fees') openTab('Fees');
    else if (link.screen === 'BusTracking' || link.screen === 'Attendance') navigation.navigate(link.screen);
    else if (link.id) navigation.navigate(link.screen, { id: link.id });
  };

  return {
    groups,
    unread,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onMarkAll: () => markAllRead(),
    onOpen: (row: NotificationRow) => {
      if (!row.read) markRead(row.id);
      open(row.link);
    },
  };
};
