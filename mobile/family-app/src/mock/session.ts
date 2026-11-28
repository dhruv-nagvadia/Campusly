import { db } from '@/mock/db';
import { MockHttpError } from '@/mock/mockError';
import type { FamilyRole, SessionUser } from '@/redux/api/auth/types';

/** The signed-in profile; 401 without one, 403 when the role does not match. */
export const requireProfile = (...roles: FamilyRole[]): SessionUser => {
  const profile = db.currentProfile();
  if (!profile) throw new MockHttpError(401, 'Your session has ended. Please sign in again.');
  if (roles.length > 0 && !roles.includes(profile.role)) throw new MockHttpError(403, 'You do not have access to this.');
  return profile;
};

export const nowIso = (): string => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

let counter = 0;
export const newId = (prefix: string): string => {
  counter += 1;
  return `${prefix}_${Date.now()}_${counter}`;
};
