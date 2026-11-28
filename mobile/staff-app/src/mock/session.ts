import { toLocalIso } from '@/mock/data/dates';
import { db } from '@/mock/db';
import { MockHttpError } from '@/mock/mockError';
import type { DemoAccount } from '@/mock/types';
import type { StaffRole } from '@/redux/api/auth/types';

/** The signed-in account; 401 without one, 403 when the role does not match. */
export const requireAccount = (...roles: StaffRole[]): DemoAccount => {
  const account = db.currentAccount();
  if (!account) throw new MockHttpError(401, 'Your session has ended. Please sign in again.');
  if (roles.length > 0 && !roles.includes(account.user.role)) throw new MockHttpError(403, 'You do not have access to this.');
  return account;
};

export const nowIso = (): string => toLocalIso(new Date());

let counter = 0;
export const newId = (prefix: string): string => {
  counter += 1;
  return `${prefix}_${Date.now()}_${counter}`;
};
