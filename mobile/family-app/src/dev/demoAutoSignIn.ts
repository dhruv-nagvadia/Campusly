import { DEMO_SIGN_IN_MOBILE, DEMO_SIGN_IN_PROFILE } from '@/dev/devConfig';
import { db } from '@/mock/db';
import { store } from '@/redux/store';
import { signedIn } from '@/redux/slices/session/sessionSlice';

/**
 * Development only: start signed in as a demo account, so screens can be checked without typing the OTP.
 * Set DEMO_SIGN_IN_MOBILE (and optionally DEMO_SIGN_IN_PROFILE) in src/dev/devConfig.ts; keep them '' when committing.
 */
export const demoAutoSignIn = (): void => {
  const mobile = DEMO_SIGN_IN_MOBILE as string;
  if (!__DEV__ || !mobile) return;
  const account = db.findAccount(mobile);
  if (!account) return;
  db.verify(mobile);
  const user = db.chooseProfile((DEMO_SIGN_IN_PROFILE as string) || account.profiles[0].id);
  if (user) store.dispatch(signedIn({ token: `demo-token-${user.id}`, user }));
};
