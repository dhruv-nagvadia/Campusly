import { autoLockDate, monthOf, MONTH_LOCKED_TEXT } from '@/domain/staffAttendance';
import type { AttendanceMonthRecord, MockDb } from './db';
import { HttpError } from './http';

/**
 * The lock of a staff attendance month (Flow 13d, R45), kept apart from the service so the leave code can ask it without a cycle.
 * Locked by HR is "explicit". A month also locks itself on the cut-off day of the next month unless HR keeps it open (derived when read).
 */

export const monthRecordOf = (db: MockDb, schoolId: string, month: string): AttendanceMonthRecord | undefined => db.attendanceMonths.find((m) => m.schoolId === schoolId && m.month === month);

/** Locked by HR. */
export const explicitlyLocked = (db: MockDb, schoolId: string, date: string): boolean => monthRecordOf(db, schoolId, monthOf(date))?.status === 'Locked';

/** Locked by HR, or past the cut-off day of the next month and not kept open. */
export function lockedOn(db: MockDb, schoolId: string, date: string, today: string, cutoffDay: number): boolean {
  const month = monthOf(date);
  const rec = monthRecordOf(db, schoolId, month);
  if (rec?.status === 'Locked') return true;
  if (rec?.keepOpen) return false;
  return month < monthOf(today) && today >= autoLockDate(month, cutoffDay);
}

/** The first month between two dates that HR has closed, or null. */
export function lockedMonthOf(db: MockDb, schoolId: string, from: string, to: string): string | null {
  for (let m = monthOf(from); m <= monthOf(to); m = m.slice(5, 7) === '12' ? `${Number(m.slice(0, 4)) + 1}-01` : `${m.slice(0, 5)}${String(Number(m.slice(5, 7)) + 1).padStart(2, '0')}`) {
    if (monthRecordOf(db, schoolId, m)?.status === 'Locked') return m;
  }
  return null;
}

/** Leave decisions and applications refuse a date in a month HR has closed (R45). The automatic lock only applies to punches and marks. */
export function assertMonthOpenForLeave(db: MockDb, schoolId: string, from: string, to: string): void {
  const m = lockedMonthOf(db, schoolId, from, to);
  if (m) throw new HttpError(409, 'MONTH_LOCKED', MONTH_LOCKED_TEXT(m));
}
