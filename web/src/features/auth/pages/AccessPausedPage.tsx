import { PauseCircle } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useSignOutMutation } from '@/api/endpoints/auth';
import { useAppSelector } from '@/app/hooks';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Button, ButtonLink, EmptyState } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { selectSession } from '@/features/session/sessionSlice';
import { PATHS } from '../nextStep';
import pages from './pages.module.css';

export const SUPPORT_PHONE = '+91 79 4000 0000';
export const SUPPORT_EMAIL = 'support@campusly.example';

/** Flow 1, screen 4: every workspace of this person is paused (suspended organization or school). */
export function AccessPausedPage() {
  useDocumentTitle('Access paused');
  const navigate = useNavigate();
  const session = useAppSelector(selectSession);
  const [signOut, { isLoading }] = useSignOutMutation();
  if (!session) return <Navigate to={PATHS.signIn} replace />;

  const reason = session.workspaces.find((w) => w.status === 'paused')?.pausedReason;
  const hasActive = session.workspaces.some((w) => w.status === 'active');

  return (
    <AuthLayout>
      <EmptyState
        icon={PauseCircle}
        tone="warning"
        title="Access is paused"
        actions={
          <>
            {hasActive && <ButtonLink to={PATHS.workspaces}>Sign in to another workspace</ButtonLink>}
            <Button
              variant="secondary"
              loading={isLoading}
              onClick={async () => {
                await signOut().unwrap().catch(() => undefined);
                navigate(PATHS.signIn, { replace: true });
              }}
            >
              Sign out
            </Button>
          </>
        }
      >
        <p>This organization is suspended. Contact Campusly support.</p>
        {reason && <p className={pages.muted}>{reason}</p>}
        <p className={pages.muted}>
          {SUPPORT_PHONE} · {SUPPORT_EMAIL}
        </p>
        <p className={pages.muted}>Your data is safe. Nothing is deleted while access is paused.</p>
      </EmptyState>
    </AuthLayout>
  );
}
