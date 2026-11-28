import { daysFromNow } from '@/mock/data/dates';
import type { HomeworkState } from '@/mock/types';
import type { HomeworkClassOption, HomeworkStudentStatus } from '@/redux/api/homework/types';

/** Classes Isha Menon teaches (matches her timetable). */
export const HOMEWORK_OPTIONS: HomeworkClassOption[] = [
  { classLabel: 'Class 5-A', subjects: ['English'] },
  { classLabel: 'Class 5-B', subjects: ['Maths'] },
  { classLabel: 'Class 4-A', subjects: ['English'] },
];


const statuses = (total: number, submitted: number, checked: number): HomeworkStudentStatus[] =>
  Array.from({ length: total }, (_, i) => (i < checked ? 'checked' : i < submitted ? 'submitted' : 'pending'));

const hw = (id: string, classLabel: string, subject: string, title: string, details: string, assignedDay: number, dueDay: number, total: number, submitted: number, checked: number, hasAttachment = false): HomeworkState => ({
  item: { id, classLabel, subject, title, details, assignedAt: daysFromNow(assignedDay, 9, 15), dueDate: daysFromNow(dueDay), hasAttachment, total, submitted, checked },
  statuses: statuses(total, submitted, checked),
  submittedAt: daysFromNow(Math.min(0, dueDay), 8, 20),
});

export const buildHomework = (): HomeworkState[] => [
  hw('thw_1', 'Class 5-A', 'English', 'Write 10 sentences about your family', 'Use the new words from Lesson 6. Write neatly in the notebook.', 0, 1, 38, 21, 0),
  hw('thw_2', 'Class 4-A', 'English', 'Reading log: chapter 3', 'Write the new words and their meanings.', -2, 0, 36, 35, 20),
  hw('thw_3', 'Class 5-B', 'Maths', 'Worksheet 6: fractions', 'Questions 1 to 15. Show every step.', -3, -1, 37, 37, 37, true),
  hw('thw_4', 'Class 5-A', 'English', 'Lesson 5: question answers', 'Answer questions 1 to 8 in full sentences.', -6, -3, 38, 38, 38),
];
