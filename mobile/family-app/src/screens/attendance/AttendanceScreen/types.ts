import type { DayStatus } from '@/redux/api/attendance/types';

export interface CalendarCell {
  key: string;
  day: number | null;
  status: DayStatus | null;
  isToday: boolean;
}

export interface MarkedDay {
  date: string;
  label: string;
  status: DayStatus;
  note: string;
}
