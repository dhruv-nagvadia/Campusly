/**
 * Flow 15a-1: the pure rules of grading scales, term formulas and exam settings (rules EX21 to EX36). No database here: the mock server, the
 * calculator of screen a5 and (later) marks entry and results all call the same functions, so the number a teacher sees is the number a family gets.
 * Brief: docs/flows/15-exams-marks-results/0-requirements-15a-exams-datesheets.md section 19.
 */
import type { ExamProblemDto, FormulaSourceDto } from '@/api/dto/exams';
import { inQuietHours, toMinutes } from './communication';
import { slotLabel } from './enquiries';
import {
  EXAM_TEXTS,
  GRADING_BAND_COUNTS,
  GRADING_TYPES_WITH_PASS_MARK,
  GRADING_TYPES_WITH_RANGES,
  GRADING_TYPE_LABELS,
  type ExamSettingsValues,
  type ExamType,
  type GradingType,
  type MarkCode,
  type RoundTo,
} from './exams';

/* ---------- numbers ---------- */

/** Rounds half up to `decimals` places; the small epsilon removes the noise of binary fractions (76.495 stays a tie). */
export const roundHalfUp = (x: number, decimals: number): number => {
  const f = 10 ** decimals;
  return Math.floor(x * f + 0.5 + 1e-9) / f;
};

/** "10", "8.3": whole numbers without decimals, others with one (contributions are multiples of 0.1). */
export const numText = (n: number): string => {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
};

/** "8.25", "8", "5.5": up to two decimals, no trailing zeros (marks in the calculator). */
export const markText = (n: number): string => String(roundHalfUp(n, 2));

/** "2026-06-01" gives "1 Jun 2026" (no time zone is involved). */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
export const isoDayText = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ''} ${iso.slice(0, 4)}`;

/* ---------- bands ---------- */

export interface BandLike {
  label: string;
  from: number | null;
  to: number | null;
  point: number | null;
  description?: string;
}

export const hasRanges = (type: GradingType): boolean => GRADING_TYPES_WITH_RANGES.includes(type);
export const hasPassMark = (type: GradingType): boolean => GRADING_TYPES_WITH_PASS_MARK.includes(type);

/** Range types best band first (highest `from`); the other types keep the order they were written in. */
export function sortBands<T extends BandLike>(type: GradingType, bands: readonly T[]): T[] {
  const copy = [...bands];
  return hasRanges(type) ? copy.sort((a, b) => (b.from ?? 0) - (a.from ?? 0) || (b.to ?? 0) - (a.to ?? 0)) : copy;
}

/** The first pair of bands that share a percent, or null. Only for bands with a range. */
export function findOverlap(bands: readonly BandLike[]): { a: string; b: string } | null {
  const ranged = bands.filter((b): b is BandLike & { from: number; to: number } => b.from !== null && b.to !== null).sort((a, b) => a.from - b.from || a.to - b.to);
  for (let i = 1; i < ranged.length; i++) {
    const prev = ranged[i - 1] as BandLike & { from: number; to: number };
    const cur = ranged[i] as BandLike & { from: number; to: number };
    if (cur.from <= prev.to) return { a: prev.label, b: cur.label };
  }
  return null;
}

/** The runs of whole percents 0 to 100 that no band covers. */
export function bandGaps(bands: readonly BandLike[]): { from: number; to: number }[] {
  const covered = new Array<boolean>(101).fill(false);
  for (const b of bands) {
    if (b.from === null || b.to === null) continue;
    for (let p = Math.max(0, b.from); p <= Math.min(100, b.to); p++) covered[p] = true;
  }
  const gaps: { from: number; to: number }[] = [];
  let start = -1;
  for (let p = 0; p <= 101; p++) {
    const gap = p <= 100 && !covered[p];
    if (gap && start < 0) start = p;
    if (!gap && start >= 0) {
      gaps.push({ from: start, to: p - 1 });
      start = -1;
    }
  }
  return gaps;
}

/** "An 8-point scale has 8 bands." / "A Descriptive scale has 2 to 6 bands." */
export function bandsCountText(type: GradingType): string {
  const c = GRADING_BAND_COUNTS[type];
  const label = GRADING_TYPE_LABELS[type];
  const article = /^(8|a|e|i|o|u)/i.test(label) ? 'An' : 'A';
  if (c.max === 0) return `${article} ${label} scale has no bands.`;
  return `${article} ${label} scale has ${c.min === c.max ? c.min : `${c.min} to ${c.max}`} bands.`;
}

export const bandsCountOk = (type: GradingType, n: number): boolean => {
  const c = GRADING_BAND_COUNTS[type];
  return n >= c.min && n <= c.max;
};

export interface BandCheck {
  problems: ExamProblemDto[];
  overlap: { a: string; b: string } | null;
}

/** Everything that stops a scale from being Ready (EX23): a wrong count, overlaps, gaps, a pass mark inside a band. Overlaps also refuse a save. */
export function checkBands(type: GradingType, bands: readonly BandLike[], passMark: number | null): BandCheck {
  const problems: ExamProblemDto[] = [];
  if (!bandsCountOk(type, bands.length)) problems.push({ code: 'BANDS_COUNT', message: bandsCountText(type), field: 'bands' });
  let overlap: BandCheck['overlap'] = null;
  if (hasRanges(type)) {
    overlap = findOverlap(bands);
    if (overlap) problems.push({ code: 'BANDS_OVERLAP', message: EXAM_TEXTS.bandsOverlap(overlap.a, overlap.b), field: 'bands' });
    for (const g of bandGaps(bands)) problems.push({ code: 'BAND_GAP', message: EXAM_TEXTS.bandsGap(g.from, g.to), field: 'bands' });
    if (passMark !== null && hasPassMark(type)) {
      const inside = bands.find((b) => b.from !== null && b.to !== null && b.from < passMark && passMark <= b.to);
      if (inside) problems.push({ code: 'PASS_MARK_INSIDE_BAND', message: EXAM_TEXTS.passMarkInsideBand(passMark, inside.label), field: 'passMark' });
    }
  }
  return { problems, overlap };
}

/** A band lies wholly below the pass mark (worked out, never typed). */
export const bandBelowPass = (b: BandLike, passMark: number | null): boolean => passMark !== null && b.to !== null && b.to < passMark;

/** The band that holds a whole percent, or null (a gap, a Percentage scale, a co-scholastic scale). */
export function gradeFor<T extends BandLike>(bands: readonly T[], percent: number | null): T | null {
  if (percent === null) return null;
  return bands.find((b) => b.from !== null && b.to !== null && b.from <= percent && percent <= b.to) ?? null;
}

/** Below the pass mark of the scale; false when the scale has none. */
export const isBelowPass = (scale: { passMark: number | null }, percent: number | null): boolean => scale.passMark !== null && percent !== null && percent < scale.passMark;

/* ---------- computeTerm (EX33, R16, EXD11, EXD12) ---------- */

export interface TermTestInput {
  marks: number | null;
  max: number;
  code: MarkCode | null;
}

export interface TermLineInput {
  contributes: number;
  bestOf: number | null;
  tests: TermTestInput[];
}

export interface ComputeTermInput {
  termTotal: number;
  roundTo: RoundTo;
  lines: TermLineInput[];
  bands: readonly BandLike[];
  passMark: number | null;
}

export type LeftOutReason = 'ML' | 'EX' | 'missing' | 'best_of';

export interface TermLineResult {
  index: number;
  /** Indices of the tests that counted. */
  used: number[];
  leftOut: { index: number; reason: LeftOutReason }[];
  /** Percent of the counted tests, two decimals; null when the whole line is left out. */
  percent: number | null;
  /** Marks the line gives in the term, two decimals (unrounded otherwise); null when the line is left out. */
  scaled: number | null;
  left: boolean;
}

export interface TermResult {
  lines: TermLineResult[];
  /** The sum of the lines kept to two decimals. */
  total: number;
  /** The sum of the contributions of the lines that were not left out. */
  max: number;
  /** `total` rounded half up to `roundTo` decimals: the number a family sees. */
  shown: number;
  /** `shown / max x 100` rounded half up to a whole number; null when `max` is 0. */
  percent: number | null;
  grade: BandLike | null;
  belowPass: boolean;
  /** A test had neither marks nor a code: the total is partial. */
  partial: boolean;
}

/**
 * The term total of one student. In this order: AB counts zero and stays in the pool; ML and EX leave the test out; a test with neither marks nor
 * a code is missing (left out, the result is partial); an empty pool leaves the whole line out and removes its contribution from the maximum; best of N
 * keeps the N best percents; the line is the average of the kept percents times its contribution; the total is kept to two decimals and shown rounded
 * half up; the grade is looked up on the percent of the shown total. Integer arithmetic on hundredths after the lines are added.
 */
export function computeTerm(input: ComputeTermInput): TermResult {
  let partial = false;
  let sum = 0;
  let maxTenths = 0;
  const lines: TermLineResult[] = input.lines.map((line, index) => {
    const pool: { i: number; pct: number }[] = [];
    const leftOut: TermLineResult['leftOut'] = [];
    line.tests.forEach((t, i) => {
      if (t.code === 'ML' || t.code === 'EX') leftOut.push({ index: i, reason: t.code });
      else if (t.code === 'AB') pool.push({ i, pct: 0 });
      else if (t.marks === null || !(t.max > 0)) {
        partial = true;
        leftOut.push({ index: i, reason: 'missing' });
      } else pool.push({ i, pct: (t.marks / t.max) * 100 });
    });
    if (pool.length === 0) return { index, used: [], leftOut, percent: null, scaled: null, left: true };
    let kept = pool;
    if (line.bestOf !== null && line.bestOf >= 1 && line.bestOf < pool.length) {
      const ranked = [...pool].sort((a, b) => b.pct - a.pct || a.i - b.i);
      kept = ranked.slice(0, line.bestOf);
      for (const p of ranked.slice(line.bestOf)) leftOut.push({ index: p.i, reason: 'best_of' });
    }
    const pct = kept.reduce((s, p) => s + p.pct, 0) / kept.length;
    const scaled = (pct / 100) * line.contributes;
    sum += scaled;
    maxTenths += Math.round(line.contributes * 10);
    return { index, used: kept.map((p) => p.i).sort((a, b) => a - b), leftOut: leftOut.sort((a, b) => a.index - b.index), percent: roundHalfUp(pct, 2), scaled: roundHalfUp(scaled, 2), left: false };
  });
  const totalH = Math.floor(sum * 100 + 0.5 + 1e-9);
  const shownH = input.roundTo === 0 ? Math.floor((totalH + 50) / 100) * 100 : Math.floor((totalH + 5) / 10) * 10;
  const maxH = maxTenths * 10;
  const percent = maxH === 0 ? null : Math.floor((shownH * 200 + maxH) / (2 * maxH));
  const grade = gradeFor(input.bands, percent);
  return {
    lines,
    total: totalH / 100,
    max: maxTenths / 10,
    shown: shownH / 100,
    percent,
    grade,
    belowPass: isBelowPass({ passMark: input.passMark }, percent),
    partial,
  };
}

/* ---------- counts in term as (EX15) ---------- */

export const EXAM_TYPE_NOUNS: Record<ExamType, string> = { periodic_test: 'PTs', internal_assessment: 'internal assessments', term_exam: 'exams', other: 'exams' };
export const EXAM_TYPE_PLURALS: Record<ExamType, string> = { periodic_test: 'Periodic tests', internal_assessment: 'Internal assessments', term_exam: 'Term exams', other: 'Other assessments' };

export interface CountsFormula {
  termTotal: number;
  lines: { source: FormulaSourceDto; contributes: number; bestOf: number | null }[];
}

/** "10 of 100", "average of 3 PTs, 10 of 100", "best 2 of 3 PTs, 10 of 100", "Notebook counts 5 of 100" or "Not in the term formula". */
export function countsText(formula: CountsFormula | null, exam: { id: string; type: ExamType }, testsOfType: (type: ExamType) => number): string {
  if (!formula) return 'Not in the term formula';
  const parts: string[] = [];
  for (const line of formula.lines) {
    const of = `${numText(line.contributes)} of ${numText(formula.termTotal)}`;
    const s = line.source;
    if (s.kind === 'exam' && s.examId === exam.id) parts.push(of);
    else if (s.kind === 'component' && s.examId === exam.id) parts.push(`${s.componentName} counts ${of}`);
    else if (s.kind === 'type_set' && s.examType === exam.type) {
      const m = testsOfType(exam.type);
      if (m > 1) parts.push(line.bestOf !== null && line.bestOf < m ? `best ${line.bestOf} of ${m} ${EXAM_TYPE_NOUNS[exam.type]}, ${of}` : `average of ${m} ${EXAM_TYPE_NOUNS[exam.type]}, ${of}`);
      else parts.push(of);
    }
  }
  return parts.length ? parts.join('; ') : 'Not in the term formula';
}

/** "Periodic tests of Term 1, best 2 of 3: 10 of 100" (the lines under an exam on a2 and the pack preview). */
export function lineSentence(source: FormulaSourceDto, names: { exam?: string; term?: string }, contributes: number, bestOf: number | null, tests: number, termTotal: number): string {
  const of = `${numText(contributes)} of ${numText(termTotal)}`;
  if (source.kind === 'exam') return `${names.exam ?? 'Exam'}: ${of}`;
  if (source.kind === 'component') return `${source.componentName} of ${names.exam ?? 'exam'}: ${of}`;
  if (source.kind === 'term') return `${names.term ?? 'Term'}: ${of}`;
  const noun = EXAM_TYPE_PLURALS[source.examType];
  const where = names.term ? ` of ${names.term}` : '';
  return `${noun}${where}${bestOf !== null && bestOf < tests ? `, best ${bestOf} of ${tests}` : tests > 1 ? ', average of all' : ''}: ${of}`;
}

/* ---------- exam settings (EX35, EX36) ---------- */

/** The reminder time is between 16:00 and 20:30 and not inside the quiet hours; returns the problem code or null. */
export function reminderProblem(time: string, quietFrom: string, quietTo: string): 'RANGE' | 'QUIET' | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return 'RANGE';
  const m = toMinutes(time);
  if (m < toMinutes('16:00') || m > toMinutes('20:30')) return 'RANGE';
  return inQuietHours(m, quietFrom, quietTo) ? 'QUIET' : null;
}

export const quietHoursText = (from: string, to: string): string => `${slotLabel(from)} to ${slotLabel(to)}`;

/** The plain sentences under the settings (EX36). */
export function examSettingsPreview(v: ExamSettingsValues): string[] {
  const when = v.noticeDays === 0 ? 'on the first paper day' : `${v.noticeDays} ${v.noticeDays === 1 ? 'day' : 'days'} before the first paper`;
  const mode = v.noticeMode === 'warn' ? 'you are warned and give a reason' : 'a later send needs the Principal';
  const staff = v.nonTeachingInvigilate ? ' and the office staff' : '';
  const mix = v.mixMode === 'two_classes' ? 'two classes share a room in alternate rows' : v.mixMode === 'own_classroom' ? 'each class sits in its own classroom' : 'up to three classes share a room';
  const seat = v.seatMode === 'seat_number' ? 'each student gets a seat number' : 'students are given a room only';
  const ticket = v.hallTicketPhoto && v.hallTicketSignature ? "the photo and the Principal's signature" : v.hallTicketPhoto ? 'the photo' : v.hallTicketSignature ? "the Principal's signature" : 'no photo and no signature';
  return [
    `A date sheet should go out ${when} (${mode}).`,
    `Families get a reminder at ${slotLabel(v.reminderTime)} the evening before each paper day.`,
    v.reportingMinutes === 0 ? 'Students report when a paper starts.' : `Students report ${v.reportingMinutes} minutes before a paper starts.`,
    `Each room has ${v.invigilators} ${v.invigilators === 1 ? 'invigilator' : 'invigilators'} from the teaching staff${staff}; ${mix} and ${seat}.`,
    `The hall ticket shows ${ticket}.`,
    `Term totals are shown as ${v.roundTo === 0 ? 'whole marks' : 'one decimal'}.`,
  ];
}
