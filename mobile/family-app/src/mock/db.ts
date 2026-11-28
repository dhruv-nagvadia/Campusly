import { DEMO_ACCOUNTS } from '@/mock/data/accounts';
import { buildDiary } from '@/mock/data/diary';
import { buildInstalments, buildReceipts, FIRST_NEW_RECEIPT_SERIAL } from '@/mock/data/fees';
import { buildCirculars, buildThreads } from '@/mock/data/messages';
import { buildNotifications, buildPickup } from '@/mock/data/misc';
import { buildResults } from '@/mock/data/results';
import type { DemoAccount } from '@/mock/types';
import type { SessionUser } from '@/redux/api/auth/types';

/** In-memory "server" state. It resets when the app reloads. */
let verifiedMobile: string | null = null;
let profileId: string | null = null;

export const db = {
  instalments: buildInstalments(),
  receipts: buildReceipts(),
  receiptSerial: FIRST_NEW_RECEIPT_SERIAL,
  diary: buildDiary(),
  circulars: buildCirculars(),
  threads: buildThreads(),
  results: buildResults(),
  pickup: buildPickup(),
  notifications: buildNotifications(),

  findAccount(mobile: string): DemoAccount | undefined {
    return DEMO_ACCOUNTS.find((account) => account.mobile === mobile);
  },
  /** After the OTP: the mobile is known, a profile is not chosen yet. */
  verify(mobile: string): void {
    verifiedMobile = mobile;
    profileId = null;
  },
  chooseProfile(id: string): SessionUser | undefined {
    const profile = verifiedMobile ? this.findAccount(verifiedMobile)?.profiles.find((p) => p.id === id) : undefined;
    if (profile) profileId = profile.id;
    return profile;
  },
  signOut(): void {
    verifiedMobile = null;
    profileId = null;
  },
  currentProfile(): SessionUser | undefined {
    if (!verifiedMobile || !profileId) return undefined;
    return this.findAccount(verifiedMobile)?.profiles.find((p) => p.id === profileId);
  },
};
