/**
 * Flow 15a-1: the starter lists ("board packs") for exams, term formulas and grading scales (EX16). **Starter values, not an official scheme**: the
 * 9-to-10 values follow the product specification (US-36-02, US-36-04); Classes 1 to 8 and GSEB are an assumption of this product (partner line #149).
 * The pack of a group is chosen by the board of the group and the first class of the group; pre-primary, Classes 11 to 12 and any other board have none.
 */
import { EXAM_TYPE_LABELS, type ExamType, type GradingPresetKey } from './exams';
import { isPrePrimary, type Board, type ClassKey } from './school';

export type PackKey = 'cbse_1_8' | 'cbse_9_10' | 'gseb_1_10';

export interface PackExamSpec {
  name: string;
  type: ExamType;
  /** 1 or 2: matched to the year's terms by position. */
  termNo: 1 | 2;
  max: number;
  /** The parts of an Internal assessment (its components). */
  parts: { name: string; max: number }[];
}

/** A line of the Term formula; every pack line counts a whole type of exam (the type set of the term). */
export interface PackLineSpec {
  type: ExamType;
  bestOf: number | null;
  contributes: number;
}

export interface PackSpec {
  key: PackKey;
  board: Board;
  /** "Starter list (CBSE)" */
  sourceText: string;
  exams: PackExamSpec[];
  termLines: PackLineSpec[];
  /** Lines of the Year formula; `last` is the last term of the year. */
  yearLines: { term: 1 | 2 | 'last'; contributes: number }[];
  marksPreset: GradingPresetKey;
  coPreset: GradingPresetKey;
}

const exam = (name: string, type: ExamType, termNo: 1 | 2, max: number, parts: PackExamSpec['parts'] = []): PackExamSpec => ({ name, type, termNo, max, parts });
const IA_PARTS = [
  { name: 'Notebook', max: 5 },
  { name: 'Subject enrichment', max: 5 },
];

const CBSE_1_8: PackSpec = {
  key: 'cbse_1_8',
  board: 'CBSE',
  sourceText: 'Starter list (CBSE)',
  exams: [exam('Periodic Test 1', 'periodic_test', 1, 20), exam('Half-yearly', 'term_exam', 1, 80), exam('Periodic Test 2', 'periodic_test', 2, 20), exam('Annual', 'term_exam', 2, 80)],
  termLines: [
    { type: 'periodic_test', bestOf: null, contributes: 20 },
    { type: 'term_exam', bestOf: null, contributes: 80 },
  ],
  yearLines: [
    { term: 1, contributes: 50 },
    { term: 2, contributes: 50 },
  ],
  marksPreset: 'cbse_8',
  coPreset: 'cbse_co_3',
};

const CBSE_9_10: PackSpec = {
  key: 'cbse_9_10',
  board: 'CBSE',
  sourceText: 'Starter list (CBSE)',
  exams: [
    exam('Periodic Test 1', 'periodic_test', 1, 40),
    exam('Periodic Test 2', 'periodic_test', 1, 40),
    exam('Periodic Test 3', 'periodic_test', 1, 40),
    exam('Internal Assessment 1', 'internal_assessment', 1, 10, IA_PARTS),
    exam('Half-yearly', 'term_exam', 1, 80),
    exam('Periodic Test 4', 'periodic_test', 2, 40),
    exam('Periodic Test 5', 'periodic_test', 2, 40),
    exam('Periodic Test 6', 'periodic_test', 2, 40),
    exam('Internal Assessment 2', 'internal_assessment', 2, 10, IA_PARTS),
    exam('Annual', 'term_exam', 2, 80),
  ],
  termLines: [
    { type: 'periodic_test', bestOf: 2, contributes: 10 },
    { type: 'internal_assessment', bestOf: null, contributes: 10 },
    { type: 'term_exam', bestOf: null, contributes: 80 },
  ],
  yearLines: [{ term: 'last', contributes: 100 }],
  marksPreset: 'cbse_8',
  coPreset: 'cbse_co_3',
};

const GSEB_1_10: PackSpec = {
  key: 'gseb_1_10',
  board: 'GSEB',
  sourceText: 'Starter list (GSEB)',
  exams: [exam('Unit Test 1', 'periodic_test', 1, 25), exam('First Semester Exam', 'term_exam', 1, 75), exam('Unit Test 2', 'periodic_test', 2, 25), exam('Second Semester Exam', 'term_exam', 2, 75)],
  termLines: [
    { type: 'periodic_test', bestOf: null, contributes: 25 },
    { type: 'term_exam', bestOf: null, contributes: 75 },
  ],
  yearLines: [
    { term: 1, contributes: 50 },
    { term: 2, contributes: 50 },
  ],
  marksPreset: 'gseb_9',
  coPreset: 'cbse_co_3',
};

export const PACKS: Record<PackKey, PackSpec> = { cbse_1_8: CBSE_1_8, cbse_9_10: CBSE_9_10, gseb_1_10: GSEB_1_10 };

const CLASS_ORDER = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] as const;

/** The starter list for a group, chosen by its board and the first class of the group; null when there is none. */
export function packFor(board: Board, firstClass: ClassKey | undefined): PackSpec | null {
  if (!firstClass || isPrePrimary(firstClass) || firstClass === '11' || firstClass === '12') return null;
  if (!(CLASS_ORDER as readonly string[]).includes(firstClass)) return null;
  const n = Number(firstClass);
  if (board === 'CBSE') return n >= 9 ? CBSE_9_10 : CBSE_1_8;
  if (board === 'GSEB') return GSEB_1_10;
  return null;
}

const PLURAL_LABEL: Record<ExamType, string> = { periodic_test: 'Periodic tests', internal_assessment: 'Internal assessments', term_exam: 'Term exams', other: 'Other assessments' };

/** "Periodic tests best 2 of 3: 10, Internal assessment: 10, Term exam: 80 (total 100)" for the preview of a Term formula. */
export function packTermFormulaText(pack: PackSpec, termNo: 1 | 2, total = 100): string {
  const parts = pack.termLines.map((l) => {
    const n = pack.exams.filter((e) => e.termNo === termNo && e.type === l.type).length;
    const label = n > 1 ? PLURAL_LABEL[l.type] : EXAM_TYPE_LABELS[l.type];
    return `${label}${l.bestOf !== null && l.bestOf < n ? ` best ${l.bestOf} of ${n}` : ''}: ${l.contributes}`;
  });
  return `${parts.join(', ')} (total ${total})`;
}

export function packYearFormulaText(pack: PackSpec, total = 100): string {
  const parts = pack.yearLines.map((l) => `${l.term === 'last' ? 'Last term' : `Term ${l.term}`}: ${l.contributes}`);
  return `${parts.join(', ')} (total ${total})`;
}
