import type { DemoAccountOption } from '@/dev/types';

export interface DemoAccountListProps {
  accounts: DemoAccountOption[];
  /** Mobile of the account whose OTP is being sent. */
  pendingMobile: string | null;
  onSelect: (mobile: string) => void;
}
