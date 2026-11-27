import { describe, expect, it } from 'vitest';
import { dayKindOf } from './academic';
import {
  CAL_MSG,
  CAL_TEXTS,
  addMonths,
  calendarCsv,
  checkCancelReason,
  checkEntryFields,
  dateRangeText,
  daysInMonth,
  firstWeekdayOf,
  groupSourceRows,
  isMonth,
  isShownToParents,
  monthDates,
  monthLabel,
  reminderAt,
  seriesDates,
  tagIsLive,
  toldMessage,
  type SourceRowFacts,
} from './calendar';

const ok = { title: 'Unit test', type: 'exam', from: '2026-10-27', to: '2026-10-28', note: '', classIds: [], showToParents: true, remind: false };
const row = (date: string, name = 'Diwali vacation', kind = 'school'): SourceRowFacts => ({ id: `h${date}`, date, name, kind });
const working = (d: string): boolean => dayKindOf(d, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], 'all_off').kind === 'working';

describe('dates and months', () => {
  it('writes a date range the way the messages do', () => {
    expect(dateRangeText('2026-10-12', '2026-10-12')).toBe('12 Oct');
    expect(dateRangeText('2026-10-12', '2026-10-14')).toBe('12 to 14 Oct');
    expect(dateRangeText('2026-10-30', '2026-11-02')).toBe('30 Oct to 2 Nov');
    expect(dateRangeText('2026-12-30', '2027-01-02')).toBe('30 Dec 2026 to 2 Jan 2027');
  });
  it('knows months', () => {
    expect(isMonth('2026-10')).toBe(true);
    expect(isMonth('2026-13')).toBe(false);
    expect(isMonth('2026-1')).toBe(false);
    expect(monthLabel('2026-10')).toBe('October 2026');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(daysInMonth('2027-02')).toBe(28);
    expect(monthDates('2026-10')).toHaveLength(31);
    expect(firstWeekdayOf('2026-10')).toBe(4);
  });
});

describe('entry checks', () => {
  it('accepts a good entry', () => {
    expect(checkEntryFields(ok)).toEqual({});
  });
  it('checks the title, type, dates, note, classes and switches', () => {
    expect(checkEntryFields({ ...ok, title: '   ' }).title).toBe(CAL_MSG.title);
    expect(checkEntryFields({ ...ok, title: 'x'.repeat(121) }).title).toBe(CAL_MSG.titleMax);
    expect(checkEntryFields({ ...ok, title: 'x'.repeat(120) }).title).toBeUndefined();
    expect(checkEntryFields({ ...ok, type: 'party' }).type).toBe(CAL_MSG.type);
    expect(checkEntryFields({ ...ok, from: '2026-02-30' }).from).toBe(CAL_MSG.date);
    expect(checkEntryFields({ ...ok, to: '2026-10-20' }).to).toBe(CAL_MSG.toBeforeFrom);
    expect(checkEntryFields({ ...ok, note: 'x'.repeat(301) }).note).toBe(CAL_MSG.noteMax);
    expect(checkEntryFields({ ...ok, classIds: 'all' }).classIds).toBe(CAL_MSG.classes);
    expect(checkEntryFields({ ...ok, showToParents: 'yes' }).showToParents).toBeDefined();
  });
  it('offers the reminder for exams, meetings, events and activities only', () => {
    expect(checkEntryFields({ ...ok, remind: true }).remind).toBeUndefined();
    expect(checkEntryFields({ ...ok, type: 'holiday', remind: true }).remind).toBe(CAL_MSG.remind);
  });
  it('wants a reason of 5 to 300 characters to cancel', () => {
    expect(checkCancelReason('no')).toBe(CAL_MSG.reasonShort);
    expect(checkCancelReason('  rain ')).toBe(CAL_MSG.reasonShort);
    expect(checkCancelReason('Heavy rain')).toBeNull();
    expect(checkCancelReason('x'.repeat(301))).toBe(CAL_MSG.reasonLong);
  });
});

describe('series', () => {
  it('repeats weekly on the same weekday', () => {
    expect(seriesDates('2026-10-05', 'weekly', '2026-10-26')).toEqual(['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26']);
  });
  it('repeats monthly on the same day, or the last day of a short month', () => {
    expect(seriesDates('2026-01-31', 'monthly', '2026-04-30')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
  });
  it('stops one past the limit so a too long series can be seen', () => {
    expect(seriesDates('2026-04-01', 'weekly', '2027-03-31')).toHaveLength(53);
    expect(seriesDates('2026-04-01', 'weekly', '2030-01-01')).toHaveLength(53);
  });
});

describe('grouping Flow 6 rows', () => {
  it('joins consecutive working days of one name and skips weekly offs between them', () => {
    // Mon 9 to Fri 13 Nov, then Mon 16 Nov
    const rows = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-16'].map((d) => row(d));
    const g = groupSourceRows(rows, working);
    expect(g).toHaveLength(1);
    expect(g[0]).toHaveLength(6);
  });
  it('splits a different name, a different kind and a gap that has a working day', () => {
    expect(groupSourceRows([row('2026-11-09'), row('2026-11-10', 'Bestu Varas')], working)).toHaveLength(2);
    expect(groupSourceRows([row('2026-11-09'), row('2026-11-10', 'Diwali vacation', 'state')], working)).toHaveLength(2);
    expect(groupSourceRows([row('2026-11-09'), row('2026-11-11')], working)).toHaveLength(2);
  });
  it('does not mind the order of the rows', () => {
    expect(groupSourceRows([row('2026-11-10'), row('2026-11-09')], working)).toHaveLength(1);
  });
});

describe('times, tags and texts', () => {
  it('sends the reminder at 16:00 school time on the day before', () => {
    expect(new Date(reminderAt('2026-10-27')).toISOString()).toBe('2026-10-26T10:30:00.000Z');
  });
  it('shows an entry to parents only when it is active, switched on and in the Current year', () => {
    expect(isShownToParents({ status: 'active', showToParents: true }, 'current')).toBe(true);
    expect(isShownToParents({ status: 'active', showToParents: true }, 'upcoming')).toBe(false);
    expect(isShownToParents({ status: 'cancelled', showToParents: true }, 'current')).toBe(false);
    expect(isShownToParents({ status: 'active', showToParents: false }, 'current')).toBe(false);
  });
  it('keeps a tag for 14 days', () => {
    const now = Date.now();
    expect(tagIsLive(now - 13 * 86_400_000, now)).toBe(true);
    expect(tagIsLive(now - 14 * 86_400_000, now)).toBe(false);
  });
  it('words the messages without a reason or a child', () => {
    expect(CAL_TEXTS.moved('Sports day', '12 Oct', '14 Oct')).toBe('Change of date: Sports day moves from 12 Oct to 14 Oct. Open the app to see the calendar.');
    expect(CAL_TEXTS.cancelledSeries('Assembly', '5 Oct', 4)).toContain('from 5 Oct (4 dates)');
    expect(CAL_TEXTS.cancelTag('Rain.')).toBe('Cancelled: Rain.');
    expect(CAL_TEXTS.movedTag('2026-10-12', '2026-10-12', '2026-10-14', '2026-10-14')).toBe('Moved from 12 Oct to 14 Oct.');
    expect(toldMessage('moved', 412, 3)).toBe('Saved. 412 families in 3 classes were told about the new date.');
    expect(toldMessage('cancelled', 1, 1)).toBe('Cancelled. 1 family in 1 class was told.');
  });
});

describe('csv', () => {
  it('writes the header and quotes cells', () => {
    const csv = calendarCsv([['2026-10-01', '2026-10-01', 'Event', 'Fun, "games"', 'All classes', 'Yes', 'Added here', 'Active', '', '']]);
    const [head, line] = csv.split('\n');
    expect(head).toBe('From,To,Type,Title,Applies to,Shown to parents,Source,Status,Circular,Note');
    expect(line).toContain('"Fun, ""games"""');
  });
});
