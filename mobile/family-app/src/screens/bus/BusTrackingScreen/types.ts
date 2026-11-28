import type { StopStatus } from '@/redux/api/bus/types';

export interface StopRow {
  id: string;
  name: string;
  time: string;
  status: StopStatus;
  isMyStop: boolean;
  isLast: boolean;
}
