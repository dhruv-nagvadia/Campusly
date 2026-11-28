import type { AttendanceDay, DayStatus } from '@/redux/api/attendance/types';

/** School year starts in June. Sundays are off. */
export const YEAR_START = '2026-06-08';

export const HOLIDAYS: Record<string, string> = {
  '2026-08-15': 'Independence Day',
  '2026-08-28': 'Raksha Bandhan',
  '2026-09-04': 'Janmashtami',
  '2026-10-02': 'Gandhi Jayanti',
  '2026-10-20': 'Dussehra',
  ...Object.fromEntries(['07', '08', '09', '10', '11', '12', '13', '14', '15'].map((d) => [`2026-11-${d}`, 'Diwali vacation'])),
  '2026-12-25': 'Christmas',
};

export const ABSENT: Record<string, string> = {
  '2026-07-14': 'Fever',
  '2026-09-03': 'Fever',
  '2026-11-18': 'Family function',
};

export const LATE: Record<string, string> = {
  '2026-08-21': 'Bus late',
  '2026-10-07': 'Arrived 8:20 am',
  '2026-11-24': 'Arrived 8:15 am',
};

const pad = (n: number) => String(n).padStart(2, '0');
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const dayStatus = (date: Date, today: Date): { status: DayStatus; note: string | null } => {
  const key = isoDay(date);
  if (key < YEAR_START) return { status: 'future', note: null };
  if (date.getDay() === 0) return { status: 'weekend', note: null };
  if (HOLIDAYS[key]) return { status: 'holiday', note: HOLIDAYS[key] };
  if (key > isoDay(today)) return { status: 'future', note: null };
  if (ABSENT[key]) return { status: 'absent', note: ABSENT[key] };
  if (LATE[key]) return { status: 'late', note: LATE[key] };
  return { status: 'present', note: null };
};

export const monthDays = (year: number, month: number, today: Date): AttendanceDay[] => {
  const days: AttendanceDay[] = [];
  const count = new Date(year, month + 1, 0).getDate();
  for (let day = 1; day <= count; day += 1) {
    const date = new Date(year, month, day);
    days.push({ date: `${isoDay(date)}T00:00:00`, ...dayStatus(date, today) });
  }
  return days;
};
