import { House, Menu, type LucideIcon } from 'lucide-react';
import type { WorkspaceDto } from '@/api/dto/auth';
import { isPlanned, navFor, type NavItem } from '@/app/navigation';
import { menuHref } from '@/app/schoolPaths';
import { FAMILY_TABS } from '../family/familyTabs';
import { STAFF_TABS } from '../staff/staffTabs';

export interface AppTab {
  label: string;
  to: string;
  icon: LucideIcon;
  /** The menu item behind the tab, for the Approvals and Chat counts. */
  item?: NavItem;
}

export const MORE_PATH = '/app/more';
const TABS_BETWEEN = 3;

/** Every built menu item of the workspace (the role's full menu, in order), with its real address. */
export function appItems(workspace: WorkspaceDto | null): NavItem[] {
  const seen = new Set<string>();
  return navFor(workspace)
    .flatMap((g) => g.items)
    .filter((i) => !isPlanned(i) && i.to !== '/home')
    .map((i) => ({ ...i, to: menuHref(i.to, workspace?.school, workspace?.roleKey) }))
    .filter((i) => (seen.has(i.to) ? false : (seen.add(i.to), true)));
}

/**
 * The bottom tabs: Home, the three most used items of the role (from the role's list in familyTabs or staffTabs,
 * then the first items of the menu), More. Nothing is hard-coded per screen: the menu of the role decides.
 */
export function appTabs(workspace: WorkspaceDto | null): AppTab[] {
  const items = appItems(workspace);
  const wanted = (workspace && ({ ...FAMILY_TABS, ...STAFF_TABS }[workspace.roleKey] ?? [])) || [];
  const picked: NavItem[] = [];
  for (const label of wanted) {
    const found = items.find((i) => i.label === label);
    if (found && picked.length < TABS_BETWEEN) picked.push(found);
  }
  for (const i of items) if (picked.length < TABS_BETWEEN && !picked.includes(i)) picked.push(i);
  return [
    { label: 'Home', to: '/home', icon: House },
    ...picked.map((i) => ({ label: shortLabel(i.label), to: i.to, icon: i.icon, item: i })),
    { label: 'More', to: MORE_PATH, icon: Menu },
  ];
}

/** Tab labels stay one short word or two ("Chat with parents" → "Chat"). */
function shortLabel(label: string): string {
  const short: Record<string, string> = {
    'Chat with parents': 'Chat',
    'Student attendance': 'Attendance',
    'Collect fees': 'Collect',
    'My attendance': 'Punch',
    'Staff attendance': 'Staff',
    'Leave requests': 'Leave',
  };
  return short[label] ?? label;
}

/** The tab of the page you are on: the longest tab address that is this page or above it; More for any other page. */
export function currentTab(tabs: AppTab[], pathname: string): string {
  let best: AppTab | null = null;
  let bestLength = 0;
  for (const t of tabs) {
    const path = t.to.split('?')[0] ?? t.to;
    const fits = pathname === path || (path !== '/' && pathname.startsWith(`${path}/`));
    if (fits && path.length > bestLength) {
      best = t;
      bestLength = path.length;
    }
  }
  return best?.to ?? MORE_PATH;
}
