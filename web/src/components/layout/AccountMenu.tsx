import { Check, ChevronsUpDown, LogOut, Monitor, UserRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSignOutMutation, useSwitchWorkspaceMutation } from '@/api/endpoints/auth';
import type { SessionDto, WorkspaceDto } from '@/api/dto/auth';
import { errorMessage } from '@/api/dto/common';
import { landingFor } from '@/features/auth/nextStep';
import { Avatar, Badge, useToast } from '@/components/ui';
import { cn } from '@/lib/cn';
import styles from './AccountMenu.module.css';

interface AccountMenuProps {
  session: SessionDto;
  collapsed?: boolean;
}

function workspaceTitle(w: WorkspaceDto): string {
  return w.school?.name ?? w.organization.name;
}

function workspaceRole(w: WorkspaceDto): string {
  return w.level ? `${w.roleLabel} · ${w.level}` : w.roleLabel;
}

/**
 * The menu behind the person's name at the bottom of the sidebar (flow 1, screen 20):
 * switch workspace without a new OTP, My profile, Devices, Sign out (this device only).
 */
export function AccountMenu({ session, collapsed }: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const toast = useToast();
  const [switchWorkspace] = useSwitchWorkspaceMutation();
  const [signOut, { isLoading: signingOut }] = useSignOutMutation();

  const active = session.workspaces.find((w) => w.id === session.activeWorkspaceId);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const go = (path: string) => {
    setOpen(false);
    navigate(path);
  };

  const pick = async (w: WorkspaceDto) => {
    if (w.id === active?.id || w.status === 'paused') return;
    try {
      const next = await switchWorkspace({ workspaceId: w.id }).unwrap();
      setOpen(false);
      navigate(landingFor(next), { replace: true });
    } catch (e) {
      toast(errorMessage(e), 'danger');
    }
  };

  const doSignOut = async () => {
    setOpen(false);
    await signOut().unwrap().catch(() => undefined);
    navigate('/sign-in', { replace: true });
  };

  return (
    <div className={styles.root} ref={root}>
      <button type="button" className={cn(styles.trigger, collapsed && styles.collapsed)} onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}>
        <Avatar name={session.user.name} />
        {!collapsed && (
          <>
            <span className={styles.who}>
              <span className={styles.name}>{session.user.name}</span>
              <span className={styles.role}>{active ? workspaceRole(active) : 'No workspace'}</span>
              {active && <span className={styles.role}>{workspaceTitle(active)}</span>}
            </span>
            <ChevronsUpDown size={16} aria-hidden="true" className={styles.chevron} />
          </>
        )}
      </button>

      {open && (
        <div className={styles.menu} role="menu" aria-label="Account menu">
          <div className={styles.head}>
            <strong>{session.user.name}</strong>
            <span>{session.user.mobileMasked}</span>
          </div>

          {session.workspaces.length > 1 && (
            <section aria-label="Switch workspace" className={styles.section}>
              <h3 className={styles.sectionTitle}>Switch workspace</h3>
              {session.workspaces.map((w) => {
                const current = w.id === active?.id;
                const paused = w.status === 'paused';
                return (
                  <button key={w.id} type="button" role="menuitem" className={cn(styles.workspace, current && styles.current)} disabled={current || paused} onClick={() => pick(w)}>
                    <Avatar name={workspaceTitle(w)} size="sm" />
                    <span className={styles.who}>
                      <span className={styles.name}>{workspaceTitle(w)}</span>
                      <span className={styles.role}>{workspaceRole(w)}</span>
                    </span>
                    {current && <Check size={16} aria-label="Current workspace" />}
                    {paused && <Badge tone="warning">{w.pausedReason ?? 'Access paused'}</Badge>}
                  </button>
                );
              })}
            </section>
          )}

          <section aria-label="Account" className={styles.section}>
            <h3 className={styles.sectionTitle}>Account</h3>
            <button type="button" role="menuitem" className={styles.item} onClick={() => go('/profile')}>
              <UserRound size={18} aria-hidden="true" /> My profile
            </button>
            <button type="button" role="menuitem" className={styles.item} onClick={() => go('/devices')}>
              <Monitor size={18} aria-hidden="true" /> Devices
            </button>
          </section>

          <button type="button" role="menuitem" className={cn(styles.item, styles.signOut)} onClick={doSignOut} disabled={signingOut}>
            <LogOut size={18} aria-hidden="true" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
