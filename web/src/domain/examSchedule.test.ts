import { describe, expect, it } from 'vitest';
import {
  changeMessage,
  changePhrase,
  checkPapers,
  countdown,
  csvOf,
  daysToFirst,
  isTime,
  isUrgentChange,
  reminderMessage,
  reminderWindow,
  reportingFor,
  rowCheck,
  sentMessage,
  suggestSchedule,
  syllabusText,
  ticketMissing,
  toMin,
  type CheckPaperInput,
} from './examSchedule';

/** Flow 15a-2: the pure rules of the date sheet (checks, suggested dates, countdown, urgent test, messages, ticket details, CSV). */

const row = (id: string, date: string | null, start: string | null, end: string | null, noTeacher = false): CheckPaperInput => ({ id, subject: id, date, start, end, noTeacher });
const ctx = (over: Partial<Parameters<typeof checkPapers>[1]> = {}): Parameters<typeof checkPapers>[1] => ({
  dayOff: (d) => (d === '2026-11-08' ? 'Holiday: Diwali' : d === '2026-11-01' ? 'Weekly off' : null),
  yearStart: '2026-04-01',
  yearEnd: '2027-03-31',
  exam: { from: null, to: null },
  allowTwo: false,
  ...over,
});

describe('15a-2 times', () => {
  it('reads and orders times', () => {
    expect(isTime('09:30')).toBe(true);
    expect(isTime('9:30')).toBe(false);
    expect(isTime('24:00')).toBe(false);
    expect(toMin('09:30')).toBe(570);
    expect(reportingFor('09:00', 15)).toBe('08:45');
    expect(reportingFor('00:10', 15)).toBe('00:00');
  });
});

describe('15a-2 paper checks', () => {
  it('passes a clean row and warns about a missing date or teacher', () => {
    const out = checkPapers([row('a', '2026-11-03', '09:00', '11:00'), row('b', null, null, null), row('c', '2026-11-04', '09:00', '11:00', true)], ctx());
    expect(out.a?.[0]?.code).toBe('ok');
    expect(out.b?.[0]).toMatchObject({ state: 'warn', code: 'no_date' });
    expect(out.c?.[0]).toMatchObject({ state: 'warn', code: 'no_teacher' });
  });

  it('fails a holiday, a weekly off and a date outside the year', () => {
    const out = checkPapers([row('a', '2026-11-08', '09:00', '11:00'), row('b', '2026-11-01', '09:00', '11:00'), row('c', '2028-01-01', '09:00', '11:00')], ctx());
    expect(out.a?.[0]).toMatchObject({ state: 'fail', code: 'day_off', text: 'Holiday: Diwali' });
    expect(out.b?.[0]).toMatchObject({ state: 'fail', code: 'day_off', text: 'Weekly off' });
    expect(out.c?.[0]).toMatchObject({ state: 'fail', code: 'outside_year' });
  });

  it('fails two papers on a day unless two a day is allowed and the times do not overlap', () => {
    const rows = [row('a', '2026-11-03', '09:00', '11:00'), row('b', '2026-11-03', '13:00', '15:00')];
    expect(checkPapers(rows, ctx()).a?.[0]).toMatchObject({ state: 'fail', code: 'two_on_day' });
    expect(checkPapers(rows, ctx({ allowTwo: true })).a?.[0]?.code).toBe('ok');
    const clash = [row('a', '2026-11-03', '09:00', '11:00'), row('b', '2026-11-03', '10:00', '12:00')];
    expect(checkPapers(clash, ctx({ allowTwo: true })).a?.[0]).toMatchObject({ state: 'fail', code: 'time_clash', text: 'Time clash with b' });
  });

  it('only warns about a date outside the exam dates', () => {
    const out = checkPapers([row('a', '2026-12-20', '09:00', '11:00')], ctx({ exam: { from: '2026-12-01', to: '2026-12-10' } }));
    expect(out.a?.[0]).toMatchObject({ state: 'warn', code: 'outside_exam' });
    expect(rowCheck(out.a ?? []).state).toBe('warn');
  });

  it('shows the first failure before a warning in the one chip of a row', () => {
    const out = checkPapers([row('a', '2026-11-08', '09:00', '11:00', true)], ctx());
    expect(rowCheck(out.a ?? [])).toMatchObject({ state: 'fail', code: 'day_off' });
  });
});

describe('15a-2 suggested dates', () => {
  const papers = ['English', 'Maths', 'Science', 'Hindi'].map((name, i) => ({ id: `p${i}`, name }));
  it('puts one paper a day in order', () => {
    const out = suggestSchedule({ papers, days: ['2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'], twoPapersADay: false, start: '09:00', minutes: 120 });
    expect(out.unplaced).toHaveLength(0);
    expect(out.rows.map((r) => r.date)).toEqual(['2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06']);
    expect(out.rows[0]).toMatchObject({ start: '09:00', end: '11:00' });
  });
  it('uses a second sitting a day when asked', () => {
    const out = suggestSchedule({ papers, days: ['2026-11-03', '2026-11-04'], twoPapersADay: true, start: '09:00', minutes: 120 });
    expect(out.unplaced).toHaveLength(0);
    expect(out.rows.map((r) => `${r.date} ${r.start}`)).toEqual(['2026-11-03 09:00', '2026-11-03 13:00', '2026-11-04 09:00', '2026-11-04 13:00']);
  });
  it('lists the papers that do not fit', () => {
    const out = suggestSchedule({ papers, days: ['2026-11-03', '2026-11-04'], twoPapersADay: false, start: '09:00', minutes: 120 });
    expect(out.rows).toHaveLength(2);
    expect(out.unplaced.map((u) => u.name)).toEqual(['Science', 'Hindi']);
  });
});

describe('15a-2 countdown and urgent test', () => {
  it('counts days to the first paper', () => {
    expect(daysToFirst('2026-11-01', '2026-11-13')).toBe(12);
    expect(countdown('2026-11-01', '2026-11-13', '2026-11-20')).toMatchObject({ state: 'before', days: 12, text: '12 days to go' });
    expect(countdown('2026-11-12', '2026-11-13', '2026-11-20').text).toBe('1 day to go');
    expect(countdown('2026-11-13', '2026-11-13', '2026-11-20').state).toBe('today');
    expect(countdown('2026-11-15', '2026-11-13', '2026-11-20').state).toBe('started');
    expect(countdown('2026-11-21', '2026-11-13', '2026-11-20').state).toBe('over');
  });

  it('marks a change urgent when a paper starts within 24 hours on its old or new date', () => {
    const now = Date.parse('2026-11-12T10:00:00+05:30');
    expect(isUrgentChange(now, { date: '2026-11-13', start: '09:00' }, { date: '2026-11-20', start: '09:00' })).toBe(true);
    expect(isUrgentChange(now, { date: '2026-11-20', start: '09:00' }, { date: '2026-11-13', start: '09:00' })).toBe(true);
    expect(isUrgentChange(now, { date: '2026-11-13', start: '11:00' }, { date: '2026-11-14', start: '09:00' })).toBe(false);
    expect(isUrgentChange(now, { date: null, start: null }, { date: '2026-11-25', start: '09:00' })).toBe(false);
    // a paper already held does not make a change urgent
    expect(isUrgentChange(now, { date: '2026-11-10', start: '09:00' }, { date: '2026-11-25', start: '09:00' })).toBe(false);
  });

  it('opens the evening reminder window the evening before until the day starts', () => {
    const w = reminderWindow('2026-11-13', '18:00');
    expect(new Date(w.from).toISOString()).toBe('2026-11-12T12:30:00.000Z');
    expect(new Date(w.to).toISOString()).toBe('2026-11-12T18:30:00.000Z');
  });
});

describe('15a-2 messages', () => {
  it('writes one message per class for several edits', () => {
    expect(changePhrase({ subject: 'Maths', field: 'date', old: '2026-12-09', new: '2026-12-11' })).toBe('Maths moved from 9 Dec to 11 Dec');
    expect(changePhrase({ subject: 'Maths', field: 'start', old: '09:00', new: '10:00' })).toBe('Maths now starts at 10:00');
    const one = changeMessage('Class 7', [{ subject: 'Maths', field: 'date', old: '2026-12-09', new: '2026-12-11' }]);
    expect(one).toBe('Class 7 Maths moved from 9 Dec to 11 Dec. Please check Exams.');
    const two = changeMessage('Class 7', [
      { subject: 'Maths', field: 'date', old: '2026-12-09', new: '2026-12-11' },
      { subject: 'Hindi', field: 'room', old: '', new: '7-B' },
    ]);
    expect(two).toBe('Class 7: Maths moved from 9 Dec to 11 Dec; Hindi room is now 7-B. Please check Exams.');
  });

  it('writes the sent and reminder messages', () => {
    expect(sentMessage('Half-yearly', '2026-12-02')).toBe('Half-yearly starts on 2 Dec. The date sheet and syllabus are in Exams.');
    expect(reminderMessage([{ subject: 'Maths', reporting: '08:45', room: '7-A' }])).toBe('Tomorrow: Maths, report by 08:45, 7-A. Bring the hall ticket.');
    expect(reminderMessage([{ subject: 'Maths', reporting: null, room: '' }])).toBe('Tomorrow: Maths, own classroom. Bring the hall ticket.');
  });

  it('writes the syllabus as one line', () => {
    expect(syllabusText({ chapters: [{ name: 'Ch 1' }, { name: 'Ch 2' }], text: 'Revise tables' })).toBe('Ch 1, Ch 2. Revise tables');
    expect(syllabusText({ chapters: [], text: '  ' })).toBe('');
    expect(syllabusText(undefined)).toBe('');
  });
});

describe('15a-2 hall ticket details and CSV', () => {
  it('needs a roll number and only warns about the photo', () => {
    expect(ticketMissing({ roll: 4, hasPhoto: true, showPhoto: true })).toEqual([]);
    expect(ticketMissing({ roll: undefined, hasPhoto: true, showPhoto: true })).toEqual([{ key: 'roll', text: 'Roll number missing', blocks: true }]);
    expect(ticketMissing({ roll: 4, hasPhoto: false, showPhoto: true })).toEqual([{ key: 'photo', text: 'Photo missing', blocks: false }]);
    expect(ticketMissing({ roll: 4, hasPhoto: false, showPhoto: false })).toEqual([]);
  });

  it('quotes cells that need it', () => {
    expect(csvOf(['A', 'B'], [['x, y', 'say "hi"'], [1, 'plain']])).toBe('A,B\n"x, y","say ""hi"""\n1,plain');
  });
});
