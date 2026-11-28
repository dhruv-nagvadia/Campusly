import type { Absentee, ClassAttendanceSummary } from '@/redux/api/schoolAttendance/types';

/** Demo School Bopal today. Class 5-A comes from the live roster; the others are generated. */
const absentee = (id: string, roll: number, name: string, parentName: string, mobile: string, reason: string | null = null): Absentee => ({
  id, roll, name, parentName, parentMobile: mobile, reason,
});

export const OTHER_CLASSES: ClassAttendanceSummary[] = [
  { id: 'c_nur', classLabel: 'Nursery', teacher: 'Rina Shah', present: 28, total: 30, marked: true, absentees: [absentee('a1', 4, 'Mira Doshi', 'Pooja Doshi', '9825072011'), absentee('a2', 17, 'Neel Gandhi', 'Amit Gandhi', '9825072012')] },
  { id: 'c_1a', classLabel: 'Class 1-A', teacher: 'Payal Mehta', present: 33, total: 34, marked: true, absentees: [absentee('a3', 9, 'Riya Kothari', 'Sejal Kothari', '9825072013', 'Fever')] },
  { id: 'c_2c', classLabel: 'Class 2-C', teacher: 'Nikhil Rao', present: 31, total: 32, marked: true, absentees: [absentee('a4', 21, 'Arnav Sheth', 'Harsh Sheth', '9825072014')] },
  { id: 'c_3b', classLabel: 'Class 3-B', teacher: 'Sneha Vyas', present: 35, total: 36, marked: true, absentees: [absentee('a5', 12, 'Diya Kapadia', 'Ketan Kapadia', '9825072015', 'Family function')] },
  { id: 'c_4a', classLabel: 'Class 4-A', teacher: 'Isha Menon', present: 35, total: 36, marked: true, absentees: [absentee('a6', 30, 'Aryan Desai', 'Mehul Desai', '9825072016')] },
  { id: 'c_5b', classLabel: 'Class 5-B', teacher: 'Dipti Thakkar', present: 36, total: 37, marked: true, absentees: [absentee('a7', 8, 'Ved Parmar', 'Jignesh Parmar', '9825072017')] },
  { id: 'c_6a', classLabel: 'Class 6-A', teacher: 'Manish Chauhan', present: 37, total: 40, marked: true, absentees: [absentee('a8', 3, 'Zoya Khan', 'Imran Khan', '9825072018'), absentee('a9', 22, 'Hetvi Patel', 'Rakesh Patel', '9825072019', 'Fever'), absentee('a10', 35, 'Jay Soni', 'Bharat Soni', '9825072020')] },
  { id: 'c_7b', classLabel: 'Class 7-B', teacher: 'Pooja Raval', present: 0, total: 41, marked: false, absentees: [] },
  { id: 'c_8a', classLabel: 'Class 8-A', teacher: 'Hetal Joshi', present: 40, total: 42, marked: true, absentees: [absentee('a11', 14, 'Kiaan Mody', 'Nirali Mody', '9825072021'), absentee('a12', 29, 'Saanvi Dave', 'Chirag Dave', '9825072022')] },
  { id: 'c_9c', classLabel: 'Class 9-C', teacher: 'Jignesh Patel', present: 0, total: 40, marked: false, absentees: [] },
  { id: 'c_10a', classLabel: 'Class 10-A', teacher: 'Sunita Vyas', present: 41, total: 42, marked: true, absentees: [absentee('a13', 18, 'Reyansh Amin', 'Tushar Amin', '9825072023', 'Medical')] },
  { id: 'c_12s', classLabel: 'Class 12 Science', teacher: 'Anil Bhatt', present: 39, total: 42, marked: true, absentees: [absentee('a14', 5, 'Krisha Shah', 'Manan Shah', '9825072024'), absentee('a15', 26, 'Dev Mistry', 'Paresh Mistry', '9825072025'), absentee('a16', 40, 'Tanvi Rana', 'Hiren Rana', '9825072026')] },
];

export const WEEK_PERCENT = [
  { day: 'Mon', percent: 94 },
  { day: 'Tue', percent: 96 },
  { day: 'Wed', percent: 93 },
  { day: 'Thu', percent: 95 },
  { day: 'Fri', percent: 97 },
];

/** 5-A parents for the live roster's absentees (generated names). */
export const PARENTS_5A: Record<number, { name: string; mobile: string }> = {
  3: { name: 'Komal Shah', mobile: '9825071003' },
  27: { name: 'Bhavesh Rathod', mobile: '9825071027' },
};
