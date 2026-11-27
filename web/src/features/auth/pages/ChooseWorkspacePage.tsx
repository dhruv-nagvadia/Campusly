import { Building2, ChevronRight, LogOut, PauseCircle, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useSignOutMutation, useSwitchWorkspaceMutation } from '@/api/endpoints/auth';
import type { WorkspaceDto } from '@/api/dto/auth';
import { errorMessage } from '@/api/dto/common';
import { useAppSelector } from '@/app/hooks';
import { AuthCard } from '@/components/layout/AuthCard';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert, Badge, Button, EmptyState, Spinner, TextField } from '@/components/ui';
import { formatRelative } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { selectSession } from '@/features/session/sessionSlice';
import { nextAuthPath, PATHS } from '../nextStep';
import pages from './pages.module.css';

const SEARCH_FROM = 6;

const workspaceTitle = (w: WorkspaceDto) => w.school?.name ?? w.organization.name;
const roleText = (w: WorkspaceDto) => (w.level ? `${w.roleLabel} · ${w.level}` : w.roleLabel);

/** Flow 1, screen 3: Choose a workspace (organization, school and role). */
export function ChooseWorkspacePage() {
  useDocumentTitle('Choose workspace');
  const navigate = useNavigate();
  const session = useAppSelector(selectSession);
  const [switchWorkspace] = useSwitchWorkspaceMutation();
  const [signOut, { isLoading: signingOut }] = useSignOutMutation();
  const [query, setQuery] = useState('');
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const all = session?.workspaces;
  const sorted = useMemo(
    () => [...(all ?? [])].sort((a, b) => (b.lastUsedAt ?? '').localeCompare(a.lastUsedAt ?? '')),
    [all],
  );
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter((w) => `${workspaceTitle(w)} ${w.organization.name} ${w.roleLabel}`.toLowerCase().includes(q));
  }, [sorted, query]);

  if (!session) return <Navigate to={PATHS.signIn} replace />;
  // Steps that come before choosing a workspace go first.
  const next = nextAuthPath(session);
  if (next === PATHS.privacy || next === PATHS.whoIsUsing) return <Navigate to={next} replace />;

  const pick = async (w: WorkspaceDto) => {
    if (opening) return;
    setError(null);
    setOpening(w.id);
    try {
      const updated = await switchWorkspace({ workspaceId: w.id }).unwrap();
      navigate(nextAuthPath(updated), { replace: true });
    } catch (e) {
      setOpening(null);
      setError(errorMessage(e));
    }
  };

  const onSignOut = async () => {
    await signOut().unwrap().catch(() => undefined);
    navigate(PATHS.signIn, { replace: true });
  };

  const opened = sorted.find((w) => w.id === opening);

  if (sorted.length === 0) {
    return (
      <AuthLayout>
        <EmptyState icon={Building2} title="This person has no active workspace" actions={<Button variant="secondary" onClick={onSignOut} loading={signingOut}>Sign out</Button>}>
          Ask your school or organization to add you, then sign in again.
        </EmptyState>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <AuthCard
        title="Choose a workspace"
        subtitle={opened ? `Opening ${workspaceTitle(opened)}…` : `Signed in as ${session.user.name}. Pick where you want to work.`}
        footer={
          <Button variant="ghost" iconLeft={<LogOut size={16} />} onClick={onSignOut} loading={signingOut}>
            Sign out
          </Button>
        }
      >
        {error && <Alert tone="danger">{error}</Alert>}
        {sorted.length > SEARCH_FROM && (
          <TextField
            label="Search workspaces"
            hideLabel
            placeholder="Search by school, organization or role"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            prefixNode={<Search size={16} aria-hidden="true" />}
          />
        )}
        {shown.length === 0 ? (
          <p className={pages.muted}>No workspace matches “{query}”.</p>
        ) : (
          <ul className={pages.options}>
            {shown.map((w) => {
              const paused = w.status === 'paused';
              return (
                <li key={w.id}>
                  <button type="button" className={pages.option} disabled={paused || (opening !== null && opening !== w.id)} aria-busy={opening === w.id} onClick={() => void pick(w)}>
                    <span className={pages.optionText}>
                      <span className={pages.optionTitle}>{workspaceTitle(w)}</span>
                      <span className={pages.optionSub}>
                        {w.school ? `${w.organization.name} · ` : ''}
                        {roleText(w)}
                      </span>
                      <span className={pages.optionSub}>
                        {paused ? (w.pausedReason ?? 'Access paused') : w.lastUsedAt ? `Last used ${formatRelative(w.lastUsedAt)}` : 'Not used yet'}
                      </span>
                    </span>
                    <span className={pages.optionAside}>
                      {paused ? (
                        <Badge tone="warning">
                          <PauseCircle size={12} aria-hidden="true" /> Paused
                        </Badge>
                      ) : opening === w.id ? (
                        <Spinner size="sm" label="Opening" />
                      ) : (
                        <ChevronRight size={18} aria-hidden="true" />
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </AuthCard>
    </AuthLayout>
  );
}
