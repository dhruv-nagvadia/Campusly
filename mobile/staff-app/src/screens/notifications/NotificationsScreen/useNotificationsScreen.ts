import { useLayoutEffect } from 'react';

import { useAppNavigation } from '@/navigation/useAppNavigation';
import {
  useGetNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from '@/redux/api/notifications/notificationsApi';
import type { NotificationTarget } from '@/redux/api/notifications/types';
import { useAppSelector } from '@/redux/hooks';
import { daysFromToday, formatRelativeDay, formatTime } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { NotificationGroup, NotificationRow } from './types';

export const useNotificationsScreen = () => {
  const { navigation, openTab } = useAppNavigation();
  const role = useAppSelector((state) => state.session.user?.role);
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
    icon: n.icon,
    tone: n.tone,
    link: n.target,
  }));

  const groups = rows.reduce<NotificationGroup[]>((list, row, index) => {
    const at = (data ?? [])[index].at;
    const label = daysFromToday(at) >= -1 ? formatRelativeDay(at) : 'Earlier';
    const last = list[list.length - 1];
    if (last?.label === label) last.rows.push(row);
    else list.push({ key: label, label, rows: [row] });
    return list;
  }, []);

  /** Tabs this role has open directly; the rest open as pushed screens. */
  const open = (target: NotificationTarget | null) => {
    if (!target) return;
    if (target === 'Leave' && role !== 'driver') navigation.navigate('Leaves');
    else if (target === 'Notices' && role !== 'driver') navigation.navigate('AllNotices');
    else openTab(target);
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
      if (!row.read) markRead({ id: row.id });
      open(row.link);
    },
  };
};
