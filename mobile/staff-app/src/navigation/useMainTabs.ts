import { useGetBadgesQuery } from '@/redux/api/badges/badgesApi';
import { useAppSelector } from '@/redux/hooks';
import { HOME_TAB, MORE_TAB, ROLE_TABS, TAB_TITLES } from '@/navigation/tabConfig';
import type { TabName } from '@/navigation/types';

export const useMainTabs = () => {
  const role = useAppSelector((state) => state.session.user?.role ?? 'teacher');
  const { data: badges } = useGetBadgesQuery();

  return {
    tabs: [HOME_TAB, ...ROLE_TABS[role], MORE_TAB],
    titleFor: (name: TabName, label: string) => TAB_TITLES[name] ?? label,
    badgeFor: (name: TabName) => {
      const count = badges?.[name as keyof typeof badges];
      return count ? count : undefined;
    },
  };
};
