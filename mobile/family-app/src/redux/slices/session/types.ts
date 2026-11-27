import type { SessionUser } from '@/redux/api/auth/types';

export interface SessionState {
  token: string | null;
  user: SessionUser | null;
}
