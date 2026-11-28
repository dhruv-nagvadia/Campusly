export type DayStatus = 'present' | 'absent' | 'late' | 'holiday' | 'weekend' | 'future';

export interface AttendanceDay {
  date: string;
  status: DayStatus;
  /** Holiday name or absence reason. */
  note: string | null;
}

export interface AttendanceSummary {
  present: number;
  absent: number;
  late: number;
  holidays: number;
  /** Present + late over school days so far, 0 to 100. */
  percent: number;
}

export interface AttendanceMonth {
  /** "2026-11" */
  month: string;
  label: string;
  days: AttendanceDay[];
  summary: AttendanceSummary;
  yearPercent: number;
  canGoNext: boolean;
}
