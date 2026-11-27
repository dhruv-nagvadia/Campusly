import { afterAll, vi } from 'vitest';
import { getDb, useFreshMockDb } from '@/mock';
import { dayOf } from '@/mock/collectionService';
import { calendarKind } from '@/mock/staffAttendanceService';
import { ttDayOf } from '@/mock/timetableService';

/** Not a React hook; the alias keeps the hooks lint rule from reading the `use` prefix as one. */
const resetDb = useFreshMockDb;

const isWorking = (): boolean => {
  const today = dayOf(Date.now());
  return calendarKind(getDb(), 'sch_bop', today).kind === 'working' && !!ttDayOf(today);
};

/**
 * Many mock tests need today to be a school day of Demo School Bopal (a register to take, a punch to make, a leave to count).
 * When the real day is a holiday or a Sunday, the clock is set back to the latest working day (10:00 IST) for this test file, so the
 * suite does not depend on the calendar. On a school day nothing changes. Call once at the top of a test file.
 */
export function pinWorkingDay(): void {
  const real = Date.now();
  for (let back = 0; back < 14; back++) {
    vi.setSystemTime(real - back * 86_400_000);
    vi.setSystemTime(new Date(`${dayOf(Date.now())}T10:00:00+05:30`));
    resetDb();
    if (isWorking()) break;
  }
  afterAll(() => vi.useRealTimers());
}
