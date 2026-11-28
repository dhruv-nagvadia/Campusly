import type { LeaveStatus } from '@/redux/api/me/types';
import type { ToneName } from '@/utils/types';

export interface LeaveRow {
  id: string;
  title: string;
  dates: string;
  reason: string;
  status: LeaveStatus;
  statusLabel: string;
  tone: ToneName;
  decided: string;
}
