import type { DayStatus } from '@/redux/api/me/types';

export interface RecentRow {
  date: string;
  label: string;
  times: string;
  status: DayStatus;
}
