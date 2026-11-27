import { Building2, ChevronDown, Lock, Menu, Moon, PanelLeftClose, PanelLeftOpen, Search, Sun } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { isPlanned, navFor, type NavGroup, type NavItem } from '@/app/navigation';
import { menuHref, schoolPath } from '@/app/schoolPaths';
import type { SetupDto } from '@/api/dto/setup';
import { useGetApprovalSummaryQuery } from '@/api/endpoints/approvals';
import { useGetParentChatUnreadQuery, useGetTeacherChatUnreadQuery } from '@/api/endpoints/chat';
import { useGetSchoolSetupQuery } from '@/api/endpoints/setup';
import { selectActiveWorkspace, selectSession } from '@/features/session/sessionSlice';
import { sidebarToggled, themeSet } from '@/features/ui/uiSlice';
import { YearSwitcher } from '@/features/academic/parts/YearSwitcher';
import { IconButton } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useMediaQuery } from '@/lib/hooks';
import { AppFrame } from '@/apps/shared/AppFrame';
import { insideFrame } from '@/apps/shared/appMode';
import { PhoneStage } from '@/apps/shared/PhoneStage';
import { AccountMenu } from './AccountMenu';
import { Logo } from './Logo';
import { StorageFullNotice } from './StorageFullNotice';
import styles from './AppShell.module.css';

/**
 * Signed-in layout: Sidebar (264, or 72 collapsed) + Top bar (64) + content area. The sidebar menu
 * comes from app/navigation.ts for the active workspace; nothing in the shell is role-specific code.
 */
export function AppShell({ children }: { children?: ReactNode }) {
  const appMode = useAppSelector((s) => s.ui.appMode);
  const wide = useMediaQuery('(min-width: 640px)');
  // The demo phone apps: the same pages with bottom tabs; on a laptop they are shown inside a phone frame.
  if (appMode) return wide && !insideFrame() ? <PhoneStage mode={appMode} /> : <AppFrame mode={appMode}>{children}</AppFrame>;
  return <WebShell>{children}</WebShell>;
}

/** The web app layout with the sidebar. */
function WebShell({ children }: { children?: ReactNode }) {
  const session = useAppSelector(selectSession);
  const workspace = useAppSelector(selectActiveWorkspace);
  const collapsed = useAppSelector((s) => s.ui.sidebarCollapsed);
  const theme = useAppSelector((s) => s.ui.theme);
  const dispatch = useAppDispatch();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setMobileOpen(false), [location.pathname]);

  const groups = navFor(workspace);
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  // The one item of the page you are on (menu paths like "/school/students" are read as the school's real page).
  const resolve = (to: string) => (workspace?.school ? schoolPath(to, workspace.school.id, workspace.roleKey) : null);
  const current = currentItem(groups, location.pathname, resolve);
  // Links go straight to the school's page (no redirect step), so the item is marked the moment it is clicked.
  const hrefOf = (to: string) => menuHref(to, workspace?.school, workspace?.roleKey);
  const activeGroup = current?.group ?? groups[0]?.label ?? '';
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set(readOpenGroups()));
  // The group of the page you are on always opens (on first load and when you move to a page of another group).
  useEffect(() => {
    if (!activeGroup) return;
    setOpenGroups((prev) => (prev.has(activeGroup) ? prev : new Set([...prev, activeGroup])));
  }, [activeGroup]);
  useEffect(() => writeOpenGroups([...openGroups]), [openGroups]);
  // The marked item scrolls into view in the sidebar, also when its group sits far down the menu.
  const navRef = useRef<HTMLElement>(null);
  const currentKey = current?.key;
  useEffect(() => {
    const frame = requestAnimationFrame(() => navRef.current?.querySelector('a[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [currentKey]);
  const toggleGroup = (label: string) =>
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  // Ctrl+K or Cmd+K jumps to the menu search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMobileOpen(true);
        search.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  const shown = useMemo(() => filterGroups(groups, query), [groups, query]);
  const searching = query.trim().length > 0;
  // Flow 8: only menus that carry setup items read the checklist (the sidebar marks follow it exactly).
  const hasSetupItems = groups.some((g) => g.items.some((i) => i.step || i.isChecklist));
  const schoolId = workspace?.school?.id ?? '';
  const setup = useGetSchoolSetupQuery(schoolId, { skip: !hasSetupItems || !schoolId }).data;

  const hasApprovals = groups.some((g) => g.items.some((i) => i.isApprovals));
  const waiting = useGetApprovalSummaryQuery(undefined, { skip: !hasApprovals }).data?.forYou ?? 0;

  // Flow 14a-4: unread chat messages on the Chat item (parent) and the Chat with parents item (teacher).
  const hasChat = groups.some((g) => g.items.some((i) => i.isChat));
  const parentChat = useGetParentChatUnreadQuery(undefined, { skip: !hasChat || workspace?.kind !== 'parent' }).data;
  const teacherChat = useGetTeacherChatUnreadQuery({ schoolId }, { skip: !hasChat || workspace?.kind === 'parent' || !schoolId }).data;
  const chatUnread = (workspace?.kind === 'parent' ? parentChat : teacherChat)?.unread ?? 0;

  if (!session) return null;
  const context = workspace?.school ? `${workspace.organization.name} · ${workspace.school.name}` : (workspace?.organization.name ?? '');

  return (
    <div className={cn(styles.shell, collapsed && styles.collapsed)}>
      <aside className={cn(styles.sidebar, mobileOpen && styles.open)} aria-label="Sidebar">
        <div className={styles.brand}>
          <Logo showWordmark={!collapsed} />
        </div>
        {!collapsed && (
          <div className={styles.searchWrap}>
            <label className={styles.search}>
              <Search size={16} aria-hidden="true" />
              <span className="sr-only">Search menu</span>
              <input
                ref={search}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
                placeholder="Search menu"
                className={styles.searchInput}
              />
              <kbd className={styles.kbd} aria-hidden="true">
                {IS_MAC ? '⌘K' : 'Ctrl K'}
              </kbd>
            </label>
          </div>
        )}
        <nav ref={navRef} className={styles.nav} aria-label="Main">
          {searching && shown.length === 0 && <p className={styles.noMatch}>No menu item matches.</p>}
          {shown.map((g) => {
            const open = collapsed || searching || openGroups.has(g.label);
            const groupId = `nav-${g.label.toLowerCase().replace(/[^a-z]+/g, '-')}`;
            return (
              <div key={g.label} className={styles.group}>
                {!collapsed && (
                  <h2 className={styles.groupHeading}>
                    <button type="button" className={styles.groupLabel} aria-expanded={open} aria-controls={groupId} onClick={() => toggleGroup(g.label)} disabled={searching}>
                      <span>{g.label}</span>
                      <ChevronDown size={16} aria-hidden="true" className={cn(styles.chevron, open && styles.chevronOpen)} />
                    </button>
                  </h2>
                )}
                <ul className={styles.list} id={groupId} hidden={!open}>
                  {g.items.map((i) => {
                    const mark =
                      i.isApprovals && waiting > 0
                        ? ({ kind: 'text', text: String(waiting), hint: `${waiting} waiting for you`, urgent: true } as const)
                        : i.isChat && chatUnread > 0
                          ? ({ kind: 'text', text: String(chatUnread), hint: `${chatUnread} unread ${chatUnread === 1 ? 'message' : 'messages'}`, urgent: true } as const)
                          : setupMark(i, setup);
                    return (
                      <li key={`${g.label}-${i.label}`}>
                        <Link
                          to={hrefOf(i.to)}
                          aria-current={current?.key === navKey(g, i) ? 'page' : undefined}
                          className={cn(styles.link, current?.key === navKey(g, i) && styles.active, isPlanned(i) && styles.planned)}
                          title={mark?.hint ? `${i.label}. ${mark.hint}` : collapsed ? i.label : undefined}
                        >
                          <i.icon size={18} aria-hidden="true" className={styles.icon} />
                          {!collapsed && <span className={styles.label}>{i.label}</span>}
                          {!collapsed && mark?.kind === 'text' && (
                            <span className={cn(styles.mark, 'urgent' in mark && mark.urgent && styles.markUrgent)} aria-label={mark.hint}>
                              {mark.text}
                            </span>
                          )}
                          {!collapsed && mark?.kind === 'lock' && <Lock size={14} aria-label={mark.hint} className={styles.lockMark} />}
                          {!collapsed && !mark && isPlanned(i) && <span className={styles.soon}>Soon</span>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>
        <div className={styles.footer}>
          <AccountMenu session={session} collapsed={collapsed} />
        </div>
      </aside>
      {mobileOpen && <button type="button" className={styles.scrim} aria-label="Close menu" onClick={() => setMobileOpen(false)} />}

      <div className={styles.main}>
        <header className={styles.topbar}>
          <IconButton label="Open menu" icon={<Menu size={20} />} className={styles.menuButton} onClick={() => setMobileOpen(true)} />
          <IconButton
            label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            icon={collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            className={styles.collapseButton}
            onClick={() => dispatch(sidebarToggled())}
          />
          <div className={styles.context}>
            <Building2 size={18} aria-hidden="true" className={styles.contextIcon} />
            {workspace?.school ? (
              <>
                <span className={styles.contextOrg}>{workspace.organization.name}</span>
                <span className={styles.contextSep} aria-hidden="true">
                  ·
                </span>
                <strong className={styles.contextSchool}>{workspace.school.name}</strong>
              </>
            ) : (
              <strong className={styles.contextSchool}>{context}</strong>
            )}
          </div>
          <span className={styles.spacer} />
          {workspace?.school && <YearSwitcher schoolId={workspace.school.id} />}
          <IconButton
            label={theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}
            icon={theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
            onClick={() => dispatch(themeSet(theme === 'dark' ? 'light' : 'dark'))}
          />
        </header>
        <main className={styles.content} id="content">
          <div className={styles.inner}>
            <StorageFullNotice />
            {children ?? <Outlet />}
          </div>
        </main>
      </div>
    </div>
  );
}

type SetupMark = { kind: 'text'; text: string; hint: string } | { kind: 'lock'; hint: string };

/** The Flow 8 marks: "N of 10" on the checklist, "next" on the next step, a lock on locked steps. Done steps carry none. */
function setupMark(item: NavItem, setup: SetupDto | undefined): SetupMark | null {
  if (!setup) return null;
  if (item.isChecklist) return { kind: 'text', text: `${setup.done} of ${setup.total}`, hint: `${setup.done} of ${setup.total} steps done` };
  if (!item.step) return null;
  const row = setup.steps.find((s) => s.key === item.step);
  if (!row) return null;
  if (row.status === 'locked') return { kind: 'lock', hint: `Locked: finish ${row.needs.filter((n) => n.status !== 'done').map((n) => n.title).join(' and ')} first` };
  if (setup.next?.key === row.key) return { kind: 'text', text: 'next', hint: 'Next step' };
  return null;
}

const navKey = (g: NavGroup, i: NavItem): string => `${g.label}-${i.label}`;

/**
 * The menu item of the page you are on: the item whose page is this page or a page above it (a student's profile
 * keeps "Students" marked), the longest such path when several fit ("Record corrections" over "Students").
 */
function currentItem(groups: NavGroup[], pathname: string, resolve: (to: string) => string | null): { key: string; group: string } | null {
  let best: { key: string; group: string; length: number } | null = null;
  for (const g of groups) {
    for (const i of g.items) {
      const bare = i.to.split('?')[0] ?? i.to;
      const target = resolve(bare) ?? bare;
      const fits = pathname === target || (target !== '/' && pathname.startsWith(`${target}/`));
      if (fits && (!best || target.length > best.length)) best = { key: navKey(g, i), group: g.label, length: target.length };
    }
  }
  return best;
}

/** Menu search: groups keep their order; only the items whose label (or group) matches stay. */
function filterGroups(groups: NavGroup[], query: string): NavGroup[] {
  const q = query.trim().toLowerCase();
  if (!q) return groups;
  return groups
    .map((g) => (g.label.toLowerCase().includes(q) ? g : { ...g, items: g.items.filter((i) => i.label.toLowerCase().includes(q)) }))
    .filter((g) => g.items.length > 0);
}

const OPEN_GROUPS_KEY = 'campusly.nav.open';
const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

/** Which menu groups the person left open (a convenience only: an empty list when storage is not available). */
function readOpenGroups(): string[] {
  try {
    const raw = localStorage.getItem(OPEN_GROUPS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeOpenGroups(labels: string[]): void {
  try {
    localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify(labels));
  } catch {
    /* storage full or blocked: the menu still works, it just forgets */
  }
}
