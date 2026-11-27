import { describe, expect, it } from 'vitest';
import {
  addDaysIso,
  countSchoolDays,
  dayKindOf,
  defaultSaturdayRule,
  defaultTerms,
  eachDate,
  isIsoDate,
  saturdayNumber,
  suggestedYear,
  termProblems,
  workingDatesIn,
  yearLengthIsNormal,
  yearName,
} from './academic';
import { packCodes, starterPack, streamsOf, SUBJECT_CATALOG, subjectsPerClass } from './boardPack';

const MON_FRI = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const;

describe('dates', () => {
  it('checks real calendar dates only', () => {
    expect(isIsoDate('2026-02-28')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('26-02-28')).toBe(false);
  });
  it('lists every date of a range and adds days across a month end', () => {
    expect(eachDate('2026-10-30', '2026-11-02')).toEqual(['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02']);
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('the year', () => {
  it('names a year from its start date', () => {
    expect(yearName('2026-04-01')).toBe('2026-27');
    expect(yearName('2099-06-01')).toBe('2099-00');
  });
  it('treats 10 to 13 months as a normal length', () => {
    expect(yearLengthIsNormal('2026-04-01', '2027-03-31')).toBe(true);
    expect(yearLengthIsNormal('2026-04-01', '2026-12-31')).toBe(false);
    expect(yearLengthIsNormal('2026-04-01', '2028-03-31')).toBe(false);
  });
  it('suggests the day after the last year, one year long, or the next start month', () => {
    expect(suggestedYear('2027-03-31', 4, '2026-10-17')).toEqual({ start: '2027-04-01', end: '2028-03-31' });
    expect(suggestedYear(null, 4, '2026-10-17')).toEqual({ start: '2026-04-01', end: '2027-03-31' });
    expect(suggestedYear(null, 6, '2026-05-02')).toEqual({ start: '2025-06-01', end: '2026-05-31' });
  });
});

describe('terms', () => {
  it('splits a year into two terms that cover it with no gap', () => {
    const [a, b] = defaultTerms('2026-04-01', '2027-03-31');
    expect(a?.start).toBe('2026-04-01');
    expect(b?.end).toBe('2027-03-31');
    expect(addDaysIso(a?.end ?? '', 1)).toBe(b?.start);
  });
  it('accepts good terms', () => {
    expect(termProblems('2026-04-01', '2027-03-31', defaultTerms('2026-04-01', '2027-03-31'))).toEqual({});
  });
  it('reports overlap, outside the year, end before start, empty and repeated names', () => {
    const p = termProblems('2026-04-01', '2027-03-31', [
      { name: 'Term 1', start: '2026-04-01', end: '2026-10-15' },
      { name: 'Term 2', start: '2026-10-10', end: '2027-04-10' },
      { name: 'term 1', start: '2026-12-01', end: '2026-11-01' },
      { name: '', start: '2026-12-01', end: '2026-12-02' },
    ]);
    expect(p['terms.1.start']).toBe('Term 2 must start after Term 1 ends');
    expect(p['terms.1.end']).toBe('Must be inside the year');
    expect(p['terms.2.name']).toBe('Two terms cannot have the same name');
    expect(p['terms.2.end']).toBe('Must be after the start date');
    expect(p['terms.3.name']).toBe('Enter the term name');
  });
  it('needs at least one term', () => {
    expect(termProblems('2026-04-01', '2027-03-31', [])).toEqual({ terms: 'Add at least one term' });
  });
});

describe('working days and school days', () => {
  it('numbers the Saturdays of a month', () => {
    expect([1, 8, 15, 22, 29].map((d) => saturdayNumber(`2026-08-${String(d).padStart(2, '0')}`))).toEqual([1, 2, 3, 4, 5]);
  });
  it('marks Sunday always off and Saturdays by the rule', () => {
    expect(dayKindOf('2026-10-18', [...MON_FRI], 'all_working')).toEqual({ kind: 'weekly_off', label: 'Weekly off' });
    // 10 and 24 October 2026 are the 2nd and 4th Saturday
    expect(dayKindOf('2026-10-10', [...MON_FRI], 'second_fourth_off')).toEqual({ kind: 'weekly_off', label: '2nd Saturday' });
    expect(dayKindOf('2026-10-24', [...MON_FRI], 'second_fourth_off')).toEqual({ kind: 'weekly_off', label: '4th Saturday' });
    expect(dayKindOf('2026-10-17', [...MON_FRI], 'second_fourth_off')).toEqual({ kind: 'working' });
    expect(dayKindOf('2026-10-17', [...MON_FRI], 'all_off').kind).toBe('weekly_off');
    expect(dayKindOf('2026-10-17', [...MON_FRI], 'all_working')).toEqual({ kind: 'working' });
    expect(dayKindOf('2026-10-17', [...MON_FRI], 'all_half_day')).toEqual({ kind: 'working', half: true });
    expect(dayKindOf('2026-10-16', [...MON_FRI], 'all_half_day')).toEqual({ kind: 'working' });
  });
  it('follows the picked weekdays', () => {
    expect(dayKindOf('2026-10-14', ['Mon', 'Tue', 'Thu', 'Fri'], 'all_off').kind).toBe('weekly_off');
  });
  it('counts school days without Sundays, weekly offs and holidays', () => {
    // October 2026: 31 days, 4 Sundays (4, 11, 18, 25) and Saturdays 3, 10, 17, 24, 31
    expect(countSchoolDays('2026-10-01', '2026-10-31', [...MON_FRI], 'all_working', [])).toBe(27);
    expect(countSchoolDays('2026-10-01', '2026-10-31', [...MON_FRI], 'second_fourth_off', [])).toBe(25);
    expect(countSchoolDays('2026-10-01', '2026-10-31', [...MON_FRI], 'second_fourth_off', ['2026-10-02', '2026-10-20'])).toBe(23);
    // a holiday on a Sunday does not reduce the count
    expect(countSchoolDays('2026-10-01', '2026-10-31', [...MON_FRI], 'second_fourth_off', ['2026-10-04'])).toBe(25);
    expect(countSchoolDays('2026-10-31', '2026-10-01', [...MON_FRI], 'all_working', [])).toBe(0);
  });
  it('gives one holiday per working day of a range', () => {
    expect(workingDatesIn('2026-10-02', '2026-10-06', [...MON_FRI], 'all_working')).toEqual(['2026-10-02', '2026-10-03', '2026-10-05', '2026-10-06']);
  });
  it('starts a school that works on Saturday with all Saturdays working', () => {
    expect(defaultSaturdayRule(['Mon', 'Sat'])).toBe('all_half_day');
    expect(defaultSaturdayRule(['Mon'])).toBe('all_off');
  });
});

describe('board packs', () => {
  it('gives the SRS example for Class 3: 40 periods', () => {
    const total = starterPack('CBSE', '3').reduce((a, r) => a + r.periods, 0);
    expect(total).toBe(40);
  });
  it('gives pre-primary four activity subjects and uses the stream for Classes 11 and 12', () => {
    expect(starterPack('CBSE', 'nursery').map((r) => r.code)).toEqual(['LAN', 'NUM', 'ART', 'PLY']);
    expect(subjectsPerClass('GSEB', 'sr_kg')).toBe(4);
    expect(starterPack('NONE', '3')).toEqual([]);
    expect(starterPack('CBSE', '11', 'commerce').map((r) => r.code)).toContain('ACC');
    expect(starterPack('GSEB', '12', 'general_arts').map((r) => r.code)).toContain('PSY');
    expect(starterPack('CBSE', '12', 'science_pcm').find((r) => r.code === 'ENG')?.boardCode).toBe('301');
  });
  it('keeps every period count between 1 and 12 and every code in the catalogue', () => {
    for (const board of ['CBSE', 'GSEB', 'ICSE'] as const) {
      for (const key of ['1', '3', '6', '9', '10'] as const) {
        for (const r of starterPack(board, key)) {
          expect(SUBJECT_CATALOG[r.code]).toBeTruthy();
          expect(r.periods).toBeGreaterThanOrEqual(1);
          expect(r.periods).toBeLessThanOrEqual(12);
        }
      }
      for (const s of streamsOf(board)) for (const r of starterPack(board, '11', s.key)) expect(SUBJECT_CATALOG[r.code]).toBeTruthy();
    }
  });
  it('lists the codes a school needs once', () => {
    const codes = packCodes([
      { board: 'CBSE', key: '3' },
      { board: 'CBSE', key: '4' },
      { board: 'NONE', key: 'nursery' },
    ]);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toContain('EVS');
    expect(codes).not.toContain('PHY');
  });
});
