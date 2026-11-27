import { describe, expect, it } from 'vitest';
import type { UnitInputDto } from '@/api/dto/syllabus';
import { BOARD_TEMPLATES } from './boardSyllabus';
import {
  capacityOf,
  checkSettings,
  checkStructure,
  defaultSettings,
  hasImportExtension,
  importErrorCsv,
  importTemplateCsv,
  lastWorkingDayOfFebruary,
  nextTeachingDate,
  outcomeCodes,
  planRequestNumber,
  planWarnings,
  publishProblems,
  readImport,
  reasonError,
  sectionOf,
  settingsConfirmText,
  spreadDates,
  teachingDatesBetween,
  totalsOf,
  type ImportRead,
  type TeachCalendar,
} from './syllabus';

const cal = (over: Partial<TeachCalendar> = {}): TeachCalendar => ({
  workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  saturdayRule: 'all_off',
  holidays: new Map(),
  noTeaching: new Map(),
  exams: new Map(),
  ...over,
});

const ch = (name: string, periods: number | null, status: 'active' | 'dropped' = 'active') => ({ id: `c_${name}`, name, periods, status, topics: [], outcomes: [] });
const TERMS = new Set(['t1', 't2']);

describe('14c-1 structure check (R5)', () => {
  const tree = (over: Partial<UnitInputDto> = {}): UnitInputDto[] => [{ name: 'Numbers', termId: 't1', chapters: [{ name: 'Integers', periods: 8, topics: [{ name: 'Rules' }], outcomes: [{ text: 'Add integers' }] }], ...over }];

  it('accepts a good tree and a blank period in a Draft', () => {
    expect(checkStructure(tree(), TERMS)).toEqual({ fields: {}, limit: null });
    expect(checkStructure([{ name: 'U', chapters: [{ name: 'C', periods: null, topics: [], outcomes: [] }] }], TERMS).fields).toEqual({});
  });

  it('gives each problem its field path', () => {
    const r = checkStructure(
      [
        {
          name: ' ',
          termId: 'nope',
          chapters: [
            { name: 'A', periods: 0, topics: [{ name: 'x' }, { name: 'X' }], outcomes: [{ text: '', code: 'L1' }, { text: 'ok', code: 'l1' }] },
            { name: 'a', periods: 100, topics: [], outcomes: [] },
          ],
        },
      ],
      TERMS,
    );
    expect(r.fields['units.0.name']).toBe('Enter a name');
    expect(r.fields['units.0.termId']).toMatch(/terms/);
    expect(r.fields['units.0.chapters.0.periods']).toMatch(/1 to 99/);
    expect(r.fields['units.0.chapters.0.topics.1.name']).toMatch(/already used/);
    expect(r.fields['units.0.chapters.0.outcomes.0.text']).toBe('Enter the outcome');
    expect(r.fields['units.0.chapters.0.outcomes.1.code']).toMatch(/already used/);
    expect(r.fields['units.0.chapters.1.name']).toMatch(/already used/);
    expect(r.fields['units.0.chapters.1.periods']).toMatch(/1 to 99/);
  });

  it('refuses names over 120 characters and outcome text over 300', () => {
    const r = checkStructure([{ name: 'U'.repeat(121), chapters: [{ name: 'C', periods: 5, topics: [], outcomes: [{ text: 'x'.repeat(301), code: 'c'.repeat(21) }] }] }], TERMS);
    expect(r.fields['units.0.name']).toMatch(/120/);
    expect(r.fields['units.0.chapters.0.outcomes.0.text']).toMatch(/300/);
    expect(r.fields['units.0.chapters.0.outcomes.0.code']).toMatch(/20/);
  });

  it('stops at the limits: 30 units, 150 chapters, 30 topics and 20 outcomes in a chapter', () => {
    const units = (n: number): UnitInputDto[] => Array.from({ length: n }, (_, i) => ({ name: `U${i}`, chapters: [] }));
    expect(checkStructure(units(31), TERMS).limit).toMatch(/30 units/);
    const wide: UnitInputDto[] = [{ name: 'U', chapters: Array.from({ length: 151 }, (_, i) => ({ name: `C${i}`, periods: 1, topics: [], outcomes: [] })) }];
    expect(checkStructure(wide, TERMS).limit).toMatch(/150 chapters/);
    const topics: UnitInputDto[] = [{ name: 'U', chapters: [{ name: 'C', periods: 1, topics: Array.from({ length: 31 }, (_, i) => ({ name: `T${i}` })), outcomes: [] }] }];
    expect(checkStructure(topics, TERMS).limit).toMatch(/30 topics/);
    const outs: UnitInputDto[] = [{ name: 'U', chapters: [{ name: 'C', periods: 1, topics: [], outcomes: Array.from({ length: 21 }, (_, i) => ({ text: `o${i}` })) }] }];
    expect(checkStructure(outs, TERMS).limit).toMatch(/20 learning outcomes/);
  });

  it('fills blank outcome codes with LO-1, LO-2 and skips the codes taken', () => {
    expect(outcomeCodes([{}, { code: 'LO-1' }, {}, { code: ' X ' }])).toEqual(['LO-2', 'LO-1', 'LO-3', 'X']);
  });
});

describe('14c-1 totals and the publish check (R3)', () => {
  it('counts only active chapters and topics and sums their periods', () => {
    const t = totalsOf([{ chapters: [ch('A', 8), ch('B', 5, 'dropped'), { ...ch('C', 6), topics: [{ status: 'active' as const }, { status: 'dropped' as const }], outcomes: [1, 2] }] }]);
    expect(t).toEqual({ units: 1, chapters: 2, topics: 1, outcomes: 2, periods: 14 });
  });

  it('lists what stops Publish: no chapters, no periods, repeated names', () => {
    expect(publishProblems([{ name: 'U', chapters: [] }])[0]?.code).toBe('NO_CHAPTERS');
    const blank = publishProblems([{ name: 'U', chapters: [ch('A', null), ch('B', 4), ch('C', null)] }]);
    expect(blank).toHaveLength(1);
    expect(blank[0]).toMatchObject({ code: 'CHAPTERS_WITHOUT_PERIODS', message: '2 chapters have no planned periods.', chapterIds: ['c_A', 'c_C'] });
    const dup = publishProblems([{ name: 'U', chapters: [ch('A', 4), { ...ch('a', 4), id: 'other' }] }]);
    expect(dup[0]?.code).toBe('DUPLICATE_NAME');
    expect(publishProblems([{ name: 'U', chapters: [ch('A', 4), ch('B', 5, 'dropped')] }])).toEqual([]);
  });

  it('checks the reason of a change: 10 to 200 characters after trimming', () => {
    expect(reasonError('too short')).not.toBeNull();
    expect(reasonError('  ten chars! ')).toBeNull();
    expect(reasonError('x'.repeat(200))).toBeNull();
    expect(reasonError('x'.repeat(201))).not.toBeNull();
    expect(reasonError(undefined)).not.toBeNull();
  });
});

describe('14c-1 teaching dates (R11)', () => {
  it('skips weekly offs, holidays, no-teaching events and exam days', () => {
    // Mon 2 Nov to Fri 6 Nov 2026 with Diwali on Wed, sports day on Thu and an exam on Fri
    const c = cal({ holidays: new Map([['2026-11-04', 'Diwali']]), noTeaching: new Map([['2026-11-05', 'Sports Day']]), exams: new Map([['2026-11-06', 'Unit test']]) });
    expect(teachingDatesBetween(c, '2026-11-02', '2026-11-08')).toEqual(['2026-11-02', '2026-11-03']);
    expect(teachingDatesBetween(c, '2026-11-08', '2026-11-02')).toEqual([]);
  });

  it('follows the Saturday rule', () => {
    const second = cal({ workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], saturdayRule: 'second_fourth_off' });
    // Saturdays of November 2026: 7 (1st), 14 (2nd), 21 (3rd), 28 (4th)
    expect(teachingDatesBetween(second, '2026-11-07', '2026-11-07')).toHaveLength(1);
    expect(teachingDatesBetween(second, '2026-11-14', '2026-11-14')).toHaveLength(0);
    expect(teachingDatesBetween(second, '2026-11-21', '2026-11-21')).toHaveLength(1);
    expect(teachingDatesBetween(second, '2026-11-28', '2026-11-28')).toHaveLength(0);
  });

  it('finds the next teaching date and the last working day of February', () => {
    const c = cal({ holidays: new Map([['2026-11-03', 'Holiday']]) });
    expect(nextTeachingDate(c, '2026-11-02')).toBe('2026-11-04');
    expect(nextTeachingDate(c, '2026-11-06')).toBe('2026-11-09');
    // 28 Feb 2027 is a Sunday: the last working day is Friday 26 Feb
    expect(lastWorkingDayOfFebruary({ start: '2026-04-01', end: '2027-03-31' }, cal())).toBe('2027-02-26');
    expect(lastWorkingDayOfFebruary({ start: '2026-04-01', end: '2027-03-31' }, cal({ holidays: new Map([['2027-02-26', 'x']]) }))).toBe('2027-02-25');
  });
});

describe('14c-1 Spread evenly (R12)', () => {
  const dates = (n: number): string[] => Array.from({ length: n }, (_, i) => `d${String(i + 1).padStart(3, '0')}`);

  it('gives the worked example of the brief: 150 dates, 100 periods, chapters of 8, 10 and 6', () => {
    const chapters = [{ id: 'a', periods: 8 }, { id: 'b', periods: 10 }, { id: 'c', periods: 6 }, { id: 'd', periods: 76 }];
    const out = spreadDates(chapters, dates(150));
    expect(out?.[0]).toMatchObject({ id: 'a', start: 'd001', end: 'd012', days: 12 });
    expect(out?.[1]).toMatchObject({ start: 'd013', end: 'd027', days: 15 });
    expect(out?.[2]).toMatchObject({ start: 'd028', end: 'd036', days: 9 });
  });

  it('ends the last chapter on the last date and never leaves a gap or an overlap', () => {
    const chapters = Array.from({ length: 13 }, (_, i) => ({ id: `c${i}`, periods: (i * 7) % 11 + 1 }));
    const d = dates(137);
    const out = spreadDates(chapters, d) ?? [];
    expect(out[out.length - 1]?.end).toBe('d137');
    expect(out[0]?.start).toBe('d001');
    out.forEach((o, i) => {
      expect(o.days).toBeGreaterThanOrEqual(1);
      if (i > 0) expect(d.indexOf(o.start)).toBe(d.indexOf(out[i - 1]!.end) + 1);
    });
    expect(out.reduce((n, o) => n + o.days, 0)).toBe(137);
  });

  it('gives one day each when dates are as few as chapters, and null when fewer', () => {
    expect(spreadDates([{ id: 'a', periods: 50 }, { id: 'b', periods: 1 }, { id: 'c', periods: null }], dates(3))?.map((o) => o.days)).toEqual([1, 1, 1]);
    expect(spreadDates([{ id: 'a', periods: 5 }, { id: 'b', periods: 5 }], dates(1))).toBeNull();
    expect(spreadDates([], dates(5))).toEqual([]);
  });
});

describe('14c-1 plan warnings and capacity (R13)', () => {
  const c = cal({ holidays: new Map([['2026-11-04', 'Diwali']]) });
  const row = (chapterId: string, start: string | null, end: string | null, excluded = false) => ({ chapterId, name: chapterId.toUpperCase(), start, end, excluded });

  it('warns about a date on a holiday with the next teaching date, and keys are unique', () => {
    const w = planWarnings([row('a', '2026-11-02', '2026-11-04'), row('b', '2026-11-05', '2026-11-06')], c, '2027-02-26');
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ key: 'holiday:a:end', code: 'holiday', chapterId: 'a', field: 'end', suggestedDate: '2026-11-05' });
    expect(w[0]?.message).toBe('4 Nov is Diwali. Move to 5 Nov?');
  });

  it('warns about weekends, overlaps, an end after the finish date and a changed order', () => {
    const w = planWarnings([row('a', '2026-11-02', '2026-11-10'), row('b', '2026-11-09', '2026-11-12'), row('c', '2026-11-13', '2027-03-05'), row('d', '2026-10-01', '2026-10-02')], c, '2027-02-26');
    const keys = w.map((x) => x.key);
    expect(keys).toContain('overlap:b');
    expect(keys).toContain('after_finish');
    expect(keys).toContain('order_changed');
    expect(new Set(keys).size).toBe(keys.length);
    const sat = planWarnings([row('a', '2026-11-07', '2026-11-09')], c, '2027-02-26');
    expect(sat[0]).toMatchObject({ code: 'holiday', field: 'start' });
  });

  it('ignores chapters without dates and chapters that are not for the division', () => {
    expect(planWarnings([row('a', null, null), row('b', '2026-11-04', '2026-11-04', true)], c, '2027-02-26')).toEqual([]);
  });

  it('reports the capacity: enough, short, and no periods in the timetable', () => {
    const base = { from: '2026-10-19', to: '2027-02-26' };
    expect(capacityOf({ ...base, plannedPeriods: 70, periodsPerWeek: 4, availablePeriods: 74 })).toMatchObject({ short: false, noPeriods: false });
    const short = capacityOf({ ...base, plannedPeriods: 100, periodsPerWeek: 4, availablePeriods: 74 });
    expect(short.short).toBe(true);
    expect(short.message).toBe('100 periods planned, 74 available before 26 Feb. Shorten some chapters or confirm.');
    expect(capacityOf({ ...base, plannedPeriods: 10, periodsPerWeek: 0, availablePeriods: 0 })).toMatchObject({ noPeriods: true, short: false, message: 'No periods in the timetable.' });
  });

  it('numbers requests PCR/yy/nnnn', () => {
    expect(planRequestNumber('2026-04-01', 4)).toBe('PCR/26/0004');
    expect(planRequestNumber('2027-04-01', 12)).toBe('PCR/27/0012');
  });
});

describe('14c-1 settings (R31)', () => {
  const year = { start: '2026-04-01', end: '2027-03-31' };
  const good = defaultSettings('2027-02-26');

  it('has standard values that pass', () => {
    expect(checkSettings(good, year)).toEqual({});
    expect(good).toMatchObject({ lessonPlansFor: 'all', planFrequency: 'weekly', dueDay: 6, dueTime: '18:00', teacherLagLevel: 2, principalLagLevel: 4, backDateDays: 7 });
  });

  it('refuses bad values with a field each', () => {
    const f = checkSettings({ ...good, lessonPlansFor: 'sections', sections: [], dueTime: '25:00', firstReminderDay: 6, teacherLagLevel: 21, principalLagLevel: 2, alertRepeatDays: 0, plannedFinish: '2028-01-01', backDateDays: 31 }, year);
    expect(Object.keys(f).sort()).toEqual(['alertRepeatDays', 'backDateDays', 'dueTime', 'firstReminderDay', 'plannedFinish', 'principalLagLevel', 'sections', 'teacherLagLevel']);
    expect(checkSettings({ ...good, teacherLagLevel: 5, principalLagLevel: 5 }, year).principalLagLevel).toBe('More than the teacher level');
  });

  it('asks for a confirmation only when Lesson plan would be hidden', () => {
    expect(settingsConfirmText(good, { ...good, lessonPlansFor: 'none' })).toMatch(/no longer see Lesson plan/);
    expect(settingsConfirmText({ ...good, lessonPlansFor: 'none' }, { ...good, lessonPlansFor: 'none' })).toBeNull();
    expect(settingsConfirmText(good, { ...good, dueDay: 5 })).toBeNull();
  });

  it('groups classes into sections', () => {
    expect(sectionOf('nursery')).toBe('pre_primary');
    expect(sectionOf('5')).toBe('primary');
    expect(sectionOf('6')).toBe('middle_secondary');
    expect(sectionOf('10')).toBe('middle_secondary');
    expect(sectionOf('11')).toBe('senior_secondary');
  });
});

describe('14c-1 import (R8)', () => {
  const HEAD = ['Unit', 'Chapter', 'Topic', 'Outcome', 'Periods', 'Term', 'Outcome code'];
  const terms = new Map([['term 1', 't1'], ['term 2', 't2']]);
  const read = (rows: string[][], headers: unknown[] = HEAD) => readImport(headers, rows, terms) as ImportRead;

  it('reads the template itself: instruction lines first, fill-down, topics and outcomes linked', () => {
    const lines = importTemplateCsv().split('\n').map((l) => l.split(',').map((c) => c.replace(/^"|"$/g, '')));
    const r = read(lines.slice(1), lines[0]);
    expect(r.errors).toEqual([]);
    expect(r.rowsRead).toBe(3);
    expect(r.tree).toHaveLength(1);
    const unit = r.tree[0]!;
    expect(unit.chapters.map((c) => [c.name, c.periods])).toEqual([['Whole numbers', 8], ['Fractions', 10]]);
    expect(unit.chapters[0]?.topics.map((t) => t.name)).toEqual(['Counting', 'Place value']);
  });

  it('keeps valid rows only and reports each problem with its sheet row and column', () => {
    const r = read([
      ['Numbers', 'Integers', 'Rules', 'Add integers', '8', 'Term 1', ''],
      ['Numbers', 'Fractions', '', '', 'abc', '', ''],
      ['Numbers', 'Decimals', '', '', '12', 'Term 9', ''],
      ['', '', '', '', '', '', ''],
      ['Numbers', 'Ratio', '', '', '100', '', ''],
      ['Geometry', 'Lines', '', '', '6', '', ''],
    ]);
    expect(r.rowsRead).toBe(5);
    expect(r.errorRowNumbers).toEqual([3, 4, 6]);
    expect(r.errors.map((e) => `${e.row}:${e.field}`)).toEqual(['3:Periods', '4:Term', '6:Periods']);
    expect(r.tree.flatMap((u) => u.chapters.map((c) => c.name))).toEqual(['Integers', 'Lines']);
    expect(r.tree[0]?.termId).toBe('t1');
  });

  it('flags a unit or chapter that comes back later', () => {
    const r = read([
      ['Numbers', 'Integers', '', '', '8', '', ''],
      ['Geometry', 'Lines', '', '', '6', '', ''],
      ['Numbers', 'Fractions', '', '', '5', '', ''],
    ]);
    expect(r.errorRowNumbers).toEqual([4]);
  });

  it('refuses a file without the headings, an unreadable file, no rows and too many rows', () => {
    expect(readImport(['Unit', 'Topic'], [['a', 'b']], terms)).toMatchObject({ fail: 'HEADERS_MISSING' });
    expect(readImport(['Name', 'Age'], [['a', '1']], terms)).toMatchObject({ fail: 'FILE_UNREADABLE' });
    expect(readImport(HEAD, [], terms)).toMatchObject({ fail: 'NO_ROWS' });
    const many = Array.from({ length: 2001 }, (_, i) => [`U${i}`, `C${i}`, '', '', '1', '', '']);
    expect(readImport(HEAD, many, terms)).toMatchObject({ fail: 'TOO_MANY_ROWS' });
    expect(readImport(HEAD, many.slice(0, 2000), terms)).toMatchObject({ rowsRead: 2000 });
  });

  it('builds the error file with a Problem column', () => {
    const r = read([['Numbers', 'Fractions', '', '', 'abc', '', '']]);
    const csv = importErrorCsv(HEAD, r);
    const [head, line] = csv.split('\n');
    expect(head).toBe('Unit,Chapter,Topic,Outcome,Periods,Term,Outcome code,Problem');
    expect(line).toMatch(/^Numbers,Fractions,,,abc,,,/);
    expect(line).toMatch(/Periods/);
  });

  it('accepts .xlsx and .csv only', () => {
    expect(hasImportExtension('maths.XLSX')).toBe(true);
    expect(hasImportExtension('maths.csv')).toBe(true);
    expect(hasImportExtension('maths.pdf')).toBe(false);
  });
});

describe('14c-1 board starter lists (D5)', () => {
  it('has three lists, each with periods on every chapter and no dates or ids', () => {
    expect(BOARD_TEMPLATES.map((t) => t.id)).toEqual(['tpl_cbse_6_mat', 'tpl_cbse_7_mat', 'tpl_cbse_9_sci']);
    for (const t of BOARD_TEMPLATES) {
      expect(checkStructure(t.units, new Set()).fields).toEqual({});
      expect(publishProblems(t.units.map((u) => ({ name: u.name, chapters: u.chapters.map((c, i) => ({ id: `${i}`, name: c.name, periods: c.periods ?? null, status: 'active' as const, topics: [], outcomes: [] })) })))).toEqual([]);
      expect(JSON.stringify(t.units)).not.toMatch(/"id"|20\d\d-\d\d-\d\d/);
    }
  });
});
