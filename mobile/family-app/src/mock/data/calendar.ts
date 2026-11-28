import type { SchoolEvent } from '@/redux/api/calendar/types';

/** School calendar 2026-27 (fixed dates). */
export const EVENTS: SchoolEvent[] = [
  { id: 'evt_ptm', title: 'Parent-teacher meeting', startsAt: '2026-12-05T10:00:00', endsAt: '2026-12-05T13:00:00', allDay: false, category: 'meeting', location: 'Class 5-A', note: 'Half-yearly report cards will be discussed.' },
  { id: 'evt_ut2', title: 'Unit Test 2 begins', startsAt: '2026-12-08T09:00:00', endsAt: '2026-12-14T10:30:00', allDay: false, category: 'exam', location: 'Classrooms', note: 'Maths first. Date sheet in Messages.' },
  { id: 'evt_sci', title: 'Science exhibition', startsAt: '2026-12-12T09:30:00', endsAt: '2026-12-12T12:30:00', allDay: false, category: 'event', location: 'Activity hall', note: 'Parents are welcome.' },
  { id: 'evt_sports', title: 'Annual Sports Day', startsAt: '2026-12-15T08:00:00', endsAt: '2026-12-15T12:00:00', allDay: false, category: 'sports', location: 'School ground', note: 'Sports uniform and water bottle.' },
  { id: 'evt_annual', title: 'Annual Day', startsAt: '2026-12-19T17:30:00', endsAt: '2026-12-19T20:00:00', allDay: false, category: 'event', location: 'School auditorium', note: 'Class 5 folk dance at 6:15 pm.' },
  { id: 'evt_xmas', title: 'Christmas holiday', startsAt: '2026-12-25T00:00:00', endsAt: null, allDay: true, category: 'holiday', location: 'School closed', note: '' },
  { id: 'evt_winter', title: 'Winter break', startsAt: '2026-12-28T00:00:00', endsAt: '2027-01-02T00:00:00', allDay: true, category: 'holiday', location: 'School closed', note: 'Classes resume on 4 January.' },
  { id: 'evt_uttarayan', title: 'Uttarayan holiday', startsAt: '2027-01-14T00:00:00', endsAt: '2027-01-15T00:00:00', allDay: true, category: 'holiday', location: 'School closed', note: '' },
  { id: 'evt_republic', title: 'Republic Day celebration', startsAt: '2027-01-26T08:00:00', endsAt: '2027-01-26T10:00:00', allDay: false, category: 'event', location: 'School ground', note: 'Flag hoisting at 8:00 am.' },
];

/** Unit Test 2 date sheet for Class 5 (fixed dates). */
export const DATE_SHEET = [
  { id: 'ds_math', subject: 'Maths', startsAt: '2026-12-08T09:00:00', room: 'Room 12', syllabus: 'Chapters 3 and 4: fractions' },
  { id: 'ds_sci', subject: 'Science', startsAt: '2026-12-09T09:00:00', room: 'Room 12', syllabus: 'Plants, water cycle' },
  { id: 'ds_eng', subject: 'English', startsAt: '2026-12-10T09:00:00', room: 'Room 12', syllabus: 'Lessons 5 and 6, grammar: tenses' },
  { id: 'ds_sst', subject: 'Social Science', startsAt: '2026-12-11T09:00:00', room: 'Room 12', syllabus: 'Rivers and maps of Gujarat' },
  { id: 'ds_hin', subject: 'Hindi', startsAt: '2026-12-12T09:00:00', room: 'Room 12', syllabus: 'पाठ 4 और 5, निबंध' },
  { id: 'ds_guj', subject: 'Gujarati', startsAt: '2026-12-14T09:00:00', room: 'Room 12', syllabus: 'Poem 3, letter writing' },
];
