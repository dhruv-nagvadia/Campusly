import { DEMO_SIGN_IN_MOBILE } from '@/dev/devConfig';
import { db } from '@/mock/db';
import { store } from '@/redux/store';
import { signedIn } from '@/redux/slices/session/sessionSlice';

/**
 * Development only: start signed in as a demo account, so screens can be checked without typing the OTP.
 * Set DEMO_SIGN_IN_MOBILE in src/dev/devConfig.ts (keep it '' when committing).
 */
export const demoAutoSignIn = (): void => {
  const mobile = DEMO_SIGN_IN_MOBILE;
  if (!__DEV__ || !mobile) return;
  const account = db.findAccount(mobile);
  if (!account) return;
  db.signIn(mobile);
  store.dispatch(signedIn({ token: `demo-token-${account.user.id}`, user: account.user }));
};
