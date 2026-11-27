import { daysFromNow } from '@/mock/data/dates';
import type { DiaryEntry } from '@/redux/api/diary/types';
import type { FeeInstalment, FeeReceipt, FeeStudent } from '@/redux/api/fees/types';
import type { HomeEvent } from '@/redux/api/home/types';
import type { ChatThread, Circular } from '@/redux/api/messages/types';

/** Family of Nirav Sharma (demo cast): son Aarav Sharma, Class 5-A, roll 12, class teacher Isha Menon. */

export const AARAV: FeeStudent = { id: 'stu_aarav', shortLabel: 'Aarav · 5-A' };

/** Fee dates are fixed: they belong to academic year 2026-27. */
export const INSTALMENTS: FeeInstalment[] = [
  { id: 'ins_t1', title: 'Term 1 tuition', amount: 36800, status: 'paid', dueDate: '2026-06-10T00:00:00', paidOn: '2026-06-08T11:20:00' },
  { id: 'ins_t2', title: 'Term 2 tuition', amount: 18400, status: 'due', dueDate: '2026-12-10T00:00:00', paidOn: null },
  { id: 'ins_tr4', title: 'Transport · Jan-Mar', amount: 6500, status: 'upcoming', dueDate: '2027-01-10T00:00:00', paidOn: null },
];

export const RECEIPTS: FeeReceipt[] = [
  { id: 'rcp_0412', number: 'BOP/26-27/0412', paidOn: '2026-06-08T11:20:00', amount: 36800 },
  { id: 'rcp_0157', number: 'BOP/26-27/0157', paidOn: '2026-04-12T10:05:00', amount: 4500 },
];

export const UPCOMING: HomeEvent[] = [
  { id: 'evt_ptm', title: 'Parent-teacher meeting', startsAt: '2026-12-05T10:00:00' },
  { id: 'evt_annual', title: 'Annual Day', startsAt: '2026-12-19T17:30:00' },
];

export const buildDiary = (): DiaryEntry[] => [
  {
    kind: 'homework',
    id: 'hw_eng_06',
    subject: 'English',
    title: 'Write 10 sentences about your family',
    details: 'Use the new words from Lesson 6. Write neatly in the notebook.',
    postedAt: daysFromNow(0, 9, 15),
    dueDate: daysFromNow(1),
    teacherName: 'Isha Menon',
    attachment: null,
    done: false,
  },
  {
    kind: 'homework',
    id: 'hw_math_07',
    subject: 'Maths',
    title: 'Worksheet 7, questions 1 to 10',
    details: '',
    postedAt: daysFromNow(0, 9, 40),
    dueDate: daysFromNow(2),
    teacherName: 'Dipti Thakkar',
    attachment: { name: 'worksheet-7.pdf', sizeLabel: '240 KB' },
    done: false,
  },
  {
    kind: 'note',
    id: 'note_reading',
    title: 'Note from class teacher',
    text: "Aarav did very well in today's reading. Please keep reading with him for 15 minutes daily.",
    postedAt: daysFromNow(-1, 15, 10),
    teacherName: 'Isha Menon',
    read: false,
  },
];

export const buildCirculars = (): Circular[] => [
  {
    id: 'cir_annual',
    title: 'Annual Day 2026 – consent form',
    preview: 'Please confirm if Aarav will take part in the dance on 19 December.',
    sentAt: daysFromNow(0, 8, 30),
    category: 'event',
    read: false,
    tag: { label: 'Reply needed', tone: 'warning' },
  },
  {
    id: 'cir_uniform',
    title: 'Winter uniform from 1 December',
    preview: 'Students may wear the school sweater and blazer from 1 December.',
    sentAt: daysFromNow(-3, 12, 0),
    category: 'notice',
    read: true,
    tag: null,
  },
  {
    id: 'cir_holiday',
    title: 'Holiday on 25 December',
    preview: 'The school will remain closed for Christmas. Classes resume on 26 December.',
    sentAt: daysFromNow(-6, 11, 0),
    category: 'holiday',
    read: true,
    tag: null,
  },
  {
    id: 'cir_fees',
    title: 'Term 2 fee reminder',
    preview: 'The Term 2 instalment is due on 10 December. Pay in the app or at the fee counter.',
    sentAt: daysFromNow(-9, 10, 0),
    category: 'fees',
    read: true,
    tag: { label: 'Fees', tone: 'neutral' },
  },
];

export const buildThreads = (): ChatThread[] => [
  {
    id: 'chat_isha',
    teacherName: 'Isha Menon',
    initials: 'IM',
    roleLabel: 'Class teacher, 5-A',
    lastMessage: 'Sure, I will share the reading list tomorrow.',
    lastAt: daysFromNow(-1, 16, 20),
    unread: 0,
    replyWindow: 'Replies between 8 am and 6 pm',
  },
];
