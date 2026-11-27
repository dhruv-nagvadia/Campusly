import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useGetApprovalSummaryQuery } from '@/api/endpoints/approvals';
import { useGetParentChatUnreadQuery, useGetTeacherChatUnreadQuery } from '@/api/endpoints/chat';
import { useAppSelector } from '@/app/hooks';
import { Avatar } from '@/components/ui';
import { StorageFullNotice } from '@/components/layout/StorageFullNotice';
import { Logo } from '@/components/layout/Logo';
import { selectActiveWorkspace, selectSession } from '@/features/session/sessionSlice';
import type { AppMode } from '@/features/ui/uiSlice';
import { cn } from '@/lib/cn';
import { APPS } from './appMode';
import { appTabs, currentTab, MORE_PATH } from './appTabs';
import styles from './AppFrame.module.css';

/**
 * The phone app layout (Campusly Family and Campusly Staff): a top bar, the page, and bottom tabs taken from the
 * role's menu. Every page of the web app works inside it unchanged; on a laptop it is shown inside PhoneStage.
 */
export function AppFrame({ mode, children }: { mode: AppMode; children?: ReactNode }) {
  const session = useAppSelector(selectSession);
  const workspace = useAppSelector(selectActiveWorkspace);
  const location = useLocation();
  const navigate = useNavigate();
  const tabs = appTabs(workspace);
  const active = currentTab(tabs, location.pathname);
  const onTabRoot = tabs.some((t) => (t.to.split('?')[0] ?? t.to) === location.pathname);

  // The same counts as the sidebar: approvals waiting for you and unread chat messages.
  const hasApprovals = tabs.some((t) => t.item?.isApprovals);
  const waiting = useGetApprovalSummaryQuery(undefined, { skip: !hasApprovals }).data?.forYou ?? 0;
  const hasChat = tabs.some((t) => t.item?.isChat);
  const schoolId = workspace?.school?.id ?? '';
  const parentChat = useGetParentChatUnreadQuery(undefined, { skip: !hasChat || workspace?.kind !== 'parent' }).data;
  const teacherChat = useGetTeacherChatUnreadQuery({ schoolId }, { skip: !hasChat || workspace?.kind === 'parent' || !schoolId }).data;
  const chatUnread = (workspace?.kind === 'parent' ? parentChat : teacherChat)?.unread ?? 0;

  if (!session) return null;
  const place = workspace?.school?.name ?? workspace?.organization.name ?? '';

  return (
    <div className={styles.app}>
      <header className={styles.bar}>
        {onTabRoot ? (
          <span className={styles.brand}>
            <Logo showWordmark={false} />
          </span>
        ) : (
          <button type="button" className={styles.back} onClick={() => navigate(-1)} aria-label="Back">
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
        )}
        <span className={styles.title}>
          <span className={styles.appName}>{APPS[mode].name}</span>
          <strong className={styles.place}>{place}</strong>
        </span>
        <Link to={MORE_PATH} className={styles.me} aria-label="My account and settings">
          <Avatar name={session.user.name} size="sm" />
        </Link>
      </header>
      <main className={styles.screen} id="content">
        <div className={styles.inner}>
          <StorageFullNotice />
          {children ?? <Outlet />}
        </div>
      </main>
      <nav className={styles.tabs} aria-label="App">
        {tabs.map((t) => {
          const count = t.item?.isApprovals ? waiting : t.item?.isChat ? chatUnread : 0;
          const on = active === t.to;
          return (
            <Link key={t.to} to={t.to} className={cn(styles.tab, on && styles.tabOn)} aria-current={on ? 'page' : undefined}>
              <span className={styles.tabIcon}>
                <t.icon size={22} aria-hidden="true" />
                {count > 0 && (
                  <span className={styles.count} aria-label={`${count} waiting`}>
                    {count > 99 ? '99+' : count}
                  </span>
                )}
              </span>
              <span className={styles.tabLabel}>{t.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
