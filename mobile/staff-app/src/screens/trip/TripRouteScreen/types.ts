import type { StopStatus } from '@/redux/api/trip/types';

export interface RouteStopRow {
  id: string;
  index: number;
  name: string;
  time: string;
  students: number;
  status: StopStatus;
  isLast: boolean;
}
