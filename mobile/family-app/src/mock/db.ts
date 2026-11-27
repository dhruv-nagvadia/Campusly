import { DEMO_ACCOUNTS } from '@/mock/data/accounts';
import { buildCirculars, buildDiary, buildThreads } from '@/mock/data/family';
import type { DemoAccount } from '@/mock/types';

/** In-memory "server" state. It resets when the app reloads. */
let signedInMobile: string | null = null;

export const db = {
  diary: buildDiary(),
  circulars: buildCirculars(),
  threads: buildThreads(),

  findAccount(mobile: string): DemoAccount | undefined {
    return DEMO_ACCOUNTS.find((account) => account.mobile === mobile);
  },
  signIn(mobile: string): void {
    signedInMobile = mobile;
  },
  signOut(): void {
    signedInMobile = null;
  },
  currentAccount(): DemoAccount | undefined {
    return signedInMobile ? this.findAccount(signedInMobile) : undefined;
  },
};
