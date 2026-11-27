import { describe, expect, it } from 'vitest';
import {
  checkIsDue,
  chapterState,
  chipLabel,
  coverageCsv,
  dayOfMs,
  fileSafe,
  figuresOf,
  lagAlertDue,
  percentOf,
  PROGRESS_TEXTS,
  reasonProblem,
  statusOf,
  tickDateMessage,
  tickDateProblem,
  tilesOf,
  undoNeedsReason,
  COVERAGE_HEADERS,
} from './syllabusProgress';

const ch = (id: string, start: string | null, end: string | null, done: boolean) => ({ id, plannedStart: start, plannedEnd: end, done });

describe('14c-2 figures (R20, R21)', () => {
  it('cuts the percent down so 100 means every chapter is done', () => {
    expect(percentOf(2, 3)).toBe(66);
    expect(percentOf(99, 100)).toBe(99);
    expect(percentOf(3, 3)).toBe(100);
    expect(percentOf(0, 0)).toBe(0);
  });

  it('names the status from the lag and whether any chapter has dates', () => {
    expect(statusOf(3, 5)).toEqual({ status: 'behind', label: 'Behind by 3' });
    expect(statusOf(2, 5).status).toBe('behind');
    expect(statusOf(1, 5)).toEqual({ status: 'one_behind', label: '1 behind' });
    expect(statusOf(0, 5)).toEqual({ status: 'on_track', label: 'On track' });
    expect(statusOf(-2, 5)).toEqual({ status: 'ahead', label: 'Ahead' });
    expect(statusOf(4, 0)).toEqual({ status: 'no_plan', label: 'No plan' });
  });

  it('counts planned by today on planned ends up to the date and takes lag as planned minus done', () => {
    const list = [ch('a', '2026-04-01', '2026-04-10', true), ch('b', '2026-04-11', '2026-04-20', false), ch('c', '2026-04-21', '2026-04-30', false), ch('d', '2026-05-01', '2026-05-10', false)];
    const f = figuresOf(list, '2026-04-30');
    expect(f).toMatchObject({ chaptersDone: 1, chaptersActive: 4, percent: 25, plannedByToday: 3, plannedPercent: 75, datedChapters: 4, lag: 2, status: 'behind', statusLabel: 'Behind by 2', stage: 'teaching' });
    // the day before the end of chapter c it is only one behind
    expect(figuresOf(list, '2026-04-29')).toMatchObject({ plannedByToday: 2, lag: 1, status: 'one_behind' });
  });

  it('is ahead when more is done than planned, and never behind with no dates', () => {
    expect(figuresOf([ch('a', '2026-06-01', '2026-06-10', true)], '2026-04-30')).toMatchObject({ lag: -1, status: 'ahead' });
    const none = figuresOf([ch('a', null, null, false), ch('b', null, null, true)], '2026-04-30');
    expect(none).toMatchObject({ datedChapters: 0, plannedByToday: 0, status: 'no_plan', statusLabel: 'No plan', chaptersDone: 1, chaptersActive: 2 });
  });

  it('gives the stage: revision when all done, no_chapters when none are left', () => {
    expect(figuresOf([ch('a', '2026-04-01', '2026-04-10', true)], '2026-05-01').stage).toBe('revision');
    expect(figuresOf([], '2026-05-01')).toMatchObject({ stage: 'no_chapters', chaptersActive: 0, percent: 0, status: 'no_plan' });
  });

  it('sums the rows that have a plan for the tiles and counts only lag of 2 or more as behind', () => {
    const rows = [
      { chaptersDone: 2, chaptersActive: 10, plannedByToday: 6, status: 'behind' as const, lag: 4 },
      { chaptersDone: 5, chaptersActive: 10, plannedByToday: 6, status: 'one_behind' as const, lag: 1 },
      { chaptersDone: 3, chaptersActive: 10, plannedByToday: 0, status: 'no_plan' as const, lag: -3 },
    ];
    const t = tilesOf(rows);
    expect(t.covered).toEqual({ done: 7, active: 20, percent: 35 });
    expect(t.planned).toEqual({ planned: 12, active: 20, percent: 60 });
    expect(t.behind).toBe(1);
    expect(t.plansMissing).toBe(1);
  });

  it('writes the class chip as "N behind" or "on track"', () => {
    expect(chipLabel(3)).toBe('3 behind');
    expect(chipLabel(0)).toBe('on track');
  });
});

describe('14c-2 chapter state from ticks (R17, R18)', () => {
  const tick = (topicId: string | null, completedOn: string, undone = false) => ({ topicId, completedOn, undone, at: 0 });

  it('is done when every active topic has a live tick, and started before that', () => {
    expect(chapterState(['t1', 't2'], [], '2026-10-01')).toEqual({ done: false, started: false, completedOn: null });
    expect(chapterState(['t1', 't2'], [tick('t1', '2026-09-01')], '2026-10-01')).toEqual({ done: false, started: true, completedOn: null });
    expect(chapterState(['t1', 't2'], [tick('t1', '2026-09-01'), tick('t2', '2026-09-05')], '2026-10-01')).toEqual({ done: true, started: false, completedOn: '2026-09-05' });
  });

  it('takes a tick with no topic as the whole chapter and ignores undone ticks and topics that are gone', () => {
    expect(chapterState(['t1', 't2'], [tick(null, '2026-09-02')], '2026-10-01')).toMatchObject({ done: true, completedOn: '2026-09-02' });
    expect(chapterState([], [tick(null, '2026-09-02')], '2026-10-01')).toMatchObject({ done: true });
    expect(chapterState(['t1'], [tick('t1', '2026-09-01', true)], '2026-10-01')).toMatchObject({ done: false, started: false });
    expect(chapterState(['t1'], [tick('gone', '2026-09-01')], '2026-10-01')).toMatchObject({ done: false, started: false });
    // a chapter with topics needs those topics; with none left it cannot be completed by a topic tick
    expect(chapterState([], [tick('t1', '2026-09-01')], '2026-10-01').done).toBe(false);
  });

  it('counts only ticks completed on or before the as-of date', () => {
    const ticks = [tick('t1', '2026-09-01'), tick('t2', '2026-09-20')];
    expect(chapterState(['t1', 't2'], ticks, '2026-09-10')).toMatchObject({ done: false, started: true });
    expect(chapterState(['t1', 't2'], ticks, '2026-09-20')).toMatchObject({ done: true, completedOn: '2026-09-20' });
  });
});

describe('14c-2 tick dates and undo (R19)', () => {
  it('refuses a future date, a date before the year and a date older than the dating-back days', () => {
    expect(tickDateProblem('2026-10-21', '2026-10-20', '2026-04-01', 7)).toBe('FUTURE_DATE');
    expect(tickDateProblem('2026-03-31', '2026-10-20', '2026-04-01', null)).toBe('BEFORE_YEAR_START');
    expect(tickDateProblem('2026-10-12', '2026-10-20', '2026-04-01', 7)).toBe('DATE_TOO_OLD');
    expect(tickDateProblem('2026-10-13', '2026-10-20', '2026-04-01', 7)).toBeNull();
    expect(tickDateProblem('2026-10-20', '2026-10-20', '2026-04-01', 0)).toBeNull();
  });

  it('does not limit the office to the dating-back days', () => {
    expect(tickDateProblem('2026-05-01', '2026-10-20', '2026-04-01', null)).toBeNull();
  });

  it('gives the sentence of each problem', () => {
    expect(tickDateMessage('FUTURE_DATE', 7)).toBe('The date cannot be in the future.');
    expect(tickDateMessage('BEFORE_YEAR_START', 7)).toBe('The date cannot be before the year starts.');
    expect(tickDateMessage('DATE_TOO_OLD', 7)).toBe('A tick can be dated back up to 7 days. Ask the office for an older date.');
    expect(tickDateMessage('DATE_TOO_OLD', 1)).toContain('1 day.');
  });

  it('reads the day of a moment in India time', () => {
    // 2026-10-20 18:29 UTC is 23:59 IST the same day; one minute later it is the next day
    expect(dayOfMs(Date.parse('2026-10-20T18:29:00Z'))).toBe('2026-10-20');
    expect(dayOfMs(Date.parse('2026-10-20T18:30:00Z'))).toBe('2026-10-21');
  });

  it('needs a reason to undo a tick that was recorded on an earlier day, not one completed on an earlier date', () => {
    const today = '2026-10-20';
    const morning = Date.parse('2026-10-20T04:00:00Z');
    const justAfterMidnight = Date.parse('2026-10-19T19:00:00Z');
    const lateEvening = Date.parse('2026-10-19T18:00:00Z');
    expect(undoNeedsReason([morning], today)).toBe(false);
    // the school day is the India day: 00:30 IST is today, 23:30 IST the evening before is yesterday
    expect(undoNeedsReason([justAfterMidnight], today)).toBe(false);
    expect(undoNeedsReason([lateEvening], today)).toBe(true);
    expect(undoNeedsReason([Date.parse('2026-10-19T04:00:00Z')], today)).toBe(true);
    expect(undoNeedsReason([morning, Date.parse('2026-10-18T04:00:00Z')], today)).toBe(true);
    expect(undoNeedsReason([], today)).toBe(false);
  });

  it('accepts reasons of 10 to 200 characters', () => {
    expect(reasonProblem('too short')).toBe(true);
    expect(reasonProblem('long enough')).toBe(false);
    expect(reasonProblem('x'.repeat(200))).toBe(false);
    expect(reasonProblem('x'.repeat(201))).toBe(true);
    expect(reasonProblem(undefined)).toBe(true);
    expect(reasonProblem('   ten chars!   ')).toBe(false);
    expect(reasonProblem('   nine chr   ')).toBe(true);
  });
});

describe('14c-2 alert repeat rule (R30, Q29)', () => {
  it('alerts when the lag reaches the level and nothing was sent before', () => {
    expect(lagAlertDue(2, 2, null, 7, '2026-10-20')).toBe(true);
    expect(lagAlertDue(1, 2, null, 7, '2026-10-20')).toBe(false);
  });

  it('does not repeat inside the repeat days unless the lag grew', () => {
    const last = { lag: 3, date: '2026-10-15' };
    expect(lagAlertDue(3, 2, last, 7, '2026-10-20')).toBe(false);
    expect(lagAlertDue(2, 2, last, 7, '2026-10-20')).toBe(false);
    expect(lagAlertDue(4, 2, last, 7, '2026-10-20')).toBe(true);
  });

  it('repeats once the repeat days have passed, and never twice on one day', () => {
    const last = { lag: 3, date: '2026-10-13' };
    expect(lagAlertDue(3, 2, last, 7, '2026-10-20')).toBe(true);
    expect(lagAlertDue(3, 2, last, 7, '2026-10-19')).toBe(false);
    expect(lagAlertDue(9, 2, { lag: 3, date: '2026-10-20' }, 7, '2026-10-20')).toBe(false);
  });
});

describe('14c-2 the daily check time', () => {
  const at = (hhmmIst: string) => Date.parse(`2026-10-20T${hhmmIst}:00+05:30`);

  it('is due from the check time on a teaching day that has not run', () => {
    expect(checkIsDue(at('15:59'), '16:00', false, true)).toBe(false);
    expect(checkIsDue(at('16:00'), '16:00', false, true)).toBe(true);
    expect(checkIsDue(at('21:30'), '16:00', false, true)).toBe(true);
  });

  it('is not due after it ran, or on a day off', () => {
    expect(checkIsDue(at('17:00'), '16:00', true, true)).toBe(false);
    expect(checkIsDue(at('17:00'), '16:00', false, false)).toBe(false);
  });
});

describe('14c-2 texts and exports', () => {
  it('words the messages of section 7', () => {
    expect(PROGRESS_TEXTS.teacherLag('4-A', 'Mathematics', 4)).toBe('4-A Mathematics is behind by 4 chapters against the plan.');
    expect(PROGRESS_TEXTS.principalLag('4-A', 'Mathematics', 4)).toBe('4-A Mathematics is behind by 4 chapters.');
    expect(PROGRESS_TEXTS.summary(3)).toBe('3 class-subjects are behind by 2 or more chapters.');
    expect(PROGRESS_TEXTS.summary(1)).toBe('1 class-subject is behind by 2 or more chapters.');
    expect(PROGRESS_TEXTS.undone('Sunil Trivedi', 'Place value', '4-A', 'Mathematics', 'Ticked by mistake')).toBe('Sunil Trivedi undid Place value of 4-A Mathematics: Ticked by mistake.');
  });

  it('writes the coverage CSV with the header, one line per row and the totals', () => {
    const csv = coverageCsv(
      [{ classLabel: 'Class 4', divisionLabel: '4-A', subjectName: 'Mathematics', teacher: 'Sunil Trivedi', done: 2, active: 10, percent: 20, plannedByToday: 6, plannedPercent: 60, lag: 4, statusLabel: 'Behind by 4', current: 'Chapter 3 Subtraction' }],
      [{ label: 'Whole school', done: 2, active: 10, percent: 20, planned: 6, plannedPercent: 60, behind: 1 }],
    );
    const lines = csv.split('\n');
    expect(lines[0]).toBe(COVERAGE_HEADERS.join(','));
    expect(lines[1]).toBe('Class 4,4-A,Mathematics,Sunil Trivedi,2,10,20%,6,60%,4,Behind by 4,Chapter 3 Subtraction');
    expect(lines[2]).toBe('Whole school,Total,,,2,10,20%,6,60%,,1 behind,');
  });

  it('keeps letters and digits of a file name part', () => {
    expect(fileSafe('4-A')).toBe('4A');
    expect(fileSafe('Social Science (SST)')).toBe('SocialScienceSST');
  });
});
