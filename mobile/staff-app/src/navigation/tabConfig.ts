import type { StaffRole } from '@/redux/api/auth/types';
import type { TabItem, TabName } from '@/navigation/types';

export const HOME_TAB: TabItem = { name: 'Home', label: 'Home', icon: 'home-outline', activeIcon: 'home' };
export const MORE_TAB: TabItem = { name: 'More', label: 'More', icon: 'menu-outline', activeIcon: 'menu' };

/** Same middle tabs as the web demo app (web/src/apps/staff/staffTabs.ts). */
export const ROLE_TABS: Record<StaffRole, TabItem[]> = {
  principal: [
    { name: 'Approvals', label: 'Approvals', icon: 'checkmark-done-circle-outline', activeIcon: 'checkmark-done-circle' },
    { name: 'StudentAttendance', label: 'Attendance', icon: 'people-outline', activeIcon: 'people' },
    { name: 'Collection', label: 'Collection', icon: 'cash-outline', activeIcon: 'cash' },
  ],
  teacher: [
    { name: 'Attendance', label: 'Attendance', icon: 'people-outline', activeIcon: 'people' },
    { name: 'Homework', label: 'Homework', icon: 'create-outline', activeIcon: 'create' },
    { name: 'ParentChat', label: 'Chat', icon: 'chatbubble-outline', activeIcon: 'chatbubble' },
  ],
  cashier: [
    { name: 'CollectFees', label: 'Collect', icon: 'wallet-outline', activeIcon: 'wallet' },
    { name: 'Collection', label: 'Collection', icon: 'cash-outline', activeIcon: 'cash' },
    { name: 'Receipts', label: 'Receipts', icon: 'receipt-outline', activeIcon: 'receipt' },
  ],
  driver: [
    { name: 'Trip', label: 'Trip', icon: 'bus-outline', activeIcon: 'bus' },
    { name: 'MyAttendance', label: 'Attendance', icon: 'finger-print-outline', activeIcon: 'finger-print' },
    { name: 'Leave', label: 'Leave', icon: 'calendar-outline', activeIcon: 'calendar' },
  ],
};

/** Screen titles where the tab label is too short. */
export const TAB_TITLES: Partial<Record<TabName, string>> = {
  CollectFees: 'Collect fees',
  StudentAttendance: 'School attendance',
  ParentChat: 'Chat with parents',
  MyAttendance: 'My attendance',
  Trip: 'Today’s trip',
};

/** Tabs whose screen draws its own top area (no header bar). */
export const HEADERLESS_TABS: TabName[] = ['Home'];
