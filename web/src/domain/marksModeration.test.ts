import { describe, expect, it } from 'vitest';
import {
  MARKS_SETTINGS_DEFAULTS,
  MARKS_TEXTS,
  computePaperTotal,
  graceNeed,
  graceProblem,
  marksSettingsPreview,
  marksSettingsProblems,
  passMarkInMarks,
} from './marks';

/** Flow 15b-2 pure rules: grace, the settings form and its preview (M28 to M30, brief 3.1 and 3.7). */

describe('the pass mark in marks', () => {
  it('rounds up: 33 percent of 80 is 27, of 20 is 7', () => {
    expect(passMarkInMarks(33, 80)).toBe(27);
    expect(passMarkInMarks(33, 20)).toBe(7);
    expect(passMarkInMarks(35, 100)).toBe(35);
  });
});

describe('which totals grace lists (M28)', () => {
  it('lists a total 1 up to the limit marks under the pass mark', () => {
    expect(graceNeed(26, 27, 2)).toEqual({ need: 1, listed: true, giveMax: 1 });
    expect(graceNeed(25, 27, 2)).toEqual({ need: 2, listed: true, giveMax: 2 });
  });
  it('does not list a total further below, at the pass mark or above', () => {
    expect(graceNeed(24, 27, 2).listed).toBe(false);
    expect(graceNeed(27, 27, 2).listed).toBe(false);
    expect(graceNeed(30, 27, 2).listed).toBe(false);
  });
  it('lists nothing when the limit is 0', () => {
    expect(graceNeed(26, 27, 0)).toEqual({ need: 1, listed: false, giveMax: 0 });
  });
  it('counts half marks: 26.5 needs 0.5 and gives a whole mark', () => {
    expect(graceNeed(26.5, 27, 2)).toEqual({ need: 0.5, listed: true, giveMax: 1 });
  });
  it('never gives more than the limit', () => {
    expect(graceNeed(24, 27, 3).giveMax).toBe(3);
    expect(graceNeed(25.5, 27, 3).giveMax).toBe(2);
  });
});

describe('the grace a person types (M29)', () => {
  it('accepts a whole number from 1 to the most that can be given', () => {
    expect(graceProblem(1, 2)).toBeNull();
    expect(graceProblem(2, 2)).toBeNull();
  });
  it('refuses 0, a decimal, a number over the maximum and text', () => {
    const text = MARKS_TEXTS.graceNeedsAmount(2);
    expect(graceProblem(0, 2)).toBe(text);
    expect(graceProblem(1.5, 2)).toBe(text);
    expect(graceProblem(3, 2)).toBe(text);
    expect(graceProblem('2', 2)).toBe(text);
  });
});

describe('grace in a paper total (D20)', () => {
  const cells = [{ value: 20 as const, max: 40 }, { value: 5 as const, max: 40 }];
  it('adds to the marks and the percent and leaves the maximum', () => {
    const plain = computePaperTotal(cells);
    const withGrace = computePaperTotal(cells, 2);
    expect(plain.marks).toBe(25);
    expect(withGrace).toMatchObject({ marks: 27, max: 80 });
    expect(withGrace.percent).toBeCloseTo(33.75, 2);
  });
  it('is not added when nothing counts yet', () => {
    expect(computePaperTotal([{ value: null, max: 40 }], 2).marks).toBeNull();
  });
});

describe('the marks settings form (b13)', () => {
  const staff = new Set(['BOP-0001', 'BOP-0002']);
  it('accepts the defaults', () => {
    expect(marksSettingsProblems(MARKS_SETTINGS_DEFAULTS, staff)).toEqual({});
  });
  it('refuses a grace limit outside 0 to 5 or not whole', () => {
    expect(marksSettingsProblems({ graceLimit: 6 }, staff).graceLimit).toBeTruthy();
    expect(marksSettingsProblems({ graceLimit: -1 }, staff).graceLimit).toBeTruthy();
    expect(marksSettingsProblems({ graceLimit: 1.5 }, staff).graceLimit).toBeTruthy();
    expect(marksSettingsProblems({ graceLimit: 0 }, staff)).toEqual({});
    expect(marksSettingsProblems({ graceLimit: 5 }, staff)).toEqual({});
  });
  it('takes 1 to 10 subjects or no limit', () => {
    expect(marksSettingsProblems({ graceSubjectsMax: 0 }, staff).graceSubjectsMax).toBeTruthy();
    expect(marksSettingsProblems({ graceSubjectsMax: 11 }, staff).graceSubjectsMax).toBeTruthy();
    expect(marksSettingsProblems({ graceSubjectsMax: null }, staff)).toEqual({});
    expect(marksSettingsProblems({ graceSubjectsMax: 10 }, staff)).toEqual({});
  });
  it('checks the named people: known, at most ten, each once', () => {
    expect(marksSettingsProblems({ graceStaffIds: ['BOP-0001'] }, staff)).toEqual({});
    expect(marksSettingsProblems({ graceStaffIds: ['NOPE'] }, staff).graceStaffIds).toBeTruthy();
    expect(marksSettingsProblems({ graceStaffIds: ['BOP-0001', 'BOP-0001'] }, staff).graceStaffIds).toBeTruthy();
    const many = new Set(Array.from({ length: 12 }, (_, i) => `S${i}`));
    expect(marksSettingsProblems({ graceStaffIds: [...many] }, many).graceStaffIds).toBeTruthy();
  });
  it('checks the exam types, the flag percent, the time and the yes or no fields', () => {
    expect(marksSettingsProblems({ graceExamTypes: ['nope' as never] }, staff).graceExamTypes).toBeTruthy();
    expect(marksSettingsProblems({ flagBelowPercent: 0 }, staff).flagBelowPercent).toBeTruthy();
    expect(marksSettingsProblems({ flagBelowPercent: 101 }, staff).flagBelowPercent).toBeTruthy();
    expect(marksSettingsProblems({ reminderTime: '25:00' }, staff).reminderTime).toBeTruthy();
    expect(marksSettingsProblems({ reminderTime: '9:00' }, staff).reminderTime).toBeTruthy();
    expect(marksSettingsProblems({ reminderTime: '09:30' }, staff)).toEqual({});
    expect(marksSettingsProblems({ halfMarks: 'yes' as never }, staff).halfMarks).toBeTruthy();
    expect(marksSettingsProblems({ graceGivenBy: 'anyone' as never }, staff).graceGivenBy).toBeTruthy();
  });
});

describe('the settings preview', () => {
  it('says the grace rule in one sentence', () => {
    const lines = marksSettingsPreview(MARKS_SETTINGS_DEFAULTS, []);
    expect(lines[0]).toBe('Grace of up to 2 marks, in at most 2 subjects, only for term exams. Only the Principal gives grace.');
  });
  it('names the people who give grace', () => {
    const lines = marksSettingsPreview({ ...MARKS_SETTINGS_DEFAULTS, graceGivenBy: 'principal_and_named' }, ['Anjali Mehta']);
    expect(lines[0]).toContain('The Principal and Anjali Mehta give grace.');
  });
  it('says grace is off at a limit of 0 or no exam type', () => {
    expect(marksSettingsPreview({ ...MARKS_SETTINGS_DEFAULTS, graceLimit: 0 }, [])[0]).toBe('Grace is switched off.');
    expect(marksSettingsPreview({ ...MARKS_SETTINGS_DEFAULTS, graceExamTypes: [] }, [])[0]).toBe('Grace is switched off.');
  });
  it('says no limit of subjects, half marks, lock by class and the flag line', () => {
    const lines = marksSettingsPreview({ ...MARKS_SETTINGS_DEFAULTS, graceSubjectsMax: null, halfMarks: true, lockClassByClass: false, flagBelowPercent: 30, reminderTime: '09:00' }, []);
    expect(lines[0]).toContain('any number of subjects');
    expect(lines).toContain('Half marks are allowed. A typed 35.3 becomes 35.5.');
    expect(lines).toContain('The exam cell locks the whole exam at once.');
    expect(lines[lines.length - 1]).toBe('A sheet gets a Check flag when more than 30 percent of the students are below the pass mark. Reminders go at 09:00 on school days.');
  });
  it('says what parents see', () => {
    expect(marksSettingsPreview(MARKS_SETTINGS_DEFAULTS, [])).toContain('Parents see the final mark only.');
    expect(marksSettingsPreview({ ...MARKS_SETTINGS_DEFAULTS, graceShownToParents: true }, [])).toContain('Parents see that grace was given.');
  });
});
