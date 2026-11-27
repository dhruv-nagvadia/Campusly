import { describe, expect, it } from 'vitest';
import { GRADING_PRESETS, EXAM_SETTINGS_DEFAULTS, type MarkCode } from './exams';
import {
  bandGaps,
  checkBands,
  computeTerm,
  countsText,
  examSettingsPreview,
  findOverlap,
  gradeFor,
  isBelowPass,
  isoDayText,
  lineSentence,
  markText,
  numText,
  reminderProblem,
  roundHalfUp,
  sortBands,
  type TermTestInput,
} from './examGrading';
import { packFor, packTermFormulaText, packYearFormulaText } from './examPack';

const CBSE8 = GRADING_PRESETS.cbse_8.bands;
const t = (marks: number | null, max: number, code: MarkCode | null = null): TermTestInput => ({ marks, max, code });
const term = (lines: { c: number; best?: number | null; tests: TermTestInput[] }[], over: { roundTo?: 0 | 1; passMark?: number | null; bands?: typeof CBSE8 } = {}) =>
  computeTerm({ termTotal: 100, roundTo: over.roundTo ?? 0, lines: lines.map((l) => ({ contributes: l.c, bestOf: l.best ?? null, tests: l.tests })), bands: over.bands ?? CBSE8, passMark: over.passMark === undefined ? 33 : over.passMark });

describe('numbers and texts', () => {
  it('rounds half up', () => {
    expect(roundHalfUp(76.5, 0)).toBe(77);
    expect(roundHalfUp(76.49, 0)).toBe(76);
    expect(roundHalfUp(76.45, 1)).toBe(76.5);
    expect(roundHalfUp(76.495, 2)).toBe(76.5);
    expect(roundHalfUp(8.245, 2)).toBe(8.25);
  });
  it('writes contributions and marks', () => {
    expect(numText(10)).toBe('10');
    expect(numText(12.5)).toBe('12.5');
    expect(markText(8.25)).toBe('8.25');
    expect(markText(8)).toBe('8');
    expect(markText(5.5)).toBe('5.5');
  });
  it('writes an ISO day without a time zone', () => {
    expect(isoDayText('2026-06-01')).toBe('1 Jun 2026');
    expect(isoDayText('2027-03-31')).toBe('31 Mar 2027');
  });
});

describe('bands', () => {
  it('sorts range bands from the highest and keeps a co-scholastic list in order', () => {
    const shuffled = [CBSE8[3], CBSE8[0], CBSE8[7], CBSE8[1]].filter((b): b is NonNullable<typeof b> => !!b);
    expect(sortBands('eight_point', shuffled).map((b) => b.label)).toEqual(['A1', 'A2', 'B2', 'E']);
    const co = GRADING_PRESETS.cbse_co_3.bands;
    expect(sortBands('co_scholastic', [co[2], co[0]].filter((b): b is NonNullable<typeof b> => !!b)).map((b) => b.label)).toEqual(['C', 'A']);
  });
  it('finds an overlap and names the two bands', () => {
    const bands = [
      { label: 'B1', from: 71, to: 80, point: null },
      { label: 'B2', from: 80, to: 90, point: null },
    ];
    expect(findOverlap(bands)).toEqual({ a: 'B1', b: 'B2' });
    expect(findOverlap(CBSE8)).toBeNull();
  });
  it('finds the gaps, including a top that is not 100 and a bottom that is not 0', () => {
    const bands = [
      { label: 'A', from: 91, to: 99, point: null },
      { label: 'B', from: 61, to: 80, point: null },
      { label: 'C', from: 10, to: 50, point: null },
    ];
    expect(bandGaps(bands)).toEqual([
      { from: 0, to: 9 },
      { from: 51, to: 60 },
      { from: 81, to: 90 },
      { from: 100, to: 100 },
    ]);
    expect(bandGaps(CBSE8)).toEqual([]);
  });
  it('accepts every starter scale that has ranges', () => {
    for (const k of ['cbse_8', 'cbse_9', 'gseb_9', 'descriptive_3', 'cbse_co_3', 'percentage'] as const) {
      const p = GRADING_PRESETS[k];
      expect(checkBands(p.type, p.bands, p.passMark).problems).toEqual([]);
    }
  });
  it('reports a gap, a wrong count and a pass mark inside a band', () => {
    const six = CBSE8.slice(0, 6);
    const r = checkBands('eight_point', six, 33);
    expect(r.problems.map((p) => p.code)).toEqual(['BANDS_COUNT', 'BAND_GAP']);
    expect(r.problems[0]?.message).toBe('An 8-point scale has 8 bands.');
    expect(r.problems[1]?.message).toBe('No band covers 0 to 40.');
    const inside = checkBands('eight_point', CBSE8, 35);
    expect(inside.problems).toHaveLength(1);
    expect(inside.problems[0]?.code).toBe('PASS_MARK_INSIDE_BAND');
    expect(inside.problems[0]?.message).toBe('Pass mark 35 falls inside the band D. Split the band so the pass mark is where a band starts.');
    expect(checkBands('eight_point', CBSE8, 41).problems).toEqual([]);
  });
  it('reports an overlap as a problem and as the refusal pair', () => {
    const bands = [...CBSE8.slice(0, 2), { label: 'X', from: 85, to: 95, point: null, description: '' }, ...CBSE8.slice(2)];
    const r = checkBands('nine_point', bands, 33);
    expect(r.overlap).toEqual({ a: 'A2', b: 'X' });
    expect(r.problems.some((p) => p.code === 'BANDS_OVERLAP' && p.message === 'Bands A2 and X overlap.')).toBe(true);
  });
  it('has no band rules for a Percentage scale', () => {
    expect(checkBands('percentage', [], 33).problems).toEqual([]);
    expect(checkBands('percentage', CBSE8, 33).problems.map((p) => p.code)).toEqual(['BANDS_COUNT']);
  });
  it('looks a grade up by whole percent', () => {
    expect(gradeFor(CBSE8, 77)?.label).toBe('B1');
    expect(gradeFor(CBSE8, 100)?.label).toBe('A1');
    expect(gradeFor(CBSE8, 91)?.label).toBe('A1');
    expect(gradeFor(CBSE8, 90)?.label).toBe('A2');
    expect(gradeFor(CBSE8, 33)?.label).toBe('D');
    expect(gradeFor(CBSE8, 32)?.label).toBe('E');
    expect(gradeFor(CBSE8, 0)?.label).toBe('E');
    expect(gradeFor(CBSE8, null)).toBeNull();
    expect(gradeFor([], 50)).toBeNull();
    expect(gradeFor(GRADING_PRESETS.cbse_co_3.bands, 50)).toBeNull();
  });
  it('knows below the pass mark', () => {
    expect(isBelowPass({ passMark: 33 }, 32)).toBe(true);
    expect(isBelowPass({ passMark: 33 }, 33)).toBe(false);
    expect(isBelowPass({ passMark: null }, 5)).toBe(false);
    expect(isBelowPass({ passMark: 33 }, null)).toBe(false);
  });
});

describe('computeTerm (EX33)', () => {
  it('works the specification example: 8 + 9 + 60 = 77 of 100, percent 77, grade B1', () => {
    const r = term([
      { c: 10, tests: [t(32, 40)] },
      { c: 10, tests: [t(9, 10)] },
      { c: 80, tests: [t(60, 80)] },
    ]);
    expect(r.lines.map((l) => l.scaled)).toEqual([8, 9, 60]);
    expect(r.total).toBe(77);
    expect(r.max).toBe(100);
    expect(r.shown).toBe(77);
    expect(r.percent).toBe(77);
    expect(r.grade?.label).toBe('B1');
    expect(r.belowPass).toBe(false);
    expect(r.partial).toBe(false);
  });
  it('keeps the best 2 of 3: 30, 20 and 36 of 40 contributing 10 give 8.25', () => {
    const r = term([{ c: 10, best: 2, tests: [t(30, 40), t(20, 40), t(36, 40)] }]);
    expect(r.lines[0]?.scaled).toBe(8.25);
    expect(r.lines[0]?.used).toEqual([0, 2]);
    expect(r.lines[0]?.leftOut).toEqual([{ index: 1, reason: 'best_of' }]);
    expect(r.lines[0]?.percent).toBe(82.5);
    expect(r.total).toBe(8.25);
  });
  it('counts AB as zero and keeps it in the pool', () => {
    expect(term([{ c: 10, best: 2, tests: [t(null, 40, 'AB'), t(30, 40), t(36, 40)] }]).lines[0]?.scaled).toBe(8.25);
    const noBest = term([{ c: 10, tests: [t(null, 40, 'AB'), t(30, 40), t(36, 40)] }]);
    expect(noBest.lines[0]?.scaled).toBe(5.5);
    expect(noBest.lines[0]?.used).toEqual([0, 1, 2]);
  });
  it('leaves an ML test out of the pool', () => {
    const r = term([{ c: 10, tests: [t(null, 40, 'ML'), t(30, 40), t(36, 40)] }]);
    expect(r.lines[0]?.scaled).toBe(8.25);
    expect(r.lines[0]?.leftOut).toEqual([{ index: 0, reason: 'ML' }]);
    expect(term([{ c: 10, tests: [t(null, 40, 'EX'), t(36, 40)] }]).lines[0]?.scaled).toBe(9);
  });
  it('flags a test with neither marks nor a code as missing and the result as partial', () => {
    const r = term([{ c: 10, tests: [t(null, 40), t(36, 40)] }]);
    expect(r.partial).toBe(true);
    expect(r.lines[0]?.leftOut).toEqual([{ index: 0, reason: 'missing' }]);
    expect(r.lines[0]?.scaled).toBe(9);
  });
  it('shows 76.5 as 77 and 76.49 as 76, and one decimal 76.45 as 76.5', () => {
    expect(term([{ c: 100, tests: [t(76.5, 100)] }]).shown).toBe(77);
    expect(term([{ c: 100, tests: [t(76.49, 100)] }]).shown).toBe(76);
    expect(term([{ c: 100, tests: [t(76.45, 100)] }], { roundTo: 1 }).shown).toBe(76.5);
    expect(term([{ c: 100, tests: [t(76.44, 100)] }], { roundTo: 1 }).shown).toBe(76.4);
  });
  it('rounds the total first: 32.5 of 100 shows 33, percent 33, is not below the pass mark and gets D (EXD11)', () => {
    const r = term([{ c: 100, tests: [t(32.5, 100)] }]);
    expect(r.shown).toBe(33);
    expect(r.percent).toBe(33);
    expect(r.belowPass).toBe(false);
    expect(r.grade?.label).toBe('D');
    const fails = term([{ c: 100, tests: [t(32.4, 100)] }]);
    expect(fails.percent).toBe(32);
    expect(fails.belowPass).toBe(true);
    expect(fails.grade?.label).toBe('E');
  });
  it('leaves the whole line out when every test is ML or EX and removes it from the maximum', () => {
    const r = term([
      { c: 20, tests: [t(null, 20, 'ML')] },
      { c: 80, tests: [t(60, 80)] },
    ]);
    expect(r.lines[0]?.left).toBe(true);
    expect(r.lines[0]?.percent).toBeNull();
    expect(r.lines[0]?.scaled).toBeNull();
    expect(r.max).toBe(80);
    expect(r.total).toBe(60);
    expect(r.percent).toBe(75);
    expect(r.grade?.label).toBe('B1');
  });
  it('gives percent null and max 0 when every line is left out', () => {
    const r = term([{ c: 100, tests: [t(null, 100, 'EX')] }]);
    expect(r.percent).toBeNull();
    expect(r.max).toBe(0);
    expect(r.grade).toBeNull();
    expect(r.belowPass).toBe(false);
  });
  it('gives no grade for a gap band, a Percentage scale or a co-scholastic scale', () => {
    const gap = CBSE8.filter((b) => b.label !== 'B1');
    expect(term([{ c: 100, tests: [t(75, 100)] }], { bands: gap }).grade).toBeNull();
    expect(term([{ c: 100, tests: [t(75, 100)] }], { bands: [] }).grade).toBeNull();
    expect(term([{ c: 100, tests: [t(75, 100)] }], { bands: GRADING_PRESETS.cbse_co_3.bands, passMark: null }).grade).toBeNull();
  });
  it('never fails a student on a scale without a pass mark', () => {
    const r = term([{ c: 100, tests: [t(10, 100)] }], { bands: GRADING_PRESETS.descriptive_3.bands, passMark: null });
    expect(r.grade?.label).toBe('Beginner');
    expect(r.belowPass).toBe(false);
  });
  it('leaves weights that do not add up to the caller: the function just adds what it is given', () => {
    const r = term([{ c: 50, tests: [t(40, 50)] }]);
    expect(r.max).toBe(50);
    expect(r.total).toBe(40);
    expect(r.percent).toBe(80);
  });
  it('keeps the best N only when N is smaller than the pool', () => {
    const r = term([{ c: 10, best: 3, tests: [t(10, 40), t(20, 40)] }]);
    expect(r.lines[0]?.used).toEqual([0, 1]);
    expect(r.lines[0]?.scaled).toBe(3.75);
  });
  it('does not use floating point for the shown total', () => {
    // 0.1 + 0.2 style sums: 3 lines of 33.333... would drift; the shown total is stable
    const r = term([{ c: 100, tests: [t(1, 3), t(1, 3), t(1, 3)] }], { roundTo: 1 });
    expect(r.shown).toBe(33.3);
  });
});

describe('counts in term as (EX15)', () => {
  const formula = {
    termTotal: 100,
    lines: [
      { source: { kind: 'type_set' as const, examType: 'periodic_test' as const }, contributes: 10, bestOf: 2 },
      { source: { kind: 'exam' as const, examId: 'ex_half' }, contributes: 80, bestOf: null },
      { source: { kind: 'component' as const, examId: 'ex_ia', componentName: 'Notebook' }, contributes: 5, bestOf: null },
    ],
  };
  const count = (type: string): number => (type === 'periodic_test' ? 3 : 1);
  it('says best 2 of 3 PTs', () => {
    expect(countsText(formula, { id: 'pt1', type: 'periodic_test' }, count)).toBe('best 2 of 3 PTs, 10 of 100');
  });
  it('says average when no best of is set, and a whole line when there is one test', () => {
    const avg = { termTotal: 100, lines: [{ source: { kind: 'type_set' as const, examType: 'periodic_test' as const }, contributes: 20, bestOf: null }] };
    expect(countsText(avg, { id: 'pt1', type: 'periodic_test' }, count)).toBe('average of 3 PTs, 20 of 100');
    expect(countsText(avg, { id: 'pt1', type: 'periodic_test' }, () => 1)).toBe('20 of 100');
  });
  it('says the exam is a whole line, a component counts, or the exam is not in the formula', () => {
    expect(countsText(formula, { id: 'ex_half', type: 'term_exam' }, count)).toBe('80 of 100');
    expect(countsText(formula, { id: 'ex_ia', type: 'internal_assessment' }, count)).toBe('Notebook counts 5 of 100');
    expect(countsText(formula, { id: 'other', type: 'other' }, count)).toBe('Not in the term formula');
    expect(countsText(null, { id: 'other', type: 'other' }, count)).toBe('Not in the term formula');
  });
  it('shows a contribution with one decimal when it is not whole', () => {
    const f = { termTotal: 100, lines: [{ source: { kind: 'exam' as const, examId: 'a' }, contributes: 12.5, bestOf: null }] };
    expect(countsText(f, { id: 'a', type: 'term_exam' }, count)).toBe('12.5 of 100');
  });
  it('writes the sentence of a line', () => {
    expect(lineSentence({ kind: 'type_set', examType: 'periodic_test' }, { term: 'Term 1' }, 10, 2, 3, 100)).toBe('Periodic tests of Term 1, best 2 of 3: 10 of 100');
    expect(lineSentence({ kind: 'exam', examId: 'x' }, { exam: 'Half-yearly' }, 80, null, 1, 100)).toBe('Half-yearly: 80 of 100');
  });
});

describe('exam settings preview (EX36)', () => {
  it('reads the defaults', () => {
    const p = examSettingsPreview(EXAM_SETTINGS_DEFAULTS);
    expect(p).toEqual([
      'A date sheet should go out 7 days before the first paper (you are warned and give a reason).',
      'Families get a reminder at 6:00 pm the evening before each paper day.',
      'Students report 15 minutes before a paper starts.',
      'Each room has 2 invigilators from the teaching staff; two classes share a room in alternate rows and each student gets a seat number.',
      "The hall ticket shows the photo and the Principal's signature.",
      'Term totals are shown as whole marks.',
    ]);
  });
  it('reads the other choices', () => {
    const p = examSettingsPreview({
      ...EXAM_SETTINGS_DEFAULTS,
      noticeDays: 0,
      noticeMode: 'block',
      invigilators: 1,
      nonTeachingInvigilate: true,
      mixMode: 'three_classes',
      seatMode: 'room_only',
      hallTicketPhoto: false,
      hallTicketSignature: false,
      roundTo: 1,
    });
    expect(p[0]).toBe('A date sheet should go out on the first paper day (a later send needs the Principal).');
    expect(p[3]).toBe('Each room has 1 invigilator from the teaching staff and the office staff; up to three classes share a room and students are given a room only.');
    expect(p[4]).toBe('The hall ticket shows no photo and no signature.');
    expect(p[5]).toBe('Term totals are shown as one decimal.');
    expect(examSettingsPreview({ ...EXAM_SETTINGS_DEFAULTS, noticeDays: 1 })[0]).toContain('1 day before');
  });
  it('checks the reminder time against the range and the quiet hours', () => {
    expect(reminderProblem('18:00', '21:00', '07:00')).toBeNull();
    expect(reminderProblem('15:59', '21:00', '07:00')).toBe('RANGE');
    expect(reminderProblem('20:31', '21:00', '07:00')).toBe('RANGE');
    expect(reminderProblem('20:30', '21:00', '07:00')).toBeNull();
    expect(reminderProblem('20:30', '20:00', '07:00')).toBe('QUIET');
    expect(reminderProblem('6pm', '21:00', '07:00')).toBe('RANGE');
  });
});

describe('the starter lists (EX16)', () => {
  it('chooses a list by board and the first class of the group', () => {
    expect(packFor('CBSE', '1')?.key).toBe('cbse_1_8');
    expect(packFor('CBSE', '3')?.key).toBe('cbse_1_8');
    expect(packFor('CBSE', '6')?.key).toBe('cbse_1_8');
    expect(packFor('CBSE', '9')?.key).toBe('cbse_9_10');
    expect(packFor('GSEB', '1')?.key).toBe('gseb_1_10');
    expect(packFor('GSEB', '9')?.key).toBe('gseb_1_10');
  });
  it('has no list for pre-primary, Classes 11 to 12 or another board', () => {
    expect(packFor('CBSE', 'nursery')).toBeNull();
    expect(packFor('CBSE', 'sr_kg')).toBeNull();
    expect(packFor('CBSE', '11')).toBeNull();
    expect(packFor('CBSE', '12')).toBeNull();
    expect(packFor('ICSE', '5')).toBeNull();
    expect(packFor('CBSE', undefined)).toBeNull();
  });
  it('gives Classes 9 to 10 ten exams, two Internal assessments with two parts, and best 2 of 3', () => {
    const p = packFor('CBSE', '9');
    expect(p?.exams).toHaveLength(10);
    const ia = p?.exams.filter((e) => e.type === 'internal_assessment');
    expect(ia).toHaveLength(2);
    expect(ia?.[0]?.parts).toEqual([
      { name: 'Notebook', max: 5 },
      { name: 'Subject enrichment', max: 5 },
    ]);
    expect(p?.termLines).toEqual([
      { type: 'periodic_test', bestOf: 2, contributes: 10 },
      { type: 'internal_assessment', bestOf: null, contributes: 10 },
      { type: 'term_exam', bestOf: null, contributes: 80 },
    ]);
    expect(p?.yearLines).toEqual([{ term: 'last', contributes: 100 }]);
    expect(packTermFormulaText(p!, 1)).toBe('Periodic tests best 2 of 3: 10, Internal assessment: 10, Term exam: 80 (total 100)');
    expect(packYearFormulaText(p!)).toBe('Last term: 100 (total 100)');
  });
  it('gives every list term lines that add up to 100', () => {
    for (const board of ['CBSE', 'GSEB'] as const) {
      for (const first of ['1', '3', '9'] as const) {
        const p = packFor(board, first);
        expect(p?.termLines.reduce((s, l) => s + l.contributes, 0)).toBe(100);
        expect(p?.yearLines.reduce((s, l) => s + l.contributes, 0)).toBe(100);
      }
    }
  });
  it('gives Classes 1 to 8 and GSEB their two terms', () => {
    expect(packFor('CBSE', '1')?.exams.map((e) => e.name)).toEqual(['Periodic Test 1', 'Half-yearly', 'Periodic Test 2', 'Annual']);
    expect(packFor('GSEB', '3')?.exams.map((e) => e.name)).toEqual(['Unit Test 1', 'First Semester Exam', 'Unit Test 2', 'Second Semester Exam']);
    expect(packFor('GSEB', '3')?.marksPreset).toBe('gseb_9');
    expect(packFor('CBSE', '1')?.marksPreset).toBe('cbse_8');
  });
});
