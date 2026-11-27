import type { FamilyRole } from '@/redux/api/auth/types';
import type { TabItem, TabName } from '@/navigation/types';

export const HOME_TAB: TabItem = { name: 'Home', label: 'Home', icon: 'home-outline', activeIcon: 'home' };
export const MORE_TAB: TabItem = { name: 'More', label: 'More', icon: 'menu-outline', activeIcon: 'menu' };

/** Same middle tabs as the web demo app (web/src/apps/family/familyTabs.ts). */
export const ROLE_TABS: Record<FamilyRole, TabItem[]> = {
  parent: [
    { name: 'Fees', label: 'Fees', icon: 'wallet-outline', activeIcon: 'wallet' },
    { name: 'Diary', label: 'Diary', icon: 'book-outline', activeIcon: 'book' },
    { name: 'Messages', label: 'Messages', icon: 'chatbubble-outline', activeIcon: 'chatbubble' },
  ],
  student: [
    { name: 'Exams', label: 'Exams', icon: 'document-text-outline', activeIcon: 'document-text' },
    { name: 'Notices', label: 'Notices', icon: 'megaphone-outline', activeIcon: 'megaphone' },
    { name: 'Homework', label: 'Homework', icon: 'create-outline', activeIcon: 'create' },
  ],
};

/** Tabs whose screen draws its own top area (no header bar). */
export const HEADERLESS_TABS: TabName[] = ['Home'];

const ALL_TABS: TabItem[] = [HOME_TAB, ...Object.values(ROLE_TABS).flat(), MORE_TAB];

export const tabLabel = (name: TabName): string => ALL_TABS.find((tab) => tab.name === name)?.label ?? name;
