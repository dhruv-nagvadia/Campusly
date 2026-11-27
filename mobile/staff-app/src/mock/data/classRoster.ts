import { daysFromNow } from '@/mock/data/dates';
import type { ClassAttendance, RosterStudent } from '@/redux/api/attendance/types';

/**
 * Class 5-A of Demo School Bopal (class teacher Isha Menon). Generated demo names; Aarav Sharma is roll 12 (demo cast).
 * Draft marks: everyone present except two absent, as the teacher sees it before submitting.
 */
const NAMES = [
  'Aanya Patel', 'Arjun Mehta', 'Diya Shah', 'Kabir Joshi', 'Meera Iyer', 'Ishaan Desai', 'Kavya Nair', 'Rohan Bhatt',
  'Saanvi Rao', 'Vihaan Kapoor', 'Anika Trivedi', 'Aarav Sharma', 'Myra Pandya', 'Reyansh Gupta', 'Tara Menon', 'Advait Kulkarni',
  'Siya Parikh', 'Aditya Vora', 'Navya Reddy', 'Krish Malhotra', 'Riya Dave', 'Ayaan Chauhan', 'Ira Bose', 'Dhruv Saxena',
  'Pari Jain', 'Atharv Pillai', 'Kiara Shetty', 'Shaurya Rathod', 'Avni Mistry', 'Yash Solanki', 'Zara Khan', 'Om Prajapati',
  'Aditi Chawla', 'Laksh Thakkar', 'Nisha Raval', 'Parth Modi', 'Ritika Sinha', 'Veer Bhagat',
];

const ABSENT_ROLLS = [3, 27];

export const buildClassAttendance = (): ClassAttendance => ({
  classLabel: 'Class 5-A',
  periodLabel: 'Period 1',
  date: daysFromNow(0),
  markBy: daysFromNow(0, 9, 15),
  submittedAt: null,
  students: NAMES.map(
    (name, index): RosterStudent => ({
      id: `stu_5a_${index + 1}`,
      roll: index + 1,
      name,
      mark: ABSENT_ROLLS.includes(index + 1) ? 'A' : 'P',
    }),
  ),
});
