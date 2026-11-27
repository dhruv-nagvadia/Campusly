import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, rulesProblems } from './attendance';
import { nextPeriodStatus, openingRowProblems, periodRegisterIdOf, periodWiseFor, subjectPercentText } from './attendancePeriod';

describe('period-wise attendance', () => {
  it('is off by default and never applies to pre-primary', () => {
    expect(periodWiseFor(DEFAULT_RULES, '3')).toBe(false);
    expect(periodWiseFor({ periodGroups: ['primary', 'upper'] }, '3')).toBe(true);
    expect(periodWiseFor({ periodGroups: ['primary', 'upper'] }, '9')).toBe(true);
    expect(periodWiseFor({ periodGroups: ['primary'] }, '9')).toBe(false);
    expect(periodWiseFor({ periodGroups: ['primary', 'upper'] }, 'nursery')).toBe(false);
  });

  it('refuses pre-primary and repeated groups in the rules', () => {
    expect(rulesProblems({ ...DEFAULT_RULES, periodGroups: ['primary'] }, '08:00', '14:00').periodGroups).toBeUndefined();
    expect(rulesProblems({ ...DEFAULT_RULES, periodGroups: ['pre_primary'] }, '08:00', '14:00').periodGroups).toContain('Pre-primary');
    expect(rulesProblems({ ...DEFAULT_RULES, periodGroups: ['primary', 'primary'] }, '08:00', '14:00').periodGroups).toBeTruthy();
  });

  it('cycles Present, Absent, Late and gives the register an id of its own', () => {
    expect(nextPeriodStatus('P')).toBe('A');
    expect(nextPeriodStatus('A')).toBe('L');
    expect(nextPeriodStatus('L')).toBe('P');
    expect(nextPeriodStatus('LV')).toBe('P');
    expect(periodRegisterIdOf('div_1', '2026-10-20', 'P2')).toBe('preg_div_1_2026-10-20_P2');
  });

  it('cuts the subject percent down like the daily one, a dash for nothing marked', () => {
    expect(subjectPercentText({ marked: 0, absent: 0, leave: 0, late: 0 }, false)).toBe('–');
    expect(subjectPercentText({ marked: 10, absent: 2, leave: 0, late: 3 }, false)).toBe('80.0%');
    expect(subjectPercentText({ marked: 10000, absent: 2504, leave: 0, late: 0 }, false)).toBe('74.9%');
    expect(subjectPercentText({ marked: 10, absent: 0, leave: 2, late: 0 }, false)).toBe('80.0%');
    expect(subjectPercentText({ marked: 10, absent: 0, leave: 2, late: 0 }, true)).toBe('100.0%');
  });
});

describe('opening totals row', () => {
  const year = { start: '2026-06-01', end: '2027-03-31' };
  const row = { admissionNo: 'A1', asOf: '2026-08-31', marked: 60, absent: 3, leave: 1, half: 1, late: 4 };
  it('accepts a good row', () => expect(openingRowProblems(row, year, '2026-10-20')).toEqual({}));
  it('checks the date against the year and today', () => {
    expect(openingRowProblems({ ...row, asOf: '31/08/2026' }, year, '2026-10-20').asOf).toContain('YYYY-MM-DD');
    expect(openingRowProblems({ ...row, asOf: '2026-05-01' }, year, '2026-10-20').asOf).toContain('inside');
    expect(openingRowProblems({ ...row, asOf: '2026-12-01' }, year, '2026-10-20').asOf).toContain('inside');
    expect(openingRowProblems({ ...row, asOf: '2026-02-30' }, year, '2026-10-20').asOf).toContain('YYYY-MM-DD');
  });
  it('checks the numbers', () => {
    expect(openingRowProblems({ ...row, marked: 5, absent: 4, leave: 1, half: 1 }, year, '2026-10-20').absent).toContain('cannot be more');
    expect(openingRowProblems({ ...row, marked: 10, absent: 3, leave: 1, half: 0, late: 7 }, year, '2026-10-20').late).toContain('Late');
    expect(openingRowProblems({ ...row, marked: Number.NaN }, year, '2026-10-20').marked).toBeTruthy();
    expect(openingRowProblems({ ...row, admissionNo: ' ' }, year, '2026-10-20').admissionNo).toBeTruthy();
  });
});
