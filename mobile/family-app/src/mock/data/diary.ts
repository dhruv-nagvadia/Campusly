import { daysFromNow } from '@/mock/data/dates';
import { TEACHERS } from '@/mock/data/people';
import type { DiaryEntry, HomeworkEntry } from '@/redux/api/diary/types';

const hw = (
  id: string,
  subject: string,
  title: string,
  details: string,
  postedDay: number,
  postedTime: [number, number],
  dueDay: number,
  done: boolean,
  instructions: string[] = [],
  attachment: HomeworkEntry['attachment'] = null,
): HomeworkEntry => ({
  kind: 'homework',
  id,
  subject,
  title,
  details,
  postedAt: daysFromNow(postedDay, postedTime[0], postedTime[1]),
  dueDate: daysFromNow(dueDay),
  teacherName: TEACHERS[subject],
  attachment,
  done,
  instructions,
});

export const buildDiary = (): DiaryEntry[] => [
  hw('hw_eng_06', 'English', 'Write 10 sentences about your family', 'Use the new words from Lesson 6. Write neatly in the notebook.', 0, [9, 15], 1, false, [
    'Use at least five words from the Lesson 6 word list.',
    'Underline the new words in pencil.',
    'Ask a family member to read it with you.',
  ]),
  hw('hw_math_07', 'Maths', 'Worksheet 7, questions 1 to 10', 'Fractions: add and subtract like fractions.', 0, [9, 40], 2, false, [
    'Show every step.',
    'Questions 9 and 10 are bonus.',
  ], { name: 'worksheet-7.pdf', sizeLabel: '240 KB' }),
  hw('hw_sci_09', 'Science', 'Draw and label the parts of a plant', 'Root, stem, leaf, flower and fruit. Colour the drawing.', -1, [11, 5], 1, false, [
    'Use an A4 sheet.',
    'Write one line about the job of each part.',
  ]),
  hw('hw_hin_05', 'Hindi', 'Paragraph: मेरा विद्यालय', 'Write 8 to 10 lines about your school in Hindi.', -1, [12, 30], 0, false),
  {
    kind: 'note',
    id: 'note_reading',
    title: 'Note from class teacher',
    text: "Aarav did very well in today's reading. Please keep reading with him for 15 minutes daily.",
    postedAt: daysFromNow(-1, 15, 10),
    teacherName: TEACHERS.English,
    read: false,
    threadId: 'chat_isha',
  },
  hw('hw_sst_04', 'Social Science', 'Map work: rivers of Gujarat', 'Mark Sabarmati, Narmada, Tapi and Mahi on the outline map.', -2, [10, 20], -1, true),
  hw('hw_guj_03', 'Gujarati', 'Learn the poem, lines 1 to 8', 'Recitation in class on Monday.', -2, [12, 0], 1, true),
  hw('hw_math_06', 'Maths', 'Exercise 4.2, questions 1 to 12', 'Equivalent fractions.', -4, [9, 35], -2, true, [], { name: 'exercise-4-2.pdf', sizeLabel: '180 KB' }),
  hw('hw_eng_05', 'English', 'Reading log: chapter 3', 'Write the new words and their meanings.', -4, [9, 10], -2, true),
  {
    kind: 'note',
    id: 'note_retest',
    title: 'Note from Maths teacher',
    text: 'Aarav missed the Maths class test on Wednesday. The retest is on Monday in the first period.',
    postedAt: daysFromNow(-5, 14, 0),
    teacherName: TEACHERS.Maths,
    read: true,
    threadId: 'chat_dipti',
  },
  hw('hw_cmp_02', 'Computer', 'Type a short paragraph', 'Type 5 lines about your favourite festival and save it.', -6, [13, 0], -3, true),
  hw('hw_sci_08', 'Science', 'Water cycle chart', 'Draw the water cycle with arrows and labels.', -7, [11, 0], -4, true),
];
