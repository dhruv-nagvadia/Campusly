import type { SessionDto } from '@/api/dto/auth';

/**
 * Where a signed-in person goes next. One pure function decides, so the rules of flow 1 live in one
 * place and are unit-tested (src/features/auth/nextStep.test.ts). Order (flow 1 brief):
 *  privacy notice -> who is using the app (shared number) -> workspace -> payment needed -> parent consent -> home.
 */

export const PATHS = {
  signIn: '/sign-in',
  consoleSignIn: '/console/sign-in',
  privacy: '/privacy-notice',
  whoIsUsing: '/who-is-using',
  consent: '/consent',
  workspaces: '/workspaces',
  paused: '/access-paused',
  paymentNeeded: '/payment-needed',
  home: '/home',
  consoleHome: '/console',
} as const;

/** Landing page of the active workspace. */
export function landingFor(session: SessionDto): string {
  return session.surface === 'console' ? PATHS.consoleHome : PATHS.home;
}

/** The next screen the person must pass, or the landing page when nothing is pending. */
export function nextAuthPath(session: SessionDto | null): string {
  if (!session) return PATHS.signIn;
  if (session.surface === 'console') return session.twoStepDone ? PATHS.consoleHome : PATHS.consoleSignIn;

  if (session.privacyNotice.acceptedVersion !== session.privacyNotice.currentVersion) return PATHS.privacy;
  if (session.sharedNumber && !session.sharedNumber.chosenProfileId) return PATHS.whoIsUsing;

  const active = session.workspaces.find((w) => w.id === session.activeWorkspaceId);
  if (!active) {
    if (!session.workspaces.some((w) => w.status === 'active') && session.workspaces.length > 0) return PATHS.paused;
    return PATHS.workspaces;
  }
  // Trial ended and unpaid: every action is blocked, sign-in and the pay screen stay (flow 2, Q12).
  if (active.billingBlock) return PATHS.paymentNeeded;
  if (active.kind === 'parent' && !session.parentConsent.given) return PATHS.consent;
  return landingFor(session);
}

/** True when the person has passed every step and may use the app. */
export function isReady(session: SessionDto | null): boolean {
  if (!session) return false;
  const next = nextAuthPath(session);
  return next === PATHS.home || next === PATHS.consoleHome;
}
