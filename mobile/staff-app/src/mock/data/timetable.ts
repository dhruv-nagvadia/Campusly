import { daysFromNow } from '@/mock/data/dates';
import type { Period, TimetableDay } from '@/redux/api/timetable/types';

const SLOTS: [string, string][] = [
  ['9:00 am', '9:40 am'], ['9:40 am', '10:20 am'], ['10:40 am', '11:20 am'], ['11:20 am', '12:00 pm'],
  ['12:10 pm', '12:50 pm'], ['12:50 pm', '1:30 pm'],
];

/** Isha Menon's week. [subject, class, room] per slot; null = free period. */
const WEEK: (([string, string, string]) | null)[][] = [
  [['English', 'Class 5-A', 'Room 12'], null, ['Maths', 'Class 5-B', 'Room 14'], ['English', 'Class 4-A', 'Room 9'], null, ['English', 'Class 5-A', 'Room 12']],
  [['English', 'Class 5-A', 'Room 12'], ['English', 'Class 4-A', 'Room 9'], null, ['Maths', 'Class 5-B', 'Room 14'], ['Library', 'Class 5-A', 'Library'], null],
  [['English', 'Class 5-A', 'Room 12'], null, ['Maths', 'Class 5-B', 'Room 14'], ['English', 'Class 4-A', 'Room 9'], ['English', 'Class 5-A', 'Room 12'], null],
  [['English', 'Class 5-A', 'Room 12'], ['Maths', 'Class 5-B', 'Room 14'], null, ['English', 'Class 4-A', 'Room 9'], null, ['Activity', 'Class 5-A', 'Activity hall']],
  [['English', 'Class 5-A', 'Room 12'], null, ['Maths', 'Class 5-B', 'Room 14'], ['English', 'Class 4-A', 'Room 9'], ['English', 'Class 5-A', 'Room 12'], null],
  [['English', 'Class 5-A', 'Room 12'], ['English', 'Class 4-A', 'Room 9'], ['Maths', 'Class 5-B', 'Room 14'], null, null, null],
];

const LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const buildWeek = (): { todayKey: string; days: TimetableDay[] } => {
  const today = new Date();
  const mondayOffset = -((today.getDay() + 6) % 7);
  const days = WEEK.map((slots, index): TimetableDay => {
    const periods: Period[] = [];
    slots.forEach((slot, s) => {
      if (s === 2) periods.push({ id: `brk_${index}`, start: '10:20 am', end: '10:40 am', kind: 'break', subject: 'Short break', classLabel: '', room: '' });
      periods.push(
        slot
          ? { id: `p_${index}_${s}`, start: SLOTS[s][0], end: SLOTS[s][1], kind: 'class', subject: slot[0], classLabel: slot[1], room: slot[2] }
          : { id: `p_${index}_${s}`, start: SLOTS[s][0], end: SLOTS[s][1], kind: 'free', subject: 'Free period', classLabel: '', room: 'Staff room' },
      );
    });
    return { key: LABELS[index].toLowerCase(), label: LABELS[index], date: daysFromNow(mondayOffset + index), periods };
  });
  const todayIndex = (today.getDay() + 6) % 7;
  return { todayKey: LABELS[Math.min(todayIndex, 5)].toLowerCase(), days };
};
