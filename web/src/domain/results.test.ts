import { describe, expect, it } from 'vitest';
import {
  ACK_REMIND_DAYS_MAX,
  RESULT_SETTINGS_DEFAULTS,
  RESULTS_ERRORS,
  classFigures,
  headlineOf,
  mentionsMarks,
  publishProblems,
  rankOf,
  recheckDueOn,
  recheckWindow,
  resultOf,
  resultSettingsPreview,
  resultSettingsProblems,
  resultsCsv,
  scheduleMoment,
  scheduleProblem,
  trendArrow,
  trendOf,
  viewColumns,
} from './results';

/** Flow 15c-1 domain rules (RS2, RS7 to RS9, RS13 to RS15, RS24, RS27, the schedule moment). */

const bands = [
  { label: 'A', from: 80, to: 100, point: null },
  { label: 'B', from: 60, to: 79, point: null },
  { label: 'C', from: 40, to: 59, point: null },
  { label: 'D', from: 0, to: 39, point: null },
];
const scale = { bands, passMark: 40 };

describe('resultOf (RS7)', () => {
  it('adds the papers, counts AB as zero and leaves ML and EX out', () => {
    const r = resultOf(
      [
        { subjectId: 'eng', cells: [{ value: 18, max: 20 }], grace: 0 },
        { subjectId: 'mat', cells: [{ value: 'AB', max: 20 }], grace: 0 },
        { subjectId: 'sci', cells: [{ value: 'ML', max: 20 }], grace: 0 },
      ],
      scale,
    );
    expect(r.subjects.map((s) => s.code)).toEqual([null, 'AB', 'ML']);
    expect(r.subjects[2]?.leftOut).toBe(true);
    expect(r.overallPercent).toBe(45);
    expect(r.overallGrade).toBe('C');
    expect(r.belowPass).toBe(1);
  });

  it('adds grace to the paper total', () => {
    const r = resultOf([{ subjectId: 'eng', cells: [{ value: 7, max: 20 }], grace: 1 }], scale);
    expect(r.subjects[0]?.total).toBe(8);
    expect(r.overallPercent).toBe(40);
    expect(r.belowPass).toBe(0);
  });

  it('has no overall figure when nothing counts', () => {
    const r = resultOf([{ subjectId: 'sci', cells: [{ value: 'EX', max: 20 }], grace: 0 }], scale);
    expect(r.overallPercent).toBeNull();
    expect(r.overallGrade).toBeNull();
  });
});

describe('columns and class figures (RS8)', () => {
  it('hides class figures with grades only and below the group floor', () => {
    const on = { ...RESULT_SETTINGS_DEFAULTS, highestMarks: true };
    expect(viewColumns(on, true)).toMatchObject({ marks: true, classAverage: true, highest: true });
    expect(viewColumns(on, false)).toMatchObject({ classAverage: false, highest: false });
    expect(viewColumns({ ...on, show: 'grades_only' }, true)).toMatchObject({ marks: false, percent: false, grade: true, classAverage: false, highest: false });
    expect(viewColumns({ ...on, show: 'marks_only' }, true)).toMatchObject({ marks: true, grade: false });
  });

  it('gives no average or highest below the privacy floor', () => {
    expect(classFigures([10, 12, 14, 16], 5)).toEqual({ average: null, highest: null });
    expect(classFigures([10, 12, 14, 16, 18], 5)).toEqual({ average: 14, highest: 18 });
    expect(classFigures([], 2)).toEqual({ average: null, highest: null });
  });
});

describe('rank (RS9) and progress', () => {
  it('shares a rank between equal percents', () => {
    const p = new Map([
      ['a', 90],
      ['b', 90],
      ['c', 70],
    ]);
    expect(rankOf(p, 'a')).toEqual({ rank: 1, of: 3 });
    expect(rankOf(p, 'b')).toEqual({ rank: 1, of: 3 });
    expect(rankOf(p, 'c')).toEqual({ rank: 3, of: 3 });
    expect(rankOf(p, 'x')).toBeNull();
  });

  it('says up, down or same, and nothing when a point is missing', () => {
    expect(trendArrow(50, 60)).toBe('up');
    expect(trendArrow(60, 50)).toBe('down');
    expect(trendArrow(50, 50)).toBe('same');
    expect(trendArrow(null, 50)).toBeNull();
  });

  it('orders the points by publication time', () => {
    const t = trendOf([
      { examId: 'b', name: 'Periodic Test 2', publishedAt: 2, subjects: { eng: 60 }, overall: 60 },
      { examId: 'a', name: 'Periodic Test 1', publishedAt: 1, subjects: { eng: 50 }, overall: 50 },
    ]);
    expect(t.exams.map((e) => e.examId)).toEqual(['a', 'b']);
    expect(t.overall).toEqual([50, 60]);
  });

  it('writes the headline by what the school shows', () => {
    expect(headlineOf(82.4, 'A', 'marks_and_grades')).toBe('82.4%, grade A');
    expect(headlineOf(82.4, 'A', 'grades_only')).toBe('A');
    expect(headlineOf(82.4, 'A', 'marks_only')).toBe('82.4%');
    expect(headlineOf(null, null, 'marks_and_grades')).toBeNull();
  });
});

describe('the re-check window (RS14) and its due day (RS15)', () => {
  it('includes the last day, is off at 0 and closes after', () => {
    expect(recheckWindow('2026-10-21', 3, '2026-10-24')).toEqual({ state: 'open', lastDay: '2026-10-24' });
    expect(recheckWindow('2026-10-21', 3, '2026-10-25')).toEqual({ state: 'closed', lastDay: '2026-10-24' });
    expect(recheckWindow('2026-10-21', 0, '2026-10-21')).toEqual({ state: 'off', lastDay: null });
  });

  it('counts working days only', () => {
    const working = (d: string): boolean => new Date(`${d}T00:00:00Z`).getUTCDay() !== 0;
    // 24 Oct 2026 is a Saturday: the second working day after it is Tuesday 27
    expect(recheckDueOn('2026-10-24', 2, working)).toBe('2026-10-27');
    expect(recheckDueOn('2026-10-21', 3, working)).toBe('2026-10-24');
  });
});

describe('publishProblems (RS2)', () => {
  const ok = { type: 'periodic_test' as const, yearClosed: false, setupReady: true, locked: true, pendingChangeNos: [] as string[], status: 'not_published' as const, students: 20 };

  it('has no problem for a locked division with students', () => {
    expect(publishProblems(ok)).toEqual([]);
  });

  it('names each reason with its code', () => {
    const codes = (o: Partial<typeof ok>) => publishProblems({ ...ok, ...o }).map((p) => p.code);
    expect(codes({ locked: false })).toContain('NOT_LOCKED');
    expect(codes({ setupReady: false })).toContain('SETUP_NOT_READY');
    expect(codes({ pendingChangeNos: ['REQ-0101'] })).toContain('CHANGE_PENDING');
    expect(codes({ status: 'published' as never })).toContain('ALREADY_PUBLISHED');
    expect(codes({ status: 'awaiting' as never })).toContain('ALREADY_AWAITING');
    expect(codes({ students: 0 })).toContain('NOTHING_TO_PUBLISH');
    expect(codes({ yearClosed: true })).toContain('YEAR_CLOSED');
    expect(publishProblems({ ...ok, status: 'scheduled' as never, forSend: true }).map((p) => p.code)).toContain('ALREADY_SCHEDULED');
    expect(publishProblems({ ...ok, status: 'scheduled' as never })).toEqual([]);
  });
});

describe('settings (RS24)', () => {
  it('accepts the defaults', () => {
    expect(resultSettingsProblems({ ...RESULT_SETTINGS_DEFAULTS }, ['6', '7'])).toEqual({});
  });

  it('marks each bad field', () => {
    const p = resultSettingsProblems(
      { show: 'x' as never, recheckWindowDays: 99, recheckReplyDays: 0, ackReminderAfterDays: ACK_REMIND_DAYS_MAX + 1, groupMin: 1, studentFromClass: '3' as never, rank: 'yes' as never },
      ['6', '7'],
    );
    expect(Object.keys(p).sort()).toEqual(['ackReminderAfterDays', 'groupMin', 'rank', 'recheckReplyDays', 'recheckWindowDays', 'show', 'studentFromClass']);
  });

  it('says in plain words what parents see, with the rank note only when rank is on', () => {
    const off = resultSettingsPreview(RESULT_SETTINGS_DEFAULTS).join(' ');
    expect(off).toContain('Rank is not shown.');
    expect(off).not.toContain('CBSE');
    expect(resultSettingsPreview({ ...RESULT_SETTINGS_DEFAULTS, rank: true }).join(' ')).toContain('CBSE');
    expect(resultSettingsPreview({ ...RESULT_SETTINGS_DEFAULTS, recheckWindowDays: 0 }).join(' ')).toContain('Re-check is switched off.');
  });
});

describe('the schedule moment and the CSV', () => {
  it('reads school time (IST) and refuses a past or bad moment', () => {
    expect(scheduleMoment({ date: '2026-10-22', time: '16:00' })).toBe(Date.parse('2026-10-22T16:00:00+05:30'));
    expect(scheduleMoment({ date: '22-10-2026', time: '16:00' })).toBeNull();
    const now = Date.parse('2026-10-21T10:00:00+05:30');
    expect(scheduleProblem({ date: '2026-10-21', time: '09:00' }, now)).toBe(RESULTS_ERRORS.TIME_IN_PAST.message);
    expect(scheduleProblem({ date: '2026-10-21', time: '10:00' }, now)).toBe(RESULTS_ERRORS.TIME_IN_PAST.message);
    expect(scheduleProblem({ date: '2026-10-21', time: '10:01' }, now)).toBeNull();
    expect(scheduleProblem({ date: 'x', time: 'y' }, now)).toBe('Choose a date and a time.');
  });

  it('starts with a byte order mark and the header, and quotes commas', () => {
    const csv = resultsCsv('corrections', [['21 Oct', 'Mark', 'Asha, K', 'English', '10', '12', null, 'REQ-1', 'Isha']]);
    expect(csv.startsWith('﻿Date,Kind,Student')).toBe(true);
    expect(csv).toContain('"Asha, K"');
    expect(resultsCsv('class_sheet', [], ['English', 'Hindi']).split('\n')[0]).toContain('English,Hindi,Overall percent');
  });
});

describe('what a message to a family may say (RS27)', () => {
  it('flags marks, percent, grade and rank', () => {
    for (const t of ['She scored 82%', 'Marks: 45', '45 marks', 'Got 18 out of 20', 'Grade A2']) expect(mentionsMarks(t)).toBe(true);
  });

  it('allows names, exams and subjects', () => {
    for (const t of ['The Periodic Test 1 result of Aarav is ready. Open the app to see it.', 'Please acknowledge the result in English and Mathematics.']) expect(mentionsMarks(t)).toBe(false);
  });
});
