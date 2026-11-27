import { describe, expect, it } from 'vitest';
import { defaultSettings } from './syllabus';
import {
  addWeeks,
  cleanText,
  COMPLIANCE_HEADERS,
  complianceCsv,
  countsOf,
  dayOfMoment,
  dueAtOf,
  dueDateOf,
  dueText,
  firstReminderAtOf,
  firstReminderDateOf,
  isNoClassReason,
  isRequiredState,
  lessonPlanNumber,
  lineProblems,
  LP_TEXTS,
  matchOf,
  momentOf,
  mostRecentlyDueWeek,
  nameSafe,
  opensOnOf,
  PLAN_CSV_HEADERS,
  planCsv,
  planItemsDue,
  remarkProblem,
  reviewRank,
  reviewStateOf,
  secondReminderAtOf,
  stampOf,
  subjectsText,
  tallyOf,
  timeOfMoment,
  weekEndOf,
  weekEndsAt,
  weekInYear,
  weekKindOf,
  weekMonday,
  weekStateOf,
  writeWindow,
  type StateInput,
} from './lessonPlan';

const S = defaultSettings('2027-02-26');
const YEAR = { start: '2026-04-01', end: '2027-03-31' };

describe('14c-3 weeks, due dates and windows (R26, R27, Q21)', () => {
  it('moves any date to the Monday of its week and knows the end of the week', () => {
    expect(weekMonday('2026-10-28')).toBe('2026-10-26');
    expect(weekMonday('2026-10-26')).toBe('2026-10-26');
    expect(weekMonday('2026-11-01')).toBe('2026-10-26');
    expect(weekEndOf('2026-10-26')).toBe('2026-11-01');
    expect(addWeeks('2026-10-26', -2)).toBe('2026-10-12');
  });

  it('says whether a week is earlier, this, next or later than today', () => {
    expect(weekKindOf('2026-10-12', '2026-10-21')).toBe('earlier');
    expect(weekKindOf('2026-10-19', '2026-10-21')).toBe('this');
    expect(weekKindOf('2026-10-26', '2026-10-21')).toBe('next');
    expect(weekKindOf('2026-11-02', '2026-10-21')).toBe('later');
  });

  it('puts the due day in the week before the plan week, six days after the opening day', () => {
    expect(dueDateOf('2026-10-26', S)).toBe('2026-10-24');
    expect(opensOnOf('2026-10-26', S)).toBe('2026-10-18');
    expect(dueDateOf('2026-10-26', { dueDay: 1 })).toBe('2026-10-19');
    expect(dueDateOf('2026-10-26', { dueDay: 7 })).toBe('2026-10-25');
    expect(dueText(S, false)).toBe('Due Saturday 18:00');
    expect(dueText(S, true)).toBe('Was due Saturday 18:00');
  });

  it('reads times as school time (IST) and back', () => {
    const at = momentOf('2026-10-24', '18:00');
    expect(at).toBe(Date.parse('2026-10-24T12:30:00Z'));
    expect(dayOfMoment(at)).toBe('2026-10-24');
    expect(timeOfMoment(at)).toBe('18:00');
    // 00:30 IST is still the day before in UTC
    expect(dayOfMoment(Date.parse('2026-10-24T19:00:00Z'))).toBe('2026-10-25');
    expect(dueAtOf('2026-10-26', S)).toBe(at);
  });

  it('puts the first reminder on the nearest reminder day before the due day, the second on the due day', () => {
    expect(firstReminderDateOf('2026-10-26', S)).toBe('2026-10-23');
    expect(firstReminderAtOf('2026-10-26', S)).toBe(momentOf('2026-10-23', '16:00'));
    expect(secondReminderAtOf('2026-10-26', S)).toBe(momentOf('2026-10-24', '12:00'));
    // a reminder day equal to the due day goes to the week before
    expect(firstReminderDateOf('2026-10-26', { dueDay: 6, firstReminderDay: 6 })).toBe('2026-10-17');
    expect(firstReminderDateOf('2026-10-26', { dueDay: 6, firstReminderDay: 1 })).toBe('2026-10-19');
  });

  it('opens six days before the due day and closes after the last teaching date', () => {
    expect(writeWindow('2026-10-18', '2026-10-31', '2026-10-17')).toBe('not_open');
    expect(writeWindow('2026-10-18', '2026-10-31', '2026-10-18')).toBe('open');
    expect(writeWindow('2026-10-18', '2026-10-31', '2026-10-31')).toBe('open');
    expect(writeWindow('2026-10-18', '2026-10-31', '2026-11-01')).toBe('closed');
    expect(writeWindow('2026-10-18', null, '2026-10-20')).toBe('closed');
  });

  it('knows which weeks overlap the academic year', () => {
    expect(weekInYear('2026-03-30', YEAR)).toBe(true);
    expect(weekInYear('2026-03-23', YEAR)).toBe(false);
    expect(weekInYear('2027-03-29', YEAR)).toBe(true);
    expect(weekInYear('2027-04-05', YEAR)).toBe(false);
  });
});

describe('14c-3 what a release may send (rule 8)', () => {
  const week = '2026-10-26';
  const at = (date: string, time: string): number => momentOf(date, time);

  it('sends nothing before the first reminder and a first reminder from its moment', () => {
    expect(planItemsDue(week, S, '2026-10-31', at('2026-10-23', '15:59'))).toEqual({ reminder1: false, reminder2: false, notice: false });
    expect(planItemsDue(week, S, '2026-10-31', at('2026-10-23', '16:00'))).toEqual({ reminder1: true, reminder2: false, notice: false });
  });

  it('adds the second reminder on the due day and stops reminders at the due time', () => {
    expect(planItemsDue(week, S, '2026-10-31', at('2026-10-24', '12:00'))).toEqual({ reminder1: true, reminder2: true, notice: false });
    expect(planItemsDue(week, S, '2026-10-31', at('2026-10-24', '17:59'))).toMatchObject({ notice: false });
    expect(planItemsDue(week, S, '2026-10-31', at('2026-10-24', '18:00'))).toEqual({ reminder1: false, reminder2: false, notice: true });
  });

  it('releases the notice until the end of the last teaching date of the plan week', () => {
    expect(planItemsDue(week, S, '2026-10-31', at('2026-10-31', '23:00')).notice).toBe(true);
    expect(planItemsDue(week, S, '2026-10-31', at('2026-11-01', '00:00')).notice).toBe(false);
    expect(weekEndsAt('2026-10-31')).toBe(momentOf('2026-10-31', '23:59') + 59_999);
  });

  it('sends nothing for a week with no teaching dates', () => {
    expect(planItemsDue(week, S, null, at('2026-10-24', '18:30'))).toEqual({ reminder1: false, reminder2: false, notice: false });
  });

  it('picks the week most recently due, the first week of the year before any due time', () => {
    expect(mostRecentlyDueWeek(momentOf('2026-10-21', '10:00'), '2026-10-21', S, YEAR)).toBe('2026-10-19');
    expect(mostRecentlyDueWeek(momentOf('2026-10-24', '17:59'), '2026-10-24', S, YEAR)).toBe('2026-10-19');
    expect(mostRecentlyDueWeek(momentOf('2026-10-24', '18:00'), '2026-10-24', S, YEAR)).toBe('2026-10-26');
    expect(mostRecentlyDueWeek(momentOf('2026-03-01', '10:00'), '2026-03-01', S, YEAR)).toBe('2026-03-30');
  });
});

describe('14c-3 the week state of a teacher (3.6, R25, R27)', () => {
  const base: StateInput = { none: false, noTeaching: false, exempt: false, hasBlocks: true, onLeave: false, plan: null, duePassed: false };
  const state = (over: Partial<StateInput>) => weekStateOf({ ...base, ...over });

  it('is waiting before the due time and Not submitted after it', () => {
    expect(state({})).toBe('waiting');
    expect(state({ duePassed: true })).toBe('not_submitted');
  });

  it('is a Draft before the due time and Not submitted after it (a Draft is private)', () => {
    expect(state({ plan: { status: 'draft' } })).toBe('draft');
    expect(state({ plan: { status: 'draft' }, duePassed: true })).toBe('not_submitted');
  });

  it('follows the plan once it was sent, whatever the time', () => {
    for (const status of ['submitted', 'approved', 'returned'] as const) {
      expect(state({ plan: { status } })).toBe(status);
      expect(state({ plan: { status }, duePassed: true })).toBe(status);
    }
  });

  it('is not required for the setting None, for leaders by role and for a teacher with no period', () => {
    expect(state({ none: true })).toBe('not_required');
    expect(state({ none: true, plan: { status: 'submitted' } })).toBe('not_required');
    expect(state({ exempt: true })).toBe('not_required');
    expect(state({ hasBlocks: false })).toBe('not_required');
  });

  it('is No school for a week with no teaching dates and On leave only when the whole week is leave', () => {
    expect(state({ noTeaching: true })).toBe('no_school');
    expect(state({ noTeaching: true, hasBlocks: false })).toBe('no_school');
    expect(state({ onLeave: true })).toBe('on_leave');
    expect(state({ onLeave: true, duePassed: true })).toBe('on_leave');
    expect(state({ onLeave: true, plan: { status: 'submitted' } })).toBe('submitted');
  });

  it('counts only the people who must send a plan, and lists the others apart', () => {
    expect(['waiting', 'draft', 'submitted', 'approved', 'returned', 'not_submitted'].every((s) => isRequiredState(s as never))).toBe(true);
    expect(['on_leave', 'not_required', 'no_school'].some((s) => isRequiredState(s as never))).toBe(false);
    expect(reviewStateOf('draft')).toBe('waiting');
    expect(reviewStateOf('waiting')).toBe('waiting');
    expect(reviewStateOf('returned')).toBe('returned');
    expect(reviewStateOf('not_required')).toBeNull();
    expect(reviewStateOf('no_school')).toBeNull();
  });
});

describe('14c-3 the tiles and counts of a week (R22, rule 10)', () => {
  const rows = [
    { state: 'approved' as const, late: false },
    { state: 'approved' as const, late: true },
    { state: 'submitted' as const, late: false },
    { state: 'returned' as const, late: true },
    { state: 'not_submitted' as const, late: false },
    { state: 'on_leave' as const, late: false },
    { state: 'waiting' as const, late: false },
  ];

  it('counts sent as Submitted plus Approved and leaves On leave out of required', () => {
    expect(tallyOf(rows)).toEqual({ required: 6, sent: 3, submitted: 1, approved: 2, returned: 1, notSubmitted: 1, onLeave: 1, waiting: 1, late: 2 });
  });

  it('counts a Late flag only on plans that were sent', () => {
    expect(tallyOf([{ state: 'not_submitted', late: true }]).late).toBe(0);
    expect(tallyOf([]).required).toBe(0);
  });

  it('counts the tabs and orders the states with Submitted first', () => {
    expect(countsOf(rows)).toEqual({ submitted: 1, approved: 2, returned: 1, not_submitted: 1, on_leave: 1, waiting: 1 });
    expect(reviewRank('submitted')).toBeLessThan(reviewRank('approved'));
    expect(reviewRank('not_submitted')).toBeLessThan(reviewRank('waiting'));
  });

  it('shortens the subject list after two', () => {
    expect(subjectsText(['7-A Mathematics'])).toBe('7-A Mathematics');
    expect(subjectsText(['7-A Mathematics', '7-B Mathematics'])).toBe('7-A Mathematics, 7-B Mathematics');
    expect(subjectsText(['7-A Mathematics', '7-B Mathematics', '8-A Science', '8-B Science'])).toBe('7-A Mathematics, 7-B Mathematics and 2 more');
    expect(subjectsText([])).toBe('');
  });
});

describe('14c-3 numbers, text and the checks of a plan (R26)', () => {
  it('numbers a plan per year with four digits', () => {
    expect(lessonPlanNumber('2026-04-01', 12)).toBe('LP/26/0012');
    expect(lessonPlanNumber('2026-04-01', 1)).toBe('LP/26/0001');
  });

  it('trims text and knows the no class reasons', () => {
    expect(cleanText('  Chapter 5  ')).toBe('Chapter 5');
    expect(cleanText(7)).toBe('');
    expect(isNoClassReason('exam')).toBe(true);
    expect(isNoClassReason('holiday')).toBe(false);
  });

  const line = { topic: 'Linear equations', method: 'Board work', activity: '', homework: '', noClass: false, noClassReason: null, chapterId: 'ch1' };

  it('checks only the lengths of a Draft', () => {
    expect(lineProblems({ ...line, topic: '', method: '' }, 'lines.0', false, true)).toEqual({});
    expect(lineProblems({ ...line, topic: 'x'.repeat(501) }, 'lines.0', false, false)).toEqual({ 'lines.0.topic': 'Use up to 500 characters.' });
    expect(Object.keys(lineProblems({ ...line, method: 'x'.repeat(501), activity: 'x'.repeat(501), homework: 'x'.repeat(501) }, 'lines.2', false, false))).toEqual(['lines.2.method', 'lines.2.activity', 'lines.2.homework']);
    expect(lineProblems({ ...line, topic: 'x'.repeat(500) }, 'lines.0', false, false)).toEqual({});
  });

  it('needs topic and method, and a chapter when the syllabus asks for one, to send', () => {
    expect(lineProblems(line, 'lines.0', true, true)).toEqual({});
    expect(lineProblems({ ...line, topic: '' }, 'lines.0', true, true)).toEqual({ 'lines.0.topic': 'Write the topic.' });
    expect(lineProblems({ ...line, method: '' }, 'lines.0', true, true)).toEqual({ 'lines.0.method': 'Write the teaching method.' });
    expect(lineProblems({ ...line, chapterId: null }, 'lines.0', true, true)).toEqual({ 'lines.0.chapterId': 'Choose the chapter.' });
    expect(lineProblems({ ...line, chapterId: null }, 'lines.0', true, false)).toEqual({});
  });

  it('needs only a reason for a "No class this week" block', () => {
    const none = { ...line, topic: '', method: '', chapterId: null, noClass: true };
    expect(lineProblems({ ...none, noClassReason: 'exam' }, 'lines.0', true, true)).toEqual({});
    expect(lineProblems({ ...none, noClassReason: null }, 'lines.0', true, true)).toEqual({ 'lines.0.noClassReason': 'Choose a reason.' });
    expect(lineProblems({ ...none, noClassReason: 'picnic' }, 'lines.0', true, true)).toEqual({ 'lines.0.noClassReason': 'Choose a reason.' });
  });

  it('needs 10 to 500 characters to return or reopen and makes the approve remark optional', () => {
    expect(remarkProblem('approve', '')).toBeNull();
    expect(remarkProblem('approve', 'Good plan')).toBeNull();
    expect(remarkProblem('approve', 'x'.repeat(501))).toBe('VALIDATION_ERROR');
    expect(remarkProblem('return', '')).toBe('REMARK_REQUIRED');
    expect(remarkProblem('reopen', '')).toBe('REMARK_REQUIRED');
    expect(remarkProblem('return', 'too short')).toBe('VALIDATION_ERROR');
    expect(remarkProblem('return', 'Add the homework')).toBeNull();
    expect(remarkProblem('reopen', 'x'.repeat(500))).toBeNull();
    expect(remarkProblem('reopen', 'x'.repeat(501))).toBe('VALIDATION_ERROR');
  });
});

describe('14c-3 the plan beside the syllabus progress (c12)', () => {
  const planned = (number: number, position: number, done = false) => ({ number, position, done });
  const now = { number: 5, position: 4 };

  it('says nothing about a no class block or an unpublished syllabus', () => {
    expect(matchOf({ noClass: true, published: true, planned: planned(5, 4), now })).toEqual({ match: 'none', text: 'No class this week.' });
    expect(matchOf({ noClass: false, published: false, planned: null, now: null })).toEqual({ match: 'none', text: 'The syllabus is not published.' });
    expect(matchOf({ noClass: false, published: true, planned: null, now })).toEqual({ match: 'none', text: 'No chapter chosen.' });
  });

  it('compares the chosen chapter with the chapter now being taught', () => {
    expect(matchOf({ noClass: false, published: true, planned: planned(5, 4), now })).toEqual({ match: 'now', text: 'Chapter 5 is the chapter now being taught.' });
    expect(matchOf({ noClass: false, published: true, planned: planned(7, 6), now })).toEqual({ match: 'later', text: 'Chapter 7 comes after the chapter now being taught (Chapter 5).' });
    expect(matchOf({ noClass: false, published: true, planned: planned(3, 2, false), now })).toEqual({ match: 'earlier', text: 'Chapter 3 comes before the chapter now being taught (Chapter 5).' });
    expect(matchOf({ noClass: false, published: true, planned: planned(3, 2, true), now })).toEqual({ match: 'done', text: 'Chapter 3 is already done.' });
    expect(matchOf({ noClass: false, published: true, planned: planned(9, 8), now: null }).match).toBe('later');
  });
});

describe('14c-3 sentences and files', () => {
  it('words the messages staff receive', () => {
    expect(LP_TEXTS.submittedTo('Isha Menon', '2026-10-19')).toBe('Isha Menon sent the lesson plan for the week of 19 Oct.');
    expect(LP_TEXTS.approvedTo('2026-10-19')).toBe('Your lesson plan for the week of 19 Oct is approved.');
    expect(LP_TEXTS.returnedTo('Add homework')).toBe('Your lesson plan is returned. Remark: Add homework');
    expect(LP_TEXTS.reminder('2026-10-26', 'Saturday')).toBe('Your lesson plan for the week of 26 Oct is due on Saturday.');
    expect(LP_TEXTS.notSubmittedTeacher).toBe('Lesson plan for this week is not submitted.');
    expect(LP_TEXTS.notSubmittedLeader(1, '2026-10-19')).toBe('1 teacher has not sent the lesson plan for the week of 19 Oct.');
    expect(LP_TEXTS.notSubmittedLeader(3, '2026-10-19')).toBe('3 teachers have not sent the lesson plan for the week of 19 Oct.');
  });

  it('words the answers and the week labels', () => {
    expect(LP_TEXTS.changesSaved(2)).toBe('Changes saved. The coordinator will see version 2.');
    expect(LP_TEXTS.sentAgain(3)).toBe('Plan sent again. Version 3.');
    expect(LP_TEXTS.approveAll(6, 0)).toBe('6 lesson plans approved.');
    expect(LP_TEXTS.approveAll(1, 0)).toBe('1 lesson plan approved.');
    expect(LP_TEXTS.approveAll(6, 1)).toBe('6 lesson plans approved. 1 plan changed and was left for you to read.');
    expect(LP_TEXTS.approveAll(5, 2)).toBe('5 lesson plans approved. 2 plans changed and were left for you to read.');
    expect(LP_TEXTS.weekHeading('2026-10-26')).toBe('Week of 26 Oct 2026');
    expect(LP_TEXTS.weekRange('2026-10-26')).toBe('26 Oct to 1 Nov');
    expect(LP_TEXTS.onLeaveNote('2026-10-26', '2026-10-30')).toBe('On leave from 26 Oct to 30 Oct');
    expect(LP_TEXTS.onLeaveNote('2026-10-26', '2026-10-26')).toBe('On leave on 26 Oct');
    expect(LP_TEXTS.notOpen('2026-11-09', '2026-11-01')).toBe('You can write the plan for the week of 9 Nov from 1 Nov.');
    expect(LP_TEXTS.alreadyDecided('approved', 'Sunita Mehta')).toBe('Already approved by Sunita Mehta.');
  });

  it('writes the plan sheet with one row per block and a header', () => {
    const csv = planCsv(
      { week: '2026-10-26', teacher: 'Isha Menon', status: 'Approved', version: '2', late: true, reviewedBy: 'Sunita Mehta', remark: 'Good, but "add" homework' },
      [
        { classLabel: 'Class 7', divisionLabel: '7-A', subjectName: 'Mathematics', chapter: '5 Linear equations', topic: 'Solving, step by step', method: 'Board work', activity: '', homework: 'Ex 5.1', noClass: '' },
        { classLabel: 'Class 7', divisionLabel: '7-B', subjectName: 'Mathematics', chapter: '', topic: '', method: '', activity: '', homework: '', noClass: 'Exam' },
      ],
    );
    const lines = csv.split('\n');
    expect(lines[0]).toBe(PLAN_CSV_HEADERS.join(','));
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain('"Good, but ""add"" homework"');
    expect(lines[1]).toContain('Yes');
    expect(lines[2]?.endsWith(',Exam')).toBe(true);
  });

  it('writes the compliance file and the school time of a moment', () => {
    const csv = complianceCsv([{ week: '2026-10-19', teacher: 'Isha Menon', subjects: '7-A Mathematics; 7-B Mathematics', state: 'Approved', late: false, submittedAt: stampOf(momentOf('2026-10-17', '09:05')), version: '2', reviewedBy: 'Sunita Mehta', reviewedAt: stampOf(null) }]);
    const lines = csv.split('\n');
    expect(lines[0]).toBe(COMPLIANCE_HEADERS.join(','));
    expect(lines[1]).toBe('2026-10-19,Isha Menon,7-A Mathematics; 7-B Mathematics,Approved,,2026-10-17 09:05,2,Sunita Mehta,');
    expect(stampOf(null)).toBe('');
  });

  it('makes a file name part of letters, digits and dashes', () => {
    expect(nameSafe('Isha Menon')).toBe('Isha-Menon');
    expect(nameSafe("  O'Neil, J.  ")).toBe('O-Neil-J');
  });
});
