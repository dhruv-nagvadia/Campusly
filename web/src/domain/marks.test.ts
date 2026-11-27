import { describe, expect, it } from 'vitest';
import {
  MARKS_TEXTS,
  computePaperTotal,
  markImportCsv,
  markTemplateCsv,
  markValueText,
  matchImportHeaders,
  parseImportValue,
  parseMarkValue,
  passMarkInMarks,
  roundToHalf,
  sheetFlagTexts,
  sheetFlags,
  sheetStatusOf,
  sheetStats,
  shortDayText,
} from './marks';

/** Flow 15b-1 pure rules (brief 19.11): typed values, totals with the codes, class figures, flags, status, import headings and CSV. */

const whole = { halfMarks: false };
const half = { halfMarks: true };

describe('roundToHalf', () => {
  it('rounds to the nearest half and a tie goes up', () => {
    expect(roundToHalf(35.25)).toBe(35.5);
    expect(roundToHalf(35.75)).toBe(36);
    expect(roundToHalf(35.2)).toBe(35);
    expect(roundToHalf(35.3)).toBe(35.5);
    expect(roundToHalf(35)).toBe(35);
    expect(roundToHalf(0.24)).toBe(0);
  });
});

describe('parseMarkValue', () => {
  it('clears a cell on empty text', () => {
    expect(parseMarkValue('', 80, whole)).toEqual({ ok: true, value: null });
    expect(parseMarkValue('   ', 80, whole)).toEqual({ ok: true, value: null });
  });
  it('accepts a number from 0 to the maximum', () => {
    expect(parseMarkValue('0', 80, whole)).toEqual({ ok: true, value: 0 });
    expect(parseMarkValue('80', 80, whole)).toEqual({ ok: true, value: 80 });
    expect(parseMarkValue(' 35 ', 80, whole)).toEqual({ ok: true, value: 35 });
  });
  it('refuses a number above the maximum with the sentence of the brief', () => {
    expect(parseMarkValue('81', 80, whole)).toEqual({ ok: false, message: '"81" is not valid. Use 0 to 80, AB, ML or EX.' });
  });
  it('accepts the three codes in capitals or small letters and stores capitals', () => {
    expect(parseMarkValue('ab', 80, whole)).toEqual({ ok: true, value: 'AB' });
    expect(parseMarkValue('Ml', 80, whole)).toEqual({ ok: true, value: 'ML' });
    expect(parseMarkValue('EX', 80, whole)).toEqual({ ok: true, value: 'EX' });
  });
  it('refuses text, a negative number, two decimal points and a long value', () => {
    for (const bad of ['abc', '-5', '1.2.3', '1e2', '12345678', '5 5', 'A']) expect(parseMarkValue(bad, 80, whole).ok).toBe(false);
  });
  it('refuses a decimal when half marks are off', () => {
    expect(parseMarkValue('35.5', 80, whole)).toEqual({ ok: false, message: 'Use a whole number.' });
    expect(parseMarkValue('35.0', 80, whole)).toEqual({ ok: true, value: 35 });
  });
  it('rounds to the nearest half when half marks are on and reports it', () => {
    expect(parseMarkValue('35.3', 80, half)).toEqual({ ok: true, value: 35.5, rounded: 35.5 });
    expect(parseMarkValue('35.25', 80, half)).toEqual({ ok: true, value: 35.5, rounded: 35.5 });
    expect(parseMarkValue('35.75', 80, half)).toEqual({ ok: true, value: 36, rounded: 36 });
    expect(parseMarkValue('35.5', 80, half)).toEqual({ ok: true, value: 35.5 });
  });
  it('does not let a rounded value pass the maximum', () => {
    expect(parseMarkValue('80.3', 80, half).ok).toBe(false);
    expect(parseMarkValue('79.8', 80, half)).toEqual({ ok: true, value: 80, rounded: 80 });
  });
  it('uses the short sentence for an Internal assessment column', () => {
    expect(parseMarkValue('6', 5, { halfMarks: false, short: true })).toEqual({ ok: false, message: 'Enter 0 to 5.' });
    expect(parseMarkValue('x', 5, { halfMarks: false, short: true })).toEqual({ ok: false, message: 'Enter 0 to 5.' });
    expect(parseMarkValue('4', 5, { halfMarks: false, short: true })).toEqual({ ok: true, value: 4 });
  });
});

describe('computePaperTotal', () => {
  it('adds the numbers', () => {
    expect(computePaperTotal([{ value: 60, max: 80 }, { value: 15, max: 20 }])).toEqual({ marks: 75, max: 100, percent: 75, leftOut: false, hasAbsent: false });
  });
  it('counts AB as zero and keeps its maximum', () => {
    const t = computePaperTotal([{ value: 'AB', max: 80 }, { value: 15, max: 20 }]);
    expect(t).toMatchObject({ marks: 15, max: 100, percent: 15, hasAbsent: true, leftOut: false });
  });
  it('leaves ML and EX out of the total and the maximum', () => {
    const t = computePaperTotal([{ value: 'ML', max: 80 }, { value: 15, max: 20 }]);
    expect(t).toMatchObject({ marks: 15, max: 20, percent: 75, leftOut: false });
    expect(computePaperTotal([{ value: 'EX', max: 80 }, { value: 10, max: 20 }])).toMatchObject({ marks: 10, max: 20, percent: 50 });
  });
  it('says Left out when every cell is ML or EX', () => {
    expect(computePaperTotal([{ value: 'ML', max: 80 }, { value: 'EX', max: 20 }])).toEqual({ marks: null, max: 0, percent: null, leftOut: true, hasAbsent: false });
    expect(computePaperTotal([{ value: 'ML', max: 20 }])).toMatchObject({ leftOut: true, percent: null });
  });
  it('is partial with AB in one component and marks in another', () => {
    expect(computePaperTotal([{ value: 'AB', max: 80 }, { value: 'AB', max: 20 }])).toMatchObject({ marks: 0, percent: 0, hasAbsent: true });
  });
  it('has no marks while nothing is typed and keeps the maximum of the empty cells', () => {
    expect(computePaperTotal([{ value: null, max: 80 }, { value: null, max: 20 }])).toEqual({ marks: null, max: 100, percent: null, leftOut: false, hasAbsent: false });
    expect(computePaperTotal([{ value: 4, max: 5 }, { value: null, max: 5 }])).toMatchObject({ marks: 4, max: 10, percent: 40 });
  });
  it('adds grace to the marks and rounds to two decimals', () => {
    expect(computePaperTotal([{ value: 25, max: 80 }], 2)).toMatchObject({ marks: 27, percent: 33.75 });
    expect(computePaperTotal([{ value: 1, max: 3 }, { value: 1, max: 3 }, { value: 1, max: 3 }]).percent).toBe(33.33);
    expect(computePaperTotal([{ value: 2, max: 3 }]).percent).toBe(66.67);
  });
  it('has no cells and no marks for an empty list', () => {
    expect(computePaperTotal([])).toEqual({ marks: null, max: 0, percent: null, leftOut: false, hasAbsent: false });
  });
});

describe('sheetStats', () => {
  it('averages over the students with a number and finds the highest', () => {
    const s = sheetStats([{ marks: 10, percent: 50 }, { marks: 20, percent: 100 }, { marks: null, percent: null }, { marks: 0, percent: 0 }]);
    expect(s).toEqual({ entered: 3, average: 10, averagePercent: 50, highest: 20 });
  });
  it('is empty when nobody has a number', () => {
    expect(sheetStats([{ marks: null, percent: null }])).toEqual({ entered: 0, average: null, averagePercent: null, highest: null });
    expect(sheetStats([])).toEqual({ entered: 0, average: null, averagePercent: null, highest: null });
  });
});

describe('passMarkInMarks', () => {
  it('rounds up (27 of 80 at 33 percent)', () => {
    expect(passMarkInMarks(33, 80)).toBe(27);
    expect(passMarkInMarks(33, 20)).toBe(7);
    expect(passMarkInMarks(40, 25)).toBe(10);
    expect(passMarkInMarks(33, 100)).toBe(33);
  });
});

describe('sheetFlags', () => {
  const t = (...p: number[]) => p.map((percent) => ({ marks: percent / 5, percent }));
  const base = { students: 5, entered: 5, sheetMax: 20, passPercent: 33, flagBelowPercent: 40, anyAboveMax: false };
  it('flags a sheet when more than the setting percent are below the pass mark', () => {
    expect(sheetFlags({ ...base, totals: t(10, 20, 30, 80, 90) })).toEqual(['many_below_pass']);
    expect(sheetFlags({ ...base, totals: t(10, 20, 60, 80, 90) })).toEqual([]);
  });
  it('flags a sheet when every student has the same mark (at least three students)', () => {
    expect(sheetFlags({ ...base, totals: t(60, 60, 60, 60, 60) })).toEqual(['all_same']);
    expect(sheetFlags({ ...base, students: 2, entered: 2, totals: t(60, 60) })).toEqual([]);
  });
  it('flags a very low class average', () => {
    expect(sheetFlags({ ...base, passPercent: null, totals: t(5, 10, 12, 14, 20) })).toEqual(['low_average']);
  });
  it('can raise several reasons and keeps their order', () => {
    expect(sheetFlags({ ...base, totals: t(10, 10, 10, 10, 10), anyAboveMax: true })).toEqual(['many_below_pass', 'all_same', 'low_average', 'above_max']);
  });
  it('does not flag a half typed sheet, except for a mark above the maximum', () => {
    expect(sheetFlags({ ...base, entered: 3, totals: t(10, 10, 10) })).toEqual([]);
    expect(sheetFlags({ ...base, entered: 3, totals: t(10, 10, 10), anyAboveMax: true })).toEqual(['above_max']);
  });
  it('never flags a sheet with no pass mark for many below pass', () => {
    expect(sheetFlags({ ...base, passPercent: null, totals: t(10, 20, 30, 80, 90) })).toEqual([]);
  });
  it('writes a sentence per reason', () => {
    expect(sheetFlagTexts(['many_below_pass', 'all_same', 'low_average', 'above_max'], 40)).toEqual([
      'More than 40 percent of the students are below the pass mark.',
      'Every student has the same mark.',
      'The class average is under 15 percent.',
      'Some marks are above the maximum of the paper. Check them.',
    ]);
  });
});

describe('sheetStatusOf', () => {
  it('works out the status from the values and the flags', () => {
    expect(sheetStatusOf({ anyValue: false, submitted: false, sentBack: false, locked: false })).toBe('not_started');
    expect(sheetStatusOf({ anyValue: true, submitted: false, sentBack: false, locked: false })).toBe('draft');
    expect(sheetStatusOf({ anyValue: false, submitted: false, sentBack: true, locked: false })).toBe('draft');
    expect(sheetStatusOf({ anyValue: true, submitted: true, sentBack: false, locked: false })).toBe('submitted');
    expect(sheetStatusOf({ anyValue: true, submitted: true, sentBack: false, locked: true })).toBe('locked');
  });
});

describe('texts', () => {
  it('writes values and days as the messages need them', () => {
    expect(markValueText(null)).toBe('');
    expect(markValueText(0)).toBe('0');
    expect(markValueText('AB')).toBe('AB');
    expect(shortDayText('2026-12-08')).toBe('8 Dec');
    expect(shortDayText('2026-01-31')).toBe('31 Jan');
    expect(MARKS_TEXTS.studentsWithoutMarks(3)).toBe('3 students have no marks. Fill them or save as draft.');
  });
});

describe('matchImportHeaders', () => {
  const comps = [
    { id: 'c1', name: 'Theory', max: 80 },
    { id: 'c2', name: 'Practical', max: 20 },
  ];
  it('matches the template headings ignoring case, spaces and the bracketed maximum', () => {
    const m = matchImportHeaders(['Roll number', 'ADMISSION NUMBER', 'Student name', 'theory (80)', ' Practical(20) '], comps);
    expect(m).toEqual({ ok: true, admissionCol: 1, rollCol: 0, nameCol: 2, componentCols: { c1: 3, c2: 4 } });
  });
  it('works with a roll number column only', () => {
    expect(matchImportHeaders(['Roll no', 'Theory'], comps)).toMatchObject({ ok: true, admissionCol: null, rollCol: 0, componentCols: { c1: 1 } });
  });
  it('is unreadable without a component column or without an identifier', () => {
    expect(matchImportHeaders(['Admission number', 'Name'], comps)).toEqual({ ok: false });
    expect(matchImportHeaders(['Name', 'Theory'], comps)).toEqual({ ok: false });
    expect(matchImportHeaders([], comps)).toEqual({ ok: false });
  });
  it('lets one component answer to Marks', () => {
    const one = [{ id: 'c', name: 'Total', max: 20 }];
    expect(matchImportHeaders(['Admission no', 'Marks'], one)).toMatchObject({ ok: true, componentCols: { c: 1 } });
    expect(matchImportHeaders(['Admission no', 'Marks'], comps)).toEqual({ ok: false });
  });
});

describe('parseImportValue', () => {
  it('gives the reason in the words of the error file', () => {
    expect(parseImportValue('85', 80, false)).toEqual({ ok: false, problem: 'Marks above the maximum of 80' });
    expect(parseImportValue('7.5', 80, false)).toEqual({ ok: false, problem: 'Use a whole number' });
    expect(parseImportValue('xyz', 80, false)).toEqual({ ok: false, problem: '"xyz" is not a mark or a code (AB, ML, EX)' });
    expect(parseImportValue('ab', 80, false)).toEqual({ ok: true, value: 'AB' });
    expect(parseImportValue('7.3', 80, true)).toEqual({ ok: true, value: 7.5, rounded: 7.5 });
  });
});

describe('CSV helpers', () => {
  it('writes the template with the maximum in each heading and the values already entered', () => {
    const csv = markTemplateCsv(
      [{ name: 'Theory', max: 80 }, { name: 'Practical', max: 20 }],
      [
        { roll: 1, admissionNo: 'BOP-2026-0001', name: 'Aarav Sharma', values: [70, 'AB'] },
        { roll: null, admissionNo: 'BOP-2026-0002', name: '=HYPERLINK("x")', values: [null, null] },
      ],
    );
    const lines = csv.split('\n');
    expect(lines[0]).toBe('Roll number,Admission number,Student name,Theory (80),Practical (20)');
    expect(lines[1]).toBe('1,BOP-2026-0001,Aarav Sharma,70,AB');
    expect(lines[2]?.startsWith(',BOP-2026-0002,"\'=HYPERLINK(""x"")",')).toBe(true);
  });
  it('writes the error file with a Problem column', () => {
    const csv = markImportCsv([{ rowNumber: 4, admissionNo: 'X1', name: 'Riya, Shah', problem: 'Marks above the maximum of 80' }]);
    expect(csv.split('\n')).toEqual(['Row,Admission number,Student name,Problem', '4,X1,"Riya, Shah",Marks above the maximum of 80']);
  });
});
