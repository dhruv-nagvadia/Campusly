import { daysFromNow } from '@/mock/data/dates';
import type { ChatThreadState } from '@/mock/types';
import type { ChatMessage } from '@/redux/api/chat/types';


const m = (id: string, from: ChatMessage['from'], text: string, day: number, h: number, min: number): ChatMessage => ({
  id,
  from,
  text,
  at: daysFromNow(day, h, min),
});

export const buildChats = (): ChatThreadState[] => [
  {
    thread: { id: 'ct_nirav', parentName: 'Nirav Sharma', initials: 'NS', studentLabel: 'Father of Aarav Sharma · 5-A', unread: 1 },
    messages: [
      m('n1', 'teacher', 'Good morning! Aarav did very well in today’s maths quiz.', -2, 9, 12),
      m('n2', 'parent', 'Thank you ma’am! He was practising all week.', -2, 9, 20),
      m('n3', 'teacher', 'Please send his art project by Friday.', -2, 9, 22),
      m('n4', 'parent', 'Sure, we will send it on Thursday.', -2, 9, 25),
      m('n5', 'parent', 'Could you share the reading list for the winter break?', 0, 7, 45),
    ],
  },
  {
    thread: { id: 'ct_komal', parentName: 'Komal Shah', initials: 'KS', studentLabel: 'Mother of Diya Shah · 5-A', unread: 1 },
    messages: [
      m('k1', 'parent', 'Good morning ma’am. Diya has fever, she will be absent today.', 0, 7, 10),
    ],
  },
  {
    thread: { id: 'ct_vikram', parentName: 'Vikram Joshi', initials: 'VJ', studentLabel: 'Father of Kabir Joshi · 5-A', unread: 0 },
    messages: [
      m('v1', 'parent', 'Is the Science exhibition model to be made at home?', -3, 18, 5),
      m('v2', 'teacher', 'Yes, at home. Please keep it small enough to carry.', -2, 8, 30),
      m('v3', 'parent', 'Thank you, noted.', -2, 8, 41),
    ],
  },
  {
    thread: { id: 'ct_hetal', parentName: 'Hetal Patel', initials: 'HP', studentLabel: 'Mother of Aanya Patel · 5-A', unread: 0 },
    messages: [
      m('h1', 'teacher', 'Aanya was chosen for the Annual Day dance. Rehearsals start on 14 December.', -5, 13, 0),
      m('h2', 'parent', 'That’s lovely news, thank you!', -5, 13, 20),
    ],
  },
];

export const PARENT_REPLIES = ['Thank you ma’am, noted.', 'Okay, thank you for letting us know.', 'Sure, we will do that.'];
