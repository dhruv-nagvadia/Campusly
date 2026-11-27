import { useGetMessagesQuery } from '@/redux/api/messages/messagesApi';
import { useAppSelector } from '@/redux/hooks';
import { HOME_TAB, MORE_TAB, ROLE_TABS } from '@/navigation/tabConfig';
import type { TabName } from '@/navigation/types';

export const useMainTabs = () => {
  const role = useAppSelector((state) => state.session.user?.role ?? 'parent');
  const { data: messages } = useGetMessagesQuery(undefined, { skip: role !== 'parent' });

  const badges: Partial<Record<TabName, number>> = {
    Messages: messages?.unreadCirculars ?? 0,
  };

  return {
    tabs: [HOME_TAB, ...ROLE_TABS[role], MORE_TAB],
    badgeFor: (name: TabName) => (badges[name] ? badges[name] : undefined),
  };
};
