import { useGetMessagesQuery } from '@/redux/api/messages/messagesApi';
import { useAppSelector } from '@/redux/hooks';
import { HOME_TAB, MORE_TAB, ROLE_TABS } from '@/navigation/tabConfig';
import type { TabName } from '@/navigation/types';
import { tabLabelIn } from '@/utils/i18n';

export const useMainTabs = () => {
  const role = useAppSelector((state) => state.session.user?.role ?? 'parent');
  const language = useAppSelector((state) => state.ui.language);
  const { data: messages } = useGetMessagesQuery(undefined, { skip: role !== 'parent' });

  const badges: Partial<Record<TabName, number>> = {
    Messages: messages?.unreadCirculars ?? 0,
  };

  return {
    role,
    tabs: [HOME_TAB, ...ROLE_TABS[role], MORE_TAB].map((tab) => ({ ...tab, label: tabLabelIn(language, tab.name) })),
    badgeFor: (name: TabName) => (badges[name] ? badges[name] : undefined),
  };
};
