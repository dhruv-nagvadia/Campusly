import { ChevronRight, LogOut, Monitor, Moon, UserRound } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { WorkspaceDto } from '@/api/dto/auth';
import { useSignOutMutation, useSwitchWorkspaceMutation } from '@/api/endpoints/auth';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { isPlanned, navFor } from '@/app/navigation';
import { menuHref } from '@/app/schoolPaths';
import { Avatar, Badge, Card, Switch, useToast } from '@/components/ui';
import { landingFor } from '@/features/auth/nextStep';
import { selectActiveWorkspace, selectSession } from '@/features/session/sessionSlice';
import { themeSet } from '@/features/ui/uiSlice';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { APPS } from './appMode';
import styles from './app.module.css';

/** /app/more: the account, every screen of the role (the web menu, grouped), the theme, other workspaces and sign out. */
export function AppMorePage() {
  useDocumentTitle('More');
  const session = useAppSelector(selectSession);
  const workspace = useAppSelector(selectActiveWorkspace);
  const theme = useAppSelector((s) => s.ui.theme);
  const appMode = useAppSelector((s) => s.ui.appMode);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const toast = useToast();
  const [switchWorkspace] = useSwitchWorkspaceMutation();
  const [signOut, { isLoading: signingOut }] = useSignOutMutation();
  if (!session) return null;

  const pick = async (w: WorkspaceDto) => {
    if (w.id === workspace?.id || w.status === 'paused') return;
    try {
      const next = await switchWorkspace({ workspaceId: w.id }).unwrap();
      navigate(landingFor(next), { replace: true });
    } catch (e) {
      toast(errorMessage(e), 'danger');
    }
  };
  const doSignOut = async () => {
    await signOut().unwrap().catch(() => undefined);
    navigate('/sign-in', { replace: true });
  };

  const groups = navFor(workspace)
    .map((g) => ({ ...g, items: g.items.filter((i) => i.to !== '/home') }))
    .filter((g) => g.items.length > 0);

  return (
    <>
      <section className={styles.me}>
        <Avatar name={session.user.name} size="lg" />
        <span className={styles.meText}>
          <strong className={styles.meName}>{session.user.name}</strong>
          <span className={styles.muted}>{workspace ? `${workspace.roleLabel} · ${workspace.school?.name ?? workspace.organization.name}` : session.user.mobileMasked}</span>
        </span>
      </section>

      {groups.map((g) => (
        <section key={g.label} aria-label={g.label} className={styles.group}>
          <h2 className={styles.sectionTitle}>{g.label}</h2>
          <ul className={styles.list}>
            {g.items.map((i) => {
              const planned = isPlanned(i);
              return (
                <li key={`${g.label}-${i.label}`}>
                  <Link to={menuHref(i.to, workspace?.school, workspace?.roleKey)} className={cn(styles.listRow, planned && styles.listRowSoon)}>
                    <span className={styles.listIcon}>
                      <i.icon size={18} aria-hidden="true" />
                    </span>
                    <span className={styles.listLabel}>{i.label}</span>
                    {planned ? <Badge tone="neutral">Soon</Badge> : <ChevronRight size={18} aria-hidden="true" className={styles.chevron} />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <section aria-label="Settings" className={styles.group}>
        <h2 className={styles.sectionTitle}>Settings</h2>
        <ul className={styles.list}>
          <li className={styles.listRow}>
            <span className={styles.listIcon}>
              <Moon size={18} aria-hidden="true" />
            </span>
            <span className={styles.listLabel}>
              <Switch label="Dark theme" checked={theme === 'dark'} onChange={(e) => dispatch(themeSet(e.target.checked ? 'dark' : 'light'))} />
            </span>
          </li>
          <li>
            <Link to="/profile" className={styles.listRow}>
              <span className={styles.listIcon}>
                <UserRound size={18} aria-hidden="true" />
              </span>
              <span className={styles.listLabel}>Account and devices</span>
              <ChevronRight size={18} aria-hidden="true" className={styles.chevron} />
            </Link>
          </li>
          <li>
            <a href="/app/exit" target="_top" className={styles.listRow}>
              <span className={styles.listIcon}>
                <Monitor size={18} aria-hidden="true" />
              </span>
              <span className={styles.listLabel}>Open the web version</span>
              <ChevronRight size={18} aria-hidden="true" className={styles.chevron} />
            </a>
          </li>
        </ul>
      </section>

      {session.workspaces.length > 1 && (
        <Card title="Switch workspace" padded={false}>
          <ul className={styles.list}>
            {session.workspaces.map((w) => (
              <li key={w.id}>
                <button type="button" className={styles.listRow} onClick={() => void pick(w)} disabled={w.status === 'paused'} aria-current={w.id === workspace?.id || undefined}>
                  <span className={styles.listLabel}>
                    <strong>{w.roleLabel}</strong>
                    <span className={styles.muted}>{w.school?.name ?? w.organization.name}</span>
                  </span>
                  {w.id === workspace?.id ? <Badge tone="info">In use</Badge> : w.status === 'paused' ? <Badge tone="neutral">Paused</Badge> : <ChevronRight size={18} aria-hidden="true" className={styles.chevron} />}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <button type="button" className={styles.signOut} onClick={() => void doSignOut()} disabled={signingOut}>
        <LogOut size={18} aria-hidden="true" />
        Sign out
      </button>
      {appMode && <p className={styles.footnote}>{`${APPS[appMode].name} · demo app with sample data`}</p>}
    </>
  );
}
