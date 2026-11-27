import { DEMO_ACCOUNTS } from '@/mock/data/accounts';
import { buildApprovals } from '@/mock/data/approvals';
import { buildClassAttendance } from '@/mock/data/classRoster';
import { buildDues, NEXT_RECEIPT_SERIAL, OPENING_CASH_IN_HAND } from '@/mock/data/collection';
import type { DemoAccount } from '@/mock/types';

/** In-memory "server" state. It resets when the app reloads. */
let signedInMobile: string | null = null;

export const db = {
  attendance: buildClassAttendance(),
  approvals: buildApprovals(),
  dues: buildDues(),
  cashInHand: OPENING_CASH_IN_HAND,
  receiptSerial: NEXT_RECEIPT_SERIAL,
  collectedToday: { amount: 214500, receipts: 41 },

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
