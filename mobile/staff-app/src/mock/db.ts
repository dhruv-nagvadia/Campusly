import { DEMO_ACCOUNTS } from '@/mock/data/accounts';
import { buildApprovals } from '@/mock/data/approvals';
import { buildChats } from '@/mock/data/chat';
import { buildClassAttendance } from '@/mock/data/classRoster';
import { buildDues, NEXT_RECEIPT_SERIAL, OPENING_CASH_IN_HAND } from '@/mock/data/collection';
import { buildHomework } from '@/mock/data/homework';
import { buildMe } from '@/mock/data/me';
import { buildNotices } from '@/mock/data/notices';
import { buildNotifications } from '@/mock/data/notifications';
import { buildReceipts, MODE_TOTALS } from '@/mock/data/receipts';
import { buildRiders, TRIP_START_INDEX } from '@/mock/data/trip';
import type { DemoAccount } from '@/mock/types';

/** In-memory "server" state shared by every role in this app run. It resets when the app reloads. */
let signedInMobile: string | null = null;

export const db = {
  attendance: buildClassAttendance(),
  approvals: buildApprovals(),
  dues: buildDues(),
  cashInHand: OPENING_CASH_IN_HAND,
  receiptSerial: NEXT_RECEIPT_SERIAL,
  collectedToday: { amount: 214500, receipts: 41 },
  modeTotals: MODE_TOTALS(),
  receipts: buildReceipts(),
  handedOverAt: null as string | null,
  chats: buildChats(),
  homework: buildHomework(),
  me: buildMe(),
  notices: buildNotices(),
  notifications: buildNotifications(),
  riders: buildRiders(),
  tripIndex: TRIP_START_INDEX,
  sosSentAt: null as string | null,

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
