import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useGetSessionQuery } from '@/api/endpoints/auth';
import { isReady, landingFor, nextAuthPath, PATHS } from '@/features/auth/nextStep';
import { selectOnboardingToken } from '@/features/onboarding/onboardingSlice';
import { selectActiveWorkspace, selectSession, selectToken } from '@/features/session/sessionSlice';
import { Spinner } from '@/components/ui';
import { useAppSelector } from './hooks';
import { NotFoundPage } from '@/features/auth/pages/NotFoundPage';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { AppShell } from '@/components/layout/AppShell';
import styles from './guards.module.css';

export function FullPageSpinner() {
  return (
    <div className={styles.center}>
      <Spinner size="lg" label="Loading" />
    </div>
  );
}

/** Pages that need a signed-in person but may still have steps to pass (privacy, consent, workspace). */
export function RequireSession() {
  const token = useAppSelector(selectToken);
  const session = useAppSelector(selectSession);
  const ended = useAppSelector((s) => s.session.endedReason);
  const location = useLocation();
  // Refresh the session from the server once when the area opens (also detects ended sessions).
  useGetSessionQuery(undefined, { skip: !token, refetchOnMountOrArgChange: true });

  if (!token) return <Navigate to={ended ? '/session-expired' : PATHS.signIn} replace state={{ from: location.pathname }} />;
  if (!session) return <FullPageSpinner />;
  if (session.surface === 'console') return <Navigate to={nextAuthPath(session)} replace />;
  return <Outlet />;
}

/** Sign-up wizard pages (flow 2): need the verified number. Without it the person starts again at /start. */
export function RequireSignup() {
  const token = useAppSelector(selectOnboardingToken);
  if (!token) return <Navigate to="/start" replace />;
  return <Outlet />;
}

/** Pages inside the app shell: every step of flow 1 is done. */
export function RequireReady() {
  const session = useAppSelector(selectSession);
  if (!isReady(session)) return <Navigate to={nextAuthPath(session)} replace />;
  if (session?.surface === 'console') return <Navigate to={PATHS.consoleHome} replace />;
  return <Outlet />;
}

/** Trust screens (flow 3): only a trustee workspace. Anyone else sees "Page not found". */
export function RequireTrust() {
  const workspace = useAppSelector(selectActiveWorkspace);
  if (workspace?.kind !== 'trust') return <NotFoundRoute />;
  return <Outlet />;
}

/** Parent pages (flow 12c): only a Parent workspace. Anyone else sees "Page not found". */
export function RequireParent() {
  const workspace = useAppSelector(selectActiveWorkspace);
  if (workspace?.kind !== 'parent') return <NotFoundRoute />;
  return <Outlet />;
}

/** Student pages (flow 14a): the Student workspace only. Anyone else sees "Page not found". */
export function RequireStudent() {
  const workspace = useAppSelector(selectActiveWorkspace);
  if (workspace?.kind !== 'student') return <NotFoundRoute />;
  return <Outlet />;
}

/** School screens (flow 4): a trustee workspace or a school workspace. Anyone else sees "Page not found". */
export function RequireSchoolArea() {
  const workspace = useAppSelector(selectActiveWorkspace);
  if (workspace?.kind !== 'trust' && workspace?.kind !== 'school') return <NotFoundRoute />;
  return <Outlet />;
}

/** Sign-in pages: a signed-in person is sent on to their next step. */
export function PublicOnly() {
  const session = useAppSelector(selectSession);
  const token = useAppSelector(selectToken);
  if (token && session && session.surface === 'school') return <Navigate to={nextAuthPath(session)} replace />;
  return <Outlet />;
}

/** Console pages: only a platform person who finished the second step. Anyone else sees "Page not found". */
export function RequireConsole() {
  const token = useAppSelector(selectToken);
  const session = useAppSelector(selectSession);
  useGetSessionQuery(undefined, { skip: !token, refetchOnMountOrArgChange: true });
  if (!token) return <Navigate to={PATHS.consoleSignIn} replace />;
  if (!session) return <FullPageSpinner />;
  if (session.surface !== 'console') return <NotFoundRoute />;
  if (!session.twoStepDone) return <Navigate to={PATHS.consoleSignIn} replace />;
  return <Outlet />;
}

/**
 * "Page not found" for any unknown address: inside the shell when the person is signed in and
 * ready (so the menu still works), on the plain auth layout otherwise (flow 1, screen 21).
 */
export function NotFoundRoute() {
  const session = useAppSelector(selectSession);
  if (session && isReady(session) && session.surface === 'school') {
    return (
      <AppShell>
        <NotFoundPage home={landingFor(session)} />
      </AppShell>
    );
  }
  return (
    <AuthLayout>
      <NotFoundPage home={PATHS.signIn} signedOut />
    </AuthLayout>
  );
}
